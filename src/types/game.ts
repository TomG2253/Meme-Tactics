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
  values: [number, number, number];
  radius?: number;
  durationMs?: number;
}

export interface BaseUnitStats {
  hp: number;
  atk: number;
  armor: number;
  range: number;
  attackSpeed: number;
  maxMana: number;
  startMana: number;
}

export interface UnitTemplate {
  id: string;
  name: string;
  cost: RarityCost;
  synergies: SynergyId[];
  stats: BaseUnitStats;
  spell: SpellDefinition;
}

/** Position discrete sur la grille 7x6 (phase de preparation) */
export interface GridPos {
  col: number;
  row: number;
}

/** Position continue flottante dans l'arene (phase de combat) */
export interface Vec2 {
  x: number;
  y: number;
}

export interface OwnedUnit {
  uid: string;
  templateId: string;
  stars: StarLevel;
  boardPos: GridPos | null;
  benchIndex: number | null;
}

export interface CombatUnit {
  uid: string;
  templateId: string;
  name: string;
  side: TeamSide;
  stars: StarLevel;
  pos: Vec2;
  facing: 'left' | 'right';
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

export type CombatEvent =
  | { type: 'MOVE'; timeMs: number; uid: string; from: Vec2; to: Vec2 }
  | {
      type: 'ATTACK';
      timeMs: number;
      attackerUid: string;
      targetUid: string;
      isMelee: boolean;
    }
  | {
      type: 'CAST_SPELL';
      timeMs: number;
      casterUid: string;
      spellName: string;
      targetUids: string[];
    }
  | {
      type: 'DAMAGE';
      timeMs: number;
      sourceUid: string;
      targetUid: string;
      amount: number;
      isSpell: boolean;
    }
  | { type: 'HEAL'; timeMs: number; sourceUid: string; targetUid: string; amount: number }
  | { type: 'SHIELD'; timeMs: number; targetUid: string; amount: number }
  | { type: 'STUN'; timeMs: number; targetUid: string; durationMs: number }
  | { type: 'DEATH'; timeMs: number; uid: string; pos: Vec2 }
  | { type: 'COMBAT_END'; timeMs: number; winner: TeamSide | 'draw' };