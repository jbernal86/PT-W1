// WCAG 2.x contrast check for the design tokens. Run: node scripts/contrast.mjs  (exit 1 if a required pair fails)
const T = { 'ob-0': '#07080a', 'ob-1': '#0c0d10', 'ob-2': '#121418', 'ob-3': '#1a1d22', 'ob-4': '#24282f', text: '#f3f4f5', 'text-2': '#b3b8c0', 'text-3': '#868c96', red: '#ff2a3c', 'red-fill': '#e61c30', 'red-lo': '#c4162a', 'red-hi': '#ff5564', ok: '#3ccf91', warn: '#f0b23a', info: '#6aaeff', 'ti-2': '#aab0b8', white: '#ffffff', 'line-2': '#363b44', 'line-ctl': '#6b7280' };
const lum = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const [x, y] = [lum(T[a]), lum(T[b])].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
// [foreground, background, minimum, use]
const PAIRS = [
  ['text', 'ob-0', 7, 'body text'], ['text', 'ob-2', 7, 'body text on panels'], ['text', 'ob-3', 7, 'body text on raised'],
  ['text-2', 'ob-0', 4.5, 'secondary text'], ['text-2', 'ob-2', 4.5, 'secondary text on panels'], ['text-2', 'ob-3', 4.5, 'secondary on raised'],
  ['text-3', 'ob-0', 4.5, 'tertiary / labels'], ['text-3', 'ob-2', 4.5, 'tertiary on panels'], ['text-3', 'ob-3', 4.5, 'tertiary on raised'],
  ['white', 'red-fill', 4.5, 'label on primary button'], ['white', 'red-lo', 4.5, 'label on primary button, hover/active'], ['red-hi', 'ob-0', 4.5, 'red text'], ['red-hi', 'ob-2', 4.5, 'red text on panels'], ['red', 'ob-0', 3, 'red graphics / large numerals'],
  ['ok', 'ob-2', 4.5, 'status ok'], ['warn', 'ob-2', 4.5, 'status warn / draft tag'], ['info', 'ob-2', 4.5, 'status info'], ['ob-0', 'text', 7, 'selected segment (dark on white)'],
  ['line-2', 'ob-0', 1.3, 'panel and list hairline (decorative)'],
  ...['ob-0', 'ob-1', 'ob-2', 'ob-3'].map((b) => ['line-ctl', b, 3, 'border that identifies a control']),
];
let bad = 0;
for (const [f, b, min, use] of PAIRS) { const r = ratio(f, b); const ok = r >= min; if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${r.toFixed(2).padStart(5)}:1  (min ${min})  ${f} on ${b}  — ${use}`); }
process.exit(bad ? 1 : 0);
