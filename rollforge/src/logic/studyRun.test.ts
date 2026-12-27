import { describe, expect, it } from 'vitest';
import type { QuizQuestion } from './quiz';
import { RUN_MAX_AGE_MS, answerQuiz, gradeCard, isLive, nextQuestion, reviewCard, showAnswer, startQuiz, startReview, type QuizRun } from './studyRun';

const q = (techniqueId: string, answerIndex = 0) => ({ techniqueId, answerIndex, options: ['a', 'b', 'c', 'd'], prompt: '?', explain: '', kind: 'identify' }) as unknown as QuizQuestion;

describe('review run', () => {
  it('grades a card once, however fast the button is tapped', () => {
    const shown = showAnswer(startReview(['a', 'b'], 0), 1);
    const once = gradeCard(shown, 'a', 'good', 2)!;
    expect(once).toMatchObject({ i: 1, done: 1, good: 1, shown: false });
    expect(gradeCard(once, 'a', 'good', 3)).toBeNull(); // the second tap of a double tap
    expect(gradeCard(once, 'b', 'good', 3)).toBeNull(); // b has not been looked at yet
  });

  it('is plain data, so leaving for a technique record and coming back changes nothing', () => {
    const run = gradeCard(showAnswer(startReview(['a', 'b', 'c'], 0), 1), 'a', 'again', 2)!;
    const back = JSON.parse(JSON.stringify(run)) as typeof run;
    expect(reviewCard(back)).toBe('b');
    expect(back.done).toBe(1);
    expect(isLive(back, 60_000)).toBe(true);
    expect(isLive(back, RUN_MAX_AGE_MS + 10)).toBe(false);
  });
});

describe('quiz run', () => {
  const play = (qs: QuizQuestion[], picks: number[], tracked: string[]) => {
    let run: QuizRun = startQuiz(qs, tracked, 0);
    const grades: string[] = [];
    for (const k of picks) { const r = answerQuiz(run, k, 1)!; if (r.grade) grades.push(`${r.grade.techniqueId}:${r.grade.grade}`); run = nextQuestion(r.run, 1); }
    return { run, grades };
  };

  it('moves a technique once per quiz, by the first answer', () => {
    const { run, grades } = play([q('a'), q('a'), q('b'), q('a')], [0, 0, 1, 2], ['a', 'b']);
    expect(grades).toEqual(['a:good', 'b:again']);
    expect(run.graded).toEqual({ a: 'good', b: 'again' });
    expect(run.picks).toEqual([0, 0, 1, 2]); // every answer still counts for the score
  });

  it('leaves untracked techniques alone and ignores a second tap', () => {
    const run = startQuiz([q('a')], [], 0);
    const first = answerQuiz(run, 1, 1)!;
    expect(first.grade).toBeUndefined();
    expect(answerQuiz(first.run, 0, 2)).toBeNull();
  });

  it('does not skip a question that has not been answered', () => {
    const run = startQuiz([q('a'), q('b')], [], 0);
    expect(nextQuestion(run, 1).i).toBe(0);
  });
});
