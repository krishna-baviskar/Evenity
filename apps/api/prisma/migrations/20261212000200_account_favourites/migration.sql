CREATE TABLE favourites (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE RESTRICT,
  event_id uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE ON UPDATE RESTRICT,
  PRIMARY KEY (user_id, event_id)
);
CREATE INDEX favourites_event_id_idx ON favourites(event_id);
