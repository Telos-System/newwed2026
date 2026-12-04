CREATE TABLE landing_page_content (
  slug TEXT PRIMARY KEY NOT NULL,
  revision TEXT NOT NULL,
  copy_json TEXT NOT NULL,
  images_json TEXT NOT NULL,
  published_at TEXT NOT NULL,
  published_by TEXT NOT NULL
);

CREATE TABLE landing_page_images (
  slug TEXT NOT NULL REFERENCES landing_page_content(slug),
  slot TEXT NOT NULL,
  version TEXT NOT NULL,
  content_type TEXT NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp')),
  data_base64 TEXT NOT NULL,
  PRIMARY KEY (slug, slot)
);
