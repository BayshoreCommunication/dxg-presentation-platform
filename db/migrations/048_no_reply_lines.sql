-- 048_no_reply_lines.sql
-- D-198: mail comes from a no-reply address, so no template asks the speaker to reply to it.
-- New events get the reminders without that line from DEFAULT_TEMPLATES (services/comms.ts);
-- this takes the line, as written by 030/031/033/042 or by DEFAULT_TEMPLATES, out of every
-- event's saved reminders. Only that exact paragraph goes: the rest of a template, edited or
-- not, stays as the team left it, and re-running changes nothing.
SET search_path TO pmp, public;

UPDATE communication_templates
   SET body = regexp_replace(body,
         E'\\n\\n(If you''ve already sent it another way, reply to this email and we''ll check\\.|Already sent it another way\\? Reply to this email and we''ll check\\.)', '', 'g')
 WHERE body ~ '(another way, reply to this email|another way\? Reply to this email)';

UPDATE communication_templates
   SET body_html = regexp_replace(body_html,
         '<p[^>]*>\s*(If you''ve already sent it another way, reply to this email and we''ll check\.|Already sent it another way\? Reply to this email and we''ll check\.)\s*</p>', '', 'g')
 WHERE body_html ~ '(another way, reply to this email|another way\? Reply to this email)';
