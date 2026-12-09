import type { SceneCategory, SceneId } from '../tour/manifest';
import { bindLazyImage } from '../viewer/network-loader';
import { panoramaPath } from '../viewer/panorama';
import './scene-categories.css';

export interface GroupedSceneNavOptions {
  container: HTMLElement;
  categories: readonly SceneCategory[];
  buttonBySceneId: ReadonlyMap<SceneId, HTMLButtonElement>;
  initialSceneId: SceneId;
  onCategoryExpand?: (sceneIds: readonly SceneId[]) => void;
  onViewChange?: () => void;
}

export interface GroupedSceneNavController {
  syncActiveScene: (sceneId: SceneId) => void;
  getSelectedCategory: () => SceneCategory | null;
}

export function createGroupedSceneNav({
  container,
  categories,
  buttonBySceneId,
  initialSceneId,
  onCategoryExpand,
  onViewChange,
}: GroupedSceneNavOptions): GroupedSceneNavController {
  container.dataset.grouped = 'true';

  const categoriesView = document.createElement('div');
  categoriesView.className = 'scene-categories-view';

  const locationsView = document.createElement('div');
  locationsView.className = 'scene-locations-view';
  locationsView.hidden = true;

  const locationsHeader = document.createElement('div');
  locationsHeader.className = 'scene-locations-header';

  const backButton = document.createElement('button');
  backButton.type = 'button';
  backButton.className = 'scene-locations-back';
  backButton.textContent = '← Categorías';

  const locationsTitle = document.createElement('span');
  locationsTitle.className = 'scene-locations-title';

  locationsHeader.append(backButton, locationsTitle);

  const locationsGrid = document.createElement('div');
  locationsGrid.className = 'scene-locations-grid';

  locationsView.append(locationsHeader, locationsGrid);
  container.append(categoriesView, locationsView);

  let openCategoryId: string | null = null;
  const cardByCategoryId = new Map<string, HTMLButtonElement>();
  const categoryById = new Map<string, SceneCategory>();

  function showCategories() {
    openCategoryId = null;
    locationsView.hidden = true;
    categoriesView.hidden = false;
    onViewChange?.();
  }

  function openCategory(categoryId: string) {
    const category = categoryById.get(categoryId);
    if (!category) return;
    openCategoryId = categoryId;
    locationsTitle.textContent = category.name;
    locationsGrid.replaceChildren();
    for (const sceneId of category.sceneIds) {
      const btn = buttonBySceneId.get(sceneId);
      if (btn) locationsGrid.append(btn);
    }
    categoriesView.hidden = true;
    locationsView.hidden = false;
    locationsGrid.scrollTop = 0;
    onCategoryExpand?.(category.sceneIds);
    onViewChange?.();
  }

  backButton.addEventListener('click', showCategories);

  for (const category of categories) {
    categoryById.set(category.id, category);

    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'scene-category-card';

    const repSceneId = category.sceneIds[0];
    if (repSceneId) {
      const thumb = document.createElement('img');
      thumb.alt = '';
      thumb.width = 384;
      thumb.height = 216;
      thumb.loading = 'lazy';
      thumb.decoding = 'async';
      bindLazyImage(thumb, `${panoramaPath(repSceneId)}/thumb.jpg`);
      card.append(thumb);
    }

    const content = document.createElement('div');
    content.className = 'scene-category-card-content';

    const title = document.createElement('span');
    title.className = 'scene-category-card-title';
    title.textContent = category.name;

    const count = document.createElement('span');
    count.className = 'scene-category-card-count';
    const total = category.sceneIds.length;
    count.textContent = `${total} ${total === 1 ? 'lugar' : 'lugares'}`;

    content.append(title, count);
    card.append(content);
    card.addEventListener('click', () => openCategory(category.id));

    categoriesView.append(card);
    cardByCategoryId.set(category.id, card);
  }

  function syncActiveScene(sceneId: SceneId) {
    let activeCategoryId: string | null = null;
    for (const category of categories) {
      const card = cardByCategoryId.get(category.id);
      const hasScene = category.sceneIds.includes(sceneId);
      if (hasScene) {
        activeCategoryId = category.id;
        if (card) card.dataset.hasActive = 'true';
      } else if (card) {
        delete card.dataset.hasActive;
      }
    }
    if (openCategoryId !== null && activeCategoryId && openCategoryId !== activeCategoryId) {
      openCategory(activeCategoryId);
    }
  }

  syncActiveScene(initialSceneId);

  return {
    syncActiveScene,
    getSelectedCategory: () => (openCategoryId ? categoryById.get(openCategoryId) ?? null : null),
  };
}
