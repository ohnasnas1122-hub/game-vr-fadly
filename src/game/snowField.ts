import * as THREE from 'three';
import { isPointOnRoad } from './townLayout';

const GRID_RES = 112;
const FIELD_SIZE = 74; // Covers -37..+37 in X and Z
const HALF_FIELD = FIELD_SIZE / 2;
const CELL_SIZE = FIELD_SIZE / (GRID_RES - 1);

export class SnowField {
  public readonly mesh: THREE.Mesh;
  private readonly geometry: THREE.PlaneGeometry;
  private readonly texture: THREE.DataTexture;
  private readonly texData: Uint8Array;
  private readonly roadMask: Uint8Array;
  private readonly depth: Float32Array;
  private readonly totalRoadCells: number;
  private clearedRoadCells = 0;
  private dirty = false;

  constructor() {
    const count = GRID_RES * GRID_RES;
    this.texData = new Uint8Array(count * 4);
    this.roadMask = new Uint8Array(count);
    this.depth = new Float32Array(count);

    let roadCount = 0;
    for (let gz = 0; gz < GRID_RES; gz++) {
      const wz = -HALF_FIELD + gz * CELL_SIZE;
      for (let gx = 0; gx < GRID_RES; gx++) {
        const wx = -HALF_FIELD + gx * CELL_SIZE;
        const idx = gz * GRID_RES + gx;
        if (isPointOnRoad(wx, wz)) {
          this.roadMask[idx] = 1;
          roadCount++;
        }
      }
    }
    this.totalRoadCells = Math.max(1, roadCount);

    this.texture = new THREE.DataTexture(
      this.texData,
      GRID_RES,
      GRID_RES,
      THREE.RGBAFormat,
    );
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.flipY = false;

    this.geometry = new THREE.PlaneGeometry(FIELD_SIZE, FIELD_SIZE, GRID_RES - 1, GRID_RES - 1);
    this.geometry.rotateX(-Math.PI / 2);

    const material = new THREE.MeshStandardMaterial({
      map: this.texture,
      transparent: true,
      alphaTest: 0.08,
      roughness: 0.72,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    this.mesh = new THREE.Mesh(this.geometry, material);
    this.mesh.receiveShadow = true;
    this.mesh.position.y = 0.018;

    this.resetForShift(1);
  }

  public resetForShift(shift: number): void {
    this.clearedRoadCells = 0;
    const pos = this.geometry.attributes.position;
    const extraWave = Math.min(0.28, (shift - 1) * 0.06);

    for (let gz = 0; gz < GRID_RES; gz++) {
      const wz = -HALF_FIELD + gz * CELL_SIZE;
      const texRow = GRID_RES - 1 - gz;
      for (let gx = 0; gx < GRID_RES; gx++) {
        const wx = -HALF_FIELD + gx * CELL_SIZE;
        const idx = gz * GRID_RES + gx;
        const p = (texRow * GRID_RES + gx) * 4;

        if (this.roadMask[idx] === 1) {
          // Natural subtle drifts on top of thick road snow
          const driftWave =
            0.94 +
            Math.sin(wx * 0.22 + shift) * Math.cos(wz * 0.21) * 0.14 +
            extraWave;
          const d = Math.max(0.75, Math.min(1.25, driftWave));
          this.depth[idx] = d;
          pos.setY(idx, 0.03 + d * 0.34);

          const tint = Math.round(238 + (d - 0.8) * 28);
          this.texData[p] = Math.min(255, tint);
          this.texData[p + 1] = Math.min(255, tint + 4);
          this.texData[p + 2] = 255;
          this.texData[p + 3] = 248;
        } else {
          this.depth[idx] = 0;
          pos.setY(idx, 0.01);
          this.texData[p] = 240;
          this.texData[p + 1] = 246;
          this.texData[p + 2] = 255;
          this.texData[p + 3] = 0;
        }
      }
    }

    pos.needsUpdate = true;
    this.geometry.computeVertexNormals();
    this.texture.needsUpdate = true;
    this.dirty = false;
  }

  public getClearRatio(): number {
    return Math.min(1, this.clearedRoadCells / this.totalRoadCells);
  }

  public getClearedCount(): number {
    return this.clearedRoadCells;
  }

  /**
   * Carves snow along the plow blade footprint and pushes small snow berms to the sides.
   */
  public plowBlade(
    bladeX: number,
    bladeZ: number,
    forwardX: number,
    forwardZ: number,
    halfWidth: number,
  ): { newlyCleared: number; snowMoved: number } {
    const rightX = -forwardZ;
    const rightZ = forwardX;

    const minGx = Math.max(0, Math.floor((bladeX - halfWidth - 1.2 + HALF_FIELD) / CELL_SIZE));
    const maxGx = Math.min(
      GRID_RES - 1,
      Math.ceil((bladeX + halfWidth + 1.2 + HALF_FIELD) / CELL_SIZE),
    );
    const minGz = Math.max(0, Math.floor((bladeZ - halfWidth - 1.2 + HALF_FIELD) / CELL_SIZE));
    const maxGz = Math.min(
      GRID_RES - 1,
      Math.ceil((bladeZ + halfWidth + 1.2 + HALF_FIELD) / CELL_SIZE),
    );

    const pos = this.geometry.attributes.position;
    let newlyCleared = 0;
    let snowMoved = 0;

    for (let gz = minGz; gz <= maxGz; gz++) {
      const wz = -HALF_FIELD + gz * CELL_SIZE;
      const dz = wz - bladeZ;
      const texRow = GRID_RES - 1 - gz;
      for (let gx = minGx; gx <= maxGx; gx++) {
        const idx = gz * GRID_RES + gx;
        if (this.roadMask[idx] === 0) continue;

        const wx = -HALF_FIELD + gx * CELL_SIZE;
        const dx = wx - bladeX;

        // Project into blade local coordinates
        const localFwd = dx * forwardX + dz * forwardZ;
        const localSide = dx * rightX + dz * rightZ;

        if (Math.abs(localFwd) <= 0.95 && Math.abs(localSide) <= halfWidth) {
          const prev = this.depth[idx];
          if (prev > 0.04) {
            this.depth[idx] = 0;
            pos.setY(idx, 0.01);
            const p = (texRow * GRID_RES + gx) * 4;
            this.texData[p + 3] = 0;
            snowMoved += prev;
            if (prev >= 0.18) {
              newlyCleared++;
              this.clearedRoadCells++;
            }
            this.dirty = true;
          }
        } else if (
          Math.abs(localFwd) <= 1.15 &&
          Math.abs(localSide) > halfWidth &&
          Math.abs(localSide) <= halfWidth + 0.85
        ) {
          // Push a tactile snow berm slightly outward beside the blade
          const prev = this.depth[idx];
          if (prev > 0.15 && prev < 1.38) {
            const next = Math.min(1.38, prev + 0.06);
            this.depth[idx] = next;
            pos.setY(idx, 0.03 + next * 0.34);
            this.dirty = true;
          }
        }
      }
    }

    if (this.dirty) {
      pos.needsUpdate = true;
      this.texture.needsUpdate = true;
      this.dirty = false;
    }

    return { newlyCleared, snowMoved };
  }

  public dispose(): void {
    this.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.texture.dispose();
  }
}
