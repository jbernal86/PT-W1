import { describe, expect, it } from 'vitest';
import { coachBrief, coachInput, OVERALL_ASK } from './coachBrief';
import { blankSession } from '../data/actions';
import { defaultProfile } from '../data/db';
import { TECHNIQUES } from '../data/techniques';

const now = new Date(2026, 11, 30, 9, 0);
const profile = { ...defaultProfile(), name: 'Private Name', academy: 'Secret Gym', createdAt: '2026-12-20T10:00:00' };
const session = blankSession({
  date: '2026-12-28T19:00:00', rounds: 4, notes: 'private note text', instructor: 'Professor X', tags: ['hidden-tag'],
  techniques: [{ techniqueId: 'scissor-sweep', outcome: 'got-caught' }], positionOutcomes: [{ position: 'mount', outcome: 'stuck' }], next: 'frames',
});
const brief = coachBrief({ profile, sessions: [session], daysOff: [{ id: '2026-12-29', reason: 'hurt', updatedAt: '2026-12-29T08:00:00' }], techniques: TECHNIQUES, with3d: new Set(['scissor-sweep']), now });

describe('what the coach is sent', () => {
  it('holds the training, the days off and the moves', () => {
    expect(brief).toContain('TODAY: 2026-12-30');
    expect(brief).toContain('Last session 2 days ago');
    expect(brief).toContain('did not train: 12-29 hurt');
    expect(brief).toContain('stuck in: Mount');
    expect(brief).toContain('wants to work on: frames');
    expect(brief).toMatch(/Scissor sweep\*/i);
    for (const t of TECHNIQUES) expect(brief, t.id).toContain(t.name);
  });

  it('leaves out the name, academy, instructor, notes and tags', () => {
    for (const secret of ['Private Name', 'Secret Gym', 'Professor X', 'private note text', 'hidden-tag']) expect(brief).not.toContain(secret);
  });

  it('puts the rules and the log on the first turn only', () => {
    const turns = coachInput(brief, [{ role: 'user', content: OVERALL_ASK }, { role: 'assistant', content: 'ok' }, { role: 'user', content: 'and next week?' }]);
    expect(turns[0].content).toContain('Never say or suggest whether they are ready');
    expect(turns[0].content).toContain(brief);
    expect(turns[2]).toEqual({ role: 'user', content: 'and next week?' });
  });

  it('gives the coach no attacks for a youth belt beyond their study plan, and says so in its rules', () => {
    const youth = { ...profile, rank: { ...profile.rank, system: 'youth' as const, belt: 'grey' as const } };
    const list = coachBrief({ profile: youth, sessions: [], daysOff: [], techniques: TECHNIQUES, with3d: new Set(), now }).split('MOVES IN THE APP')[1];
    for (const id of ['toe-hold', 'bicep-slicer', 'calf-slicer', 'kneebar', 'guillotine-choke']) {
      const { name } = TECHNIQUES.find((t) => t.id === id)!;
      expect(brief, id).toContain(`${name} (submission)`);
      expect(list, id).not.toContain(`${name} (submission)`);
    }
    expect(list).toMatch(/Mount/);
    const turn = coachInput('log', [{ role: 'user', content: 'hi' }])[0].content;
    expect(turn).toMatch(/youth belt/);
    expect(turn).toMatch(/Never coach a submission/);
    expect(turn).toMatch(/Never explain how to finish a heel hook/);
    expect(turn).toMatch(/stop training and see a doctor today/);
    expect(turn).not.toMatch(/draft/i);
  });

  it('gives the coach the rule book limits, so it never has to guess what is legal', () => {
    const notes = brief.split('IBJJF NOTES')[1];
    const line = notes.split('\n').find((l) => l.includes('straight foot lock is illegal'))!;
    expect(line).toMatch(/Straight Ankle Lock/i);
    expect(line).toMatch(/white belts/);
  });

  it('carries the focus the rest of the app shows', () => {
    const with_ = coachBrief({ profile, sessions: [], daysOff: [], techniques: TECHNIQUES, with3d: new Set(), now, focus: { title: 'Work on: getting mounted', why: 'Start there.' } });
    expect(with_).toContain("THE APP'S FOCUS FOR TODAY: Work on: getting mounted. Start there.");
  });

  it('copes with an empty log', () => {
    const empty = coachBrief({ profile, sessions: [], daysOff: [], techniques: TECHNIQUES, with3d: new Set(), now });
    expect(empty).toContain('No session logged yet');
    expect(empty).toContain('- none');
  });
});
