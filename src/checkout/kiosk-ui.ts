import { formatUsd, type CartStore } from '../tour/cart-store';
import type { KioskLedState } from './kiosk-model';
import {
  createDemoOrderId, DEMO_CARD, detectCardBrand, formatCardNumber,
  formatCvv, formatExpiry, lastFourDigits, validateCardForm,
  type CardFormData, type CardFormErrors,
} from './payment-validator';
import {
  renderCartAndCatalogView, renderReceiptView, renderWelcomeView,
  type CatalogProductItem, type ReceiptSnapshot,
} from './kiosk-views';

type KioskStep = 'welcome' | 'cart' | 'payment' | 'processing' | 'receipt';

export interface KioskUiOptions {
  cartStore: CartStore;
  catalog: CatalogProductItem[];
  getVisitorName: () => string;
  isFocused: () => boolean;
  onRequestFocus: () => void;
  onRequestExit: () => void;
  onLedChange: (state: KioskLedState) => void;
  onCardReaderChange: (active: boolean) => void;
  onReceiptChange: (visible: boolean) => void;
}

export function createKioskUi(options: KioskUiOptions) {
  const {
    cartStore, catalog, getVisitorName, isFocused,
    onRequestFocus, onRequestExit, onLedChange, onCardReaderChange, onReceiptChange,
  } = options;

  const screen = document.createElement('section');
  screen.className = 'kiosk-screen';
  screen.setAttribute('aria-label', 'Pantalla táctil de Autopago Gaia');

  const topbar = document.createElement('header');
  topbar.className = 'kiosk-topbar';
  const exitBtn = document.createElement('button');
  exitBtn.type = 'button';
  exitBtn.className = 'kiosk-exit-btn';
  exitBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>';
  exitBtn.title = 'Alejarse';
  exitBtn.setAttribute('aria-label', 'Alejarse');
  exitBtn.hidden = true;
  exitBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    onRequestExit();
  });
  const brandTitle = document.createElement('span');
  brandTitle.className = 'kiosk-topbar-brand';
  brandTitle.innerHTML = '<i aria-hidden="true"></i> GAIA POS · T02';
  topbar.append(exitBtn, brandTitle);

  const body = document.createElement('div');
  body.className = 'kiosk-body';

  const glassSheen = document.createElement('div');
  glassSheen.className = 'kiosk-glass-sheen';
  glassSheen.setAttribute('aria-hidden', 'true');

  screen.append(topbar, body, glassSheen);

  let step: KioskStep = 'welcome';
  let showCatalog = false;
  let processingMessage = 'Conectando con el banco emisor…';
  let receipt: ReceiptSnapshot | undefined;
  let timers: number[] = [];
  const formData: CardFormData = { holder: '', number: '', expiry: '', cvv: '' };
  let formErrors: CardFormErrors = {};

  function clearTimers() {
    for (const id of timers) window.clearTimeout(id);
    timers = [];
  }

  function spawnRipple(clientX: number, clientY: number) {
    const rect = screen.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const ripple = document.createElement('span');
    ripple.className = 'kiosk-touch-ripple';
    ripple.style.left = `${((clientX - rect.left) / rect.width) * 100}%`;
    ripple.style.top = `${((clientY - rect.top) / rect.height) * 100}%`;
    screen.append(ripple);
    window.setTimeout(() => ripple.remove(), 460);
  }

  let dragScrollEl: HTMLElement | null = null;
  let dragStartY = 0;
  let dragStartScroll = 0;
  let dragMoved = false;

  for (const evt of ['mousedown', 'touchstart', 'pointerdown', 'wheel'] as const) {
    screen.addEventListener(evt, (event) => {
      event.stopPropagation();
      if (evt === 'pointerdown' && event instanceof PointerEvent) {
        spawnRipple(event.clientX, event.clientY);
        const target = event.target as HTMLElement;
        const scrollArea = target.closest<HTMLElement>('.kiosk-scroll-area');
        if (scrollArea && !target.closest('input, textarea, select')) {
          dragScrollEl = scrollArea;
          dragStartY = event.clientY;
          dragStartScroll = scrollArea.scrollTop;
          dragMoved = false;
        }
      }
    }, { passive: evt === 'touchstart' || evt === 'wheel' });
  }

  window.addEventListener('pointermove', (event) => {
    if (!dragScrollEl) return;
    const dy = event.clientY - dragStartY;
    if (!dragMoved && Math.abs(dy) > 5) {
      dragMoved = true;
      dragScrollEl.dataset.dragging = 'true';
    }
    if (dragMoved) {
      dragScrollEl.scrollTop = dragStartScroll - dy;
    }
  });

  function stopDragScroll() {
    if (!dragScrollEl) return;
    delete dragScrollEl.dataset.dragging;
    dragScrollEl = null;
  }
  window.addEventListener('pointerup', stopDragScroll);
  window.addEventListener('pointercancel', stopDragScroll);

  screen.addEventListener('click', (event) => {
    if (dragMoved) {
      dragMoved = false;
      event.stopPropagation();
      event.preventDefault();
      return;
    }
  }, true);

  screen.addEventListener('click', (event) => {
    event.stopPropagation();
    if (!isFocused()) {
      onRequestFocus();
    } else if (step === 'welcome') {
      setStep('cart');
    }
  });

  screen.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') event.stopPropagation();
  });

  function setStep(next: KioskStep) {
    clearTimers();
    step = next;
    if (next === 'welcome') {
      onLedChange('idle');
      onCardReaderChange(false);
      onReceiptChange(false);
    } else if (next === 'cart') {
      showCatalog = cartStore.getTotals().itemCount === 0;
      onLedChange('active');
      onCardReaderChange(false);
      onReceiptChange(false);
    } else if (next === 'payment') {
      if (!formData.holder.trim() && getVisitorName()) formData.holder = getVisitorName();
      formErrors = {};
      onLedChange('active');
      onCardReaderChange(true);
    } else if (next === 'processing') {
      onLedChange('processing');
      onCardReaderChange(false);
    } else if (next === 'receipt') {
      onLedChange('success');
      onCardReaderChange(false);
      onReceiptChange(true);
    }
    render();
  }

  function renderPaymentView(): HTMLElement {
    const totals = cartStore.getTotals();
    const wrap = document.createElement('form');
    wrap.className = 'kiosk-step kiosk-pay-form';
    wrap.noValidate = true;

    const headActions = document.createElement('div');
    headActions.className = 'kiosk-pay-top';
    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'kiosk-link-btn';
    backBtn.textContent = '← Volver al carrito';
    backBtn.addEventListener('click', () => setStep('cart'));

    const demoBtn = document.createElement('button');
    demoBtn.type = 'button';
    demoBtn.className = 'kiosk-demo-chip';
    demoBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/></svg>';
    demoBtn.title = 'Autocompletar tarjeta de demostración';
    demoBtn.setAttribute('aria-label', 'Autocompletar tarjeta de demostración');
    demoBtn.addEventListener('click', () => {
      formData.holder = getVisitorName() || DEMO_CARD.defaultHolder;
      formData.number = DEMO_CARD.number;
      formData.expiry = DEMO_CARD.expiry;
      formData.cvv = DEMO_CARD.cvv;
      formErrors = {};
      render();
    });
    headActions.append(backBtn, demoBtn);

    const cardVisual = document.createElement('div');
    cardVisual.className = 'kiosk-card-visual';
    const updateVisual = () => {
      const brand = detectCardBrand(formData.number);
      cardVisual.innerHTML = `
        <div class="kiosk-card-visual-top"><span class="kiosk-chip"></span><strong>${brand}</strong></div>
        <div class="kiosk-card-visual-num">${formData.number || '•••• •••• •••• ••••'}</div>
        <div class="kiosk-card-visual-bot">
          <span>${(formData.holder || 'NOMBRE DEL TITULAR').toUpperCase()}</span>
          <span>${formData.expiry || 'MM/AA'}</span>
        </div>
      `;
    };
    updateVisual();

    const fields = document.createElement('div');
    fields.className = 'kiosk-fields';
    fields.innerHTML = `
      <label class="kiosk-field">
        <span>Titular de la tarjeta</span>
        <input name="holder" type="text" autocomplete="cc-name" maxlength="40" placeholder="Ej. María Pérez" value="${formData.holder.replace(/"/g, '&quot;')}">
        ${formErrors.holder ? `<small>${formErrors.holder}</small>` : ''}
      </label>
      <label class="kiosk-field">
        <span>Número de tarjeta</span>
        <input name="number" type="text" inputmode="numeric" autocomplete="cc-number" maxlength="19" placeholder="4532 •••• •••• ••••" value="${formData.number}">
        ${formErrors.number ? `<small>${formErrors.number}</small>` : ''}
      </label>
      <div class="kiosk-field-row">
        <label class="kiosk-field">
          <span>Vencimiento</span>
          <input name="expiry" type="text" inputmode="numeric" autocomplete="cc-exp" maxlength="5" placeholder="MM/AA" value="${formData.expiry}">
          ${formErrors.expiry ? `<small>${formErrors.expiry}</small>` : ''}
        </label>
        <label class="kiosk-field">
          <span>CVV</span>
          <input name="cvv" type="password" inputmode="numeric" autocomplete="cc-csc" maxlength="4" placeholder="•••" value="${formData.cvv}">
          ${formErrors.cvv ? `<small>${formErrors.cvv}</small>` : ''}
        </label>
      </div>
    `;

    const holderIn = fields.querySelector<HTMLInputElement>('input[name="holder"]')!;
    const numberIn = fields.querySelector<HTMLInputElement>('input[name="number"]')!;
    const expiryIn = fields.querySelector<HTMLInputElement>('input[name="expiry"]')!;
    const cvvIn = fields.querySelector<HTMLInputElement>('input[name="cvv"]')!;

    holderIn.addEventListener('input', () => { formData.holder = holderIn.value; updateVisual(); });
    numberIn.addEventListener('input', () => {
      formData.number = formatCardNumber(numberIn.value);
      numberIn.value = formData.number;
      formData.cvv = formatCvv(formData.cvv, detectCardBrand(formData.number));
      cvvIn.value = formData.cvv;
      updateVisual();
    });
    expiryIn.addEventListener('input', () => {
      formData.expiry = formatExpiry(expiryIn.value);
      expiryIn.value = formData.expiry;
      updateVisual();
    });
    cvvIn.addEventListener('input', () => {
      formData.cvv = formatCvv(cvvIn.value, detectCardBrand(formData.number));
      cvvIn.value = formData.cvv;
    });

    const submit = document.createElement('button');
    submit.type = 'submit';
    submit.className = 'kiosk-cta-btn';
    submit.textContent = `Confirmar pago · ${formatUsd(totals.total)}`;

    wrap.addEventListener('submit', (e) => {
      e.preventDefault();
      if (totals.itemCount === 0) { setStep('cart'); return; }
      formErrors = validateCardForm(formData);
      if (Object.keys(formErrors).length > 0) { render(); return; }
      startPaymentProcessing();
    });

    const scroll = document.createElement('div');
    scroll.className = 'kiosk-scroll-area';
    scroll.append(headActions, cardVisual, fields);
    wrap.append(scroll, submit);
    return wrap;
  }

  function startPaymentProcessing() {
    const entriesSnapshot = cartStore.getEntries();
    const totalsSnapshot = cartStore.getTotals();
    const brand = detectCardBrand(formData.number);
    const last4 = lastFourDigits(formData.number);
    processingMessage = 'Conectando con la red bancaria…';
    setStep('processing');

    timers.push(window.setTimeout(() => {
      processingMessage = `Autorizando ${brand} •••• ${last4}…`;
      render();
    }, 800));

    timers.push(window.setTimeout(() => {
      receipt = {
        orderId: createDemoOrderId(),
        paidAt: new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }),
        holder: formData.holder.trim(),
        brand,
        last4,
        entries: entriesSnapshot,
        totals: totalsSnapshot,
      };
      formData.number = '';
      formData.expiry = '';
      formData.cvv = '';
      cartStore.clear();
      setStep('receipt');
    }, 1650));
  }

  function render(preserveScroll = false) {
    const prevScroll = preserveScroll
      ? body.querySelector<HTMLElement>('.kiosk-scroll-area')?.scrollTop ?? 0
      : 0;
    exitBtn.hidden = !isFocused();
    screen.dataset.focused = String(isFocused());
    const totals = cartStore.getTotals();

    if (!isFocused() || step === 'welcome') {
      body.replaceChildren(renderWelcomeView(totals));
      return;
    }
    if (step === 'cart') {
      const view = renderCartAndCatalogView(
        cartStore.getEntries(),
        totals,
        catalog,
        showCatalog,
        {
          onToggleCatalog: (open) => { showCatalog = open; render(false); },
          onDelta: (product, sceneName, delta) => cartStore.updateQuantity(product, sceneName, delta),
          onRemove: (label) => cartStore.remove(label),
          onContinue: () => setStep('payment'),
        },
      );
      body.replaceChildren(view);
      if (preserveScroll && prevScroll > 0) {
        const nextScrollArea = view.querySelector<HTMLElement>('.kiosk-scroll-area');
        if (nextScrollArea) nextScrollArea.scrollTop = prevScroll;
      }
      return;
    }
    if (step === 'payment') {
      const view = renderPaymentView();
      body.replaceChildren(view);
      if (preserveScroll && prevScroll > 0) {
        const nextScrollArea = view.querySelector<HTMLElement>('.kiosk-scroll-area');
        if (nextScrollArea) nextScrollArea.scrollTop = prevScroll;
      }
      return;
    }
    if (step === 'processing') {
      const box = document.createElement('div');
      box.className = 'kiosk-processing';
      box.innerHTML = `<div class="kiosk-spinner" aria-hidden="true"></div><h3>Procesando pago</h3><p>${processingMessage}</p>`;
      body.replaceChildren(box);
      return;
    }
    if (step === 'receipt' && receipt) {
      body.replaceChildren(renderReceiptView(receipt, () => {
        receipt = undefined;
        setStep('welcome');
        onRequestExit();
      }));
    }
  }

  cartStore.subscribe(() => {
    if (step !== 'processing' && step !== 'receipt') render(true);
  });
  render();

  return {
    element: screen,
    handleFocusChange(focused: boolean) {
      if (focused && step === 'welcome') setStep('cart');
      else if (!focused && step !== 'processing') {
        onCardReaderChange(false);
        render();
      } else render();
    },
  };
}
