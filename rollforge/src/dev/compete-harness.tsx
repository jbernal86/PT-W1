// Standalone mount of competition mode for development and automated screenshot checks (dev/compete.html).
// Not part of the app UI. Uses the real IndexedDB database of this origin.
import { Component, StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import '../styles/fonts';
import '../styles/app.css';
import { nav, useRoute } from '../app/router';
import { db } from '../data/db';
import { ErrorNote, ToastHost } from '../ui/kit';
import { CompeteScreen } from '../screens/compete/Compete';

class Boundary extends Component<{ children: ReactNode; resetKey: string }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidUpdate(prev: { resetKey: string }) { if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null }); }
  componentDidCatch(error: Error) { console.error('[harness]', error); }
  render() {
    return this.state.error ? <div className="page"><ErrorNote>{this.state.error.message}</ErrorNote></div> : this.props.children;
  }
}

const shell = new URLSearchParams(location.search).has('shell');

function Harness() {
  const { path, parts, query } = useRoute();
  if (parts[0] !== 'compete') {
    // the harness only knows competition mode; anything else is shown as a stub so links out are visible in tests
    return (
      <div className="app"><main className="app-main"><div className="page">
        <h1 className="display d-md">Outside competition mode</h1>
        <p className="muted" data-testid="outside-route">{path}</p>
        <button className="btn" style={{ alignSelf: 'flex-start' }} onClick={() => nav('/compete')}>Back to /compete</button>
      </div></main></div>
    );
  }
  const main = (
    <main className="app-main" id="main">
      <Boundary resetKey={path}><CompeteScreen parts={parts} query={query} /></Boundary>
    </main>
  );
  if (!shell) return <div className="app">{main}</div>;
  return (
    <div className="app">
      <div className="app-col">
        <header className="topbar"><span className="brand-word">ROLL<b>FORGE</b></span><span className="tiny dim">shell stand-in</span></header>
        {main}
      </div>
      <nav className="nav" aria-label="Stand-in tab bar">{['HOME', 'LEARN', '3D LAB', 'TRAIN', 'PROGRESS'].map((t) => <a key={t} aria-current={t === 'PROGRESS' ? 'page' : undefined}><span>{t}</span></a>)}</nav>
    </div>
  );
}

// test hook: lets the screenshot script seed and clear data without going through the UI
(window as unknown as { RFDB: typeof db }).RFDB = db;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ToastHost><Harness /></ToastHost>
  </StrictMode>,
);
