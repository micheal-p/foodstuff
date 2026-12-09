/**
 * Phone keyboards. When a text field is focused, the bars fixed to the bottom of the screen (Pay button,
 * tab bar) would ride up on top of the keyboard and cover what the customer is typing. While typing we hide
 * them (html.typing), and once the keyboard has opened we bring the field to the middle of what's visible.
 * Like an app, tapping anywhere outside the field closes the keyboard.
 */
// Taps here keep the keyboard open: other fields, the field's own buttons (show password, Apply), and suggestion lists.
const KEEP = 'input, textarea, select, [contenteditable="true"], label, .input, [role="listbox"], [role="option"], .finder-list, .picker-list, .otp';
const TEXT = /^(text|tel|email|password|search|number|url|)$/;
const isField = (el) => el && ((el.tagName === 'INPUT' && TEXT.test(el.type || '')) || el.tagName === 'TEXTAREA' || el.isContentEditable);
const touch = () => window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 900;

export function installKeyboardHelper() {
  const root = document.documentElement;
  let timer;
  const centre = () => {
    const el = document.activeElement;
    if (!isField(el)) return;
    const vv = window.visualViewport;
    const h = vv ? vv.height : window.innerHeight;
    const r = el.getBoundingClientRect();
    if (r.top < 70 || r.bottom > h - 24) el.scrollIntoView({ block: 'center', behavior: 'instant' });
  };
  document.addEventListener('focusin', (e) => {
    if (!isField(e.target) || !touch()) return;
    clearTimeout(timer);
    root.classList.add('typing');
  });
  document.addEventListener('focusout', () => {
    clearTimeout(timer);
    // Moving to the next field fires focusout then focusin: wait a moment so the bars don't flash.
    timer = setTimeout(() => { if (!isField(document.activeElement)) root.classList.remove('typing'); }, 120);
  });
  document.addEventListener('pointerdown', (e) => {
    const el = document.activeElement;
    if (!isField(el) || !touch()) return;
    if (e.target instanceof Element && e.target.closest(KEEP)) return;
    el.blur(); // closes the keyboard; the tap still does whatever it was for (button, link, map)
  }, { passive: true, capture: true });
  // Only when the keyboard opens or closes (the visible area changes): never move the page under a finger mid-tap.
  let lastH = (window.visualViewport || window).height ?? window.innerHeight;
  (window.visualViewport || window).addEventListener('resize', () => {
    const h = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    const shrank = h < lastH - 80; lastH = h;
    if (shrank && root.classList.contains('typing')) centre();
  });
}
