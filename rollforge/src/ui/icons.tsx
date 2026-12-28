// ROLLFORGE icon set — original 24 px line icons. Square caps and mitred joins to match the machined look.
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

export const IHome = base(<><path d="M3 11.5 12 4l9 7.5" /><path d="M5.5 10v10h13V10" /><path d="M10 20v-6h4v6" /></>);
export const ILearn = base(<><path d="M4 5h6.5a1.5 1.5 0 0 1 1.5 1.5V20a1.5 1.5 0 0 0-1.5-1.5H4z" /><path d="M20 5h-6.5A1.5 1.5 0 0 0 12 6.5V20a1.5 1.5 0 0 1 1.5-1.5H20z" /></>);
export const ILab = base(<><path d="M12 2.8 20 7.4v9.2l-8 4.6-8-4.6V7.4z" /><path d="M4 7.4 12 12l8-4.6" /><path d="M12 12v9.2" /></>);
export const ITrain = base(<><rect x="3.5" y="5" width="17" height="15" /><path d="M3.5 9.5h17" /><path d="M8 3v4M16 3v4" /><path d="M12 12v5M9.5 14.5h5" /></>);
export const IProgress = base(<><path d="M4 20V14M9.33 20V10M14.67 20V6M20 20V3" /></>);
export const IPlus = base(<path d="M12 5v14M5 12h14" />);
export const IClose = base(<path d="M6 6l12 12M18 6 6 18" />);
export const IChevron = base(<path d="m9 5 7 7-7 7" />);
export const IBack = base(<path d="M15 5 8 12l7 7" />);
export const IDown = base(<path d="m5 9 7 7 7-7" />);
export const ICheck = base(<path d="m4.5 12.5 5 5L19.5 7" />);
export const ISearch = base(<><circle cx="10.5" cy="10.5" r="6" /><path d="m15 15 5.5 5.5" /></>);
/** an eight-tooth cog: the teeth join the wheel, so it cannot be taken for a sun */
export const IGear = base(<><path d="M10.4 5.3L10.6 2.7L13.4 2.7L13.6 5.3L15.7 6.1L17.6 4.4L19.6 6.4L17.9 8.3L18.7 10.4L21.3 10.6L21.3 13.4L18.7 13.6L17.9 15.7L19.6 17.6L17.6 19.6L15.7 17.9L13.6 18.7L13.4 21.3L10.6 21.3L10.4 18.7L8.3 17.9L6.4 19.6L4.4 17.6L6.1 15.7L5.3 13.6L2.7 13.4L2.7 10.6L5.3 10.4L6.1 8.3L4.4 6.4L6.4 4.4L8.3 6.1z" strokeWidth={1.6} /><circle cx="12" cy="12" r="2.9" /></>);
export const IPlay = base(<path d="M7 4.5v15l12-7.5z" fill="currentColor" stroke="none" />);
export const IPause = base(<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor" stroke="none" />);
export const IStepF = base(<><path d="M5 5.5v13l9-6.5z" fill="currentColor" stroke="none" /><path d="M17.5 5v14" /></>);
export const IStepB = base(<><path d="M19 5.5v13l-9-6.5z" fill="currentColor" stroke="none" /><path d="M6.5 5v14" /></>);
export const IReplay = base(<><path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5" /><path d="M4 4v4.5h4.5" /></>);
export const ILoop = base(<><path d="M4 12V9h13l-2.5-2.5M20 12v3H7l2.5 2.5" /></>);
export const IMirror = base(<><path d="M12 3v18" strokeDasharray="2 3" /><path d="M9 7 4 12l5 5zM15 7l5 5-5 5z" /></>);
export const IEye = base(<><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="2.5" /></>);
export const ICamera = base(<><path d="M3.5 7.5h4l1.5-2h6l1.5 2h4v11h-17z" /><circle cx="12" cy="13" r="3.2" /></>);
export const IArrow = base(<><path d="M4 12h15" /><path d="m13.5 6.5 5.5 5.5-5.5 5.5" /></>);
export const ITimer = base(<><circle cx="12" cy="13.5" r="7.5" /><path d="M12 9.5v4l2.5 2M9.5 3h5" /></>);
export const IFlag = base(<><path d="M5 21V4" /><path d="M5 4.5h13l-3 4 3 4H5" /></>);
export const ITree = base(<><rect x="9" y="3" width="6" height="4.5" /><rect x="3" y="16.5" width="6" height="4.5" /><rect x="15" y="16.5" width="6" height="4.5" /><path d="M12 7.5V12M6 16.5V12h12v4.5" /></>);
export const IUndo = base(<><path d="M8 5 4 9l4 4" /><path d="M4 9h10a5 5 0 0 1 0 10h-3" /></>);
export const IRedo = base(<><path d="m16 5 4 4-4 4" /><path d="M20 9H10a5 5 0 0 0 0 10h3" /></>);
export const IDownload = base(<><path d="M12 4v11" /><path d="m7 10.5 5 5 5-5" /><path d="M4.5 20h15" /></>);
export const IUpload = base(<><path d="M12 16V5" /><path d="m7 9.5 5-5 5 5" /><path d="M4.5 20h15" /></>);
export const ITrash = base(<><path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13" /></>);
export const IEdit = base(<><path d="M4 20h4L19.5 8.5l-4-4L4 16z" /><path d="m13.5 6.5 4 4" /></>);
export const IStar = base(<path d="m12 3.5 2.6 5.6 6.1.7-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6-4.5-4.2 6.1-.7z" />);
export const IBookmark = base(<path d="M6.5 3.5h11V21L12 16.5 6.5 21z" />);
export const IInfo = base(<><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5.5M12 7.5v.5" /></>);
export const IWarn = base(<><path d="M12 3.5 21.5 20h-19z" /><path d="M12 10v4.5M12 17v.5" /></>);
export const IFull = base(<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" />);
export const ILayers = base(<><path d="m12 3.5 9 5-9 5-9-5z" /><path d="m3 13 9 5 9-5" /></>);
export const IBolt = base(<path d="M13.5 2.5 5 13.5h6l-1 8L19 10h-6.5z" />);
export const ITarget = base(<><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="3" /><path d="M12 1.5v4M12 18.5v4M1.5 12h4M18.5 12h4" /></>);
export const IMic = base(<><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" /></>);
export const IShield = base(<path d="M12 3 4.5 6v6c0 4.5 3.2 7.6 7.5 9 4.3-1.4 7.5-4.5 7.5-9V6z" />);
export const IUser = base(<><circle cx="12" cy="8" r="4" /><path d="M4 21c.6-4.4 3.7-7 8-7s7.4 2.6 8 7" /></>);
export const IQuiz = base(<><rect x="4" y="3.5" width="16" height="17" /><path d="M9.5 9.2a2.6 2.6 0 1 1 3.6 2.4c-.8.4-1.1.9-1.1 1.9M12 16.5v.5" /></>);
export const ICalendar = base(<><rect x="3.5" y="5" width="17" height="15" /><path d="M3.5 9.5h17M8 3v4M16 3v4" /></>);
export const IMore = base(<path d="M5 12h.5M12 12h.5M19 12h.5" strokeWidth={2.6} />);
export const ICopy = base(<><rect x="8" y="8" width="12" height="12" /><path d="M16 8V4H4v12h4" /></>);
export const IGrip = base(<><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="9" strokeDasharray="2 3.5" /></>);
export const IFilter = base(<><path d="M4 7h10M18 7h2M4 17h2M10 17h10" /><rect x="14" y="4.5" width="4" height="5" /><rect x="6" y="14.5" width="4" height="5" /></>);
export const IFrameF = base(<><path d="M6 5v14" /><path d="m11 7 6 5-6 5" /></>);
export const IFrameB = base(<><path d="M18 5v14" /><path d="m13 7-6 5 6 5" /></>);
export const ISteps = base(<><path d="M4 6.5h2M4 12h2M4 17.5h2M9.5 6.5H20M9.5 12H20M9.5 17.5H20" /></>);
export const ISwap = base(<><path d="M4 8h14l-3-3M20 16H6l3 3" /></>);
export const ISpeed = base(<><path d="M4 16a8 8 0 1 1 16 0" /><path d="m12 16 4-6" /></>);

/** Brand mark: a square seal holding a tied belt knot (two bands crossing, one tail carrying the rank bar). */
export function Mark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <path d="M0 0h26l6 6v26H0z" fill="#ff2a3c" />
      <path d="M5 11.5h8.2l3.3 3.3 3.3-3.3H27v5h-5.3l-2.4 2.4 5.2 5.2v2.4h-4.6l-3.9-3.9-3.9 3.9H7.5v-2.4l5.2-5.2-2.4-2.4H5z" fill="#07080a" />
      <path d="M22.2 11.5H24v5h-1.8z" fill="#ff2a3c" />
    </svg>
  );
}
