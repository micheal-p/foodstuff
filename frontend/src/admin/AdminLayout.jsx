import { Suspense, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Bike, Home, Settings as SettingsIcon, Truck, LayoutGrid, LogOut, Megaphone, Package, ScrollText, ShieldCheck, ShoppingCart, Sparkles, Store, Ticket, Users, Tags, Banknote } from 'lucide-react';
import { Logo, PageLoader } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { api, initials } from '../lib/api';
import { Seo } from '../lib/seo';

/** [path, icon, label, badge key, exact, permission]: each staff member sees only their part. */
const NAV = [
  ['/admin', LayoutGrid, 'Dashboard', null, true, 'dashboard'],
  ['/admin/prices', Banknote, 'Prices', null, false, 'products.view'],
  ['/admin/products', Package, 'Products', null, false, 'products.view'],
  ['/admin/categories', Tags, 'Categories', null, false, 'products.view'],
  ['/admin/orders', ShoppingCart, 'Orders & dispatch', 'orders', false, 'orders.view'],
  ['/admin/tickets', Ticket, 'Support tickets', 'tickets', false, 'tickets'],
  ['/admin/stalls', Store, 'Stores', null, false, 'stores.view'],
  ['/admin/delivery', Truck, 'Delivery prices', null, false, 'delivery.prices'],
  ['/admin/riders', Bike, 'Riders', null, false, 'riders.view'],
  ['/admin/customers', Users, 'Customers', null, false, 'customers.view'],
  ['/admin/messages', Megaphone, 'Messages to customers', null, false, 'broadcast'],
  ['/admin/seasons', Sparkles, 'Seasonal design', null, false, 'seasons'],
  ['/admin/staff', ShieldCheck, 'Staff & access', null, false, 'staff'],
  ['/admin/settings', SettingsIcon, 'Settings', null, false, 'settings'],
  ['/admin/audit', ScrollText, 'Activity log', null, false, 'audit'],
];
const JOB = { admin: 'Owner / admin', catalog: 'Products & prices', support: 'Customer support', dispatch: 'Dispatch' };

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [counts, setCounts] = useState({});
  useEffect(() => { api('/admin/counts').then(setCounts).catch(() => {}); }, [loc.pathname]);
  const { can } = useAuth();
  const mine = NAV.filter((n) => can(n[5]));
  const links = mine.map(([to, Icon, label, key, end]) => (
    <NavLink key={to} to={to} end={end}><Icon size={18} />{label}{key && counts[key] > 0 && <span className="cnt">{counts[key]}</span>}</NavLink>
  ));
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
          <button aria-label="Sign out" onClick={async () => { await logout(); nav('/'); }} style={{ color: '#D9C9B8' }}><LogOut size={18} /></button>
        </div>
      </aside>
      <div style={{ minWidth: 0 }}>
        <div className="adm-top"><Logo width={120} color="#fff" /><span className="grow" /><Link to="/" className="t13 w6">View shop</Link></div>
        <nav className="adm-nav">{mine.map(([to, , label, , end]) => <NavLink key={to} to={to} end={end}>{label}</NavLink>)}</nav>
        <main className="amain"><Suspense fallback={<PageLoader />}><div className="page-enter" key={loc.pathname}><Outlet /></div></Suspense></main>
      </div>
    </div>
    </>
  );
}
