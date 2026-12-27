import { Component, Suspense, lazy, useEffect, useRef, type ComponentType, type ReactNode } from 'react';
import { useProfile, requestPersistence } from '../data/db';
import { href, nav, useRoute } from './router';
import { useUI } from './store';
import { IGear, IHome, ILab, ILearn, IPlus, IProgress, ITrain, Mark } from '../ui/icons';
import { ErrorNote, Loader, PageSkeleton, ToastHost, ToastSlot } from '../ui/kit';
import { QuickLog } from '../screens/QuickLog';
import { applyUpdate, usePwa } from './pwa';

const Onboarding = lazy(() => import('../screens/Onboarding').then((m) => ({ default: m.Onboarding })));
const Home = lazy(() => import('../screens/Home').then((m) => ({ default: m.Home })));
const Learn = lazy(() => import('../screens/Learn').then((m) => ({ default: m.Learn })));
const TechniqueDetail = lazy(() => import('../screens/TechniqueDetail').then((m) => ({ default: m.TechniqueDetail })));
const Curriculum = lazy(() => import('../screens/Curriculum').then((m) => ({ default: m.Curriculum })));
const Lab = lazy(() => import('../screens/Lab').then((m) => ({ default: m.Lab })));
const Train = lazy(() => import('../screens/Train').then((m) => ({ default: m.Train })));
const Progress = lazy(() => import('../screens/Progress').then((m) => ({ default: m.Progress })));
const Settings = lazy(() => import('../screens/Settings').then((m) => ({ default: m.Settings })));
// Feature modules. Resolved through a glob so the shell still boots if one of them is absent from a build.
type FeatureScreen = ComponentType<{ parts: string[]; query: URLSearchParams }>;
const FEATURES = import.meta.glob<Record<string, FeatureScreen>>('../screens/{gameplan/GamePlans,compete/Compete,editor/Editor}.tsx');
function feature(path: string, name: string) {
  const load = FEATURES[path];
  return lazy(async (): Promise<{ default: FeatureScreen }> => {
    if (!load) return { default: () => <div className="page"><h1 className="display d-md">Not in this build</h1><p className="muted">This section has not been included in this build.</p></div> };
    const m = await load();
    return { default: m[name] };
  });
}
const GamePlans = feature('../screens/gameplan/GamePlans.tsx', 'GamePlansScreen');
const Compete = feature('../screens/compete/Compete.tsx', 'CompeteScreen');
const Editor = feature('../screens/editor/Editor.tsx', 'EditorScreen');

const TABS = [
  { id: 'home', label: 'HOME', Icon: IHome },
  { id: 'learn', label: 'LEARN', Icon: ILearn },
  { id: 'lab', label: '3D LAB', Icon: ILab },
  { id: 'train', label: 'TRAIN', Icon: ITrain },
  { id: 'progress', label: 'PROGRESS', Icon: IProgress },
] as const;

const tabOf = (p0: string | undefined) => (p0 === 'game' || p0 === 'compete' ? 'progress' : p0 === 'settings' ? '' : !p0 ? 'home' : p0);

class Boundary extends Component<{ children: ReactNode; resetKey: string }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidUpdate(prev: { resetKey: string }) { if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null }); }
  componentDidCatch(error: Error) { console.error('[screen]', error); }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="page">
        <h1 className="display d-md">Something broke on this screen</h1>
        <ErrorNote>{this.state.error.message || 'Unknown error'}. Your saved data is not affected.</ErrorNote>
        <div className="row"><a className="btn primary" href={href('/home')}>Go home</a><button className="btn ghost" onClick={() => location.reload()}>Reload</button></div>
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
      return <Learn query={query} />;
    case 'lab':
      if (b === 'editor') return <Editor parts={parts} query={query} />;
      return <Lab demoId={b === 'd' ? c : undefined} />;
    case 'train': return <Train parts={parts} query={query} />;
    case 'progress': return <Progress parts={parts} />;
    case 'game': return <GamePlans parts={parts} query={query} />;
    case 'compete':
      if (b === 'simulator') { nav('/compete/sim', true); return null; }
      return <Compete parts={parts} query={query} />;
    case 'settings': return <Settings parts={parts} />;
    default:
      return (
        <div className="page">
          <h1 className="display d-md">Nothing here</h1>
          <p className="muted">That screen does not exist.</p>
          <a className="btn" href={href('/home')}>Go home</a>
        </div>
      );
  }
}

export function App() {
  const profile = useProfile();
  const { path, parts, query } = useRoute();
  const openLog = useUI((s) => s.openLog);
  const logOpen = useUI((s) => s.logOpen);
  const pwa = usePwa();

  useEffect(() => { document.getElementById('boot')?.remove(); }, []);
  useEffect(() => { if (profile?.onboarded) requestPersistence(); }, [profile?.onboarded]);
  useEffect(() => { document.documentElement.classList.toggle('reduce-motion', !!profile?.reduceMotion); }, [profile?.reduceMotion]);

  // The content area is the scroller, so the browser does not manage its position. A new screen starts at the top;
  // stepping back to the screen you just came from returns you to where you were in it (for example in the library list).
  const trail = useRef<{ path: string; y: number }[]>([]);
  useEffect(() => {
    const main = document.getElementById('main');
    if (!main) return;
    const t = trail.current;
    const cur = t[t.length - 1];
    if (cur?.path === path) return;
    let y = 0;
    if (t.length > 1 && t[t.length - 2].path === path) { t.pop(); y = t[t.length - 1].y; }
    else { t.push({ path, y: 0 }); if (t.length > 24) t.shift(); }
    main.style.scrollBehavior = 'auto';
    main.scrollTop = y;
    let tries = 0;
    let raf = 0;
    const settle = () => { // lists arrive from IndexedDB a frame or two later
      if (Math.abs(main.scrollTop - y) > 2 && tries++ < 30) { main.scrollTop = y; raf = requestAnimationFrame(settle); }
      else main.style.scrollBehavior = '';
    };
    raf = requestAnimationFrame(settle);
    const onScroll = () => { const top = trail.current[trail.current.length - 1]; if (top?.path === path) top.y = main.scrollTop; };
    main.addEventListener('scroll', onScroll, { passive: true });
    return () => { cancelAnimationFrame(raf); main.removeEventListener('scroll', onScroll); };
  }, [path, profile?.onboarded]);

  // "L" opens the log from anywhere on desktop
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key.toLowerCase() !== 'l' || e.metaKey || e.ctrlKey || e.altKey) return;
      if (t && (/INPUT|TEXTAREA|SELECT/.test(t.tagName) || t.isContentEditable)) return;
      if (parts[0] === 'lab' || document.querySelector('.player')) return; // "l" toggles step looping in the player
      if (profile?.onboarded) openLog();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openLog, profile?.onboarded, parts]);

  if (profile === undefined) return <div className="app"><Loader label="Opening" /></div>;

  const needsOnboarding = !profile || !profile.onboarded;
  if (needsOnboarding) {
    return (
      <ToastHost>
        <div className="app"><main className="app-main"><Suspense fallback={<Loader label="Opening" />}><Onboarding /></Suspense></main></div>
      </ToastHost>
    );
  }
  if (parts[0] === 'welcome' || path === '/') nav('/home', true);

  const tab = tabOf(parts[0]);
  return (
    <ToastHost>
      <div className="app">
        <div className="app-col">
          <header className="topbar">
            <a className="brand" href={href('/home')} aria-label="ROLLFORGE home">
              <Mark size={26} />
              <span className="brand-word">ROLL<b>FORGE</b></span>
            </a>
            <button className="log-btn" onClick={() => openLog()} aria-label="Log a training session"><IPlus size={18} />LOG</button>
            <a className="icon-btn" href={href('/settings')} aria-label="Settings"><IGear /></a>
          </header>
          {pwa.updateReady && (
            <div className="note red" role="status" style={{ alignItems: 'center' }}>
              <div className="grow">A new version is ready.</div>
              <button className="btn sm" onClick={() => applyUpdate()}>Update now</button>
            </div>
          )}
          <main className="app-main" id="main">
            <Boundary resetKey={path}>
              <Suspense fallback={<PageSkeleton />}>
                <Screen parts={parts} query={query} />
              </Suspense>
            </Boundary>
          </main>
          <ToastSlot />
        </div>
        <nav className="nav" aria-label="Primary">
          {TABS.map(({ id, label, Icon }) => (
            <a key={id} href={href('/' + id)} aria-current={tab === id ? 'page' : undefined}>
              <Icon size={24} />
              <span>{label}</span>
            </a>
          ))}
        </nav>
        {logOpen && <QuickLog />}
      </div>
    </ToastHost>
  );
}
