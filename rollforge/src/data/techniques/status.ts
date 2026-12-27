// The one place that decides which content state a record shows. Pure, so screens, tests and scripts agree.
//
// Nothing here is a judgement of the user, and only a named instructor's review can produce "Instructor verified".
import type { ContentStatusLabel, Technique, TechniqueSource } from '../types';

/** What the caller knows about the record's 3D animation. 'checked' means it passed the project's animation checks. */
export type DemoCheckStatus = 'none' | 'draft' | 'checked';

export interface ContentStatus {
  label: ContentStatusLabel;
  /** tag tone in src/ui/kit: ok (green), info (blue), warn (amber), red */
  tone: 'ok' | 'info' | 'warn' | 'red';
  /** one or two plain sentences for the reader */
  explanation: string;
}

type StatusFields = Pick<Technique, 'reviewStatus' | 'reviewedBy' | 'researchChecked' | 'needsInstructor' | 'sources'>;

/** A source counts only when it says who, where, when and what it backs. */
export const isCompleteSource = (s: TechniqueSource): boolean =>
  Boolean(s.title && s.url && s.kind && s.supports && /^\d{4}-\d{2}-\d{2}$/.test(s.accessed ?? ''));

/** True when the record carries a check date and every listed source is complete. */
export const isResearchChecked = (r: Pick<Technique, 'researchChecked' | 'sources'>): boolean =>
  /^\d{4}-\d{2}-\d{2}$/.test(r.researchChecked ?? '') && Boolean(r.sources?.length) && r.sources!.every(isCompleteSource);

/**
 * Priority: a real instructor's review, then a flagged doubt, then what has been checked, then draft. A doubt outranks
 * a good animation, because an animation can be smooth and still show the wrong detail.
 */
export function contentStatus(record: StatusFields, demoStatus: DemoCheckStatus = 'none'): ContentStatus {
  if (record.reviewStatus === 'instructor-reviewed' && record.reviewedBy?.trim()) {
    return { label: 'Instructor verified', tone: 'ok', explanation: `Reviewed by ${record.reviewedBy.trim()}, a qualified instructor.` };
  }
  if (record.needsInstructor) {
    return {
      label: 'Instructor review required',
      tone: 'red',
      explanation: `${record.needsInstructor} Ask your coach before you rely on this page.`,
    };
  }
  const researched = isResearchChecked(record);
  if (demoStatus === 'checked') {
    return {
      label: 'Animation checked',
      tone: 'info',
      explanation:
        'The 3D animation passed our automatic checks and a visual check. ' +
        (researched
          ? `The text was compared with the sources listed on ${record.researchChecked}. `
          : 'The text has not been compared with outside sources. ') +
        'No instructor has reviewed it yet.',
    };
  }
  if (researched) {
    return {
      label: 'Research checked',
      tone: 'info',
      explanation: `We compared this text with the sources listed on ${record.researchChecked}. No instructor has reviewed it yet.`,
    };
  }
  return {
    label: 'Draft',
    tone: 'warn',
    explanation: record.sources?.length
      ? 'Written by the development team. The sources listed back only part of it, and no instructor has reviewed it yet.'
      : 'Written by the development team from general knowledge. It has not been compared with outside sources or reviewed by an instructor.',
  };
}
