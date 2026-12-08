import type pg from "pg";
import { BLOCK } from "@pmp/email";
import type { EmailLook } from "@pmp/email";
import { firstName } from "./firstName.ts";

/**
 * Account mail's HTML copy (D-198): the platform's own header, the password as a sign-in card
 * and a button to sign in. The text part is unchanged. The password lives in the text and in
 * the card; both go once the email has been sent (D-100, apps/dispatcher).
 */
function accountLook(input: {
  to: string;
  password: string;
  signIn: string;
  badge: NonNullable<EmailLook["badge"]>;
  heading: string;
  preheader: string;
}): EmailLook {
  return {
    platform: true,
    badge: input.badge,
    heading: input.heading,
    preheader: input.preheader,
    button: { label: "Sign in to DXG·PM", url: input.signIn },
    // The message says what happens at first sign-in, so the card does not repeat it.
    blocks: { sign_in: { email: input.to, password: input.password, hint: false } },
  };
}

/**
 * Emails a staff member the temporary password an administrator just issued (D-100).
 *
 * The password used to be shown once on screen for the administrator to pass on by
 * hand, which put it in whatever chat carried it. It now goes straight to the account's
 * own address. The outbox row is marked `sensitive`, so the dispatcher replaces the body
 * once the mail has gone and the password does not sit in the database afterwards.
 * It still has to be changed at first sign-in, and an authenticator set up.
 */
export async function queueTemporaryPasswordEmail(
  tx: pg.PoolClient,
  input: {
    to: string;
    displayName: string;
    temporaryPassword: string;
    reason: "created" | "reset";
    accountType: "root_admin" | "support" | "technician" | "client" | "staff";
  },
): Promise<void> {
  const signIn = `${process.env.STAFF_BASE ?? "http://localhost:3000"}/login`;
  const kindWords =
    input.accountType === "root_admin"
      ? "DXG Admin"
      : input.accountType === "technician"
        ? "DXG Technician staff"
        : input.accountType === "client"
          ? "Client access"
          : "DXG Support staff";
  const opening =
    input.reason === "created"
      ? [
          `A ${kindWords} account has been created for you on DXG·PM.`,
          "Sign in with this email address and the temporary password below:",
        ]
      : [
          "An administrator has reset the password on your DXG·PM account, and you have been signed out everywhere.",
          "Sign in with this temporary password:",
        ];

  const lines = (password: string[], link: string[], html = false) =>
    [
      `Hi ${firstName(input.displayName)},`,
      "",
      // The HTML copy's sign-in card says how to sign in, so it keeps only the first line.
      ...(html ? opening.slice(0, 1) : opening),
      "",
      ...password,
      ...link,
      "You will be asked to choose your own password straight away, and then to set up a sign-in app on your phone (such as Google Authenticator or 1Password) before you can use the platform.",
      "",
      "If you were not expecting this email, tell the DXG presentation team.",
      "",
      "The DXG presentation team",
    ].join("\n");
  await tx.query(`INSERT INTO pmp.outbox (topic, payload) VALUES ('email.send', $1)`, [
    JSON.stringify({
      to: input.to,
      subject: input.reason === "created" ? "Your DXG·PM account" : "Your DXG·PM password was reset",
      sensitive: true,
      body: lines([`    ${input.temporaryPassword}`, ""], [signIn, ""]),
      html_source: lines([BLOCK.sign_in, ""], [], true),
      look: accountLook({
        to: input.to,
        password: input.temporaryPassword,
        signIn,
        badge: input.reason === "created" ? { tone: "muted", text: "New account" } : { tone: "warn", text: "Security" },
        heading: input.reason === "created" ? "Your DXG·PM account is ready" : "Your password was reset",
        preheader:
          input.reason === "created"
            ? `Your ${kindWords} account is ready — your temporary password is inside.`
            : "An administrator reset your password and signed you out everywhere.",
      }),
    }),
  ]);
}

/**
 * Emails a speaker the temporary password for their new sign-in (D-146). Same shape as
 * the staff mail above and marked `sensitive` for the same reason; it differs in what it
 * promises — a speaker is asked to choose a password and nothing more, since no
 * authenticator is required of them.
 */
export async function queueSpeakerSignInEmail(
  tx: pg.PoolClient,
  input: { to: string; displayName: string; temporaryPassword: string },
): Promise<void> {
  // The speaker site (D-148), not the staff one.
  const signIn = `${process.env.PORTAL_BASE ?? "http://localhost:3001"}/login`;
  const lines = (password: string[], link: string[]) =>
    [
      `Hi ${firstName(input.displayName)},`,
      "",
      "The DXG presentation team has set up a sign-in for you on DXG·PM, where you can upload, update and download your presentations for every event you speak at.",
      "",
      ...(link.length ? ["Sign in with this email address and the temporary password below:", ""] : []),
      ...password,
      ...link,
      "You will be asked to choose your own password straight away.",
      "",
      "If you were not expecting this email, tell the DXG presentation team.",
      "",
      "The DXG presentation team",
    ].join("\n");
  await tx.query(`INSERT INTO pmp.outbox (topic, payload) VALUES ('email.send', $1)`, [
    JSON.stringify({
      to: input.to,
      subject: "Your DXG·PM speaker sign-in",
      sensitive: true,
      body: lines([`    ${input.temporaryPassword}`, ""], [signIn, ""]),
      html_source: lines([BLOCK.sign_in, ""], []),
      look: {
        ...accountLook({
          to: input.to,
          password: input.temporaryPassword,
          signIn,
          badge: { tone: "muted", text: "Speaker sign-in" },
          heading: "Your speaker sign-in",
          preheader: "Your sign-in for uploading your presentations.",
        }),
        button: { label: "Sign in", url: signIn },
      },
    }),
  ]);
}
