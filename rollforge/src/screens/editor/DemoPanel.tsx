// Demo tab: properties of the whole demo, export.
import type { CameraPreset, TechniqueDemo } from '../../engine/demo';
import { downloadJson } from '../../data/db';
import { TECHNIQUES } from '../../data/techniques';
import { ATTIRES, CAMERA_LABEL, CAMERA_PRESETS, exportDemo, exportFileName, setMeta, type DemoMeta } from '../../logic/editorState';
import { IDownload } from '../../ui/icons';
import { Seg, useToast } from '../../ui/kit';
import { Group, Text, Toggle } from './controls';
import type { Ed } from './types';

const TECH_OPTIONS = TECHNIQUES.map((t) => ({ id: t.id, name: t.name })).sort((x, y) => x.name.localeCompare(y.name));

export function exportCurrent(demo: TechniqueDemo): Promise<boolean> {
  return downloadJson(exportFileName(demo), exportDemo(demo));
}

export function DemoPanel({ ed }: { ed: Ed }) {
  const { demo } = ed;
  const toast = useToast();
  const set = (patch: Partial<DemoMeta>, field?: string) => ed.apply((d) => setMeta(d, patch), field ? `meta:${field}` : undefined);
  const once = (patch: Partial<DemoMeta>) => { set(patch); ed.seal(); };
  // an id that is not in the encyclopedia (imported file, record not written yet) stays editable as text
  const known = !demo.techniqueId || TECH_OPTIONS.some((t) => t.id === demo.techniqueId);

  return (
    <div className="ed-pane" data-pane="demo">
      <div className="note warn" data-note="review">
        <div><b>Authored locally — not instructor reviewed.</b> Everything made in this editor is a draft. It checks that bodies can reach and stay above the mat, not that the technique is correct.</div>
      </div>
      <Text name="name" label="Name" value={demo.name} onChange={(v) => set({ name: v }, 'name')} onCommit={ed.seal} />
      <div className="field ed-field"><span>Id</span><code className="ed-code" data-readout="id">{demo.id}</code></div>
      <div className="grid-2">
        <div className="field ed-field"><span>Kind</span>
          <Seg small label="Kind" value={demo.kind} onChange={(v) => once({ kind: v })} options={[{ value: 'technique', label: 'Technique' }, { value: 'position', label: 'Position' }]} />
        </div>
        <div className="field ed-field"><span>Attire</span>
          <Seg small label="Attire" value={demo.attire} onChange={(v) => once({ attire: v })} options={ATTIRES.map((a) => ({ value: a, label: a === 'nogi' ? 'No-gi' : a === 'gi' ? 'Gi' : 'Both' }))} />
        </div>
      </div>
      <Group title="Roles">
        <Text name="roleA" label="Athlete A" value={demo.roles.A} placeholder="Top — passing" onChange={(v) => set({ roles: { ...demo.roles, A: v } }, 'roleA')} onCommit={ed.seal} />
        {!demo.solo && <Text name="roleB" label="Athlete B" value={demo.roles.B} placeholder="Bottom — guard player" onChange={(v) => set({ roles: { ...demo.roles, B: v } }, 'roleB')} onCommit={ed.seal} />}
        <div className="row wrap" style={{ gap: 8 }}>
          <Toggle name="solo" on={!!demo.solo} onChange={(v) => { once({ solo: v }); if (v) ed.select('A'); }}>Solo drill</Toggle>
          <span className="tiny dim">Solo shows only athlete A. Athlete B’s pose is kept but hidden and not checked.</span>
        </div>
      </Group>
      <Group title="Links">
        {known ? (
          <label className="field ed-field" data-sel="techniqueId"><span>Encyclopedia technique</span>
            <select className="select ed-select" value={demo.techniqueId ?? ''} onChange={(e) => once({ techniqueId: e.target.value || undefined })}>
              <option value="">Not linked</option>
              {TECH_OPTIONS.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </label>
        ) : (
          <Text name="techniqueId" label="Encyclopedia technique id" value={demo.techniqueId ?? ''} placeholder="scissor-sweep" hint="This id is not in the encyclopedia. Clear it to choose from the list."
            onChange={(v) => set({ techniqueId: v.trim() || undefined }, 'techniqueId')} onCommit={ed.seal} />
        )}
        <label className="field ed-field" data-sel="camera"><span>Opening camera</span>
          <select className="select ed-select" value={demo.camera ?? 'iso'} onChange={(e) => once({ camera: e.target.value as CameraPreset })}>
            {CAMERA_PRESETS.filter((p) => !(demo.solo && p === 'povB')).map((p) => <option key={p} value={p}>{CAMERA_LABEL[p]}</option>)}
          </select>
        </label>
      </Group>
      <Text name="notes" label="Notes" multiline value={demo.notes ?? ''} placeholder="Authoring notes, open questions for an instructor." onChange={(v) => set({ notes: v || undefined }, 'notes')} onCommit={ed.seal} />
      <Group title="Export">
        <button className="btn sm" data-act="export" onClick={() => { exportCurrent(demo).then((ok) => toast(ok ? 'Demo exported' : 'Export was not saved')); }}><IDownload size={16} />Export JSON</button>
        <p className="tiny dim">Writes <code>{exportFileName(demo)}</code> in the exact <code>TechniqueDemo</code> shape used in <code>src/demos</code>. Review stays “draft”.</p>
      </Group>
    </div>
  );
}
