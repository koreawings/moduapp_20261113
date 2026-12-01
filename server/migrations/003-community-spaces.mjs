export const COMMUNITY_SPACES_SQLITE = `
  CREATE TABLE board_sections (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    visibility TEXT NOT NULL CHECK (visibility IN ('public', 'personal', 'invite-only')),
    owner_id TEXT REFERENCES users(id),
    created_at TEXT NOT NULL,
    CHECK (visibility = 'public' OR owner_id IS NOT NULL)
  );

  INSERT INTO board_sections (id, name, description, visibility, created_at)
  VALUES ('general', '자유 게시판', '여행 이야기와 질문을 나누는 공개 게시판입니다.', 'public',
    strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));

  -- SQLite requires an added REFERENCES column to have a NULL default.
  -- Normalize missing values without rebuilding the table or its dependent comments.
  ALTER TABLE posts ADD COLUMN section_id TEXT REFERENCES board_sections(id);
  UPDATE posts SET section_id='general' WHERE section_id IS NULL;
  CREATE TRIGGER posts_default_section AFTER INSERT ON posts
  WHEN NEW.section_id IS NULL BEGIN
    UPDATE posts SET section_id='general' WHERE id=NEW.id;
  END;
  CREATE INDEX posts_section_created ON posts(section_id, created_at DESC, id DESC);

  ALTER TABLE rooms ADD COLUMN owner_id TEXT REFERENCES users(id);
  ALTER TABLE rooms ADD COLUMN visibility TEXT NOT NULL DEFAULT 'public'
    CHECK (visibility IN ('public', 'personal', 'invite-only') AND (visibility = 'public' OR owner_id IS NOT NULL));

  CREATE TABLE board_section_invites (
    section_id TEXT NOT NULL REFERENCES board_sections(id),
    user_id TEXT NOT NULL REFERENCES users(id),
    PRIMARY KEY (section_id, user_id)
  );
  CREATE INDEX board_section_invites_user ON board_section_invites(user_id);

  CREATE TABLE room_invites (
    room_id TEXT NOT NULL REFERENCES rooms(id),
    user_id TEXT NOT NULL REFERENCES users(id),
    PRIMARY KEY (room_id, user_id)
  );
  CREATE INDEX room_invites_user ON room_invites(user_id);
`;
