import { formatUsd, type CartStore } from '../tour/cart-store';
import {
  STORE_PRODUCTS_BY_SCENE,
  type StoreProductConfig,
} from '../tour/store-products';
import {
  STORE_SHOWCASE_META,
  type ShowcaseChoiceOption,
  type ShowcaseFinishOption,
  type ShowcaseHotspot3D,
} from '../tour/store-showcase-data';
import {
  createShowcaseViewer,
  type StudioLightingPreset,
} from './showcase-viewer';

export interface StoreShowcaseOptions {
  tourRoot: HTMLElement;
  cartStore: CartStore;
  onFocusProduct?: (product: StoreProductConfig | null) => void;
  onOpenCart: () => void;
}

export function createStoreShowcase(options: StoreShowcaseOptions) {
  const { tourRoot, cartStore, onFocusProduct, onOpenCart } = options;

  const overlay = document.createElement('section');
  overlay.className = 'store-showcase';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'Exhibidor 3D de producto');
  overlay.hidden = true;

  overlay.innerHTML = `
    <div class="showcase-backdrop"></div>
    <div class="showcase-shell">
      <div class="showcase-stage">
        <header class="showcase-topbar">
          <div class="showcase-breadcrumb">
            <span class="showcase-store-name"></span>
            <span class="showcase-counter"></span>
          </div>
          <div class="showcase-nav-group">
            <button type="button" class="showcase-icon-btn" data-action="prev" aria-label="Producto anterior" title="Producto anterior">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>
            </button>
            <button type="button" class="showcase-icon-btn" data-action="next" aria-label="Siguiente producto" title="Siguiente producto">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
            </button>
            <button type="button" class="showcase-icon-btn showcase-close-btn" data-action="close" aria-label="Cerrar exhibidor" title="Volver a la tienda (Esc)">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
            </button>
          </div>
        </header>

        <div class="showcase-viewport-wrap">
          <div class="showcase-viewport"></div>
          <div class="showcase-hotspots"></div>
          <div class="showcase-hotspot-card" hidden>
            <strong class="showcase-hotspot-card-title"></strong>
            <p class="showcase-hotspot-card-text"></p>
          </div>
          <span class="showcase-drag-hint">Arrastra para rotar 360° · Rueda para acercar</span>
        </div>

        <footer class="showcase-studio-dock" aria-label="Controles de estudio 3D">
          <div class="showcase-lights" role="group" aria-label="Iluminación de estudio">
            <button type="button" class="showcase-light-btn" data-light="store" aria-pressed="true">Tienda</button>
            <button type="button" class="showcase-light-btn" data-light="daylight" aria-pressed="false">Día</button>
            <button type="button" class="showcase-light-btn" data-light="gala" aria-pressed="false">Noche</button>
          </div>
          <div class="showcase-studio-actions">
            <button type="button" class="showcase-chip-btn" data-action="autorotate" aria-pressed="true" title="Pausar o reanudar giro">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg>
              <span>Giro 360°</span>
            </button>
            <button type="button" class="showcase-chip-btn" data-action="reset" title="Restablecer cámara">
              <span>Centrar</span>
            </button>
          </div>
        </footer>
      </div>

      <aside class="showcase-card">
        <div class="showcase-card-scroll">
          <div class="showcase-card-head">
            <span class="showcase-badge"></span>
            <button type="button" class="showcase-voice-btn" data-action="voice" aria-pressed="false" title="Escuchar reseña de Gaia">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4V5Z"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>
              <span>Gaia</span>
            </button>
          </div>

          <h2 class="showcase-title"></h2>
          <p class="showcase-subtitle"></p>

          <div class="showcase-price-row">
            <strong class="showcase-price"></strong>
            <span class="showcase-material"></span>
          </div>

          <p class="showcase-desc"></p>

          <div class="showcase-tasting" hidden></div>

          <div class="showcase-config">
            <div class="showcase-group showcase-finish-group">
              <div class="showcase-group-head">
                <span class="showcase-group-label showcase-finish-label"></span>
                <span class="showcase-group-value showcase-finish-value"></span>
              </div>
              <div class="showcase-swatches"></div>
            </div>
            <div class="showcase-option-groups"></div>
          </div>

          <div class="showcase-pair" hidden>
            <span class="showcase-pair-kicker">Combina tu compra</span>
            <button type="button" class="showcase-pair-btn">
              <img class="showcase-pair-img" alt="" />
              <span class="showcase-pair-info">
                <strong class="showcase-pair-title"></strong>
                <span class="showcase-pair-pitch"></span>
              </span>
              <span class="showcase-pair-arrow" aria-hidden="true">→</span>
            </button>
          </div>
        </div>

        <div class="showcase-buy-bar">
          <div class="showcase-qty">
            <button type="button" class="showcase-qty-btn" data-action="qty-minus" aria-label="Reducir cantidad">−</button>
            <span class="showcase-qty-val">1</span>
            <button type="button" class="showcase-qty-btn" data-action="qty-plus" aria-label="Aumentar cantidad">+</button>
          </div>
          <button type="button" class="showcase-add-btn" data-action="add"></button>
          <button type="button" class="showcase-cart-btn" data-action="cart" hidden>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="20" r="1.5"/><circle cx="17" cy="20" r="1.5"/><path d="M3 4h2l2.4 10.6a2 2 0 0 0 2 1.6h7.8a2 2 0 0 0 1.9-1.5L21 8H7"/></svg>
            <span class="showcase-cart-count">0</span>
          </button>
        </div>
      </aside>
    </div>
  `;

  tourRoot.append(overlay);

  const backdrop = overlay.querySelector<HTMLElement>('.showcase-backdrop')!;
  const storeNameEl = overlay.querySelector<HTMLElement>('.showcase-store-name')!;
  const counterEl = overlay.querySelector<HTMLElement>('.showcase-counter')!;
  const viewportEl = overlay.querySelector<HTMLElement>('.showcase-viewport')!;
  const hotspotsEl = overlay.querySelector<HTMLElement>('.showcase-hotspots')!;
  const hotspotCard = overlay.querySelector<HTMLElement>('.showcase-hotspot-card')!;
  const hotspotCardTitle = overlay.querySelector<HTMLElement>('.showcase-hotspot-card-title')!;
  const hotspotCardText = overlay.querySelector<HTMLElement>('.showcase-hotspot-card-text')!;
  const lightButtons = Array.from(overlay.querySelectorAll<HTMLButtonElement>('.showcase-light-btn'));
  const autoRotateBtn = overlay.querySelector<HTMLButtonElement>('[data-action="autorotate"]')!;
  const voiceBtn = overlay.querySelector<HTMLButtonElement>('[data-action="voice"]')!;

  const badgeEl = overlay.querySelector<HTMLElement>('.showcase-badge')!;
  const titleEl = overlay.querySelector<HTMLElement>('.showcase-title')!;
  const subtitleEl = overlay.querySelector<HTMLElement>('.showcase-subtitle')!;
  const priceEl = overlay.querySelector<HTMLElement>('.showcase-price')!;
  const materialEl = overlay.querySelector<HTMLElement>('.showcase-material')!;
  const descEl = overlay.querySelector<HTMLElement>('.showcase-desc')!;
  const tastingEl = overlay.querySelector<HTMLElement>('.showcase-tasting')!;
  const finishLabelEl = overlay.querySelector<HTMLElement>('.showcase-finish-label')!;
  const finishValueEl = overlay.querySelector<HTMLElement>('.showcase-finish-value')!;
  const swatchesEl = overlay.querySelector<HTMLElement>('.showcase-swatches')!;
  const optionGroupsEl = overlay.querySelector<HTMLElement>('.showcase-option-groups')!;

  const pairBox = overlay.querySelector<HTMLElement>('.showcase-pair')!;
  const pairBtn = overlay.querySelector<HTMLButtonElement>('.showcase-pair-btn')!;
  const pairImg = overlay.querySelector<HTMLImageElement>('.showcase-pair-img')!;
  const pairTitle = overlay.querySelector<HTMLElement>('.showcase-pair-title')!;
  const pairPitch = overlay.querySelector<HTMLElement>('.showcase-pair-pitch')!;

  const qtyValEl = overlay.querySelector<HTMLElement>('.showcase-qty-val')!;
  const addBtn = overlay.querySelector<HTMLButtonElement>('[data-action="add"]')!;
  const cartBtn = overlay.querySelector<HTMLButtonElement>('[data-action="cart"]')!;
  const cartCountEl = overlay.querySelector<HTMLElement>('.showcase-cart-count')!;

  let viewer: ReturnType<typeof createShowcaseViewer> | null = null;
  let activeList: StoreProductConfig[] = [];
  let activeIndex = 0;
  let activeSceneName = '';
  let activeProduct: StoreProductConfig | null = null;
  let selectedFinish: ShowcaseFinishOption | null = null;
  let selectedOptions = new Map<string, ShowcaseChoiceOption>();
  let quantity = 1;
  let lighting: StudioLightingPreset = 'store';
  let addedFeedbackTimer = 0;
  let speaking = false;

  function stopVoice() {
    speaking = false;
    voiceBtn.setAttribute('aria-pressed', 'false');
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  function toggleVoice() {
    if (!activeProduct) return;
    if (speaking) {
      stopVoice();
      return;
    }
    const meta = STORE_SHOWCASE_META[activeProduct.id];
    if (!meta?.narration || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(meta.narration);
    utterance.lang = 'es-ES';
    utterance.rate = 1.02;
    const voices = window.speechSynthesis.getVoices();
    const esVoice = voices.find((v) => v.lang.toLowerCase().startsWith('es'));
    if (esVoice) utterance.voice = esVoice;
    utterance.onend = () => stopVoice();
    utterance.onerror = () => stopVoice();
    speaking = true;
    voiceBtn.setAttribute('aria-pressed', 'true');
    window.speechSynthesis.speak(utterance);
  }

  function showHotspotCard(hotspot: ShowcaseHotspot3D | null) {
    if (!hotspot) {
      hotspotCard.hidden = true;
      return;
    }
    hotspotCardTitle.textContent = hotspot.label;
    hotspotCardText.textContent = hotspot.detail;
    hotspotCard.hidden = false;
  }

  function computeUnitPrice(): number {
    if (!activeProduct) return 0;
    let price = activeProduct.price + (selectedFinish?.priceDelta ?? 0);
    for (const opt of selectedOptions.values()) {
      price += opt.priceDelta ?? 0;
    }
    return Math.max(1, price);
  }

  function computeScaleMult(): number {
    let mult = 1;
    for (const opt of selectedOptions.values()) {
      if (opt.scaleMult !== undefined) mult *= opt.scaleMult;
    }
    return mult;
  }

  function buildVariantSummary(): string {
    const parts: string[] = [];
    if (selectedFinish) parts.push(selectedFinish.label);
    for (const opt of selectedOptions.values()) {
      parts.push(opt.label);
    }
    return parts.join(' · ');
  }

  function syncPriceAndBuyBar() {
    if (!activeProduct) return;
    const unit = computeUnitPrice();
    priceEl.textContent = formatUsd(unit);
    qtyValEl.textContent = String(quantity);
    if (!addedFeedbackTimer) {
      addBtn.textContent = `Agregar al carrito · ${formatUsd(unit * quantity)}`;
      addBtn.dataset.added = 'false';
    }
  }

  function syncCartBadge() {
    const { itemCount } = cartStore.getTotals();
    cartCountEl.textContent = String(itemCount);
    cartBtn.hidden = itemCount === 0;
  }

  function renderTasting(meta: (typeof STORE_SHOWCASE_META)[string]) {
    if (!meta.tasting) {
      tastingEl.hidden = true;
      tastingEl.replaceChildren();
      return;
    }
    const { aroma, acidity, body, sweetness, notes } = meta.tasting;
    const rows: Array<[string, number]> = [
      ['Aroma', aroma],
      ['Acidez', acidity],
      ['Cuerpo', body],
      ['Dulzor', sweetness],
    ];
    tastingEl.innerHTML = `
      <div class="showcase-tasting-bars">
        ${rows
          .map(
            ([label, value]) => `
            <div class="showcase-tasting-row">
              <span>${label}</span>
              <div class="showcase-tasting-track"><div class="showcase-tasting-fill" style="width:${value}%"></div></div>
            </div>`,
          )
          .join('')}
      </div>
      <div class="showcase-tasting-notes">
        ${notes.map((n) => `<span class="showcase-note-chip">${n}</span>`).join('')}
      </div>
    `;
    tastingEl.hidden = false;
  }

  function renderProduct(product: StoreProductConfig) {
    stopVoice();
    window.clearTimeout(addedFeedbackTimer);
    addedFeedbackTimer = 0;

    activeProduct = product;
    quantity = 1;
    showHotspotCard(null);

    const meta = STORE_SHOWCASE_META[product.id];
    storeNameEl.textContent = activeSceneName;
    counterEl.textContent = `${activeIndex + 1} / ${activeList.length}`;
    badgeEl.textContent = meta?.badge ?? activeSceneName;
    titleEl.textContent = product.label;
    subtitleEl.textContent = meta?.subtitle ?? '';
    subtitleEl.hidden = !meta?.subtitle;
    materialEl.textContent = product.material;
    descEl.textContent = product.description;

    selectedFinish = meta?.finishes[0] ?? null;
    selectedOptions = new Map();

    // Render finish swatches
    if (meta?.finishes.length) {
      finishLabelEl.textContent = meta.finishLabel;
      finishValueEl.textContent = selectedFinish?.label ?? '';
      const swatchBtns = meta.finishes.map((finish, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'showcase-swatch';
        btn.style.setProperty('--swatch', finish.swatch);
        btn.setAttribute('aria-pressed', String(idx === 0));
        btn.setAttribute('aria-label', finish.label);
        btn.title = finish.label;
        btn.addEventListener('click', () => {
          selectedFinish = finish;
          finishValueEl.textContent = finish.label;
          for (const sibling of swatchBtns) {
            sibling.setAttribute('aria-pressed', String(sibling === btn));
          }
          viewer?.applyFinish(finish);
          syncPriceAndBuyBar();
        });
        return btn;
      });
      swatchesEl.replaceChildren(...swatchBtns);
    } else {
      swatchesEl.replaceChildren();
    }

    // Render dynamic option groups (Weight, Grind, Size, Edition...)
    optionGroupsEl.replaceChildren();
    if (meta?.optionGroups.length) {
      for (const group of meta.optionGroups) {
        const defIdx = group.defaultIndex ?? 0;
        const initialOpt = group.options[defIdx] ?? group.options[0];
        selectedOptions.set(group.id, initialOpt);

        const wrap = document.createElement('div');
        wrap.className = 'showcase-group';
        const head = document.createElement('div');
        head.className = 'showcase-group-head';
        const lbl = document.createElement('span');
        lbl.className = 'showcase-group-label';
        lbl.textContent = group.label;
        head.append(lbl);

        const pills = document.createElement('div');
        pills.className = 'showcase-pills';
        const pillBtns = group.options.map((opt, idx) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'showcase-pill';
          btn.setAttribute('aria-pressed', String(idx === defIdx));
          const deltaStr =
            opt.priceDelta && opt.priceDelta !== 0
              ? ` (${opt.priceDelta > 0 ? '+' : '-'}$${Math.abs(opt.priceDelta)})`
              : '';
          btn.textContent = `${opt.label}${deltaStr}`;
          btn.addEventListener('click', () => {
            selectedOptions.set(group.id, opt);
            for (const sibling of pillBtns) {
              sibling.setAttribute('aria-pressed', String(sibling === btn));
            }
            viewer?.setScaleMultiplier(computeScaleMult());
            syncPriceAndBuyBar();
          });
          return btn;
        });

        pills.append(...pillBtns);
        wrap.append(head, pills);
        optionGroupsEl.append(wrap);
      }
    }

    if (meta) renderTasting(meta);
    else tastingEl.hidden = true;

    // Cross-sell pairing card
    const paired = meta
      ? activeList.find((item) => item.id === meta.pairWithId)
      : undefined;
    if (paired && meta) {
      pairImg.src = paired.thumbUrl;
      pairImg.alt = paired.label;
      pairTitle.textContent = `${paired.label} · ${formatUsd(paired.price)}`;
      pairPitch.textContent = meta.pairPitch;
      pairBtn.onclick = () => {
        const idx = activeList.indexOf(paired);
        if (idx >= 0) {
          activeIndex = idx;
          renderProduct(paired);
        }
      };
      pairBox.hidden = false;
    } else {
      pairBox.hidden = true;
    }

    syncPriceAndBuyBar();
    syncCartBadge();
    onFocusProduct?.(product);

    if (!viewer) {
      viewer = createShowcaseViewer({
        container: viewportEl,
        hotspotsLayer: hotspotsEl,
        onSelectHotspot: showHotspotCard,
        onAutoRotateChange(rotating) {
          autoRotateBtn.setAttribute('aria-pressed', String(rotating));
        },
      });
      viewer.setLighting(lighting);
    }

    if (selectedFinish) {
      void viewer.loadProduct(
        product.modelUrl,
        selectedFinish,
        computeScaleMult(),
        meta?.hotspots ?? [],
      );
    }
  }

  function stepProduct(delta: number) {
    if (!activeList.length) return;
    activeIndex = (activeIndex + delta + activeList.length) % activeList.length;
    renderProduct(activeList[activeIndex]);
  }

  function open(product: StoreProductConfig, sceneName: string) {
    const list = STORE_PRODUCTS_BY_SCENE[product.sceneId] ?? [product];
    activeList = list;
    activeSceneName = sceneName;
    activeIndex = Math.max(0, list.findIndex((p) => p.id === product.id));

    overlay.hidden = false;
    tourRoot.dataset.showcaseOpen = 'true';
    renderProduct(list[activeIndex]);
  }

  function close() {
    if (overlay.hidden) return;
    stopVoice();
    window.clearTimeout(addedFeedbackTimer);
    addedFeedbackTimer = 0;
    overlay.hidden = true;
    delete tourRoot.dataset.showcaseOpen;
    activeProduct = null;
    onFocusProduct?.(null);
  }

  // Event wiring
  backdrop.addEventListener('click', close);
  overlay.querySelector('[data-action="close"]')?.addEventListener('click', close);
  overlay.querySelector('[data-action="prev"]')?.addEventListener('click', () => stepProduct(-1));
  overlay.querySelector('[data-action="next"]')?.addEventListener('click', () => stepProduct(1));
  overlay.querySelector('[data-action="reset"]')?.addEventListener('click', () => viewer?.resetView());
  autoRotateBtn.addEventListener('click', () => {
    const next = autoRotateBtn.getAttribute('aria-pressed') !== 'true';
    viewer?.setAutoRotate(next);
  });
  voiceBtn.addEventListener('click', toggleVoice);

  for (const btn of lightButtons) {
    btn.addEventListener('click', () => {
      lighting = btn.dataset.light as StudioLightingPreset;
      for (const sibling of lightButtons) {
        sibling.setAttribute('aria-pressed', String(sibling === btn));
      }
      viewer?.setLighting(lighting);
    });
  }

  overlay.querySelector('[data-action="qty-minus"]')?.addEventListener('click', () => {
    quantity = Math.max(1, quantity - 1);
    syncPriceAndBuyBar();
  });
  overlay.querySelector('[data-action="qty-plus"]')?.addEventListener('click', () => {
    quantity = Math.min(20, quantity + 1);
    syncPriceAndBuyBar();
  });

  addBtn.addEventListener('click', () => {
    if (!activeProduct) return;
    const unitPrice = computeUnitPrice();
    const variantSummary = buildVariantSummary();
    cartStore.updateQuantity(activeProduct, activeSceneName, quantity, {
      variantSummary,
      unitPrice,
    });
    window.clearTimeout(addedFeedbackTimer);
    addBtn.textContent = `✓ Agregado (${quantity}) · ${formatUsd(unitPrice * quantity)}`;
    addBtn.dataset.added = 'true';
    addedFeedbackTimer = window.setTimeout(() => {
      addedFeedbackTimer = 0;
      syncPriceAndBuyBar();
    }, 1500);
  });

  cartBtn.addEventListener('click', () => {
    close();
    onOpenCart();
  });

  function handleKeydown(event: KeyboardEvent) {
    if (overlay.hidden) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
    } else if (event.key === 'ArrowLeft' && document.activeElement !== viewportEl.firstElementChild) {
      stepProduct(-1);
    } else if (event.key === 'ArrowRight' && document.activeElement !== viewportEl.firstElementChild) {
      stepProduct(1);
    }
  }
  window.addEventListener('keydown', handleKeydown);

  const unsubscribeCart = cartStore.subscribe(syncCartBadge);

  return {
    open,
    close,
    isOpen: () => !overlay.hidden,
    dispose() {
      close();
      window.removeEventListener('keydown', handleKeydown);
      unsubscribeCart();
      viewer?.dispose();
      viewer = null;
      overlay.remove();
    },
  };
}
