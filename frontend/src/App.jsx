import { lazy, Suspense, useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import Layout from './components/Layout';
import { PageLoader } from './components/ui';
import ErrorPage, { ErrorBoundary, OfflineBar } from './components/ErrorPage';
import InstallPrompt from './components/InstallPrompt';
import { useAuth } from './context/AuthContext';
import Home from './pages/Home';
import Market from './pages/Market';

/*
 * Speed: only the home page and market are in the first download. Every other screen is its own small
 * file, fetched when it's first opened, and the ones people open most are fetched quietly once the
 * page is idle, so tapping them is still instant.
 */
const pick = (load, name) => lazy(() => load().then((m) => ({ default: m[name] })));
const loaders = {
  stall: () => import('./pages/Stall'),
  product: () => import('./pages/Product'),
  cart: () => import('./pages/Cart'),
  sale: () => import('./pages/Sale'),
  checkout: () => import('./pages/Checkout'),
  payment: () => import('./pages/Payment'),
  auth: () => import('./pages/Auth'),
  orders: () => import('./pages/Orders'),
  account: () => import('./pages/Account'),
  support: () => import('./pages/Support'),
  legal: () => import('./pages/Legal'),
  track: () => import('./pages/Track'),
  adminLayout: () => import('./admin/AdminLayout'),
  admin: () => import('./admin/AdminPages'),
  team: () => import('./admin/TeamPages'),
  rider: () => import('./pages/Rider'),
  subs: () => import('./pages/Subscriptions'),
};
const Stall = pick(loaders.stall, 'default');
const Stalls = pick(loaders.stall, 'Stalls');
const Vendors = pick(loaders.stall, 'Vendors');
const SavedStores = pick(loaders.stall, 'SavedStores');
const Product = pick(loaders.product, 'default');
const Cart = pick(loaders.cart, 'default');
const Sale = pick(loaders.sale, 'default');
const Checkout = pick(loaders.checkout, 'default');
const [TestPayment, PaymentCallback, PaymentDone] = ['TestPayment', 'PaymentCallback', 'PaymentDone'].map((n) => pick(loaders.payment, n));
const [Onboarding, SignIn, SignUp, Verify, ForgotPassword] = ['Onboarding', 'SignIn', 'SignUp', 'Verify', 'ForgotPassword'].map((n) => pick(loaders.auth, n));
const [Orders, OrderTrack, OrderReceipt] = ['Orders', 'OrderTrack', 'OrderReceipt'].map((n) => pick(loaders.orders, n));
const [Account, Profile, Addresses, WalletPage, DeleteAccount, Notifications] = ['Account', 'Profile', 'Addresses', 'WalletPage', 'DeleteAccount', 'Notifications'].map((n) => pick(loaders.account, n));
const [SupportList, NewTicket, TicketChat] = ['SupportList', 'NewTicket', 'TicketChat'].map((n) => pick(loaders.support, n));
const Legal = pick(loaders.legal, 'default');
const Track = pick(loaders.track, 'default');
const AdminLayout = pick(loaders.adminLayout, 'default');
const Rider = pick(loaders.rider, 'default');
const [NotificationSettings, Unsubscribe, ConfirmSubscribe] = ['NotificationSettings', 'Unsubscribe', 'ConfirmSubscribe'].map((n) => pick(loaders.subs, n));
const [Dashboard, Products, ProductEdit, AdminOrders, AdminTickets, AdminStalls, AdminSeasons, AdminDelivery, AdminCategories, AdminPrices, AdminSales] =
  ['Dashboard', 'Products', 'ProductEdit', 'AdminOrders', 'AdminTickets', 'AdminStalls', 'AdminSeasons', 'AdminDelivery', 'AdminCategories', 'AdminPrices', 'AdminSales'].map((n) => pick(loaders.admin, n));
const [AdminRiders, AdminCustomers, AdminStaff, AdminMessages, AdminAudit, AdminSettings] =
  ['AdminRiders', 'AdminCustomers', 'AdminStaff', 'AdminMessages', 'AdminAudit', 'AdminSettings'].map((n) => pick(loaders.team, n));

/** Once the first page has loaded, fetch the screens shoppers open next. */
function WarmUp() {
  useEffect(() => {
    const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 1500));
    const id = idle(() => ['product', 'cart', 'stall', 'checkout', 'auth'].forEach((k) => loaders[k]().catch(() => {})));
    return () => (window.cancelIdleCallback || clearTimeout)(id);
  }, []);
  return null;
}


function RequireAuth({ children }) {
  const { user, ready } = useAuth();
  const loc = useLocation();
  if (!ready) return <PageLoader />;
  if (!user) return <Navigate to="/signin" replace state={{ next: loc.pathname + loc.search }} />;
  return children;
}

function RequireStaff({ children }) {
  const { user, ready, isStaff } = useAuth();
  const loc = useLocation();
  if (!ready) return <PageLoader />;
  if (!user) return <Navigate to="/signin" replace state={{ next: loc.pathname }} />;
  if (!isStaff) return <ErrorPage kind={403} />;
  return children;
}

/** Show the onboarding screen once, on a phone's first visit. */
function FirstVisit() {
  const nav = useNavigate();
  const loc = useLocation();
  useEffect(() => {
    let seen = true;
    try { seen = !!localStorage.getItem('fs_onboarded'); } catch { /* ignore */ }
    if (!seen && loc.pathname === '/' && window.innerWidth < 900) nav('/welcome', { replace: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

function RequireRider({ children }) {
  const { user, ready, isRider } = useAuth();
  if (!ready) return <PageLoader />;
  if (!user) return <Navigate to="/signin" replace state={{ next: '/rider' }} />;
  if (!isRider) return <ErrorPage kind={403} />;
  return children;
}

const authed = (el) => <RequireAuth>{el}</RequireAuth>;

/** When the API says we're in maintenance (503), customers see the maintenance page; staff keep working. */
function useMaintenance() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const f = () => setOn(true);
    window.addEventListener('fs:maintenance', f);
    return () => window.removeEventListener('fs:maintenance', f);
  }, []);
  return [on, () => { setOn(false); window.location.reload(); }];
}

export default function App() {
  const loc = useLocation();
  const [maintenance, retry] = useMaintenance();
  if (maintenance && !loc.pathname.startsWith('/admin') && !loc.pathname.startsWith('/signin')) return <ErrorPage kind={503} retry={retry} />;
  return (
    <>
      <FirstVisit />
      <WarmUp />
      <OfflineBar />
      <InstallPrompt />
      <ErrorBoundary resetKey={loc.pathname}>
      <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route path="/welcome" element={<Onboarding />} />
        <Route path="/signin" element={<SignIn />} />
        <Route path="/signup" element={<SignUp />} />
        <Route path="/verify" element={<Verify />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/unsubscribe" element={<Unsubscribe />} />
        <Route path="/subscribe/confirm" element={<ConfirmSubscribe />} />
        <Route path="/rider" element={<RequireRider><Rider /></RequireRider>} />
        <Route path="/payment/test" element={authed(<TestPayment />)} />

        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="market" element={<Market />} />
          <Route path="stores" element={<Stalls />} />
          <Route path="stalls" element={<Navigate to="/stores" replace />} />
          <Route path="vendors" element={<Vendors />} />
          <Route path="sales/:slug" element={<Sale />} />
          <Route path="stall/:slug" element={<Stall />} />
          <Route path="saved" element={<SavedStores />} />
          <Route path="my-mamas" element={<Navigate to="/saved" replace />} />
          <Route path="cart" element={<Cart />} />
          <Route path="legal/:doc?" element={<Legal />} />
          <Route path="track/:ref?" element={<Track />} />
          <Route path="orders" element={authed(<Orders />)} />
          <Route path="notifications" element={authed(<Notifications />)} />
          <Route path="account" element={authed(<Account />)} />
          <Route path="account/profile" element={authed(<Profile />)} />
          <Route path="account/addresses" element={authed(<Addresses />)} />
          <Route path="account/wallet" element={authed(<WalletPage />)} />
          <Route path="account/notifications-settings" element={authed(<NotificationSettings />)} />
          <Route path="account/delete" element={authed(<DeleteAccount />)} />
          <Route path="support" element={authed(<SupportList />)} />
          <Route path="support/new" element={authed(<NewTicket />)} />
          <Route path="*" element={<ErrorPage kind={404} />} />
        </Route>

        {/* Focused screens: no mobile tab bar */}
        <Route element={<Layout tabs={false} />}>
          <Route path="product/:slug" element={<Product />} />
          <Route path="checkout" element={<Checkout />} />
          <Route path="payment/callback" element={authed(<PaymentCallback />)} />
          <Route path="payment/done" element={authed(<PaymentDone />)} />
          <Route path="orders/:ref" element={authed(<OrderTrack />)} />
          <Route path="orders/:ref/receipt" element={authed(<OrderReceipt />)} />
          <Route path="support/:ref" element={authed(<TicketChat />)} />
        </Route>

        <Route path="/admin" element={<RequireStaff><AdminLayout /></RequireStaff>}>
          <Route index element={<Dashboard />} />
          <Route path="products" element={<Products />} />
          <Route path="products/new" element={<ProductEdit />} />
          <Route path="products/:id" element={<ProductEdit />} />
          <Route path="orders" element={<AdminOrders />} />
          <Route path="tickets" element={<AdminTickets />} />
          <Route path="stalls" element={<AdminStalls />} />
          <Route path="riders" element={<AdminRiders />} />
          <Route path="customers" element={<AdminCustomers />} />
          <Route path="seasons" element={<AdminSeasons />} />
          <Route path="delivery" element={<AdminDelivery />} />
          <Route path="staff" element={<AdminStaff />} />
          <Route path="messages" element={<AdminMessages />} />
          <Route path="audit" element={<AdminAudit />} />
          <Route path="settings" element={<AdminSettings />} />
          <Route path="categories" element={<AdminCategories />} />
          <Route path="prices" element={<AdminPrices />} />
          <Route path="sales" element={<AdminSales />} />
          <Route path="*" element={<ErrorPage kind={404} />} />
        </Route>
      </Routes>
      </Suspense>
      </ErrorBoundary>
    </>
  );
}
