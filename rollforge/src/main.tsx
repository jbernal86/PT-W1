import { createRoot } from 'react-dom/client';
import './styles/fonts';
import './styles/app.css';
import { App } from './app/App';

createRoot(document.getElementById('root')!).render(
  <App />,
);
