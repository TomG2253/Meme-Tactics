import {
  BOARD_COLS,
  BOARD_ROWS,
  STAR_MULTIPLIERS,
  SYNERGIES,
  UNITS_BY_ID,
} from '../data/units';
import {
  CombatEvent,
  CombatUnit,
  GridPos,
  OwnedUnit,
  SpellDefinition,
  SynergyId,
  TeamSide,
} from '../types/game';

const TICK_MS = 100;
const MAX_COMBAT_DURATION_MS = 60_000;
const MANA_ON_ATTACK = 10;

interface ActiveSpeedBuff {
  expiresAtMs: number;
  bonusPercent: number;
}

interface InternalCombatUnit extends CombatUnit {
  baseAttackSpeed: number;
  speedBuffs: ActiveSpeedBuff[];
}

export interface CombatSimulationResult {
  winner: TeamSide | 'draw';
  durationMs: number;
  initialUnits: CombatUnit[];
  events: CombatEvent[];
}

/** Distance de Chebyshev sur la grille 7x6 (autorise les diagonales) */
function gridDistance(a: GridPos, b: GridPos): number {
  return Math.max(Math.abs(a.col - b.col), Math.abs(a.row - b.row));
}

function posKey(pos: GridPos): string {
  return `${pos.col},${pos.row}`;
}

function isInsideBoard(pos: GridPos): boolean {
  return pos.col >= 0 && pos.col < BOARD_COLS && pos.row >= 0 && pos.row < BOARD_ROWS;
}

/** Calcule les bonus cumules des synergies actives pour une equipe */
function computeTeamSynergyBonuses(boardUnits: OwnedUnit[]): {
  hpFlat: number;
  hpPercent: number;
  atkPercent: number;
  attackSpeedPercent: number;
  armorFlat: number;
} {
  const uniqueTemplatesBySynergy: Record<SynergyId, Set<string>> = {
    Cats: new Set(),
    Classic2012: new Set(),
    Brainrot: new Set(),
    Sigma: new Set(),
    Cursed: new Set(),
  };

  for (const unit of boardUnits) {
    const tpl = UNITS_BY_ID[unit.templateId];
    if (!tpl) continue;
    for (const syn of tpl.synergies) {
      uniqueTemplatesBySynergy[syn].add(tpl.id);
    }
  }

  let hpFlat = 0;
  let hpPercent = 0;
  let atkPercent = 0;
  let attackSpeedPercent = 0;
  let armorFlat = 0;

  for (const synId of Object.keys(SYNERGIES) as SynergyId[]) {
    const count = uniqueTemplatesBySynergy[synId].size;
    const def = SYNERGIES[synId];
    let activeTier = null;

    for (const tier of def.tiers) {
      if (count >= tier.count) {
        activeTier = tier;
      }
    }

    if (activeTier?.bonusStats) {
      hpFlat += activeTier.bonusStats.hpFlat ?? 0;
      hpPercent += activeTier.bonusStats.hpPercent ?? 0;
      atkPercent += activeTier.bonusStats.atkPercent ?? 0;
      attackSpeedPercent += activeTier.bonusStats.attackSpeedPercent ?? 0;
      armorFlat += activeTier.bonusStats.armorFlat ?? 0;
    }
  }

  return { hpFlat, hpPercent, atkPercent, attackSpeedPercent, armorFlat };
}

/** Instancie les unites de combat d'un camp avec stats d'etoiles et synergies */
function buildTeamUnits(
  rawUnits: OwnedUnit[],
  side: TeamSide,
  mirrorEnemyBoard: boolean
): InternalCombatUnit[] {
  const onBoard = rawUnits.filter((u) => u.boardPos !== null);
  const bonuses = computeTeamSynergyBonuses(onBoard);
  const result: InternalCombatUnit[] = [];

  for (const owned of onBoard) {
    const tpl = UNITS_BY_ID[owned.templateId];
    if (!tpl || !owned.boardPos) continue;

    const hpMult = STAR_MULTIPLIERS.hp[owned.stars];
    const atkMult = STAR_MULTIPLIERS.atk[owned.stars];

    const scaledHp = tpl.stats.hp * hpMult + bonuses.hpFlat;
    const maxHp = Math.round(scaledHp * (1 + bonuses.hpPercent / 100));
    const atk = Math.round(tpl.stats.atk * atkMult * (1 + bonuses.atkPercent / 100));
    const armor = tpl.stats.armor + bonuses.armorFlat;
    const baseAttackSpeed = Number(
      (tpl.stats.attackSpeed * (1 + bonuses.attackSpeedPercent / 100)).toFixed(3)
    );

    const pos: GridPos =
      side === 'enemy' && mirrorEnemyBoard
        ? {
            col: BOARD_COLS - 1 - owned.boardPos.col,
            row: BOARD_ROWS - 1 - owned.boardPos.row,
          }
        : { col: owned.boardPos.col, row: owned.boardPos.row };

    result.push({
      uid: `${side}_${owned.uid}`,
      templateId: tpl.id,
      name: tpl.name,
      side,
      stars: owned.stars,
      pos,
      maxHp,
      currentHp: maxHp,
      shield: 0,
      atk,
      armor,
      range: tpl.stats.range,
      attackSpeed: baseAttackSpeed,
      baseAttackSpeed,
      currentMana: tpl.stats.startMana,
      maxMana: tpl.stats.maxMana,
      stunnedUntilMs: 0,
      nextAttackAtMs: 0,
      isAlive: true,
      speedBuffs: [],
    });
  }

  return result;
}

/** Applique la reduction d'armure standard : degats * (100 / (100 + armure)) */
function calculateMitigatedDamage(rawDamage: number, armor: number): number {
  const factor = 100 / (100 + Math.max(0, armor));
  return Math.max(1, Math.round(rawDamage * factor));
}

function findNearestEnemy(
  actor: InternalCombatUnit,
  units: InternalCombatUnit[]
): InternalCombatUnit | null {
  let bestTarget: InternalCombatUnit | null = null;
  let bestDist = Infinity;

  for (const candidate of units) {
    if (!candidate.isAlive || candidate.side === actor.side) continue;
    const dist = gridDistance(actor.pos, candidate.pos);
    if (dist < bestDist) {
      bestDist = dist;
      bestTarget = candidate;
    }
  }

  return bestTarget;
}

function findFarthestEnemy(
  actor: InternalCombatUnit,
  units: InternalCombatUnit[]
): InternalCombatUnit | null {
  let bestTarget: InternalCombatUnit | null = null;
  let bestDist = -1;

  for (const candidate of units) {
    if (!candidate.isAlive || candidate.side === actor.side) continue;
    const dist = gridDistance(actor.pos, candidate.pos);
    if (dist > bestDist) {
      bestDist = dist;
      bestTarget = candidate;
    }
  }

  return bestTarget;
}

function findLowestHpAlly(
  actor: InternalCombatUnit,
  units: InternalCombatUnit[]
): InternalCombatUnit | null {
  let bestAlly: InternalCombatUnit | null = null;
  let lowestRatio = Infinity;

  for (const candidate of units) {
    if (!candidate.isAlive || candidate.side !== actor.side) continue;
    const ratio = candidate.currentHp / candidate.maxHp;
    if (ratio < lowestRatio) {
      lowestRatio = ratio;
      bestAlly = candidate;
    }
  }

  return bestAlly;
}

/** Choisit la meilleure case libre adjacente pour se rapprocher de la cible */
function chooseNextStep(
  actor: InternalCombatUnit,
  target: InternalCombatUnit,
  occupiedCells: Set<string>
): GridPos | null {
  let bestPos: GridPos | null = null;
  let bestDist = gridDistance(actor.pos, target.pos);

  for (let dCol = -1; dCol <= 1; dCol++) {
    for (let dRow = -1; dRow <= 1; dRow++) {
      if (dCol === 0 && dRow === 0) continue;
      const candidate: GridPos = {
        col: actor.pos.col + dCol,
        row: actor.pos.row + dRow,
      };
      if (!isInsideBoard(candidate)) continue;
      if (occupiedCells.has(posKey(candidate))) continue;

      const dist = gridDistance(candidate, target.pos);
      if (dist < bestDist) {
        bestDist = dist;
        bestPos = candidate;
      }
    }
  }

  return bestPos;
}

function applyDamage(
  source: InternalCombatUnit,
  target: InternalCombatUnit,
  rawAmount: number,
  isSpell: boolean,
  timeMs: number,
  events: CombatEvent[],
  occupiedCells: Set<string>
): void {
  if (!target.isAlive) return;

  const mitigated = calculateMitigatedDamage(rawAmount, target.armor);
  let remainingDamage = mitigated;

  if (target.shield > 0) {
    const absorbed = Math.min(target.shield, remainingDamage);
    target.shield -= absorbed;
    remainingDamage -= absorbed;
  }

  target.currentHp = Math.max(0, target.currentHp - remainingDamage);

  events.push({
    type: 'DAMAGE',
    timeMs,
    sourceUid: source.uid,
    targetUid: target.uid,
    amount: mitigated,
    isSpell,
  });

  if (target.currentHp === 0) {
    target.isAlive = false;
    occupiedCells.delete(posKey(target.pos));
    events.push({
      type: 'DEATH',
      timeMs,
      uid: target.uid,
    });
  }
}

function resolveSpellTargets(
  caster: InternalCombatUnit,
  primaryEnemy: InternalCombatUnit | null,
  spell: SpellDefinition,
  units: InternalCombatUnit[]
): InternalCombatUnit[] {
  switch (spell.targetMode) {
    case 'self':
      return [caster];

    case 'current_target': {
      if (!primaryEnemy || !primaryEnemy.isAlive) return [];
      if (spell.effectType === 'aoe_damage') {
        const radius = spell.radius ?? 1;
        return units.filter(
          (u) =>
            u.isAlive &&
            u.side !== caster.side &&
            gridDistance(primaryEnemy.pos, u.pos) <= radius
        );
      }
      return [primaryEnemy];
    }

    case 'farthest_enemy': {
      const farthest = findFarthestEnemy(caster, units);
      if (!farthest) return [];
      if (spell.effectType === 'aoe_damage') {
        const radius = spell.radius ?? 1;
        return units.filter(
          (u) =>
            u.isAlive &&
            u.side !== caster.side &&
            gridDistance(farthest.pos, u.pos) <= radius
        );
      }
      return [farthest];
    }

    case 'lowest_hp_ally': {
      const ally = findLowestHpAlly(caster, units);
      return ally ? [ally] : [];
    }

    case 'around_self': {
      const radius = spell.radius ?? 1;
      const wantAllies =
        spell.effectType === 'heal' ||
        spell.effectType === 'shield' ||
        spell.effectType === 'buff_attack_speed';

      return units.filter(
        (u) =>
          u.isAlive &&
          (wantAllies ? u.side === caster.side : u.side !== caster.side) &&
          gridDistance(caster.pos, u.pos) <= radius
      );
    }

    default:
      return [];
  }
}

function executeSpell(
  caster: InternalCombatUnit,
  primaryEnemy: InternalCombatUnit | null,
  units: InternalCombatUnit[],
  timeMs: number,
  events: CombatEvent[],
  occupiedCells: Set<string>
): void {
  const tpl = UNITS_BY_ID[caster.templateId];
  if (!tpl) return;

  const spell = tpl.spell;
  const targets = resolveSpellTargets(caster, primaryEnemy, spell, units);
  if (targets.length === 0) return;

  caster.currentMana = 0;
  const spellValue = spell.values[caster.stars - 1];

  events.push({
    type: 'CAST_SPELL',
    timeMs,
    casterUid: caster.uid,
    spellName: spell.name,
    targetUids: targets.map((t) => t.uid),
  });

  for (const target of targets) {
    if (!target.isAlive) continue;

    switch (spell.effectType) {
      case 'damage':
      case 'aoe_damage':
        applyDamage(caster, target, spellValue, true, timeMs, events, occupiedCells);
        break;

      case 'heal': {
        const healed = Math.min(target.maxHp - target.currentHp, spellValue);
        target.currentHp += healed;
        events.push({
          type: 'HEAL',
          timeMs,
          sourceUid: caster.uid,
          targetUid: target.uid,
          amount: healed,
        });
        break;
      }

      case 'shield':
        target.shield += spellValue;
        events.push({
          type: 'SHIELD',
          timeMs,
          targetUid: target.uid,
          amount: spellValue,
        });
        break;

      case 'stun': {
        const duration = spell.durationMs ?? 1500;
        target.stunnedUntilMs = Math.max(target.stunnedUntilMs, timeMs + duration);
        events.push({
          type: 'STUN',
          timeMs,
          targetUid: target.uid,
          durationMs: duration,
        });
        break;
      }

      case 'buff_attack_speed': {
        const duration = spell.durationMs ?? 4000;
        target.speedBuffs.push({
          expiresAtMs: timeMs + duration,
          bonusPercent: spellValue,
        });
        break;
      }
    }
  }
}

function refreshAttackSpeed(unit: InternalCombatUnit, timeMs: number): void {
  unit.speedBuffs = unit.speedBuffs.filter((b) => b.expiresAtMs > timeMs);
  const totalBonus = unit.speedBuffs.reduce((sum, b) => sum + b.bonusPercent, 0);
  unit.attackSpeed = Number(
    (unit.baseAttackSpeed * (1 + totalBonus / 100)).toFixed(3)
  );
}

function snapshotCombatUnit(unit: InternalCombatUnit): CombatUnit {
  return {
    uid: unit.uid,
    templateId: unit.templateId,
    name: unit.name,
    side: unit.side,
    stars: unit.stars,
    pos: { ...unit.pos },
    maxHp: unit.maxHp,
    currentHp: unit.currentHp,
    shield: unit.shield,
    atk: unit.atk,
    armor: unit.armor,
    range: unit.range,
    attackSpeed: unit.attackSpeed,
    currentMana: unit.currentMana,
    maxMana: unit.maxMana,
    stunnedUntilMs: unit.stunnedUntilMs,
    nextAttackAtMs: unit.nextAttackAtMs,
    isAlive: unit.isAlive,
  };
}

/**
 * Simule un combat complet par pas de 100ms et retourne le journal d'evenements.
 * @param playerBoard Unites du joueur (lignes 3..5)
 * @param enemyBoard Unites adverses (lignes 3..5 si mirrorEnemyBoard=true, ou 0..2 si false)
 * @param mirrorEnemyBoard True par defaut pour retourner le plateau d'un adversaire Firestore
 */
export function simulateCombat(
  playerBoard: OwnedUnit[],
  enemyBoard: OwnedUnit[],
  mirrorEnemyBoard = true
): CombatSimulationResult {
  const playerUnits = buildTeamUnits(playerBoard, 'player', false);
  const enemyUnits = buildTeamUnits(enemyBoard, 'enemy', mirrorEnemyBoard);

  const allUnits: InternalCombatUnit[] = [...playerUnits, ...enemyUnits];
  const initialUnits = allUnits.map(snapshotCombatUnit);
  const events: CombatEvent[] = [];

  const occupiedCells = new Set<string>(allUnits.map((u) => posKey(u.pos)));

  let timeMs = 0;

  while (timeMs <= MAX_COMBAT_DURATION_MS) {
    const alivePlayers = allUnits.filter((u) => u.isAlive && u.side === 'player');
    const aliveEnemies = allUnits.filter((u) => u.isAlive && u.side === 'enemy');

    if (alivePlayers.length === 0 || aliveEnemies.length === 0) {
      const winner: TeamSide | 'draw' =
        alivePlayers.length > 0
          ? 'player'
          : aliveEnemies.length > 0
            ? 'enemy'
            : 'draw';

      events.push({ type: 'COMBAT_END', timeMs, winner });
      return { winner, durationMs: timeMs, initialUnits, events };
    }

    // Ordre d'action deterministe : unites les plus proches de la ligne centrale en premier
    const turnOrder = [...allUnits]
      .filter((u) => u.isAlive)
      .sort((a, b) => Math.abs(2.5 - a.pos.row) - Math.abs(2.5 - b.pos.row));

    for (const actor of turnOrder) {
      if (!actor.isAlive) continue;

      refreshAttackSpeed(actor, timeMs);

      if (actor.stunnedUntilMs > timeMs) {
        continue;
      }

      const target = findNearestEnemy(actor, allUnits);
      if (!target) continue;

      // Priorite au lancement du sort si mana plein
      if (actor.currentMana >= actor.maxMana) {
        executeSpell(actor, target, allUnits, timeMs, events, occupiedCells);
        continue;
      }

      const distance = gridDistance(actor.pos, target.pos);

      if (distance <= actor.range) {
        if (timeMs >= actor.nextAttackAtMs) {
          events.push({
            type: 'ATTACK',
            timeMs,
            attackerUid: actor.uid,
            targetUid: target.uid,
          });

          applyDamage(actor, target, actor.atk, false, timeMs, events, occupiedCells);

          actor.currentMana = Math.min(actor.maxMana, actor.currentMana + MANA_ON_ATTACK);
          const cooldownMs = Math.max(TICK_MS, Math.round(1000 / actor.attackSpeed));
          actor.nextAttackAtMs = timeMs + cooldownMs;
        }
      } else {
        // Deplacement d'une case toutes les 400ms (4 ticks)
        if (timeMs % 400 === 0) {
          const nextPos = chooseNextStep(actor, target, occupiedCells);
          if (nextPos) {
            const from = { ...actor.pos };
            occupiedCells.delete(posKey(from));
            actor.pos = nextPos;
            occupiedCells.add(posKey(nextPos));

            events.push({
              type: 'MOVE',
              timeMs,
              uid: actor.uid,
              from,
              to: { ...nextPos },
            });
          }
        }
      }
    }

    timeMs += TICK_MS;
  }

  events.push({ type: 'COMBAT_END', timeMs, winner: 'draw' });
  return { winner: 'draw', durationMs: timeMs, initialUnits, events };
}