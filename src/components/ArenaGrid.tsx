import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BOARD_COLS,
  BOARD_ROWS,
  STAR_MULTIPLIERS,
  UNITS_BY_ID,
} from '../data/units';
import { CombatSimulationResult } from '../engine/combat';
import {
  CombatEvent,
  CombatUnit,
  GridPos,
  OwnedUnit,
  TeamSide,
  Vec2,
} from '../types/game';
import { MEME_GIFS } from '../utils/memeAssets';
import './ArenaGrid.css';

interface FloatingText {
  id: string;
  x: number;
  y: number;
  text: string;
  variant: 'damage' | 'spell' | 'heal' | 'shield' | 'stun';
}

interface SpellCallout {
  id: string;
  unitName: string;
  spellName: string;
  side: TeamSide;
}

interface DamageTrail {
  id: string;
  startPercent: number;
  widthPercent: number;
  phase: 'yellow' | 'grey';
}

interface RangedProjectile {
  id: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  side: TeamSide;
}

interface MeleeSlashVfx {
  id: string;
  x: number;
  y: number;
  angleDeg: number;
  side: TeamSide;
}

interface DeathBurstVfx {
  id: string;
  x: number;
  y: number;
  side: TeamSide;
}

interface SpellVisualEffect {
  id: string;
  type: 'aoe_circle' | 'heal_cross';
  x: number;
  y: number;
  radius: number;
}

export interface ArenaGridProps {
  phase: 'prep' | 'combat';
  speedMultiplier: 1 | 2;
  playerUnits: OwnedUnit[];
  selectedUnitUid: string | null;
  onSelectUnit: (uid: string | null) => void;
  onMoveToBoard: (unitUid: string, targetPos: GridPos) => void;
  combatResult: CombatSimulationResult | null;
  onInspectCombatUnit?: (unit: CombatUnit) => void;
  onCombatTick?: (elapsedMs: number) => void;
  onCombatReplayFinished?: (winner: TeamSide | 'draw') => void;
}

const REPLAY_TICK_MS = 50;

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');
}

export const ArenaGrid: React.FC<ArenaGridProps> = ({
  phase,
  speedMultiplier,
  playerUnits,
  selectedUnitUid,
  onSelectUnit,
  onMoveToBoard,
  combatResult,
  onInspectCombatUnit,
  onCombatTick,
  onCombatReplayFinished,
}) => {
  const [combatUnits, setCombatUnits] = useState<CombatUnit[]>([]);
  const [hitFlashUids, setHitFlashUids] = useState<Record<string, boolean>>({});
  const [movingUids, setMovingUids] = useState<Record<string, boolean>>({});
  const [meleeLunges, setMeleeLunges] = useState<Record<string, { dx: number; dy: number }>>({});
  const [damageTrails, setDamageTrails] = useState<Record<string, DamageTrail[]>>({});
  const [projectiles, setProjectiles] = useState<RangedProjectile[]>([]);
  const [meleeSlashes, setMeleeSlashes] = useState<MeleeSlashVfx[]>([]);
  const [deathBursts, setDeathBursts] = useState<DeathBurstVfx[]>([]);
  const [spellEffects, setSpellEffects] = useState<SpellVisualEffect[]>([]);
  const [floatingTexts, setFloatingTexts] = useState<FloatingText[]>([]);
  const [spellCallout, setSpellCallout] = useState<SpellCallout | null>(null);
  const [arenaShaking, setArenaShaking] = useState<boolean>(false);
  const [currentTimeMs, setCurrentTimeMs] = useState<number>(0);

  const eventCursorRef = useRef<number>(0);
  const elapsedMsRef = useRef<number>(0);
  const finishedNotifiedRef = useRef<boolean>(false);

  const speedRef = useRef<1 | 2>(speedMultiplier);
  speedRef.current = speedMultiplier;

  const onCombatTickRef = useRef(onCombatTick);
  onCombatTickRef.current = onCombatTick;

  const onCombatFinishedRef = useRef(onCombatReplayFinished);
  onCombatFinishedRef.current = onCombatReplayFinished;

  useEffect(() => {
    if (phase !== 'combat' || !combatResult) {
      setCombatUnits([]);
      setFloatingTexts([]);
      setSpellCallout(null);
      setHitFlashUids({});
      setMovingUids({});
      setMeleeLunges({});
      setDamageTrails({});
      setProjectiles([]);
      setMeleeSlashes([]);
      setDeathBursts([]);
      setSpellEffects([]);
      setArenaShaking(false);
      setCurrentTimeMs(0);
      eventCursorRef.current = 0;
      elapsedMsRef.current = 0;
      finishedNotifiedRef.current = false;
      return;
    }

    const clonedInitial: CombatUnit[] = combatResult.initialUnits.map((u) => ({
      ...u,
      pos: { ...u.pos },
    }));

    setCombatUnits(clonedInitial);
    setFloatingTexts([]);
    setSpellCallout(null);
    setDamageTrails({});
    setProjectiles([]);
    setMeleeSlashes([]);
    setDeathBursts([]);
    setSpellEffects([]);
    eventCursorRef.current = 0;
    elapsedMsRef.current = 0;
    finishedNotifiedRef.current = false;

    const intervalId = window.setInterval(() => {
      elapsedMsRef.current += REPLAY_TICK_MS * speedRef.current;
      const nowMs = elapsedMsRef.current;
      setCurrentTimeMs(nowMs);
      onCombatTickRef.current?.(nowMs);

      const events = combatResult.events;
      const batch: CombatEvent[] = [];

      while (
        eventCursorRef.current < events.length &&
        events[eventCursorRef.current].timeMs <= nowMs
      ) {
        batch.push(events[eventCursorRef.current]);
        eventCursorRef.current += 1;
      }

      if (batch.length === 0) return;

      setCombatUnits((prevUnits) => {
        const map = new Map<string, CombatUnit>(
          prevUnits.map((u) => [u.uid, { ...u, pos: { ...u.pos } }])
        );

        const newFloats: FloatingText[] = [];
        const newHits: string[] = [];
        const newMovers: string[] = [];
        const newLunges: Record<string, { dx: number; dy: number }> = {};
        const newProjectiles: RangedProjectile[] = [];
        const newSlashes: MeleeSlashVfx[] = [];
        const newDeaths: DeathBurstVfx[] = [];
        const newSpellVfx: SpellVisualEffect[] = [];
        const newTrails: Array<{ uid: string; trail: DamageTrail }> = [];
        let triggerHeavyShake = false;

        for (const ev of batch) {
          switch (ev.type) {
            case 'MOVE': {
              const unit = map.get(ev.uid);
              if (unit) {
                if (ev.to.x < unit.pos.x - 0.01) unit.facing = 'left';
                else if (ev.to.x > unit.pos.x + 0.01) unit.facing = 'right';
                unit.pos = { ...ev.to };
                newMovers.push(unit.uid);
              }
              break;
            }

            case 'ATTACK': {
              const attacker = map.get(ev.attackerUid);
              const target = map.get(ev.targetUid);
              if (attacker && target) {
                attacker.currentMana = Math.min(
                  attacker.maxMana,
                  attacker.currentMana + 10
                );
                attacker.facing = target.pos.x < attacker.pos.x ? 'left' : 'right';

                const dx = target.pos.x - attacker.pos.x;
                const dy = target.pos.y - attacker.pos.y;
                const dist = Math.hypot(dx, dy) || 1;

                if (ev.isMelee) {
                  // Fente physique vers l'adversaire + arc de coupe sur la cible
                  newLunges[attacker.uid] = {
                    dx: (dx / dist) * 34,
                    dy: (dy / dist) * 34,
                  };

                  const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
                  newSlashes.push({
                    id: `slash_${attacker.uid}_${ev.timeMs}_${Math.random()}`,
                    x: target.pos.x,
                    y: target.pos.y,
                    angleDeg,
                    side: attacker.side,
                  });
                } else {
                  // Rayon projectile pour les attaques a distance
                  newProjectiles.push({
                    id: `proj_${attacker.uid}_${ev.timeMs}_${Math.random()}`,
                    fromX: attacker.pos.x,
                    fromY: attacker.pos.y,
                    toX: target.pos.x,
                    toY: target.pos.y,
                    side: attacker.side,
                  });
                }
              }
              break;
            }

            case 'CAST_SPELL': {
              const caster = map.get(ev.casterUid);
              if (caster) {
                caster.currentMana = 0;
                setSpellCallout({
                  id: `${ev.casterUid}_${ev.timeMs}`,
                  unitName: caster.name,
                  spellName: ev.spellName,
                  side: caster.side,
                });

                const tpl = UNITS_BY_ID[caster.templateId];
                if (tpl && tpl.spell.effectType === 'aoe_damage') {
                  triggerHeavyShake = true;
                  const primaryTarget =
                    ev.targetUids.length > 0 ? map.get(ev.targetUids[0]) : undefined;
                  const centerPos =
                    tpl.spell.targetMode === 'around_self'
                      ? caster.pos
                      : primaryTarget?.pos ?? caster.pos;

                  newSpellVfx.push({
                    id: `aoe_${caster.uid}_${ev.timeMs}_${Math.random()}`,
                    type: 'aoe_circle',
                    x: centerPos.x,
                    y: centerPos.y,
                    radius: tpl.spell.radius ?? 1,
                  });
                }
              }
              break;
            }

            case 'DAMAGE': {
              const target = map.get(ev.targetUid);
              if (target) {
                const hpBefore = target.currentHp;
                let rem = ev.amount;

                if (target.shield > 0) {
                  const absorbed = Math.min(target.shield, rem);
                  target.shield -= absorbed;
                  rem -= absorbed;
                }

                target.currentHp = Math.max(0, target.currentHp - rem);
                const actualHpLost = hpBefore - target.currentHp;

                if (actualHpLost > 0 && target.maxHp > 0) {
                  const startPercent = (target.currentHp / target.maxHp) * 100;
                  const widthPercent = (actualHpLost / target.maxHp) * 100;
                  newTrails.push({
                    uid: target.uid,
                    trail: {
                      id: `trail_${target.uid}_${ev.timeMs}_${Math.random()}`,
                      startPercent,
                      widthPercent,
                      phase: 'yellow',
                    },
                  });
                }

                if (ev.amount >= 150 || ev.isSpell) {
                  triggerHeavyShake = true;
                }

                newHits.push(target.uid);
                newFloats.push({
                  id: `dmg_${ev.targetUid}_${ev.timeMs}_${Math.random()}`,
                  x: target.pos.x,
                  y: target.pos.y - 0.35,
                  text: `-${ev.amount}`,
                  variant: ev.isSpell ? 'spell' : 'damage',
                });
              }
              break;
            }

            case 'HEAL': {
              const target = map.get(ev.targetUid);
              if (target) {
                target.currentHp = Math.min(target.maxHp, target.currentHp + ev.amount);
                newSpellVfx.push({
                  id: `healvfx_${ev.targetUid}_${ev.timeMs}_${Math.random()}`,
                  type: 'heal_cross',
                  x: target.pos.x,
                  y: target.pos.y,
                  radius: 1,
                });
                newFloats.push({
                  id: `heal_${ev.targetUid}_${ev.timeMs}_${Math.random()}`,
                  x: target.pos.x,
                  y: target.pos.y - 0.35,
                  text: `+${ev.amount}`,
                  variant: 'heal',
                });
              }
              break;
            }

            case 'SHIELD': {
              const target = map.get(ev.targetUid);
              if (target) {
                target.shield += ev.amount;
                newFloats.push({
                  id: `shd_${ev.targetUid}_${ev.timeMs}_${Math.random()}`,
                  x: target.pos.x,
                  y: target.pos.y - 0.35,
                  text: `+${ev.amount}`,
                  variant: 'shield',
                });
              }
              break;
            }

            case 'STUN': {
              const target = map.get(ev.targetUid);
              if (target) {
                target.stunnedUntilMs = ev.timeMs + ev.durationMs;
                newFloats.push({
                  id: `stun_${ev.targetUid}_${ev.timeMs}_${Math.random()}`,
                  x: target.pos.x,
                  y: target.pos.y - 0.35,
                  text: 'STUN',
                  variant: 'stun',
                });
              }
              break;
            }

            case 'DEATH': {
              const target = map.get(ev.uid);
              if (target) {
                target.isAlive = false;
                target.currentHp = 0;
                newDeaths.push({
                  id: `death_${ev.uid}_${ev.timeMs}`,
                  x: ev.pos.x,
                  y: ev.pos.y,
                  side: target.side,
                });
              }
              break;
            }

            case 'COMBAT_END': {
              if (!finishedNotifiedRef.current) {
                finishedNotifiedRef.current = true;
                window.clearInterval(intervalId);
                window.setTimeout(() => {
                  onCombatFinishedRef.current?.(ev.winner);
                }, 900);
              }
              break;
            }
          }
        }

        if (triggerHeavyShake) {
          setArenaShaking(true);
          window.setTimeout(() => setArenaShaking(false), 240);
        }

        if (newMovers.length > 0) {
          setMovingUids((prev) => {
            const next = { ...prev };
            newMovers.forEach((id) => {
              next[id] = true;
            });
            return next;
          });
          window.setTimeout(() => {
            setMovingUids((prev) => {
              const next = { ...prev };
              newMovers.forEach((id) => delete next[id]);
              return next;
            });
          }, 140);
        }

        if (Object.keys(newLunges).length > 0) {
          setMeleeLunges((prev) => ({ ...prev, ...newLunges }));
          const lungeIds = Object.keys(newLunges);
          window.setTimeout(() => {
            setMeleeLunges((prev) => {
              const next = { ...prev };
              lungeIds.forEach((id) => delete next[id]);
              return next;
            });
          }, 150);
        }

        if (newSlashes.length > 0) {
          setMeleeSlashes((prev) => [...prev, ...newSlashes]);
          const slashIds = new Set(newSlashes.map((s) => s.id));
          window.setTimeout(() => {
            setMeleeSlashes((prev) => prev.filter((s) => !slashIds.has(s.id)));
          }, 260);
        }

        if (newDeaths.length > 0) {
          setDeathBursts((prev) => [...prev, ...newDeaths]);
          const deathIds = new Set(newDeaths.map((d) => d.id));
          window.setTimeout(() => {
            setDeathBursts((prev) => prev.filter((d) => !deathIds.has(d.id)));
          }, 550);
        }

        if (newTrails.length > 0) {
          setDamageTrails((prev) => {
            const next = { ...prev };
            for (const item of newTrails) {
              next[item.uid] = [...(next[item.uid] ?? []), item.trail];
            }
            return next;
          });

          const createdIds = new Set(newTrails.map((t) => t.trail.id));

          window.setTimeout(() => {
            setDamageTrails((prev) => {
              const next: Record<string, DamageTrail[]> = {};
              for (const [uid, list] of Object.entries(prev)) {
                next[uid] = list.map((tr) =>
                  createdIds.has(tr.id) ? { ...tr, phase: 'grey' } : tr
                );
              }
              return next;
            });
          }, 220);

          window.setTimeout(() => {
            setDamageTrails((prev) => {
              const next: Record<string, DamageTrail[]> = {};
              for (const [uid, list] of Object.entries(prev)) {
                const filtered = list.filter((tr) => !createdIds.has(tr.id));
                if (filtered.length > 0) next[uid] = filtered;
              }
              return next;
            });
          }, 560);
        }

        if (newProjectiles.length > 0) {
          setProjectiles((prev) => [...prev, ...newProjectiles]);
          const projIds = new Set(newProjectiles.map((p) => p.id));
          window.setTimeout(() => {
            setProjectiles((prev) => prev.filter((p) => !projIds.has(p.id)));
          }, 260);
        }

        if (newSpellVfx.length > 0) {
          setSpellEffects((prev) => [...prev, ...newSpellVfx]);
          const vfxIds = new Set(newSpellVfx.map((v) => v.id));
          window.setTimeout(() => {
            setSpellEffects((prev) => prev.filter((v) => !vfxIds.has(v.id)));
          }, 700);
        }

        if (newHits.length > 0) {
          setHitFlashUids((prev) => {
            const next = { ...prev };
            newHits.forEach((id) => {
              next[id] = true;
            });
            return next;
          });
          window.setTimeout(() => {
            setHitFlashUids((prev) => {
              const next = { ...prev };
              newHits.forEach((id) => delete next[id]);
              return next;
            });
          }, 300);
        }

        if (newFloats.length > 0) {
          setFloatingTexts((prev) => [...prev, ...newFloats]);
          const idsToClear = new Set(newFloats.map((f) => f.id));
          window.setTimeout(() => {
            setFloatingTexts((prev) => prev.filter((f) => !idsToClear.has(f.id)));
          }, 850);
        }

        return Array.from(map.values());
      });
    }, REPLAY_TICK_MS);

    return () => window.clearInterval(intervalId);
  }, [phase, combatResult]);

  const prepBoardUnits = useMemo(() => {
    return playerUnits
      .filter((u) => u.boardPos !== null)
      .map((u) => {
        const tpl = UNITS_BY_ID[u.templateId];
        const maxHp = tpl
          ? Math.round(tpl.stats.hp * STAR_MULTIPLIERS.hp[u.stars])
          : 500;
        const gridPos = u.boardPos as GridPos;
        return {
          uid: u.uid,
          templateId: u.templateId,
          name: tpl?.name ?? u.templateId,
          side: 'player' as TeamSide,
          stars: u.stars,
          gridPos,
          pos: { x: gridPos.col + 0.5, y: gridPos.row + 0.5 } as Vec2,
          facing: 'right' as const,
          maxHp,
          currentHp: maxHp,
          shield: 0,
          currentMana: tpl?.stats.startMana ?? 0,
          maxMana: tpl?.stats.maxMana ?? 100,
          isAlive: true,
          isStunned: false,
        };
      });
  }, [playerUnits]);

  const cells = useMemo(() => {
    const list: GridPos[] = [];
    for (let row = 0; row < BOARD_ROWS; row++) {
      for (let col = 0; col < BOARD_COLS; col++) {
        list.push({ col, row });
      }
    }
    return list;
  }, []);

  const handleCellClick = (pos: GridPos) => {
    if (phase !== 'prep') return;

    const unitOnCell = prepBoardUnits.find(
      (u) => u.gridPos.col === pos.col && u.gridPos.row === pos.row
    );

    if (unitOnCell) {
      if (selectedUnitUid === unitOnCell.uid) {
        onSelectUnit(null);
      } else if (selectedUnitUid && pos.row >= 3) {
        onMoveToBoard(selectedUnitUid, pos);
        onSelectUnit(null);
      } else {
        onSelectUnit(unitOnCell.uid);
      }
      return;
    }

    if (selectedUnitUid && pos.row >= 3) {
      onMoveToBoard(selectedUnitUid, pos);
      onSelectUnit(null);
    }
  };

  const renderedUnits =
    phase === 'combat'
      ? combatUnits
          .filter((u) => u.isAlive)
          .map((u) => ({
            uid: u.uid,
            templateId: u.templateId,
            name: u.name,
            side: u.side,
            stars: u.stars,
            pos: u.pos,
            facing: u.facing,
            maxHp: u.maxHp,
            currentHp: u.currentHp,
            shield: u.shield,
            currentMana: u.currentMana,
            maxMana: u.maxMana,
            isStunned: u.stunnedUntilMs > currentTimeMs,
            gridPos: undefined as GridPos | undefined,
            rawCombatUnit: u,
          }))
      : prepBoardUnits.map((u) => ({
          ...u,
          rawCombatUnit: undefined as CombatUnit | undefined,
        }));

  const moveTransitionMs = speedMultiplier === 2 ? 55 : 105;

  return (
    <div className="arena-wrapper">
      {phase === 'combat' && spellCallout && (
        <div
          key={spellCallout.id}
          className={`arena-spell-banner arena-spell-banner--${spellCallout.side}`}
        >
          <strong>{spellCallout.unitName}</strong> : {spellCallout.spellName}
        </div>
      )}

      <div
        className={`arena-grid ${arenaShaking ? 'arena-grid--shake' : ''}`}
        style={{
          gridTemplateColumns: `repeat(${BOARD_COLS}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${BOARD_ROWS}, minmax(0, 1fr))`,
        }}
      >
        {cells.map((cell) => {
          const isPlayerZone = cell.row >= 3;
          const occupied = prepBoardUnits.some(
            (u) => u.gridPos.col === cell.col && u.gridPos.row === cell.row
          );
          const canDropHere =
            phase === 'prep' && isPlayerZone && selectedUnitUid !== null && !occupied;

          return (
            <div
              key={`${cell.col}_${cell.row}`}
              onClick={() => handleCellClick(cell)}
              className={[
                'arena-cell',
                isPlayerZone ? 'arena-cell--player' : 'arena-cell--enemy',
                canDropHere ? 'arena-cell--droppable' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              style={{
                gridColumn: cell.col + 1,
                gridRow: cell.row + 1,
              }}
            />
          );
        })}

        {/* Effets visuels des sorts (ronds rouges AoE et croix vertes de soin) */}
        {spellEffects.map((vfx) => {
          const centerX = (vfx.x / BOARD_COLS) * 100;
          const centerY = (vfx.y / BOARD_ROWS) * 100;

          if (vfx.type === 'aoe_circle') {
            const diameterPercent = ((vfx.radius * 2 + 1) / BOARD_COLS) * 100;
            return (
              <div
                key={vfx.id}
                className="arena-vfx-aoe"
                style={{
                  left: `${centerX}%`,
                  top: `${centerY}%`,
                  width: `${diameterPercent}%`,
                }}
              />
            );
          }

          return (
            <div
              key={vfx.id}
              className="arena-vfx-heal"
              style={{
                left: `${centerX}%`,
                top: `${centerY}%`,
              }}
            >
              <span className="heal-cross heal-cross--1">+</span>
              <span className="heal-cross heal-cross--2">+</span>
              <span className="heal-cross heal-cross--3">+</span>
            </div>
          );
        })}

        {/* Explosions d'elimination */}
        {deathBursts.map((burst) => (
          <div
            key={burst.id}
            className={`arena-death-burst arena-death-burst--${burst.side}`}
            style={{
              left: `${(burst.x / BOARD_COLS) * 100}%`,
              top: `${(burst.y / BOARD_ROWS) * 100}%`,
            }}
          >
            <span className="burst-ring" />
            <span className="burst-particle p1" />
            <span className="burst-particle p2" />
            <span className="burst-particle p3" />
            <span className="burst-particle p4" />
          </div>
        ))}

        {/* Unites en deplacement libre */}
        {renderedUnits.map((unit) => {
          const gifSrc = MEME_GIFS[unit.templateId];
          const hpPercent = Math.max(
            0,
            Math.min(100, (unit.currentHp / unit.maxHp) * 100)
          );
          const shieldPercent = Math.max(
            0,
            Math.min(100, (unit.shield / unit.maxHp) * 100)
          );
          const manaPercent = Math.max(
            0,
            Math.min(100, (unit.currentMana / unit.maxMana) * 100)
          );
          const trails = damageTrails[unit.uid] ?? [];

          const isSelected = phase === 'prep' && selectedUnitUid === unit.uid;
          const isHit = Boolean(hitFlashUids[unit.uid]);
          const isMoving = phase === 'combat' && Boolean(movingUids[unit.uid]);
          const lunge = meleeLunges[unit.uid];

          const translateXPercent = (unit.pos.x - 0.5) * 100 + (lunge?.dx ?? 0);
          const translateYPercent = (unit.pos.y - 0.5) * 100 + (lunge?.dy ?? 0);

          return (
            <div
              key={unit.uid}
              onClick={() => {
                if (phase === 'combat' && unit.rawCombatUnit) {
                  onInspectCombatUnit?.(unit.rawCombatUnit);
                } else if (unit.gridPos) {
                  handleCellClick(unit.gridPos);
                }
              }}
              className={[
                'arena-unit',
                `arena-unit--${unit.side}`,
                `arena-unit--stars-${unit.stars}`,
                isSelected ? 'arena-unit--selected' : '',
                isHit ? 'arena-unit--hit' : '',
                isMoving ? 'arena-unit--moving' : '',
                lunge ? 'arena-unit--lunging' : '',
                unit.isStunned ? 'arena-unit--stunned' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              style={{
                width: `${100 / BOARD_COLS}%`,
                height: `${100 / BOARD_ROWS}%`,
                transition:
                  phase === 'combat'
                    ? `transform ${lunge ? 110 : moveTransitionMs}ms linear`
                    : 'transform 0.2s ease',
                transform: `translate(${translateXPercent}%, ${translateYPercent}%)`,
              }}
            >
              <div className="arena-unit-stars">{'★'.repeat(unit.stars)}</div>

              <div className="arena-unit-bars">
                <div className="arena-bar-track">
                  <div
                    className={`arena-bar-hp arena-bar-hp--${unit.side}`}
                    style={{ width: `${hpPercent}%` }}
                  />
                  {trails.map((tr) => (
                    <div
                      key={tr.id}
                      className={`arena-bar-trail arena-bar-trail--${tr.phase}`}
                      style={{
                        left: `${tr.startPercent}%`,
                        width: `${tr.widthPercent}%`,
                      }}
                    />
                  ))}
                  {shieldPercent > 0 && (
                    <div
                      className="arena-bar-shield"
                      style={{ width: `${shieldPercent}%` }}
                    />
                  )}
                </div>
                <div className="arena-bar-track arena-bar-track--mana">
                  <div
                    className="arena-bar-mana"
                    style={{ width: `${manaPercent}%` }}
                  />
                </div>
              </div>

              <div
                className={`arena-unit-frame ${
                  unit.facing === 'left' ? 'arena-unit-frame--left' : ''
                }`}
              >
                {gifSrc ? (
                  <img
                    src={gifSrc}
                    alt={unit.name}
                    draggable={false}
                    className="arena-unit-gif"
                  />
                ) : (
                  <span className="arena-unit-fallback">
                    {getInitials(unit.name)}
                  </span>
                )}
              </div>

              <div className="arena-unit-label">{unit.name}</div>

              {unit.isStunned && (
                <span className="arena-unit-stun-tag">ETOURDI</span>
              )}
            </div>
          );
        })}

        {/* Arcs de coupe + etincelles pour les attaques au corps a corps */}
        {meleeSlashes.map((slash) => (
          <div
            key={slash.id}
            className={`arena-melee-slash arena-melee-slash--${slash.side}`}
            style={{
              left: `${(slash.x / BOARD_COLS) * 100}%`,
              top: `${(slash.y / BOARD_ROWS) * 100}%`,
              transform: `translate(-50%, -50%) rotate(${slash.angleDeg}deg)`,
            }}
          >
            <div className="slash-arc" />
            <span className="slash-spark s1" />
            <span className="slash-spark s2" />
            <span className="slash-spark s3" />
          </div>
        ))}

        {/* Couche SVG pour les traits d'attaques a distance */}
        <svg
          className="arena-projectiles-layer"
          viewBox={`0 0 ${BOARD_COLS * 100} ${BOARD_ROWS * 100}`}
          preserveAspectRatio="none"
        >
          {projectiles.map((proj) => {
            const x1 = proj.fromX * 100;
            const y1 = proj.fromY * 100;
            const x2 = proj.toX * 100;
            const y2 = proj.toY * 100;

            return (
              <g key={proj.id} className={`projectile-beam projectile-beam--${proj.side}`}>
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  className="projectile-line-glow"
                />
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  className="projectile-line-core"
                />
                <circle cx={x2} cy={y2} r="16" className="projectile-impact" />
              </g>
            );
          })}
        </svg>

        {/* Chiffres flottants */}
        {floatingTexts.map((ft) => (
          <div
            key={ft.id}
            className={`arena-float arena-float--${ft.variant}`}
            style={{
              left: `${(ft.x / BOARD_COLS) * 100}%`,
              top: `${(ft.y / BOARD_ROWS) * 100}%`,
            }}
          >
            {ft.text}
          </div>
        ))}
      </div>
    </div>
  );
};