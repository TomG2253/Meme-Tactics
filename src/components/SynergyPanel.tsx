import React from 'react';
import { ActiveSynergyStatus } from '../engine/synergies';
import { SynergyId } from '../types/game';

export interface SynergyPanelProps {
  synergies: ActiveSynergyStatus[];
}

const SynergyIcon: React.FC<{ id: SynergyId }> = ({ id }) => {
  switch (id) {
    case 'Cats':
      return (
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M4 9V4l4 3h8l4-3v5c0 5-3.5 9-8 9s-8-4-8-9z" />
          <circle cx="9" cy="12" r="1" fill="currentColor" />
          <circle cx="15" cy="12" r="1" fill="currentColor" />
        </svg>
      );
    case 'Classic2012':
      return (
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="3" y="4" width="18" height="13" rx="2" />
          <path d="M8 21h8M12 17v4" />
        </svg>
      );
    case 'Brainrot':
      return (
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="9" />
          <path d="M8 10h.01M16 10h.01M8 15c1.5 2 6.5 2 8 0" />
        </svg>
      );
    case 'Sigma':
      return (
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2">
          <path d="M18 5H6l6 7-6 7h12" />
        </svg>
      );
    case 'Cursed':
      return (
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M12 2L4 7v6c0 5 3.5 8.5 8 9 4.5-.5 8-4 8-9V7l-8-5z" />
          <path d="M9 11l6 6M15 11l-6 6" />
        </svg>
      );
  }
};

export const SynergyPanel: React.FC<SynergyPanelProps> = ({ synergies }) => {
  return (
    <aside className="synergy-panel">
      <div className="panel-header-bar">
        <h2 className="panel-title">SYNERGIES</h2>
      </div>

      {synergies.length === 0 ? (
        <p className="synergy-empty">
          Posez des memes sur le plateau pour activer leurs synergies.
        </p>
      ) : (
        <ul className="synergy-list">
          {synergies.map((syn) => {
            const targetCount = syn.nextTier
              ? syn.nextTier.count
              : syn.activeTier?.count ?? syn.count;

            return (
              <li
                key={syn.id}
                className={`synergy-item ${
                  syn.isActive ? 'synergy-item--active' : 'synergy-item--inactive'
                }`}
              >
                <div className="synergy-header">
                  <div className="synergy-title-group">
                    <span className="synergy-emblem">
                      <SynergyIcon id={syn.id} />
                    </span>
                    <span className="synergy-name">{syn.name}</span>
                  </div>
                  <span className="synergy-count">
                    {syn.count} / {targetCount}
                  </span>
                </div>

                <div className="synergy-tiers">
                  {syn.allTiers.map((tier) => (
                    <span
                      key={tier.count}
                      className={`synergy-tier-pill ${
                        syn.count >= tier.count ? 'synergy-tier-pill--reached' : ''
                      }`}
                    >
                      {tier.count}: {tier.label}
                    </span>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </aside>
  );
};