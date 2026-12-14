export type GamePhase =
  | 'title'
  | 'playing'
  | 'paused'
  | 'shop'
  | 'shift_complete'
  | 'game_over';

export type UpgradeKey =
  | 'bladeWidth'
  | 'enginePower'
  | 'winterTires'
  | 'boostTank'
  | 'heatedPlow';

export type UpgradeLevels = Record<UpgradeKey, number>;

export type PaintId = 'alpine_red' | 'pine_green' | 'glacier_blue' | 'amber_gold';

export interface PaintFinish {
  id: PaintId;
  name: string;
  hex: string;
  accentHex: string;
}

export interface UpgradeSpec {
  key: UpgradeKey;
  name: string;
  shortBenefit: string;
  description: string;
  maxLevel: number;
  baseCost: number;
  costMultiplier: number;
}

export interface TruckStats {
  bladeHalfWidth: number;
  maxSpeed: number;
  accel: number;
  turnRate: number;
  driftGrip: number;
  comboRate: number;
  boostCapacity: number;
  boostSpeedMult: number;
  coinMultiplier: number;
  reinforcedBumper: boolean;
}

export interface PriorityZone {
  id: string;
  label: string;
  x: number;
  z: number;
  radius: number;
  cleared: boolean;
  progress: number;
  rewardCoins: number;
  rewardScore: number;
}

export interface FloatingPop {
  id: number;
  text: string;
  subtext?: string;
  screenX: number;
  screenY: number;
  tone: 'gold' | 'cyan' | 'warm' | 'danger';
  createdAt: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  shift: number;
  score: number;
  bestScore: number;
  bestShift: number;
  coins: number;
  shiftCoinsEarned: number;
  clearPercent: number;
  targetPercent: number;
  timeRemaining: number;
  speedKmh: number;
  boostCharge: number;
  isBoosting: boolean;
  isDrifting: boolean;
  driftMultiplier: number;
  driftPointsPending: number;
  comboTimerRatio: number;
  bestComboMultiplier: number;
  nearGarage: boolean;
  activeZones: PriorityZone[];
  upgrades: UpgradeLevels;
  paintId: PaintId;
  muted: boolean;
  snowClearedCells: number;
}
