// Icons used only by the game plan screens. Same style as src/ui/icons.tsx (24 px grid, 1.75 stroke, square caps).
import type { ReactNode, SVGProps } from 'react';

type P = SVGProps<SVGSVGElement> & { size?: number };
const base = (children: ReactNode) =>
  function Icon({ size = 24, ...p }: P) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true" {...p}>
        {children}
      </svg>
    );
  };

export const IMinus = base(<path d="M5 12h14" />);
/** two boxes joined by a line */
export const IConnect = base(<><rect x="3" y="3.5" width="7" height="6" /><rect x="14" y="14.5" width="7" height="6" /><path d="M6.5 9.5v5h11" /></>);
/** fit everything in view */
export const IFit = base(<><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" /><rect x="9" y="9.5" width="6" height="5" /></>);
/** fold a branch away */
export const IFold = base(<><rect x="4" y="4" width="16" height="16" /><path d="M8.5 12h7" /></>);
export const IUnfold = base(<><rect x="4" y="4" width="16" height="16" /><path d="M8.5 12h7M12 8.5v7" /></>);
export const IMap = base(<><rect x="3.5" y="5" width="17" height="14" /><rect x="7" y="8.5" width="6" height="5" /></>);
export const ISwap = base(<><path d="M4 8h14l-3.5-3.5" /><path d="M20 16H6l3.5 3.5" /></>);
export const ILink = base(<><path d="M10 14 14 10" /><path d="M8.5 11.5 6 14a3.5 3.5 0 0 0 5 5l2.5-2.5" /><path d="M15.5 12.5 18 10a3.5 3.5 0 0 0-5-5l-2.5 2.5" /></>);
export const IRight = base(<><path d="M4 12h15" /><path d="m13.5 6.5 5.5 5.5-5.5 5.5" /></>);
export const IDownArrow = base(<><path d="M12 4v15" /><path d="m6.5 13.5 5.5 5.5 5.5-5.5" /></>);
/** lines of text, indented: the plan as an outline */
export const IList = base(<><path d="M4 6h16M8 12h12M8 18h12" /><path d="M4 12h.5M4 18h.5" /></>);
