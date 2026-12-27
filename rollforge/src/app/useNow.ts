import { useEffect, useState } from 'react';
import { msToNextHour } from '../logic/home';

/** The current time, refreshed when the hour turns and when the app comes back to the front. An installed app can stay open for days. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => { clearTimeout(timer); setNow(new Date()); timer = setTimeout(tick, msToNextHour(new Date()) + 50); };
    timer = setTimeout(tick, msToNextHour(new Date()) + 50);
    // timers stop while the phone sleeps; only refresh when the hour really changed, so nothing is recomputed for a glance away
    const onShow = () => { if (document.visibilityState === 'visible') setNow((was) => { const d = new Date(); return d.getHours() === was.getHours() && d.toDateString() === was.toDateString() ? was : d; }); };
    document.addEventListener('visibilitychange', onShow);
    window.addEventListener('focus', onShow);
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', onShow); window.removeEventListener('focus', onShow); };
  }, []);
  return now;
}
