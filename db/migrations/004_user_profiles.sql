BEGIN;

CREATE TABLE kj_trail.user_profiles (
  user_id text PRIMARY KEY REFERENCES kj_trail.users(id) ON DELETE CASCADE,
  friend_key text CHECK (friend_key IN ('gobongi', 'geumsaemi', 'sanseongi', 'solmongi', 'gilyangi', 'heukgit')),
  photo_data text CHECK (length(photo_data) BETWEEN 4 AND 30000),
  avatar_version integer NOT NULL DEFAULT 1 CHECK (avatar_version > 0),
  CHECK (friend_key IS NULL OR photo_data IS NULL)
);

REVOKE ALL ON kj_trail.user_profiles FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON kj_trail.user_profiles TO kj_trail_backend;
ALTER TABLE kj_trail.user_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY backend_access ON kj_trail.user_profiles
  FOR ALL TO kj_trail_backend USING (true) WITH CHECK (true);

INSERT INTO kj_trail.schema_migrations(version, applied_at)
VALUES (4, to_char(current_timestamp AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'));

COMMIT;
