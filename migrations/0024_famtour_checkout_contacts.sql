CREATE TABLE famtour_checkout_contacts (
  id TEXT PRIMARY KEY NOT NULL,
  lead_id TEXT NOT NULL REFERENCES leads(id),
  edition_id TEXT NOT NULL REFERENCES editions(id),
  step TEXT NOT NULL CHECK (step IN ('DETAILS','PAYMENT')),
  whatsapp_consent_at TEXT,
  whatsapp_consent_version TEXT,
  whatsapp_consent_phone TEXT,
  last_activity_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE UNIQUE INDEX famtour_checkout_contacts_lead_edition_uidx ON famtour_checkout_contacts(lead_id, edition_id);
CREATE INDEX famtour_checkout_contacts_activity_idx ON famtour_checkout_contacts(last_activity_at, id);

CREATE TABLE famtour_checkout_access (
  access_hash TEXT PRIMARY KEY NOT NULL,
  contact_id TEXT NOT NULL REFERENCES famtour_checkout_contacts(id),
  billing_document_ciphertext TEXT
);

ALTER TABLE public_checkout_sessions ADD COLUMN contact_id TEXT REFERENCES famtour_checkout_contacts(id);
ALTER TABLE public_checkout_sessions ADD COLUMN access_hash TEXT REFERENCES famtour_checkout_access(access_hash);
ALTER TABLE public_checkout_sessions ADD COLUMN billing_document_ciphertext TEXT;

CREATE INDEX public_checkout_contact_history_idx ON public_checkout_sessions(contact_id, created_at DESC);
CREATE UNIQUE INDEX public_checkout_one_payable_per_contact_idx ON public_checkout_sessions(contact_id)
  WHERE contact_id IS NOT NULL AND status IN ('QUEUED','SUBMITTING','READY');
