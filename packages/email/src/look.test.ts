import { test } from "node:test";
import assert from "node:assert/strict";
import { BLOCK, fromHeader, renderEmailHtml, standaloneFields } from "./look.ts";

test("the banner, the message and then the button appear in that order (D-198)", () => {
  const html = renderEmailHtml({
    subject: "Upload your deck",
    body: "Hi Ana,\n\nPlease upload.",
    banner_url: "https://speakers.example.com/api/v1/email-banner/e1?v=abc",
    button: { label: "Upload your presentation", url: "https://speakers.example.com/t/123" },
    event_name: "MedTech Forward",
  });
  const banner = html.indexOf("email-banner/e1");
  const button = html.indexOf("Upload your presentation");
  const message = html.indexOf("Please upload.");
  assert.ok(banner > 0 && message > banner && button > message, "banner, then message, then button");
  assert.match(html, /alt="MedTech Forward"/);
});

test("the message is escaped and its web links become links", () => {
  const html = renderEmailHtml({
    subject: "s",
    body: "<script>alert(1)</script> see https://example.com/x.",
  });
  assert.ok(!html.includes("<script>alert"), "markup in a template is shown, never run");
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /<a href="https:\/\/example\.com\/x"[^>]*>https:\/\/example\.com\/x<\/a>\./, "the full stop stays outside the link");
});

test("only web addresses are ever linked or loaded", () => {
  const html = renderEmailHtml({
    subject: "s",
    body: "javascript:alert(1)",
    banner_url: "javascript:alert(1)",
    button: { label: "Go", url: "javascript:alert(1)" },
  });
  assert.ok(!/href="javascript/i.test(html));
  assert.ok(!/src="javascript/i.test(html));
  assert.ok(!html.includes(">Go<"), "a button with an unsafe link is left out");
});

test("without a banner the event name heads the email", () => {
  const html = renderEmailHtml({ subject: "s", body: "b", event_name: "NeuroSummit" });
  assert.ok(!html.includes("<img"));
  assert.match(html, />NeuroSummit</);
});

test("blank lines make paragraphs; single breaks stay inside one", () => {
  const html = renderEmailHtml({ subject: "s", body: "one\ntwo\n\nthree" });
  assert.match(html, />one<br>two<\/p>/);
  assert.match(html, />three<\/p>/);
});

test("the From header carries the sender name, encoded when it needs to be", () => {
  assert.equal(fromHeader("noreply@x.com", "DXG Events"), '"DXG Events" <noreply@x.com>');
  assert.equal(fromHeader("noreply@x.com", ""), "noreply@x.com");
  assert.equal(fromHeader("noreply@x.com", 'Evil"\r\nBcc: a@b.c'), '"EvilBcc: a@b.c" <noreply@x.com>', "no header injection");
  assert.match(fromHeader("noreply@x.com", "Café Expo"), /^=\?UTF-8\?B\?[A-Za-z0-9+/=]+\?= <noreply@x\.com>$/);
});

test("a tag and heading lead the message, and the header names the event (D-198)", () => {
  const html = renderEmailHtml({
    subject: "s",
    body: "Hi Ana,",
    event_name: "MedTech Forward",
    event_dates: "March 10–12, 2027",
    event_venue: "Harbour Hall",
    badge: { tone: "warn", text: "Changes needed" },
    heading: "A few changes <first>",
    preheader: "Inbox line",
  });
  const tag = html.indexOf("Changes needed");
  const heading = html.indexOf("A few changes &lt;first&gt;");
  assert.ok(tag > 0 && heading > tag && html.indexOf("Hi Ana,") > heading);
  assert.match(html, /March 10–12, 2027 · Harbour Hall/);
  assert.match(html, /display:none[^>]*>Inbox line</);
});

test("placeholder lines become cards; the text around them stays text (D-198)", () => {
  const html = renderEmailHtml({
    subject: "s",
    body: `Hi Ana,\nYour talks:\n${BLOCK.presentations}\n\n${BLOCK.sign_in}\n\nThanks`,
    blocks: {
      talks: [
        { title: "Keynote <b>", when: "Thu, Mar 11, 10:30 EST", room: "Hall B" },
        { title: "Panel", when: "Fri, Mar 12, 09:00 EST", room: null },
      ],
      deadline: "Monday, March 1",
      sign_in: { email: "ana@example.com", password: "ABCD-EFGH" },
    },
  });
  assert.ok(!html.includes("[[pmp:"), "no placeholder reaches the speaker");
  assert.match(html, /Your 2 presentations/);
  assert.match(html, /Keynote &lt;b&gt;/, "titles are text");
  assert.match(html, /Room to be confirmed/);
  assert.match(html, /Upload deadline/);
  assert.match(html, /white-space:nowrap[^>]*>ABCD-EFGH</, "the password never breaks across lines");
  assert.match(html, />Hi Ana,<br>Your talks:<\/p>/);
});

test("without a password the sign-in card says how to sign in instead", () => {
  const html = renderEmailHtml({ subject: "s", body: BLOCK.sign_in, blocks: { sign_in: { email: "a@example.com", password: null } } });
  assert.match(html, /Forgotten your password\?/);
  assert.ok(!html.includes("Temporary password"));
});

test("a placeholder with nothing to show leaves nothing behind", () => {
  const html = renderEmailHtml({ subject: "s", body: `one\n\n${BLOCK.note}\n\ntwo` });
  assert.ok(!html.includes("[[pmp:") && html.includes(">one<") && html.includes(">two<"));
});

test("a formatted message's placeholder paragraph becomes its card", () => {
  const html = renderEmailHtml({
    subject: "s",
    body: "",
    body_html: `<p style="margin:0;">Hi</p><p style="margin:0;">${BLOCK.note}</p>`,
    blocks: { note: { from: "the review team", text: "Slide 4 is 4:3.\nSee https://example.com/g." } },
  });
  assert.ok(!html.includes("[[pmp:"));
  assert.match(html, /Note from the review team/);
  assert.match(html, /Slide 4 is 4:3\.<br>See <a href="https:\/\/example\.com\/g"/);
});

test("account mail has the platform's header, not an event's", () => {
  const html = renderEmailHtml({ subject: "s", body: "b", platform: true, event_name: "Ignored" });
  assert.match(html, />DXG·PM</);
  assert.ok(!html.includes("Ignored"));
});

test("only fields on a line of their own count as cards", () => {
  const fields = standaloneFields("Hi\n{{presentations}}\nInline {{sign_in}} here\n<p>{{ note }}</p>");
  assert.deepEqual([...fields].sort(), ["note", "presentations"]);
});

test("event mail ends with the message — no footer; account mail keeps its small print (D-198)", () => {
  const event = renderEmailHtml({ subject: "s", body: "Hi Ana,\n\nThe DXG presentation team", event_name: "MedTech Forward", event_dates: "March 10–12, 2027" });
  assert.equal(event.split("MedTech Forward").length - 1, 1, "the event is named once, in the header");
  assert.doesNotMatch(event, /reply to this email/i);
  assert.doesNotMatch(event, /text-align:center">/, "no small print under the card");
  const account = renderEmailHtml({ subject: "s", body: "Hi", platform: true });
  assert.match(account, /This is an automatic email from DXG·PM/);
});
