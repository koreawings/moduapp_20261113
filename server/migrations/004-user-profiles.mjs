export const USER_PROFILES_SQLITE = `
  CREATE TABLE user_profiles (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    friend_key TEXT CHECK (friend_key IN ('gobongi', 'geumsaemi', 'sanseongi', 'solmongi', 'gilyangi', 'heukgit')),
    photo_data TEXT CHECK (length(photo_data) BETWEEN 4 AND 30000),
    avatar_version INTEGER NOT NULL DEFAULT 1 CHECK (avatar_version > 0),
    CHECK (friend_key IS NULL OR photo_data IS NULL)
  );
`;
