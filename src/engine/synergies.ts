import { SYNERGIES, UNITS_BY_ID } from '../data/units';
import { OwnedUnit, SynergyId, SynergyTier } from '../types/game';

export interface ActiveSynergyStatus {
  id: SynergyId;
  name: string;
  description: string;
  count: number;
  activeTier: SynergyTier | null;
  nextTier: SynergyTier | null;
  allTiers: SynergyTier[];
  /** True si au moins le premier palier est atteint */
  isActive: boolean;
}

/**
 * Calcule l'etat de toutes les synergies a partir des unites posees sur le plateau.
 * Deux exemplaires identiques du meme meme ne comptent que pour 1 point de synergie.
 */
export function evaluateBoardSynergies(units: OwnedUnit[]): ActiveSynergyStatus[] {
  const onBoard = units.filter((u) => u.boardPos !== null);

  const uniqueUnitsBySynergy: Record<SynergyId, Set<string>> = {
    Cats: new Set(),
    Classic2012: new Set(),
    Brainrot: new Set(),
    Sigma: new Set(),
    Cursed: new Set(),
  };

  for (const unit of onBoard) {
    const template = UNITS_BY_ID[unit.templateId];
    if (!template) continue;

    for (const synergyId of template.synergies) {
      uniqueUnitsBySynergy[synergyId].add(template.id);
    }
  }

  const statuses: ActiveSynergyStatus[] = [];

  for (const synergyId of Object.keys(SYNERGIES) as SynergyId[]) {
    const def = SYNERGIES[synergyId];
    const count = uniqueUnitsBySynergy[synergyId].size;

    let activeTier: SynergyTier | null = null;
    let nextTier: SynergyTier | null = null;

    for (const tier of def.tiers) {
      if (count >= tier.count) {
        activeTier = tier;
      } else if (!nextTier) {
        nextTier = tier;
      }
    }

    statuses.push({
      id: def.id,
      name: def.name,
      description: def.description,
      count,
      activeTier,
      nextTier,
      allTiers: def.tiers,
      isActive: activeTier !== null,
    });
  }

  // Tri : synergies actives en premier, puis par nombre d'unites decroissant
  return statuses
    .filter((s) => s.count > 0)
    .sort((a, b) => {
      if (a.isActive !== b.isActive) {
        return a.isActive ? -1 : 1;
      }
      if (b.count !== a.count) {
        return b.count - a.count;
      }
      return a.name.localeCompare(b.name);
    });
}