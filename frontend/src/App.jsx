import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import Layout from './components/Layout';
import { PageLoader, Empty } from './components/ui';
import { useAuth } from './context/AuthContext';
import Home from './pages/Home';
import Market from './pages/Market';
import Stall, { Stalls, SavedStores } from './pages/Stall';
import Product from './pages/Product';
import Cart from './pages/Cart';
import Checkout from './pages/Checkout';
import { TestPayment, PaymentCallback, PaymentDone } from './pages/Payment';
import { Onboarding, SignIn, SignUp, Verify, ForgotPassword } from './pages/Auth';
import { Orders, OrderTrack, OrderReceipt } from './pages/Orders';
import { Account, Profile, Addresses, WalletPage, DeleteAccount, Notifications } from './pages/Account';
import { SupportList, NewTicket, TicketChat } from './pages/Support';
import Legal from './pages/Legal';
import Track from './pages/Track';
import AdminLayout from './admin/AdminLayout';
import { Dashboard, Products, ProductEdit, AdminOrders, AdminTickets, AdminStalls, AdminRiders, AdminCustomers, AdminSeasons, AdminDelivery } from './admin/AdminPages';
import { SearchX } from 'lucide-react';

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
  if (!isStaff) return <Navigate to="/" replace />;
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

const authed = (el) => <RequireAuth>{el}</RequireAuth>;

export default function App() {
  return (
    <>
      <FirstVisit />
      <Routes>
        <Route path="/welcome" element={<Onboarding />} />
        <Route path="/signin" element={<SignIn />} />
        <Route path="/signup" element={<SignUp />} />
        <Route path="/verify" element={<Verify />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/payment/test" element={authed(<TestPayment />)} />

        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="market" element={<Market />} />
          <Route path="stores" element={<Stalls />} />
          <Route path="stalls" element={<Navigate to="/stores" replace />} />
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
          <Route path="account/delete" element={authed(<DeleteAccount />)} />
          <Route path="support" element={authed(<SupportList />)} />
          <Route path="support/new" element={authed(<NewTicket />)} />
          <Route path="*" element={<Empty icon={SearchX} title="Page not found" text="This page doesn’t exist. Let’s get you back to the market." />} />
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
        </Route>
      </Routes>
    </>
  );
}
