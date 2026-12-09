import React, { useCallback, useMemo, useState } from 'react';
import './App.css';
import { ArenaGrid } from './components/ArenaGrid';
import { Bench } from './components/Bench';
import { ShopDock } from './components/ShopDock';
import { SynergyPanel } from './components/SynergyPanel';
import { buildInspectedFromCombat, buildInspectedFromOwned, InspectedUnitData, UnitInspectorPanel
} from './components/UnitInspectorPanel';
import { UNITS } from './data/units';
import { CombatSimulationResult, simulateCombat } from './engine/combat';
import {
  advanceToNextRound,
  buyExperience,
  buyShopUnit,
  createInitialPrepState,
  moveUnitToBench,
  moveUnitToBoard,
  PlayerPrepState,
  rerollShop,
  sellOwnedUnit,
} from './engine/shop';
import { evaluateBoardSynergies } from './engine/synergies';
import { CombatUnit, OwnedUnit, StarLevel, TeamSide } from './types/game';

function generateBotEnemyBoard(round: number): OwnedUnit[] {
  const unitCount = Math.min(7, 2 + Math.floor(round / 2));
  const stars: StarLevel = round >= 7 ? 3 : round >= 4 ? 2 : 1;
  const maxCost = Math.min(5, 1 + Math.floor(round / 2));
  const pool = UNITS.filter((u) => u.cost <= maxCost);

  const enemies: OwnedUnit[] = [];
  for (let i = 0; i < unitCount; i++) {
    const picked = pool[(round + i * 3) % pool.length];
    const row = picked.stats.range === 1 ? 3 : 5;
    const col = (i * 2) % 7;

    enemies.push({
      uid: `bot_${round}_${i}`,
      templateId: picked.id,
      stars,
      boardPos: { col, row },
      benchIndex: null,
    });
  }
  return enemies;
}

export function App() {
  const [prepState, setPrepState] = useState<PlayerPrepState>(() =>
    createInitialPrepState()
  );
  const [round, setRound] = useState<number>(1);
  const [playerHp, setPlayerHp] = useState<number>(100);
  const [phase, setPhase] = useState<'prep' | 'combat'>('prep');
  const [speedMultiplier, setSpeedMultiplier] = useState<1 | 2>(1);
  const [combatElapsedMs, setCombatElapsedMs] = useState<number>(0);
  const [selectedUnitUid, setSelectedUnitUid] = useState<string | null>(null);
  const [manualInspect, setManualInspect] = useState<InspectedUnitData | null>(null);
  const [combatResult, setCombatResult] = useState<CombatSimulationResult | null>(
    null
  );
  const [statusMessage, setStatusMessage] = useState<string>(
    'Placez vos memes sur les 3 lignes du bas'
  );

  const activeSynergies = useMemo(
    () => evaluateBoardSynergies(prepState.units),
    [prepState.units]
  );

  const boardCount = useMemo(
    () => prepState.units.filter((u) => u.boardPos !== null).length,
    [prepState.units]
  );

  // Synchronise automatiquement l'inspecteur avec l'unite selectionnee en preparation
  const inspectedUnit = useMemo<InspectedUnitData | null>(() => {
    if (phase === 'prep' && selectedUnitUid) {
      const found = prepState.units.find((u) => u.uid === selectedUnitUid);
      if (found) return buildInspectedFromOwned(found);
    }
    return manualInspect;
  }, [phase, selectedUnitUid, prepState.units, manualInspect]);

  const handleSelectUnit = (uid: string | null) => {
    setSelectedUnitUid(uid);
    if (uid) {
      setManualInspect(null);
    }
  };

  const handleInspectShopTemplate = (templateId: string) => {
    setSelectedUnitUid(null);
    setManualInspect({
      templateId,
      stars: 1,
      side: 'player',
    });
  };

  const handleInspectCombatUnit = (unit: CombatUnit) => {
    setManualInspect(buildInspectedFromCombat(unit));
  };

  const handleBuySlot = (slotIndex: number) => {
    const res = buyShopUnit(prepState, slotIndex);
    if (!res.success) {
      setStatusMessage(res.error ?? 'Action impossible.');
      return;
    }
    setPrepState(res.state);
    setStatusMessage('Unite ajoutee au banc');
  };

  const handleReroll = () => {
    const res = rerollShop(prepState);
    if (!res.success) {
      setStatusMessage(res.error ?? 'Or insuffisant.');
      return;
    }
    setPrepState(res.state);
  };

  const handleBuyXp = () => {
    const res = buyExperience(prepState);
    if (!res.success) {
      setStatusMessage(res.error ?? 'Action impossible.');
      return;
    }
    setPrepState(res.state);
  };

  const handleToggleLock = () => {
    setPrepState((prev) => ({ ...prev, isShopLocked: !prev.isShopLocked }));
  };

  const handleMoveToBoard = (
    unitUid: string,
    targetPos: { col: number; row: number }
  ) => {
    const res = moveUnitToBoard(prepState, unitUid, targetPos);
    if (!res.success) {
      setStatusMessage(res.error ?? 'Deplacement impossible.');
      return;
    }
    setPrepState(res.state);
  };

  const handleMoveToBench = (unitUid: string, targetBenchIndex: number) => {
    const res = moveUnitToBench(prepState, unitUid, targetBenchIndex);
    if (!res.success) {
      setStatusMessage(res.error ?? 'Deplacement impossible.');
      return;
    }
    setPrepState(res.state);
  };

  const handleSellUnit = (unitUid: string) => {
    const res = sellOwnedUnit(prepState, unitUid);
    if (res.success) {
      setPrepState(res.state);
      setManualInspect(null);
      setStatusMessage('Unite vendue');
    }
  };

  const handleStartCombat = () => {
    if (boardCount === 0) {
      setStatusMessage('Placez au moins une unite sur le plateau');
      return;
    }

    setSelectedUnitUid(null);
    setManualInspect(null);
    setCombatElapsedMs(0);
    const enemyBoard = generateBotEnemyBoard(round);
    const simulation = simulateCombat(prepState.units, enemyBoard, true);

    setCombatResult(simulation);
    setPhase('combat');
  };

  const handleCombatFinished = useCallback(
    (winner: TeamSide | 'draw') => {
      const won = winner === 'player';
      if (!won) {
        const damageTaken = winner === 'draw' ? 4 : 6 + round * 2;
        setPlayerHp((hp) => Math.max(0, hp - damageTaken));
      }

      setPrepState((prev) => advanceToNextRound(prev, won));
      setRound((r) => r + 1);
      setCombatResult(null);
      setManualInspect(null);
      setPhase('prep');
      setStatusMessage(
        won
          ? `Victoire manche ${round} (+1 PO bonus)`
          : `Defaite manche ${round} - Reorganisez votre plateau`
      );
    },
    [round]
  );

  const handleResetGame = () => {
    setPrepState(createInitialPrepState());
    setRound(1);
    setPlayerHp(100);
    setPhase('prep');
    setCombatResult(null);
    setSelectedUnitUid(null);
    setManualInspect(null);
    setStatusMessage('Nouvelle partie lancee');
  };

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="top-bar-left">
          <div className="brand-block">
            <div className="brand-crest">MT</div>
            <div className="brand-text">
              <span className="brand-main">MEME</span>
              <span className="brand-sub">TACTICS</span>
            </div>
          </div>

          <div className="round-shield">
            <span className="round-label">MANCHE</span>
            <span className="round-number">{round}</span>
          </div>
        </div>

        <div className="top-bar-center">
          <div className="phase-banner-title">
            {phase === 'prep' ? 'PHASE DE PREPARATION' : 'COMBAT EN COURS'}
          </div>
          <div className="phase-banner-sub">{statusMessage}</div>
          {phase === 'combat' && (
            <div className="phase-combat-controls">
              <span className="combat-timer">
                {(combatElapsedMs / 1000).toFixed(1)}s
              </span>
              <button
                type="button"
                className="speed-toggle-btn"
                onClick={() => setSpeedMultiplier((s) => (s === 1 ? 2 : 1))}
              >
                Vitesse {speedMultiplier}x
              </button>
            </div>
          )}
        </div>

        <div className="top-bar-right">
          <div className="player-status-card">
            <div className="player-status-top">
              <span className="hp-label">PV : {playerHp}/100</span>
              <span className="board-cap">
                Plateau : {boardCount}/{prepState.level}
              </span>
            </div>
            <div className="player-hp-track">
              <div
                className="player-hp-fill"
                style={{ width: `${playerHp}%` }}
              />
            </div>
          </div>

          {playerHp <= 0 ? (
            <button type="button" className="fight-btn" onClick={handleResetGame}>
              REJOUER
            </button>
          ) : (
            <button
              type="button"
              className="fight-btn"
              disabled={phase === 'combat'}
              onClick={handleStartCombat}
            >
              {phase === 'combat' ? 'COMBAT...' : 'LANCER LE COMBAT'}
            </button>
          )}
        </div>
      </header>

      <main className="main-layout">
        <SynergyPanel synergies={activeSynergies} />

        <div className="center-stage">
          <ArenaGrid
            phase={phase}
            speedMultiplier={speedMultiplier}
            playerUnits={prepState.units}
            selectedUnitUid={selectedUnitUid}
            onSelectUnit={handleSelectUnit}
            onMoveToBoard={handleMoveToBoard}
            combatResult={combatResult}
            onInspectCombatUnit={handleInspectCombatUnit}
            onCombatTick={setCombatElapsedMs}
            onCombatReplayFinished={handleCombatFinished}
          />

          <Bench
            units={prepState.units}
            selectedUnitUid={selectedUnitUid}
            disabled={phase === 'combat'}
            onSelectUnit={handleSelectUnit}
            onMoveToBench={handleMoveToBench}
            onSellUnit={handleSellUnit}
          />
        </div>

        <UnitInspectorPanel
          inspected={inspectedUnit}
          onClose={() => {
            setSelectedUnitUid(null);
            setManualInspect(null);
          }}
        />
      </main>

      <ShopDock
        prepState={prepState}
        disabled={phase === 'combat' || playerHp <= 0}
        onBuySlot={handleBuySlot}
        onInspectTemplate={handleInspectShopTemplate}
        onReroll={handleReroll}
        onBuyXp={handleBuyXp}
        onToggleLock={handleToggleLock}
      />
    </div>
  );
}

export default App;