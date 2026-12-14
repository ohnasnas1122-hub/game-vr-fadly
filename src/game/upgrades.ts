import { PaintFinish, PaintId, TruckStats, UpgradeKey, UpgradeLevels, UpgradeSpec } from './types';

export const UPGRADE_CATALOG: UpgradeSpec[] = [
  {
    key: 'bladeWidth',
    name: 'Wide V-Blade',
    shortBenefit: '+0.65m clearing width',
    description: 'Widens the articulated steel front plow so every pass carves a broader lane.',
    maxLevel: 5,
    baseCost: 85,
    costMultiplier: 1.65,
  },
  {
    key: 'enginePower',
    name: 'Alpine V8 Torque',
    shortBenefit: '+18% speed & push',
    description: 'Boosts top speed and torque through deep roadside snowdrifts.',
    maxLevel: 5,
    baseCost: 90,
    costMultiplier: 1.6,
  },
  {
    key: 'winterTires',
    name: 'Studded Drift Tires',
    shortBenefit: 'Sharper slides & combo speed',
    description: 'Improves cornering bite and builds drift multipliers faster during slides.',
    maxLevel: 5,
    baseCost: 75,
    costMultiplier: 1.55,
  },
  {
    key: 'boostTank',
    name: 'Heated Nitro Surge',
    shortBenefit: 'Longer Shift boost & recharge',
    description: 'Expands boost tank capacity and recharges faster while drifting.',
    maxLevel: 5,
    baseCost: 100,
    costMultiplier: 1.65,
  },
  {
    key: 'heatedPlow',
    name: 'Town Bounty Heater',
    shortBenefit: '+25% coin payout & bumper',
    description: 'Melts packed ice cleanly for bonus snow coins and cushions accidental bumps.',
    maxLevel: 5,
    baseCost: 110,
    costMultiplier: 1.7,
  },
];

export const PAINT_FINISHES: PaintFinish[] = [
  {
    id: 'alpine_red',
    name: 'Alpine Rescue Red',
    hex: '#d64527',
    accentHex: '#f5b82e',
  },
  {
    id: 'pine_green',
    name: 'Evergreen Timber',
    hex: '#2b6e52',
    accentHex: '#e6b84c',
  },
  {
    id: 'glacier_blue',
    name: 'Glacier Patrol',
    hex: '#2b6cb0',
    accentHex: '#fbbf24',
  },
  {
    id: 'amber_gold',
    name: 'Summit Amber',
    hex: '#d97706',
    accentHex: '#f8fafc',
  },
];

export const DEFAULT_UPGRADES: UpgradeLevels = {
  bladeWidth: 1,
  enginePower: 1,
  winterTires: 1,
  boostTank: 1,
  heatedPlow: 1,
};

export function getUpgradeCost(spec: UpgradeSpec, currentLevel: number): number {
  if (currentLevel >= spec.maxLevel) return 0;
  return Math.round((spec.baseCost * Math.pow(spec.costMultiplier, currentLevel - 1)) / 5) * 5;
}

export function computeTruckStats(levels: UpgradeLevels): TruckStats {
  const bladeLvl = levels.bladeWidth - 1;
  const engLvl = levels.enginePower - 1;
  const tireLvl = levels.winterTires - 1;
  const boostLvl = levels.boostTank - 1;
  const heatLvl = levels.heatedPlow - 1;

  return {
    bladeHalfWidth: 1.65 + bladeLvl * 0.42,
    maxSpeed: 15.5 + engLvl * 2.2,
    accel: 24 + engLvl * 4.5,
    turnRate: 2.55 + tireLvl * 0.24,
    driftGrip: 4.4 + tireLvl * 0.55,
    comboRate: 0.72 + tireLvl * 0.18,
    boostCapacity: 100 + boostLvl * 25,
    boostSpeedMult: 1.38 + boostLvl * 0.06,
    coinMultiplier: 1 + heatLvl * 0.25,
    reinforcedBumper: levels.heatedPlow >= 2,
  };
}

export function getPaintFinish(id: PaintId): PaintFinish {
  return PAINT_FINISHES.find((p) => p.id === id) ?? PAINT_FINISHES[0];
}

const STORAGE_KEY = 'pinecrest_plow_records_v1';

export interface SavedRecords {
  bestScore: number;
  bestShift: number;
  paintId: PaintId;
}

export function loadRecords(): SavedRecords {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { bestScore: 0, bestShift: 1, paintId: 'alpine_red' };
    const parsed = JSON.parse(raw) as Partial<SavedRecords>;
    return {
      bestScore: typeof parsed.bestScore === 'number' ? parsed.bestScore : 0,
      bestShift: typeof parsed.bestShift === 'number' ? parsed.bestShift : 1,
      paintId: parsed.paintId ?? 'alpine_red',
    };
  } catch {
    return { bestScore: 0, bestShift: 1, paintId: 'alpine_red' };
  }
}

export function saveRecords(records: SavedRecords): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  } catch {
    // ignore storage failures
  }
}
