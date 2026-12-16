import { formatUsd, type CartStore } from '../tour/cart-store';
import {
  SELF_CHECKOUT_KIOSK,
  type Scene,
  type SceneId,
  type SceneProduct,
} from '../tour/manifest';

export interface GaiaTourToolsDeps {
  getCurrentScene: () => Scene;
  getScenes: () => readonly Scene[];
  getVisitorName: () => string;
  cartStore: CartStore;
  guideToScene: (sceneId: SceneId) => boolean;
  showProduct: (product: SceneProduct, sceneId: SceneId) => boolean;
  goToCheckout: () => Promise<boolean>;
}

export type GaiaClientToolHandler = (
  parameters: Record<string, unknown>,
) => Promise<string> | string;

export interface GaiaTourTools {
  clientTools: Record<string, GaiaClientToolHandler>;
  buildContextSnapshot: () => string;
}

function normalizeKey(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

function toSlug(value: string): string {
  return normalizeKey(value)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

interface CatalogEntry {
  id: string;
  product: SceneProduct;
  sceneId: SceneId;
  sceneName: string;
}

const SCENE_ATTRACTIONS: Record<string, { highlights: string; aliases: string[] }> = {
  portico: {
    highlights: 'Entrada principal y pórtico de bienvenida',
    aliases: ['entrada', 'entrada principal', 'inicio', 'bienvenida', 'portico'],
  },
  'punto-2': {
    highlights: 'Paseo central y tótem físico de Autopago Gaia',
    aliases: ['paseo central', 'autopago', 'quiosco', 'kiosco', 'checkout', 'pagar', 'caja'],
  },
  'punto-3': {
    highlights: 'Pedestal con presentación interactiva y pantalla de métricas',
    aliases: ['presentacion', 'pantalla', 'metricas', 'diapositivas', 'pedestal'],
  },
  'gaia-4': {
    highlights: 'Mirador del Lago, fuente escultórica y cascada',
    aliases: ['mirador', 'lago', 'cascada', 'fuente', 'pabellon panoramico'],
  },
  'gaia-5': {
    highlights: 'Tienda de Café, exhibición de granos y barra de cata',
    aliases: ['tienda de cafe', 'barra de cata', 'cata', 'degustacion', 'boutique de cafe'],
  },
  'gaia-6': {
    highlights: 'Cafetal de Origen: recorrido del campo de café con 7 estaciones interactivas',
    aliases: [
      'cafetal',
      'campo de cafe',
      'campo del cafe',
      'recorrido del cafe',
      'recorrido del campo del cafe',
      'cultivo de cafe',
      'estaciones del cafe',
      'cafetos',
      'cafe',
    ],
  },
  'gaia-7': {
    highlights: 'Boutique Gaia de moda sostenible y lucernario vegetal',
    aliases: ['boutique', 'moda sostenible', 'ropa', 'galeria de diseno', 'lucernario'],
  },
  'gaia-8': {
    highlights: 'Centro de Turismo, mostrador de información y embarcadero',
    aliases: ['centro de turismo', 'turismo', 'informacion', 'mostrador', 'embarcadero'],
  },
  'gaia-9': {
    highlights: 'Pasarela de Fauna: aves tropicales, guacamayas, tucanes y primates',
    aliases: ['fauna', 'pasarela', 'aves', 'guacamayas', 'tucanes', 'primates', 'animales'],
  },
  'gaia-10': {
    highlights: 'Muelle de la Isla con el ascensor panorámico que baja al acuario submarino 360°',
    aliases: [
      'ascensor',
      'ascensor panoramico',
      'elevador',
      'acuario',
      'acuario submarino',
      'submarino',
      'muelle',
      'isla',
    ],
  },
  'gaia-11': {
    highlights: 'Suite del Lago: hospedaje panorámico sobre la laguna',
    aliases: ['suite', 'hospedaje', 'hotel', 'habitacion', 'cabana'],
  },
};

export function createGaiaTourTools(deps: GaiaTourToolsDeps): GaiaTourTools {
  function getAllCatalogEntries(): CatalogEntry[] {
    return deps.getScenes().flatMap((scene) =>
      scene.products.map((product) => ({
        id: toSlug(product.label),
        product,
        sceneId: scene.id,
        sceneName: scene.name,
      })),
    );
  }

  function resolveScene(rawSceneId: unknown): Scene | undefined {
    if (typeof rawSceneId !== 'string' || !rawSceneId.trim()) return undefined;
    const target = normalizeKey(rawSceneId);
    const targetSlug = toSlug(rawSceneId);
    const scenes = deps.getScenes();
    return (
      scenes.find((scene) => normalizeKey(scene.id) === target) ??
      scenes.find((scene) => normalizeKey(scene.name) === target) ??
      scenes.find((scene) => toSlug(scene.name) === targetSlug) ??
      scenes.find((scene) => normalizeKey(scene.name).includes(target)) ??
      scenes.find((scene) => {
        const meta = SCENE_ATTRACTIONS[scene.id];
        return meta?.aliases.some((alias) => alias === target || target.includes(alias) || alias.includes(target));
      }) ??
      scenes.find((scene) =>
        normalizeKey(scene.description).includes(target) ||
        scene.points.some((point) => normalizeKey(point.label).includes(target)),
      )
    );
  }

  function resolveProduct(rawProductId: unknown): CatalogEntry | undefined {
    if (typeof rawProductId !== 'string' || !rawProductId.trim()) return undefined;
    const target = normalizeKey(rawProductId);
    const targetSlug = toSlug(rawProductId);
    const currentSceneId = deps.getCurrentScene().id;
    const entries = getAllCatalogEntries();
    const prioritized = [
      ...entries.filter((entry) => entry.sceneId === currentSceneId),
      ...entries.filter((entry) => entry.sceneId !== currentSceneId),
    ];
    return (
      prioritized.find((entry) => entry.id === targetSlug) ??
      prioritized.find((entry) => normalizeKey(entry.product.label) === target) ??
      prioritized.find((entry) => normalizeKey(entry.product.label).includes(target))
    );
  }

  function buildContextData() {
    const currentScene = deps.getCurrentScene();
    const visitorName = deps.getVisitorName();
    const cartEntries = deps.cartStore.getEntries();
    const totals = deps.cartStore.getTotals();
    const allProducts = getAllCatalogEntries();

    return {
      visitorName: visitorName || null,
      currentScene: {
        id: currentScene.id,
        name: currentScene.name,
        description: currentScene.description,
        points: currentScene.points.map((point) => point.label),
        directLinks: currentScene.links.map((link) => link.nodeId),
      },
      availableScenes: deps.getScenes().map((scene) => ({
        id: scene.id,
        name: scene.name,
        highlights: SCENE_ATTRACTIONS[scene.id]?.highlights ?? scene.description,
      })),
      productsInCurrentScene: currentScene.products.map((product) => ({
        productId: toSlug(product.label),
        label: product.label,
        priceUsd: product.price,
        material: product.material,
      })),
      allProducts: allProducts.map((entry) => ({
        productId: entry.id,
        label: entry.product.label,
        priceUsd: entry.product.price,
        sceneId: entry.sceneId,
        sceneName: entry.sceneName,
      })),
      cart: {
        itemCount: totals.itemCount,
        subtotalUsd: totals.subtotal,
        taxUsd: totals.tax,
        totalUsd: totals.total,
        items: cartEntries.map((entry) => ({
          productId: toSlug(entry.product.label),
          label: entry.product.label,
          quantity: entry.quantity,
          unitPriceUsd: entry.product.price,
        })),
      },
      selfCheckoutEnabled: SELF_CHECKOUT_KIOSK.enabled,
    };
  }

  function buildContextSnapshot(): string {
    const ctx = buildContextData();
    const visitor = ctx.visitorName ? `Visitante: ${ctx.visitorName}.` : 'Visitante sin nombre aún.';
    const cartSummary = ctx.cart.itemCount > 0
      ? `Carrito: ${ctx.cart.itemCount} artículo(s), total ${formatUsd(ctx.cart.totalUsd)}.`
      : 'Carrito vacío.';
    const sceneProducts = ctx.productsInCurrentScene.length
      ? `Productos en esta escena: ${ctx.productsInCurrentScene.map((p) => `${p.label} (id: ${p.productId}, ${formatUsd(p.priceUsd)})`).join(', ')}.`
      : 'No hay productos en esta escena.';
    return `Contexto actual de Gaia World -> ${visitor} Escena actual: ${ctx.currentScene.name} (id: ${ctx.currentScene.id}). ${sceneProducts} ${cartSummary}`;
  }

  const clientTools: Record<string, GaiaClientToolHandler> = {
    guide_to_scene(params) {
      const scene = resolveScene(params.sceneId);
      if (!scene) {
        const validIds = deps.getScenes().map((s) => `${s.id} (${s.name})`).join(', ');
        return `No encontré esa escena. Escenas disponibles: ${validIds}.`;
      }
      if (scene.id === deps.getCurrentScene().id) {
        return `El visitante ya se encuentra en ${scene.name} (${scene.id}).`;
      }
      const ok = deps.guideToScene(scene.id);
      return ok
        ? `Línea guía visual activada hacia ${scene.name} (${scene.id}). El visitante sigue en ${deps.getCurrentScene().name} (no ha sido teletransportado ni ha llegado todavía); dile brevemente que siga la línea guía luminosa a su ritmo y nunca digas que ya llegaron.`
        : `No se pudo iniciar la guía hacia ${scene.name} en este momento; intenta de nuevo en unos segundos.`;
    },

    show_product(params) {
      const entry = resolveProduct(params.productId);
      if (!entry) {
        const all = getAllCatalogEntries();
        if (!all.length) {
          return 'Actualmente no hay productos 3D cargados en el catálogo de Gaia World.';
        }
        return `No encontré ese producto. Disponibles: ${all.map((e) => `${e.product.label} (id: ${e.id})`).join(', ')}.`;
      }
      const ok = deps.showProduct(entry.product, entry.sceneId);
      return ok
        ? `Mostrando el visor 3D de ${entry.product.label} (${formatUsd(entry.product.price)}).`
        : `No se pudo abrir la ficha 3D de ${entry.product.label} ahora mismo.`;
    },

    add_to_cart(params) {
      const entry = resolveProduct(params.productId);
      if (!entry) {
        const all = getAllCatalogEntries();
        if (!all.length) {
          return 'Actualmente no hay productos disponibles para agregar al carrito.';
        }
        return `No encontré ese producto. Disponibles: ${all.map((e) => `${e.product.label} (id: ${e.id})`).join(', ')}.`;
      }
      const rawQty = typeof params.quantity === 'number' ? params.quantity : Number(params.quantity ?? 1);
      const quantity = Number.isFinite(rawQty) ? Math.max(1, Math.min(20, Math.round(rawQty))) : 1;
      deps.cartStore.updateQuantity(entry.product, entry.sceneName, quantity);
      const totals = deps.cartStore.getTotals();
      return `Agregado ${quantity} × ${entry.product.label} al carrito. Total actual: ${totals.itemCount} artículo(s), ${formatUsd(totals.total)} IVA incluido.`;
    },

    async go_to_checkout() {
      if (!SELF_CHECKOUT_KIOSK.enabled) {
        const totals = deps.cartStore.getTotals();
        return totals.itemCount > 0
          ? `El quiosco físico de autopago está desactivado en esta demo. El visitante tiene ${totals.itemCount} artículo(s) por ${formatUsd(totals.total)} en su carrito.`
          : 'El quiosco físico de autopago está desactivado en esta demo y el carrito está vacío.';
      }
      const ok = await deps.goToCheckout();
      return ok
        ? 'Llevando al visitante al quiosco físico de Autopago Gaia en Paseo central.'
        : 'No se pudo abrir el quiosco de Autopago en este momento.';
    },

    get_current_context() {
      return JSON.stringify(buildContextData());
    },
  };

  return {
    clientTools,
    buildContextSnapshot,
  };
}
