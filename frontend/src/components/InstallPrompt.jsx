import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Bell, Download, EllipsisVertical, Share, SquarePlus, WifiOff, Zap } from 'lucide-react';
import { AppIcon, Sheet } from './ui';
import { canPrompt, inAppBrowser, isAndroid, isIos, isStandalone, keepWeb, later, onChange, promptInstall, shouldAsk } from '../lib/install';

// Never interrupt these screens.
const QUIET = /^\/(welcome|signin|signup|verify|forgot-password|checkout|payment|unsubscribe|subscribe|admin)/;

/**
 * First visit on a phone or tablet: offer to add Foodstuff to the home screen like an app.
 * "Keep using the website" is remembered and we never ask again. Can also be opened from Account.
 */
export default function InstallPrompt() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [manual, setManual] = useState(false); // opened from the Account page
  const [, tick] = useState(0);
  useEffect(() => onChange(() => tick((n) => n + 1)), []);

  // Opened on purpose (Account → Get the app).
  useEffect(() => {
    const f = () => { setManual(true); setOpen(true); };
    window.addEventListener('fs:install-open', f);
    return () => window.removeEventListener('fs:install-open', f);
  }, []);

  // On its own: wait until nothing else is on screen (welcome, location question), then ask once.
  useEffect(() => {
    if (open || QUIET.test(pathname) || !shouldAsk()) return undefined;
    let calm = 0;
    const t = setInterval(() => {
      calm = document.querySelector('.overlay') ? 0 : calm + 1;
      if (calm >= 3) { clearInterval(t); if (shouldAsk()) setOpen(true); }
    }, 1000);
    return () => clearInterval(t);
  }, [pathname, open]);

  if (!open || isStandalone()) return null;
  const close = (choice) => { if (!manual) (choice === 'web' ? keepWeb : later)(); setOpen(false); setManual(false); };
  const install = async () => { const r = await promptInstall(); if (r !== 'unavailable') setOpen(false); };
  const ios = isIos();
  const oneTap = canPrompt();

  return (
    <Sheet open onClose={() => close('later')} label="Add Foodstuff to your phone">
      <div className="col g16 install">
        <div className="row g14">
          <AppIcon size={60} />
          <div className="col g4"><b className="t20">Get the Foodstuff app</b><span className="t13 muted lh">Free. No app store, no big download. It goes on your home screen like any app.</span></div>
        </div>
        <div className="col g10">
          <span className="row g10 t14"><Zap size={18} className="leaf" />Opens in one tap, full screen and fast</span>
          <span className="row g10 t14"><Bell size={18} className="leaf" />Get told when your rider is on the way</span>
          <span className="row g10 t14"><WifiOff size={18} className="leaf" />Uses very little data</span>
        </div>

        {inAppBrowser() ? (
          <div className="notice"><span className="t13 coffee lh">You’re inside another app’s browser. Tap <b>⋯</b> and choose <b>Open in {ios ? 'Safari' : 'Chrome'}</b>, then add Foodstuff to your home screen from there.</span></div>
        ) : oneTap ? (
          <button className="btn primary block" onClick={install}><Download size={18} />Install the app</button>
        ) : ios ? (
          <ol className="steps-ios">
            <li><span className="n">1</span><span>Tap <b className="row g4 inl">Share <Share size={16} /></b> {/iPad/i.test(navigator.userAgent) ? 'at the top' : 'at the bottom'} of Safari</span></li>
            <li><span className="n">2</span><span>Scroll and tap <b className="row g4 inl">Add to Home Screen <SquarePlus size={16} /></b></span></li>
            <li><span className="n">3</span><span>Tap <b>Add</b>. Foodstuff is now on your home screen.</span></li>
          </ol>
        ) : (
          <ol className="steps-ios">
            <li><span className="n">1</span><span>Tap the menu <b className="row g4 inl"><EllipsisVertical size={16} /></b> at the top of your browser</span></li>
            <li><span className="n">2</span><span>Tap <b>{isAndroid() ? 'Install app' : 'Install'}</b> or <b>Add to Home screen</b></span></li>
            <li><span className="n">3</span><span>Tap <b>Install</b>. Foodstuff is now on your home screen.</span></li>
          </ol>
        )}

        <button className="btn soft block" onClick={() => close('web')}>{manual ? 'Close' : 'Keep using the website'}</button>
        {!manual && <button className="t13 muted" style={{ alignSelf: 'center' }} onClick={() => close('later')}>Not now</button>}
      </div>
    </Sheet>
  );
}
