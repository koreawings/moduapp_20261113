import { useRef, useState, type FormEvent } from 'react';
import { ImagePlus, UserRound } from 'lucide-react';
import { api } from './api';
import { Modal } from './components';
import { makeT } from './i18n';
import type { AvatarReference, FriendAvatarKey, Language, User } from './types';
import './community-avatar.css';

const friends: { key: FriendAvatarKey; ko: string; latin: string }[] = [
  { key: 'gobongi', ko: '고봉이', latin: 'Gobongi' },
  { key: 'geumsaemi', ko: '금샘이', latin: 'Geumsaemi' },
  { key: 'sanseongi', ko: '산성이', latin: 'Sanseongi' },
  { key: 'solmongi', ko: '솔몽이', latin: 'Solmongi' },
  { key: 'gilyangi', ko: '길양이 삐삐', latin: 'Pippi' },
  { key: 'heukgit', ko: '흑깃', latin: 'Heukgit' },
];

const labels = {
  ko: {
    profile: '프로필 이미지', upload: '사진 올리기', default: '이름 첫 글자', friends: '금정산 프렌즈',
    save: '저장', success: '프로필 이미지를 저장했어요.', fileError: '10MB 이하의 JPG, PNG 또는 WebP 사진을 골라 주세요.',
    saveError: '프로필 이미지를 저장하지 못했어요. 다시 시도해 주세요.',
    visibility: '게시글, 댓글, 채팅 메시지 옆에 표시됩니다.',
  },
  en: {
    profile: 'Profile image', upload: 'Upload photo', default: 'Use my initial', friends: 'Geumjeongsan Friends',
    save: 'Save', success: 'Profile image saved.', fileError: 'Choose a JPG, PNG, or WebP photo under 10 MB.',
    saveError: 'Could not save your profile image. Please try again.',
    visibility: 'Shown beside your posts, replies, and chat messages.',
  },
  'zh-TW': {
    profile: '個人頭像', upload: '上傳照片', default: '使用姓名首字', friends: '金井山好友',
    save: '儲存', success: '已儲存個人頭像。', fileError: '請選擇 10 MB 以下的 JPG、PNG 或 WebP 照片。',
    saveError: '無法儲存頭像，請再試一次。',
    visibility: '顯示於你的文章、回覆及聊天訊息旁。',
  },
} as const;

function friendImage(key: FriendAvatarKey) {
  return `/assets/avatars/${key}.webp`;
}

function AvatarCircle({ name, source }: { name: string; source?: string }) {
  const [broken, setBroken] = useState<string>();
  const initial = Array.from(name.trim())[0]?.toUpperCase() || 'K';
  return (
    <span className="avatar community-avatar" aria-hidden="true">
      {source && source !== broken ? <img src={source} alt="" onError={() => setBroken(source)} /> : initial}
    </span>
  );
}

export function CommunityAvatar({ name, avatar, roomId, userId, photoSrc }: {
  name: string; avatar?: AvatarReference | null; roomId?: string; userId?: string; photoSrc?: string;
}) {
  let source: string | undefined;
  if (avatar?.kind === 'friend') source = friendImage(avatar.key);
  if (avatar?.kind === 'photo' && userId) {
    const route = photoSrc ?? (roomId
      ? `/api/rooms/${encodeURIComponent(roomId)}/avatars/${encodeURIComponent(userId)}`
      : '/api/profile/avatar/photo');
    source = `${route}?v=${avatar.version}`;
  }
  return <AvatarCircle name={name} source={source} />;
}

type Draft = { kind: 'initial' } | { kind: 'friend'; key: FriendAvatarKey } | { kind: 'photo'; image: string };

async function squarePhoto(file: File) {
  if (file.size > 10 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error();
  const image = await createImageBitmap(file);
  try {
    const side = Math.min(image.width, image.height);
    if (!side || image.width * image.height > 40_000_000) throw new Error();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 192;
    const context = canvas.getContext('2d');
    if (!context) throw new Error();
    context.fillStyle = '#fff';
    context.fillRect(0, 0, 192, 192);
    context.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 192, 192);
    for (const quality of [0.87, 0.76, 0.64, 0.52]) {
      const encoded = canvas.toDataURL('image/jpeg', quality);
      if (encoded.startsWith('data:image/jpeg;base64,') && encoded.length <= 30000) return encoded.split(',')[1];
    }
    throw new Error();
  } finally {
    image.close();
  }
}

function AvatarPicker({ user, lang, onSave, onClose }: {
  user: User; lang: Language; onSave: (user: User) => void; onClose: () => void;
}) {
  const copy = labels[lang];
  const t = makeT(lang);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [decoding, setDecoding] = useState(false);
  const [error, setError] = useState('');
  const uploadGeneration = useRef(0);
  const selection = draft ?? user.avatar ?? { kind: 'initial' };

  function choose(next: Draft) {
    uploadGeneration.current += 1;
    setDecoding(false);
    setError('');
    setDraft(next);
  }

  async function upload(file: File) {
    const generation = ++uploadGeneration.current;
    setError('');
    setDecoding(true);
    try {
      const image = await squarePhoto(file);
      if (generation === uploadGeneration.current) setDraft({ kind: 'photo', image });
    } catch {
      if (generation === uploadGeneration.current) setError(copy.fileError);
    } finally {
      if (generation === uploadGeneration.current) setDecoding(false);
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!draft || busy || decoding) return;
    setError('');
    setBusy(true);
    try {
      const result = await api<{ user: User }>('/profile/avatar', { method: 'PATCH', body: draft });
      onSave(result.user);
    } catch { setError(copy.saveError); }
    finally { setBusy(false); }
  }

  return (
    <Modal title={copy.profile} onClose={() => { if (!busy) onClose(); }} t={t}>
      <form className="modal-form avatar-picker" onSubmit={save}>
        <div className="avatar-picker-preview">
          {draft?.kind === 'photo'
            ? <AvatarCircle name={user.displayName} source={`data:image/jpeg;base64,${draft.image}`} />
            : <CommunityAvatar name={user.displayName} userId={user.id} avatar={draft?.kind === 'initial' ? null : draft ?? user.avatar} />}
          <label className="button button-outline avatar-file">
            <ImagePlus size={18} aria-hidden="true" />{copy.upload}
            <input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={event => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              if (file) void upload(file);
            }} />
          </label>
        </div>
        <p className="avatar-picker-note">{copy.visibility}</p>
        <fieldset className="avatar-options" disabled={busy}>
          <legend>{copy.friends}</legend>
          <div className="avatar-options-grid">
            <label className="avatar-option">
              <input type="radio" name="avatar" className="sr-only" checked={selection.kind === 'initial'}
                onChange={() => choose({ kind: 'initial' })} />
              <CommunityAvatar name={user.displayName} />
              <span>{copy.default}</span>
            </label>
            {friends.map(friend => (
              <label key={friend.key} className="avatar-option">
                <input type="radio" name="avatar" className="sr-only"
                  checked={selection.kind === 'friend' && selection.key === friend.key}
                  onChange={() => choose({ kind: 'friend', key: friend.key })} />
                <CommunityAvatar name={friend.ko} avatar={{ kind: 'friend', key: friend.key }} />
                <span>{lang === 'ko' ? friend.ko : friend.latin}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {error && <p role="alert" className="form-error">{error}</p>}
        <div className="form-actions">
          <button type="button" className="button button-ghost" onClick={onClose} disabled={busy}>{t('cancel')}</button>
          <button type="submit" className="button button-primary" disabled={!draft || busy || decoding}>{busy || decoding ? t('loading') : copy.save}</button>
        </div>
      </form>
    </Modal>
  );
}

export function ProfileAvatarEditor({ user, lang, onProfileChange }: {
  user: User; lang: Language; onProfileChange: (user: User) => void;
}) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const copy = labels[lang];

  return (
    <div className="community-profile">
      <button type="button" className="community-profile-button" disabled={user.suspended}
        onClick={() => { setSaved(false); setOpen(true); }}>
        <CommunityAvatar name={user.displayName} userId={user.id} avatar={user.avatar} />
        <span>{copy.profile}</span>
        <UserRound size={17} aria-hidden="true" />
      </button>
      {saved && <span role="status" className="community-profile-saved">{copy.success}</span>}
      {open && <AvatarPicker user={user} lang={lang} onClose={() => setOpen(false)}
        onSave={value => { onProfileChange(value); setOpen(false); setSaved(true); }} />}
    </div>
  );
}
