import { createContext, useContext, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Egg, Flag, Gift, Moon, PartyPopper, Sparkles, X } from 'lucide-react';
import { useAuth } from './AuthContext';
import { api } from '../lib/api';

/**
 * Seasonal design: Christmas cap on the logo, New Year party hat, Easter bunny ears, Ramadan crescent,
 * Eid stars, Independence Day flag, plus a greeting on the home page. The server decides by date;
 * admins can stop it in Admin → Seasonal design, or preview one with ?season=christmas.
 */
const SeasonContext = createContext({ season: null });
export const useSeason = () => useContext(SeasonContext);
const PREVIEW_KEY = 'fs_season_preview';

export function SeasonProvider({ children }) {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const [season, setSeason] = useState(null);
  const [preview, setPreview] = useState(() => sessionStorage.getItem(PREVIEW_KEY) || '');

  useEffect(() => {
    const p = params.get('season');
    if (p === null) return;
    if (p && p !== 'off') sessionStorage.setItem(PREVIEW_KEY, p); else sessionStorage.removeItem(PREVIEW_KEY);
    setPreview(p === 'off' ? '' : p);
  }, [params]);

  useEffect(() => {
    const ctrl = new AbortController();
    api(`/theme${preview ? `?preview=${encodeURIComponent(preview)}` : ''}`, { signal: ctrl.signal })
      .then((d) => setSeason(d.season ? { ...d.season, preview: !!d.preview } : null)).catch(() => {});
    return () => ctrl.abort();
  }, [preview, user?.id]);

  useEffect(() => {
    if (season) document.documentElement.dataset.season = season.key; else delete document.documentElement.dataset.season;
  }, [season]);

  const stopPreview = () => { sessionStorage.removeItem(PREVIEW_KEY); setPreview(''); };
  return (
    <SeasonContext.Provider value={{ season, stopPreview }}>
      {children}
      {season?.preview && (
        <div className="season-preview" role="status">
          Previewing <b>{season.name}</b> design
          <button className="btn sm" onClick={stopPreview}>Exit preview</button>
        </div>
      )}
    </SeasonContext.Provider>
  );
}

/* ---------- logo decorations, drawn in the logo's own coordinates (viewBox 0 0 1200 205; the "F" starts top-left) ---------- */
const DECOR = {
  christmas: (
    <g transform="rotate(-16 92 22)">
      <path d="M44 20 C52 -30 88 -66 136 -66 C162 -66 182 -52 194 -30 C176 -40 160 -38 150 -26 C142 -12 140 4 146 20 Z" fill="#D62839" />
      <path d="M136 -66 C162 -66 182 -52 194 -30 C176 -40 160 -38 150 -26 C146 -40 142 -56 136 -66 Z" fill="#A61B2B" />
      <rect x="34" y="8" width="124" height="28" rx="14" fill="#fff" stroke="#E9DCCD" strokeWidth="3" />
      <circle cx="196" cy="-28" r="17" fill="#fff" stroke="#E9DCCD" strokeWidth="3" />
    </g>
  ),
  newyear: (
    <g>
      <g transform="rotate(-12 92 20)">
        <path d="M52 22 L96 -74 L140 22 Z" fill="#7B4BD6" />
        <path d="M66 -8 L126 -8 L133 7 L59 7 Z M80 -38 L112 -38 L118 -24 L74 -24 Z" fill="#F4C542" />
        <path d="M96 -74 l6 -12 l6 12 l13 2 l-10 9 l3 13 l-12 -7 l-12 7 l3 -13 l-10 -9 Z" transform="translate(-6 -2)" fill="#F4C542" />
        <rect x="44" y="14" width="104" height="14" rx="7" fill="#F4C542" />
      </g>
      <g className="season-confetti">
        <rect x="1080" y="-34" width="12" height="22" rx="3" fill="#F4C542" transform="rotate(25 1086 -23)" />
        <rect x="1130" y="-12" width="12" height="22" rx="3" fill="#7B4BD6" transform="rotate(-30 1136 -1)" />
        <circle cx="1170" cy="-40" r="7" fill="#5DBB63" />
        <circle cx="1040" cy="-14" r="6" fill="#E8596B" />
      </g>
    </g>
  ),
  easter: (
    <g>
      <g transform="rotate(-12 75 20)"><ellipse cx="75" cy="-34" rx="22" ry="58" fill="#fff" stroke="#E9DCCD" strokeWidth="4" /><ellipse cx="75" cy="-30" rx="10" ry="40" fill="#F6B3C4" /></g>
      <g transform="rotate(14 128 20)"><ellipse cx="128" cy="-30" rx="22" ry="54" fill="#fff" stroke="#E9DCCD" strokeWidth="4" /><ellipse cx="128" cy="-26" rx="10" ry="36" fill="#F6B3C4" /></g>
      <g transform="translate(1168 150) rotate(12)">
        <ellipse cx="0" cy="0" rx="26" ry="34" fill="#A7D8F0" />
        <path d="M-25 -4 l9 -8 l9 8 l9 -8 l9 8 l9 -8 l9 8" fill="none" stroke="#fff" strokeWidth="5" strokeLinejoin="round" />
        <path d="M-24 12 h48" stroke="#F6B3C4" strokeWidth="6" />
      </g>
    </g>
  ),
  ramadan: (
    <g>
      <path d="M148 -70 A44 44 0 1 0 186 2 A34 34 0 1 1 148 -70 Z" fill="#E9B949" />
      <path d="M206 -62 l5 11 l12 1 l-9 8 l3 12 l-11 -6 l-11 6 l3 -12 l-9 -8 l12 -1 Z" fill="#E9B949" />
      <g className="season-swing">
        <path d="M1150 -60 V-30" stroke="#C99A2E" strokeWidth="4" />
        <path d="M1136 -30 h28 l6 12 v34 l-6 10 h-28 l-6 -10 v-34 Z" fill="#E9B949" />
        <rect x="1140" y="-14" width="20" height="28" rx="6" fill="#FFF3C4" />
      </g>
    </g>
  ),
  eid: (
    <g>
      <path d="M148 -70 A44 44 0 1 0 186 2 A34 34 0 1 1 148 -70 Z" fill="#5DBB63" />
      <path d="M206 -62 l5 11 l12 1 l-9 8 l3 12 l-11 -6 l-11 6 l3 -12 l-9 -8 l12 -1 Z" fill="#E9B949" />
      <path d="M1120 -40 l4 9 l10 1 l-7 7 l2 10 l-9 -5 l-9 5 l2 -10 l-7 -7 l10 -1 Z M1170 -10 l3 7 l8 1 l-6 5 l2 8 l-7 -4 l-7 4 l2 -8 l-6 -5 l8 -1 Z" fill="#E9B949" />
    </g>
  ),
  independence: (
    <g>
      <path d="M150 22 V-78" stroke="#8C7A6B" strokeWidth="6" strokeLinecap="round" />
      <path d="M153 -76 C175 -84 195 -68 220 -76 C245 -84 262 -70 276 -74 V-24 C262 -20 245 -34 220 -26 C195 -18 175 -34 153 -26 Z" fill="#008751" />
      <path d="M194 -76 C202 -76 210 -72 220 -76 C228 -79 233 -79 236 -79 V-29 C233 -29 228 -29 220 -26 C210 -22 202 -26 194 -26 Z" fill="#fff" />
    </g>
  ),
};

/** The seasonal decoration over the logo (nothing outside a season). */
export function LogoDecor() {
  const { season } = useSeason();
  const art = season && DECOR[season.key];
  if (!art) return null;
  return <svg className="logo-decor" viewBox="0 0 1200 205" aria-hidden="true" preserveAspectRatio="xMinYMin meet">{art}</svg>;
}

const ICONS = { christmas: Gift, newyear: PartyPopper, easter: Egg, ramadan: Moon, eid: Sparkles, independence: Flag };

/** Greeting card on the home page; customers can close it (it stays closed for that season). */
export function SeasonBanner({ style }) {
  const { season } = useSeason();
  const id = season ? `fs_season_closed_${season.key}_${season.until || 'now'}` : '';
  const [closed, setClosed] = useState(false);
  useEffect(() => { setClosed(!!id && !season?.preview && localStorage.getItem(id) === '1'); }, [id, season?.preview]);
  if (!season || closed) return null;
  const Icon = ICONS[season.key] || Sparkles;
  return (
    <div className={`season-banner s-${season.key}`} style={style}>
      {season.key === 'christmas' && <span className="snow" aria-hidden="true" />}
      <span className="season-icon"><Icon size={26} /></span>
      <div className="col g4 grow" style={{ minWidth: 0 }}>
        <b className="t18">{season.greeting}</b>
        <span className="t13 lh" style={{ opacity: 0.9 }}>{season.text}</span>
      </div>
      <Link to="/market" className="btn sm season-cta">Shop now</Link>
      <button className="season-close" aria-label="Close greeting" onClick={() => { localStorage.setItem(id, '1'); setClosed(true); }}><X size={18} /></button>
    </div>
  );
}
