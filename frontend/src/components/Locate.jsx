import { useCallback, useEffect, useRef, useState } from 'react';
import { MapPinOff, RefreshCw, Search } from 'lucide-react';
import { currentPlace, locationPermission, locationSteps, onPermissionChange } from '../lib/geo';

/**
 * "Use my current location", with proper help when it's blocked. Websites can't open phone or browser settings
 * themselves, so we show the exact steps for this device, and retry by ourselves the moment location is allowed.
 */
export function useLocate(onPlace) {
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState(null);
  const cb = useRef(onPlace); cb.current = onPlace;

  const locate = useCallback(async () => {
    setLocating(true); setError(null);
    try {
      // Already blocked: asking again shows nothing in most browsers, so go straight to the help.
      if ((await locationPermission()) === 'denied') throw Object.assign(new Error('Location is blocked for Foodstuff.'), { code: 'denied' });
      cb.current(await currentPlace());
    } catch (e) { setError(e); } finally { setLocating(false); }
  }, []);

  // Customer turned location on in settings and came back: carry on without another tap.
  useEffect(() => {
    if (error?.code !== 'denied') return undefined;
    return onPermissionChange((state) => { if (state !== 'denied') locate(); });
  }, [error, locate]);

  return { locate, locating, error, clear: () => setError(null) };
}

/** What went wrong + how to fix it on this device. */
export function LocateHelp({ error, onRetry, onSearch }) {
  if (!error) return null;
  if (error.code !== 'denied' && error.code !== 'off') return <span className="ferr">{error.message}</span>;
  return (
    <div className="locate-help" role="alert">
      <div className="row g10"><MapPinOff size={18} className="warn" style={{ flex: 'none' }} />
        <b className="t14">{error.code === 'denied' ? 'Location is blocked for Foodstuff' : error.message}</b></div>
      <ol className="t13 lh coffee">{locationSteps(error.code).map((s) => <li key={s}>{s}</li>)}</ol>
      <div className="row g8">
        <button type="button" className="btn sm soft" onClick={onRetry}><RefreshCw size={14} />Try again</button>
        {onSearch && <button type="button" className="btn sm ghost" onClick={onSearch}><Search size={14} />Search instead</button>}
      </div>
    </div>
  );
}
