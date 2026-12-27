import { Suspense, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Bike, Home, Settings as SettingsIcon, Truck, LayoutGrid, LogOut, Megaphone, Package, ScrollText, ShieldCheck, ShoppingCart, Sparkles, Store, Ticket, Users, Tags, Banknote, CalendarHeart, Menu, X } from 'lucide-react';
import { Logo, PageLoader } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { api, initials } from '../lib/api';
import { Seo } from '../lib/seo';

/** [path, icon, label, badge key, exact, permission]: each staff member sees only their part. */
// Grouped by what you do: the daily work first, setup last.
const NAV = [
  ['Every day'],
  ['/admin', LayoutGrid, 'Dashboard', null, true, 'dashboard'],
  ['/admin/orders', ShoppingCart, 'Orders', 'orders', false, 'orders.view'],
  ['/admin/prices', Banknote, 'Prices', null, false, 'products.view'],
  ['/admin/tickets', Ticket, 'Support tickets', 'tickets', false, 'tickets'],
  ['What we sell'],
  ['/admin/products', Package, 'Products', null, false, 'products.view'],
  ['/admin/stalls', Store, 'Vendors', null, false, 'stores.view'],
  ['/admin/categories', Tags, 'Categories', null, false, 'products.view'],
  ['/admin/sales', CalendarHeart, 'Sales days', null, false, 'products.view'],
  ['Delivery'],
  ['/admin/riders', Bike, 'Riders', null, false, 'riders.view'],
  ['/admin/delivery', Truck, 'Delivery prices', null, false, 'delivery.prices'],
  ['Customers'],
  ['/admin/customers', Users, 'Customers', null, false, 'customers.view'],
  ['/admin/messages', Megaphone, 'Messages', null, false, 'broadcast'],
  ['Setup'],
  ['/admin/settings', SettingsIcon, 'Settings', null, false, 'settings'],
  ['/admin/staff', ShieldCheck, 'Staff & access', null, false, 'staff'],
  ['/admin/seasons', Sparkles, 'Seasonal design', null, false, 'seasons'],
  ['/admin/audit', ScrollText, 'Activity log', null, false, 'audit'],
];
const JOB = { admin: 'Owner / admin', catalog: 'Products & prices', support: 'Customer support', dispatch: 'Dispatch' };

/** Phone: the four pages each person uses most, always in reach. Everything else is under "More". */
const TABS = {
  admin: ['/admin', '/admin/orders', '/admin/products', '/admin/prices'],
  catalog: ['/admin', '/admin/prices', '/admin/products', '/admin/stalls'],
  support: ['/admin', '/admin/orders', '/admin/tickets', '/admin/customers'],
  dispatch: ['/admin', '/admin/orders', '/admin/riders', '/admin/stalls'],
};
const SHORT = { '/admin': 'Home', '/admin/tickets': 'Support' };

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [counts, setCounts] = useState({});
  useEffect(() => { api('/admin/counts').then(setCounts).catch(() => {}); }, [loc.pathname]);
  const { can } = useAuth();
  const [more, setMore] = useState(false);
  useEffect(() => { setMore(false); }, [loc.pathname]);
  const signOut = async () => { await logout(); nav('/'); };
  // Keep a heading only when this person can open at least one page under it.
  const allowed = [];
  let head = null;
  for (const n of NAV) {
    if (n.length === 1) { head = n; continue; }
    if (!can(n[5])) continue;
    if (head) { allowed.push(head); head = null; }
    allowed.push(n);
  }
  const mine = allowed.filter((n) => n.length > 1);
  const links = allowed.map((n) => (n.length === 1 ? <span key={n[0]} className="side-h">{n[0]}</span> : (
    <NavLink key={n[0]} to={n[0]} end={n[4]}>{(() => { const Icon = n[1]; return <Icon size={18} />; })()}{n[2]}{n[3] && counts[n[3]] > 0 && <span className="cnt">{counts[n[3]]}</span>}</NavLink>
  )));
  const tabs = (TABS[user.role] || TABS.admin).map((to) => mine.find((n) => n[0] === to)).filter(Boolean);
  const inTabs = tabs.some(([to, , , , end]) => (end ? loc.pathname === to : loc.pathname.startsWith(to)));
  const hidden = mine.filter((n) => !tabs.includes(n) && n[3] && counts[n[3]] > 0); // something waiting on a page under More
  return (
    <>
    <Seo title="Admin" noindex />
    <div className="adm">
      <aside className="side">
        <Link to="/admin" style={{ padding: '4px 8px 24px' }}><Logo width={150} color="#fff" /></Link>
        {links}
        <span className="grow" />
        <Link to="/"><Home size={18} />View shop</Link>
        <div className="row g10" style={{ padding: 12, borderRadius: 14, background: 'rgba(255,255,255,.06)', marginTop: 8 }}>
          <span className="initials" style={{ width: 36, height: 36, fontSize: 13 }}>{initials(user.name)}</span>
          <div className="col grow"><b className="t13" style={{ color: '#fff' }}>{user.name}</b><span className="t12" style={{ opacity: .7 }}>{JOB[user.role] || user.role}</span></div>
          <button aria-label="Sign out" onClick={signOut} style={{ color: '#D9C9B8' }}><LogOut size={18} /></button>
        </div>
      </aside>
      <div style={{ minWidth: 0 }}>
        <div className="adm-top"><Logo width={120} color="#fff" /><span className="grow" /><Link to="/" className="t13 w6">View shop</Link></div>
        <main className="amain"><Suspense fallback={<PageLoader />}><div className="page-enter" key={loc.pathname}><Outlet /></div></Suspense></main>
      </div>
      <nav className="adm-tabs" aria-label="Main pages">
        {tabs.map(([to, Icon, label, key, end]) => (
          <NavLink key={to} to={to} end={end}><Icon size={22} />{SHORT[to] || label}{key && counts[key] > 0 && <span className="cnt">{counts[key]}</span>}</NavLink>
        ))}
        <button type="button" className={!inTabs || more ? 'active' : ''} aria-expanded={more} onClick={() => setMore(true)}><Menu size={22} />More{hidden.length > 0 && <span className="cnt dot" aria-label="Something is waiting" />}</button>
      </nav>
      {more && (
        <div className="adm-more" role="dialog" aria-modal="true" aria-label="All pages">
          <div className="row between"><b className="t20">All pages</b><button type="button" className="ibtn" aria-label="Close" onClick={() => setMore(false)}><X size={20} /></button></div>
          <nav className="col g4">{links}</nav>
          <div className="adm-me">
            <div className="col grow"><b className="t15">{user.name}</b><span className="t13 muted">{JOB[user.role] || user.role}</span></div>
            <Link to="/" className="btn soft sm"><Home size={16} />View shop</Link>
            <button type="button" className="btn ghost sm" onClick={signOut}><LogOut size={16} />Sign out</button>
          </div>
        </div>
      )}
    </div>
    </>
  );
}
