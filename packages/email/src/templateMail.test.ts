import { test } from "node:test";
import assert from "node:assert/strict";
import { templateMail, templateLook, INVITATION_NAME, MISSING_REMINDER_NAME } from "./templateMail.ts";
import { BLOCK } from "./look.ts";

const LINKS = { signInUrl: "https://speakers.example.com/login", fallbackButton: "Sign in to manage your presentations" };
const base = {
  values: { speaker_first: "Priya", event_name: "MedTech", presentations: "• Keynote — Hall B, Thu", sign_in: "Sign in at …\n\n    ABCD", deadline: "Mon, Mar 1" },
  talks: [{ title: "Keynote", room: "Hall B", starts_at: "2027-03-11T15:30:00Z" }],
  timezone: "America/New_York",
  deadlineIso: "2027-03-01T22:00:00Z",
  deadlineText: "Mon, Mar 1",
  email: "priya@example.com",
  password: "ABCD",
  ...LINKS,
};

test("cards replace standalone fields in the HTML copy only", () => {
  const mail = templateMail({ ...base, template: { name: INVITATION_NAME, subject: "{{event_name}}", body: "Hi {{speaker_first}},\n\n{{presentations}}\n\n{{sign_in}}" } });
  assert.equal(mail.subject, "MedTech");
  assert.ok(mail.body.includes("• Keynote") && mail.body.includes("ABCD"), "text keeps the text");
  assert.ok(mail.html_source?.includes(BLOCK.presentations) && mail.html_source.includes(BLOCK.sign_in));
  assert.equal(mail.look.blocks?.sign_in?.password, "ABCD");
  assert.equal(mail.look.badge?.text, "Action needed");
});

test("the deadline card appears only when the message does not already say the deadline", () => {
  const without = templateMail({ ...base, template: { name: "x", subject: "s", body: "{{presentations}}" } });
  assert.equal(without.look.blocks?.deadline, "Mon, Mar 1");
  assert.match(without.body, /Upload deadline: Mon, Mar 1/, "and the text says it too");
  const withIt = templateMail({ ...base, template: { name: "x", subject: "s", body: "{{presentations}}\n\nUpload by {{deadline}}." } });
  assert.equal(withIt.look.blocks?.deadline, null);
  assert.doesNotMatch(withIt.body, /Upload deadline:/);
});

test("an inline field stays text everywhere, and a template with no cards needs no HTML source", () => {
  const mail = templateMail({ ...base, template: { name: "x", subject: "s", body: "Talks: {{presentations}}" } });
  assert.equal(mail.html_source, null);
  assert.equal(mail.look.blocks?.deadline, null);
});

test("a template staff wrote gets the plain look; the seeded reminder counts the days", () => {
  assert.deepEqual(templateLook("My own", 1, null, null, LINKS), { button: { label: LINKS.fallbackButton, url: LINKS.signInUrl } });
  const now = new Date("2027-02-26T12:00:00Z");
  assert.equal(templateLook(MISSING_REMINDER_NAME, 1, "2027-03-01T22:00:00Z", "Mon", LINKS, now).badge?.text, "3 days left");
  // A deadline is a day, open until it is over.
  assert.equal(templateLook(MISSING_REMINDER_NAME, 1, "2027-02-26", "Fri", LINKS, now).badge?.text, "Due today");
  assert.equal(templateLook(MISSING_REMINDER_NAME, 1, "2027-02-27", "Sat", LINKS, now).badge?.text, "1 day left");
  assert.equal(templateLook(MISSING_REMINDER_NAME, 1, "2027-02-25", "Thu", LINKS, now).badge?.text, "Past the deadline");
  assert.equal(templateLook(MISSING_REMINDER_NAME, 2, "2027-02-20T22:00:00Z", "Mon", LINKS, now).badge?.text, "Past the deadline");
  assert.equal(templateLook(INVITATION_NAME, 3, null, null, LINKS).heading, "Please upload your presentations");
});
