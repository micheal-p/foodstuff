import { NewsletterForm } from './Newsletter';
import { Suspense, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Check, Heart, House, LayoutGrid, Search, ShieldCheck, ShoppingCart, Store, User, X } from 'lucide-react';
import { Logo, PageLoader, useApi } from './ui';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { DeliverTo } from '../context/LocationContext';
import { Seo } from '../lib/seo';

const CATS = [['', 'All categories'], ['grains', 'Rice'], ['beans', 'Beans'], ['garri', 'Garri'], ['tubers', 'Yam'], ['potatoes', 'Potatoes'], ['plantain', 'Plantain'],
  ['veg', 'Pepper & Tomatoes'], ['fish', 'Fish'], ['crayfish', 'Crayfish'], ['oils', 'Oils'], ['spices', 'Spices'],
  ['hampers', 'Hamper Packages'], ['bulk', 'Bulk Buy']];

export function SearchBox({ autoFocus, placeholder = 'Search rice, beans, palm oil…' }) {
  const [params] = useSearchParams();
  const loc = useLocation();
  const nav = useNavigate();
  const [q, setQ] = useState(loc.pathname === '/market' ? params.get('q') || '' : '');
  useEffect(() => { if (loc.pathname === '/market') setQ(params.get('q') || ''); }, [loc.pathname, params]);
  const submit = (e) => {
    e.preventDefault();
    const next = new URLSearchParams(loc.pathname === '/market' ? params : undefined);
    if (q.trim()) next.set('q', q.trim()); else next.delete('q');
    nav(`/market?${next}`);
  };
  return (
    <form className="searchbox" onSubmit={submit} role="search">
      <Search size={20} />
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} aria-label="Search" autoFocus={autoFocus} enterKeyHint="search" />
      {q && <button type="button" aria-label="Clear" onClick={() => setQ('')}><X size={18} /></button>}
    </form>
  );
}

function WebNav() {
  const { user } = useAuth();
  const cart = useCart();
  const [params] = useSearchParams();
  const loc = useLocation();
  const activeCat = loc.pathname === '/market' ? params.get('category') || '' : null;
  const cats = useApi('/categories');
  return (
    <header className="w-only">
      <div className="wnav">
        <div className="page inner">
          <Link to="/" aria-label="Foodstuff home"><Logo width={160} /></Link>
          <DeliverTo variant="web" />
          <div className="search"><SearchBox placeholder="Search rice, beans, palm oil or a store…" /></div>
          <Link to="/saved" className="row g8 t14 w5 nowrap"><Heart size={18} />Saved stores</Link>
          {user
            ? <Link to="/account" className="row g8 t14 w5 nowrap"><User size={18} />{user.name.split(' ')[0]}</Link>
            : <Link to="/signin" className="row g8 t14 w5 nowrap"><User size={18} />Sign in</Link>}
          {user && ['admin', 'support'].includes(user.role) && <Link to="/admin" className="row g8 t14 w5 nowrap"><LayoutGrid size={18} />Dashboard</Link>}
          <Link to="/cart" className="btn primary sm" style={{ padding: '10px 16px' }}><ShoppingCart size={18} />Basket · <span className="cart-count" key={cart.count}>{cart.count}</span></Link>
        </div>
      </div>
      <div className="wcat">
        <div className="page inner chips">
          {(cats.data ? [['', 'All categories'], ...cats.data.categories.map((c) => [c.slug, c.name])] : CATS).map(([slug, name]) => (
            <Link key={slug} to={slug ? `/market?category=${slug}` : '/market'} className={`chip ${activeCat === slug ? 'on' : ''}`}>{name}</Link>
          ))}
        </div>
      </div>
    </header>
  );
}

function Footer() {
  return (
    <footer className="wfoot w-only">
      <div className="page inner">
        <div className="col g14">
          <Logo width={160} color="#fff" />
          <p className="lh" style={{ opacity: .8 }}>Nigeria’s favourite market, online. Shop from trusted stores and get it delivered to your door.</p>
          <span className="row g8"><ShieldCheck size={18} />Payments secured by Paystack</span>
        </div>
        <div><h5>Shop</h5><ul><li><Link to="/market">Marketplace</Link></li><li><Link to="/stores">All stores</Link></li><li><Link to="/vendors">Vendors &amp; ratings</Link></li><li><Link to="/market?sort=price">Best prices</Link></li><li><Link to="/saved">Saved stores</Link></li></ul></div>
        <div><h5>Help</h5><ul><li><Link to="/track">Track an order</Link></li><li><Link to="/support">Help &amp; support</Link></li><li><Link to="/support/new">Open a ticket</Link></li><li><Link to="/legal/delivery">Delivery areas</Link></li></ul></div>
        <div><h5>Legal</h5><ul><li><Link to="/legal/terms">Terms &amp; Conditions</Link></li><li><Link to="/legal/privacy">Privacy Policy</Link></li><li><Link to="/legal/refunds">Refund Policy</Link></li><li><Link to="/legal/photo-credits">Photo credits</Link></li></ul></div>
        <div><h5>Contact</h5><ul><li><a href="mailto:hello@foodstuffng.com">hello@foodstuffng.com</a></li><li><a href="https://wa.me/2349137976895" target="_blank" rel="noreferrer">WhatsApp 0913 797 6895</a></li><li>Mon–Sat, 7am – 10pm</li></ul></div>
        <div className="col g8" style={{ gridColumn: '1 / -1', maxWidth: 460 }}><h5>Deals in your inbox</h5><span className="t13" style={{ opacity: .8 }}>Weekend deals, new stores and holiday greetings. About one email a week. Unsubscribe any time.</span><NewsletterForm dark /></div>
      </div>
    </footer>
  );
}

function TabBar() {
  const cart = useCart();
  const tabs = [['/', House, 'Home'], ['/market', Search, 'Market'], ['/saved', Heart, 'Saved'], ['/cart', ShoppingCart, 'Basket'], ['/account', User, 'Account']];
  return (
    <nav className="tabbar" aria-label="Main">
      {tabs.map(([to, Icon, label]) => (
        <NavLink key={to} to={to} end={to === '/'}>
          <Icon size={22} />{label}
          {label === 'Basket' && cart.count > 0 && <span className="badge" key={cart.count}>{cart.count}</span>}
        </NavLink>
      ))}
    </nav>
  );
}

function Toast() {
  const { toast, dismissToast } = useCart();
  if (!toast) return null;
  return (
    <div className="toast" role="status" key={toast.id}>
      <span className="toast-check" aria-hidden="true"><Check size={14} strokeWidth={3} /></span>
      <span className="grow">{toast.msg}</span>
      {toast.link && <Link to={toast.link} onClick={dismissToast} className="toast-btn">View basket</Link>}
    </div>
  );
}

/** Shopper layout. `tabs` shows the mobile tab bar (off on focused flows like checkout). */
const PRIVATE = [['/cart', 'My basket'], ['/checkout', 'Checkout'], ['/saved', 'Saved stores'], ['/orders', 'Purchase history'], ['/account', 'My account'],
  ['/notifications', 'Notifications'], ['/support', 'Help & support'], ['/payment', 'Payment']];

export default function Layout({ tabs = true }) {
  const loc = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [loc.pathname]);
  const priv = PRIVATE.find(([p]) => loc.pathname.startsWith(p));
  return (
    <div className="app">
      {priv && <Seo title={priv[1]} noindex />}
      <WebNav />
      <main className="main"><Suspense fallback={<PageLoader />}><div className="page-enter" key={loc.pathname}><Outlet /></div></Suspense></main>
      <Footer />
      {tabs && <TabBar />}
      <Toast />
    </div>
  );
}

/** Unread notification count for the bell. */
export function useUnread() {
  const { user } = useAuth();
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!user) { setN(0); return; }
    api('/me').then((d) => setN(d.unread_notifications)).catch(() => {});
  }, [user]);
  return n;
}
