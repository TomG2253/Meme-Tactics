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
  OwnedUnit,
  SpellDefinition,
  SynergyId,
  TeamSide,
  Vec2,
} from '../types/game';

const TICK_MS = 100;
const MAX_COMBAT_DURATION_MS = 60_000;
const MANA_ON_ATTACK = 10;

/** Vitesse de deplacement en cases par seconde (2.2 cases/s = 0.22 case par tick) */
const MOVE_SPEED_PER_SEC = 2.2;
/** Rayon physique d'une unite pour les collisions souples */
const UNIT_RADIUS = 0.42;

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

/** Distance euclidienne entre deux positions continues */
function vecDistance(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function clampToArena(pos: Vec2): Vec2 {
  return {
    x: Math.max(0.45, Math.min(BOARD_COLS - 0.45, pos.x)),
    y: Math.max(0.45, Math.min(BOARD_ROWS - 0.45, pos.y)),
  };
}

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

    const gridCol =
      side === 'enemy' && mirrorEnemyBoard
        ? BOARD_COLS - 1 - owned.boardPos.col
        : owned.boardPos.col;
    const gridRow =
      side === 'enemy' && mirrorEnemyBoard
        ? BOARD_ROWS - 1 - owned.boardPos.row
        : owned.boardPos.row;

    // Centre de la case en coordonnees continues
    const pos: Vec2 = {
      x: gridCol + 0.5,
      y: gridRow + 0.5,
    };

    result.push({
      uid: `${side}_${owned.uid}`,
      templateId: tpl.id,
      name: tpl.name,
      side,
      stars: owned.stars,
      pos,
      facing: pos.x > BOARD_COLS / 2 ? 'left' : 'right',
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
    const dist = vecDistance(actor.pos, candidate.pos);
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
    const dist = vecDistance(actor.pos, candidate.pos);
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

/**
 * Calcule le deplacement continu sur un tick :
 * 1. Attraction directe vers la cible
 * 2. Force de separation souple avec les autres unites proches (style Boids)
 */
function computeFluidStep(
  actor: InternalCombatUnit,
  target: InternalCombatUnit,
  allUnits: InternalCombatUnit[]
): Vec2 {
  const stepDistance = MOVE_SPEED_PER_SEC * (TICK_MS / 1000);

  const dx = target.pos.x - actor.pos.x;
  const dy = target.pos.y - actor.pos.y;
  const distToTarget = Math.hypot(dx, dy);

  let dirX = distToTarget > 0.001 ? dx / distToTarget : 0;
  let dirY = distToTarget > 0.001 ? dy / distToTarget : 0;

  // Force de separation pour glisser autour des allies et ennemis sans blocage
  let sepX = 0;
  let sepY = 0;
  const minSeparation = UNIT_RADIUS * 2;

  for (const other of allUnits) {
    if (!other.isAlive || other.uid === actor.uid) continue;
    const odx = actor.pos.x - other.pos.x;
    const ody = actor.pos.y - other.pos.y;
    const d = Math.hypot(odx, ody);

    if (d > 0.0001 && d < minSeparation) {
      const pushStrength = (minSeparation - d) / minSeparation;
      sepX += (odx / d) * pushStrength * 1.35;
      sepY += (ody / d) * pushStrength * 1.35;
    } else if (d <= 0.0001) {
      // Micro decalage deterministe si superposition exacte
      sepX += actor.side === 'player' ? 0.25 : -0.25;
    }
  }

  const combinedX = dirX + sepX;
  const combinedY = dirY + sepY;
  const combinedLen = Math.hypot(combinedX, combinedY);

  if (combinedLen < 0.001) {
    return { ...actor.pos };
  }

  // Ne pas depasser la portee d'attaque
  const effectiveRange = actor.range + 0.15;
  const maxAllowedAdvance = Math.max(0.05, distToTarget - effectiveRange + 0.1);
  const actualStep = Math.min(stepDistance, maxAllowedAdvance);

  const nextPos = clampToArena({
    x: actor.pos.x + (combinedX / combinedLen) * actualStep,
    y: actor.pos.y + (combinedY / combinedLen) * actualStep,
  });

  return {
    x: Number(nextPos.x.toFixed(3)),
    y: Number(nextPos.y.toFixed(3)),
  };
}

function applyDamage(
  source: InternalCombatUnit,
  target: InternalCombatUnit,
  rawAmount: number,
  isSpell: boolean,
  timeMs: number,
  events: CombatEvent[]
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
    events.push({
      type: 'DEATH',
      timeMs,
      uid: target.uid,
      pos: { ...target.pos },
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
        const radius = (spell.radius ?? 1) + 0.35;
        return units.filter(
          (u) =>
            u.isAlive &&
            u.side !== caster.side &&
            vecDistance(primaryEnemy.pos, u.pos) <= radius
        );
      }
      return [primaryEnemy];
    }

    case 'farthest_enemy': {
      const farthest = findFarthestEnemy(caster, units);
      if (!farthest) return [];
      if (spell.effectType === 'aoe_damage') {
        const radius = (spell.radius ?? 1) + 0.35;
        return units.filter(
          (u) =>
            u.isAlive &&
            u.side !== caster.side &&
            vecDistance(farthest.pos, u.pos) <= radius
        );
      }
      return [farthest];
    }

    case 'lowest_hp_ally': {
      const ally = findLowestHpAlly(caster, units);
      return ally ? [ally] : [];
    }

    case 'around_self': {
      const radius = (spell.radius ?? 1) + 0.35;
      const wantAllies =
        spell.effectType === 'heal' ||
        spell.effectType === 'shield' ||
        spell.effectType === 'buff_attack_speed';

      return units.filter(
        (u) =>
          u.isAlive &&
          (wantAllies ? u.side === caster.side : u.side !== caster.side) &&
          vecDistance(caster.pos, u.pos) <= radius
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
  events: CombatEvent[]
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
        applyDamage(caster, target, spellValue, true, timeMs, events);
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
    facing: unit.facing,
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

    const turnOrder = [...allUnits]
      .filter((u) => u.isAlive)
      .sort((a, b) => Math.abs(3.0 - a.pos.y) - Math.abs(3.0 - b.pos.y));

    for (const actor of turnOrder) {
      if (!actor.isAlive) continue;

      refreshAttackSpeed(actor, timeMs);

      if (actor.stunnedUntilMs > timeMs) {
        continue;
      }

      const target = findNearestEnemy(actor, allUnits);
      if (!target) continue;

      if (target.pos.x < actor.pos.x - 0.05) {
        actor.facing = 'left';
      } else if (target.pos.x > actor.pos.x + 0.05) {
        actor.facing = 'right';
      }

      if (actor.currentMana >= actor.maxMana) {
        executeSpell(actor, target, allUnits, timeMs, events);
        continue;
      }

      const distance = vecDistance(actor.pos, target.pos);
      const effectiveRange = actor.range + 0.25;

      if (distance <= effectiveRange) {
        if (timeMs >= actor.nextAttackAtMs) {
          const isMelee = actor.range <= 1;

          events.push({
            type: 'ATTACK',
            timeMs,
            attackerUid: actor.uid,
            targetUid: target.uid,
            isMelee,
          });

          applyDamage(actor, target, actor.atk, false, timeMs, events);

          actor.currentMana = Math.min(actor.maxMana, actor.currentMana + MANA_ON_ATTACK);
          const cooldownMs = Math.max(TICK_MS, Math.round(1000 / actor.attackSpeed));
          actor.nextAttackAtMs = timeMs + cooldownMs;
        }
      } else {
        // Deplacement continu a chaque tick de 100ms
        const from = { ...actor.pos };
        const nextPos = computeFluidStep(actor, target, allUnits);

        if (vecDistance(from, nextPos) >= 0.015) {
          actor.pos = nextPos;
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

    timeMs += TICK_MS;
  }

  events.push({ type: 'COMBAT_END', timeMs, winner: 'draw' });
  return { winner: 'draw', durationMs: timeMs, initialUnits, events };
}