import { useEffect, useRef, useState } from 'react';

/**
 * Google's own "Continue with Google" button (Google Identity Services). Shown only when
 * VITE_GOOGLE_CLIENT_ID is set; Google's script is loaded only on the screens that show the button.
 */
export const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';

let loading;
function loadGoogle() {
  if (window.google?.accounts?.id) return Promise.resolve(window.google);
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true; s.defer = true;
    s.onload = () => resolve(window.google);
    s.onerror = () => { loading = undefined; reject(new Error('Google sign-in could not load.')); };
    document.head.appendChild(s);
  });
  return loading;
}

export default function GoogleButton({ onCredential, text = 'continue_with', width = 360 }) {
  const box = useRef(null);
  const cb = useRef(onCredential); cb.current = onCredential;
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return undefined;
    let alive = true;
    loadGoogle().then((google) => {
      if (!alive || !box.current) return;
      google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: (r) => r?.credential && cb.current(r.credential),
        ux_mode: 'popup', auto_select: false, cancel_on_tap_outside: true, itp_support: true, context: 'signin',
      });
      google.accounts.id.renderButton(box.current, {
        type: 'standard', theme: 'outline', size: 'large', shape: 'pill', text, logo_alignment: 'center',
        width: Math.min(width, box.current.offsetWidth || width),
      });
    }).catch(() => alive && setFailed(true));
    return () => { alive = false; };
  }, [text, width]);

  if (!GOOGLE_CLIENT_ID || failed) return null;
  return <div ref={box} className="google-btn" style={{ minHeight: 44 }} />;
}

/** "or" line between Google and the phone / email form. */
export function OrLine() {
  if (!GOOGLE_CLIENT_ID) return null;
  return <div className="or-line" role="separator"><span>or</span></div>;
}
