import { useEffect, useRef, useState } from 'react';
import { Crosshair, MapPin, Search } from 'lucide-react';
import { Spinner } from './ui';
import { currentPlace, searchPlaces } from '../lib/geo';
import { stateLabel } from '../context/LocationContext';

/**
 * "Search your address" with suggestions, plus "Use my current location".
 * onPick receives { line, area, city, state, served, label }.
 */
export function AddressFinder({ state, onPick, placeholder = 'Search street, estate or landmark' }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState(null);
  const box = useRef(null);

  useEffect(() => {
    if (q.trim().length < 2) { setResults([]); return undefined; }
    const ctrl = new AbortController();
    setBusy(true);
    const t = setTimeout(() => {
      searchPlaces(q.trim(), state, ctrl.signal).then((r) => { setResults(r); setOpen(true); })
        .catch(() => {}).finally(() => setBusy(false));
    }, 300);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [q, state]);

  useEffect(() => {
    const close = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, []);

  const pick = (p) => { onPick(p); setQ(''); setOpen(false); setError(null); };
  const locate = async () => {
    setLocating(true); setError(null);
    try { pick(await currentPlace()); } catch (e) { setError(e.message); } finally { setLocating(false); }
  };

  return (
    <div className="col g8 finder" ref={box}>
      <div className="input">
        <Search size={18} />
        <input value={q} onChange={(e) => setQ(e.target.value)} onFocus={() => results.length && setOpen(true)} placeholder={placeholder}
          aria-label="Search your address" autoComplete="off" role="combobox" aria-expanded={open} aria-controls="finder-list" />
        {busy && <Spinner dark />}
      </div>
      {open && results.length > 0 && (
        <div className="finder-list" id="finder-list" role="listbox">
          {results.map((r) => (
            <button type="button" role="option" aria-selected="false" key={r.label} className="picker-row" onClick={() => pick(r)}>
              <MapPin size={18} className={r.served ? 'leaf' : 'muted'} style={{ flex: 'none' }} />
              <span className="col grow" style={{ minWidth: 0 }}>
                <span className="t14 w5 ellipsis">{r.line || r.city}</span>
                <span className="t12 muted ellipsis">{[r.area, r.city, stateLabel(r.state)].filter(Boolean).filter((x, i, a) => a.indexOf(x) === i && x !== r.line).join(', ')}</span>
              </span>
              {!r.served && <span className="pill latte">Not yet</span>}
            </button>
          ))}
          <span className="t12 muted" style={{ padding: '6px 12px' }}>Map data © OpenStreetMap contributors</span>
        </div>
      )}
      <button type="button" className="row g8 t13 w6 leaf" style={{ alignSelf: 'flex-start' }} onClick={locate} disabled={locating}>
        {locating ? <Spinner dark /> : <Crosshair size={16} />}{locating ? 'Finding you…' : 'Use my current location'}
      </button>
      {error && <span className="ferr">{error}</span>}
    </div>
  );
}
