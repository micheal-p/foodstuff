import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Check, Minus, Plus } from 'lucide-react';
import { LOGO_SVG, ICON_SVG } from './brandMarks';
import { api, cached, initials, remember } from '../lib/api';
import { LogoDecor } from '../context/SeasonContext';

/** The Foodstuff logo. In season it wears a Christmas cap, party hat, bunny ears, crescent... (seasonal = false for print). */
export function Logo({ width = 150, color = 'var(--brown)', className = '', seasonal = true }) {
  const svg = <svg className={className} viewBox="0 0 1200 205" style={{ width, color, flex: 'none', display: 'block' }} role="img" aria-label="Foodstuff.ng" dangerouslySetInnerHTML={{ __html: LOGO_SVG }} />;
  if (!seasonal) return svg;
  return <span className="logo-wrap" style={{ width }}>{svg}<LogoDecor /></span>;
}

export function AppIcon({ size = 56 }) {
  return <svg viewBox="0 0 512 512" style={{ width: size, height: size, flex: 'none' }} aria-hidden="true" dangerouslySetInnerHTML={{ __html: ICON_SVG }} />;
}

export function Avatar({ src, name, size = 40 }) {
  if (src) return <img decoding="async" className="av" src={src} alt="" style={{ width: size, height: size }} loading="lazy" />;
  return <span className="initials" style={{ width: size, height: size, fontSize: size * 0.36 }}>{initials(name)}</span>;
}

export function Qty({ value, onChange, min = 0 }) {
  return (
    <span className="qty">
      <button type="button" aria-label="Decrease" onClick={() => onChange(Math.max(min, value - 1))}><Minus size={16} /></button>
      <span aria-live="polite">{value}</span>
      <button type="button" aria-label="Increase" className="p" onClick={() => onChange(value + 1)}><Plus size={16} /></button>
    </span>
  );
}

export function Field({ label, icon: Icon, error, right, children, ...props }) {
  return (
    <div className="field">
      {label && <label htmlFor={props.id || props.name}>{label}</label>}
      <div className={`input ${error ? 'err' : ''}`}>
        {Icon && <Icon size={18} />}
        {children || <input id={props.id || props.name} {...props} />}
        {right}
      </div>
      {error && <span className="ferr">{error}</span>}
    </div>
  );
}

export function Checkbox({ checked, onChange, children }) {
  return (
    <button type="button" className="row g10" style={{ alignItems: 'flex-start', textAlign: 'left' }} onClick={() => onChange(!checked)} aria-pressed={checked}>
      <span className={`check ${checked ? 'on' : ''}`}>{checked && <Check size={14} strokeWidth={3} />}</span>
      <span className="t13 coffee lh">{children}</span>
    </button>
  );
}

export function Spinner({ dark }) { return <span className={`spinner ${dark ? 'dark' : ''}`} aria-label="Loading" />; }

export function PageLoader() {
  return <div className="row center" style={{ padding: 80 }}><Spinner dark /></div>;
}

export function Empty({ icon: Icon, title, text, action }) {
  return (
    <div className="empty">
      {Icon && <span className="ico"><Icon size={30} /></span>}
      <b className="t18">{title}</b>
      {text && <p className="muted t14 lh" style={{ maxWidth: 340 }}>{text}</p>}
      {action}
    </div>
  );
}

export function ErrorBox({ error, retry }) {
  if (!error) return null;
  return (
    <div className="form-error row between g12">
      <span>{error.message || String(error)}</span>
      {retry && <button className="btn sm outline" onClick={retry}>Try again</button>}
    </div>
  );
}

export function BackButton({ to, light }) {
  const nav = useNavigate();
  return (
    <button className={`ibtn ${light ? 'glass' : ''}`} aria-label="Back" onClick={() => (to ? nav(to) : window.history.length > 1 ? nav(-1) : nav('/'))}>
      <ArrowLeft size={20} />
    </button>
  );
}

/** Mobile page header: back button, title, optional right side. Hidden on the website layout. */
export function MHead({ title, sub, right, back = true, backTo }) {
  return (
    <div className="mhead m-only" style={{ display: undefined }}>
      <div className="row g12" style={{ width: '100%' }}>
        {back && <BackButton to={backTo} />}
        <div className="col grow">
          <h1>{title}</h1>
          {sub && <span className="t12 muted">{sub}</span>}
        </div>
        {right}
      </div>
    </div>
  );
}

/** Website page title. Hidden on mobile. */
export function WHead({ title, sub, right, crumbs }) {
  return (
    <div className="w-only" style={{ padding: '32px 0 20px' }}>
      {crumbs && <div className="t13 muted" style={{ marginBottom: 8 }}>{crumbs}</div>}
      <div className="row between g16">
        <div className="col g4"><h1 className="t28 w7" style={{ fontSize: 34 }}>{title}</h1>{sub && <span className="muted">{sub}</span>}</div>
        {right}
      </div>
    </div>
  );
}

export function Sheet({ open, onClose, children, label }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="overlay" onClick={onClose} role="presentation">
      <div className="sheet" role="dialog" aria-modal="true" aria-label={label} onClick={(e) => e.stopPropagation()}>
        <div className="grab m-only" />
        {children}
      </div>
    </div>
  );
}

/** Load data from the API with loading/error state and a reload function. */
/**
 * Load page data. Shows the copy kept from earlier this visit straight away (if any) and refreshes it
 * in the background, so moving around the app feels instant.
 */
export function useApi(path, deps = []) {
  const [state, setState] = useState(() => {
    const hit = path ? cached(path) : undefined;
    return { data: hit ?? null, error: null, loading: !!path };
  });
  const load = useCallback(() => {
    if (!path) { setState({ data: null, error: null, loading: false }); return () => {}; }
    const ctrl = new AbortController();
    const hit = cached(path);
    setState((s) => ({ data: hit ?? (s.path === path ? s.data : null), error: null, loading: true, path }));
    api(path, { signal: ctrl.signal })
      .then((data) => { if (!ctrl.signal.aborted) { remember(path, data); setState({ data, error: null, loading: false, path }); } })
      .catch((error) => { if (error.name !== 'AbortError' && !ctrl.signal.aborted) setState((s) => ({ data: s.data, error: s.data ? null : error, loading: false, path })); });
    return () => ctrl.abort();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, ...deps]);
  useEffect(() => load(), [load]);
  const setData = useCallback((fn) => setState((s) => {
    const data = typeof fn === 'function' ? fn(s.data) : fn;
    if (path) remember(path, data);
    return { ...s, data };
  }), [path]);
  return { data: state.data, error: state.error, loading: state.loading, reload: load, setData };
}

export function TextLink({ to, children }) { return <Link to={to} className="link">{children}</Link>; }
