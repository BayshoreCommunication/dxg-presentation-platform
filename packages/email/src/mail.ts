/**
 * What the browser may load from this package (D-198): how an email looks and how a template is
 * filled — the same code the server sends with, so the Communications preview is the email.
 * Nothing here touches the network, the disk or the HTML sanitiser.
 */
export * from "./look.ts";
export * from "./fill.ts";
export * from "./templateMail.ts";
