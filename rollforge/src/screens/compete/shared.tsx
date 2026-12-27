// Pieces shared by the competition screens: local icons, provenance labels, loading wrapper, kv keys.
import type { ReactNode, SVGProps } from 'react';
import { StaleWriteError, db, localIso, putIfUnchanged, saveErrorText, useLive } from '../../data/db';
import type { MatchRecord, Tournament } from '../../data/types';
import { href } from '../../app/router';
import { RULES_ACCESSED_ON, type Ruleset } from '../../data/rulesets';
import { IBack } from '../../ui/icons';
import { fmtDate } from '../../ui/kit';

// ------------------------------------------------------------------------------------------------
// Icons local to this folder, drawn to the same rules as src/ui/icons.tsx (24 px grid, 1.75 stroke, square caps).

type P = SVGProps<SVGSVGElement> & { size?: number };
const base = (children: ReactNode) =>
  function Icon({ size = 24, ...p }: P) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true" {...p}>
        {children}
      </svg>
    );
  };
export const IScoreboard = base(<><rect x="3" y="5" width="18" height="14" /><path d="M12 5v14" /><path d="M6.5 10v4M15.5 10h3v2h-3v2h3" /></>);
export const IRuleBook = base(<><path d="M5 3.5h12.5V18H6.5A1.5 1.5 0 0 0 5 19.5z" /><path d="M5 19.5A1.5 1.5 0 0 0 6.5 21h11" /><path d="M9 8h5M9 11.5h5" /></>);
export const ISound = base(<><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" /><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" /></>);
export const IMute = base(<><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" /><path d="m15.5 9.5 5 5M20.5 9.5l-5 5" /></>);
export const IVibrate = base(<><rect x="8" y="4" width="8" height="16" /><path d="M4.5 8.5v7M19.5 8.5v7M2 10.5v3M22 10.5v3" /></>);
export const IExternal = base(<><path d="M13.5 4.5H19.5V10.5" /><path d="M19 5 10.5 13.5" /><path d="M17 14v5.5H4.5V7H10" /></>);
export const IScreen = base(<><rect x="7" y="2.5" width="10" height="19" /><path d="M10.5 18.5h3" /></>);

// ------------------------------------------------------------------------------------------------
// Storage keys in the kv table (kv rows travel in backups)

export const KV = {
  /** prep checklist of one tournament */
  checklist: (tournamentId: string) => `compete.checklist.${tournamentId}`,
  /** last used round-timer preset and options */
  timer: 'compete.timer',
  /** last used simulator ruleset and match length */
  simSetup: 'compete.sim.setup',
  /** saved simulator runs ("practice notes"); never counted in the competition record */
  simNotes: 'compete.sim.notes',
} as const;

// ------------------------------------------------------------------------------------------------
// Loading / error wrapper around a live query

export type Loaded<T> = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ready'; data: T };

/** Live query that reports failure instead of leaving the screen on its loader forever. */
export function useLoad<T>(query: () => Promise<T>, deps: unknown[]): Loaded<T> {
  return useLive<Loaded<T>>(
    async () => {
      try {
        return { state: 'ready', data: await query() };
      } catch (e) {
        console.error('[compete]', e);
        return { state: 'error', message: 'Reading from this device failed. Nothing was changed. Reload the app and try again.' };
      }
    },
    deps,
    { state: 'loading' },
  );
}

// ------------------------------------------------------------------------------------------------
// Saving a form that was opened on a stored row

/**
 * Write the row unless it changed since `opened.current` was read, for example in another tab. In that case nothing is
 * written, `opened` moves on to the version stored now, and the message says what a second Save will do.
 * Returns null when saved, otherwise the message to show.
 */
export async function saveRow(table: 'tournaments' | 'matches', next: Tournament | MatchRecord, opened: { current: Tournament | MatchRecord | undefined }): Promise<string | null> {
  try {
    // the stamp lets a merge keep the later of two versions
    await putIfUnchanged<Tournament | MatchRecord>(db.table(table), Object.assign({ ...next }, { updatedAt: localIso() }), opened.current);
    return null;
  } catch (e) {
    if (!(e instanceof StaleWriteError)) { console.error('[compete]', e); return saveErrorText(e); }
    opened.current = await db.table(table).get(next.id).catch(() => undefined);
    return `Not saved. ${e.message} ${e.reason === 'deleted' ? 'Save again to bring it back as shown here.' : 'Save again to replace that change with what is shown here, or cancel to keep it.'}`;
  }
}

// ------------------------------------------------------------------------------------------------
// Small shared UI

export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return <a className="linkish row cp-back" href={href(to)} data-back><IBack size={16} />{children}</a>;
}

/** The wording is fixed by the product brief; the choice between the two comes only from the data's `verified` flag. */
export function verificationText(ruleset: Pick<Ruleset, 'verified'>): string {
  return ruleset.verified
    ? `Verified against the official rule book on ${fmtDate(RULES_ACCESSED_ON, { year: 'numeric', month: 'short', day: 'numeric' })}`
    : 'Unverified — confirm with the organiser';
}

export function VerifiedTag({ ruleset }: { ruleset: Pick<Ruleset, 'verified'> }) {
  return ruleset.verified ? <span className="tag ok">Verified</span> : <span className="tag draft">Unverified</span>;
}

/** One provenance line: verification status in words, plus the link to the organiser's document. */
export function Provenance({ ruleset, compact }: { ruleset: Ruleset; compact?: boolean }) {
  return (
    <div className={`cp-prov${compact ? ' compact' : ''}`}>
      <VerifiedTag ruleset={ruleset} />
      <span className="tiny dim grow">{verificationText(ruleset)}</span>
      <a className="cp-src" href={ruleset.sourceUrl} target="_blank" rel="noopener noreferrer">Source<IExternal size={14} /></a>
    </div>
  );
}

/** Shown on every screen that displays rules. */
export function AuthorityNote() {
  return (
    <div className="note">
      <div>
        <b>The organiser's current rule book is the authority.</b> This is a study aid. Rules change between editions and events add their own; read the organiser's document before you compete.
      </div>
    </div>
  );
}

export const fullDate = (iso: string) => fmtDate(iso, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

/** "International Brazilian Jiu-Jitsu Federation (IBJJF)" → "IBJJF"; other names lose their bracketed gloss. */
export function shortName(name: string): string {
  const m = /\(([A-Z]{2,8})\)/.exec(name);
  return m ? m[1] : name.replace(/\s*\([^)]*\)/g, '').trim();
}
