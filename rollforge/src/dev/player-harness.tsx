// Standalone mount of the 3D player for automated checks (dev/player.html, scripts/qa/player.mjs). Not part of the app UI.
import { createRoot } from 'react-dom/client';
import '../styles/fonts';
import '../styles/app.css';
import { ALL_DEMOS } from '../demos';
import { DemoPlayer } from '../ui/StageView';

const q = new URLSearchParams(location.search);
const demo = ALL_DEMOS.find((d) => d.id === (q.get('demo') ?? 'tech-side-to-mount'))!;
createRoot(document.getElementById('root')!).render(<DemoPlayer demo={demo} quality="low" fit autoplay={q.has('autoplay')} />);
