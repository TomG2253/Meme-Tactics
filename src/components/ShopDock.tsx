import React from 'react';
import { UNITS_BY_ID } from '../data/units';
import {
  LEVEL_ODDS,
  MAX_PLAYER_LEVEL,
  PlayerPrepState,
  REROLL_COST,
  XP_BUY_COST,
  XP_TO_NEXT_LEVEL,
} from '../engine/shop';
import { MEME_GIFS } from '../utils/memeAssets';

export interface ShopDockProps {
  prepState: PlayerPrepState;
  disabled: boolean;
  onBuySlot: (slotIndex: number) => void;
  onInspectTemplate?: (templateId: string) => void;
  onReroll: () => void;
  onBuyXp: () => void;
  onToggleLock: () => void;
}

export const ShopDock: React.FC<ShopDockProps> = ({
  prepState,
  disabled,
  onBuySlot,
  onInspectTemplate,
  onReroll,
  onBuyXp,
  onToggleLock,
}) => {
  const { gold, level, xp, shop, isShopLocked } = prepState;
  const xpNeeded = XP_TO_NEXT_LEVEL[level];
  const odds = LEVEL_ODDS[level] ?? LEVEL_ODDS[1];

  return (
    <footer className="shop-dock">
      <div className="shop-controls">
        <div className="player-level-box">
          <div className="level-row">
            <strong>NIVEAU {level}</strong>
            <span>
              {level >= MAX_PLAYER_LEVEL ? 'MAX' : `${xp} / ${xpNeeded} XP`}
            </span>
          </div>
          <div className="xp-bar-track">
            <div
              className="xp-bar-fill"
              style={{
                width:
                  level >= MAX_PLAYER_LEVEL
                    ? '100%'
                    : `${Math.min(100, (xp / xpNeeded) * 100)}%`,
              }}
            />
          </div>
          <div className="odds-row">
            {odds.map((pct, idx) => (
              <span key={idx} className={`odd-tag odd-tag--${idx + 1}`}>
                {idx + 1}PO: {pct}%
              </span>
            ))}
          </div>
        </div>

        <div className="shop-actions">
          <div className="gold-display">
            <span className="gold-coin" />
            <span>
              <strong>{gold} PO</strong> (Interet : +
              {Math.min(5, Math.floor(gold / 10))})
            </span>
          </div>

          <button
            type="button"
            className="action-btn action-btn--xp"
            disabled={disabled || level >= MAX_PLAYER_LEVEL || gold < XP_BUY_COST}
            onClick={onBuyXp}
          >
            Acheter XP ({XP_BUY_COST} PO)
          </button>

          <button
            type="button"
            className="action-btn action-btn--reroll"
            disabled={disabled || gold < REROLL_COST}
            onClick={onReroll}
          >
            Reroll ({REROLL_COST} PO)
          </button>

          <button
            type="button"
            className={`action-btn action-btn--lock ${
              isShopLocked ? 'is-locked' : ''
            }`}
            disabled={disabled}
            onClick={onToggleLock}
          >
            {isShopLocked ? 'Boutique verrouillee' : 'Verrouiller la boutique'}
          </button>
        </div>
      </div>

      <div className="shop-cards">
        {shop.map((slot) => {
          if (!slot.templateId) {
            return <div key={slot.index} className="shop-card shop-card--empty" />;
          }

          const tpl = UNITS_BY_ID[slot.templateId];
          if (!tpl) {
            return <div key={slot.index} className="shop-card shop-card--empty" />;
          }

          const gifSrc = MEME_GIFS[tpl.id];
          const canAfford = !disabled && gold >= tpl.cost;

          return (
            <div
              key={slot.index}
              role="button"
              tabIndex={0}
              onClick={() => {
                if (canAfford) onBuySlot(slot.index);
              }}
              className={`shop-card shop-card--cost-${tpl.cost} ${
                !canAfford ? 'shop-card--disabled' : ''
              }`}
            >
              <div className="shop-card-top">
                <span className="shop-card-name">{tpl.name}</span>
                <div className="shop-card-right-meta">
                  <span className="shop-card-cost">{tpl.cost} PO</span>
                  <button
                    type="button"
                    className="shop-info-btn"
                    title="Voir les stats"
                    onClick={(e) => {
                      e.stopPropagation();
                      onInspectTemplate?.(tpl.id);
                    }}
                  >
                    i
                  </button>
                </div>
              </div>

              <div className="shop-card-media">
                {gifSrc ? (
                  <img src={gifSrc} alt={tpl.name} draggable={false} />
                ) : (
                  <div className="shop-card-placeholder">
                    <span className="placeholder-code">
                      {tpl.name.slice(0, 3).toUpperCase()}
                    </span>
                    <span className="placeholder-sub">GIF manquant</span>
                  </div>
                )}
              </div>

              <div className="shop-card-synergies">
                {tpl.synergies.join(' / ')}
              </div>
            </div>
          );
        })}
      </div>
    </footer>
  );
};