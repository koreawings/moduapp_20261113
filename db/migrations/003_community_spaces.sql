BEGIN;

CREATE TABLE kj_trail.board_sections (
  id text PRIMARY KEY,
  name text NOT NULL,
  description text NOT NULL,
  visibility text NOT NULL CHECK (visibility IN ('public', 'personal', 'invite-only')),
  owner_id text REFERENCES kj_trail.users(id),
  created_at text NOT NULL,
  CHECK (visibility = 'public' OR owner_id IS NOT NULL)
);

INSERT INTO kj_trail.board_sections (id, name, description, visibility, created_at)
VALUES ('general', '자유 게시판', '여행 이야기와 질문을 나누는 공개 게시판입니다.', 'public',
  to_char(current_timestamp AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'));

ALTER TABLE kj_trail.posts ADD COLUMN section_id text NOT NULL DEFAULT 'general'
  REFERENCES kj_trail.board_sections(id);
CREATE INDEX posts_section_created ON kj_trail.posts(section_id, created_at DESC, id DESC);

ALTER TABLE kj_trail.rooms ADD COLUMN owner_id text REFERENCES kj_trail.users(id);
ALTER TABLE kj_trail.rooms ADD COLUMN visibility text NOT NULL DEFAULT 'public'
  CHECK (visibility IN ('public', 'personal', 'invite-only') AND (visibility = 'public' OR owner_id IS NOT NULL));

CREATE TABLE kj_trail.board_section_invites (
  section_id text NOT NULL REFERENCES kj_trail.board_sections(id),
  user_id text NOT NULL REFERENCES kj_trail.users(id),
  PRIMARY KEY (section_id, user_id)
);
CREATE INDEX board_section_invites_user ON kj_trail.board_section_invites(user_id);

CREATE TABLE kj_trail.room_invites (
  room_id text NOT NULL REFERENCES kj_trail.rooms(id),
  user_id text NOT NULL REFERENCES kj_trail.users(id),
  PRIMARY KEY (room_id, user_id)
);
CREATE INDEX room_invites_user ON kj_trail.room_invites(user_id);

REVOKE ALL ON kj_trail.board_sections, kj_trail.board_section_invites, kj_trail.room_invites
  FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT ON kj_trail.board_sections, kj_trail.board_section_invites, kj_trail.room_invites TO kj_trail_backend;
GRANT INSERT ON kj_trail.rooms TO kj_trail_backend;

ALTER TABLE kj_trail.board_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE kj_trail.board_section_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE kj_trail.room_invites ENABLE ROW LEVEL SECURITY;
CREATE POLICY backend_access ON kj_trail.board_sections TO kj_trail_backend USING (true) WITH CHECK (true);
CREATE POLICY backend_access ON kj_trail.board_section_invites TO kj_trail_backend USING (true) WITH CHECK (true);
CREATE POLICY backend_access ON kj_trail.room_invites TO kj_trail_backend USING (true) WITH CHECK (true);

INSERT INTO kj_trail.schema_migrations(version, applied_at)
VALUES (3, to_char(current_timestamp AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'));

COMMIT;
