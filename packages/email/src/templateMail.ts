import { formatSessionTime } from "@pmp/format";
import { BLOCK, standaloneFields } from "./look.ts";
import type { EmailLook } from "./look.ts";
import { fillHtml, fillText } from "./fill.ts";

/** The seeded templates' names (D-178), which get their own tag and heading (D-198). */
export const INVITATION_NAME = "Upload invitation";
export const MISSING_REMINDER_NAME = "Reminder — file still missing";
export const NEW_VERSION_REMINDER_NAME = "Reminder — new version needed";

/** The look of one template send beyond the event's own (D-198): tag, heading, button, inbox line. */
type TemplateLook = Pick<EmailLook, "badge" | "heading" | "preheader" | "button">;

function daysLeftText(deadlineIso: string | null, now: Date): string {
  if (!deadlineIso) return "Reminder";
  // The deadline is a day ("2027-03-01"): uploads are open until that day is over.
  const end = /^\d{4}-\d{2}-\d{2}$/.test(deadlineIso) ? `${deadlineIso}T23:59:59Z` : deadlineIso;
  const days = Math.floor((new Date(end).getTime() - now.getTime()) / 86_400_000);
  if (Number.isNaN(days)) return "Reminder";
  if (days < 0) return "Past the deadline";
  if (days === 0) return "Due today";
  return days === 1 ? "1 day left" : `${days} days left`;
}

/**
 * The seeded templates get a tag and a heading that say what the email wants; a template staff
 * wrote themselves keeps a plain look, since we cannot know what it asks for.
 */
export function templateLook(
  name: string,
  talkCount: number,
  deadlineIso: string | null,
  deadlineText: string | null,
  links: { signInUrl: string; fallbackButton: string },
  now = new Date(),
): TemplateLook {
  const many = talkCount > 1;
  const presentation = many ? "presentations" : "presentation";
  if (name === INVITATION_NAME) {
    return {
      badge: { tone: "info", text: "Action needed" },
      heading: `Please upload your ${presentation}`,
      preheader: deadlineText ? `Your sign-in details and upload deadline (${deadlineText}) are inside.` : "Your sign-in details are inside.",
      button: { label: "Sign in and upload", url: links.signInUrl },
    };
  }
  if (name === MISSING_REMINDER_NAME) {
    return {
      badge: { tone: "warn", text: daysLeftText(deadlineIso, now) },
      heading: `We don't have your ${presentation} yet`,
      preheader: deadlineText ? `Nothing uploaded yet — the deadline is ${deadlineText}.` : "Nothing uploaded yet.",
      button: { label: "Upload now", url: links.signInUrl },
    };
  }
  if (name === NEW_VERSION_REMINDER_NAME) {
    return {
      badge: { tone: "warn", text: "New version needed" },
      heading: "Please upload a new version",
      preheader: "We need an updated file — our note is on your presentation page.",
      button: { label: "See our note and upload", url: links.signInUrl },
    };
  }
  return { button: { label: links.fallbackButton, url: links.signInUrl } };
}

/**
 * One template, filled for one speaker, in both its forms (D-198). The text is what it always
 * was. In the HTML copy, `{{presentations}}` and `{{sign_in}}` on a line of their own become
 * cards: the presentations, with the deadline under them when the message does not say it
 * already (and then the text says it too), and the sign-in with its temporary password.
 */
export function templateMail(input: {
  template: { name: string; subject: string; body: string; body_html?: string | null };
  values: Record<string, string>;
  talks: { title: string; room: string | null; starts_at: string }[];
  timezone: string;
  deadlineIso: string | null;
  deadlineText: string | null;
  email: string;
  password: string | null;
  /** The speakers' sign-in page, and the button a template staff wrote themselves gets. */
  signInUrl: string;
  fallbackButton: string;
  now?: Date;
}): { subject: string; body: string; html_source: string | null; html_body: string | null; look: TemplateLook & Pick<EmailLook, "blocks"> } {
  const source = input.template.body_html ?? input.template.body;
  const standalone = standaloneFields(source);
  const cards = standalone.has("presentations");
  const deadlineCard = cards && !/\{\{\s*deadline\s*\}\}/i.test(source) && input.deadlineText ? input.deadlineText : null;
  const text: Record<string, string> = {
    ...input.values,
    presentations: deadlineCard ? `${input.values.presentations ?? ""}\n\nUpload deadline: ${deadlineCard}` : (input.values.presentations ?? ""),
  };
  const rendered = { subject: fillText(input.template.subject, text), body: fillText(input.template.body, text) };
  const marked: Record<string, string> = {
    ...text,
    presentations: cards ? BLOCK.presentations : (text.presentations ?? ""),
    sign_in: standalone.has("sign_in") ? BLOCK.sign_in : (text.sign_in ?? ""),
  };
  const htmlSource = input.template.body_html ? null : fillText(input.template.body, marked);
  return {
    subject: rendered.subject,
    body: rendered.body,
    html_source: htmlSource !== null && htmlSource !== rendered.body ? htmlSource : null,
    html_body: input.template.body_html ? fillHtml(input.template.body_html, marked) : null,
    look: {
      ...templateLook(input.template.name, input.talks.length, input.deadlineIso, input.deadlineText, input, input.now),
      blocks: {
        talks: input.talks.map((talk) => ({ title: talk.title, room: talk.room, when: formatSessionTime(talk.starts_at, input.timezone) })),
        deadline: deadlineCard,
        sign_in: { email: input.email, password: input.password },
      },
    },
  };
}

