const friendKeys = new Set(['gobongi', 'geumsaemi', 'sanseongi', 'solmongi', 'gilyangi', 'heukgit']);
const baselineHeaders = new Set([0xc0, 0xc4, 0xdb, 0xdd]);
const maxEncodedLength = 30000;

export function avatarReference(row) {
  if (friendKeys.has(row?.avatar_friend_key)) return { kind: 'friend', key: row.avatar_friend_key };
  if (row?.avatar_photo_version) return { kind: 'photo', version: row.avatar_photo_version };
  return null;
}

const profileColumns = `friend_key AS avatar_friend_key,
  CASE WHEN photo_data IS NOT NULL THEN avatar_version END AS avatar_photo_version`;

export async function getProfileAvatar(db, userId) {
  return avatarReference(await db.prepare(`SELECT ${profileColumns} FROM user_profiles WHERE user_id=?`).get(userId));
}

export async function privateProfilePhoto(db, userId, version) {
  const row = await db.prepare('SELECT photo_data, avatar_version FROM user_profiles WHERE user_id=?').get(userId);
  if (!row?.photo_data || String(row.avatar_version) !== version) return null;
  return Buffer.from(row.photo_data, 'base64');
}

// Photos are resized by the browser and encoded as a single, baseline JPEG scan.
// Preserve image segments only, stripping EXIF, comments and other metadata.
export function sanitizeProfilePhoto(value) {
  if (typeof value !== 'string' || value.length > maxEncodedLength || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) return null;
  const bytes = Buffer.from(value, 'base64');
  if (bytes.length < 16 || bytes.toString('base64') !== value || bytes.readUInt16BE(0) !== 0xffd8 ||
      bytes.readUInt16BE(bytes.length - 2) !== 0xffd9) return null;

  const segments = [bytes.subarray(0, 2)];
  let offset = 2;
  let components = 0;
  let hasTables = false;
  let hasHuffman = false;
  while (offset + 4 <= bytes.length) {
    const marker = bytes[offset + 1];
    const length = bytes.readUInt16BE(offset + 2);
    const end = offset + 2 + length;
    if (bytes[offset] !== 0xff || length < 2 || end > bytes.length - 2) return null;

    if (marker === 0xda) {
      if (!components || !hasTables || !hasHuffman || length !== 6 + 2 * components ||
          bytes[offset + 4] !== components || end === bytes.length - 2) return null;
      for (let index = end; index < bytes.length - 2; index += 1) {
        if (bytes[index] === 0xff) {
          const escaped = bytes[++index];
          if (escaped !== 0 && (escaped < 0xd0 || escaped > 0xd7)) return null;
        }
      }
      segments.push(bytes.subarray(offset));
      return Buffer.concat(segments).toString('base64');
    }

    const isMetadata = (marker >= 0xe0 && marker <= 0xef) || marker === 0xfe;
    if (!isMetadata && !baselineHeaders.has(marker)) return null;
    if (marker === 0xc0) {
      if (components || length < 11 || bytes[offset + 4] !== 8) return null;
      const height = bytes.readUInt16BE(offset + 5);
      const width = bytes.readUInt16BE(offset + 7);
      if (width !== height || width < 48 || width > 256) return null;
      components = bytes[offset + 9];
      if ((components !== 1 && components !== 3) || length !== 8 + 3 * components) return null;
    }
    hasTables ||= marker === 0xdb;
    hasHuffman ||= marker === 0xc4;
    if (!isMetadata) segments.push(bytes.subarray(offset, end));
    offset = end;
  }
  return null;
}

export async function saveProfileAvatar(db, userId, body, invalid) {
  let friend = null;
  let photo = null;
  switch (body.kind) {
    case 'initial':
      break;
    case 'friend':
      if (!friendKeys.has(body.key)) invalid('등록된 금정산 프렌즈를 선택해 주세요.');
      friend = body.key;
      break;
    case 'photo':
      photo = sanitizeProfilePhoto(body.image);
      if (!photo) invalid('프로필 사진을 다시 선택해 주세요.');
      break;
    default:
      invalid('프로필 이미지 유형이 올바르지 않습니다.');
  }
  await db.prepare(`INSERT INTO user_profiles (user_id, friend_key, photo_data) VALUES (?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET friend_key=excluded.friend_key, photo_data=excluded.photo_data,
    avatar_version=user_profiles.avatar_version+1`).run(userId, friend, photo);
  return getProfileAvatar(db, userId);
}
