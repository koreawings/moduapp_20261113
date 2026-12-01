import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { ArrowLeft, ArrowRight, Ban, Check, Flag, Hash, Info, LogIn, LogOut, MessageCircle, MessagesSquare, PenLine, Plus, RefreshCw, Send, Settings, Shield, Users, X } from 'lucide-react';
import { ApiError, api, errorMessage } from './api';
import { EmptyState, ErrorNote, Modal, ReportModal } from './components';
import { CommunityAvatar, ProfileAvatarEditor } from './CommunityAvatar';
import { CommunitySpaceList, SpaceInvitation, localizeSpace, spaceCopy } from './CommunitySpaces';
import { ContentTranslation } from './ContentTranslation';
import { formatDate, type T } from './i18n';
import type { BoardSection, Language, Message, PendingMessage, Post, Room, SpaceVisibility, User } from './types';

type Props = { user: User | null; lang: Language; t: T; onAuth: () => void; onToast: (text: string) => void; context?: string; onClearContext: () => void; onProfileChange: (user: User) => void };
type Tab = 'board' | 'chat' | 'blocked' | 'feedback';
type SpaceInput = { name: string; description: string; visibility: SpaceVisibility };
type CommunityCapabilities = { communitySpaces: boolean; profileAvatars: boolean };

export default function Community(props: Props) {
  const { user, lang, t, context, onClearContext, onProfileChange } = props;
  const labels = spaceCopy(lang);
  const [tab, setTab] = useState<Tab>(context ? 'chat' : 'board');
  const [capabilities, setCapabilities] = useState<Partial<CommunityCapabilities>>({});
  const tabId = useId();
  const tabs = [['board', PenLine, labels.boardTitle], ['chat', MessagesSquare, labels.roomTitle]] as const;
  const settings = useRef<HTMLDetailsElement>(null);
  useEffect(() => { if (context) setTab('chat'); }, [context]);
  useEffect(() => {
    const controller = new AbortController();
    void api<{ capabilities?: CommunityCapabilities }>('/health', { signal: controller.signal })
      .then(health => setCapabilities(health.capabilities ?? {}))
      .catch(() => { /* Keep the existing board and chat available without optional controls. */ });
    return () => controller.abort();
  }, []);

  function moveTab(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const offsets = { ArrowLeft: -1, ArrowRight: 1, Home: -index, End: tabs.length - 1 - index };
    if (!Object.hasOwn(offsets, event.key)) return;
    event.preventDefault();
    const [next] = tabs[(index + offsets[event.key as keyof typeof offsets] + tabs.length) % tabs.length];
    setTab(next);
    document.getElementById(`${tabId}-${next}`)?.focus();
  }

  return <section className="page-shell community-page"><div className="page-intro"><h1>{t('communityTitle')}</h1><p>{t('communityBody')}</p></div>
    {user?.suspended && <div className="notice error-note"><Shield size={20} /><p>{t('suspended')}</p></div>}
    <div className="community-account-tools">
      {user && capabilities.profileAvatars === true && <ProfileAvatarEditor key={user.id} user={user} lang={lang} onProfileChange={onProfileChange} />}
      <details className="community-settings" ref={settings}>
        <summary><Settings size={17} aria-hidden="true" />{t('communitySettings')}</summary>
        <div className="community-settings-menu">
          {(['blocked', 'feedback'] as const).map(key => <button type="button" id={`${tabId}-${key}`} key={key} onClick={() => { setTab(key); if (settings.current) settings.current.open = false; requestAnimationFrame(() => document.getElementById(`${tabId}-panel`)?.focus()); }}><span>{t(key)}</span></button>)}
        </div>
      </details>
    </div>
    <div className="section-tabs community-tabs" aria-label={t('community')} role="tablist">{tabs.map(([key, Icon, label], index) => <button key={key} id={`${tabId}-${key}`} role="tab" tabIndex={tab === key || (index === 0 && tab !== 'board' && tab !== 'chat') ? 0 : -1} aria-selected={tab === key} aria-controls={`${tabId}-panel`} className={tab === key ? 'selected' : ''} onClick={() => setTab(key)} onKeyDown={event => moveTab(event, index)}><Icon size={17} aria-hidden="true" />{label}</button>)}</div>
    {context && <div className="context-banner"><Info size={18} /><p>{context}</p><button className="icon-button" onClick={onClearContext} aria-label={t('close')}><X size={16} /></button></div>}
    <div id={`${tabId}-panel`} tabIndex={-1} role={tab === 'board' || tab === 'chat' ? 'tabpanel' : 'region'} aria-label={tab === 'blocked' || tab === 'feedback' ? t(tab) : undefined} aria-labelledby={tab === 'board' || tab === 'chat' ? `${tabId}-${tab}` : undefined}>
      {tab === 'board' && <Board key={user?.id ?? 'guest'} {...props} canCreateSpaces={capabilities.communitySpaces === true} />}
      {tab === 'chat' && <ChatPanel key={user?.id ?? 'guest'} {...props} canCreateSpaces={capabilities.communitySpaces === true} />}
      {tab === 'blocked' && <BlockedPanel key={user?.id ?? 'guest'} {...props} />}
      {tab === 'feedback' && <FeedbackPanel key={user?.id ?? 'guest'} {...props} />}
    </div>
  </section>;
}

function JoinPrompt({ t, onAuth }: { t: T; onAuth: () => void }) {
  return <div className="join-prompt"><span className="join-icon"><Users size={27} /></span><div><strong>{t('signInToJoin')}</strong><p>{t('authBody')}</p></div><button className="button button-primary" onClick={onAuth}>{t('login')}<ArrowRight size={17} /></button></div>;
}

function Avatar({ name }: { name: string }) { return <span className="avatar" aria-hidden="true">{name.trim().slice(0, 1).toUpperCase() || 'K'}</span>; }

function Board(props: Props & { canCreateSpaces: boolean }) {
  const { user, lang, t, onAuth, onToast, canCreateSpaces } = props;
  const labels = spaceCopy(lang);
  const [sections, setSections] = useState<BoardSection[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const generation = useRef(0);
  const displaySections = sections.map(section => localizeSpace(section, lang));
  const selected = displaySections.find(section => section.id === selectedId) ?? displaySections.find(section => section.id === 'general') ?? displaySections[0];

  const refresh = useCallback(async () => {
    const request = ++generation.current;
    try {
      const result = await api<{ sections: BoardSection[] }>('/board-sections');
      if (request === generation.current) { setSections(result.sections); setError(''); }
    } catch (error) {
      if (request === generation.current) setError(errorMessage(error));
    } finally {
      if (request === generation.current) setLoading(false);
    }
  }, []);
  useEffect(() => { void refresh(); return () => { generation.current += 1; }; }, [refresh]);

  async function createSection(input: SpaceInput) {
    const { section } = await api<{ section: BoardSection }>('/board-sections', { method: 'POST', body: input });
    generation.current += 1;
    setSections(current => [...current.filter(item => item.id !== section.id), section]);
    setSelectedId(section.id);
    setError('');
    setLoading(false);
    onToast(t('sectionCreated'));
    void refresh();
  }

  return <div className="board-layout board-layout-spaces">
    <aside className="board-space-sidebar">
      <div className="community-space-heading"><h2>{labels.boardSections}</h2><button className="icon-button" onClick={() => void refresh()} aria-label={labels.refreshSections}><RefreshCw size={17} /></button></div>
      {error && <ErrorNote message={error} onRetry={() => void refresh()} t={t} />}
      {loading && <p className="loading-line" role="status">{t('loading')}</p>}
      <CommunitySpaceList kind="section" lang={lang} items={displaySections.map(section => ({ ...section, status: section.invited ? labels.invited : undefined }))} selectedId={selected?.id ?? ''}
        loading={loading} failed={Boolean(error)} signedIn={Boolean(user)} suspended={Boolean(user?.suspended)} onAuth={onAuth} onSelect={setSelectedId} onCreate={canCreateSpaces ? createSection : undefined} />
    </aside>
    <div className="board-main">
      {!user && <JoinPrompt t={t} onAuth={onAuth} />}
      {selected ? <BoardFeed key={selected.id} {...props} section={selected} onRefreshSections={refresh} /> : !loading && !error && <EmptyState title={labels.selectSection} />}
    </div>
  </div>;
}

function BoardFeed({ section, user, lang, t, onAuth, onToast, onRefreshSections }: Props & { section: BoardSection; onRefreshSections: () => Promise<void> }) {
  const labels = spaceCopy(lang);
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [writing, setWriting] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [writeError, setWriteError] = useState('');
  const [report, setReport] = useState<{ targetType: 'post' | 'comment'; targetId: string } | null>(null);
  const controller = useRef<AbortController | null>(null);
  const mounted = useRef(false);

  const refresh = useCallback(async () => {
    if (!mounted.current) return;
    controller.current?.abort();
    const request = new AbortController();
    controller.current = request;
    setError('');
    try {
      const result = await api<{ posts: Post[] }>(`/posts?section=${encodeURIComponent(section.id)}`, { signal: request.signal });
      if (!request.signal.aborted) setPosts(result.posts);
    } catch (error) {
      if (request.signal.aborted) return;
      setPosts([]);
      setError(errorMessage(error));
      if (error instanceof ApiError && [401, 403, 404].includes(error.status)) void onRefreshSections();
    } finally {
      if (!request.signal.aborted) setLoading(false);
    }
  }, [onRefreshSections, section.id]);
  useEffect(() => {
    mounted.current = true;
    void refresh();
    return () => { mounted.current = false; controller.current?.abort(); };
  }, [refresh]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setWriteError('');
    try {
      await api('/posts', { method: 'POST', body: { title, body, section: section.id } });
      setWriting(false);
      setTitle('');
      setBody('');
      onToast(t('postPublished'));
      await refresh();
    } catch (error) { setWriteError(errorMessage(error)); } finally { setBusy(false); }
  }

  async function block(userId: string) {
    try {
      await api('/blocks', { method: 'POST', body: { userId } });
      onToast(t('memberBlocked'));
      await refresh();
    } catch (error) { setError(errorMessage(error)); }
  }

  return <>
    <div className="section-toolbar board-section-toolbar">
      <div><h2>{section.name} <span className="count-pill">{posts.length}</span></h2><p>{labels.visibilityLabels[section.visibility]}{section.description && ` · ${section.description}`}</p></div>
      <div className="board-section-actions">
        <button className="icon-button" onClick={() => void refresh()} aria-label={t('refresh')}><RefreshCw size={17} /></button>
        <button className="button button-primary button-small" onClick={() => user ? setWriting(!writing) : onAuth()} disabled={user?.suspended}><Plus size={17} />{t('writePost')}</button>
      </div>
    </div>
    {section.canInvite && !user?.suspended && <SpaceInvitation lang={lang} onInvite={async username => { await api(`/board-sections/${encodeURIComponent(section.id)}/invitations`, { method: 'POST', body: { username } }); }} />}
    {writing && <form className="panel form-stack post-form" onSubmit={submit}><label>{t('postTitle')}<input value={title} onChange={e => setTitle(e.target.value)} required minLength={2} maxLength={120} /></label><label>{t('postBody')}<textarea value={body} onChange={e => setBody(e.target.value)} required minLength={2} maxLength={5000} rows={5} /></label>{writeError && <p role="alert" className="form-error">{writeError}</p>}<div className="form-actions"><button type="button" className="button button-ghost" onClick={() => setWriting(false)}>{t('cancel')}</button><button className="button button-primary" disabled={busy}>{busy ? t('loading') : t('publish')}<Send size={16} /></button></div></form>}
    {error && <ErrorNote message={error} onRetry={() => void refresh()} t={t} />}
    {loading ? <p className="loading-line" role="status">{t('loading')}</p> : !error && posts.length === 0 ? <EmptyState title={t('noPosts')} body={t('noPostsBody')} /> : posts.map(post => <article className="post-card" key={post.id}>
      <div className="post-author">
        <CommunityAvatar name={post.authorName} avatar={post.authorAvatar} userId={post.authorId} photoSrc={`/api/sections/${encodeURIComponent(section.id)}/avatars/${encodeURIComponent(post.authorId)}`} />
        <div><strong>{post.authorName}</strong><time dateTime={post.createdAt}>{formatDate(post.createdAt, lang)}</time></div>
        {user && user.id !== post.authorId && <div className="post-tools"><button className="icon-button" aria-label={t('report')} title={t('report')} onClick={() => setReport({ targetType: 'post', targetId: post.id })}><Flag size={16} /></button><button className="icon-button" aria-label={t('block')} title={t('block')} onClick={() => void block(post.authorId)}><Ban size={16} /></button></div>}
      </div>
      <ContentTranslation key={`${lang}:${post.id}:${post.version}`} targetType="post" targetId={post.id} lang={lang} sourceKey={`${post.title}\n${post.body}`} consentScope={user?.id}><h3>{post.title}</h3><p className="user-content post-text">{post.body}</p></ContentTranslation>
      <div className="comments-heading"><MessageCircle size={15} />{t('comment')} {post.comments?.length ?? 0}</div>
      {(post.comments?.length ?? 0) >= 100 && <p className="fine-print">{t('commentLimit')}</p>}
      <div className="comments-list">{(post.comments ?? []).map(comment => <div className="comment-row" key={comment.id}>
        <CommunityAvatar name={comment.authorName} avatar={comment.authorAvatar} userId={comment.authorId} photoSrc={`/api/sections/${encodeURIComponent(section.id)}/avatars/${encodeURIComponent(comment.authorId)}`} />
        <div><strong>{comment.authorName}</strong><span className="comment-date">{formatDate(comment.createdAt, lang)}</span><ContentTranslation key={`${lang}:${comment.id}`} targetType="comment" targetId={comment.id} lang={lang} sourceKey={comment.body} consentScope={user?.id}><p className="user-content">{comment.body}</p></ContentTranslation></div>
        {user && user.id !== comment.authorId && <button className="icon-button" aria-label={t('report')} title={t('report')} onClick={() => setReport({ targetType: 'comment', targetId: comment.id })}><Flag size={14} /></button>}
      </div>)}</div>
      {user && !user.suspended ? <CommentForm postId={post.id} t={t} onSaved={refresh} /> : !user && <button className="text-button muted" onClick={onAuth}>{t('loginRequired')}</button>}
    </article>)}
    {report && <ReportModal target={report} t={t} onClose={() => setReport(null)} onSuccess={onToast} />}
  </>;
}

function CommentForm({ postId, t, onSaved }: { postId: string; t: T; onSaved: () => Promise<void> }) {
  const [body, setBody] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  async function submit(event: FormEvent) { event.preventDefault(); setBusy(true); setError(''); try { await api(`/posts/${encodeURIComponent(postId)}/comments`, { method: 'POST', body: { body } }); setBody(''); await onSaved(); } catch (error) { setError(errorMessage(error)); } finally { setBusy(false); } }
  return <form className="comment-form" onSubmit={submit}><label className="sr-only" htmlFor={`comment-${postId}`}>{t('comment')}</label><input id={`comment-${postId}`} placeholder={t('commentPlaceholder')} value={body} onChange={e => setBody(e.target.value)} required maxLength={2000} /><button className="icon-button" disabled={busy || !body.trim()} aria-label={t('addComment')}><Send size={18} /></button>{error && <p className="form-error" role="alert">{error}</p>}</form>;
}

function ChatPanel({ user, lang, t, onAuth, onToast, canCreateSpaces }: Props & { canCreateSpaces: boolean }) {
  const labels = spaceCopy(lang);
  const [rooms, setRooms] = useState<Room[]>([]); const [selectedId, setSelectedId] = useState(''); const [roomsError, setRoomsError] = useState(''); const [roomsLoading, setRoomsLoading] = useState(true);
  const [snapshot, setSnapshot] = useState<{ roomId: string; userId: string; messages: Message[] }>({ roomId: '', userId: '', messages: [] }); const [messageError, setMessageError] = useState(''); const [loadingMessages, setLoadingMessages] = useState(false);
  const messages = snapshot.roomId === selectedId && snapshot.userId === user?.id ? snapshot.messages : [];
  const setMessages = useCallback((next: Message[] | ((current: Message[]) => Message[])) => { setSnapshot(current => ({ roomId: selectedId, userId: user?.id ?? '', messages: typeof next === 'function' ? next(current.roomId === selectedId && current.userId === user?.id ? current.messages : []) : next })); }, [selectedId, user?.id]);
  const [draft, setDraft] = useState(''); const [pending, setPending] = useState<PendingMessage[]>([]); const [membershipBusy, setMembershipBusy] = useState(false);
  const [report, setReport] = useState<{ targetType: 'message'; targetId: string } | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [historyPages, setHistoryPages] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  const scrollRestore = useRef<{ id: string; offset: number; top: number } | 'bottom' | null>(null);
  const oldestSequence = useRef<number | null>(null);
  const fetchedPages = useRef(1);
  const conversationHeading = useRef<HTMLHeadingElement>(null);
  const sendControllers = useRef(new Map<string, AbortController>()); const messagePane = useRef<HTMLDivElement>(null); const previousRoom = useRef(''); const roomsGeneration = useRef(0); const requestContext = useRef(''); requestContext.current = `${selectedId}:${user?.id ?? ''}`;
  const displayRooms = rooms.map(room => localizeSpace(room, lang));
  const selected = displayRooms.find(room => room.id === selectedId);
  const refreshRooms = useCallback(async () => { const generation = ++roomsGeneration.current; try { const data = await api<{ rooms: Room[] }>('/rooms'); if (generation === roomsGeneration.current) { setRooms(data.rooms); setRoomsError(''); } } catch (error) { if (generation === roomsGeneration.current) setRoomsError(errorMessage(error)); } finally { if (generation === roomsGeneration.current) setRoomsLoading(false); } }, []);
  useEffect(() => { void refreshRooms(); return () => { roomsGeneration.current += 1; }; }, [refreshRooms, user?.id]);
  async function createRoom(input: SpaceInput) {
    const { room } = await api<{ room: Room }>('/rooms', { method: 'POST', body: input });
    roomsGeneration.current += 1;
    setRooms(current => [...current.filter(item => item.id !== room.id), room]);
    showRoom(room.id);
    setRoomsError('');
    setRoomsLoading(false);
    onToast(t('roomCreated'));
  }
  useEffect(() => {
    const roomSession = `${selectedId}:${user?.id ?? ''}:${Boolean(selected?.joined)}`;
    if (previousRoom.current !== roomSession) {
      sendControllers.current.forEach(controller => controller.abort()); sendControllers.current.clear();
      setMessages([]); setMessageError(''); setPending([]); setDraft(''); setHasMore(false); setLoadingEarlier(false); setConfirmLeave(false);
      previousRoom.current = roomSession; scrollRestore.current = 'bottom'; oldestSequence.current = null; fetchedPages.current = 1;
      if (historyPages !== 1) { setHistoryPages(1); return; }
    }
    if (!user || !selected?.joined) return;
    const controller = new AbortController(); let timer: ReturnType<typeof setTimeout>; let active = true;
    if (historyPages === 1) setLoadingMessages(true);
    async function poll() {
      try {
        // Revalidate every displayed page so hidden or blocked messages do not linger.
        let before: string | null = null;
        let combined: Message[] = [];
        let more = false;
        let pageCount = 0;
        let lastSequence: number | null = null;
        const anchor = oldestSequence.current;
        const seenCursors = new Set<string>();
        while (true) {
          const suffix = before ? `?before=${encodeURIComponent(before)}` : '';
          const data: { messages: Message[]; hasMore: boolean; nextCursor: string | null; oldestSequence: number | null } = await api(`/rooms/${encodeURIComponent(selectedId)}/messages${suffix}`, { signal: controller.signal });
          pageCount += 1;
          combined = [...data.messages, ...combined];
          more = Boolean(data.hasMore && data.nextCursor);
          before = data.nextCursor;
          lastSequence = data.oldestSequence;
          if (!more || (pageCount >= historyPages && (anchor === null || (lastSequence !== null && lastSequence <= anchor)))) break;
          if (!before || seenCursors.has(before) || data.messages.length === 0 || !Number.isFinite(lastSequence)) throw new Error('Unable to load earlier messages.');
          seenCursors.add(before);
        }
        if (active) {
          const pane = messagePane.current;
          if (!scrollRestore.current && pane) scrollRestore.current = pane.scrollHeight - pane.scrollTop - pane.clientHeight < 120 ? 'bottom' : rememberPosition();
          const unique = [...new Map(combined.map(message => [message.id, message])).values()];
          fetchedPages.current = pageCount;
          if (historyPages > 1) oldestSequence.current = lastSequence;
          setMessages(unique); setHasMore(more); setMessageError('');
          setPending(current => current.filter(item => !unique.some(message => message.authorId === user?.id && message.clientMessageId === item.clientMessageId)));
        }
      } catch (error) {
        if (active && !(error instanceof DOMException && error.name === 'AbortError')) { setMessages([]); setHasMore(false); scrollRestore.current = null; setMessageError(errorMessage(error)); if (error instanceof ApiError && [401, 403, 404].includes(error.status)) void refreshRooms(); }
      } finally {
        if (active) { setLoadingMessages(false); setLoadingEarlier(false); timer = setTimeout(() => { void refreshRooms(); void poll(); }, 3000); }
      }
    }
    void poll(); return () => { active = false; controller.abort(); clearTimeout(timer); };
  }, [selectedId, selected?.joined, user?.id, historyPages, refreshRooms, setMessages]);
  useEffect(() => { const controllers = sendControllers.current; return () => { controllers.forEach(controller => controller.abort()); controllers.clear(); }; }, []);
  useLayoutEffect(() => {
    const pane = messagePane.current;
    const restore = scrollRestore.current;
    if (!pane || !restore || loadingEarlier || loadingMessages) return;
    if (restore === 'bottom') pane.scrollTop = pane.scrollHeight;
    else {
      const anchor = restore.id ? pane.querySelector<HTMLElement>(`[data-message-id="${CSS.escape(restore.id)}"]`) : null;
      pane.scrollTop = anchor ? pane.scrollTop + anchor.getBoundingClientRect().top - pane.getBoundingClientRect().top - restore.offset : restore.top;
    }
    scrollRestore.current = null;
  }, [messages, pending.length, loadingEarlier, loadingMessages]);
  function rememberPosition() {
    const pane = messagePane.current;
    if (!pane) return null;
    const top = pane.getBoundingClientRect().top;
    const anchor = [...pane.querySelectorAll<HTMLElement>('[data-message-id]')].find(row => row.getBoundingClientRect().bottom > top);
    return { id: anchor?.dataset.messageId ?? '', offset: anchor ? anchor.getBoundingClientRect().top - top : 0, top: pane.scrollTop };
  }
  function showRoom(id: string) {
    setSelectedId(id);
    requestAnimationFrame(() => {
      conversationHeading.current?.focus({ preventScroll: true });
      conversationHeading.current?.closest('.chat-conversation')?.scrollIntoView({ block: 'start' });
    });
  }
  function earlier() {
    if (!hasMore || loadingEarlier) return;
    scrollRestore.current = rememberPosition();
    setLoadingEarlier(true); setHistoryPages(fetchedPages.current + 1);
  }
  async function membership(join: boolean) {
    if (!user) { onAuth(); return; } if (!selected) return;
    const contextKey = `${selected.id}:${user.id}`;
    roomsGeneration.current += 1; setMembershipBusy(true); setMessageError('');
    try { await api(`/rooms/${encodeURIComponent(selected.id)}/${join ? 'join' : 'membership'}`, { method: join ? 'POST' : 'DELETE', body: {} }); if (!join && requestContext.current === contextKey) { setMessages([]); sendControllers.current.forEach(controller => controller.abort()); setPending([]); setConfirmLeave(false); } await refreshRooms(); }
    catch (error) { if (requestContext.current === contextKey) setMessageError(errorMessage(error)); } finally { setMembershipBusy(false); }
  }
  async function sendPending(item: PendingMessage) {
    if (sendControllers.current.has(item.clientMessageId)) return;
    const controller = new AbortController(); const contextKey = `${item.roomId}:${user?.id ?? ''}`; sendControllers.current.set(item.clientMessageId, controller);
    setPending(current => current.map(p => p.clientMessageId === item.clientMessageId ? { ...p, state: 'sending', error: undefined } : p));
    try {
      const data = await api<{ message: Message }>(`/rooms/${encodeURIComponent(item.roomId)}/messages`, { method: 'POST', body: { body: item.body, clientMessageId: item.clientMessageId }, signal: controller.signal });
      if (!controller.signal.aborted && requestContext.current === contextKey) { setPending(current => current.filter(p => p.clientMessageId !== item.clientMessageId)); setMessages(current => current.some(m => m.id === data.message.id) ? current : [...current, data.message]); }
    } catch (error) {
      if (requestContext.current !== contextKey) return;
      const cancelled = error instanceof DOMException && error.name === 'AbortError';
      setPending(current => current.map(p => p.clientMessageId === item.clientMessageId ? { ...p, state: cancelled ? 'cancelled' : 'failed', error: cancelled ? undefined : errorMessage(error) } : p));
      if (error instanceof ApiError && [401, 403].includes(error.status)) { setMessages([]); setMessageError(errorMessage(error)); void refreshRooms(); }
    } finally { sendControllers.current.delete(item.clientMessageId); }
  }
  function submitMessage(event: FormEvent) {
    event.preventDefault(); if (!draft.trim() || !selected?.joined || selected.locked || !user || user.suspended) return;
    const item: PendingMessage = { clientMessageId: crypto.randomUUID(), roomId: selected.id, body: draft.trim(), state: 'sending' };
    setPending(current => [...current, item]); setDraft(''); void sendPending(item);
    requestAnimationFrame(() => { if (messagePane.current) messagePane.current.scrollTop = messagePane.current.scrollHeight; });
  }
  async function block(userId: string) { try { await api('/blocks', { method: 'POST', body: { userId } }); setMessages(current => current.filter(m => m.authorId !== userId)); onToast(t('memberBlocked')); } catch (error) { setMessageError(errorMessage(error)); } }
  const roomItems = displayRooms.map(room => ({
    ...room,
    status: room.locked ? t('locked') : room.joined ? t('joined') : room.invited ? labels.invited : undefined,
  }));
  return <><div className={`chat-layout chat-layout-spaces${selected ? ' has-selected-room' : ''}`}><aside className="room-list room-list-spaces">
    <div className="community-space-heading"><h2>{labels.rooms}</h2><button className="icon-button" onClick={() => void refreshRooms()} aria-label={labels.refreshRooms}><RefreshCw size={17} /></button></div>
    {roomsError && <ErrorNote message={roomsError} t={t} onRetry={() => void refreshRooms()} />}
    {roomsLoading && <p className="loading-line" role="status">{t('loading')}</p>}
    <CommunitySpaceList kind="room" lang={lang} items={roomItems} selectedId={selectedId}
      loading={roomsLoading} failed={Boolean(roomsError)} signedIn={Boolean(user)} suspended={Boolean(user?.suspended)} onAuth={onAuth} onSelect={showRoom} onCreate={canCreateSpaces ? createRoom : undefined} />
    </aside>
    <div className="chat-conversation">{!selected ? <EmptyState title={t('selectRoom')} /> : <>
    <button type="button" className="chat-back-to-rooms" onClick={() => { const id = selected.id; setSelectedId(''); requestAnimationFrame(() => document.querySelector<HTMLButtonElement>(`.room-list [data-space-id="${CSS.escape(id)}"]`)?.focus()); }}><ArrowLeft size={18} aria-hidden="true" />{labels.rooms}</button>
    <div className="chat-heading"><span className="room-symbol"><Hash size={23} /></span><div><h2 ref={conversationHeading} tabIndex={-1}>{selected.name}</h2><small>{labels.visibilityLabels[selected.visibility]}{selected.locked && ` · ${t('locked')}`}</small></div>{selected.joined && <button className="button button-small button-ghost" disabled={membershipBusy} onClick={() => setConfirmLeave(true)}><LogOut size={15} />{t('leaveRoom')}</button>}</div>
    {selected.canInvite && !user?.suspended && <SpaceInvitation key={selected.id} lang={lang} onInvite={async username => { await api(`/rooms/${encodeURIComponent(selected.id)}/invitations`, { method: 'POST', body: { username } }); }} />}
    {!user ? <div className="chat-gate"><JoinPrompt t={t} onAuth={onAuth} /></div> : !selected.joined ? <div className="chat-gate"><EmptyState title={selected.name} body={selected.description}><button className="button button-primary" onClick={() => void membership(true)} disabled={membershipBusy || user.suspended}><LogIn size={17} />{membershipBusy ? t('loading') : t('joinRoom')}</button></EmptyState>{messageError && <ErrorNote message={messageError} t={t} />}</div> : <>{messageError && <div className="chat-access-error" role="alert"><strong>{t('messagesUnavailable')}</strong><p>{messageError}</p></div>}<div className="message-list" ref={messagePane} aria-label={t('chat')}>
    {hasMore && <button type="button" className="chat-earlier" onClick={earlier} disabled={loadingEarlier}>{loadingEarlier ? t('loading') : t('earlierMessages')}</button>}
    {loadingMessages && <p className="loading-line">{t('loading')}</p>}{!loadingMessages && !messageError && messages.length === 0 && <div className="chat-empty"><MessagesSquare size={32} /><p>{t('emptyMessages')}</p></div>}
    {messages.map(message => {
      const own = message.authorId === user.id;
      return <div className={`message-row ${own ? 'own' : ''}`} key={message.id} data-message-id={message.id}>
        <CommunityAvatar name={message.authorName} avatar={message.authorAvatar ?? (own ? user.avatar : undefined)} roomId={message.roomId} userId={message.authorId} />
        <div className="message-content"><div className="message-label"><strong>{message.authorName}</strong><time dateTime={message.createdAt}>{formatDate(message.createdAt, lang)}</time></div><ContentTranslation key={`${lang}:${message.id}`} targetType="message" targetId={message.id} lang={lang} sourceKey={message.body} consentScope={user.id}><p className="message-bubble user-content">{message.body}</p></ContentTranslation>{!own && <div className="message-actions"><button onClick={() => setReport({ targetType: 'message', targetId: message.id })}><Flag size={14} />{t('report')}</button><button onClick={() => void block(message.authorId)}><Ban size={14} />{t('block')}</button></div>}</div>
      </div>;
    })}
    {pending.filter(item => item.roomId === selectedId).map(item => <div className="pending-message" key={item.clientMessageId}><p className="user-content">{item.body}</p><small>{t(item.state === 'sending' ? 'sending' : item.state === 'cancelled' ? 'cancelled' : 'sendFailed')}</small>{item.error && <p className="form-error">{item.error}</p>}<div>{item.state === 'sending' ? <button className="text-button" onClick={() => sendControllers.current.get(item.clientMessageId)?.abort()}>{t('cancelSend')}</button> : <><button className="text-button" onClick={() => void sendPending(item)} disabled={user.suspended}><RefreshCw size={12} />{t('retryMessage')}</button><button className="text-button" onClick={() => setPending(current => current.filter(p => p.clientMessageId !== item.clientMessageId))}>{t('dismissDraft')}</button></>}</div></div>)}
    </div><form className="message-compose" onSubmit={submitMessage}><label className="sr-only" htmlFor="chat-message">{t('messagePlaceholder')}</label><textarea id="chat-message" placeholder={selected.locked ? t('locked') : t('messagePlaceholder')} value={draft} onChange={e => setDraft(e.target.value)} maxLength={2000} rows={2} disabled={selected.locked || user.suspended} onKeyDown={event => { if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} /><button className="send-button" aria-label={t('send')} disabled={!draft.trim() || selected.locked || user.suspended}><Send size={20} /></button></form></>}
    </>}</div></div>{report && <ReportModal target={report} t={t} onClose={() => setReport(null)} onSuccess={onToast} />}
    {confirmLeave && selected && <Modal title={t('leaveRoomConfirm')} onClose={() => { if (!membershipBusy) setConfirmLeave(false); }} t={t}><div className="modal-form"><p>{t('leaveRoomHistory')}</p>{messageError && <p className="form-error" role="alert">{messageError}</p>}<div className="form-actions"><button className="button button-ghost" onClick={() => setConfirmLeave(false)} disabled={membershipBusy}>{t('cancel')}</button><button className="button button-primary" onClick={() => void membership(false)} disabled={membershipBusy}>{membershipBusy ? t('loading') : t('leaveRoom')}</button></div></div></Modal>}
    </>;
}

function BlockedPanel({ user, t, onAuth, onToast }: Props) {
  const [blocks, setBlocks] = useState<{ userId: string; displayName: string }[]>([]); const [error, setError] = useState(''); const [loading, setLoading] = useState(true);
  const refresh = useCallback(async () => { if (!user) return; setError(''); try { const data = await api<{ blocks: { userId: string; displayName: string }[] }>('/blocks'); setBlocks(data.blocks); } catch (error) { setError(errorMessage(error)); } finally { setLoading(false); } }, [user?.id]);
  useEffect(() => { void refresh(); }, [refresh]);
  async function unblock(userId: string) { try { await api(`/blocks/${encodeURIComponent(userId)}`, { method: 'DELETE', body: {} }); await refresh(); onToast(t('memberUnblocked')); } catch (error) { setError(errorMessage(error)); } }
  if (!user) return <JoinPrompt t={t} onAuth={onAuth} />;
  return <div className="narrow-panel panel"><h2>{t('blocked')}</h2><p className="muted">{t('blockBody')}</p>{error && <ErrorNote message={error} t={t} onRetry={() => void refresh()} />}{loading ? <p>{t('loading')}</p> : blocks.length === 0 ? <EmptyState title={t('noBlocks')} compact /> : <div className="management-list">{blocks.map(block => <div className="management-row" key={block.userId}><Avatar name={block.displayName} /><strong>{block.displayName}</strong><button className="button button-small button-outline" onClick={() => void unblock(block.userId)}>{t('unblock')}</button></div>)}</div>}</div>;
}

function FeedbackPanel({ user, t, onAuth }: Props) {
  const [category, setCategory] = useState('usability'); const [body, setBody] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [sent, setSent] = useState(false);
  async function submit(event: FormEvent) { event.preventDefault(); setError(''); setBusy(true); try { await api('/feedback', { method: 'POST', body: { category, body } }); setBody(''); setSent(true); } catch (error) { setError(errorMessage(error)); } finally { setBusy(false); } }
  if (!user) return <JoinPrompt t={t} onAuth={onAuth} />;
  return <div className="narrow-panel panel"><h2>{t('feedbackTitle')}</h2><p className="muted">{t('feedbackBody')}</p><form onSubmit={submit} className="form-stack"><label>{t('feedbackCategory')}<select value={category} onChange={e => setCategory(e.target.value)}>{['usability', 'dataIssue', 'bug', 'suggestion'].map(key => <option key={key} value={key}>{t(key)}</option>)}</select></label><label>{t('feedback')}<textarea value={body} onChange={e => { setBody(e.target.value); setSent(false); }} required minLength={3} maxLength={4000} rows={6} /></label>{error && <p className="form-error" role="alert">{error}</p>}{sent && <p className="success-text" role="status"><Check size={16} />{t('feedbackSent')}</p>}<button className="button button-primary" disabled={busy || user.suspended}>{busy ? t('loading') : t('sendFeedback')}<ArrowRight size={17} /></button></form></div>;
}



