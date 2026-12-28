// Avatar customization controls. Used in onboarding (essentials) and Settings (everything, for both athletes).
import { HAIR_COLORS, HAIR_LABELS, LOOK_VERSION, SKIN_TONES, STYLISED_LABELS, STYLISED_TONES, type AthleteLook, type Beard, type BeltRank } from '../engine/looks';
import { HAIR_STYLES } from '../engine/bodySdf';
import type { Rank } from '../data/types';
import { Seg } from './kit';
import '../styles/flows.css';

export { HAIR_COLORS };
/** The stylised neutral finishes (graphite, titanium): the face is drawn tone-on-tone, like a sculpture. */
export const MANNEQUIN_TONES = STYLISED_TONES;
export const GI_COLORS = [
  { name: 'White', top: '#e9e6df', trim: '#3a3d45' },
  { name: 'Blue', top: '#1f4a9c', trim: '#0f2a5e' },
  { name: 'Black', top: '#1d1f24', trim: '#e11d2e' },
  { name: 'Graphite', top: '#3b3f47', trim: '#e11d2e' },
];
export const RASH_COLORS = ['#1d1f24', '#3b3f47', '#e9e6df', '#b3162a', '#1f4a9c', '#1d6b4a'];
export const TRIM_COLORS = ['#e11d2e', '#f3f4f5', '#3a3d45', '#1f4a9c', '#e8c21a'];
const ALL_BELTS: BeltRank[] = ['white', 'blue', 'purple', 'brown', 'black', 'grey', 'yellow', 'orange', 'green'];

/** The belt drawn on the avatar for a rank (youth striped variants use their base colour). */
export function rankToLook(rank: Rank): { belt: BeltRank; stripes: number } {
  const base = rank.belt.split('-')[0] as BeltRank;
  return { belt: base, stripes: rank.belt === 'black' ? Math.min(rank.degree ?? 0, 4) : rank.stripes };
}

/** `fit`: the whole set in one row, or in two even rows on a very narrow phone, never one swatch wrapped over. */
function Swatches({ colors, value, onChange, label, names, fit }: { colors: string[]; value: string; onChange: (c: string) => void; label: string; names?: string[]; fit?: boolean }) {
  return (
    <div className={fit ? 'swatches fit' : 'swatches'} role="group" aria-label={label} style={fit ? { '--n': colors.length, '--half': Math.ceil(colors.length / 2) } as React.CSSProperties : undefined}>
      {colors.map((c, i) => (
        <button key={c} type="button" className="swatch" style={{ background: c }}
          aria-pressed={value.toLowerCase() === c.toLowerCase()} aria-label={`${label} ${names?.[i] ?? i + 1}`} onClick={() => onChange(c)} />
      ))}
    </div>
  );
}

const SKIN_NAMES = ['very light', 'light', 'light medium', 'medium', 'tan', 'brown', 'deep'];
const HAIR_NAMES = ['black', 'dark brown', 'brown', 'light brown', 'auburn', 'blond', 'gray'];

export function AthleteCustomizer({ look, onChange, essentials, editBelt }: { look: AthleteLook; onChange: (l: AthleteLook) => void; essentials?: boolean; editBelt?: boolean }) {
  // every edit stamps the current look version, so a deliberate choice (graphite skin, say) is never mistaken for an old default
  const set = (p: Partial<AthleteLook>) => onChange({ ...look, ...p, v: LOOK_VERSION });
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
          <span className="field-l">Gi color</span>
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
          <div className="stack tight"><span className="field-l">Rash guard</span><Swatches label="Rash guard color" colors={RASH_COLORS} value={look.top} onChange={(top) => set({ top })} /></div>
          <div className="stack tight"><span className="field-l">Shorts</span><Swatches label="Shorts color" colors={RASH_COLORS} value={look.bottom} onChange={(bottom) => set({ bottom })} /></div>
          {!essentials && (
            <div className="grid-2">
              <div className="stack tight"><span className="field-l">Sleeves</span><Seg small label="Sleeves" value={look.outfit.sleeves} onChange={(sleeves) => set({ outfit: { ...look.outfit, sleeves } })} options={[{ value: 'short', label: 'Short' }, { value: 'long', label: 'Long' }, { value: 'none', label: 'None' }]} /></div>
              <div className="stack tight"><span className="field-l">Bottoms</span><Seg small label="Bottoms" value={look.outfit.bottoms} onChange={(bottoms) => set({ outfit: { ...look.outfit, bottoms } })} options={[{ value: 'shorts', label: 'Shorts' }, { value: 'spats', label: 'Spats' }]} /></div>
            </div>
          )}
        </>
      )}
      {!essentials && <div className="stack tight"><span className="field-l">Detail color</span><Swatches label="Detail color" colors={TRIM_COLORS} value={look.trim} onChange={(trim) => set({ trim })} /></div>}
      <div className="stack tight">
        <span className="field-l">Skin</span>
        <Swatches fit label="Skin tone" names={SKIN_NAMES} colors={SKIN_TONES} value={look.skin} onChange={(skin) => set({ skin })} />
        <div className="chips" role="group" aria-label="Mannequin finish, in place of a skin tone">
          <span className="small muted" style={{ alignSelf: 'center', marginRight: 2 }}>Or a mannequin:</span>
          {STYLISED_TONES.map((c, i) => (
            <button key={c} type="button" className="chip" aria-pressed={look.skin.toLowerCase() === c} onClick={() => set({ skin: c })}>
              <i style={{ width: 14, height: 14, background: c, border: '1px solid var(--line-2)' }} />{STYLISED_LABELS[i]}
            </button>
          ))}
        </div>
      </div>
      <div className="fl-pair top">
        <div className="stack tight"><span className="field-l">Body type</span><Seg small label="Body type" value={look.body.sex} onChange={(sex) => set({ body: { ...look.body, sex } })} options={[{ value: 'm', label: 'Male' }, { value: 'f', label: 'Female' }]} /></div>
        <div className="stack tight"><span className="field-l">Build</span><Seg small label="Build" value={look.body.build < -0.33 ? 'lean' : look.body.build > 0.33 ? 'heavy' : 'athletic'} onChange={(b) => set({ body: { ...look.body, build: b === 'lean' ? -0.7 : b === 'heavy' ? 0.7 : 0 } })} options={[{ value: 'lean', label: 'Lean' }, { value: 'athletic', label: 'Athletic' }, { value: 'heavy', label: 'Heavy' }]} /></div>
      </div>
      <label className="field">
        <span>Height · {Math.round(look.body.height * 100)} cm</span>
        <input type="range" min={150} max={205} step={1} value={Math.round(look.body.height * 100)} onChange={(e) => set({ body: { ...look.body, height: Number(e.target.value) / 100 } })} />
        {!essentials && <small className="tiny dim">With a partner on the mat, the two heights are kept within about 16 cm of each other so grips and chokes land where they should.</small>}
      </label>
      {!essentials && (
        <>
          <div className="stack tight">
            <span className="field-l">Hair</span>
            <div className="chips" role="group" aria-label="Hair style">
              {HAIR_STYLES.map((h) => <button key={h} type="button" className="chip" aria-pressed={look.outfit.hair === h} onClick={() => set({ outfit: { ...look.outfit, hair: h } })}>{HAIR_LABELS[h]}</button>)}
            </div>
          </div>
          <div className="stack tight"><span className="field-l">Hair color</span><Swatches fit label="Hair color" names={HAIR_NAMES} colors={HAIR_COLORS} value={look.hair} onChange={(hair) => set({ hair })} /></div>
          <div className="stack tight"><span className="field-l">Facial hair</span><Seg small label="Facial hair" value={look.beard ?? 'none'} onChange={(beard: Beard) => set({ beard })} options={[{ value: 'none', label: 'None' }, { value: 'stubble', label: 'Stubble' }, { value: 'short', label: 'Beard' }]} /></div>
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
