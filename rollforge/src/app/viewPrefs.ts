// How the 3D player behaves on this device: not training data, so it lives in localStorage beside the drafts.
// Nothing here throws; a blocked store only means the defaults are used.

export const VIEW_PREFS_KEY = 'rollforge:view';

export interface ViewPrefs {
  /** the camera follows the movement from step to step */
  follow: boolean;
  /** whichever athlete stands in front of the detail is faded */
  cutaway: boolean;
}

export const DEFAULT_VIEW_PREFS: ViewPrefs = { follow: true, cutaway: false };

export function loadViewPrefs(): ViewPrefs {
  try {
    const v = JSON.parse(localStorage.getItem(VIEW_PREFS_KEY) ?? 'null') as Partial<ViewPrefs> | null;
    return {
      follow: typeof v?.follow === 'boolean' ? v.follow : DEFAULT_VIEW_PREFS.follow,
      cutaway: typeof v?.cutaway === 'boolean' ? v.cutaway : DEFAULT_VIEW_PREFS.cutaway,
    };
  } catch { return DEFAULT_VIEW_PREFS; }
}

export function saveViewPrefs(p: ViewPrefs): void {
  try { localStorage.setItem(VIEW_PREFS_KEY, JSON.stringify(p)); } catch { /* blocked or full */ }
}
