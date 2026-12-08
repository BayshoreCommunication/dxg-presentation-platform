import { escapeHtml } from "./look.ts";

/** Fills `{{field}}` in plain text; an unknown field is left as written. */
export function fillText(text: string, values: Record<string, string>): string {
  return text.replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (match, key: string) => values[key.toLowerCase()] ?? match);
}

/**
 * Fills `{{field}}` in a formatted message: every value is escaped (a speaker's name is
 * text, never markup), its line breaks kept, and the upload link made a link.
 */
export function fillHtml(html: string, values: Record<string, string>): string {
  return html.replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (match, key: string) => {
    const value = values[key.toLowerCase()];
    if (value === undefined) return match;
    const escaped = escapeHtml(value).replace(/\n/g, "<br>");
    return key.toLowerCase() === "upload_link" && /^https?:\/\//i.test(value)
      ? `<a href="${escapeHtml(value)}">${escaped}</a>`
      : escaped;
  });
}
