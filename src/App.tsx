import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { ShopModal } from './components/ShopModal';
import { SnowPlowEngine } from './game/SnowPlowEngine';
import { FloatingPop, HudSnapshot, PaintId, UpgradeKey } from './game/types';
import { DEFAULT_UPGRADES } from './game/upgrades';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  shift: 1,
  score: 0,
  bestScore: 0,
  bestShift: 1,
  coins: 0,
  shiftCoinsEarned: 0,
  clearPercent: 0,
  targetPercent: 60,
  timeRemaining: 85,
  speedKmh: 0,
  boostCharge: 100,
  isBoosting: false,
  isDrifting: false,
  driftMultiplier: 1,
  driftPointsPending: 0,
  comboTimerRatio: 0,
  bestComboMultiplier: 1,
  nearGarage: false,
  activeZones: [],
  upgrades: { ...DEFAULT_UPGRADES },
  paintId: 'alpine_red',
  muted: false,
  snowClearedCells: 0,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SnowPlowEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [pops, setPops] = useState<FloatingPop[]>([]);
  const [contextLost, setContextLost] = useState(false);
  const [shopFromShiftComplete, setShopFromShiftComplete] = useState(false);

  const hudPhaseRef = useRef(hud.phase);
  hudPhaseRef.current = hud.phase;

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new SnowPlowEngine(mount, {
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
      },
      onFloatingPop: (pop) => {
        setPops((prev) => [...prev.slice(-7), pop]);
      },
      onContextLost: (lost) => {
        setContextLost(lost);
      },
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Clean up expired floating popups
  useEffect(() => {
    if (pops.length === 0) return;
    const timer = window.setInterval(() => {
      const now = performance.now();
      setPops((prev) => prev.filter((p) => now - p.createdAt < 1100));
    }, 250);
    return () => window.clearInterval(timer);
  }, [pops.length]);

  const handleStartGame = useCallback(() => {
    setShopFromShiftComplete(false);
    engineRef.current?.startNewGame();
  }, []);

  const handleOpenShop = useCallback(() => {
    const phase = hudPhaseRef.current;
    if (phase === 'shift_complete') {
      setShopFromShiftComplete(true);
    } else {
      setShopFromShiftComplete(false);
    }
    engineRef.current?.setPhase('shop');
  }, []);

  const handleCloseShop = useCallback(() => {
    if (shopFromShiftComplete) {
      setShopFromShiftComplete(false);
      engineRef.current?.startNextShift();
    } else {
      engineRef.current?.setPhase('playing');
    }
  }, [shopFromShiftComplete]);

  // Global keyboard shortcuts for shell transitions
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const phase = hudPhaseRef.current;

      if (phase === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        handleStartGame();
        return;
      }

      if (e.code === 'KeyM') {
        engineRef.current?.toggleMute();
        return;
      }

      if (e.code === 'KeyB' || e.code === 'Tab') {
        if (phase === 'playing' || phase === 'paused' || phase === 'shift_complete') {
          e.preventDefault();
          handleOpenShop();
        } else if (phase === 'shop') {
          e.preventDefault();
          handleCloseShop();
        }
        return;
      }

      if (e.code === 'Escape') {
        if (phase === 'playing') {
          engineRef.current?.setPhase('paused');
        } else if (phase === 'paused') {
          engineRef.current?.setPhase('playing');
        } else if (phase === 'shop') {
          handleCloseShop();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleCloseShop, handleOpenShop, handleStartGame]);

  const handleResume = useCallback(() => {
    engineRef.current?.setPhase('playing');
  }, []);

  const handlePause = useCallback(() => {
    engineRef.current?.setPhase('paused');
  }, []);

  const handleFinishShiftEarly = useCallback(() => {
    engineRef.current?.finishShiftNow();
  }, []);

  const handleNextShift = useCallback(() => {
    setShopFromShiftComplete(false);
    engineRef.current?.startNextShift();
  }, []);

  const handleToggleMute = useCallback(() => {
    engineRef.current?.toggleMute();
  }, []);

  const handleBuyUpgrade = useCallback((key: UpgradeKey) => {
    engineRef.current?.buyUpgrade(key);
  }, []);

  const handleSelectPaint = useCallback((id: PaintId) => {
    engineRef.current?.selectPaint(id);
  }, []);

  const handleVirtualControl = useCallback(
    (throttle: number, steer: number, drift: boolean, boost: boolean) => {
      engineRef.current?.setVirtualInput(throttle, steer, drift, boost);
    },
    [],
  );

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#162235]">
      {/* Isolated WebGL mount container */}
      <div ref={canvasMountRef} className="fixed inset-0 h-full w-full" />

      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f172a] p-6 text-center">
          <div className="max-w-sm rounded-2xl border border-slate-700 bg-[#182438] p-6">
            <h2 className="font-display text-xl font-bold text-white">
              Graphics Context Paused
            </h2>
            <p className="mt-2 text-sm text-slate-300">
              Restoring the 3D winter town view. Reload the page if it stays paused.
            </p>
          </div>
        </div>
      )}

      <GameHud
        hud={hud}
        pops={pops}
        onStartGame={handleStartGame}
        onResume={handleResume}
        onPause={handlePause}
        onOpenShop={handleOpenShop}
        onFinishShiftEarly={handleFinishShiftEarly}
        onNextShift={handleNextShift}
        onToggleMute={handleToggleMute}
        onVirtualControl={handleVirtualControl}
      />

      {hud.phase === 'shop' && (
        <ShopModal
          hud={hud}
          fromShiftComplete={shopFromShiftComplete}
          onBuyUpgrade={handleBuyUpgrade}
          onSelectPaint={handleSelectPaint}
          onClose={handleCloseShop}
        />
      )}
    </div>
  );
}
