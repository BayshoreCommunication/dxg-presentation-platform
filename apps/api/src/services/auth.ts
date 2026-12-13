import type pg from "pg";
import { appendAudit } from "@pmp/db";
import {
  hashPassword,
  verifyPassword,
  checkPassword,
  generateAccessCode,
  normaliseCode,
  hashSecret,
  generateSessionToken,
  lockoutFor,
  lockoutState,
} from "@pmp/auth";
import { openChallenge, isEnrolled } from "./mfa.ts";
import { queueTemporaryPasswordEmail, queueSpeakerSignInEmail } from "./accountMail.ts";
import type { Actor, DomainError, EventRole, Result } from "@pmp/domain";
import { err, ok, atLeast, hasAnyRole } from "@pmp/domain";
import { agoWords, SECURITY } from "@pmp/format";

/** Staff sessions per SECURITY_MODEL §2; presenters get a shorter portal session. */
const IDLE_MINUTES = { staff: 12 * 60, presenter: 8 * 60 } as const;
const ABSOLUTE_MINUTES = { staff: 24 * 60, presenter: 24 * 60 } as const;

export const SESSION_COOKIE = "pmp_session";
/**
 * Presenters' own cookie (D-088). Staff and presenters share the API origin, so with one
 * cookie a staff member who opened a speaker link and signed in lost their staff session.
 * Each cookie now carries only its own kind of session.
 */
export const PRESENTER_COOKIE = "pmp_presenter";
/**
 * Speaker accounts' own cookie (D-148). The speaker site and the staff site are different
 * origins in production and different ports in development — where cookies are shared
 * across ports — so a speaker's session travels under its own name and can never be read
 * as a staff one, nor a staff session as a speaker's.
 */
export const SPEAKER_COOKIE = "pmp_speaker";

export type Principal =
  | {
      kind: "staff";
      user_id: string;
      email: string;
      display_name: string;
      roles: EventRole[];
      /** Root admin (D-100): every event and every account. Carries `platform_admin` in `roles`. */
      is_root_admin: boolean;
      /**
       * Which roles are held on which event. The flattened `roles` above says what
       * this account can ever do; this says where, and it is the difference between
       * the two that SRS §5 requires: "Access shall be event-scoped and
       * least-privilege. Client and event isolation is mandatory."
       */
      event_roles: { event_id: string; role: EventRole }[];
      /** Clients this account has any role on — empty for DXG staff, who work across all. */
      client_ids: string[];
      /**
       * Events this account can open as a *client*. Populated only for accounts with
       * no staff role: a client signs in to look at their own event and has nowhere
       * else to go, so the app needs to know where that is without guessing. Left
       * empty for DXG staff, whose landing place is the portfolio and for whom this
       * would be every event in the system.
       */
      client_events: { id: string; name: string }[];
      must_change_password: boolean;
      mfa_enrolled: boolean;
      /**
       * Staff, or a speaker (D-146). A speaker account signs in on the same site with a
       * password, holds no event role — so the deny-by-default staff gate refuses it every
       * staff route — and reaches only its own presentations, matched by email on every event.
       */
      account_kind: "staff" | "speaker";
      /** Which kind of DXG account (D-151): admin (root), support staff or technician. Null for a speaker. */
      staff_kind: "root_admin" | "support" | "technician" | "client" | null;
    }
  | { kind: "presenter"; speaker_id: string; email: string | null; display_name: string; event_id: string; client_id: string };

type Attempt = {
  kind: "staff" | "presenter";
  identifier: string;
  outcome:
    | "success"
    | "bad_credentials"
    | "locked"
    | "unknown_identity"
    | "expired"
    | "revoked"
    | "mfa_required"
    | "bad_mfa_code"
    | "mfa_recovery_used";
  ip?: string | undefined;
  userAgent?: string | undefined;
  detail?: Record<string, unknown>;
};

async function record(tx: pg.PoolClient, attempt: Attempt): Promise<void> {
  await tx.query(
    `INSERT INTO pmp.auth_attempts (kind, identifier, outcome, ip, user_agent, detail)
     VALUES ($1,$2,$3,$4::inet,$5,$6)`,
    [
      attempt.kind,
      attempt.identifier.slice(0, 320),
      attempt.outcome,
      attempt.ip ?? null,
      attempt.userAgent?.slice(0, 500) ?? null,
      JSON.stringify(attempt.detail ?? {}),
    ],
  );
}

async function openSession(
  tx: pg.PoolClient,
  input: {
    kind: "staff" | "presenter";
    userId?: string;
    speakerId?: string;
    clientId?: string;
    ip?: string | undefined;
    userAgent?: string | undefined;
  },
): Promise<string> {
  const token = generateSessionToken();
  const now = Date.now();
  await tx.query(
    `INSERT INTO pmp.auth_sessions
       (kind, user_id, speaker_id, client_id, token_hash, idle_expires_at, absolute_expires_at, ip, user_agent)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8::inet,$9)`,
    [
      input.kind,
      input.userId ?? null,
      input.speakerId ?? null,
      input.clientId ?? null,
      hashSecret(token),
      new Date(now + IDLE_MINUTES[input.kind] * 60_000),
      new Date(now + ABSOLUTE_MINUTES[input.kind] * 60_000),
      input.ip ?? null,
      input.userAgent?.slice(0, 500) ?? null,
    ],
  );
  return token;
}

/**
 * Which half of the sign-in was wrong is said (D-199, the client's request): "no account
 * uses this email" and "that password is not correct" are different fixes, and one
 * shared sentence left people retyping the half that was right. That does tell someone
 * probing the form which addresses have accounts; what keeps that from being worth much
 * is the lockout after five wrong passwords and the six-digit code every staff account
 * needs after its password. A missing account still costs a full hash, so the answer's
 * timing adds nothing to its words. The code stays `auth.invalid_credentials` (a 401);
 * `detail.field` says which field to fix.
 */
const NO_ACCOUNT: DomainError = {
  code: "auth.invalid_credentials",
  message: `No account uses this email address. Check it for typos, or ask a ${SECURITY.admin} to create your account.`,
  detail: { field: "email", reason: "no_account" },
};

const INACTIVE_ACCOUNT: DomainError = {
  code: "auth.invalid_credentials",
  message: `This account has been turned off. Ask a ${SECURITY.admin} to turn it back on.`,
  detail: { field: "email", reason: "inactive" },
};

function wrongPassword(failedLogins: number, now: Date): DomainError {
  const left = Math.max(0, 5 - failedLogins);
  const until = lockoutFor(failedLogins, now);
  const after = until
    ? ` Your account is now locked for ${agoWords(Math.max(60, (until.getTime() - now.getTime()) / 1000))}.`
    : left <= 2
      ? ` ${left} more wrong ${left === 1 ? "try" : "tries"} and your account will be locked for a while.`
      : "";
  return {
    code: "auth.invalid_credentials",
    message: `That password is not correct.${after} Use "Forgotten your password?" if you can't remember it.`,
    detail: { field: "password", reason: until ? "locked" : "wrong_password", attempts_left: left },
  };
}

export type LoginOutcome =
  | { step: "signed_in"; token: string; principal: Principal }
  /** Password accepted; nothing is granted until the second factor is answered. */
  | { step: "mfa_required"; challenge: string };

export async function staffLogin(
  tx: pg.PoolClient,
  input: { email: string; password: string; ip?: string | undefined; userAgent?: string | undefined },
): Promise<Result<LoginOutcome, DomainError>> {
  const email = input.email.trim().toLowerCase();
  const { rows } = await tx.query<{
    id: string;
    email: string;
    display_name: string;
    password_hash: string | null;
    must_change_password: boolean;
    failed_logins: number;
    locked_until: Date | null;
    is_active: boolean;
  }>(
    // A former speaker support staff sign-in (D-156, retired by D-159) never opens again.
    `SELECT u.id, u.email::text, u.display_name, u.password_hash, u.must_change_password,
            u.failed_logins, u.locked_until,
            (u.is_active AND u.assists_user_id IS NULL) AS is_active
       FROM pmp.users u WHERE lower(u.email::text) = $1`,
    [email],
  );
  const user = rows[0];

  if (!user || !user.is_active) {
    // Still spend the time hashing, so a missing account is not faster to probe.
    await verifyPassword(input.password, "scrypt$32768$8$1$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=");
    await record(tx, { kind: "staff", identifier: email, outcome: "unknown_identity", ip: input.ip, userAgent: input.userAgent });
    return err(user ? INACTIVE_ACCOUNT : NO_ACCOUNT);
  }

  const now = new Date();
  const lock = lockoutState(user.locked_until, user.failed_logins, now);
  if (lock.locked) {
    await record(tx, { kind: "staff", identifier: email, outcome: "locked", ip: input.ip, userAgent: input.userAgent });
    return err({
      code: "auth.locked",
      // A28: the API knows nothing of the reader's time zone, so the wait is said as a
      // length of time ("in 12 minutes"), never as a UTC clock time.
      message: `Too many failed attempts. Try again in ${agoWords(Math.max(60, (lock.until!.getTime() - now.getTime()) / 1000))}, or ask a ${SECURITY.admin} to unlock your account.`,
    });
  }

  if (!(await verifyPassword(input.password, user.password_hash))) {
    const failed = user.failed_logins + 1;
    await tx.query(`UPDATE pmp.users SET failed_logins = $1, locked_until = $2 WHERE id = $3`, [
      failed,
      lockoutFor(failed, now),
      user.id,
    ]);
    await record(tx, {
      kind: "staff",
      identifier: email,
      outcome: "bad_credentials",
      ip: input.ip,
      userAgent: input.userAgent,
      detail: { failed_logins: failed },
    });
    return err(wrongPassword(failed, now));
  }

  await tx.query(`UPDATE pmp.users SET failed_logins = 0, locked_until = NULL WHERE id = $1`, [user.id]);

  // A correct password is half of a sign-in for an enrolled account.
  if (await isEnrolled(tx, user.id)) {
    const challenge = await openChallenge(tx, user.id, { ip: input.ip, userAgent: input.userAgent });
    await record(tx, {
      kind: "staff",
      identifier: email,
      outcome: "mfa_required",
      ip: input.ip,
      userAgent: input.userAgent,
    });
    return ok({ step: "mfa_required", challenge });
  }

  const token = await openSession(tx, { kind: "staff", userId: user.id, ip: input.ip, userAgent: input.userAgent });
  await record(tx, { kind: "staff", identifier: email, outcome: "success", ip: input.ip, userAgent: input.userAgent });

  return ok({ step: "signed_in", token, principal: await principalFor(tx, user.id) });
}

/** Builds the principal for an established session. */
export async function principalFor(tx: pg.PoolClient, userId: string): Promise<Principal> {
  const { rows } = await tx.query<{
    id: string;
    email: string;
    display_name: string;
    must_change_password: boolean;
    mfa_enrolled: boolean;
    is_root_admin: boolean;
    account_kind: "staff" | "speaker";
    staff_kind: "support" | "technician" | "client";
  }>(
    `SELECT u.id, u.email::text, u.display_name, u.must_change_password,
            (u.mfa_enrolled_at IS NOT NULL) AS mfa_enrolled, u.is_root_admin, u.account_kind, u.staff_kind
       FROM pmp.users u
      WHERE u.id = $1`,
    [userId],
  );
  const user = rows[0]!;
  // A speaker account holds no role anywhere (D-146): it is not staff, whatever the
  // event_roles table might one day say, so nothing is read for it.
  const roles = user.account_kind === "speaker" ? [] : await rolesFor(tx, user.id);
  // Root admin is a property of the account (D-100); `platform_admin` in `roles` is how
  // the rest of the API — which already treats that role as platform-wide — sees it.
  if (user.is_root_admin && !roles.includes("platform_admin")) roles.push("platform_admin");
  // Only an account with no staff role at all needs somewhere to be sent: staff land
  // on the portfolio. Asking the question this way also means a future hybrid account
  // is treated as staff, which is the safer of the two guesses.
  const clientOnly = roles.length > 0 && roles.every((role) => CLIENT_ROLES.includes(role));
  return {
    kind: "staff",
    user_id: user.id,
    email: user.email,
    display_name: user.display_name,
    roles,
    is_root_admin: user.is_root_admin,
    event_roles: user.account_kind === "speaker" ? [] : await eventRolesFor(tx, user.id),
    client_ids: user.account_kind === "speaker" ? [] : await clientsFor(tx, user.id),
    client_events: clientOnly ? await clientEventsFor(tx, user.id) : [],
    must_change_password: user.must_change_password,
    mfa_enrolled: user.mfa_enrolled,
    account_kind: user.account_kind,
    staff_kind: user.account_kind === "speaker" ? null : user.is_root_admin ? "root_admin" : user.staff_kind,
  };
}

/** Opens the session once the second factor has been answered. */
export async function completeMfaLogin(
  tx: pg.PoolClient,
  userId: string,
  context: { ip?: string | undefined; userAgent?: string | undefined },
): Promise<{ token: string; principal: Principal }> {
  const token = await openSession(tx, { kind: "staff", userId, ip: context.ip, userAgent: context.userAgent });
  const principal = await principalFor(tx, userId);
  await record(tx, {
    kind: "staff",
    identifier: principal.kind === "staff" ? principal.email : userId,
    outcome: "success",
    ip: context.ip,
    userAgent: context.userAgent,
  });
  return { token, principal };
}

/**
 * The roles this account holds anywhere — the flat set that answers "is this staff" and
 * "may this account create an event". A practice event's role is left out (D-116): being
 * project manager of your own practice event must not make a room technician a manager
 * everywhere a flat question is asked. Roles *on* the practice event still apply there,
 * through `event_roles`.
 */
async function rolesFor(tx: pg.PoolClient, userId: string): Promise<EventRole[]> {
  const { rows } = await tx.query<{ role: EventRole }>(
    `SELECT DISTINCT er.role FROM pmp.event_roles er JOIN pmp.events e ON e.id = er.event_id
      WHERE er.user_id = $1 AND er.role <> 'platform_admin' AND NOT e.is_practice`,
    [userId],
  );
  return rows.map((row) => row.role);
}

/** Every (event, role) pair this account holds — the basis for event scoping. */
async function eventRolesFor(
  tx: pg.PoolClient,
  userId: string,
): Promise<{ event_id: string; role: EventRole }[]> {
  const { rows } = await tx.query<{ event_id: string; role: EventRole }>(
    `SELECT event_id, role FROM pmp.event_roles WHERE user_id = $1 AND role <> 'platform_admin'`,
    [userId],
  );
  return rows;
}

/** The roles that make an account a client's, not DXG's. */
const CLIENT_ROLES: EventRole[] = ["client_event_admin", "scoped_reviewer"];

/**
 * The events this account holds a *client* role on. Only asked for when the account
 * has no staff role, so the query stays small and DXG staff never carry it.
 */
async function clientEventsFor(tx: pg.PoolClient, userId: string): Promise<{ id: string; name: string }[]> {
  const { rows } = await tx.query<{ id: string; name: string }>(
    `SELECT DISTINCT e.id, e.name
       FROM pmp.event_roles er JOIN pmp.events e ON e.id = er.event_id
      WHERE er.user_id = $1 AND er.role IN ('client_event_admin', 'scoped_reviewer')
      ORDER BY e.name`,
    [userId],
  );
  return rows;
}

/** Which clients this account touches, used to scope client-side accounts. */
async function clientsFor(tx: pg.PoolClient, userId: string): Promise<string[]> {
  const { rows } = await tx.query<{ client_id: string }>(
    `SELECT DISTINCT e.client_id
       FROM pmp.event_roles er JOIN pmp.events e ON e.id = er.event_id
      WHERE er.user_id = $1
      UNION
     SELECT DISTINCT cg.client_id FROM pmp.client_grants cg WHERE cg.user_id = $1`,
    [userId],
  );
  return rows.map((row) => row.client_id);
}

/**
 * Presenters sign in with the email DXG holds for them plus the access code DXG
 * generated. The same code is what the emailed link carries, so a presenter who
 * lost the email can still get in by typing it (FR-SPK, M06).
 */
export async function presenterLogin(
  tx: pg.PoolClient,
  input: { email: string; code: string; ip?: string | undefined; userAgent?: string | undefined },
): Promise<Result<{ token: string; principal: Principal }, DomainError>> {
  const email = input.email.trim().toLowerCase();
  const raw = input.code.trim();
  const normalised = normaliseCode(raw);
  if (!email || !normalised) {
    return err({ code: "auth.invalid_credentials", message: "Enter your email address and access code." });
  }

  /*
   * Both forms of the credential, because there are two kinds of them (D-059).
   *
   * An **access code** is read off a screen and typed, so it is stored normalised:
   * `normaliseCode` folds case, strips the grouping dashes and repairs the characters
   * people confuse — O for 0, I and L for 1. A **magic-link token** is a UUID that
   * nobody types; the invitation and reminder mails carry it in the URL, and it is
   * stored exactly as minted.
   *
   * Only the normalised form was looked up, so a magic link could never work: the
   * UUID went through `normaliseCode` on the way in — uppercased, dashes stripped,
   * every O and I rewritten — and hashed to something the row had never held. Following
   * a link pre-filled the code and the portal then said the code was wrong, which is
   * the worst version of a bug, because the speaker has no reason to doubt the link.
   *
   * Trying both costs one extra hash and repairs the links already in people's inboxes,
   * where re-minting them in the code alphabet would not.
   */
  const candidates = [hashSecret(normalised)];
  if (raw !== normalised) candidates.push(hashSecret(raw));

  const { rows } = await tx.query<{
    token_id: string;
    speaker_id: string;
    speaker_email: string | null;
    full_name: string;
    event_id: string;
    client_id: string;
    expires_at: Date;
    revoked_at: Date | null;
  }>(
    `SELECT st.id AS token_id, sp.id AS speaker_id, sp.email::text AS speaker_email, sp.full_name,
            st.event_id, st.client_id, st.expires_at, st.revoked_at
       FROM pmp.speaker_tokens st
       JOIN pmp.speakers sp ON sp.id = st.speaker_id
      WHERE st.token_hash = ANY($1::bytea[]) AND sp.merged_into IS NULL AND sp.removed_at IS NULL`,
    [candidates],
  );
  const token = rows[0];

  if (!token || (token.speaker_email ?? "").toLowerCase() !== email) {
    await record(tx, { kind: "presenter", identifier: email, outcome: "unknown_identity", ip: input.ip, userAgent: input.userAgent });
    return err({
      code: "auth.invalid_credentials",
      message: "That email and access code don't match. Check the details DXG sent you.",
    });
  }
  if (token.revoked_at) {
    await record(tx, { kind: "presenter", identifier: email, outcome: "revoked", ip: input.ip, userAgent: input.userAgent });
    return err({ code: "auth.revoked", message: "That access code has been withdrawn. Ask the DXG team for a new one." });
  }
  if (token.expires_at < new Date()) {
    await record(tx, { kind: "presenter", identifier: email, outcome: "expired", ip: input.ip, userAgent: input.userAgent });
    return err({ code: "auth.expired", message: "That access code has expired. Ask the DXG team for a new one." });
  }

  await tx.query(`UPDATE pmp.speaker_tokens SET last_used_at = now() WHERE id = $1`, [token.token_id]);
  const session = await openSession(tx, {
    kind: "presenter",
    speakerId: token.speaker_id,
    clientId: token.client_id,
    ip: input.ip,
    userAgent: input.userAgent,
  });
  await record(tx, { kind: "presenter", identifier: email, outcome: "success", ip: input.ip, userAgent: input.userAgent });

  return ok({
    token: session,
    principal: {
      kind: "presenter",
      speaker_id: token.speaker_id,
      email: token.speaker_email,
      display_name: token.full_name,
      event_id: token.event_id,
      client_id: token.client_id,
    },
  });
}

/** Resolves a session cookie, sliding the idle window but never the absolute one. */
export async function resolveSession(tx: pg.PoolClient, token: string): Promise<Principal | null> {
  const { rows } = await tx.query<{
    id: string;
    kind: "staff" | "presenter";
    user_id: string | null;
    speaker_id: string | null;
    idle_expires_at: Date;
    absolute_expires_at: Date;
  }>(
    `SELECT id, kind, user_id, speaker_id, idle_expires_at, absolute_expires_at
       FROM pmp.auth_sessions WHERE token_hash = $1 AND revoked_at IS NULL`,
    [hashSecret(token)],
  );
  const session = rows[0];
  if (!session) return null;

  const now = new Date();
  if (session.idle_expires_at < now || session.absolute_expires_at < now) {
    await tx.query(`UPDATE pmp.auth_sessions SET revoked_at = now() WHERE id = $1`, [session.id]);
    return null;
  }

  await tx.query(
    `UPDATE pmp.auth_sessions
        SET last_seen_at = now(),
            idle_expires_at = LEAST($2::timestamptz, absolute_expires_at)
      WHERE id = $1`,
    [session.id, new Date(now.getTime() + IDLE_MINUTES[session.kind] * 60_000)],
  );

  if (session.kind === "staff" && session.user_id) {
    const { rows: userRows } = await tx.query<{
      id: string;
      email: string;
      display_name: string;
      must_change_password: boolean;
      is_active: boolean;
    }>(`SELECT id, email::text, display_name, must_change_password, is_active FROM pmp.users WHERE id = $1`, [
      session.user_id,
    ]);
    const user = userRows[0];
    if (!user || !user.is_active) return null;
    return principalFor(tx, user.id);
  }

  if (session.speaker_id) {
    const { rows: speakerRows } = await tx.query<{
      id: string;
      email: string | null;
      full_name: string;
      event_id: string;
      client_id: string;
    }>(
      `SELECT id, email::text, full_name, event_id, client_id
         FROM pmp.speakers WHERE id = $1 AND merged_into IS NULL AND removed_at IS NULL`,
      [session.speaker_id],
    );
    const speaker = speakerRows[0];
    if (!speaker) return null;
    return {
      kind: "presenter",
      speaker_id: speaker.id,
      email: speaker.email,
      display_name: speaker.full_name,
      event_id: speaker.event_id,
      client_id: speaker.client_id,
    };
  }

  return null;
}

export async function logout(tx: pg.PoolClient, token: string): Promise<void> {
  await tx.query(`UPDATE pmp.auth_sessions SET revoked_at = now() WHERE token_hash = $1 AND revoked_at IS NULL`, [
    hashSecret(token),
  ]);
}

/* ── credential issuance (there is no signup; DXG creates everything) ─────── */

export async function createStaffUser(
  tx: pg.PoolClient,
  actor: Actor,
  input: { email: string; displayName: string; password?: string; accountType?: "root_admin" | "support" | "technician" | "client" | "staff" },
): Promise<Result<{ user_id: string; account_type: "root_admin" | "support" | "technician" | "client"; emailed_to: string | null }, DomainError>> {
  // Only a root admin makes accounts (D-100): staff see their own events, not the people list.
  if (!hasAnyRole(actor, ["platform_admin"])) {
    return err({
      code: "auth.forbidden",
      message: `Only a ${SECURITY.admin} can create accounts.`,
    });
  }
  // "staff" is the old name for support staff (D-151), still accepted.
  const accountType = input.accountType === "staff" || !input.accountType ? "support" : input.accountType;
  if (accountType !== "support" && accountType !== "technician" && accountType !== "client" && accountType !== "root_admin") {
    return err({ code: "auth.bad_account_type", message: "Choose an access level: DXG Admin, DXG Support staff, DXG Technician staff or Client access." });
  }
  const email = input.email.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return err({ code: "auth.bad_email", message: "That doesn't look like an email address." });
  }

  const { rows: existing } = await tx.query(`SELECT id FROM pmp.users WHERE lower(email::text) = $1`, [email]);
  if (existing[0]) {
    return err({ code: "auth.email_taken", message: "An account already exists for that email address." });
  }

  // A generated password is emailed to the account itself (D-100) and must be changed on
  // first use. A caller-chosen one (the test harness) is not emailed — the caller has it.
  const temporary = input.password ?? `${generateAccessCode(4, 4)}`;
  const problem = checkPassword(temporary);
  if (problem) return err({ code: `auth.${problem.code}`, message: problem.message });

  const displayName = input.displayName.trim() || email;
  const { rows } = await tx.query<{ id: string }>(
    `INSERT INTO pmp.users (email, display_name, password_hash, password_set_at, must_change_password, is_root_admin, staff_kind)
     VALUES ($1::citext, $2, $3, now(), true, $4, $5) RETURNING id`,
    [email, displayName, await hashPassword(temporary), accountType === "root_admin", accountType === "root_admin" ? "support" : accountType],
  );
  const userId = rows[0]!.id;

  if (!input.password) {
    await queueTemporaryPasswordEmail(tx, {
      to: email,
      displayName,
      temporaryPassword: temporary,
      reason: "created",
      accountType,
    });
  }
  await appendAudit(tx, {
    partitionId: userId,
    clientId: userId,
    actorUserId: actor.id,
    action: "admin.account_created",
    subjectType: "user",
    subjectId: userId,
    detail: { account_type: accountType, emailed: !input.password },
  });

  return ok({ user_id: userId, account_type: accountType, emailed_to: input.password ? null : email });
}

export type SpeakerAccountResult = {
  user_id: string;
  email: string;
  /**
   * `created` with the temporary password emailed; `reissued` when an unused sign-in got a
   * fresh temporary password; `existing` when the speaker has already chosen a password.
   */
  outcome: "created" | "reissued" | "existing";
};

export type SpeakerSignIn = {
  user_id: string;
  email: string;
  /**
   * `created`: a new account with a temporary password. `reissued`: the account exists but
   * its temporary password was never changed, so a fresh one replaces it. `active`: the
   * speaker has chosen a password — nothing to issue. `staff`: the address is a staff
   * member's; they sign in as they always do. `pending` (D-179): the temporary password was
   * never changed, but this send isn't the place for a new one — the speaker has the one they
   * were sent, or "Forgotten your password?".
   */
  outcome: "created" | "reissued" | "active" | "staff" | "pending";
  temporary_password: string | null;
};

/**
 * The speaker's sign-in behind every invitation (D-147): makes the account for an email
 * address if there is none, or reissues the temporary password of one never used, and
 * hands the password back so the email that carries it can be written by the caller.
 * Nothing is emailed here. The password lives only in that email: the caller stores a
 * redacted copy and marks the outbox row sensitive.
 */
export async function ensureSpeakerSignIn(
  tx: pg.PoolClient,
  input: {
    email: string;
    displayName: string;
    eventId: string;
    clientId: string;
    actorUserId?: string | undefined;
    /**
     * Replace an unused temporary password with a fresh one (the default) — for an explicit
     * "send the sign-in". The invitation and reminder batches pass false (D-179): a password is
     * emailed when the sign-in is made, not again with every reminder.
     */
    reissue?: boolean;
  },
): Promise<SpeakerSignIn> {
  const email = input.email.trim().toLowerCase();
  const { rows: existing } = await tx.query<{ id: string; account_kind: string; must_change_password: boolean; assists: boolean; is_active: boolean }>(
    `SELECT id, account_kind, must_change_password, (assists_user_id IS NOT NULL) AS assists, is_active FROM pmp.users
      WHERE lower(email::text) = $1 AND deleted_at IS NULL`,
    [email],
  );
  /*
   * Addresses are unique across accounts, closed ones included. A former speaker support staff
   * address (D-156, retired by D-159) that turns out to be a speaker's own becomes that
   * speaker's sign-in (no longer assisting anyone); any other closed account stays closed, as
   * staff ones do.
   */
  if (existing[0] && !existing[0].is_active) {
    if (existing[0].account_kind !== "speaker" || !existing[0].assists) {
      return { user_id: existing[0].id, email, outcome: "staff", temporary_password: null };
    }
    await tx.query(`UPDATE pmp.users SET is_active = true, assists_user_id = NULL, must_change_password = true WHERE id = $1`, [existing[0].id]);
    existing[0].assists = false;
    existing[0].must_change_password = true;
  }
  const found = existing[0];
  if (found && found.account_kind !== "speaker") return { user_id: found.id, email, outcome: "staff", temporary_password: null };
  if (found && !found.must_change_password) return { user_id: found.id, email, outcome: "active", temporary_password: null };
  if (found && input.reissue === false) return { user_id: found.id, email, outcome: "pending", temporary_password: null };

  const temporary = `${generateAccessCode(4, 4)}`;
  const hash = await hashPassword(temporary);
  if (found) {
    // A temporary password never used is replaced, and any session on it ends.
    await tx.query(
      `UPDATE pmp.users SET password_hash = $1, password_set_at = now(), must_change_password = true,
              failed_logins = 0, locked_until = NULL WHERE id = $2`,
      [hash, found.id],
    );
    await tx.query(`UPDATE pmp.auth_sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL`, [found.id]);
    await appendAudit(tx, {
      partitionId: input.eventId,
      clientId: input.clientId,
      ...(input.actorUserId ? { actorUserId: input.actorUserId } : {}),
      action: "auth.speaker_sign_in_reissued",
      subjectType: "user",
      subjectId: found.id,
      detail: { email },
    });
    return { user_id: found.id, email, outcome: "reissued", temporary_password: temporary };
  }

  const { rows: created } = await tx.query<{ id: string }>(
    `INSERT INTO pmp.users (email, display_name, password_hash, password_set_at, must_change_password, account_kind)
     VALUES ($1::citext, $2, $3, now(), true, 'speaker') RETURNING id`,
    [email, input.displayName.trim() || email, hash],
  );
  const userId = created[0]!.id;
  await appendAudit(tx, {
    partitionId: input.eventId,
    clientId: input.clientId,
    ...(input.actorUserId ? { actorUserId: input.actorUserId } : {}),
    action: "auth.speaker_account_created",
    subjectType: "user",
    subjectId: userId,
    detail: { email },
  });
  return { user_id: userId, email, outcome: "created", temporary_password: temporary };
}

/**
 * Gives a speaker a persistent sign-in (D-146) on its own, with the bare sign-in email —
 * the invitation (`sendUploadLink`, D-147) is the usual way, since it names their talks
 * too. Kept for a speaker who is not on a presentation yet.
 *
 * The same role as issuing an access code: a sign-in is a credential, and anyone who can
 * mint one can mint the other.
 */
export async function createSpeakerAccount(
  tx: pg.PoolClient,
  actor: Actor,
  input: { speakerId: string; eventId: string },
): Promise<Result<SpeakerAccountResult, DomainError>> {
  if (!hasAnyRole(actor, atLeast("srr_technician"))) {
    return err({
      code: "auth.forbidden",
      message: "Only a Speaker Ready Room technician, a manager or a DXG Admin can create a speaker's sign-in.",
    });
  }
  const { rows } = await tx.query<{ id: string; full_name: string; email: string | null; client_id: string }>(
    `SELECT id, full_name, email::text, client_id FROM pmp.speakers
      WHERE id = $1 AND event_id = $2 AND merged_into IS NULL AND removed_at IS NULL`,
    [input.speakerId, input.eventId],
  );
  const speaker = rows[0];
  if (!speaker) return err({ code: "speakers.not_found", message: "This speaker no longer exists — it may have been removed. Refresh the page." });
  const email = (speaker.email ?? "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return err({ code: "auth.bad_email", message: "Add the speaker's email address first — the sign-in is sent there." });
  }

  const signIn = await ensureSpeakerSignIn(tx, {
    email,
    displayName: speaker.full_name,
    eventId: input.eventId,
    clientId: speaker.client_id,
    actorUserId: actor.id,
  });
  // A staff address is never turned into a speaker's: the person already signs in.
  if (signIn.outcome === "staff") {
    return err({ code: "auth.email_taken", message: "That address already belongs to a DXG staff account." });
  }
  if (signIn.temporary_password) {
    await queueSpeakerSignInEmail(tx, { to: email, displayName: speaker.full_name, temporaryPassword: signIn.temporary_password });
  }
  // This send reissues, so "pending" can't come back; were it to, the sign-in exists.
  return ok({
    user_id: signIn.user_id,
    email,
    outcome: signIn.outcome === "active" || signIn.outcome === "pending" ? "existing" : signIn.outcome,
  });
}

export async function changeOwnPassword(
  tx: pg.PoolClient,
  userId: string,
  input: { currentPassword: string; newPassword: string },
  /** The session making the change, which stays signed in (D-108). */
  keepToken?: string,
): Promise<Result<{ changed: true }, DomainError>> {
  const { rows } = await tx.query<{ password_hash: string | null; must_change_password: boolean }>(
    `SELECT password_hash, must_change_password FROM pmp.users WHERE id = $1`,
    [userId],
  );
  if (!rows[0] || !(await verifyPassword(input.currentPassword, rows[0].password_hash))) {
    return err({ code: "auth.invalid_credentials", message: "Your current password is not correct." });
  }
  const problem = checkPassword(input.newPassword);
  if (problem) return err({ code: `auth.${problem.code}`, message: problem.message });

  // Keeping the same password is not a change. It matters most in exactly the case
  // that reaches here first: an account signing in on a temporary password issued by
  // an administrator. That password was chosen by someone else, handed over out of
  // band, and is sitting in whatever chat or email carried it — so re-entering it as
  // the "new" one leaves the account precisely as exposed as before, while marking it
  // resolved. Compared against the stored hash rather than the plaintext, so it also
  // catches a reset link being used to re-set the current password.
  if (await verifyPassword(input.newPassword, rows[0].password_hash)) {
    return err({
      code: "auth.same_as_old",
      message: rows[0].must_change_password
        ? "Choose a password different from the temporary one. The temporary password was sent to you by someone else, so it is not private."
        : "Your new password must be different from your current one.",
    });
  }

  await tx.query(
    `UPDATE pmp.users
        SET password_hash = $1, password_set_at = now(), must_change_password = false,
            failed_logins = 0, locked_until = NULL
      WHERE id = $2`,
    [await hashPassword(input.newPassword), userId],
  );
  // Changing a password ends every other session for that account. The one making the
  // change stays signed in: a new account used to be sent back to the sign-in page right
  // after choosing its password, one more bounce before it could set up its sign-in app.
  await tx.query(
    `UPDATE pmp.auth_sessions SET revoked_at = now()
      WHERE user_id = $1 AND revoked_at IS NULL AND ($2::bytea IS NULL OR token_hash <> $2::bytea)`,
    [userId, keepToken ? hashSecret(keepToken) : null],
  );
  return ok({ changed: true });
}

export type IssuedCredential = {
  speaker_id: string;
  speaker: string;
  email: string | null;
  access_code: string;
  code_hint: string;
  link: string;
  expires_at: string;
};

/**
 * Generates a presenter's credential. Returned in full exactly once — afterwards
 * only the last four characters are stored, so staff can say which code is
 * current without the platform being able to reproduce it.
 */
export async function issuePresenterCredential(
  tx: pg.PoolClient,
  actor: Actor,
  input: { speakerId: string; portalBase: string; days?: number },
): Promise<Result<IssuedCredential, DomainError>> {
  if (!hasAnyRole(actor, atLeast("srr_technician"))) {
    return err({
      code: "auth.forbidden",
      message: "Only a Speaker Ready Room technician, a manager or a DXG Admin can issue a speaker's access code.",
    });
  }

  const { rows } = await tx.query<{
    id: string;
    full_name: string;
    email: string | null;
    event_id: string;
    client_id: string;
  }>(
    `SELECT id, full_name, email::text, event_id, client_id
       FROM pmp.speakers WHERE id = $1 AND merged_into IS NULL AND removed_at IS NULL`,
    [input.speakerId],
  );
  const speaker = rows[0];
  if (!speaker) return err({ code: "auth.speaker_not_found", message: "This speaker no longer exists — it may have been removed. Refresh the page." });

  // Only one live credential per presenter: issuing a new one retires the old.
  await tx.query(
    `UPDATE pmp.speaker_tokens SET revoked_at = now()
      WHERE speaker_id = $1 AND revoked_at IS NULL AND expires_at > now()`,
    [speaker.id],
  );

  const code = generateAccessCode();
  const expires = new Date(Date.now() + (input.days ?? 45) * 86_400_000);
  await tx.query(
    `INSERT INTO pmp.speaker_tokens
       (speaker_id, event_id, client_id, kind, token_hash, expires_at, code_hint, issued_by)
     VALUES ($1,$2,$3,'access_code',$4,$5,$6,$7)`,
    [speaker.id, speaker.event_id, speaker.client_id, hashSecret(normaliseCode(code)), expires, code.slice(-4), actor.id],
  );

  await appendAudit(tx, {
    partitionId: speaker.event_id,
    clientId: speaker.client_id,
    actorUserId: actor.id,
    action: "auth.credential_issued",
    subjectType: "speaker",
    subjectId: speaker.id,
    detail: { code_hint: code.slice(-4), expires_at: expires.toISOString() },
  });

  return ok({
    speaker_id: speaker.id,
    speaker: speaker.full_name,
    email: speaker.email,
    access_code: code,
    code_hint: code.slice(-4),
    link: `${input.portalBase}/t/${encodeURIComponent(code)}`,
    expires_at: expires.toISOString(),
  });
}

export async function revokePresenterCredential(
  tx: pg.PoolClient,
  actor: Actor,
  speakerId: string,
): Promise<Result<{ revoked: number }, DomainError>> {
  if (!hasAnyRole(actor, atLeast("srr_technician"))) {
    return err({ code: "auth.forbidden", message: "Only a Speaker Ready Room technician, a manager or a DXG Admin can withdraw a speaker's access code." });
  }
  const { rowCount } = await tx.query(
    `UPDATE pmp.speaker_tokens SET revoked_at = now() WHERE speaker_id = $1 AND revoked_at IS NULL`,
    [speakerId],
  );
  await tx.query(
    `UPDATE pmp.auth_sessions SET revoked_at = now() WHERE speaker_id = $1 AND revoked_at IS NULL`,
    [speakerId],
  );
  return ok({ revoked: rowCount ?? 0 });
}
