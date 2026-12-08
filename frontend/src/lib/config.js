import { useEffect, useState } from 'react';
import { api } from './api';

/** What the site can do right now: is SMS on, and do sign-up codes go by SMS or email? */
let cache = null;
let pending = null;
export function loadConfig() {
  if (cache) return Promise.resolve(cache);
  pending ??= api('/config').then((c) => { cache = c; return c; }).catch(() => ({ sms: false, codes_by: 'email' }));
  return pending;
}
export function useConfig() {
  const [c, setC] = useState(cache || { sms: false, codes_by: 'email' });
  useEffect(() => { let live = true; loadConfig().then((x) => live && setC(x)); return () => { live = false; }; }, []);
  return c;
}
