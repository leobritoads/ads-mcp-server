ALTER TABLE chat_messages ALTER COLUMN client_id DROP NOT NULL;

CREATE INDEX IF NOT EXISTS chat_messages_global_idx
  ON chat_messages (user_id, sequence DESC) WHERE client_id IS NULL;
