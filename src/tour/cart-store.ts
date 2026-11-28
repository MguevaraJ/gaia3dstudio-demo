import { SELF_CHECKOUT_KIOSK, type SceneProduct } from './manifest';

export interface CartEntry {
  product: SceneProduct;
  sceneName: string;
  quantity: number;
}

export interface CartTotals {
  itemCount: number;
  subtotal: number;
  tax: number;
  total: number;
}

export interface CartStore {
  getEntries(): CartEntry[];
  getQuantity(label: string): number;
  getTotals(): CartTotals;
  updateQuantity(product: SceneProduct, sceneName: string, delta: number): void;
  remove(label: string): void;
  clear(): void;
  subscribe(listener: () => void): () => void;
}

const usdFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
});

export function formatUsd(amount: number): string {
  return usdFormatter.format(amount);
}

export function createCartStore(): CartStore {
  const entries = new Map<string, CartEntry>();
  const listeners = new Set<() => void>();

  function notify() {
    for (const listener of listeners) listener();
  }

  return {
    getEntries() {
      return Array.from(entries.values());
    },
    getQuantity(label: string) {
      return entries.get(label)?.quantity ?? 0;
    },
    getTotals() {
      let itemCount = 0;
      let subtotal = 0;
      for (const { product, quantity } of entries.values()) {
        itemCount += quantity;
        subtotal += product.price * quantity;
      }
      const tax = Math.round(subtotal * SELF_CHECKOUT_KIOSK.taxRate * 100) / 100;
      const total = Math.round((subtotal + tax) * 100) / 100;
      return { itemCount, subtotal, tax, total };
    },
    updateQuantity(product: SceneProduct, sceneName: string, delta: number) {
      const existing = entries.get(product.label);
      const nextQty = (existing?.quantity ?? 0) + delta;
      if (nextQty <= 0) {
        if (!existing) return;
        entries.delete(product.label);
      } else {
        entries.set(product.label, {
          product,
          sceneName: existing?.sceneName ?? sceneName,
          quantity: nextQty,
        });
      }
      notify();
    },
    remove(label: string) {
      if (entries.delete(label)) notify();
    },
    clear() {
      if (!entries.size) return;
      entries.clear();
      notify();
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
