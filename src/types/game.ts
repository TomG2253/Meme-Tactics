export type RarityCost = 1 | 2 | 3 | 4 | 5;
export type StarLevel = 1 | 2 | 3;
export type TeamSide = 'player' | 'enemy';

export type SynergyId =
  | 'Cats'
  | 'Classic2012'
  | 'Brainrot'
  | 'Sigma'
  | 'Cursed';

export interface SynergyTier {
  count: number;
  label: string;
  bonusStats?: {
    hpFlat?: number;
    hpPercent?: number;
    atkPercent?: number;
    attackSpeedPercent?: number;
    armorFlat?: number;
  };
}

export interface SynergyDefinition {
  id: SynergyId;
  name: string;
  description: string;
  tiers: SynergyTier[];
}

export type SpellEffectType =
  | 'damage'
  | 'aoe_damage'
  | 'heal'
  | 'shield'
  | 'stun'
  | 'buff_attack_speed';

export type SpellTargetMode =
  | 'current_target'
  | 'farthest_enemy'
  | 'lowest_hp_ally'
  | 'self'
  | 'around_self';

export interface SpellDefinition {
  name: string;
  description: string;
  effectType: SpellEffectType;
  targetMode: SpellTargetMode;
  /** Valeur principale (degats, soin, bouclier ou % de buff) par niveau d'etoile [1*, 2*, 3*] */
  values: [number, number, number];
  /** Rayon en cases pour les sorts de zone (1 = cases adjacentes) */
  radius?: number;
  /** Duree en millisecondes pour stun ou buff */
  durationMs?: number;
}

export interface BaseUnitStats {
  hp: number;
  atk: number;
  armor: number;
  /** Portee en cases (1 = corps a corps, 3-4 = distance) */
  range: number;
  /** Attaques par seconde */
  attackSpeed: number;
  maxMana: number;
  startMana: number;
}

export interface UnitTemplate {
  /** Doit correspondre au nom du fichier dans src/assets/memes/<id>.gif */
  id: string;
  name: string;
  cost: RarityCost;
  synergies: SynergyId[];
  stats: BaseUnitStats;
  spell: SpellDefinition;
}

export interface GridPos {
  /** Colonne de 0 a 6 */
  col: number;
  /** Ligne de 0 a 5 (0-2 = ennemi, 3-5 = joueur) */
  row: number;
}

/** Unite possedee par le joueur sur le banc ou le plateau */
export interface OwnedUnit {
  uid: string;
  templateId: string;
  stars: StarLevel;
  /** null si l'unite est sur le banc */
  boardPos: GridPos | null;
  /** Index de 0 a 8 si l'unite est sur le banc */
  benchIndex: number | null;
}

/** Etat d'une unite pendant la simulation de combat */
export interface CombatUnit {
  uid: string;
  templateId: string;
  name: string;
  side: TeamSide;
  stars: StarLevel;
  pos: GridPos;
  maxHp: number;
  currentHp: number;
  shield: number;
  atk: number;
  armor: number;
  range: number;
  attackSpeed: number;
  currentMana: number;
  maxMana: number;
  stunnedUntilMs: number;
  nextAttackAtMs: number;
  isAlive: boolean;
}

/** Evenements produits par simulateCombat() et rejoues par l'interface */
export type CombatEvent =
  | { type: 'MOVE'; timeMs: number; uid: string; from: GridPos; to: GridPos }
  | { type: 'ATTACK'; timeMs: number; attackerUid: string; targetUid: string }
  | { type: 'CAST_SPELL'; timeMs: number; casterUid: string; spellName: string; targetUids: string[] }
  | { type: 'DAMAGE'; timeMs: number; sourceUid: string; targetUid: string; amount: number; isSpell: boolean }
  | { type: 'HEAL'; timeMs: number; sourceUid: string; targetUid: string; amount: number }
  | { type: 'SHIELD'; timeMs: number; targetUid: string; amount: number }
  | { type: 'STUN'; timeMs: number; targetUid: string; durationMs: number }
  | { type: 'DEATH'; timeMs: number; uid: string }
  | { type: 'COMBAT_END'; timeMs: number; winner: TeamSide | 'draw' };