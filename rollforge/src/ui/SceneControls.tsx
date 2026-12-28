// The room and the graphics quality: saved to the profile, offered in the Lab and in the player's options.
import type { ReactNode } from 'react';
import { saveProfile, useProfile } from '../data/db';
import { ENVIRONMENTS } from '../engine/environments';
import { Seg, useSave } from './kit';

export function SceneControls({ children }: { children?: ReactNode }) {
  const profile = useProfile();
  const save = useSave();
  const env = ENVIRONMENTS.find((e) => e.id === (profile?.environment ?? 'forge'));
  return (
    <>
      <label className="field"><span>Environment</span>
        <select className="select" value={profile?.environment ?? 'forge'} onChange={(e) => { const environment = e.target.value as never; void save(() => saveProfile({ environment })); }}>
          {ENVIRONMENTS.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
        </select>
        {env?.blurb && <small className="tiny dim">{env.blurb}</small>}
      </label>
      <div className="field"><span className="field-l">Graphics</span>
        <Seg small label="Graphics quality" value={profile?.quality ?? 'auto'} onChange={(quality) => save(() => saveProfile({ quality }))} options={[{ value: 'auto', label: 'Auto' }, { value: 'low', label: 'Low' }, { value: 'medium', label: 'Med' }, { value: 'high', label: 'High' }]} />
      </div>
      {children}
    </>
  );
}
