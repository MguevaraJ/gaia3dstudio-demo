import { formatUsd, type CartStore } from '../tour/cart-store';
import { SELF_CHECKOUT_KIOSK, type SceneProduct } from '../tour/manifest';
import { bindLazyImage, runWhenIdle } from '../viewer/network-loader';
import {
  getProductPreview,
  PRODUCT_COLOR_VARIANTS,
  showProductModel,
  type ProductColorVariant,
} from '../viewer/product-model';

export interface ProductsControllerOptions {
  panel: HTMLElement;
  tab: HTMLButtonElement;
  catalog: HTMLElement;
  sceneHeading: HTMLElement;
  statusText: HTMLElement;
  list: HTMLElement;
  cartStore: CartStore;
  cartView: HTMLElement;
  cartOpenButton: HTMLButtonElement;
  cartCountBadge?: HTMLElement | null;
  cartBackButton: HTMLButtonElement;
  cartTitle: HTMLElement;
  cartEmpty: HTMLElement;
  cartList: HTMLElement;
  cartSummary: HTMLElement;
  cartCheckoutButton: HTMLButtonElement;
  detail: HTMLElement;
  backButton: HTMLButtonElement;
  detailAddButton: HTMLButtonElement;
  title: HTMLElement;
  description: HTMLElement;
  material: HTMLElement;
  figure: HTMLElement;
  modelContainer: HTMLElement;
  fallback: HTMLElement;
  canOpen: () => boolean;
  onSelectProduct: (product: SceneProduct | undefined) => void;
  onGoToCheckout: () => void;
}

export function createProductsController(options: ProductsControllerOptions) {
  const {
    panel, tab, catalog, sceneHeading, statusText, list, cartStore,
    cartView, cartOpenButton, cartCountBadge, cartBackButton,
    cartTitle, cartEmpty, cartList, cartSummary, cartCheckoutButton,
    detail, backButton, detailAddButton, title, description,
    material, figure, modelContainer, fallback, canOpen, onSelectProduct, onGoToCheckout,
  } = options;

  let currentSceneName = '';
  let currentProducts: SceneProduct[] = [];
  let cardButtons: HTMLButtonElement[] = [];
  let addButtons = new Map<string, HTMLButtonElement>();
  let selectedButton: HTMLButtonElement | undefined;
  let activeProduct: SceneProduct | undefined;
  let modelHandle: ReturnType<typeof showProductModel> | undefined;
  let pendingPreviewTasks: Array<() => void> = [];
  let cancelIdlePreviews: (() => void) | undefined;
  const colorsContainer = detail.querySelector<HTMLElement>('#gaia-product-colors');

  function flushPreviews(immediate = false) {
    if (!pendingPreviewTasks.length) return;
    cancelIdlePreviews?.();
    if (immediate) {
      while (pendingPreviewTasks.length) {
        pendingPreviewTasks.shift()?.();
      }
      return;
    }
    const step = () => {
      const task = pendingPreviewTasks.shift();
      if (!task) return;
      task();
      if (pendingPreviewTasks.length) {
        cancelIdlePreviews = runWhenIdle(step, 900);
      }
    };
    cancelIdlePreviews = runWhenIdle(step, 900);
  }

  function renderColorControls() {
    if (!colorsContainer) return;
    const buttons = PRODUCT_COLOR_VARIANTS.map((variant: ProductColorVariant, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'gaia-color-btn';
      btn.style.setProperty('--swatch', variant.swatch);
      btn.setAttribute('aria-pressed', String(idx === 0));
      btn.setAttribute('aria-label', `Color ${variant.label}`);
      btn.title = variant.label;

      btn.addEventListener('click', () => {
        for (const sibling of buttons) {
          sibling.setAttribute('aria-pressed', String(sibling === btn));
        }
        modelHandle?.setVariant(variant);
      });
      return btn;
    });
    colorsContainer.replaceChildren(...buttons);
  }

  function updateAddButtonState(button: HTMLButtonElement, product: SceneProduct) {
    const qty = cartStore.getQuantity(product.label);
    button.dataset.inCart = String(qty > 0);
    const label = qty > 0
      ? `Agregar otra unidad de ${product.label} al carrito (actualmente ${qty})`
      : `Agregar ${product.label} al carrito`;
    button.title = label;
    button.setAttribute('aria-label', label);
  }

  function syncCartUI() {
    const entries = cartStore.getEntries();
    const totals = cartStore.getTotals();

    if (cartCountBadge) {
      cartCountBadge.textContent = String(totals.itemCount);
      cartCountBadge.hidden = totals.itemCount === 0;
    }

    for (const product of currentProducts) {
      const btn = addButtons.get(product.label);
      if (btn) updateAddButtonState(btn, product);
    }
    if (activeProduct) {
      const qty = cartStore.getQuantity(activeProduct.label);
      const priceStr = formatUsd(activeProduct.price);
      detailAddButton.textContent = qty > 0
        ? `✓ En carrito (${qty}) · +1`
        : `+ Agregar · ${priceStr}`;
      detailAddButton.dataset.inCart = String(qty > 0);
    }

    const hasItems = entries.length > 0;
    cartEmpty.hidden = hasItems;
    cartList.hidden = !hasItems;
    cartSummary.hidden = !hasItems;

    if (hasItems) {
      cartSummary.innerHTML = `
        <div><span>Subtotal</span><span>${formatUsd(totals.subtotal)}</span></div>
        <div><span>IVA (16%)</span><span>${formatUsd(totals.tax)}</span></div>
        <div class="gaia-cart-summary-total"><span>Total estimado</span><strong>${formatUsd(totals.total)}</strong></div>
      `;
    }

    cartCheckoutButton.hidden = !SELF_CHECKOUT_KIOSK.enabled;
    cartCheckoutButton.textContent = hasItems
      ? `Ir al Autopago (${formatUsd(totals.total)}) →`
      : 'Ir al Autopago en Paseo central →';

    cartList.replaceChildren(...entries.map((entry) => {
      const item = document.createElement('li');
      item.className = 'gaia-cart-item';

      const media = document.createElement('div');
      media.className = 'gaia-cart-item-media';
      const previewUrl = getProductPreview(entry.product.model);
      if (previewUrl) {
        const img = document.createElement('img');
        img.className = 'gaia-cart-item-img';
        img.src = previewUrl;
        img.alt = entry.product.label;
        media.append(img);
      }

      const info = document.createElement('div');
      info.className = 'gaia-cart-item-info';

      const name = document.createElement('span');
      name.className = 'gaia-product-card-title';
      name.textContent = entry.variantSummary
        ? `${entry.product.label} · ${entry.variantSummary}`
        : entry.product.label;

      const meta = document.createElement('span');
      meta.className = 'gaia-product-card-meta';
      meta.textContent = `${formatUsd(entry.product.price)} c/u · ${formatUsd(entry.product.price * entry.quantity)}`;

      info.append(name, meta);

      const controls = document.createElement('div');
      controls.className = 'gaia-cart-item-controls';

      const minus = document.createElement('button');
      minus.type = 'button';
      minus.className = 'gaia-cart-qty-btn';
      minus.textContent = '−';
      minus.setAttribute('aria-label', `Quitar una unidad de ${entry.product.label}`);
      minus.addEventListener('click', () =>
        cartStore.updateQuantity(entry.product, entry.sceneName, -1, {
          variantSummary: entry.variantSummary,
          unitPrice: entry.product.price,
        }),
      );

      const qtyText = document.createElement('span');
      qtyText.className = 'gaia-cart-qty';
      qtyText.textContent = String(entry.quantity);

      const plus = document.createElement('button');
      plus.type = 'button';
      plus.className = 'gaia-cart-qty-btn';
      plus.textContent = '+';
      plus.setAttribute('aria-label', `Sumar una unidad de ${entry.product.label}`);
      plus.addEventListener('click', () =>
        cartStore.updateQuantity(entry.product, entry.sceneName, 1, {
          variantSummary: entry.variantSummary,
          unitPrice: entry.product.price,
        }),
      );

      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'gaia-cart-remove-btn';
      remove.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M10 11v6M14 11v6"/></svg>';
      const removeLabel = `Eliminar ${entry.product.label} del carrito`;
      remove.title = removeLabel;
      remove.setAttribute('aria-label', removeLabel);
      remove.addEventListener('click', () => cartStore.remove(entry.key));

      controls.append(minus, qtyText, plus);
      item.append(media, info, controls, remove);
      return item;
    }));
  }

  function openCart() {
    const hadActive = Boolean(activeProduct);
    modelHandle?.dispose();
    modelHandle = undefined;
    modelContainer.replaceChildren();
    activeProduct = undefined;
    selectedButton = undefined;
    detail.hidden = true;
    catalog.hidden = true;
    cartView.hidden = false;
    cartList.scrollTop = 0;
    panel.scrollTop = 0;
    cartTitle.focus({ preventScroll: true });
    if (hadActive) onSelectProduct(undefined);
  }

  function reset(restoreFocus = false, notify = true) {
    const hadActive = Boolean(activeProduct);
    modelHandle?.dispose();
    modelHandle = undefined;
    modelContainer.replaceChildren();
    detail.hidden = true;
    catalog.hidden = true;
    cartView.hidden = false;
    if (restoreFocus && selectedButton?.isConnected) {
      selectedButton.focus();
    }
    selectedButton = undefined;
    activeProduct = undefined;
    if (notify && hadActive) onSelectProduct(undefined);
  }

  function open(product: SceneProduct, button?: HTMLButtonElement) {
    if (!canOpen()) return false;
    reset(false, false);
    const index = currentProducts.indexOf(product);
    selectedButton = button ?? (index >= 0 ? cardButtons[index] : undefined);
    activeProduct = product;
    title.textContent = `${product.label} · ${formatUsd(product.price)}`;
    description.textContent = product.description;
    material.textContent = product.material;
    syncCartUI();
    catalog.hidden = true;
    cartView.hidden = true;
    detail.hidden = false;
    figure.hidden = false;
    fallback.hidden = true;
    try {
      modelHandle = showProductModel(modelContainer, product.model);
      renderColorControls();
    } catch {
      figure.hidden = true;
      fallback.hidden = false;
    }
    panel.scrollTop = 0;
    title.focus({ preventScroll: true });
    onSelectProduct(product);
    return true;
  }

  function setScene(sceneName: string, products: SceneProduct[]) {
    reset();
    currentSceneName = sceneName;
    currentProducts = products;
    sceneHeading.textContent = sceneName;
    cardButtons = [];
    addButtons = new Map();
    cancelIdlePreviews?.();
    pendingPreviewTasks = [];

    list.replaceChildren(...products.map((product) => {
      const item = document.createElement('li');
      item.className = 'gaia-product-card';

      const mainButton = document.createElement('button');
      mainButton.type = 'button';
      mainButton.className = 'gaia-product-card-main';

      const media = document.createElement('div');
      media.className = 'gaia-product-card-media';
      const img = document.createElement('img');
      img.className = 'gaia-product-card-img';
      img.alt = product.label;
      img.decoding = 'async';
      img.loading = 'lazy';
      media.append(img);
      pendingPreviewTasks.push(() => {
        const previewUrl = getProductPreview(product.model);
        if (previewUrl) bindLazyImage(img, previewUrl);
      });

      const info = document.createElement('div');
      info.className = 'gaia-product-card-info';

      const name = document.createElement('span');
      name.className = 'gaia-product-card-title';
      name.textContent = product.label;

      const priceTag = document.createElement('span');
      priceTag.className = 'gaia-product-card-price';
      priceTag.textContent = formatUsd(product.price);

      const desc = document.createElement('span');
      desc.className = 'gaia-product-card-desc';
      desc.textContent = product.description;

      info.append(name, priceTag, desc);
      mainButton.append(media, info);
      mainButton.addEventListener('click', () => open(product, mainButton));
      cardButtons.push(mainButton);

      const addButton = document.createElement('button');
      addButton.type = 'button';
      addButton.className = 'gaia-product-card-add';
      addButton.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M12 5v14M5 12h14"/></svg>';
      updateAddButtonState(addButton, product);
      addButton.addEventListener('click', (event) => {
        event.stopPropagation();
        cartStore.updateQuantity(product, sceneName, 1);
      });
      addButtons.set(product.label, addButton);

      item.append(mainButton, addButton);
      return item;
    }));
    syncCartUI();
    const isTabVisible =
      (panel.matches(':popover-open') || Boolean(panel.closest('.tablet-screen[data-focused="true"]'))) &&
      tab.getAttribute('aria-selected') === 'true';
    flushPreviews(isTabVisible);
  }

  function syncState(state: 'loading' | 'ready' | 'error') {
    if (state !== 'ready') {
      if (list.contains(document.activeElement) || detail.contains(document.activeElement) || cartView.contains(document.activeElement)) {
        tab.focus();
      }
      reset();
    }
    list.hidden = state !== 'ready' || !list.childElementCount;
    statusText.hidden = !list.hidden;
    statusText.textContent = state === 'loading' ? 'Cargando productos…'
      : state === 'error' ? 'No se pudo cargar el panorama.'
      : list.hidden ? 'Esta ubicación no tiene productos.' : '';
  }

  backButton.addEventListener('click', () => reset(true));
  cartOpenButton.addEventListener('click', openCart);
  cartBackButton.addEventListener('click', () => reset(true));
  cartCheckoutButton.addEventListener('click', onGoToCheckout);
  detailAddButton.addEventListener('click', () => {
    if (activeProduct) cartStore.updateQuantity(activeProduct, currentSceneName, 1);
  });
  cartStore.subscribe(syncCartUI);
  window.addEventListener('pagehide', () => reset());

  return {
    reset,
    open,
    openCart,
    setScene,
    syncState,
    ensurePreviews() {
      flushPreviews(true);
    },
  };
}
