import * as THREE from 'three';
import { PriorityZone } from './types';

export interface RoadBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface ObstacleCircle {
  x: number;
  z: number;
  radius: number;
  label?: string;
}

export interface BuildingSpec {
  id: string;
  label: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  wallColor: number;
  roofColor: number;
  rotY: number;
  hasTower?: boolean;
  isGarage?: boolean;
  awningColor?: number;
}

export const TOWN_HALF_SIZE = 46; // Playable town area: -46..+46 (92m x 92m)
export const GARAGE_POS = new THREE.Vector2(-15.5, 16.5);

// Interconnected road corridors (outer loop + cross streets + plaza)
export const ROAD_BOXES: RoadBox[] = [
  // North avenue
  { minX: -34, maxX: 34, minZ: -34, maxZ: -25 },
  // South avenue
  { minX: -34, maxX: 34, minZ: 25, maxZ: 34 },
  // West avenue
  { minX: -34, maxX: -25, minZ: -34, maxZ: 34 },
  // East avenue
  { minX: 25, maxX: 34, minZ: -34, maxZ: 34 },
  // Central N-S Main Street
  { minX: -4.5, maxX: 4.5, minZ: -34, maxZ: 34 },
  // Central E-W Market Street
  { minX: -34, maxX: 34, minZ: -4.5, maxZ: 4.5 },
  // Town Square Central Plaza
  { minX: -12, maxX: 12, minZ: -12, maxZ: 12 },
  // Garage Apron Lane
  { minX: -25, maxX: -12, minZ: 12, maxZ: 25 },
];

export function isPointOnRoad(x: number, z: number): boolean {
  for (let i = 0; i < ROAD_BOXES.length; i++) {
    const b = ROAD_BOXES[i];
    if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) {
      return true;
    }
  }
  return false;
}

export const TOWN_BUILDINGS: BuildingSpec[] = [
  // NW Quadrant — Alpine Bakery & General Store
  {
    id: 'bakery',
    label: 'Hearthstone Bakery',
    x: -15.5,
    z: -16,
    width: 8.6,
    depth: 7.2,
    height: 4.4,
    wallColor: 0xe6ccb2,
    roofColor: 0x7c3a2d,
    rotY: 0,
    awningColor: 0xc2410c,
  },
  {
    id: 'clocktower',
    label: 'Town Hall',
    x: -16,
    z: -39.5,
    width: 9.2,
    depth: 6.4,
    height: 5.2,
    wallColor: 0xd8d2c7,
    roofColor: 0x3b4d63,
    rotY: 0,
    hasTower: true,
  },
  // NE Quadrant — Ski Lodge & Post Office
  {
    id: 'lodge',
    label: 'Pinecrest Ski Lodge',
    x: 16.5,
    z: -16,
    width: 10.4,
    depth: 7.8,
    height: 4.8,
    wallColor: 0x9c6644,
    roofColor: 0x2f5241,
    rotY: 0,
    awningColor: 0xb45309,
  },
  {
    id: 'post',
    label: 'Mountain Post',
    x: 16,
    z: -39.5,
    width: 7.8,
    depth: 5.8,
    height: 3.9,
    wallColor: 0xcbd5e1,
    roofColor: 0x475569,
    rotY: 0,
  },
  // SW Quadrant — Cozy Garage Depot (Upgrade Pad nearby)
  {
    id: 'garage',
    label: 'Plow Depot & Garage',
    x: -18.5,
    z: 19.5,
    width: 8.4,
    depth: 6.2,
    height: 4.1,
    wallColor: 0xb85038,
    roofColor: 0x334155,
    rotY: Math.PI / 2,
    isGarage: true,
  },
  // SE Quadrant — Timber Mill & Cozy Cafe
  {
    id: 'cafe',
    label: 'Cocoa Cabin',
    x: 15.5,
    z: 15.5,
    width: 7.6,
    depth: 6.8,
    height: 4.0,
    wallColor: 0xddb892,
    roofColor: 0x5c3a21,
    rotY: -Math.PI / 2,
    awningColor: 0x0f766e,
  },
  {
    id: 'chapel',
    label: 'Winter Chapel',
    x: 39.8,
    z: -14,
    width: 6.4,
    depth: 8.6,
    height: 4.6,
    wallColor: 0xf1f5f9,
    roofColor: 0x334155,
    rotY: -Math.PI / 2,
    hasTower: true,
  },
  {
    id: 'chalet_south',
    label: 'Maple Chalet',
    x: 15.5,
    z: 39.5,
    width: 8.8,
    depth: 6.2,
    height: 4.1,
    wallColor: 0xb08968,
    roofColor: 0x3f4f44,
    rotY: Math.PI,
  },
  {
    id: 'chalet_west',
    label: 'Cedar Inn',
    x: -39.8,
    z: 14,
    width: 6.2,
    depth: 8.8,
    height: 4.3,
    wallColor: 0xc9ada7,
    roofColor: 0x4a3525,
    rotY: Math.PI / 2,
  },
];

export function createPriorityZonesForShift(shift: number): PriorityZone[] {
  const pool: Array<Omit<PriorityZone, 'cleared' | 'progress'>> = [
    {
      id: 'zone_square',
      label: 'Town Square',
      x: 0,
      z: 0,
      radius: 5.8,
      rewardCoins: 65 + shift * 15,
      rewardScore: 450,
    },
    {
      id: 'zone_bakery',
      label: 'Bakery Front',
      x: -15.5,
      z: -4.2,
      radius: 4.6,
      rewardCoins: 55 + shift * 15,
      rewardScore: 380,
    },
    {
      id: 'zone_lodge',
      label: 'Ski Lodge Drop-off',
      x: 16.5,
      z: -28.5,
      radius: 4.8,
      rewardCoins: 60 + shift * 15,
      rewardScore: 400,
    },
    {
      id: 'zone_cafe',
      label: 'Cocoa Cabin Lane',
      x: 29.0,
      z: 15.5,
      radius: 4.6,
      rewardCoins: 55 + shift * 15,
      rewardScore: 380,
    },
    {
      id: 'zone_south',
      label: 'South Bridge Gate',
      x: 0,
      z: 29.5,
      radius: 4.8,
      rewardCoins: 60 + shift * 15,
      rewardScore: 420,
    },
  ];

  // Pick 3 zones on shift 1, up to 4 on higher shifts
  const count = Math.min(pool.length, shift === 1 ? 3 : 4);
  const rotated = [...pool.slice((shift - 1) % pool.length), ...pool.slice(0, (shift - 1) % pool.length)];
  return rotated.slice(0, count).map((z) => ({
    ...z,
    cleared: false,
    progress: 0,
  }));
}
