import { formatUsd, type CartEntry, type CartTotals } from '../tour/cart-store';
import type { SceneProduct } from '../tour/manifest';
import { getProductPreview } from '../viewer/product-model';
import { detectCardBrand, lastFourDigits, type CardFormData, type CardFormErrors } from './payment-validator';

export interface CatalogProductItem {
  product: SceneProduct;
  sceneName: string;
}

export interface ReceiptSnapshot {
  orderId: string;
  paidAt: string;
  holder: string;
  brand: string;
  last4: string;
  entries: CartEntry[];
  totals: CartTotals;
}

export function renderWelcomeView(totals: CartTotals): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'kiosk-welcome';
  const badgeText = totals.itemCount > 0
    ? `${totals.itemCount} ${totals.itemCount === 1 ? 'artículo listo' : 'artículos listos'} · ${formatUsd(totals.total)}`
    : 'Catálogo interactivo disponible en pantalla';
  wrap.innerHTML = `
    <div class="kiosk-welcome-emblem" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
        <rect x="6" y="2" width="12" height="20" rx="2.5"/>
        <path d="M9 7h6M9 11h6M12 17h.01"/>
      </svg>
    </div>
    <p class="kiosk-overline">Terminal de Autoservicio</p>
    <h2 class="kiosk-welcome-title">Autopago Gaia</h2>
    <p class="kiosk-welcome-sub">Toca la pantalla para revisar tu carrito, agregar artículos y pagar con tarjeta.</p>
    <div class="kiosk-welcome-pill">${badgeText}</div>
    <span class="kiosk-cta-btn">Tocar para iniciar →</span>
  `;
  return wrap;
}

export function renderCartAndCatalogView(
  entries: CartEntry[],
  totals: CartTotals,
  catalog: CatalogProductItem[],
  showCatalog: boolean,
  callbacks: {
    onToggleCatalog: (open: boolean) => void;
    onDelta: (product: SceneProduct, sceneName: string, delta: number) => void;
    onRemove: (label: string) => void;
    onContinue: () => void;
  },
): HTMLElement {
  const root = document.createElement('div');
  root.className = 'kiosk-step';

  const switchBar = document.createElement('div');
  switchBar.className = 'kiosk-segmented';
  const cartBtn = document.createElement('button');
  cartBtn.type = 'button';
  cartBtn.dataset.active = String(!showCatalog);
  cartBtn.textContent = `Tu Carrito (${totals.itemCount})`;
  cartBtn.addEventListener('click', () => callbacks.onToggleCatalog(false));

  const catBtn = document.createElement('button');
  catBtn.type = 'button';
  catBtn.dataset.active = String(showCatalog);
  catBtn.textContent = 'Productos';
  catBtn.addEventListener('click', () => callbacks.onToggleCatalog(true));
  switchBar.append(cartBtn, catBtn);

  const list = document.createElement('div');
  list.className = 'kiosk-scroll-area';

  if (showCatalog) {
    for (const { product, sceneName } of catalog) {
      const inCart = entries.find((e) => e.product.label === product.label)?.quantity ?? 0;
      const row = document.createElement('div');
      row.className = 'kiosk-item-row';
      const thumb = getProductPreview(product.model);
      row.innerHTML = `
        <div class="kiosk-item-thumb">${thumb ? `<img src="${thumb}" alt="">` : ''}</div>
        <div class="kiosk-item-meta">
          <strong>${product.label}</strong>
          <span>${sceneName} · ${formatUsd(product.price)}${inCart > 0 ? ` · En carrito: ${inCart}` : ''}</span>
        </div>
      `;
      const addBtn = document.createElement('button');
      addBtn.type = 'button';
      addBtn.className = 'kiosk-mini-add';
      addBtn.dataset.inCart = String(inCart > 0);
      addBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
      addBtn.title = `Agregar ${product.label}`;
      addBtn.setAttribute('aria-label', `Agregar ${product.label}`);
      addBtn.addEventListener('click', () => callbacks.onDelta(product, sceneName, 1));
      row.append(addBtn);
      list.append(row);
    }
  } else if (!entries.length) {
    const empty = document.createElement('div');
    empty.className = 'kiosk-empty-box';
    empty.innerHTML = `<p>No tienes productos cargados todavía.</p>`;
    const openCat = document.createElement('button');
    openCat.type = 'button';
    openCat.className = 'kiosk-secondary-btn';
    openCat.textContent = 'Explorar catálogo en pantalla';
    openCat.addEventListener('click', () => callbacks.onToggleCatalog(true));
    empty.append(openCat);
    list.append(empty);
  } else {
    for (const entry of entries) {
      const row = document.createElement('div');
      row.className = 'kiosk-item-row';
      const thumb = getProductPreview(entry.product.model);
      row.innerHTML = `
        <div class="kiosk-item-thumb">${thumb ? `<img src="${thumb}" alt="">` : ''}</div>
        <div class="kiosk-item-meta">
          <strong>${entry.product.label}</strong>
          <span>${formatUsd(entry.product.price)} c/u · Subtotal ${formatUsd(entry.product.price * entry.quantity)}</span>
        </div>
      `;
      const qtyBox = document.createElement('div');
      qtyBox.className = 'kiosk-qty-box';
      const minus = document.createElement('button');
      minus.type = 'button';
      minus.textContent = '−';
      minus.setAttribute('aria-label', `Restar ${entry.product.label}`);
      minus.addEventListener('click', () => callbacks.onDelta(entry.product, entry.sceneName, -1));
      const qty = document.createElement('span');
      qty.textContent = String(entry.quantity);
      const plus = document.createElement('button');
      plus.type = 'button';
      plus.textContent = '+';
      plus.setAttribute('aria-label', `Sumar ${entry.product.label}`);
      plus.addEventListener('click', () => callbacks.onDelta(entry.product, entry.sceneName, 1));
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'kiosk-del-btn';
      del.textContent = '✕';
      del.title = `Eliminar ${entry.product.label}`;
      del.setAttribute('aria-label', `Eliminar ${entry.product.label}`);
      del.addEventListener('click', () => callbacks.onRemove(entry.product.label));
      qtyBox.append(minus, qty, plus, del);
      row.append(qtyBox);
      list.append(row);
    }
  }

  const footer = document.createElement('div');
  footer.className = 'kiosk-totals-footer';
  footer.innerHTML = `
    <div class="kiosk-summary-lines">
      <div><span>Subtotal</span><span>${formatUsd(totals.subtotal)}</span></div>
      <div><span>IVA (16%)</span><span>${formatUsd(totals.tax)}</span></div>
      <div class="kiosk-summary-total"><span>Total USD</span><strong>${formatUsd(totals.total)}</strong></div>
    </div>
  `;
  const payBtn = document.createElement('button');
  payBtn.type = 'button';
  payBtn.className = 'kiosk-cta-btn';
  payBtn.disabled = totals.itemCount === 0;
  payBtn.textContent = totals.itemCount > 0 ? `Pagar con tarjeta · ${formatUsd(totals.total)} →` : 'Agrega productos para pagar';
  payBtn.addEventListener('click', callbacks.onContinue);
  footer.append(payBtn);

  root.append(switchBar, list, footer);
  return root;
}

export function renderReceiptView(receipt: ReceiptSnapshot, onFinish: () => void): HTMLElement {
  const root = document.createElement('div');
  root.className = 'kiosk-step';
  const itemsHtml = receipt.entries.map((e) =>
    `<li><span>${e.quantity}× ${e.product.label}</span><strong>${formatUsd(e.product.price * e.quantity)}</strong></li>`,
  ).join('');
  root.innerHTML = `
    <div class="kiosk-scroll-area">
      <div class="kiosk-ticket">
        <div class="kiosk-ticket-badge">✓ PAGO APROBADO</div>
        <h3>Comprobante Digital</h3>
        <p class="kiosk-ticket-meta">Orden <strong>${receipt.orderId}</strong> · ${receipt.paidAt}</p>
        <p class="kiosk-ticket-meta">${receipt.brand} •••• ${receipt.last4} · ${receipt.holder}</p>
        <ul class="kiosk-ticket-items">${itemsHtml}</ul>
        <div class="kiosk-ticket-totals">
          <div><span>Subtotal</span><span>${formatUsd(receipt.totals.subtotal)}</span></div>
          <div><span>IVA (16%)</span><span>${formatUsd(receipt.totals.tax)}</span></div>
          <div class="kiosk-summary-total"><span>Total Pagado</span><strong>${formatUsd(receipt.totals.total)}</strong></div>
        </div>
        <p class="kiosk-ticket-note">Retira tu recibo impreso en la ranura inferior del tótem.</p>
      </div>
    </div>
  `;
  const doneBtn = document.createElement('button');
  doneBtn.type = 'button';
  doneBtn.className = 'kiosk-cta-btn';
  doneBtn.textContent = 'Finalizar y seguir recorriendo';
  doneBtn.addEventListener('click', onFinish);
  root.append(doneBtn);
  return root;
}
