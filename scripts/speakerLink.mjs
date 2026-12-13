/**
 * Gives a speaker a sign-in for a demo, exactly as DXG does in the product: sign in as
 * staff, ask for the speaker's sign-in, and read the temporary password from the email it
 * sends — which in development is a file under `.data/mail`, never a real message.
 *
 * Speakers sign in with their email and a password (D-146, D-148); the old `/t/<token>`
 * links and access codes are retired, so this no longer prints a link.
 *
 *   npm run demo:link            # first speaker with an email
 *   npm run demo:link -- Osei    # by name, organisation or email
 */
import { setTimeout as sleep } from "node:timers/promises";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { totp } from "../packages/auth/src/totp.ts";

const API = process.env.API_BASE ?? "http://localhost:4000/api/v1";
const PORTAL = process.env.PORTAL_BASE ?? "http://localhost:3001";
const MAIL_DIR = path.join(process.env.FILE_ROOT ?? ".data", "mail");
const EMAIL = process.env.DXG_EMAIL ?? "m.vega@example.invalid";
const PASSWORD = process.env.DXG_PASSWORD ?? "dxg-development-password";
/** The secret every seeded account shares. Never leaves development; see seed.ts. */
const MFA_SECRET = process.env.DEV_MFA_SECRET ?? "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
const query = process.argv[2] ?? "";

/**
 * Cookies, by name, newest wins.
 *
 * Signing in takes two requests and they set different cookies — the first a
 * short-lived MFA challenge, the second the session. Concatenating everything the
 * server ever sent would send both, so they are kept in a map and the later value
 * replaces the earlier one.
 */
const jar = new Map();
const remember = (response) => {
  for (const entry of response.headers.getSetCookie?.() ?? []) {
    const [pair] = entry.split(";");
    const index = pair.indexOf("=");
    if (index > 0) jar.set(pair.slice(0, index), pair.slice(index + 1));
  }
};
const cookieHeader = () =>
  [...jar].map(([name, value]) => `${name}=${value}`).join("; ");

const post = (path, body) =>
  fetch(`${API}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: cookieHeader() },
    body: JSON.stringify(body ?? {}),
  });

/**
 * A code with enough of its window left to survive the round trip.
 *
 * TOTP steps every 30 seconds, and one generated in the last moment of a step is
 * routinely refused by the time it arrives. Waiting for the next step is a second or
 * two and removes the flake entirely.
 */
const freshCode = async () => {
  const left = 30 - Math.floor((Date.now() / 1000) % 30);
  if (left < 3) await sleep((left + 1) * 1000);
  return totp(MFA_SECRET);
};

const signIn = await post("/auth/login", { email: EMAIL, password: PASSWORD });
remember(signIn);
const started = await signIn.json().catch(() => ({}));

if (!signIn.ok) {
  console.error(
    `Could not sign in as ${EMAIL}: ${started.message ?? signIn.status}. ` +
      "Run `npm run db:seed` first, or set DXG_EMAIL / DXG_PASSWORD.",
  );
  process.exit(1);
}

/*
 * The second factor. A password alone returns 200 with `{step:"mfa_required"}` and no
 * session, which this script used to read as success — it then failed on the next
 * request and reported "No events — run db:seed first", blaming missing data for an
 * authentication that had never finished. Staff MFA became mandatory after the script
 * was written, so it had been broken ever since.
 */
if (started.step === "mfa_required") {
  let verified = await post("/auth/mfa/verify", { code: await freshCode() });
  let detail = verified.ok ? {} : await verified.json().catch(() => ({}));

  /*
   * A code may only be spent once, so running this twice inside the same 30-second
   * step is refused — which is the server being right and the script being annoying.
   * Waiting for the next step and trying again costs a few seconds and makes
   * `demo:link` safe to run back to back, which is how anyone preparing a demo uses it.
   */
  if (!verified.ok && detail.code === "mfa.code_reused") {
    await sleep((30 - Math.floor((Date.now() / 1000) % 30) + 1) * 1000);
    verified = await post("/auth/mfa/verify", { code: totp(MFA_SECRET) });
    detail = verified.ok ? {} : await verified.json().catch(() => ({}));
  }

  remember(verified);
  if (!verified.ok) {
    console.error(
      `Second factor refused for ${EMAIL}: ${detail.message ?? verified.status}. ` +
        "If this account uses a real authenticator, set DEV_MFA_SECRET to its secret.",
    );
    process.exit(1);
  }
}

const headers = { cookie: cookieHeader(), "content-type": "application/json" };

const eventsResponse = await fetch(`${API}/events`, { headers });
if (!eventsResponse.ok) {
  // Not the same thing as an empty database, and saying so sent people to re-seed a
  // database that was fine.
  console.error(`Signed in, but /events answered ${eventsResponse.status}. The session is not valid.`);
  process.exit(1);
}
const events = await eventsResponse.json();
if (!events.items?.length) {
  console.error("No events — run `npm run db:seed` first.");
  process.exit(1);
}

let found;
for (const event of events.items) {
  const speakers = await (
    await fetch(`${API}/events/${event.id}/speakers?q=${encodeURIComponent(query)}`, { headers })
  ).json();
  const candidate = speakers.items?.find((speaker) => speaker.email);
  if (candidate) {
    found = { event, speaker: candidate };
    break;
  }
}

if (!found) {
  console.error(
    query
      ? `No speaker with an email address matches "${query}" in any event.`
      : "No speaker with an email address exists yet.",
  );
  process.exit(1);
}

/*
 * The sign-in email is written by the dispatcher from the outbox, a moment after the
 * request returns, so the newest mail to the speaker written after it is waited for.
 */
const asked = Date.now();
const account = await fetch(`${API}/events/${found.event.id}/speakers/${found.speaker.id}/account`, { method: "POST", headers });
const outcome = await account.json().catch(() => ({}));
await fetch(`${API}/auth/logout`, { method: "POST", headers });

if (!account.ok) {
  console.error(`Could not give ${found.speaker.full_name} a sign-in: ${outcome.message ?? account.status}`);
  process.exit(1);
}

console.error(`${found.speaker.full_name} · ${found.event.name}`);
console.error(`sign in at ${PORTAL}/login`);
console.error(`email:    ${outcome.email}`);

if (outcome.outcome === "existing") {
  console.error(
    "This speaker already has a sign-in, so no new password was sent. Use \"Forgotten your password?\" " +
      `on the speaker site; in development the reset email lands in ${MAIL_DIR}.`,
  );
  process.exit(0);
}

const passwordIn = (text) => /[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}/.exec(text)?.[0];
let password;
for (let tries = 0; tries < 30 && !password; tries += 1) {
  const names = (await readdir(MAIL_DIR).catch(() => [])).filter((name) => name.endsWith(".json"));
  for (const name of names) {
    const mail = JSON.parse(await readFile(path.join(MAIL_DIR, name), "utf8").catch(() => "{}"));
    if (mail.to !== outcome.email || Date.parse(mail.written_at ?? "") < asked - 1000) continue;
    password = passwordIn(`${mail.body ?? ""}`) ?? password;
  }
  if (!password) await sleep(1000);
}

if (!password) {
  console.error(`No sign-in email reached ${MAIL_DIR} — is the dispatcher running (npm run dev)?`);
  process.exit(1);
}
// The temporary password is development data; the speaker sets their own on first sign-in.
console.log(`password: ${password}`);
