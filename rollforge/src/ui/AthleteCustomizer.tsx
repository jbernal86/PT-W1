// Avatar customisation controls. Used in onboarding (essentials) and Settings (everything, for both athletes).
import { SKIN_TONES, type AthleteLook, type BeltRank } from '../engine/athlete';
import type { Rank } from '../data/types';
import { Seg } from './kit';

export const MANNEQUIN_TONES = ['#3a3d45', '#8b8f98'];
export const GI_COLORS = [
  { name: 'White', top: '#e9e6df', trim: '#3a3d45' },
  { name: 'Blue', top: '#1f4a9c', trim: '#0f2a5e' },
  { name: 'Black', top: '#1d1f24', trim: '#e11d2e' },
  { name: 'Graphite', top: '#3b3f47', trim: '#e11d2e' },
];
export const RASH_COLORS = ['#1d1f24', '#3b3f47', '#e9e6df', '#b3162a', '#1f4a9c', '#1d6b4a'];
export const TRIM_COLORS = ['#e11d2e', '#f3f4f5', '#3a3d45', '#1f4a9c', '#e8c21a'];
export const HAIR_COLORS = ['#0c0c0e', '#3a2a1e', '#7a5230', '#b9a27a', '#8d8f94'];
const ALL_BELTS: BeltRank[] = ['white', 'blue', 'purple', 'brown', 'black', 'grey', 'yellow', 'orange', 'green'];

/** The belt drawn on the avatar for a rank (youth striped variants use their base colour). */
export function rankToLook(rank: Rank): { belt: BeltRank; stripes: number } {
  const base = rank.belt.split('-')[0] as BeltRank;
  return { belt: base, stripes: rank.belt === 'black' ? Math.min(rank.degree ?? 0, 4) : rank.stripes };
}

function Swatches({ colors, value, onChange, label }: { colors: string[]; value: string; onChange: (c: string) => void; label: string }) {
  return (
    <div className="swatches" role="group" aria-label={label}>
      {colors.map((c) => <button key={c} type="button" className="swatch" style={{ background: c }} aria-pressed={value.toLowerCase() === c.toLowerCase()} aria-label={`${label} ${c}`} onClick={() => onChange(c)} />)}
    </div>
  );
}

export function AthleteCustomizer({ look, onChange, essentials, editBelt }: { look: AthleteLook; onChange: (l: AthleteLook) => void; essentials?: boolean; editBelt?: boolean }) {
  const set = (p: Partial<AthleteLook>) => onChange({ ...look, ...p });
  const gi = look.outfit.attire === 'gi';
  return (
    <div className="stack">
      <div className="stack tight">
        <span className="field-l">Attire</span>
        <Seg label="Attire" value={look.outfit.attire} onChange={(attire) => {
          // sensible colours when switching
          if (attire === 'gi') set({ outfit: { ...look.outfit, attire }, top: GI_COLORS[0].top, bottom: GI_COLORS[0].top, trim: GI_COLORS[0].trim });
          else set({ outfit: { ...look.outfit, attire }, top: RASH_COLORS[0], bottom: RASH_COLORS[0], trim: TRIM_COLORS[0] });
        }} options={[{ value: 'gi', label: 'Gi' }, { value: 'nogi', label: 'No-gi' }]} />
      </div>
      {gi ? (
        <div className="stack tight">
          <span className="field-l">Gi colour</span>
          <div className="chips">
            {GI_COLORS.map((g) => (
              <button key={g.name} type="button" className="chip" aria-pressed={look.top.toLowerCase() === g.top} onClick={() => set({ top: g.top, bottom: g.top, trim: g.trim })}>
                <i style={{ width: 14, height: 14, background: g.top, border: '1px solid var(--line-2)' }} />{g.name}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <>
          <div className="stack tight"><span className="field-l">Rash guard</span><Swatches label="Rash guard colour" colors={RASH_COLORS} value={look.top} onChange={(top) => set({ top })} /></div>
          <div className="stack tight"><span className="field-l">Shorts</span><Swatches label="Shorts colour" colors={RASH_COLORS} value={look.bottom} onChange={(bottom) => set({ bottom })} /></div>
          {!essentials && (
            <div className="grid-2">
              <div className="stack tight"><span className="field-l">Sleeves</span><Seg small label="Sleeves" value={look.outfit.sleeves} onChange={(sleeves) => set({ outfit: { ...look.outfit, sleeves } })} options={[{ value: 'short', label: 'Short' }, { value: 'long', label: 'Long' }, { value: 'none', label: 'None' }]} /></div>
              <div className="stack tight"><span className="field-l">Bottoms</span><Seg small label="Bottoms" value={look.outfit.bottoms} onChange={(bottoms) => set({ outfit: { ...look.outfit, bottoms } })} options={[{ value: 'shorts', label: 'Shorts' }, { value: 'spats', label: 'Spats' }]} /></div>
            </div>
          )}
        </>
      )}
      {!essentials && <div className="stack tight"><span className="field-l">Detail colour</span><Swatches label="Detail colour" colors={TRIM_COLORS} value={look.trim} onChange={(trim) => set({ trim })} /></div>}
      <div className="stack tight">
        <span className="field-l">Skin</span>
        <Swatches label="Skin tone" colors={[...SKIN_TONES, ...MANNEQUIN_TONES]} value={look.skin} onChange={(skin) => set({ skin })} />
        <span className="tiny dim">The last two are neutral mannequin finishes.</span>
      </div>
      <div className="grid-2">
        <div className="stack tight"><span className="field-l">Body type</span><Seg small label="Body type" value={look.body.sex} onChange={(sex) => set({ body: { ...look.body, sex } })} options={[{ value: 'm', label: 'Male' }, { value: 'f', label: 'Female' }]} /></div>
        <div className="stack tight"><span className="field-l">Build</span><Seg small label="Build" value={look.body.build < -0.33 ? 'lean' : look.body.build > 0.33 ? 'heavy' : 'athletic'} onChange={(b) => set({ body: { ...look.body, build: b === 'lean' ? -0.7 : b === 'heavy' ? 0.7 : 0 } })} options={[{ value: 'lean', label: 'Lean' }, { value: 'athletic', label: 'Athletic' }, { value: 'heavy', label: 'Heavy' }]} /></div>
      </div>
      <label className="field">
        <span>Height · {Math.round(look.body.height * 100)} cm</span>
        <input type="range" min={150} max={205} step={1} value={Math.round(look.body.height * 100)} onChange={(e) => set({ body: { ...look.body, height: Number(e.target.value) / 100 } })} />
      </label>
      {!essentials && (
        <>
          <div className="stack tight"><span className="field-l">Hair</span><Seg small label="Hair" value={look.outfit.hair} onChange={(hair) => set({ outfit: { ...look.outfit, hair } })} options={[{ value: 'none', label: 'None' }, { value: 'short', label: 'Short' }, { value: 'bun', label: 'Bun' }]} /></div>
          {look.outfit.hair !== 'none' && <div className="stack tight"><span className="field-l">Hair colour</span><Swatches label="Hair colour" colors={HAIR_COLORS} value={look.hair} onChange={(hair) => set({ hair })} /></div>}
        </>
      )}
      {editBelt && (
        <>
          <label className="field"><span>Belt</span>
            <select className="select" value={look.belt} onChange={(e) => set({ belt: e.target.value as BeltRank })}>{ALL_BELTS.map((b) => <option key={b} value={b}>{b[0].toUpperCase() + b.slice(1)}</option>)}</select>
          </label>
          <div className="stack tight"><span className="field-l">Stripes</span><Seg small label="Stripes" value={String(look.stripes)} onChange={(v) => set({ stripes: Number(v) })} options={[0, 1, 2, 3, 4].map((n) => ({ value: String(n), label: String(n) }))} /></div>
        </>
      )}
    </div>
  );
}
