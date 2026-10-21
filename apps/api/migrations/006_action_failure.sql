ALTER TABLE chat_actions DROP CONSTRAINT IF EXISTS chat_actions_status_check;
ALTER TABLE chat_actions ADD CONSTRAINT chat_actions_status_check
  CHECK (status IN ('pending', 'executing', 'succeeded', 'failed', 'uncertain', 'rejected'));
