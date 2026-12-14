import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  Wrench,
  CheckCircle2,
  Circle,
} from 'lucide-react';
import { FloatingPop, HudSnapshot } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  pops: FloatingPop[];
  onStartGame: () => void;
  onResume: () => void;
  onPause: () => void;
  onOpenShop: () => void;
  onFinishShiftEarly: () => void;
  onNextShift: () => void;
  onToggleMute: () => void;
  onVirtualControl: (throttle: number, steer: number, drift: boolean, boost: boolean) => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  pops,
  onStartGame,
  onResume,
  onPause,
  onOpenShop,
  onFinishShiftEarly,
  onNextShift,
  onToggleMute,
  onVirtualControl,
}) => {
  const [dockCollapsed, setDockCollapsed] = useState(false);

  // Title Screen
  if (hud.phase === 'title') {
    return (
      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-6 sm:p-10">
        {/* Soft left scrim over 3D orbital camera so title reads crisply while town shines */}
        <div
          className="pointer-events-none fixed inset-0 -z-10"
          style={{
            background:
              'linear-gradient(90deg, rgba(16, 26, 44, 0.86) 0%, rgba(16, 26, 44, 0.52) 42%, rgba(16, 26, 44, 0.08) 100%)',
          }}
        />

        <div className="flex items-center justify-between">
          <div className="pointer-events-auto flex items-center gap-3 text-xs font-medium text-slate-300">
            {hud.bestScore > 0 ? (
              <>
                <span>Best Score {hud.bestScore.toLocaleString()}</span>
                <span aria-hidden="true">·</span>
                <span>Best Shift {hud.bestShift}</span>
              </>
            ) : (
              <span>Pinecrest Mountain Valley</span>
            )}
          </div>

          <button
            type="button"
            onClick={onToggleMute}
            className="pointer-events-auto flex h-10 w-10 items-center justify-center rounded-xl border border-slate-600/70 bg-[#131e31]/90 text-slate-200 transition-colors hover:bg-slate-800 cursor-pointer"
            aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
          >
            {hud.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>

        <div className="max-w-xl">
          {/* Bespoke inline SVG Title Lockup */}
          <div className="mb-4 flex items-center gap-3.5">
            <svg
              width="52"
              height="52"
              viewBox="0 0 52 52"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <rect width="52" height="52" rx="14" fill="#d94826" />
              <path
                d="M11 33L19 19L27 28L34 16L42 33H11Z"
                fill="#F8FAFC"
                fillOpacity="0.94"
              />
              <path d="M9 36H43L40 41H12L9 36Z" fill="#FBBF24" />
            </svg>
            <span className="font-display text-sm font-bold tracking-wide text-amber-300">
              Winter Road Crew
            </span>
          </div>

          <h1 className="font-display text-5xl font-extrabold tracking-tight text-white sm:text-6xl text-balance">
            Pinecrest Plow
          </h1>
          <p className="mt-3 max-w-md text-base leading-relaxed text-slate-200">
            Carve clean lanes through snowed-in mountain streets, chain rear-wheel drifts for
            combo bounties, and upgrade your rig at the depot.
          </p>

          <div className="mt-7 flex items-center gap-4">
            <button
              type="button"
              onClick={onStartGame}
              className="pointer-events-auto inline-flex items-center gap-2.5 rounded-xl bg-[#d94826] px-7 py-3.5 font-display text-base font-bold text-white shadow-lg transition-transform hover:scale-[1.02] hover:bg-[#eb5935] active:scale-[0.99] cursor-pointer"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Start Plowing</span>
            </button>
            <span className="text-xs font-medium text-slate-300">Press Enter or Space</span>
          </div>
        </div>

        <div className="text-xs font-medium text-slate-300">
          WASD / Arrows Drive · Space Drift · Shift Boost · B Garage · Esc Pause
        </div>
      </div>
    );
  }

  const targetMet = hud.clearPercent >= hud.targetPercent;
  const urgentTime = hud.timeRemaining <= 15;

  return (
    <>
      {/* Floating World-Projected Popups */}
      <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden">
        {pops.map((pop) => (
          <div
            key={pop.id}
            style={{ left: pop.screenX, top: pop.screenY }}
            className="animate-float-pop absolute flex flex-col items-center text-center"
          >
            <span
              className={`font-display text-lg font-extrabold drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)] ${
                pop.tone === 'gold'
                  ? 'text-amber-300'
                  : pop.tone === 'cyan'
                    ? 'text-sky-300'
                    : pop.tone === 'danger'
                      ? 'text-rose-400'
                      : 'text-emerald-300'
              }`}
            >
              {pop.text}
            </span>
            {pop.subtext && (
              <span className="font-mono-num text-[11px] font-bold text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
                {pop.subtext}
              </span>
            )}
          </div>
        ))}
      </div>

      {/* Main Perimeter HUD (pointer-events-none wrapper) */}
      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4">
        {/* Top Row: Left Telemetry + Right Controls/Combo */}
        <div className="flex items-start justify-between gap-4">
          {/* Top-Left Status Cluster */}
          <div className="pointer-events-auto w-64 rounded-xl border border-slate-700/80 bg-[#111c2e]/90 p-3.5 shadow-lg">
            <div className="flex items-baseline justify-between">
              <span className="font-display text-sm font-bold text-white">
                Shift {hud.shift}
              </span>
              <span
                className={`font-mono-num text-lg font-bold ${
                  urgentTime ? 'text-rose-400' : 'text-sky-200'
                }`}
              >
                {hud.timeRemaining}s
              </span>
            </div>

            {/* Roads Cleared Bar with Target Marker */}
            <div className="mt-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300">Roads Cleared</span>
                <span className="font-mono-num font-bold text-white">
                  {hud.clearPercent}% / {hud.targetPercent}%
                </span>
              </div>
              <div className="relative mt-1.5 h-2.5 w-full overflow-hidden rounded-sm bg-slate-800">
                <div
                  className={`h-full transition-all duration-150 ${
                    targetMet ? 'bg-emerald-400' : 'bg-sky-400'
                  }`}
                  style={{ width: `${Math.min(100, hud.clearPercent)}%` }}
                />
                {/* Target Notch */}
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-amber-300"
                  style={{ left: `${hud.targetPercent}%` }}
                />
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between border-t border-slate-700/70 pt-2.5 text-xs">
              <div>
                <span className="text-slate-400">Score </span>
                <span className="font-mono-num font-bold text-white">
                  {hud.score.toLocaleString()}
                </span>
              </div>
              <div>
                <span className="text-slate-400">Coins </span>
                <span className="font-mono-num font-bold text-amber-400">
                  {hud.coins.toLocaleString()}
                </span>
              </div>
            </div>

            {targetMet && hud.phase === 'playing' && (
              <button
                type="button"
                onClick={onFinishShiftEarly}
                className="mt-2.5 w-full rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition-colors hover:bg-emerald-400 cursor-pointer"
              >
                Target Met · Finish Shift Early
              </button>
            )}
          </div>

          {/* Top-Right Controls & Drift Combo */}
          <div className="flex flex-col items-end gap-2.5">
            <div className="pointer-events-auto flex items-center gap-2">
              <button
                type="button"
                onClick={onOpenShop}
                className="flex items-center gap-1.5 rounded-xl border border-amber-500/50 bg-[#111c2e]/92 px-3.5 py-2 text-xs font-bold text-amber-300 transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Wrench className="h-3.5 w-3.5" />
                <span>Garage (B)</span>
              </button>
              <button
                type="button"
                onClick={onToggleMute}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700/80 bg-[#111c2e]/92 text-slate-200 transition-colors hover:bg-slate-800 cursor-pointer"
                aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
              >
                {hud.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={onPause}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700/80 bg-[#111c2e]/92 text-slate-200 transition-colors hover:bg-slate-800 cursor-pointer"
                aria-label="Pause game"
              >
                <Pause className="h-4 w-4" />
              </button>
            </div>

            {/* Active Drift Combo Meter */}
            {(hud.isDrifting || hud.comboTimerRatio > 0) && (
              <div className="w-48 rounded-xl border border-amber-400/60 bg-[#111c2e]/92 px-3.5 py-2.5 shadow-lg">
                <div className="flex items-baseline justify-between">
                  <span className="font-display text-xs font-bold text-amber-300">
                    {hud.isDrifting ? 'DRIFTING' : 'COMBO CHAIN'}
                  </span>
                  <span className="font-mono-num text-xl font-extrabold text-white">
                    ×{hud.driftMultiplier.toFixed(1)}
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between text-xs text-slate-300">
                  <span>Banked</span>
                  <span className="font-mono-num font-bold text-sky-300">
                    +{Math.round(hud.driftPointsPending * hud.driftMultiplier)}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-xs bg-slate-800">
                  <div
                    className="h-full bg-amber-400"
                    style={{ width: `${Math.round(hud.comboTimerRatio * 100)}%` }}
                  />
                </div>
              </div>
            )}

            {/* Priority Town Zones Mini Checklist */}
            <div className="w-48 rounded-xl border border-slate-700/75 bg-[#111c2e]/88 px-3 py-2.5">
              <div className="text-[11px] font-semibold text-slate-400">Priority Routes</div>
              <div className="mt-1.5 space-y-1">
                {hud.activeZones.map((zone) => (
                  <div
                    key={zone.id}
                    className={`flex items-center justify-between text-xs ${
                      zone.cleared ? 'text-slate-500 line-through' : 'text-slate-200'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      {zone.cleared ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                      ) : (
                        <Circle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                      )}
                      <span className="truncate">{zone.label}</span>
                    </span>
                    <span className="font-mono-num text-[11px] text-amber-300">
                      +{zone.rewardCoins}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Center Collapsible Gauge Dock */}
        <div className="flex flex-col items-center">
          {hud.nearGarage && hud.phase === 'playing' && (
            <button
              type="button"
              onClick={onOpenShop}
              className="pointer-events-auto mb-2 rounded-lg border border-amber-400/70 bg-[#131e31]/95 px-4 py-1.5 text-xs font-bold text-amber-300 shadow-md cursor-pointer"
            >
              At Plow Depot · Press B for Upgrades
            </button>
          )}

          {/* Touch Controls for Coarse Pointer / Mobile Devices */}
          <div className="pointer-events-auto mb-2 flex w-full max-w-md items-center justify-between gap-4 sm:hidden">
            <div className="flex gap-2">
              <button
                type="button"
                onPointerDown={() => onVirtualControl(1, 1, false, false)}
                onPointerUp={() => onVirtualControl(0, 0, false, false)}
                onPointerLeave={() => onVirtualControl(0, 0, false, false)}
                className="flex h-12 w-12 items-center justify-center rounded-xl border border-slate-600 bg-[#111c2e]/90 font-bold text-white"
              >
                L
              </button>
              <button
                type="button"
                onPointerDown={() => onVirtualControl(1, -1, false, false)}
                onPointerUp={() => onVirtualControl(0, 0, false, false)}
                onPointerLeave={() => onVirtualControl(0, 0, false, false)}
                className="flex h-12 w-12 items-center justify-center rounded-xl border border-slate-600 bg-[#111c2e]/90 font-bold text-white"
              >
                R
              </button>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onPointerDown={() => onVirtualControl(1, 0, true, false)}
                onPointerUp={() => onVirtualControl(0, 0, false, false)}
                onPointerLeave={() => onVirtualControl(0, 0, false, false)}
                className="flex h-12 items-center justify-center rounded-xl border border-amber-500/60 bg-[#111c2e]/90 px-4 text-xs font-bold text-amber-300"
              >
                DRIFT
              </button>
              <button
                type="button"
                onPointerDown={() => onVirtualControl(1, 0, false, false)}
                onPointerUp={() => onVirtualControl(0, 0, false, false)}
                onPointerLeave={() => onVirtualControl(0, 0, false, false)}
                className="flex h-12 items-center justify-center rounded-xl bg-[#d94826] px-4 text-xs font-bold text-white"
              >
                GAS
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setDockCollapsed((v) => !v)}
            className="pointer-events-auto mb-1 flex items-center gap-1 rounded-t-lg border border-b-0 border-slate-700/80 bg-[#111c2e]/90 px-3 py-0.5 text-[11px] font-medium text-slate-300 hover:text-white cursor-pointer"
          >
            {dockCollapsed ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            <span>{dockCollapsed ? 'Show Gauges' : 'Hide'}</span>
          </button>

          {!dockCollapsed && (
            <div className="pointer-events-auto flex items-center gap-6 rounded-xl border border-slate-700/80 bg-[#111c2e]/90 px-5 py-2.5 shadow-lg">
              <div className="flex items-baseline gap-1.5">
                <span className="font-mono-num text-xl font-bold text-white">
                  {hud.speedKmh}
                </span>
                <span className="text-[11px] font-medium text-slate-400">km/h</span>
              </div>

              <div className="h-5 w-px bg-slate-700/80" />

              <div className="flex items-center gap-2.5">
                <span className="text-xs font-medium text-slate-300">Boost (Shift)</span>
                <div className="h-2.5 w-28 overflow-hidden rounded-sm bg-slate-800">
                  <div
                    className={`h-full transition-all duration-100 ${
                      hud.isBoosting ? 'bg-amber-400' : 'bg-sky-400'
                    }`}
                    style={{ width: `${hud.boostCharge}%` }}
                  />
                </div>
              </div>

              <div className="hidden h-5 w-px bg-slate-700/80 md:block" />

              <div className="hidden text-xs text-slate-400 md:block">
                WASD Drive · Space Drift · B Garage
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Pause Modal */}
      {hud.phase === 'paused' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0b1322]/75 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-slate-700/80 bg-[#131e31] p-6 text-center shadow-2xl">
            <h2 className="font-display text-2xl font-bold text-white">Shift Paused</h2>
            <p className="mt-1.5 text-sm text-slate-300">
              {hud.clearPercent}% of Pinecrest roads cleared so far.
            </p>
            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onResume}
                className="w-full rounded-xl bg-[#d94826] py-2.5 text-sm font-bold text-white hover:bg-[#eb5935] cursor-pointer"
              >
                Resume Driving
              </button>
              <button
                type="button"
                onClick={onOpenShop}
                className="w-full rounded-xl border border-slate-600 bg-slate-800 py-2.5 text-sm font-semibold text-amber-300 hover:bg-slate-700 cursor-pointer"
              >
                Open Garage Upgrades
              </button>
              <button
                type="button"
                onClick={onStartGame}
                className="w-full rounded-xl border border-slate-700 bg-transparent py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-800 cursor-pointer"
              >
                Restart Shift 1
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Shift Complete Modal */}
      {hud.phase === 'shift_complete' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0b1322]/75 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-700/80 bg-[#131e31] p-6 shadow-2xl">
            <div className="text-xs font-semibold text-emerald-400">
              Shift {hud.shift} Complete
            </div>
            <h2 className="mt-1 font-display text-3xl font-extrabold text-white">
              Town Roads Open!
            </h2>
            <p className="mt-1 text-sm text-slate-300">
              Pinecrest Valley commuters are rolling smoothly again.
            </p>

            <div className="mt-5 grid grid-cols-2 gap-3 rounded-xl border border-slate-700/70 bg-[#19263d] p-4">
              <div>
                <div className="text-xs text-slate-400">Roads Cleared</div>
                <div className="font-mono-num text-xl font-bold text-emerald-300">
                  {hud.clearPercent}%
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Shift Coins</div>
                <div className="font-mono-num text-xl font-bold text-amber-400">
                  +{hud.shiftCoinsEarned}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Best Drift</div>
                <div className="font-mono-num text-xl font-bold text-sky-300">
                  ×{hud.bestComboMultiplier.toFixed(1)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Total Score</div>
                <div className="font-mono-num text-xl font-bold text-white">
                  {hud.score.toLocaleString()}
                </div>
              </div>
            </div>

            <div className="mt-6 flex items-center gap-3">
              <button
                type="button"
                onClick={onOpenShop}
                className="flex-1 rounded-xl border border-amber-500/60 bg-slate-800 py-3 text-sm font-bold text-amber-300 hover:bg-slate-700 cursor-pointer"
              >
                Visit Garage ({hud.coins})
              </button>
              <button
                type="button"
                onClick={onNextShift}
                className="flex-1 rounded-xl bg-[#d94826] py-3 text-sm font-bold text-white hover:bg-[#eb5935] cursor-pointer"
              >
                Start Shift {hud.shift + 1}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Game Over Modal */}
      {hud.phase === 'game_over' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0b1322]/78 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-700/80 bg-[#131e31] p-6 text-center shadow-2xl">
            <div className="text-xs font-semibold text-rose-400">Snowed Under</div>
            <h2 className="mt-1 font-display text-3xl font-extrabold text-white">
              Shift {hud.shift} Ended
            </h2>
            <p className="mt-1.5 text-sm text-slate-300">
              Cleared {hud.clearPercent}% of roads — needed {hud.targetPercent}% before sundown.
            </p>

            <div className="mt-5 grid grid-cols-2 gap-3 rounded-xl border border-slate-700/70 bg-[#19263d] p-4 text-left">
              <div>
                <div className="text-xs text-slate-400">Final Score</div>
                <div className="font-mono-num text-xl font-bold text-white">
                  {hud.score.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">All-Time Best</div>
                <div className="font-mono-num text-xl font-bold text-amber-400">
                  {hud.bestScore.toLocaleString()}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onStartGame}
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#d94826] py-3 text-sm font-bold text-white hover:bg-[#eb5935] cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Play Again</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
};
