import { useId, useState, type FormEvent } from 'react';
import { ChevronRight, Globe2, Hash, LockKeyhole, Minus, Plus, UserRound, UserRoundPlus } from 'lucide-react';
import { errorMessage } from './api';
import type { Language, SpaceVisibility } from './types';
import './community-spaces.css';

const visibilityOrder = ['public', 'personal', 'invite-only'] as const;

const copy = {
  ko: {
    boardTitle: '여행 게시판', roomTitle: '그룹 채팅', boardSections: '게시판 목록', rooms: '채팅방 목록',
    addSection: '게시판 추가', addRoom: '채팅방 만들기', sectionName: '게시판 이름', roomName: '채팅방 이름',
    description: '소개 (선택)', visibility: '공개 범위', cancel: '취소', create: '만들기', creating: '만드는 중',
    empty: '아직 공간이 없습니다.', privateSignIn: '로그인하면 이용할 수 있는 공간을 볼 수 있습니다.', selectSection: '게시판을 선택하세요', invited: '초대됨',
    refreshSections: '게시판 목록 새로고침', refreshRooms: '채팅방 목록 새로고침',
    chatHelp: '공개 채팅방은 누구나 찾을 수 있습니다. 대화는 방에 참여한 멤버만 볼 수 있습니다.',
    invite: '멤버 초대', username: '상대방의 사용자명', inviting: '초대 중', inviteSuccess: '초대했습니다.',
    visibilityLabels: { public: '공개', personal: '나만 보기', 'invite-only': '초대 전용' },
    visibilityOptions: { public: '공개 · 누구나 목록에서 볼 수 있음', personal: '나만 보기 · 나만 이용', 'invite-only': '초대 전용 · 초대한 사람과 이용' },
  },
  en: {
    boardTitle: 'Travel Board', roomTitle: 'Group chat', boardSections: 'Board sections', rooms: 'Chat rooms',
    addSection: 'Add board section', addRoom: 'Create chat room', sectionName: 'Section name', roomName: 'Room name',
    description: 'Description (optional)', visibility: 'Visibility', cancel: 'Cancel', create: 'Create', creating: 'Creating',
    empty: 'No spaces yet.', privateSignIn: 'Sign in to see your spaces.', selectSection: 'Choose a board section', invited: 'Invited',
    refreshSections: 'Refresh board sections', refreshRooms: 'Refresh chat rooms',
    chatHelp: 'Anyone can find public rooms. Only members who join a room can read its messages.',
    invite: 'Invite a member', username: 'Their username', inviting: 'Inviting', inviteSuccess: 'Invitation added.',
    visibilityLabels: { public: 'Public', personal: 'Only me', 'invite-only': 'Invite-only' },
    visibilityOptions: { public: 'Public · visible to everyone', personal: 'Only me · private to you', 'invite-only': 'Invite-only · you and invited members' },
  },
  'zh-TW': {
    boardTitle: '旅遊討論區', roomTitle: '群組聊天', boardSections: '討論板列表', rooms: '聊天室列表',
    addSection: '新增討論板', addRoom: '建立聊天室', sectionName: '討論板名稱', roomName: '聊天室名稱',
    description: '簡介（選填）', visibility: '公開範圍', cancel: '取消', create: '建立', creating: '建立中',
    empty: '這裡還沒有空間。', privateSignIn: '登入後即可查看你能使用的空間。', selectSection: '選擇討論板', invited: '已受邀',
    refreshSections: '重新整理討論板列表', refreshRooms: '重新整理聊天室列表',
    chatHelp: '所有人都能找到公開聊天室。加入聊天室的成員才能查看訊息。',
    invite: '邀請成員', username: '對方的使用者名稱', inviting: '邀請中', inviteSuccess: '已加入邀請。',
    visibilityLabels: { public: '公開', personal: '僅限自己', 'invite-only': '僅限受邀者' },
    visibilityOptions: { public: '公開・所有人都能在列表看到', personal: '僅限自己・只有自己能使用', 'invite-only': '僅限受邀者・你和受邀成員' },
  },
} as const;

export const spaceCopy = (lang: Language) => copy[lang];

const systemSpaces = {
  general: { original: '자유 게시판', description: '여행 이야기와 질문을 나누는 공개 게시판입니다.', ko: ['자유 게시판', '여행 이야기와 질문을 나눠요.'], en: ['Travel board', 'Share travel stories and questions.'], 'zh-TW': ['旅行討論區', '分享旅行故事與問題。'] },
  'travel-questions': { original: '여행 질문', description: '코스와 여행 준비에 관한 질문을 나누는 회원 대화방입니다. 실시간 구조·상담을 보장하지 않습니다.', ko: ['여행 질문', '코스와 여행 준비에 관해 물어보세요.'], en: ['Travel questions', 'Ask about trails and planning your trip.'], 'zh-TW': ['旅行提問', '詢問路線與旅行準備。'] },
  'community-lounge': { original: '자유 대화', description: '여행 경험과 관심사를 나눕니다. 정확한 위치·연락처 등 개인정보 공유에 주의하세요.', ko: ['자유 대화', '여행 경험과 관심사를 나눠요.'], en: ['Travel lounge', 'Share your travel experiences and interests.'], 'zh-TW': ['旅人交流', '分享旅行經驗與興趣。'] },
} as const;

export function localizeSpace<T extends { id: string; name: string; description: string }>(item: T, lang: Language): T {
  const system = systemSpaces[item.id as keyof typeof systemSpaces];
  if (!system) return item;
  return { ...item, name: item.name === system.original ? system[lang][0] : item.name,
    description: item.description === system.description ? system[lang][1] : item.description };
}

type SpaceItem = { id: string; name: string; description: string; visibility: SpaceVisibility; status?: string };
type SpaceListProps = {
  kind: 'section' | 'room';
  lang: Language;
  items: readonly SpaceItem[];
  selectedId: string;
  loading: boolean;
  failed: boolean;
  signedIn: boolean;
  suspended: boolean;
  onAuth: () => void;
  onSelect: (id: string) => void;
  onCreate?: (input: { name: string; description: string; visibility: SpaceVisibility }) => Promise<void>;
};

export function CommunitySpaceList({ kind, lang, items, selectedId, loading, failed, signedIn, suspended, onAuth, onSelect, onCreate }: SpaceListProps) {
  const labels = copy[lang];
  const id = useId();
  const [expanded, setExpanded] = useState<Record<SpaceVisibility, boolean>>({ public: true, personal: false, 'invite-only': false });
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<SpaceVisibility>('personal');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const isBoard = kind === 'section';

  function openEditor() {
    if (!signedIn) { onAuth(); return; }
    setError('');
    setVisibility('personal');
    setEditing(true);
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!onCreate || busy || name.trim().length < 2) return;
    setBusy(true);
    setError('');
    try {
      await onCreate({ name: name.trim(), description: description.trim(), visibility });
      setExpanded(current => ({ ...current, [visibility]: true }));
      setName('');
      setDescription('');
      setEditing(false);
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return <div className="community-spaces" aria-label={isBoard ? labels.boardSections : labels.rooms}>
    {onCreate && !editing && <button type="button" className="community-space-add" onClick={openEditor} disabled={suspended}>
      <Plus size={17} aria-hidden="true" />{isBoard ? labels.addSection : labels.addRoom}
    </button>}
    {onCreate && editing && <form className="community-space-form form-stack" onSubmit={create}>
      <label>{isBoard ? labels.sectionName : labels.roomName}<input value={name} onChange={event => setName(event.target.value)} required minLength={2} maxLength={80} disabled={busy} /></label>
      <label>{labels.description}<input value={description} onChange={event => setDescription(event.target.value)} maxLength={240} disabled={busy} /></label>
      <label>{labels.visibility}<select value={visibility} onChange={event => setVisibility(event.target.value as SpaceVisibility)} disabled={busy}>
        {visibilityOrder.map(value => <option key={value} value={value}>{labels.visibilityOptions[value]}</option>)}
      </select></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="community-space-form-actions">
        <button type="button" className="button button-ghost button-small" onClick={() => setEditing(false)} disabled={busy}>{labels.cancel}</button>
        <button className="button button-primary button-small" disabled={busy || suspended || name.trim().length < 2}>{busy ? labels.creating : labels.create}</button>
      </div>
    </form>}
    {visibilityOrder.map(value => {
      const spaces = items.filter(item => item.visibility === value);
      const open = expanded[value];
      const panelId = `${id}-${value}`;
      const Icon = value === 'public' ? Globe2 : value === 'personal' ? UserRound : LockKeyhole;
      const DisclosureIcon = open ? Minus : Plus;
      return <section key={value} className="community-space-group">
        <h3><button type="button" aria-expanded={open} aria-controls={panelId} onClick={() => setExpanded(current => ({ ...current, [value]: !open }))}>
          <Icon size={16} aria-hidden="true" /><span>{labels.visibilityLabels[value]}{spaces.length > 0 && <small className="community-space-count"> · {spaces.length}</small>}</span><DisclosureIcon size={16} aria-hidden="true" />
        </button></h3>
        <div id={panelId} hidden={!open}>
          {spaces.length === 0 && !loading && !failed && <p className="community-space-empty">{!signedIn && value !== 'public' ? labels.privateSignIn : labels.empty}</p>}
          {spaces.length > 0 && <ul className="community-space-items">{spaces.map(item => <li key={item.id}>
            <button type="button" className="community-space-item" data-space-id={item.id} aria-current={selectedId === item.id ? 'true' : undefined} onClick={() => onSelect(item.id)}>
              <Hash size={15} aria-hidden="true" /><span><strong>{item.name}</strong>{(item.status || item.description) && <small>{item.status || item.description}</small>}</span><ChevronRight size={14} aria-hidden="true" />
            </button>
          </li>)}</ul>}
        </div>
      </section>;
    })}
  </div>;
}

export function SpaceInvitation({ lang, onInvite }: { lang: Language; onInvite: (username: string) => Promise<void> }) {
  const labels = copy[lang];
  const [username, setUsername] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [invited, setInvited] = useState(false);

  async function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    setInvited(false);
    try {
      await onInvite(username.trim());
      setUsername('');
      setInvited(true);
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return <details className="space-invitation">
    <summary><UserRoundPlus size={17} aria-hidden="true" />{labels.invite}</summary>
    <form className="space-invitation-form" onSubmit={invite}>
      <label>{labels.username}<input autoCapitalize="none" autoComplete="off" spellCheck={false} value={username} onChange={event => { setUsername(event.target.value); setInvited(false); }} pattern="[a-zA-Z0-9][a-zA-Z0-9_.\-]{2,31}" maxLength={32} required /></label>
      <button className="button button-primary button-small" disabled={busy}>{busy ? labels.inviting : labels.invite}</button>
      {error && <p role="alert" className="form-error">{error}</p>}
      {invited && <p role="status">{labels.inviteSuccess}</p>}
    </form>
  </details>;
}
