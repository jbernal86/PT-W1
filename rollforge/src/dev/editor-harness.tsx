// Standalone mount of the pose / technique editor for development and automated visual checks.
// http://localhost:5173/dev/editor.html#/lab/editor   (add ?q=low for fast software rendering)
import { createRoot } from 'react-dom/client';
import '../styles/fonts';
import '../styles/app.css';
import { useRoute } from '../app/router';
import { EditorScreen } from '../screens/editor/Editor';
import { ToastHost } from '../ui/kit';

function Harness() {
  const { parts, query } = useRoute();
  const inEditor = parts[0] === 'lab' && parts[1] === 'editor';
  return (
    <ToastHost>
      <div className="app">
        <main className="app-main">
          {inEditor ? <EditorScreen parts={parts} query={query} /> : (
            <div className="page">
              <p className="muted">Editor harness. This route is outside the editor.</p>
              <a className="btn" href="#/lab/editor">Open the editor</a>
            </div>
          )}
        </main>
      </div>
    </ToastHost>
  );
}

if (!location.hash) location.hash = '/lab/editor';
createRoot(document.getElementById('root')!).render(<Harness />);
