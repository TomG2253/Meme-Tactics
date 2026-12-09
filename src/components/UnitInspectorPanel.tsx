import React from 'react';
import { STAR_MULTIPLIERS, UNITS_BY_ID } from '../data/units';
import { CombatUnit, OwnedUnit, StarLevel, TeamSide } from '../types/game';
import { MEME_GIFS } from '../utils/memeAssets';

export interface InspectedUnitData {
  templateId: string;
  stars: StarLevel;
  side: TeamSide;
  liveCombatUnit?: CombatUnit;
}

export interface UnitInspectorPanelProps {
  inspected: InspectedUnitData | null;
  onClose: () => void;
}

export function buildInspectedFromOwned(owned: OwnedUnit): InspectedUnitData {
  return {
    templateId: owned.templateId,
    stars: owned.stars,
    side: 'player',
  };
}

export function buildInspectedFromCombat(unit: CombatUnit): InspectedUnitData {
  return {
    templateId: unit.templateId,
    stars: unit.stars,
    side: unit.side,
    liveCombatUnit: unit,
  };
}

export const UnitInspectorPanel: React.FC<UnitInspectorPanelProps> = ({
  inspected,
  onClose,
}) => {
  if (!inspected) {
    return (
      <aside className="inspector-panel inspector-panel--empty">
        <div className="panel-header-bar">
          <h2 className="panel-title">DETAILS UNITE</h2>
        </div>
        <p className="inspector-placeholder">
          Cliquez sur un meme du plateau, du banc ou en combat pour afficher ses
          statistiques et son sort.
        </p>
      </aside>
    );
  }

  const tpl = UNITS_BY_ID[inspected.templateId];
  if (!tpl) return null;

  const gifSrc = MEME_GIFS[tpl.id];
  const live = inspected.liveCombatUnit;

  const maxHp = live
    ? live.maxHp
    : Math.round(tpl.stats.hp * STAR_MULTIPLIERS.hp[inspected.stars]);
  const currentHp = live ? live.currentHp : maxHp;
  const atk = live
    ? live.atk
    : Math.round(tpl.stats.atk * STAR_MULTIPLIERS.atk[inspected.stars]);
  const armor = live ? live.armor : tpl.stats.armor;
  const range = live ? live.range : tpl.stats.range;
  const attackSpeed = live ? live.attackSpeed : tpl.stats.attackSpeed;
  const currentMana = live ? live.currentMana : tpl.stats.startMana;
  const maxMana = live ? live.maxMana : tpl.stats.maxMana;

  return (
    <aside className={`inspector-panel inspector-panel--${inspected.side}`}>
      <div className="panel-header-bar inspector-top-bar">
        <h2 className="panel-title">DETAILS UNITE</h2>
        <button
          type="button"
          className="inspector-close-btn"
          onClick={onClose}
          title="Fermer"
        >
          X
        </button>
      </div>

      <div className="inspector-body">
        <div className="inspector-hero">
          <div className={`inspector-avatar inspector-avatar--stars-${inspected.stars}`}>
            {gifSrc ? (
              <img src={gifSrc} alt={tpl.name} draggable={false} />
            ) : (
              <span>{tpl.name.slice(0, 3).toUpperCase()}</span>
            )}
          </div>

          <div className="inspector-identity">
            <div className="inspector-name">{tpl.name}</div>
            <div className="inspector-meta">
              <span className={`inspector-stars inspector-stars--${inspected.stars}`}>
                {'★'.repeat(inspected.stars)}
              </span>
              <span className="inspector-cost">{tpl.cost} PO</span>
              <span className={`inspector-side-tag inspector-side-tag--${inspected.side}`}>
                {inspected.side === 'player' ? 'Allie' : 'Ennemi'}
              </span>
            </div>
            <div className="inspector-synergies">
              {tpl.synergies.map((syn) => (
                <span key={syn} className="inspector-syn-badge">
                  {syn}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="inspector-bars">
          <div className="inspector-bar-row">
            <span>PV</span>
            <span>
              {currentHp} / {maxHp}
              {live && live.shield > 0 ? ` (+${live.shield})` : ''}
            </span>
          </div>
          <div className="inspector-track">
            <div
              className={`inspector-fill-hp inspector-fill-hp--${inspected.side}`}
              style={{ width: `${Math.max(0, Math.min(100, (currentHp / maxHp) * 100))}%` }}
            />
          </div>

          <div className="inspector-bar-row">
            <span>Mana</span>
            <span>
              {currentMana} / {maxMana}
            </span>
          </div>
          <div className="inspector-track">
            <div
              className="inspector-fill-mana"
              style={{
                width: `${Math.max(0, Math.min(100, (currentMana / maxMana) * 100))}%`,
              }}
            />
          </div>
        </div>

        <div className="inspector-stats-grid">
          <div className="stat-cell">
            <span className="stat-label">Attaque</span>
            <span className="stat-value">{atk}</span>
          </div>
          <div className="stat-cell">
            <span className="stat-label">Armure</span>
            <span className="stat-value">{armor}</span>
          </div>
          <div className="stat-cell">
            <span className="stat-label">Portee</span>
            <span className="stat-value">
              {range} {range === 1 ? '(Melee)' : '(Dist.)'}
            </span>
          </div>
          <div className="stat-cell">
            <span className="stat-label">Vit. Atk</span>
            <span className="stat-value">{attackSpeed.toFixed(2)}/s</span>
          </div>
        </div>

        <div className="inspector-spell-box">
          <div className="inspector-spell-header">
            <span className="inspector-spell-name">{tpl.spell.name}</span>
            <span className="inspector-spell-type">{tpl.spell.effectType}</span>
          </div>
          <p className="inspector-spell-desc">{tpl.spell.description}</p>
          <div className="inspector-spell-scaling">
            {([1, 2, 3] as StarLevel[]).map((star) => (
              <span
                key={star}
                className={`scaling-pill ${
                  inspected.stars === star ? 'scaling-pill--active' : ''
                }`}
              >
                {star}★ : {tpl.spell.values[star - 1]}
                {tpl.spell.effectType === 'buff_attack_speed' ? '%' : ''}
              </span>
            ))}
          </div>
        </div>
      </div>
    </aside>
  );
};