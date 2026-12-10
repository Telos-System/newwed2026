-- Per-recipient WhatsApp lead alert deliveries with atomic lease and independent reconciliation.
CREATE TABLE lead_alert_deliveries (
  id text PRIMARY KEY NOT NULL,
  outbox_event_id text NOT NULL UNIQUE REFERENCES outbox_events(id),
  lead_id text NOT NULL REFERENCES leads(id),
  submission_id text NOT NULL,
  source text NOT NULL,
  recipient_key text NOT NULL,
  recipient_kind text NOT NULL,
  recipient_label text NOT NULL,
  recipient_target text NOT NULL,
  whatsapp_instance_id text NOT NULL,
  status text NOT NULL DEFAULT 'PENDING',
  provider_message_id text,
  attempts integer NOT NULL DEFAULT 0,
  last_error_code text,
  last_error text,
  send_started_at text,
  sent_at text,
  failed_at text,
  request_id text,
  created_at text NOT NULL,
  updated_at text NOT NULL
);
CREATE UNIQUE INDEX lead_alert_submission_recipient_uidx ON lead_alert_deliveries(submission_id, recipient_key);
CREATE INDEX lead_alert_lead_idx ON lead_alert_deliveries(lead_id, created_at);
CREATE INDEX lead_alert_status_idx ON lead_alert_deliveries(status, updated_at);
CREATE INDEX lead_alert_sending_lease_idx ON lead_alert_deliveries(coalesce(send_started_at, created_at)) WHERE status = 'SENDING';
