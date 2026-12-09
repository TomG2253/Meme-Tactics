import React from 'react';
import { BENCH_SIZE, UNITS_BY_ID } from '../data/units';
import { getUnitSellValue } from '../engine/shop';
import { OwnedUnit } from '../types/game';
import { MEME_GIFS } from '../utils/memeAssets';

export interface BenchProps {
  units: OwnedUnit[];
  selectedUnitUid: string | null;
  disabled: boolean;
  onSelectUnit: (uid: string | null) => void;
  onMoveToBench: (unitUid: string, targetBenchIndex: number) => void;
  onSellUnit: (unitUid: string) => void;
}

export const Bench: React.FC<BenchProps> = ({
  units,
  selectedUnitUid,
  disabled,
  onSelectUnit,
  onMoveToBench,
  onSellUnit,
}) => {
  const benchSlots = Array.from({ length: BENCH_SIZE }, (_, index) => {
    return units.find((u) => u.benchIndex === index) ?? null;
  });

  const selectedUnit = units.find((u) => u.uid === selectedUnitUid) ?? null;

  const handleSlotClick = (index: number, occupant: OwnedUnit | null) => {
    if (disabled) return;

    if (occupant) {
      if (selectedUnitUid === occupant.uid) {
        onSelectUnit(null);
      } else if (selectedUnitUid) {
        onMoveToBench(selectedUnitUid, index);
        onSelectUnit(null);
      } else {
        onSelectUnit(occupant.uid);
      }
      return;
    }

    if (selectedUnitUid) {
      onMoveToBench(selectedUnitUid, index);
      onSelectUnit(null);
    }
  };

  return (
    <section className="bench-section">
      <div className="bench-header">
        <span className="bench-title">
          BANC ({units.filter((u) => u.benchIndex !== null).length}/{BENCH_SIZE})
        </span>

        {!disabled && selectedUnit && (
          <button
            type="button"
            className="sell-btn"
            onClick={() => {
              onSellUnit(selectedUnit.uid);
              onSelectUnit(null);
            }}
          >
            Vendre {UNITS_BY_ID[selectedUnit.templateId]?.name} (+
            {getUnitSellValue(selectedUnit)} PO)
          </button>
        )}
      </div>

      <div className="bench-grid">
        {benchSlots.map((unit, index) => {
          const tpl = unit ? UNITS_BY_ID[unit.templateId] : null;
          const gifSrc = unit ? MEME_GIFS[unit.templateId] : undefined;
          const isSelected = unit !== null && selectedUnitUid === unit.uid;
          const canDrop = !disabled && selectedUnitUid !== null && unit === null;

          return (
            <div
              key={index}
              onClick={() => handleSlotClick(index, unit)}
              className={[
                'bench-slot',
                unit ? `bench-slot--filled bench-slot--cost-${tpl?.cost ?? 1}` : 'bench-slot--empty',
                isSelected ? 'bench-slot--selected' : '',
                canDrop ? 'bench-slot--droppable' : '',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              {unit && tpl ? (
                <>
                  <div className={`bench-stars bench-stars--${unit.stars}`}>
                    {'★'.repeat(unit.stars)}
                  </div>
                  <div className="bench-avatar">
                    {gifSrc ? (
                      <img src={gifSrc} alt={tpl.name} draggable={false} />
                    ) : (
                      <span>{tpl.name}</span>
                    )}
                  </div>
                  <div className="bench-name">{tpl.name}</div>
                </>
              ) : (
                <div className="bench-placeholder">
                  <span className="bench-plus">+</span>
                  <span className="bench-hint">Placer</span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};