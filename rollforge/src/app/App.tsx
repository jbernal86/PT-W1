import { Component, Suspense, lazy, useEffect, useRef, type ComponentType, type ReactNode } from 'react';
import { useProfile, openDatabase, requestPersistence } from '../data/db';
import { useStorageStatus } from '../data/storage';
import { href, nav, pageEntry, useRoute } from './router';
import { useUI } from './store';
import { skipToContent, useScreenTitle } from './screenTitle';
import { IGear, IHome, ILearn, IPlus, IProgress, ITarget, ITrain, Mark } from '../ui/icons';
import { Collapsible, Loader, PageHeader, PageSkeleton, ToastHost, ToastSlot, useMedia } from '../ui/kit';
import { StorageProblem } from '../ui/StorageProblem';
import { AfterLogBar } from '../ui/AfterLogBar';
import { applyUpdate, isChunkError, reloadForNewVersion, usePwa } from './pwa';

// The log sheet brings every technique record and the note reader with it, so it loads when first wanted, not with the app.
const loadQuickLog = () => import('../screens/QuickLog');
const QuickLog = lazy(() => loadQuickLog().then((m) => ({ default: m.QuickLog })));
const Onboarding = lazy(() => import('../screens/Onboarding').then((m) => ({ default: m.Onboarding })));
const Home = lazy(() => import('../screens/Home').then((m) => ({ default: m.Home })));
const Learn = lazy(() => import('../screens/Learn').then((m) => ({ default: m.Learn })));
const TechniqueDetail = lazy(() => import('../screens/TechniqueDetail').then((m) => ({ default: m.TechniqueDetail })));
const Curriculum = lazy(() => import('../screens/Curriculum').then((m) => ({ default: m.Curriculum })));
const Lab = lazy(() => import('../screens/Lab').then((m) => ({ default: m.Lab })));
const Train = lazy(() => import('../screens/Train').then((m) => ({ default: m.Train })));
const Progress = lazy(() => import('../screens/Progress').then((m) => ({ default: m.Progress })));
const Coach = lazy(() => import('../screens/Coach').then((m) => ({ default: m.Coach })));
const Settings = lazy(() => import('../screens/Settings').then((m) => ({ default: m.Settings })));
const Positions = lazy(() => import('../screens/study/Positions').then((m) => ({ default: m.Positions })));
const BeforeClass = lazy(() => import('../screens/study/BeforeClass').then((m) => ({ default: m.BeforeClassScreen })));
const WhatWentWrong = lazy(() => import('../screens/study/WhatWentWrong').then((m) => ({ default: m.WhatWentWrong })));
// Feature modules. Resolved through a glob so the shell still boots if one of them is absent from a build.
type FeatureScreen = ComponentType<{ parts: string[]; query: URLSearchParams }>;
const FEATURES = import.meta.glob<Record<string, FeatureScreen>>('../screens/{gameplan/GamePlans,compete/Compete,editor/Editor}.tsx');
function feature(path: string, name: string) {
  const load = FEATURES[path];
  return lazy(async (): Promise<{ default: FeatureScreen }> => {
    if (!load) return { default: () => <div className="page"><PageHeader title="Not in this build" sub="This section has not been included in this build." /></div> };
    const m = await load();
    return { default: m[name] };
  });
}
const GamePlans = feature('../screens/gameplan/GamePlans.tsx', 'GamePlansScreen');
const Compete = feature('../screens/compete/Compete.tsx', 'CompeteScreen');
const Editor = feature('../screens/editor/Editor.tsx', 'EditorScreen');

const TABS = [
  { id: 'home', label: 'HOME', Icon: IHome },
  { id: 'learn', label: 'MOVES', Icon: ILearn },
  { id: 'coach', label: 'COACH', Icon: ITarget },
  { id: 'train', label: 'JOURNAL', Icon: ITrain },
  { id: 'progress', label: 'PROGRESS', Icon: IProgress },
] as const;

/** Sections that are not one of the five tabs, so no tab is marked as the current one. The top bar names them on the pages
 *  inside; the first page of a section has the name as its own title, and the bar keeps the brand. */
const OFF_TAB: Record<string, string> = { game: 'Game plans', compete: 'Competition', settings: 'Settings' };

/** A redirect is an effect: changing the route while a screen renders is not allowed. */
function Redirect({ to }: { to: string }) {
  useEffect(() => { nav(to, true); }, [to]);
  return null;
}

class Boundary extends Component<{ children: ReactNode; resetKey: string }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidUpdate(prev: { resetKey: string }) { if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null }); }
  componentDidCatch(error: Error) {
    console.error('[screen]', error);
    // an update was accepted in another tab and this tab's old files are gone: this screen needs the new version
    if (isChunkError(error)) reloadForNewVersion();
  }
  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const chunk = isChunkError(error);
    return (
      <div className="page" role="alert">
        <PageHeader title={chunk ? 'This screen needs a reload' : 'This screen could not be shown'} />
        <p className="muted">{chunk
          ? 'ROLLFORGE was updated, or the connection dropped while this screen was loading. Reload to carry on.'
          : 'Something in it went wrong. Other screens may still work. If this keeps happening, export a backup under Your data before you try anything else.'}</p>
        <div className="row wrap">
          {chunk ? <button className="btn primary" onClick={() => location.reload()}>Reload</button> : <a className="btn primary" href={href('/home')}>Go home</a>}
          {!chunk && <button className="btn" onClick={() => location.reload()}>Reload</button>}
          {!chunk && <a className="btn ghost" href={href('/settings/data')}>Your data</a>}
        </div>
        <div className="folds"><Collapsible title="Technical details"><p className="small muted" style={{ overflowWrap: 'anywhere' }}>{error.message || 'No further information.'}</p></Collapsible></div>
      </div>
    );
  }
}

function Screen({ parts, query }: { parts: string[]; query: URLSearchParams }) {
  const [a, b, c] = parts;
  switch (a) {
    case 'home': return <Home />;
    case 'learn':
      if (b === 't' && c) return <TechniqueDetail id={c} />;
      if (b === 'curriculum') return <Curriculum />;
      if (b === 'positions') return <Positions id={c} query={query} />;
      return <Learn query={query} />;
    case 'lab':
      if (b === 'editor') return <Editor parts={parts} query={query} />;
      return <Lab demoId={b === 'd' ? c : undefined} />;
    case 'train':
      if (b === 'wrong') return <WhatWentWrong id={c} />;
      if (b === 'next') return <BeforeClass />;
      return <Train parts={parts} query={query} />;
    case 'coach': return <Coach />;
    case 'progress': return <Progress parts={parts} />;
    case 'game': return <GamePlans parts={parts} query={query} />;
    case 'compete':
      if (b === 'simulator') return <Redirect to="/compete/sim" />;
      return <Compete parts={parts} query={query} />;
    case 'settings': return <Settings parts={parts} />;
    default:
      return (
        <div className="page">
          <PageHeader title="Nothing here" sub="That screen does not exist." />
          <a className="btn" style={{ alignSelf: 'flex-start' }} href={href('/home')}>Go home</a>
        </div>
      );
  }
}

export function App() {
  const profile = useProfile();
  const { path, parts, query } = useRoute();
  const openLog = useUI((s) => s.openLog);
  const logOpen = useUI((s) => s.logOpen);
  const immersive = useUI((s) => s.immersive > 0);
  const pwa = usePwa();
  const storage = useStorageStatus();

  useEffect(() => { void openDatabase(); }, []);
  useEffect(() => { document.getElementById('boot')?.remove(); }, []);
  useEffect(() => { if (profile?.onboarded) requestPersistence(); }, [profile?.onboarded]);
  useEffect(() => { document.documentElement.classList.toggle('reduce-motion', !!profile?.reduceMotion); }, [profile?.reduceMotion]);

  // The content area is the scroller, so the browser does not manage its position. A new screen starts at the top;
  // Back (or Forward) to a screen returns you to where you were in it, for example in the library list.
  const scrolls = useRef(new Map<number, number>());
  const shown = profile?.onboarded && storage.state !== 'failed';
  useEffect(() => {
    const main = document.getElementById('main');
    if (!main) return;
    const { index, restored } = pageEntry();
    const y = restored ? scrolls.current.get(index) ?? 0 : 0;
    main.style.scrollBehavior = 'auto';
    main.scrollTop = y;
    let tries = 0;
    let raf = 0;
    const settle = () => { // lists arrive from IndexedDB a frame or two later
      if (Math.abs(main.scrollTop - y) > 2 && tries++ < 30) { main.scrollTop = y; raf = requestAnimationFrame(settle); }
      else main.style.scrollBehavior = '';
    };
    raf = requestAnimationFrame(settle);
    const onScroll = () => { if (pageEntry().index === index) scrolls.current.set(index, main.scrollTop); };
    scrolls.current.set(index, y);
    main.addEventListener('scroll', onScroll, { passive: true });
    return () => { cancelAnimationFrame(raf); main.removeEventListener('scroll', onScroll); };
  }, [path, shown]);
  useScreenTitle(profile !== undefined && !profile?.onboarded ? '/welcome' : path, !!shown);
  const rail = useMedia('(min-width: 960px), (orientation: landscape) and (max-height: 520px)');

  // "L" opens the log from every screen on a computer
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key.toLowerCase() !== 'l' || e.metaKey || e.ctrlKey || e.altKey) return;
      if (t && (/INPUT|TEXTAREA|SELECT/.test(t.tagName) || t.isContentEditable)) return;
      if (document.fullscreenElement) return; // the sheet would open behind the full-screen player
      if (profile?.onboarded) openLog();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openLog, profile?.onboarded]);

  // go to Home from an empty or finished-setup address
  const lost = !!profile?.onboarded && (parts[0] === 'welcome' || path === '/');
  useEffect(() => {
    if (!lost) return;
    // the address may have moved on while the profile was loading: only leave the one that led here
    const now = location.hash.replace(/^#/, '').split('?')[0];
    if (now === '' || now === '/' || now.startsWith('/welcome')) nav('/home', true);
  }, [lost, path]);

  if (profile === undefined) {
    return storage.state === 'failed' || storage.epoch > 1
      ? <ToastHost><div className="app"><main className="app-main"><StorageProblem /></main></div></ToastHost>
      : <div className="app"><Loader label="Opening" /></div>;
  }

  const needsOnboarding = !profile || !profile.onboarded;
  if (needsOnboarding) {
    return (
      <ToastHost>
        <div className="app"><main className="app-main"><Boundary resetKey="welcome"><Suspense fallback={<Loader label="Opening" />}><Onboarding /></Suspense></Boundary></main></div>
      </ToastHost>
    );
  }
  const tab = parts[0] ?? 'home';
  // "Before class" and "What went wrong" are opened from Home and belong to it, though they live under the journal's address
  const lit = tab === 'lab' ? 'learn' : tab === 'train' && (parts[1] === 'next' || parts[1] === 'wrong') ? 'home' : tab;
  const section = parts.length > 1 && !(tab === 'game' && parts[1] === 'mine') ? OFF_TAB[tab] : undefined;
  // The tabs come first in the document where they are drawn first (the rail on the left), and last where they are the bottom bar
  const tabs = (
    <nav className="nav" aria-label="Primary" key="nav">
      {TABS.map(({ id, label, Icon }) => (
        <a key={id} href={href('/' + id)} aria-current={lit === id ? 'page' : undefined}>
          <Icon size={24} />
          <span>{label}</span>
        </a>
      ))}
    </nav>
  );
  return (
    <ToastHost>
      <div className={`app${immersive ? ' immersive' : ''}`}>
        <button type="button" className="skip-link" onClick={skipToContent}>Skip to content</button>
        {rail && !immersive && tabs}
        <div className="app-col" key="col">
          {/* a study screen takes the whole phone and brings its own way back */}
          {!immersive && <header className="topbar">
            <a className="brand" href={href('/home')} aria-label={section ? `${section}. ROLLFORGE home` : 'ROLLFORGE home'}>
              <Mark size={26} />
              {section ? <span className="title">{section}</span> : <span className="brand-word">ROLL<b>FORGE</b></span>}
            </a>
            <button className="log-btn" onPointerDown={() => void loadQuickLog()} onClick={() => openLog()} aria-label="Log a training session"><IPlus size={18} />LOG</button>
            <a className="icon-btn" href={href('/settings')} aria-label="Settings"><IGear /></a>
          </header>}
          {(pwa.updateReady || pwa.reloadNeeded) && (
            <div className="note red update-note" role="status">
              <div className="grow">{pwa.reloadNeeded ? 'ROLLFORGE was updated in another tab. Reload this one when you are ready.' : 'A new version is ready.'}</div>
              <button className="btn sm" onClick={() => (pwa.reloadNeeded ? location.reload() : applyUpdate())}>{pwa.reloadNeeded ? 'Reload' : 'Update now'}</button>
            </div>
          )}
          <main className="app-main" id="main">
            <Boundary resetKey={path}>
              <Suspense fallback={<PageSkeleton />}>
                {storage.state === 'failed' ? <StorageProblem /> : lost ? null : <Screen parts={parts} query={query} />}
              </Suspense>
            </Boundary>
          </main>
          {!immersive && <AfterLogBar />}
          <ToastSlot />
        </div>
        {!rail && !immersive && tabs}
        {logOpen && <Boundary resetKey="log"><Suspense fallback={null}><QuickLog /></Suspense></Boundary>}
      </div>
    </ToastHost>
  );
}
