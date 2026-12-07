import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

/**
 * The basket lives in the browser, so guests can shop and fill in checkout freely.
 * Prices shown here are for display only: the server re-prices everything (see /cart/quote).
 */
const CartCtx = createContext(null);
const KEY = 'fs_cart_v1';
const DRAFT_KEY = 'fs_checkout_v1';

const load = (k, fallback) => { try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full or blocked */ } };

export function CartProvider({ children }) {
  const [items, setItems] = useState(() => load(KEY, []));
  const [toast, setToast] = useState(null);

  useEffect(() => save(KEY, items), [items]);

  const notify = useCallback((msg, link) => {
    setToast({ msg, link, id: Date.now() });
    setTimeout(() => setToast((t) => (t && Date.now() - t.id >= 2400 ? null : t)), 2500);
  }, []);

  const add = useCallback((line, qty = 1) => {
    if (!line.variant_id) return;
    setItems((prev) => {
      const found = prev.find((i) => i.variant_id === line.variant_id);
      if (found) return prev.map((i) => (i.variant_id === line.variant_id ? { ...i, qty: Math.min(99, i.qty + qty) } : i));
      return [...prev, { ...line, qty }];
    });
    notify(`${line.name} added to your basket`, '/cart');
  }, [notify]);

  const setQty = useCallback((variantId, qty) => {
    setItems((prev) => (qty <= 0 ? prev.filter((i) => i.variant_id !== variantId) : prev.map((i) => (i.variant_id === variantId ? { ...i, qty: Math.min(99, qty) } : i))));
  }, []);

  const value = useMemo(() => ({
    items,
    count: items.reduce((s, i) => s + i.qty, 0),
    add, setQty,
    remove: (variantId) => setQty(variantId, 0),
    clear: () => { setItems([]); save(DRAFT_KEY, null); },
    payload: items.map((i) => ({ variant_id: i.variant_id, qty: i.qty })),
    qtyOf: (variantId) => items.find((i) => i.variant_id === variantId)?.qty || 0,
    draft: () => load(DRAFT_KEY, null),
    saveDraft: (d) => save(DRAFT_KEY, d),
    toast, notify, dismissToast: () => setToast(null),
  }), [items, add, setQty, toast, notify]);

  return <CartCtx.Provider value={value}>{children}</CartCtx.Provider>;
}

export const useCart = () => useContext(CartCtx);

/** Build a basket line from a product card or product page. */
export const lineFrom = (p, variant) => ({
  variant_id: variant?.id ?? p.variant_id,
  product_id: p.id,
  slug: p.slug,
  name: p.name,
  measure: variant?.measure ?? p.measure,
  price: variant?.price ?? p.price,
  image: p.image ?? p.images?.[0],
  stall: p.stall,
});
