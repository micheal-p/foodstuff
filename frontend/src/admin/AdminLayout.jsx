import { Suspense, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Bike, Home, Truck, LayoutGrid, LogOut, Package, ShoppingCart, Sparkles, Store, Ticket, Users } from 'lucide-react';
import { Logo, PageLoader } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { api, initials } from '../lib/api';
import { Seo } from '../lib/seo';

const NAV = [
  ['/admin', LayoutGrid, 'Dashboard', null, true],
  ['/admin/products', Package, 'Products'],
  ['/admin/orders', ShoppingCart, 'Orders & dispatch', 'orders'],
  ['/admin/tickets', Ticket, 'Support tickets', 'tickets'],
  ['/admin/stalls', Store, 'Stores'],
  ['/admin/delivery', Truck, 'Delivery prices'],
  ['/admin/riders', Bike, 'Riders'],
  ['/admin/customers', Users, 'Customers'],
  ['/admin/seasons', Sparkles, 'Seasonal design'],
];

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [counts, setCounts] = useState({});
  useEffect(() => { api('/admin/counts').then(setCounts).catch(() => {}); }, [loc.pathname]);
  const links = NAV.map(([to, Icon, label, key, end]) => (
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
          <div className="col grow"><b className="t13" style={{ color: '#fff' }}>{user.name}</b><span className="t12" style={{ opacity: .7, textTransform: 'capitalize' }}>{user.role}</span></div>
          <button aria-label="Sign out" onClick={async () => { await logout(); nav('/'); }} style={{ color: '#D9C9B8' }}><LogOut size={18} /></button>
        </div>
      </aside>
      <div style={{ minWidth: 0 }}>
        <div className="adm-top"><Logo width={120} color="#fff" /><span className="grow" /><Link to="/" className="t13 w6">View shop</Link></div>
        <nav className="adm-nav">{NAV.map(([to, , label, , end]) => <NavLink key={to} to={to} end={end}>{label}</NavLink>)}</nav>
        <main className="amain"><Suspense fallback={<PageLoader />}><div className="page-enter" key={loc.pathname}><Outlet /></div></Suspense></main>
      </div>
    </div>
    </>
  );
}
