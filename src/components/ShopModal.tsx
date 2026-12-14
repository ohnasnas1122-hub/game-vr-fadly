import React from 'react';
import { X, Wrench, Check } from 'lucide-react';
import { HudSnapshot, PaintId, UpgradeKey } from '../game/types';
import {
  getUpgradeCost,
  PAINT_FINISHES,
  UPGRADE_CATALOG,
} from '../game/upgrades';

interface ShopModalProps {
  hud: HudSnapshot;
  fromShiftComplete: boolean;
  onBuyUpgrade: (key: UpgradeKey) => void;
  onSelectPaint: (id: PaintId) => void;
  onClose: () => void;
}

export const ShopModal: React.FC<ShopModalProps> = ({
  hud,
  fromShiftComplete,
  onBuyUpgrade,
  onSelectPaint,
  onClose,
}) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0b1322]/75 p-4">
      <div className="w-full max-w-3xl rounded-2xl border border-slate-700/80 bg-[#131e31] p-6 text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-700/70 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
              <Wrench className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-2xl font-bold tracking-tight text-white">
                Pinecrest Depot & Garage
              </h2>
              <p className="text-xs text-slate-400">
                Tune your snowplow rig between routes or anytime on shift
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right">
              <div className="text-xs text-slate-400">Snow Coins</div>
              <div className="font-mono-num text-xl font-bold text-amber-400">
                {hud.coins.toLocaleString()}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-700 bg-slate-800/80 text-slate-300 transition-colors hover:bg-slate-700 hover:text-white cursor-pointer"
              aria-label="Close garage"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Paint Swatches */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-700/60 pb-4">
          <span className="text-sm font-medium text-slate-300">Cab Paint Finish</span>
          <div className="flex flex-wrap items-center gap-2">
            {PAINT_FINISHES.map((paint) => {
              const selected = hud.paintId === paint.id;
              return (
                <button
                  key={paint.id}
                  type="button"
                  onClick={() => onSelectPaint(paint.id)}
                  className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selected
                      ? 'border-amber-400 bg-slate-800 text-white'
                      : 'border-slate-700 bg-slate-800/50 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  <span
                    className="h-3.5 w-3.5 rounded-sm border border-white/25"
                    style={{ backgroundColor: paint.hex }}
                  />
                  <span>{paint.name}</span>
                  {selected && <Check className="h-3.5 w-3.5 text-amber-400" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Upgrade Grid */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {UPGRADE_CATALOG.map((spec) => {
            const level = hud.upgrades[spec.key];
            const isMax = level >= spec.maxLevel;
            const cost = getUpgradeCost(spec, level);
            const canAfford = !isMax && hud.coins >= cost;

            return (
              <div
                key={spec.key}
                className="flex flex-col justify-between rounded-xl border border-slate-700/75 bg-[#19263d] p-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-display text-base font-bold text-white">
                        {spec.name}
                      </h3>
                      <p className="mt-0.5 text-xs font-medium text-sky-300">
                        {spec.shortBenefit}
                      </p>
                    </div>
                    <span className="font-mono-num text-xs font-semibold text-slate-400">
                      Lv.{level}/{spec.maxLevel}
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-300">
                    {spec.description}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between gap-3">
                  {/* Level pips */}
                  <div className="flex items-center gap-1">
                    {Array.from({ length: spec.maxLevel }).map((_, i) => (
                      <span
                        key={i}
                        className={`h-2 w-5 rounded-xs ${
                          i < level ? 'bg-amber-400' : 'bg-slate-700'
                        }`}
                      />
                    ))}
                  </div>

                  <button
                    type="button"
                    disabled={!canAfford}
                    onClick={() => onBuyUpgrade(spec.key)}
                    className={`rounded-lg px-3.5 py-2 font-mono-num text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                      isMax
                        ? 'bg-emerald-900/50 text-emerald-300 cursor-default'
                        : canAfford
                          ? 'bg-amber-500 text-slate-950 hover:bg-amber-400 cursor-pointer'
                          : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    {isMax ? 'MAXED' : `${cost} COINS`}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer CTA */}
        <div className="mt-6 flex items-center justify-between gap-4 border-t border-slate-700/70 pt-4">
          <span className="text-xs text-slate-400">
            Tip: Drift through corners with Space to stack multipliers & earn bonus coins.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-[#d94826] px-6 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#eb5935] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {fromShiftComplete ? `Start Shift ${hud.shift + 1}` : 'Resume Plowing'}
          </button>
        </div>
      </div>
    </div>
  );
};
