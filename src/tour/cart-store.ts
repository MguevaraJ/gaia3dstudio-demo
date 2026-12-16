import { SELF_CHECKOUT_KIOSK, type SceneProduct } from './manifest';

export interface CartEntry {
  key: string;
  product: SceneProduct;
  sceneName: string;
  quantity: number;
  variantSummary?: string;
}

export interface CartUpdateOptions {
  variantSummary?: string;
  unitPrice?: number;
}

export interface CartTotals {
  itemCount: number;
  subtotal: number;
  tax: number;
  total: number;
}

export interface CartStore {
  getEntries(): CartEntry[];
  getQuantity(labelOrKey: string): number;
  getTotals(): CartTotals;
  updateQuantity(
    product: SceneProduct,
    sceneName: string,
    delta: number,
    options?: CartUpdateOptions,
  ): void;
  remove(keyOrLabel: string): void;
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

function buildEntryKey(label: string, variantSummary?: string): string {
  return variantSummary ? `${label}::${variantSummary}` : label;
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
    getQuantity(labelOrKey: string) {
      const direct = entries.get(labelOrKey);
      if (direct) return direct.quantity;
      let total = 0;
      for (const entry of entries.values()) {
        if (entry.product.label === labelOrKey) total += entry.quantity;
      }
      return total;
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
    updateQuantity(
      product: SceneProduct,
      sceneName: string,
      delta: number,
      options?: CartUpdateOptions,
    ) {
      const variantSummary = options?.variantSummary?.trim() || undefined;
      const key = buildEntryKey(product.label, variantSummary);
      const existing = entries.get(key);
      const nextQty = (existing?.quantity ?? 0) + delta;
      if (nextQty <= 0) {
        if (!existing) return;
        entries.delete(key);
      } else {
        const pricedProduct =
          options?.unitPrice !== undefined && options.unitPrice !== product.price
            ? { ...product, price: options.unitPrice }
            : product;
        entries.set(key, {
          key,
          product: pricedProduct,
          sceneName: existing?.sceneName ?? sceneName,
          quantity: nextQty,
          variantSummary,
        });
      }
      notify();
    },
    remove(keyOrLabel: string) {
      if (entries.delete(keyOrLabel)) {
        notify();
        return;
      }
      let removed = false;
      for (const [key, entry] of entries.entries()) {
        if (entry.product.label === keyOrLabel) {
          entries.delete(key);
          removed = true;
        }
      }
      if (removed) notify();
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
