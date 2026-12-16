import {
  FLAVOR_COUNTRIES,
  PAIRING_NOTES,
  type CountryId,
  type RecipeKind,
} from './flavor-island-data';

const STORAGE_KEY = 'gaia-flavor-island-v1';

export interface FlavorIslandState {
  selectedDishCountry: CountryId | null;
  selectedDrinkCountry: CountryId | null;
  completedDishes: CountryId[];
  completedDrinks: CountryId[];
}

function defaultState(): FlavorIslandState {
  return {
    selectedDishCountry: null,
    selectedDrinkCountry: null,
    completedDishes: [],
    completedDrinks: [],
  };
}

function isCountryId(value: unknown): value is CountryId {
  return FLAVOR_COUNTRIES.some((c) => c.id === value);
}

export function loadFlavorState(): FlavorIslandState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw) as Partial<FlavorIslandState>;
    return {
      selectedDishCountry: isCountryId(parsed.selectedDishCountry) ? parsed.selectedDishCountry : null,
      selectedDrinkCountry: isCountryId(parsed.selectedDrinkCountry) ? parsed.selectedDrinkCountry : null,
      completedDishes: Array.isArray(parsed.completedDishes)
        ? parsed.completedDishes.filter(isCountryId)
        : [],
      completedDrinks: Array.isArray(parsed.completedDrinks)
        ? parsed.completedDrinks.filter(isCountryId)
        : [],
    };
  } catch {
    return defaultState();
  }
}

export function saveFlavorState(state: FlavorIslandState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export function markRecipeCompleted(
  state: FlavorIslandState,
  kind: RecipeKind,
  countryId: CountryId,
): FlavorIslandState {
  const next: FlavorIslandState = {
    selectedDishCountry: kind === 'dish' ? countryId : state.selectedDishCountry,
    selectedDrinkCountry: kind === 'drink' ? countryId : state.selectedDrinkCountry,
    completedDishes: [...state.completedDishes],
    completedDrinks: [...state.completedDrinks],
  };

  if (kind === 'dish' && !next.completedDishes.includes(countryId)) {
    next.completedDishes.push(countryId);
  }
  if (kind === 'drink' && !next.completedDrinks.includes(countryId)) {
    next.completedDrinks.push(countryId);
  }
  saveFlavorState(next);
  return next;
}

export function getCompletedStampCount(state: FlavorIslandState): number {
  return state.completedDishes.length + state.completedDrinks.length;
}

export function getPairingNote(dishId: CountryId | null, drinkId: CountryId | null): string | null {
  if (!dishId || !drinkId) return null;
  const dishIdx = FLAVOR_COUNTRIES.findIndex((c) => c.id === dishId);
  const drinkIdx = FLAVOR_COUNTRIES.findIndex((c) => c.id === drinkId);
  if (dishIdx < 0 || drinkIdx < 0) return null;
  return PAIRING_NOTES[dishIdx]?.[drinkIdx] ?? null;
}
