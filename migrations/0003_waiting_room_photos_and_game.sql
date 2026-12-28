-- SpacePet Banho & Tosa — Waiting Room, Real-Time Chat, Pet Avatar & Arcade Game (0003)

ALTER TABLE pets ADD COLUMN avatar_config_json TEXT;
ALTER TABLE appointments ADD COLUMN tracking_token TEXT;

UPDATE appointments
SET tracking_token = 'sp-' || lower(hex(randomblob(6)))
WHERE tracking_token IS NULL;

CREATE INDEX IF NOT EXISTS idx_appointments_tracking ON appointments(tracking_token);

CREATE TABLE IF NOT EXISTS appointment_messages (
  id TEXT PRIMARY KEY,
  appointment_id TEXT NOT NULL,
  sender_role TEXT NOT NULL,
  sender_name TEXT NOT NULL,
  message_text TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_appt_messages_appt ON appointment_messages(appointment_id, created_at);

CREATE TABLE IF NOT EXISTS arcade_highscores (
  id TEXT PRIMARY KEY,
  pet_id TEXT,
  pet_name TEXT NOT NULL,
  pet_breed TEXT NOT NULL,
  avatar_config_json TEXT NOT NULL DEFAULT '{}',
  score INTEGER NOT NULL,
  distance_m INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_arcade_score ON arcade_highscores(score DESC);
