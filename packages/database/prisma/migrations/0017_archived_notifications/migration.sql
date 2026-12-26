-- People can put a notification away and take it back (D90).
ALTER TABLE notification ADD COLUMN archived_at TIMESTAMPTZ(3);

-- What is put away counts as read, so the number of unread ones stays right without looking here.
ALTER TABLE notification ADD CONSTRAINT notification_archived_is_read CHECK (
  archived_at IS NULL OR read_at IS NOT NULL
);

GRANT UPDATE (archived_at) ON notification TO sentinel_app;
