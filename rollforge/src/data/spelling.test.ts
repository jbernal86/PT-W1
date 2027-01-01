import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseSync } from 'vite';
import { describe, expect, it } from 'vitest';
import { CURRICULUM } from './curriculum';
import { GRADUATION, RULESETS } from './rulesets';
import { TECHNIQUES, searchTechniques } from './techniques';
import { ALL_DEMOS } from '../demos';
import { GOALS, goalLabel, RULES } from '../logic/coach';
import { beltName } from '../ui/kit';

// The owner and the text are American. What a source calls itself stays as published, so titles and addresses are left out.
const AS_PUBLISHED = new Set(['sources', 'sourceUrl', 'url']);
const WORDS = /\b(defences?|offences?|practis\w+|favourit\w+|colour\w*|centred?|centres?|analys(?:e|ed|ing)|behaviour\w*|judgement|(?:centi|milli|kilo)?metres?|litres?|learnt|whilst|programmes?|(?:model|cancel|label|travel|signal)l(?:ed|ing))\b/gi;
// "-ise", "-ised", "-ising", "-isation" with an American "z". The words below end that way in American English too.
const ISE = /\b[a-z]+?is(?:e|es|ed|er|ers|ing|ation|ations)\b/gi;
const NOT_ISE = /^(?:(?:un|re|pre|non)?(?:r|ar|sunr|ra|pra|bra|appra|cru|bru|no|po|w|clockw|likew|otherw|lengthw|sidew|stepw|prec|conc|exerc|exc|adv|rev|dev|superv|telev|improv|prom|comprom|prem|dem|surpr|compr|enterpr|desp|disgu|gu|franch|merchand|parad|expert|treat|m|v|ch)is)(?:e|es|ed|er|ers|ing|ation|ations)$/i;
const british = (text: string): string[] => [...(text.match(WORDS) ?? []), ...(text.match(ISE) ?? []).filter((w) => !NOT_ISE.test(w))];
const found = (o: unknown): string[] => british(JSON.stringify(o, (k, v) => (AS_PUBLISHED.has(k) ? undefined : typeof v === 'string' ? v.replace(/https?:\/\/\S+/g, '') : v)));

/** The sentences a file can show: text between tags, and strings with a space in them. Not names in code, not comments. */
function shownText(path: string): string {
  const out: string[] = [];
  const visit = (n: unknown): void => {
    if (Array.isArray(n)) return n.forEach(visit);
    if (!n || typeof n !== 'object') return;
    const { type, value } = n as { type?: string; value?: unknown };
    const text = type === 'TemplateElement' ? (value as { raw: string }).raw : type === 'JSXText' || type === 'Literal' ? value : null;
    if (typeof text === 'string' && /\S\s+\S/.test(text)) out.push(text);
    Object.values(n).forEach(visit);
  };
  visit(parseSync(path, readFileSync(path, 'utf8')).program);
  return out.join('\n');
}

describe('spelling', () => {
  it('is American in techniques, study plan, rules, demos and coach', () => {
    expect(found(TECHNIQUES)).toEqual([]);
    expect(found(CURRICULUM)).toEqual([]);
    expect(found(RULESETS)).toEqual([]);
    expect(found(ALL_DEMOS)).toEqual([]);
    expect(found(RULES)).toEqual([]);
    expect(found(GOALS.map(goalLabel))).toEqual([]);
  });
  it('is American in what the screens say', () => {
    const root = fileURLToPath(new URL('..', import.meta.url));
    const files = ['app', 'screens', 'ui', 'logic'].flatMap((d) => (readdirSync(root + d, { recursive: true }) as string[]).map((f) => `${root}${d}/${f}`)).filter((f) => /\.tsx?$/.test(f) && !/\.test\./.test(f));
    expect(files.length).toBeGreaterThan(40);
    // 'Escapes and defence' in coach.ts is a stored value, kept for old profiles; `goalLabel` shows it as "defense" (checked above)
    const said = (f: string) => british(shownText(f).replace('Escapes and defence', ''));
    expect(files.flatMap((f) => said(f).map((w) => `${f.slice(root.length)}: ${w}`))).toEqual([]);
  });
  it('knows the British forms, and leaves alone the words that only look like them', () => {
    expect(british('Position must be stabilised, a few centimetres at a time. Organise, realising, customisation, recognises, metre.')).toHaveLength(7);
    expect(british('Otherwise raise the hips and exercise precise, wise, supervised practice. Rise, revised, promised, compromise, surprise, noise, advise, clockwise, raising, bruising, a meter, a parameter, a diameter.')).toEqual([]);
  });
  it('writes the youth belt "Grey", as the federation does, and gray for everything else', () => {
    // the graduation data was read from the IBJJF's own document, which prints "Grey": it is the name of the belt
    const official = new Set(GRADUATION.youth.map((y) => y.belt.toLowerCase()));
    expect(official.has('grey')).toBe(true);
    expect(beltName({ system: 'youth', belt: 'grey', stripes: 0 })).toBe('grey');
    expect(JSON.stringify([TECHNIQUES, ALL_DEMOS]).match(/\bgrey\b(?!.{0,30}belt)/gi) ?? []).toEqual([]);
  });
  it('finds the same techniques for either spelling', () => {
    const a = searchTechniques({ q: 'triangle defense' }).map((t) => t.id);
    expect(a.length).toBeGreaterThan(0);
    expect(searchTechniques({ q: 'triangle defence' }).map((t) => t.id)).toEqual(a);
  });
});
