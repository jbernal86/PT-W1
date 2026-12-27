import { createRoot } from 'react-dom/client';
import './styles/fonts';
import './styles/app.css';
import { App } from './app/App';
import { initPwa } from './app/pwa';

initPwa();

createRoot(document.getElementById('root')!).render(
  <App />,
);
