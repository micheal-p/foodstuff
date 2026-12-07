import { useEffect } from 'react';

/** Per-page SEO: title, description, keywords, canonical, Open Graph / Twitter and JSON-LD. */
export const SITE_URL = (import.meta.env.VITE_SITE_URL || window.location.origin).replace(/\/$/, '');
const SITE = 'Foodstuff';
const DEFAULT_DESC = 'Buy foodstuff online in Nigeria at market prices. Rice, beans, garri, palm oil, yam and fresh produce from trusted stores, delivered in Lagos, Abuja, Ibadan, Ogun, Enugu and Port Harcourt.';
const BASE_KEYWORDS = ['buy foodstuff online', 'foodstuff delivery', 'online market Nigeria', 'foodstuff Lagos', 'foodstuff Abuja', 'grocery delivery Nigeria'];

function meta(attr, key, content) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (!el) { el = document.createElement('meta'); el.setAttribute(attr, key); document.head.appendChild(el); }
  el.setAttribute('content', content);
}

function link(rel, href) {
  let el = document.head.querySelector(`link[rel="${rel}"]`);
  if (!el) { el = document.createElement('link'); el.rel = rel; document.head.appendChild(el); }
  el.href = href;
}

export function useSeo({ title, description = DEFAULT_DESC, keywords = [], path, image, type = 'website', jsonLd, noindex = false }) {
  const ld = jsonLd ? JSON.stringify(jsonLd) : '';
  const kw = keywords.join('|');
  useEffect(() => {
    const full = title ? `${title} | ${SITE}` : `${SITE} — Buy Foodstuff Online in Nigeria | Rice, Beans, Garri, Palm Oil Delivered`;
    const url = SITE_URL + (path ?? window.location.pathname);
    const img = image || `${SITE_URL}/og-image.jpg`;
    document.title = full;
    meta('name', 'description', description);
    meta('name', 'keywords', [...keywords, ...BASE_KEYWORDS].join(', '));
    meta('name', 'robots', noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large');
    link('canonical', url);
    meta('property', 'og:title', full);
    meta('property', 'og:description', description);
    meta('property', 'og:url', url);
    meta('property', 'og:type', type);
    meta('property', 'og:image', img);
    meta('name', 'twitter:title', full);
    meta('name', 'twitter:description', description);
    meta('name', 'twitter:image', img);

    let script = document.getElementById('page-jsonld');
    if (ld) {
      if (!script) { script = document.createElement('script'); script.type = 'application/ld+json'; script.id = 'page-jsonld'; document.head.appendChild(script); }
      script.textContent = ld;
    } else if (script) script.remove();
  }, [title, description, kw, path, image, type, ld, noindex]); // eslint-disable-line react-hooks/exhaustive-deps
}

export const breadcrumbs = (items) => ({
  '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE_URL + path })),
});

/** <Seo .../> for components that would rather render than call a hook. */
export function Seo(props) { useSeo(props); return null; }
