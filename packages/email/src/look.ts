/**
 * How every email looks (D-138, restyled by D-198).
 *
 * Speaker mail carries the event's banner on top. Under it: a status tag and a heading that
 * say in one glance what the email wants, then the message, then one button that takes the
 * speaker to sign in, and a footer naming the event. Account mail (passwords, sign-ins) has
 * the platform's own header instead of an event's.
 *
 * The message itself stays the plain text staff write in the template — this only wraps it.
 * A few merge fields are drawn as cards rather than lines of text (`blocks`): the speaker's
 * presentations, their sign-in, a reviewer's note and a receipt's details. The template marks
 * where each goes with a placeholder line (`BLOCK.presentations`, …) in the HTML copy of the
 * message; the plain-text part of the same email has the ordinary text there, so a mail client
 * that shows no HTML (or a speaker who prefers text) loses nothing.
 *
 * Email HTML is its own dialect: tables for layout, inline styles only, no web fonts, no
 * scripts. The banner is a 1200 px image drawn at 600 px so it is sharp on high-density
 * screens; with images blocked the layout still reads, with the event name as its alt text.
 */
export type Tone = "info" | "warn" | "danger" | "ok" | "muted";

export type TalkCard = { title: string; when: string; room: string | null };

export type EmailBlocks = {
  /** The speaker's presentations, one row each. */
  talks?: TalkCard[] | null | undefined;
  /** Shown as its own box under the presentations, when the message does not already say it. */
  deadline?: string | null | undefined;
  /** Who signs in, and the temporary password when this email carries one. */
  sign_in?: { email: string; password: string | null; /** The "you'll choose your own" line; off when the message says it. */ hint?: boolean } | null | undefined;
  /** A reviewer's message to the speaker. */
  note?: { from: string; text: string } | null | undefined;
  /** Label and value rows, e.g. a receipt. Values are text. */
  details?: [string, string][] | null | undefined;
};

export type EmailLook = {
  /** Public address of the event's email banner, or none for a plain header. */
  banner_url?: string | null | undefined;
  /** The one call to action, placed after the message. */
  button?: { label: string; url: string } | null | undefined;
  /** Shown as the banner's alt text and in the footer. */
  event_name?: string | null | undefined;
  /** "March 10–12, 2027" and the venue, for the footer (and the plain header). */
  event_dates?: string | null | undefined;
  event_venue?: string | null | undefined;
  /** The small coloured tag over the heading: "Action needed", "Changes needed", … */
  badge?: { tone: Tone; text: string } | null | undefined;
  heading?: string | null | undefined;
  /** The line a mail client shows next to the subject in the inbox. */
  preheader?: string | null | undefined;
  /** Account mail: the platform's header and a security footer, not an event's. */
  platform?: boolean | undefined;
  blocks?: EmailBlocks | null | undefined;
};

/** The placeholder line a block goes on, in the HTML copy of a message. */
export const BLOCK = {
  presentations: "[[pmp:presentations]]",
  sign_in: "[[pmp:sign_in]]",
  note: "[[pmp:note]]",
  details: "[[pmp:details]]",
  /** Where the button goes; without it, after the last card, or at the end. */
  button: "[[pmp:button]]",
} as const;
type BlockName = keyof typeof BLOCK;

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const INK = "#111827";
const TEXT = "#1f2937";
const MUTED = "#6b7280";
const LINE = "#e5e7eb";
const SOFT = "#f8fafc";
const TONES: Record<Tone, [string, string]> = {
  info: ["#eef2ff", "#3730a3"],
  warn: ["#fef3c7", "#92400e"],
  danger: ["#fee2e2", "#991b1b"],
  ok: ["#dcfce7", "#166534"],
  muted: ["#f3f4f6", "#374151"],
};

export function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/** Only web links become links: never `javascript:` or anything else a template could carry. */
const safeUrl = (url: string): string | null => (/^https?:\/\/[^\s<>"']+$/i.test(url) ? url : null);

/** Escaped text with its web addresses made clickable. */
function linkify(text: string): string {
  const parts = text.split(/(https?:\/\/[^\s<>"']+)/gi);
  return parts
    .map((part, index) => {
      if (index % 2 === 0) return escapeHtml(part);
      // A sentence's full stop or closing bracket is not part of the address.
      const trailing = /[.,;:!?)\]]+$/.exec(part)?.[0] ?? "";
      const url = safeUrl(part.slice(0, part.length - trailing.length));
      if (!url) return escapeHtml(part);
      return `<a href="${escapeHtml(url)}" style="color:${INK};text-decoration:underline">${escapeHtml(url)}</a>${escapeHtml(trailing)}`;
    })
    .join("");
}

const p = (inner: string) => `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:${TEXT}">${inner}</p>`;
const label = (text: string) =>
  `<div style="margin:0 0 8px;font-size:12px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:${MUTED}">${escapeHtml(text)}</div>`;

function card(inner: string, opts: { bg?: string; border?: string; left?: string } = {}): string {
  const left = opts.left ? `;border-left:4px solid ${opts.left}` : "";
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px;border-collapse:separate"><tr><td style="padding:16px 18px;background:${opts.bg ?? SOFT};border:1px solid ${opts.border ?? LINE};border-radius:10px${left}">${inner}</td></tr></table>${CARD_END}`;
}

function pill(tone: Tone, text: string): string {
  const [bg, fg] = TONES[tone];
  return `<span style="display:inline-block;padding:4px 10px;border-radius:999px;background:${bg};color:${fg};font-size:12px;font-weight:600;letter-spacing:.02em">${escapeHtml(text)}</span>`;
}

function talksCard(talks: TalkCard[]): string {
  const rows = talks
    .map((talk, index) => {
      const room = talk.room ? escapeHtml(talk.room) : `<span style="color:#b45309">Room to be confirmed</span>`;
      const top = index > 0 ? `padding-top:12px;margin-top:12px;border-top:1px solid ${LINE};` : "";
      return `<div style="${top}"><div style="font-size:15px;font-weight:600;line-height:1.4;color:${INK}">${escapeHtml(talk.title)}</div><div style="margin-top:2px;font-size:13px;line-height:1.5;color:${MUTED}">${escapeHtml(talk.when)} &nbsp;·&nbsp; ${room}</div></div>`;
    })
    .join("");
  return card(`${label(talks.length > 1 ? `Your ${talks.length} presentations` : "Your presentation")}${rows}`);
}

function deadlineCard(deadline: string): string {
  return card(
    `<div style="font-size:12px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:#92400e">Upload deadline</div><div style="margin-top:4px;font-size:17px;font-weight:700;color:${INK}">${escapeHtml(deadline)}</div>`,
    { bg: "#fffbeb", border: "#fde68a" },
  );
}

function signInCard(signIn: { email: string; password: string | null; hint?: boolean }): string {
  const email = `<div style="font-size:13px;color:${MUTED}">Email</div><div style="margin:2px 0 12px;font-size:15px;font-weight:600;color:${INK};word-break:break-all">${escapeHtml(signIn.email)}</div>`;
  if (!signIn.password) {
    return card(
      `${label("Your sign-in")}${email}<div style="font-size:14px;line-height:1.6;color:${TEXT}">Use your password — the one we sent when your sign-in was made, or your own if you've changed it.</div><div style="margin-top:6px;font-size:13px;line-height:1.5;color:${MUTED}">Can't find it? Use <b>Forgotten your password?</b> on the sign-in page.</div>`,
    );
  }
  return card(
    `${label("Your sign-in")}${email}<div style="font-size:13px;color:${MUTED}">Temporary password</div><div style="margin-top:4px"><span style="display:inline-block;white-space:nowrap;padding:8px 12px;background:#ffffff;border:1px dashed #9ca3af;border-radius:6px;font-family:'SFMono-Regular',Menlo,Consolas,monospace;font-size:17px;font-weight:600;letter-spacing:.06em;color:${INK}">${escapeHtml(signIn.password)}</span></div>${signIn.hint === false ? "" : `<div style="margin-top:12px;font-size:13px;line-height:1.5;color:${MUTED}">You'll choose your own password the first time you sign in.</div>`}`,
  );
}

function noteCard(note: { from: string; text: string }): string {
  const text = note.text
    .replace(/\r\n?/g, "\n")
    .trim()
    .split("\n")
    .map(linkify)
    .join("<br>");
  return card(`${label(`Note from ${note.from}`)}<div style="font-size:15px;line-height:1.6;color:${TEXT}">${text}</div>`, {
    bg: "#ffffff",
    left: "#f59e0b",
  });
}

function detailsCard(rows: [string, string][]): string {
  const body = rows
    .map(([key, value], index) => {
      const pad = index > 0 ? "10px" : "0";
      return `<tr><td valign="top" style="padding:${pad} 12px 0 0;width:110px;font-size:13px;color:${MUTED}">${escapeHtml(key)}</td><td style="padding:${pad} 0 0;font-size:14px;line-height:1.45;font-weight:600;color:${INK}">${escapeHtml(value)}</td></tr>`;
    })
    .join("");
  return card(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${body}</table>`);
}

/** The HTML a block placeholder becomes; empty when the email has no data for it. */
function blockHtml(name: BlockName, blocks: EmailBlocks): string {
  switch (name) {
    case "presentations":
      return (blocks.talks?.length ? talksCard(blocks.talks) : "") + (blocks.deadline ? deadlineCard(blocks.deadline) : "");
    case "sign_in":
      return blocks.sign_in ? signInCard(blocks.sign_in) : "";
    case "note":
      return blocks.note ? noteCard(blocks.note) : "";
    case "details":
      return blocks.details?.length ? detailsCard(blocks.details) : "";
    case "button":
      return BUTTON_SLOT;
  }
}

/** Left where the button goes, then filled once the message is drawn. */
const BUTTON_SLOT = "<!--pmp:button-->";
const CARD_END = "<!--pmp:card-->";

const markerName = (text: string): BlockName | null =>
  (Object.keys(BLOCK) as BlockName[]).find((name) => BLOCK[name] === text.trim()) ?? null;

/**
 * Blank lines separate paragraphs; single line breaks are kept within one. A placeholder on a
 * line of its own is its block, even with no blank line around it.
 */
function paragraphs(body: string, blocks: EmailBlocks): string {
  const out: string[] = [];
  for (const block of body.replace(/\r\n?/g, "\n").split(/\n{2,}/)) {
    let lines: string[] = [];
    const flush = () => {
      if (lines.some((line) => line.trim())) out.push(p(lines.map(linkify).join("<br>")));
      lines = [];
    };
    for (const line of block.trim().split("\n")) {
      const name = markerName(line);
      if (name) {
        flush();
        out.push(blockHtml(name, blocks));
      } else lines.push(line);
    }
    flush();
  }
  return out.filter(Boolean).join("\n");
}

/** Which block placeholders stand on a line of their own in a template — only those become cards. */
export function standaloneFields(template: string): Set<string> {
  const found = new Set<string>();
  for (const match of template.matchAll(/^[ \t]*\{\{\s*([a-z_]+)\s*\}\}[ \t]*$/gim)) found.add(match[1]!.toLowerCase());
  // A formatted message (D-139): the field alone in its paragraph.
  for (const match of template.matchAll(/<p[^>]*>\s*\{\{\s*([a-z_]+)\s*\}\}\s*<\/p>/gi)) found.add(match[1]!.toLowerCase());
  return found;
}

/** The same for a formatted message (D-139): a placeholder on a line of its own is its block. */
function formatted(html: string, blocks: EmailBlocks): string {
  let out = html;
  for (const name of Object.keys(BLOCK) as BlockName[]) {
    const marker = BLOCK[name].replace(/[[\]]/g, "\\$&");
    out = out
      .replace(new RegExp(`<p[^>]*>\\s*${marker}\\s*</p>`, "g"), () => blockHtml(name, blocks))
      .replace(new RegExp(marker, "g"), () => blockHtml(name, blocks));
  }
  return out;
}

function button(input: { label: string; url: string }): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 8px"><tr><td align="center">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:340px"><tr>
    <td align="center" bgcolor="${INK}" style="border-radius:8px;background:${INK}">
      <a href="${escapeHtml(input.url)}" style="display:block;padding:14px 20px;font-size:15px;font-weight:600;line-height:1.3;color:#ffffff;text-decoration:none;text-align:center;border-radius:8px">${escapeHtml(input.label)}</a>
    </td>
  </tr></table>
</td></tr></table>
<div style="margin:0 0 24px;text-align:center;font-size:12px;line-height:1.5;color:${MUTED}">Or open <a href="${escapeHtml(input.url)}" style="color:${MUTED}">${escapeHtml(input.url.replace(/^https?:\/\//, ""))}</a></div>`;
}

export function renderEmailHtml(
  input: { subject: string; body: string; /** A formatted, already sanitised message (D-139). */ body_html?: string | null } & EmailLook,
): string {
  const banner = input.banner_url ? safeUrl(input.banner_url) : null;
  const action = input.button && safeUrl(input.button.url) ? input.button : null;
  const name = input.event_name?.trim() ?? "";
  const when = [input.event_dates?.trim(), input.event_venue?.trim()].filter(Boolean).join(" · ");
  const blocks = input.blocks ?? {};

  const top = input.platform
    ? `<tr><td style="padding:20px 32px;background:${INK}"><span style="font-size:17px;font-weight:700;color:#ffffff">DXG·PM</span><span style="font-size:13px;color:#9ca3af">&nbsp;&nbsp;Presentation Management</span></td></tr>`
    : banner
      ? `<tr><td style="padding:0"><img src="${escapeHtml(banner)}" width="600" alt="${escapeHtml(name || input.subject)}" style="display:block;width:100%;max-width:600px;height:auto;border:0"></td></tr>`
      : name
        ? `<tr><td style="padding:24px 32px;background:${INK}"><div style="font-size:19px;font-weight:700;color:#ffffff">${escapeHtml(name)}</div>${when ? `<div style="margin-top:4px;font-size:13px;color:#cbd5e1">${escapeHtml(when)}</div>` : ""}</td></tr>`
        : "";

  const intro =
    (input.badge ? pill(input.badge.tone, input.badge.text) : "") +
    (input.heading
      ? `<h1 style="margin:${input.badge ? "12px" : "0"} 0 12px;font-size:22px;line-height:1.3;font-weight:700;color:${INK}">${escapeHtml(input.heading)}</h1>`
      : input.badge
        ? `<div style="height:12px"></div>`
        : "");

  const drawn = input.body_html ? `${formatted(input.body_html, blocks)}<div style="height:16px"></div>` : paragraphs(input.body, blocks);
  // The button goes where the message asks for it, else straight after the last card (the
  // presentations, the sign-in, the note), else at the end — before the sign-off and small print.
  const cta = action ? button(action) : "";
  let message: string;
  if (drawn.includes(BUTTON_SLOT)) {
    message = drawn.replace(BUTTON_SLOT, cta).replaceAll(BUTTON_SLOT, "");
  } else {
    const last = drawn.lastIndexOf(CARD_END);
    message = last >= 0 ? drawn.slice(0, last) + cta + drawn.slice(last) : drawn + cta;
  }
  message = message.replaceAll(CARD_END, "");

  const footer = input.platform
    ? `<div>This is an automatic email from DXG·PM.</div><div style="margin-top:6px">If you weren't expecting it, tell the DXG presentation team.</div>`
    : name
      ? `<div style="font-weight:600;color:#374151">${escapeHtml(name)}</div>${when ? `<div>${escapeHtml(when)}</div>` : ""}<div style="margin-top:10px">Questions? Just reply to this email — it reaches the event's presentation team.</div>`
      : `<div>Questions? Just reply to this email.</div>`;

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${escapeHtml(input.subject)}</title>
<style>@media (max-width:480px){.px{padding-left:20px!important;padding-right:20px!important}}</style></head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:${FONT}">
${input.preheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeHtml(input.preheader)}</div>` : ""}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f3f4f6"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:#ffffff;border:1px solid ${LINE};border-radius:12px;overflow:hidden">
${top}
<tr><td class="px" style="padding:28px 32px 8px;font-size:15px;line-height:1.6;color:${TEXT}">
${intro}
${message}
</td></tr>
</table>
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px"><tr><td class="px" style="padding:18px 32px;font-size:12px;line-height:1.6;color:${MUTED};text-align:center">${footer}</td></tr></table>
</td></tr></table>
</body></html>`;
}

/**
 * A From header with a display name: `"DXG Events" <noreply@…>`. A name with anything
 * beyond plain ASCII is encoded (RFC 2047) so every mail client reads it the same way.
 */
export function fromHeader(address: string, name?: string | null): string {
  const clean = (name ?? "").replace(/[\r\n"<>\\]/g, "").trim();
  if (!clean) return address;
  const ascii = /^[\x20-\x7e]*$/.test(clean);
  const shown = ascii ? `"${clean}"` : `=?UTF-8?B?${Buffer.from(clean, "utf8").toString("base64")}?=`;
  return `${shown} <${address}>`;
}
