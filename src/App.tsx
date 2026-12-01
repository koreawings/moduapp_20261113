import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Bookmark, Check, ChevronRight, Compass, Globe2, HeartHandshake, Info, Leaf, LogOut, MapPin, Menu, Mountain, Search, ShieldCheck, SlidersHorizontal, Users, WifiOff, X } from 'lucide-react';
import { api, errorMessage } from './api';
import { Logo } from './Brand';
import { AuthModal, CourseCard, CourseDetail, EmptyState, ErrorNote, MountainArt, Toast } from './components';
import { defaultAnswers, filterCourses, isCourseEligible, loadSavedCourses, persistSavedCourses, recommendCourses } from './domain';
import { formatDate, makeT, type T } from './i18n';
import type { Course, Language, Page, QuizAnswers, SavedCourse, User } from './types';
import Community from './Community';
import Admin from './Admin';
import Journey, { PreferenceCard } from './JourneyPage';
import { VisitorCatalog, VisitorComparison, VisitorDetail, VisitorRouteList, visitorTitle } from './VisitorGuide';
import { browserLanguage } from './visitor-language';
import { emptyJourney, JOURNEY_KEY, loadJourney, reviseJourney, selectJourneyGuide } from './journey';
import { findRouteGuide, loadSavedGuides, routeActions, SAVED_GUIDES_KEY, toggleSavedGuide } from './visitor-routes';
import { routeGuides } from './route-guides';

function initialLanguage(): Language {
  return browserLanguage();
}

function readNavigation(): { page: Page; guideSlug: string } {
  const hash = window.location.hash.slice(1);
  if (hash.startsWith('route/')) return { page: 'guide', guideSlug: hash.slice('route/'.length) };
  const page = ['explore', 'quiz', 'journey', 'community', 'saved', 'admin'].includes(hash) ? hash as Page : 'explore';
  return { page, guideSlug: '' };
}

export default function App() {
  const [lang, setLang] = useState<Language>(initialLanguage); const t = makeT(lang); const [{ page, guideSlug }, setNavigation] = useState(readNavigation); const [mobileMenu, setMobileMenu] = useState(false);
  const [user, setUser] = useState<User | null>(null); const [authOpen, setAuthOpen] = useState(false); const [sessionError, setSessionError] = useState(''); const sessionGeneration = useRef(0);
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [courseError, setCourseError] = useState(false);
  const [revision, setRevision] = useState(0);
  const [saved, setSaved] = useState<SavedCourse[]>(loadSavedCourses); const [detail, setDetail] = useState<{ course: Course; snapshotAt?: string } | null>(null); const [toast, setToast] = useState(''); const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [savedGuides, setSavedGuides] = useState(loadSavedGuides);
  const [journeyState, setJourneyState] = useState(loadJourney);
  const journey = journeyState.draft;
  function updateJourney(draft: typeof journey) { setJourneyState(current => ({ ...current, draft })); }
  function saveJourney() {
    const draft = { ...journey, savedAt: new Date().toISOString() };
    try { localStorage.setItem(JOURNEY_KEY, JSON.stringify(draft)); setJourneyState({ draft, blocked: false }); showToast(t('jSaved')); }
    catch { setJourneyState(current => ({ ...current, blocked: true })); showToast(t('storageError')); }
  }
  function clearJourney() {
    try { localStorage.removeItem(JOURNEY_KEY); setJourneyState({ draft: emptyJourney(), blocked: false }); showToast(t('jCleared')); return true; }
    catch { showToast(t('storageError')); return false; }
  }
  const [online, setOnline] = useState(navigator.onLine); const [communityContext, setCommunityContext] = useState(''); const [, setClock] = useState(Date.now());
  const showToast = useCallback((text: string) => { setToast(text); if (toastTimer.current) clearTimeout(toastTimer.current); toastTimer.current = setTimeout(() => setToast(''), 6000); }, []);
  const refreshSession = useCallback(async () => { const generation = ++sessionGeneration.current; try { const result = await api<{ user: User | null }>('/session'); if (generation === sessionGeneration.current) { setUser(result.user); setSessionError(''); } } catch (error) { if (generation === sessionGeneration.current) { setUser(null); setSessionError(errorMessage(error)); } } }, []);
  useEffect(() => { void refreshSession(); const interval = setInterval(() => void refreshSession(), 30000); const focus = () => { if (!document.hidden) void refreshSession(); }; document.addEventListener('visibilitychange', focus); return () => { sessionGeneration.current += 1; clearInterval(interval); document.removeEventListener('visibilitychange', focus); }; }, [refreshSession]);
  useEffect(() => {
    const hash = () => {
      setNavigation(readNavigation());
      setMobileMenu(false);
      window.scrollTo({ top: 0, behavior: 'instant' });
      requestAnimationFrame(() => document.getElementById('main')?.focus({ preventScroll: true }));
    };
    const restoreLanguage = () => setLang(initialLanguage());
    window.addEventListener('hashchange', hash);
    window.addEventListener('popstate', restoreLanguage);
    return () => {
      window.removeEventListener('hashchange', hash);
      window.removeEventListener('popstate', restoreLanguage);
    };
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = `${visitorTitle[lang]} · Geumjeongsan Welcome Trail`;
    document.querySelector('meta[name="description"]')?.setAttribute('content', visitorTitle[lang]);
  }, [lang]);
  function changeLanguage(language: Language) {
    setLang(language);
    try { localStorage.setItem('kj-trail.language', language); } catch { /* Preference is optional. */ }
    const url = new URL(window.location.href);
    url.searchParams.set('lang', language);
    window.history.replaceState(window.history.state, '', url);
  }
  useEffect(() => { const on = () => setOnline(true); const off = () => setOnline(false); window.addEventListener('online', on); window.addEventListener('offline', off); const timer = setInterval(() => setClock(Date.now()), 60000); return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); clearInterval(timer); if (toastTimer.current) clearTimeout(toastTimer.current); }; }, []);
  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setCourseError(false);
    api<{ courses: Course[] }>('/courses', { signal: controller.signal }).then(data => { if (!controller.signal.aborted) setCourses(data.courses); }).catch(() => { if (!controller.signal.aborted) { setCourses([]); setCourseError(true); } }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [revision, page === 'journey' || page === 'quiz']);
  useEffect(() => {
    if (page !== 'explore' && page !== 'journey' && page !== 'quiz') return;
    const refresh = () => { if (!document.hidden) setRevision(value => value + 1); };
    const timer = setInterval(refresh, 60000);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('online', refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('online', refresh);
    };
  }, [page]);
  useEffect(() => {
    if (!detail || detail.snapshotAt || loading) return;
    if (online && courses.some(course => course.id === detail.course.id && course.version === detail.course.version)) return;
    setDetail(null);
    showToast(makeT(lang)('jStale'));
  }, [courses, detail, loading, online, lang, showToast]);
  function navigate(target: Page) {
    setNavigation({ page: target, guideSlug: '' });
    setMobileMenu(false);
    if (window.location.hash !== `#${target}`) window.location.hash = target;
    else window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function toggleSaved(course: Course) {
    const exists = saved.some(item => item.course.id === course.id && item.course.isFixture === course.isFixture); const next = exists ? saved.filter(item => !(item.course.id === course.id && item.course.isFixture === course.isFixture)) : [...saved, { course, savedAt: new Date().toISOString() }];
    try { persistSavedCourses(next); setSaved(next); showToast(t(exists ? 'removedToast' : 'savedToast')); } catch { showToast(t('storageError')); }
  }
  function isSaved(course: Course) { return saved.some(item => item.course.id === course.id && item.course.isFixture === course.isFixture); }
  function saveGuide(slug: string) {
    if (!findRouteGuide(slug)) return;
    const exists = savedGuides.some(item => item.slug === slug);
    const next = toggleSavedGuide(savedGuides, slug);
    try { localStorage.setItem(SAVED_GUIDES_KEY, JSON.stringify(next)); setSavedGuides(next); showToast(routeActions[lang][exists ? 'removedToast' : 'savedToast']); }
    catch { showToast(t('storageError')); }
  }
  function planGuide(slug: string) {
    if (!findRouteGuide(slug)) return;
    const draft = { ...selectJourneyGuide(journey, slug), savedAt: new Date().toISOString() };
    try { localStorage.setItem(JOURNEY_KEY, JSON.stringify(draft)); setJourneyState({ draft, blocked: false }); navigate('journey'); showToast(routeActions[lang].plannedToast); }
    catch { showToast(t('storageError')); }
  }
  async function logout() { sessionGeneration.current += 1; try { await api('/auth/logout', { method: 'POST', body: {} }); sessionGeneration.current += 1; setUser(null); setSessionError(''); if (page === 'admin') navigate('explore'); } catch (error) { showToast(errorMessage(error)); } }
  const navItems: { page: Page; icon: typeof Compass }[] = [{ page: 'explore', icon: Compass }, { page: 'quiz', icon: Mountain }, { page: 'journey', icon: MapPin }, { page: 'community', icon: Users }, { page: 'saved', icon: Bookmark }];
  const management = user && ['content', 'moderator', 'admin'].includes(user.role) && !user.suspended;
  return <div className="app"><a className="skip-link" href="#main" onClick={event => { event.preventDefault(); const main = document.getElementById('main'); main?.focus(); main?.scrollIntoView(); }}>{t('skipMain')}</a><header className="site-header"><div className="header-inner"><button className="brand-home" aria-label={visitorTitle[lang]} onClick={() => navigate('explore')}><Logo lang={lang} /></button><nav className="desktop-nav" aria-label={t('menu')}>{navItems.map(item => <button key={item.page} aria-current={(page === item.page || (page === 'guide' && item.page === 'explore')) ? 'page' : undefined} className={(page === item.page || (page === 'guide' && item.page === 'explore')) ? 'active' : ''} onClick={() => navigate(item.page)}>{t(item.page)}{item.page === 'saved' && saved.length + savedGuides.length > 0 && <span className="nav-count">{saved.length + savedGuides.length}</span>}</button>)}{management && <button aria-current={page === 'admin' ? 'page' : undefined} className={page === 'admin' ? 'active' : ''} onClick={() => navigate('admin')}>{t('admin')}</button>}</nav><div className="header-actions"><label className="language-select"><Globe2 size={16} /><span className="sr-only">{t('language')}</span><select value={lang} onChange={e => changeLanguage(e.target.value as Language)}><option value="ko">한국어</option><option value="en">English</option><option value="zh-TW">繁體中文</option></select></label>{user ? <div className="account"><span className="account-name">{user.displayName}</span><button className="text-button" onClick={() => void logout()}>{t('logout')}</button></div> : <button className="button button-primary button-small header-login" onClick={() => setAuthOpen(true)}>{t('login')}<ArrowRight size={15} /></button>}<button className="icon-button mobile-menu-button" aria-label={t('menu')} aria-expanded={mobileMenu} onClick={() => setMobileMenu(!mobileMenu)}>{mobileMenu ? <X size={22} /> : <Menu size={22} />}</button></div></div>{mobileMenu && <nav className="mobile-nav" aria-label={t('menu')}>{navItems.map(({ page: target, icon: Icon }) => <button key={target} aria-current={page === target ? 'page' : undefined} onClick={() => navigate(target)}><Icon size={17} />{t(target)}</button>)}{management && <button onClick={() => navigate('admin')}><ShieldCheck size={17} />{t('admin')}</button>}{user ? <button className="mobile-account-logout" onClick={() => { setMobileMenu(false); void logout(); }}><LogOut size={17} />{t('logout')}<span className="account-name">{user.displayName}</span></button> : <button onClick={() => { setMobileMenu(false); setAuthOpen(true); }}>{t('login')}</button>}</nav>}</header>
    {!online && <div className="environment-strip offline-strip" role="status"><WifiOff size={14} aria-hidden="true" /><span>{t('offline')}</span></div>}
    <main id="main" tabIndex={-1}>
      {page === 'explore' && <>
        <VisitorCatalog lang={lang} saved={savedGuides} onSave={saveGuide} onPlan={planGuide} />
        {online && courseError && <div className="page-width"><ErrorNote message={t('requestFailed')} t={t} onRetry={() => setRevision(value => value + 1)} /></div>}
        {online && !loading && !courseError && courses.length > 0 && <Explore lang={lang} t={t} courses={courses}
          isSaved={isSaved} onSave={toggleSaved} onOpen={course => setDetail({ course })} />}
      </>}
      {page === 'guide' && <VisitorDetail key={guideSlug} slug={guideSlug} lang={lang} saved={savedGuides} onSave={saveGuide} onPlan={planGuide} />}
      {page === 'quiz' && (loading ? <section className="page-shell"><p role="status">{t('loading')}</p></section> : !online || courseError || !courses.some(course => isCourseEligible(course)) ? <VisitorComparison lang={lang} saved={savedGuides} onSave={saveGuide} onPlan={planGuide} /> : <Quiz onToast={showToast} onPlan={() => navigate('journey')} lang={lang} t={t} courses={courses} error="" loading={false} onRetry={() => setRevision(v => v + 1)} onExplore={() => navigate('explore')} isSaved={isSaved} onSave={toggleSaved} onOpen={course => setDetail({ course })} />)}
      {page === 'journey' && <>{journeyState.blocked && <p className="page-width form-error" role="alert">{t('storageError')}</p>}<Journey t={t} lang={lang} draft={journey} courses={courses} loading={loading} error={courseError ? t('requestFailed') : ''} online={online} onChange={updateJourney} onSave={saveJourney} onClear={clearJourney} onExplore={() => navigate('explore')} onCommunity={() => navigate('community')} onRetry={() => setRevision(v => v + 1)} /></>}
      {page === 'saved' && <section className="page-shell">
        <div className="page-intro"><h1>{t('savedTitle')}</h1><p>{routeActions[lang].savedBody}</p></div>
        {savedGuides.length > 0 && <VisitorRouteList lang={lang} guides={routeGuides.filter(guide => savedGuides.some(item => item.slug === guide.slug))} saved={savedGuides} onSave={saveGuide} onPlan={planGuide} />}
        {saved.length === 0 && savedGuides.length === 0 && <EmptyState title={t('emptySaved')}><button className="button button-primary" onClick={() => navigate('explore')}>{t('explore')}<ArrowRight size={17} /></button></EmptyState>}
        {saved.length > 0 && <><div className="notice"><Bookmark size={18} /><p>{t('savedSnapshot')}</p></div><div className="course-grid saved-grid">{saved.map((item, index) => <div key={item.course.id + ':' + item.course.isFixture}><CourseCard course={item.course} index={index} t={t} lang={lang} saved snapshot onSave={() => toggleSaved(item.course)} onOpen={() => setDetail({ course: item.course, snapshotAt: item.savedAt })} /><p className="saved-date">{t('savedAt')}: {formatDate(item.savedAt, lang)}</p></div>)}</div></>}
      </section>}
      {page === 'community' && <Community user={user} lang={lang} t={t} onAuth={() => setAuthOpen(true)}
        onProfileChange={value => { sessionGeneration.current += 1; setUser(current => current?.id === value.id ? value : current); }}
        onToast={showToast} context={communityContext} onClearContext={() => setCommunityContext('')} />}
      {page === 'admin' && (management ? <Admin key={`${user.id}:${user.role}:${user.version}`} user={user} lang={lang} t={t} onToast={showToast} onCoursesChanged={() => setRevision(v => v + 1)} /> : <section className="page-shell"><EmptyState title={t('noAccess')}>{!user && <button className="button button-primary" onClick={() => setAuthOpen(true)}>{t('login')}</button>}</EmptyState></section>)}
    </main>
    {sessionError && (page === 'admin' || page === 'community') && <div className="session-error page-width"><ErrorNote message={sessionError} t={t} onRetry={() => void refreshSession()} /></div>}
    <footer className="site-footer"><div className="footer-main page-width"><Logo lang={lang} compact /></div></footer>
    {authOpen && <AuthModal t={t} onClose={() => setAuthOpen(false)} onUser={value => { sessionGeneration.current += 1; setUser(value); setSessionError(''); }} />}
    {detail && <CourseDetail course={detail.course} snapshotAt={detail.snapshotAt} lang={lang} t={t} saved={isSaved(detail.course)} onSave={() => toggleSaved(detail.course)} onPlan={detail.snapshotAt || !online || loading || courseError ? undefined : () => { if (!courses.some(course => course.id === detail.course.id && course.version === detail.course.version && isCourseEligible(course))) { showToast(t('jStale')); return; } updateJourney(reviseJourney(journey, { courseId: detail.course.id, courseVersion: detail.course.version })); setDetail(null); navigate('journey'); showToast(t('jPlanAdded')); }} onClose={() => setDetail(null)} onDiscuss={() => { setCommunityContext(`${detail.course.isFixture ? `${t('demoBadge')} · ` : ''}${detail.course.title}`); setDetail(null); navigate('community'); }} />}
    {toast && <Toast text={toast} />}
  </div>;
}

type CourseActions = { t: T; lang: Language; isSaved: (course: Course) => boolean; onSave: (course: Course) => void; onOpen: (course: Course) => void };
function Explore({ t, lang, courses, isSaved, onSave, onOpen }: CourseActions & { courses: Course[] }) {
  const [search, setSearch] = useState('');
  const [difficulty, setDifficulty] = useState('all');
  const [theme, setTheme] = useState('all');
  const [maxMinutes, setMaxMinutes] = useState(0);
  const filtered = filterCourses(courses, { search, difficulty, theme, maxMinutes });
  const filteredAny = search || difficulty !== 'all' || theme !== 'all' || maxMinutes !== 0;

  return <section className="explorer page-width">
    <div className="explorer-heading"><h2>{t('exploreTitle')}</h2></div>
    <div className="filter-bar"><label className="search-field"><Search size={19} /><span className="sr-only">{t('search')}</span><input value={search} onChange={e => setSearch(e.target.value)} placeholder={t('search')} /></label><label className="filter-select"><SlidersHorizontal size={16} /><span className="sr-only">{t('difficulty')}</span><select value={difficulty} onChange={e => setDifficulty(e.target.value)}><option value="all">{t('difficulty')} · {t('all')}</option>{['easy', 'moderate', 'hard'].map(key => <option key={key} value={key}>{t(key)}</option>)}</select></label><label className="filter-select"><span className="sr-only">{t('duration')}</span><select value={maxMinutes} onChange={e => setMaxMinutes(Number(e.target.value))}><option value={0}>{t('allTime')}</option><option value={120}>{t('under2')}</option><option value={240}>{t('under4')}</option></select></label></div>
    <div className="filter-bottom"><div className="theme-chips">{(['all', 'nature', 'culture', 'views'] as const).map(value => <button className={theme === value ? 'selected' : ''} key={value} aria-pressed={theme === value} onClick={() => setTheme(value)}>{value === 'nature' ? <Leaf size={15} /> : value === 'culture' ? <MapPin size={15} /> : value === 'views' ? <Mountain size={15} /> : null}{t(value)}</button>)}</div><div className="filter-count">{filteredAny && <button className="text-button" onClick={() => { setSearch(''); setDifficulty('all'); setTheme('all'); setMaxMinutes(0); }}>{t('reset')}</button>}<span>{t('resultCount', { count: filtered.length })}</span></div></div>
    {filtered.length === 0 ? <EmptyState title={t('noMatches')} body={t('noMatchesBody')} /> :
      <div className="course-grid">{filtered.map((course, index) => <CourseCard key={course.id} course={course}
        index={index} t={t} lang={lang} saved={isSaved(course)} onSave={() => onSave(course)} onOpen={() => onOpen(course)} />)}</div>}
  </section>;
}

type QuizQuestion = { key: 'time' | 'experience' | 'interest' | 'pace'; title: string; options: string[]; icon: typeof Compass; hint?: string };
const questions: QuizQuestion[] = [{ key: 'time', title: 'qTime', options: ['short', 'half', 'full'], icon: Compass, hint: 'qTimeHint' }, { key: 'experience', title: 'qExperience', options: ['beginner', 'regular', 'experienced'], icon: Mountain }, { key: 'interest', title: 'qInterest', options: ['nature', 'culture', 'views', 'any'], icon: Leaf }, { key: 'pace', title: 'qPace', options: ['relaxed', 'steady'], icon: HeartHandshake }];
function Quiz({ t, lang, courses, loading, error, onRetry, onExplore, isSaved, onSave, onOpen, onToast, onPlan }: CourseActions & { courses: Course[]; loading: boolean; error: string; onRetry: () => void; onExplore: () => void; onToast: (text: string) => void; onPlan: () => void }) {
  const [answers, setAnswers] = useState<QuizAnswers>({ ...defaultAnswers }); const [answered, setAnswered] = useState<Partial<Record<keyof QuizAnswers, boolean>>>({}); const [step, setStep] = useState(0); const [checks, setChecks] = useState([false, false, false]); const question = questions[step]; const results = recommendCourses(courses, answers);
  const questionCount = questions.length;
  const resultsStep = questionCount + 1;
  const labels = {
    ko: { intro: questionCount + '가지 질문으로 시간과 취향에 맞는 코스를 찾아보세요.', question: '질문' },
    en: { intro: 'Find a route for your time and interests in ' + questionCount + ' questions.', question: 'Question' },
    'zh-TW': { intro: '透過 ' + questionCount + ' 個問題，尋找符合時間與興趣的路線。', question: '問題' },
  }[lang];
  return <section className="page-shell quiz-page"><div className="page-intro"><h1>{t(step === resultsStep ? 'resultsTitle' : 'quizTitle')}</h1><p>{labels.intro}</p></div><div className={`quiz-layout ${step === resultsStep ? 'quiz-results-layout' : ''}`}>
    {step < resultsStep && <aside className="quiz-side"><div className="quiz-side-art"><MountainArt variant={2} /></div><h2>{t('heroLine1')}<br />{t('heroLine2')}</h2><button className="text-button" onClick={onExplore}>{t('heroSecondary')}<ArrowRight size={16} /></button><span className="step-decoration">{String(Math.min(step + 1, questionCount)).padStart(2, '0')}<small>/ {String(questionCount).padStart(2, '0')}</small></span></aside>}
    {step < questionCount && <div className="quiz-card"><div className="quiz-progress-label"><span>{labels.question} {step + 1} / {questionCount}</span><span>{Math.round((step + 1) / questionCount * 100)}%</span></div><div className="progress-track"><span style={{ width: `${(step + 1) / questionCount * 100}%` }} /></div><span className="quiz-question-icon"><question.icon size={29} strokeWidth={1.5} /></span><h2>{t(question.title)}</h2>{question.hint && <p className="muted">{t(question.hint)}</p>}<p className="fine-print">{t('jQuestionChoose')}</p><div className="quiz-options">{question.options.map((value, index) => <button key={value} className={answered[question.key] && answers[question.key] === value ? 'selected' : ''} aria-pressed={!!answered[question.key] && answers[question.key] === value} onClick={() => { setAnswers(current => ({ ...current, [question.key]: value })); setAnswered(current => ({ ...current, [question.key]: true })); setChecks([false, false, false]); }}><span className="option-number">0{index + 1}</span><span>{t(value)}</span><span className="option-circle">{answered[question.key] && answers[question.key] === value && <Check size={15} />}</span></button>)}</div><div className="quiz-actions"><button className="button button-ghost" onClick={() => setStep(current => Math.max(0, current - 1))} disabled={step === 0}><ArrowLeft size={17} />{t('back')}</button><button className="button button-primary" disabled={!answered[question.key]} onClick={() => setStep(current => current + 1)}>{t('next')}<ArrowRight size={17} /></button></div></div>}
    {step === questionCount && <div className="quiz-card safety-card"><span className="quiz-question-icon"><ShieldCheck size={31} /></span><h2>{t('safetyTitle')}</h2><p className="muted">{t('safetyBody')}</p><div className="safety-checks">{[1, 2, 3].map((value, index) => <label className={`safety-check ${checks[index] ? 'selected' : ''}`} key={value}><input type="checkbox" checked={checks[index]} onChange={e => setChecks(current => current.map((item, i) => i === index ? e.target.checked : item))} /><span>{t(`check${value}`)}</span></label>)}</div><div className="quiz-actions"><button className="button button-ghost" onClick={() => setStep(questionCount - 1)}><ArrowLeft size={17} />{t('back')}</button><button className="button button-primary" disabled={!checks.every(Boolean)} onClick={() => setStep(resultsStep)}>{t('showResults')}<ArrowRight size={17} /></button></div></div>}
    {step === resultsStep && <div className="quiz-result-content"><div className="answer-summary"><div>{questions.map(item => answers[item.key]).map((value, index) => <span key={`${value}-${index}`}>{t(value)}</span>)}</div><button className="text-button" onClick={() => setStep(0)}>{t('restart')}<ArrowRight size={16} /></button></div>{error && <ErrorNote message={error} t={t} onRetry={onRetry} />}{loading ? <p className="loading-line">{t('loading')}</p> : !error && results.length === 0 ? <EmptyState title={t('noEligible')} body={t('noEligibleBody')}><button className="button button-outline" onClick={onExplore}>{t('explore')}<ArrowRight size={17} /></button></EmptyState> : <div className="course-grid">{results.map(({ course, reasons }, index) => <div key={course.id}><CourseCard course={course} index={index} t={t} lang={lang} saved={isSaved(course)} onSave={() => onSave(course)} onOpen={() => onOpen(course)} /><ul className="recommendation-reasons">{reasons.map(reason => <li key={reason}><Check size={14} />{t(reason)}</li>)}</ul></div>)}</div>}<PreferenceCard answers={answers} t={t} onToast={onToast} /><button className="button button-primary" onClick={onPlan}>{t('jStart')}<ArrowRight size={17} /></button></div>}
  </div></section>;
}



