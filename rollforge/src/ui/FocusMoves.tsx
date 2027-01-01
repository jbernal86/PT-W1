// The moves today's focus is about, each one tap away. Home and Coach both draw the focus, so they share this.
import type { Focus } from '../logic/training';
import { href } from '../app/router';
import { withShownNames } from './shownNames';

export function FocusMoves({ focus }: { focus: Pick<Focus, 'techniques'> }) {
  if (!focus.techniques.length) return null;
  return (
    <p className="row wrap" style={{ gap: '0 14px' }}>
      {focus.techniques.slice(0, 3).map((t) => (
        <a key={t.id} className="linkish st-link" style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44 }} href={href(`/learn/t/${t.id}`)}>{withShownNames(t.name)}</a>
      ))}
    </p>
  );
}
