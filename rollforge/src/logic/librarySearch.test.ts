import { describe, expect, it } from 'vitest';
import { CURRICULUM } from '../data/curriculum';
import { EXPLORER_POSITIONS } from '../data/positionGuide';
import { PROBLEM_IDS } from '../data/problems';
import { TECHNIQUES, searchTechniques, techniqueById } from '../data/techniques';
import type { Rank, Technique, YouthBelt } from '../data/types';
import { librarySearch, type LibraryResult } from './librarySearch';
import { suggestGate } from './youth';

const adult: Pick<Rank, 'system' | 'belt'> = { system: 'adult', belt: 'white' };
const ask = (q: string, rank = adult) => librarySearch({ q }, rank);
const ids = (r: LibraryResult) => r.techniques.map((t) => t.id);
const hrefs = (r: LibraryResult) => r.links.map((l) => l.to);
const byId = (id: string): Technique => techniqueById(id)!;
const all = (r: LibraryResult, ok: (t: Technique) => boolean) => r.techniques.filter((t) => !ok(t)).map((t) => t.id);
/** the answer never hands someone underneath the other player's material */
const notTheirs = (r: LibraryResult) => all(r, (t) => !['top', 'attacking-back'].includes(t.role));

const QUESTIONS = [
  'how do I get out of side control', 'how to escape mount', 'guard keeps getting passed', 'how to stop getting choked',
  'getting smashed', 'how do I sweep', 'what should I drill', 'belt requirements', 'side controll',
  'how do I escape back control', 'i keep losing back control', 'how do I take the back', 'how do I pass guard',
  'how to defend an armbar', 'how do I do a kimura', 'blue belt requirements', 'cant get my grips', 'bigger guy keeps crushing me',
  'how do I get out of closed guard', 'stuck in turtle', 'how do I take someone down', 'how to escape a triangle',
  'how do I submit from mount', 'how to get to mount', 'I lose position when I try submissions', 'escape knee on belly',
  'leg lock defence', 'how do I hold side control', 'what do I do in half guard', 'how do I escape', 'how do I fix my taxes',
  'how do i stop getting submitted', 'how to stop guard passes', 'how do I get my guard back', 'how do I get out from under someone',
  'how to finish the triangle', 'best sweeps from half guard', 'my knee hurts', 'how to stand up', 'escaping side control', 'how to not get armbarred',
  'leg locks', 'how to stop getting swept', 'are heel hooks legal',
];

describe('the questions the release review typed', () => {
  it('how do I get out of side control: the bottom escapes, the plan and the position', () => {
    const r = ask('how do I get out of side control');
    expect(ids(r).slice(0, 2)).toEqual(['side-control-guard-recovery', 'side-control-underhook-escape']);
    expect(ids(r)).toContain('hip-escape');
    expect(notTheirs(r)).toEqual([]);
    expect(hrefs(r)).toEqual(['/train/wrong/stuck-side-control', '/learn/positions/side-control?side=bottom']);
    expect(r.note).toBeTruthy();
  });

  it('how to escape mount: the mount escapes, the plan and the position', () => {
    const r = ask('how to escape mount');
    expect(ids(r).slice(0, 2)).toEqual(['elbow-knee-mount-escape', 'trap-and-roll-mount-escape']);
    expect(notTheirs(r)).toEqual([]);
    expect(hrefs(r)).toEqual(['/train/wrong/getting-mounted', '/learn/positions/mount?side=bottom']);
  });

  it('guard keeps getting passed: what keeps the guard, not how to pass', () => {
    const r = ask('guard keeps getting passed');
    expect(ids(r)).toEqual(expect.arrayContaining(['guard-recovery-frames', 'open-guard-basics', 'knee-shield-half-guard']));
    expect(all(r, (t) => t.category !== 'pass')).toEqual([]);
    expect(hrefs(r)).toEqual(['/train/wrong/guard-passed', '/learn/positions/open-guard?side=bottom']);
  });

  it('how to stop getting choked: the choke defenses, and which chokes have none', () => {
    const r = ask('how to stop getting choked');
    expect(ids(r).sort()).toEqual(['guillotine-defense', 'rnc-defense', 'triangle-defense-posture']);
    expect(r.note).toMatch(/no separate defense/i);
    expect(r.note).toMatch(/cross collar choke/i);
    expect(r.note).toMatch(/tap/i);
  });

  it('getting smashed: the plans for being underneath', () => {
    const r = ask('getting smashed');
    expect(hrefs(r)).toEqual(expect.arrayContaining(['/train/wrong/under-heavier', '/train/wrong/stuck-side-control']));
    expect(ids(r)).toContain('guard-recovery-frames');
    expect(notTheirs(r)).toEqual([]);
  });

  it('how do I sweep: every sweep and only sweeps, with the plan for stalled sweeps', () => {
    const r = ask('how do I sweep');
    expect(ids(r).sort()).toEqual(TECHNIQUES.filter((t) => t.category === 'sweep').map((t) => t.id).sort());
    expect(hrefs(r)).toContain('/train/wrong/unfinished-sweeps');
  });

  it('what should I drill: the screens that answer it, and the solo drills', () => {
    const r = ask('what should I drill');
    expect(hrefs(r)).toEqual(['/train/next', '/train/wrong', '/learn/curriculum']);
    expect(ids(r)).toContain('hip-escape');
    expect(all(r, (t) => t.tags.includes('solo-drill'))).toEqual([]);
  });

  it('belt requirements: the study plan, no techniques, and no promise of a rank', () => {
    const r = ask('belt requirements');
    expect(ids(r)).toEqual([]);
    expect(hrefs(r)).toEqual(['/learn/curriculum']);
    expect(r.note).toMatch(/instructor/i);
    expect(ask('blue belt requirements').links[0].to).toBe('/learn/curriculum?stage=adult:blue:0');
  });

  it('side controll: read as side control, and says so', () => {
    const r = ask('side controll');
    expect(r.readAs).toBe('side control');
    expect(ids(r)).toEqual(ids(ask('side control')));
    expect(ids(r)[0]).toBe('side-control-position');
  });
});

describe('more everyday questions', () => {
  it('back control: escaping it is not the plan for keeping it', () => {
    const out = ask('how do I escape back control');
    expect(ids(out)).toEqual(expect.arrayContaining(['back-escape', 'rnc-defense']));
    expect(notTheirs(out)).toEqual([]);
    expect(hrefs(out)).toEqual(['/learn/positions/back-control?side=bottom']);
    expect(hrefs(ask('i keep losing back control'))).toEqual(['/train/wrong/losing-back-control', '/learn/positions/back-control?side=top']);
    expect(ids(ask('how do I take the back'))).toEqual(expect.arrayContaining(['mount-to-back-take', 'back-take-from-turtle', 'arm-drag-to-back']));
  });

  it('passing, escaping a submission, doing one, and getting somewhere', () => {
    const pass = ask('how do I pass guard');
    expect(all(pass, (t) => t.category === 'pass')).toEqual([]);
    expect(pass.techniques.length).toBeGreaterThan(3);
    expect(ids(ask('how to defend an armbar')).sort()).toEqual(['armbar-defense-stack', 'armbar-escape-bottom']);
    expect(ids(ask('how to escape a triangle'))).toEqual(['triangle-defense-posture']);
    expect(ids(ask('how do I do a kimura'))).toEqual(expect.arrayContaining(['kimura-from-closed-guard', 'kimura-from-side-control']));
    expect(all(ask('how do I submit from mount'), (t) => t.category === 'submission' && t.position === 'mount')).toEqual([]);
    expect(ids(ask('how to get to mount'))).toContain('side-control-to-mount');
    expect(ids(ask('how do I get out of closed guard'))).toContain('closed-guard-opening-kneeling');
    expect(ids(ask('stuck in turtle'))).toContain('turtle-escape');
    expect(ids(ask('how do I take someone down'))).toContain('double-leg-takedown');
    expect(ids(ask('escape knee on belly'))).toContain('knee-on-belly-escape');
    expect(ids(ask('leg lock defence'))).toContain('leg-entanglement-escape');
    expect(hrefs(ask('cant get my grips'))).toContain('/train/wrong/no-grips');
    expect(hrefs(ask('bigger guy keeps crushing me'))).toContain('/train/wrong/under-heavier');
    expect(hrefs(ask('I lose position when I try submissions'))).toContain('/train/wrong/lost-position-attacking');
    expect(hrefs(ask('how do I hold side control'))).toEqual(['/learn/positions/side-control?side=top']);
    expect(hrefs(ask('what do I do in half guard'))).toEqual(['/learn/positions/half-guard?side=bottom', '/learn/positions/half-guard?side=top']);
  });

  it('never answers someone being caught with the attack', () => {
    for (const q of ['how do i stop getting submitted', 'help I keep getting tapped', 'how to not get armbarred', 'getting triangled a lot', 'how to avoid getting guillotined']) {
      expect(ids(ask(q)).length, q).toBeGreaterThan(0);
      expect(all(ask(q), (t) => t.category !== 'submission'), q).toEqual([]);
    }
    for (const q of ['how to stop guard passes', 'how do I get my guard back']) {
      expect(all(ask(q), (t) => t.category !== 'pass'), q).toEqual([]);
      expect(hrefs(ask(q)), q).toContain('/train/wrong/guard-passed');
    }
    expect(ids(ask('how to finish the triangle'))).toEqual(['triangle-choke', 'arm-triangle-choke', 'mounted-triangle', 'triangle-from-side-control']);
  });

  it('knows which side you are on when someone has your back', () => {
    for (const q of ['what do i do when someone has my back', 'they got my back']) {
      expect(ids(ask(q)), q).toContain('back-escape');
      expect(hrefs(ask(q)), q).toEqual(['/learn/positions/back-control?side=bottom']);
    }
  });

  it('breaking a closed guard is the top player’s job', () => {
    for (const q of ['how to break closed guard', 'how do i open their closed guard', 'how to pass closed guard']) {
      expect(ids(ask(q)), q).toContain('closed-guard-opening-kneeling');
      expect(ids(ask(q)), q).not.toContain('armbar-from-closed-guard');
      expect(hrefs(ask(q)), q).toContain('/learn/positions/closed-guard?side=top');
    }
  });

  it('asking where to start gets the study plan, not an empty page', () => {
    for (const q of ['i am new what should i learn', 'where do i start', 'what should I learn first']) {
      expect(hrefs(ask(q)), q).toEqual(['/learn/curriculum', '/learn/positions']);
    }
  });

  it('asking whether you may use a lock is a rules question', () => {
    for (const q of ['can i heel hook at blue belt', 'can i knee bar in competition']) expect(hrefs(ask(q)), q).toEqual(['/compete/rules']);
  });

  it('keeps a near miss on the right position', () => {
    for (const q of ['escaping side control', 'side control defense', 'how do I recover guard from side control']) {
      expect(ids(ask(q))[0], q).toBe('side-control-guard-recovery');
    }
    expect(hrefs(ask('how do I get out from under someone'))).toContain('/train/wrong/under-heavier');
    expect(all(ask('best sweeps from half guard'), (t) => t.category === 'sweep' && t.position === 'half-guard')).toEqual([]);
    expect(ids(ask('how to stand up'))[0]).toBe('technical-stand-up');
    expect(ids(ask('sidecontrol'))).toEqual(ids(ask('side control')));
    expect(ids(ask('leg locks'))).toEqual(expect.arrayContaining(['straight-ankle-lock', 'kneebar', 'leg-entanglement-escape']));
    expect(hrefs(ask('how do I get my guard back'))).toContain('/train/wrong/guard-passed');
    expect(all(ask('guard passing'), (t) => t.category === 'pass')).toEqual([]);
    expect(hrefs(ask('competition rules'))).toEqual(['/compete/rules']);
    expect(ask('drills for beginners').readAs).toBeUndefined();
  });

  it('gives no technique for pain, a move the library lacks, or a belt knot', () => {
    for (const q of ['my knee hurts', 'how to tie my belt']) {
      const r = ask(q);
      expect([ids(r), hrefs(r)], q).toEqual([[], []]);
      expect(r.note, q).toMatch(/nothing on/i);
    }
    for (const q of ['gogoplata', 'twister', 'how do I twister']) expect(ids(ask(q)), q).toEqual([]);
    for (const q of ['how do I delete my data', 'my cardio is bad']) expect([ids(ask(q)), ask(q).readAs], q).toEqual([[], undefined]);
    expect(hrefs(ask('how to stop getting swept'))).toEqual(['/learn/positions']);
    expect(ids(ask('how to stop getting swept'))).toEqual([]);
    expect(hrefs(ask('are heel hooks legal'))).toEqual(['/compete/rules']);
  });

  it('says plainly when there is nothing', () => {
    for (const q of ['how do I fix my taxes', 'zzzz-not-a-technique', 'qwertyuiop']) {
      const r = ask(q);
      expect(ids(r), q).toEqual([]);
      expect(r.note, q).toBeUndefined();
      expect(r.links, q).toEqual([]);
    }
  });

  it('reads small typos', () => {
    expect(ids(ask('armbr'))[0]).toBe(ids(ask('armbar'))[0]);
    expect(ids(ask('trinagle'))[0]).toBe('triangle-choke');
    expect(ids(ask('kimora'))).toEqual(ids(ask('kimura')));
    expect(ask('how to excape mount').links.map((l) => l.to)).toContain('/learn/positions/mount?side=bottom');
    expect(ask('gaurd').readAs).toBe('guard');
    expect(searchTechniques({ q: 'side controll' }).map((t) => t.id)).toEqual(searchTechniques({ q: 'side control' }).map((t) => t.id));
  });

  it('does not “correct” a word that is still being typed', () => {
    for (const q of ['side contr', 'armb', 'kimur', 'omopla', 'how do I sw']) expect(ask(q).readAs, q).toBeUndefined();
  });
});

describe('an ordinary search stays as it was', () => {
  it('a name or another name gives the plain ranked list and nothing else', () => {
    for (const t of TECHNIQUES) for (const q of [t.name, ...(t.aka ?? [])]) {
      const r = ask(q);
      expect(ids(r), q).toEqual(searchTechniques({ q }).map((x) => x.id));
      expect([r.note, r.readAs, r.links.length], q).toEqual([undefined, undefined, 0]);
    }
  });

  it('a name still being typed ranks as it always did', () => {
    for (const t of TECHNIQUES) for (const name of [t.name, ...(t.aka ?? [])]) for (let i = 3; i < name.length; i++) {
      const q = name.slice(0, i);
      const r = ask(q);
      // a question in the middle of a name ("how…") is answered as a question
      if (r.note) continue;
      expect(ids(r), q).toEqual(searchTechniques({ q }).map((x) => x.id));
    }
  });

  it('no words gives the whole library', () => {
    expect(librarySearch({ q: '' }, adult).techniques).toHaveLength(TECHNIQUES.length);
  });

  it('keeps the filters', () => {
    const r = librarySearch({ q: 'how do I get out of side control', category: 'movement' }, adult);
    expect(r.techniques.length).toBeGreaterThan(0);
    expect(all(r, (t) => t.category === 'movement')).toEqual([]);
    expect(librarySearch({ q: 'how to escape mount', category: 'sweep' }, adult).techniques).toEqual([]);
  });
});

describe('honest routing', () => {
  const everyAnswer = () => QUESTIONS.map((q) => ask(q));

  it('links only to screens that exist', () => {
    const problems = new Set<string>(PROBLEM_IDS);
    const stages = new Set(CURRICULUM.map((s) => s.id));
    const positions = new Set<string>(EXPLORER_POSITIONS.map((p) => p.id));
    for (const to of everyAnswer().flatMap(hrefs)) {
      const [path, qs] = to.split('?');
      const [, a, b, c] = path.split('/');
      if (['/train/next', '/train/wrong', '/learn/positions', '/compete/rules'].includes(path)) continue;
      if (a === 'train' && b === 'wrong') { expect(problems.has(c), to).toBe(true); continue; }
      if (path === '/learn/curriculum') { if (qs) expect(stages.has(qs.replace('stage=', '')), to).toBe(true); continue; }
      expect([a, b], to).toEqual(['learn', 'positions']);
      expect(positions.has(c), to).toBe(true);
      expect(['side=top', 'side=bottom'], to).toContain(qs);
    }
  });

  it('points a youth belt only at what may be suggested to them', () => {
    for (const belt of ['white', 'grey', 'yellow', 'orange', 'green'] as YouthBelt[]) {
      const rank = { system: 'youth' as const, belt };
      const gate = suggestGate(rank, CURRICULUM);
      for (const q of QUESTIONS.filter((x) => x !== 'how do I do a kimura')) {
        const r = ask(q, rank);
        // an ordinary search hides nothing: a coach may teach something else
        if (!r.note || /^(Matches for|Nothing matches)/.test(r.note)) continue;
        expect(all(r, gate), `${belt}: ${q}`).toEqual([]);
        expect(hrefs(r).join(' '), `${belt}: ${q}`).not.toContain('leg-entanglement');
      }
      expect(ask('belt requirements', rank).links[0].to).toContain('/learn/curriculum');
    }
  });

  it('every listed record exists and is listed once', () => {
    for (const r of everyAnswer()) {
      for (const id of ids(r)) expect(byId(id), id).toBeDefined();
      expect(new Set(ids(r)).size).toBe(ids(r).length);
    }
  });

  it('stays far under 100 ms for every keystroke', () => {
    let worst = 0;
    for (const q of QUESTIONS) for (let i = 1; i <= q.length; i++) {
      const at = performance.now();
      ask(q.slice(0, i));
      worst = Math.max(worst, performance.now() - at);
    }
    expect(worst).toBeLessThan(100);
  });
});
