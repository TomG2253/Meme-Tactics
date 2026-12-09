import {
  BENCH_SIZE,
  BOARD_COLS,
  BOARD_ROWS,
  UNITS_BY_COST,
  UNITS_BY_ID,
} from '../data/units';
import { GridPos, OwnedUnit, RarityCost, StarLevel } from '../types/game';

export const SHOP_SIZE = 5;
export const REROLL_COST = 2;
export const XP_BUY_COST = 4;
export const XP_PER_PURCHASE = 4;
export const XP_PASSIVE_PER_ROUND = 2;
export const MAX_PLAYER_LEVEL = 9;
export const BASE_ROUND_GOLD = 5;
export const MAX_INTEREST_GOLD = 5;

/** XP cumulee requise pour atteindre chaque niveau (index = niveau cible) */
export const XP_TO_NEXT_LEVEL: Record<number, number> = {
  1: 2,
  2: 2,
  3: 6,
  4: 10,
  5: 20,
  6: 36,
  7: 56,
  8: 80,
  9: Infinity,
};

/** Probabilites de tirage [1 PO, 2 PO, 3 PO, 4 PO, 5 PO] par niveau de joueur */
export const LEVEL_ODDS: Record<number, [number, number, number, number, number]> = {
  1: [100, 0, 0, 0, 0],
  2: [100, 0, 0, 0, 0],
  3: [75, 25, 0, 0, 0],
  4: [55, 30, 15, 0, 0],
  5: [45, 33, 20, 2, 0],
  6: [30, 40, 25, 5, 0],
  7: [19, 30, 35, 15, 1],
  8: [18, 25, 36, 18, 3],
  9: [10, 20, 30, 30, 10],
};

export interface ShopSlot {
  index: number;
  templateId: string | null;
}

export interface PlayerPrepState {
  gold: number;
  level: number;
  xp: number;
  units: OwnedUnit[];
  shop: ShopSlot[];
  isShopLocked: boolean;
}

export interface ActionResult {
  success: boolean;
  state: PlayerPrepState;
  error?: string;
}

let uidCounter = 1;
function generateUnitUid(): string {
  uidCounter += 1;
  return `unit_${Date.now().toString(36)}_${uidCounter}`;
}

function rollRarityCost(level: number): RarityCost {
  const clampedLevel = Math.max(1, Math.min(MAX_PLAYER_LEVEL, level));
  const odds = LEVEL_ODDS[clampedLevel];
  const roll = Math.random() * 100;

  let cumulative = 0;
  for (let i = 0; i < odds.length; i++) {
    cumulative += odds[i];
    if (roll < cumulative) {
      return (i + 1) as RarityCost;
    }
  }
  return 1;
}

/** Genere 5 cartes aleatoires selon les probabilites du niveau actuel */
export function rollShopSlots(level: number): ShopSlot[] {
  const slots: ShopSlot[] = [];

  for (let i = 0; i < SHOP_SIZE; i++) {
    let cost = rollRarityCost(level);
    let pool = UNITS_BY_COST[cost];

    // Repli vers une rarete inferieure si le catalogue de cette rarete est vide
    while (pool.length === 0 && cost > 1) {
      cost = (cost - 1) as RarityCost;
      pool = UNITS_BY_COST[cost];
    }

    const picked = pool[Math.floor(Math.random() * pool.length)];
    slots.push({
      index: i,
      templateId: picked ? picked.id : null,
    });
  }

  return slots;
}

export function createInitialPrepState(): PlayerPrepState {
  return {
    gold: 10,
    level: 3,
    xp: 0,
    units: [],
    shop: rollShopSlots(3),
    isShopLocked: false,
  };
}

function findFirstFreeBenchIndex(units: OwnedUnit[]): number | null {
  const occupied = new Set(
    units.filter((u) => u.benchIndex !== null).map((u) => u.benchIndex as number)
  );
  for (let i = 0; i < BENCH_SIZE; i++) {
    if (!occupied.has(i)) return i;
  }
  return null;
}

/**
 * Fusionne automatiquement 3 exemplaires identiques (1* -> 2* puis 2* -> 3*).
 * Conserve en priorite la position sur le plateau si l'une des 3 unites s'y trouvait.
 */
export function resolveUnitMerges(units: OwnedUnit[]): OwnedUnit[] {
  let currentUnits = [...units];
  let merged = true;

  while (merged) {
    merged = false;

    const groups = new Map<string, OwnedUnit[]>();
    for (const unit of currentUnits) {
      if (unit.stars >= 3) continue;
      const key = `${unit.templateId}_${unit.stars}`;
      const list = groups.get(key) ?? [];
      list.push(unit);
      groups.set(key, list);
    }

    for (const [, group] of groups) {
      if (group.length >= 3) {
        const trio = group.slice(0, 3);
        const idsToRemove = new Set(trio.map((u) => u.uid));

        // Priorite a une unite deja placee sur le plateau pour garder sa case
        const anchor = trio.find((u) => u.boardPos !== null) ?? trio[0];
        const upgradedUnit: OwnedUnit = {
          uid: anchor.uid,
          templateId: anchor.templateId,
          stars: (anchor.stars + 1) as StarLevel,
          boardPos: anchor.boardPos ? { ...anchor.boardPos } : null,
          benchIndex: anchor.boardPos ? null : anchor.benchIndex,
        };

        currentUnits = currentUnits
          .filter((u) => !idsToRemove.has(u.uid))
          .concat(upgradedUnit);

        merged = true;
        break;
      }
    }
  }

  return currentUnits;
}

/** Achete un meme depuis un emplacement de la boutique */
export function buyShopUnit(state: PlayerPrepState, slotIndex: number): ActionResult {
  const slot = state.shop[slotIndex];
  if (!slot || !slot.templateId) {
    return { success: false, state, error: 'Emplacement de boutique vide.' };
  }

  const template = UNITS_BY_ID[slot.templateId];
  if (!template) {
    return { success: false, state, error: 'Unite introuvable.' };
  }

  if (state.gold < template.cost) {
    return { success: false, state, error: 'Or insuffisant.' };
  }

  // Verifie si cet achat declenche une fusion immediate meme avec banc plein
  const sameOneStarCount = state.units.filter(
    (u) => u.templateId === template.id && u.stars === 1
  ).length;
  const freeBenchIndex = findFirstFreeBenchIndex(state.units);

  if (freeBenchIndex === null && sameOneStarCount < 2) {
    return { success: false, state, error: 'Banc plein.' };
  }

  const newUnit: OwnedUnit = {
    uid: generateUnitUid(),
    templateId: template.id,
    stars: 1,
    boardPos: null,
    benchIndex: freeBenchIndex ?? BENCH_SIZE,
  };

  const updatedUnits = resolveUnitMerges([...state.units, newUnit]);
  const updatedShop = state.shop.map((s) =>
    s.index === slotIndex ? { ...s, templateId: null } : s
  );

  return {
    success: true,
    state: {
      ...state,
      gold: state.gold - template.cost,
      units: updatedUnits,
      shop: updatedShop,
    },
  };
}

/** Calcule la valeur de revente d'une unite selon son cout et ses etoiles */
export function getUnitSellValue(unit: OwnedUnit): number {
  const template = UNITS_BY_ID[unit.templateId];
  if (!template) return 1;
  if (unit.stars === 1) return template.cost;
  if (unit.stars === 2) return template.cost * 3 - 1;
  return template.cost * 9 - 2;
}

/** Vend une unite du banc ou du plateau */
export function sellOwnedUnit(state: PlayerPrepState, unitUid: string): ActionResult {
  const target = state.units.find((u) => u.uid === unitUid);
  if (!target) {
    return { success: false, state, error: 'Unite introuvable.' };
  }

  const refund = getUnitSellValue(target);

  return {
    success: true,
    state: {
      ...state,
      gold: state.gold + refund,
      units: state.units.filter((u) => u.uid !== unitUid),
    },
  };
}

/** Rafraichit la boutique contre 2 PO */
export function rerollShop(state: PlayerPrepState): ActionResult {
  if (state.gold < REROLL_COST) {
    return { success: false, state, error: 'Or insuffisant pour reroll.' };
  }

  return {
    success: true,
    state: {
      ...state,
      gold: state.gold - REROLL_COST,
      shop: rollShopSlots(state.level),
      isShopLocked: false,
    },
  };
}

function addXpInternal(level: number, xp: number, gainedXp: number): { level: number; xp: number } {
  let nextLevel = level;
  let nextXp = xp + gainedXp;

  while (nextLevel < MAX_PLAYER_LEVEL) {
    const needed = XP_TO_NEXT_LEVEL[nextLevel];
    if (nextXp >= needed) {
      nextXp -= needed;
      nextLevel += 1;
    } else {
      break;
    }
  }

  if (nextLevel >= MAX_PLAYER_LEVEL) {
    nextXp = 0;
  }

  return { level: nextLevel, xp: nextXp };
}

/** Achete 4 points d'experience contre 4 PO */
export function buyExperience(state: PlayerPrepState): ActionResult {
  if (state.level >= MAX_PLAYER_LEVEL) {
    return { success: false, state, error: 'Niveau maximum atteint.' };
  }
  if (state.gold < XP_BUY_COST) {
    return { success: false, state, error: 'Or insuffisant.' };
  }

  const progressed = addXpInternal(state.level, state.xp, XP_PER_PURCHASE);

  return {
    success: true,
    state: {
      ...state,
      gold: state.gold - XP_BUY_COST,
      level: progressed.level,
      xp: progressed.xp,
    },
  };
}

/** Deplace ou echange une unite vers une case du plateau joueur (lignes 3 a 5) */
export function moveUnitToBoard(
  state: PlayerPrepState,
  unitUid: string,
  targetPos: GridPos
): ActionResult {
  if (
    targetPos.col < 0 ||
    targetPos.col >= BOARD_COLS ||
    targetPos.row < 3 ||
    targetPos.row >= BOARD_ROWS
  ) {
    return { success: false, state, error: 'Case hors de la zone joueur.' };
  }

  const movingUnit = state.units.find((u) => u.uid === unitUid);
  if (!movingUnit) {
    return { success: false, state, error: 'Unite introuvable.' };
  }

  const occupant = state.units.find(
    (u) =>
      u.uid !== unitUid &&
      u.boardPos !== null &&
      u.boardPos.col === targetPos.col &&
      u.boardPos.row === targetPos.row
  );

  // Si l'unite vient du banc et que la case cible est vide, verifier la limite de niveau
  if (movingUnit.boardPos === null && !occupant) {
    const currentBoardCount = state.units.filter((u) => u.boardPos !== null).length;
    if (currentBoardCount >= state.level) {
      return {
        success: false,
        state,
        error: `Limite de ${state.level} unites sur le plateau atteinte.`,
      };
    }
  }

  const updatedUnits = state.units.map((u) => {
    if (u.uid === movingUnit.uid) {
      return {
        ...u,
        boardPos: { ...targetPos },
        benchIndex: null,
      };
    }
    if (occupant && u.uid === occupant.uid) {
      return {
        ...u,
        boardPos: movingUnit.boardPos ? { ...movingUnit.boardPos } : null,
        benchIndex: movingUnit.benchIndex,
      };
    }
    return u;
  });

  return {
    success: true,
    state: {
      ...state,
      units: updatedUnits,
    },
  };
}

/** Deplace ou echange une unite vers un emplacement du banc (0 a 8) */
export function moveUnitToBench(
  state: PlayerPrepState,
  unitUid: string,
  targetBenchIndex: number
): ActionResult {
  if (targetBenchIndex < 0 || targetBenchIndex >= BENCH_SIZE) {
    return { success: false, state, error: 'Emplacement de banc invalide.' };
  }

  const movingUnit = state.units.find((u) => u.uid === unitUid);
  if (!movingUnit) {
    return { success: false, state, error: 'Unite introuvable.' };
  }

  const occupant = state.units.find(
    (u) => u.uid !== unitUid && u.benchIndex === targetBenchIndex
  );

  const updatedUnits = state.units.map((u) => {
    if (u.uid === movingUnit.uid) {
      return {
        ...u,
        boardPos: null,
        benchIndex: targetBenchIndex,
      };
    }
    if (occupant && u.uid === occupant.uid) {
      return {
        ...u,
        boardPos: movingUnit.boardPos ? { ...movingUnit.boardPos } : null,
        benchIndex: movingUnit.benchIndex,
      };
    }
    return u;
  });

  return {
    success: true,
    state: {
      ...state,
      units: updatedUnits,
    },
  };
}

/**
 * Applique les gains de debut de nouvelle manche :
 * +5 PO de base, +1 PO d'interet par tranche de 10 PO (max +5), +1 PO si victoire,
 * +2 XP passifs et rafraichissement gratuit de la boutique (sauf si verrouillee).
 */
export function advanceToNextRound(
  state: PlayerPrepState,
  wonLastCombat: boolean
): PlayerPrepState {
  const interest = Math.min(MAX_INTEREST_GOLD, Math.floor(state.gold / 10));
  const winBonus = wonLastCombat ? 1 : 0;
  const totalGoldGained = BASE_ROUND_GOLD + interest + winBonus;

  const progressed = addXpInternal(state.level, state.xp, XP_PASSIVE_PER_ROUND);
  const nextShop = state.isShopLocked ? state.shop : rollShopSlots(progressed.level);

  return {
    ...state,
    gold: state.gold + totalGoldGained,
    level: progressed.level,
    xp: progressed.xp,
    shop: nextShop,
    isShopLocked: false,
  };
}