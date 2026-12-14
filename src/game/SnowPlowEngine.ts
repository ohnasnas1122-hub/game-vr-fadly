import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { SoundEngine } from './audio';
import { SnowField } from './snowField';
import {
  createAsphaltBumpTexture,
  createHazardStripeTexture,
  createRadialShadowTexture,
  createSnowflakeTexture,
  createSnowSparkleTexture,
} from './textures';
import { createPriorityZonesForShift, GARAGE_POS, ObstacleCircle } from './townLayout';
import { buildTownWorld } from './townModels';
import { createSnowplowTruck, TruckRig } from './truckModel';
import {
  FloatingPop,
  GamePhase,
  HudSnapshot,
  PaintId,
  PriorityZone,
  UpgradeKey,
  UpgradeLevels,
} from './types';
import {
  computeTruckStats,
  DEFAULT_UPGRADES,
  getPaintFinish,
  getUpgradeCost,
  loadRecords,
  saveRecords,
  UPGRADE_CATALOG,
} from './upgrades';

// Pre-allocated scratch math helpers (Zero GC in loop)
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

interface SnowChunk {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rot: number;
  vRot: number;
  scale: number;
  life: number;
  maxLife: number;
}

interface PuffParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  scale: number;
  life: number;
  maxLife: number;
  kind: 'smoke' | 'drift' | 'boost';
}

interface ZoneMarkerVisual {
  zone: PriorityZone;
  group: THREE.Group;
  outerRing: THREE.Mesh;
  beaconBeam: THREE.Mesh;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onFloatingPop: (pop: FloatingPop) => void;
  onContextLost: (lost: boolean) => void;
}

export class SnowPlowEngine {
  private readonly container: HTMLElement;
  private readonly callbacks: EngineCallbacks;
  public readonly sound = new SoundEngine();

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.OrthographicCamera;
  private sunLight!: THREE.DirectionalLight;
  private truck!: TruckRig;
  private snowField!: SnowField;
  private obstacles: ObstacleCircle[] = [];
  private smokeOrigins: THREE.Vector3[] = [];
  private garageRing!: THREE.Mesh;

  // Particle pools
  private chunkMesh!: THREE.InstancedMesh;
  private chunkPool: SnowChunk[] = [];
  private chunkCursor = 0;

  private puffMesh!: THREE.InstancedMesh;
  private puffPool: PuffParticle[] = [];
  private puffCursor = 0;

  private snowFlakes!: THREE.Points;
  private snowFlakePositions!: Float32Array;

  private zoneVisuals: ZoneMarkerVisual[] = [];

  private isSoftwareGl = false;
  private frameId = 0;
  private lastTime = 0;
  private elapsed = 0;
  private destroyed = false;

  // Input state (continuous held + blurred safely)
  private heldKeys = new Set<string>();
  private virtualThrottle = 0;
  private virtualSteer = 0;
  private virtualDrift = false;
  private virtualBoost = false;

  // Camera state
  private frustumSize = 28;
  private camTarget = new THREE.Vector3(0, 0, 8);
  private shakeIntensity = 0;
  private hitstopTimer = 0;

  // Gameplay state
  private phase: GamePhase = 'title';
  private shift = 1;
  private score = 0;
  private bestScore = 0;
  private bestShift = 1;
  private coins = 0;
  private shiftCoinsEarned = 0;
  private timeRemaining = 90;
  private targetPercent = 65;
  private upgrades: UpgradeLevels = { ...DEFAULT_UPGRADES };
  private paintId: PaintId = 'alpine_red';

  // Vehicle physics state
  private posX = 0;
  private posZ = 8;
  private heading = 0; // 0 = facing +Z
  private velX = 0;
  private velZ = 0;
  private steerAngle = 0;
  private wheelSpin = 0;
  private bodyRoll = 0;
  private bodyPitch = 0;

  // Drift & boost state
  private isDrifting = false;
  private driftMultiplier = 1;
  private driftProgress = 0;
  private driftPointsPending = 0;
  private comboTimer = 0;
  private readonly comboGrace = 2.9;
  private bestComboMultiplier = 1;
  private boostCharge = 100;
  private isBoosting = false;
  private wasBoosting = false;
  private activeZones: PriorityZone[] = [];

  private smokeSpawnTimer = 0;
  private hudEmitTimer = 0;
  private popIdCounter = 1;
  private bumpCooldown = 0;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    const records = loadRecords();
    this.bestScore = records.bestScore;
    this.bestShift = records.bestShift;
    this.paintId = records.paintId;

    this.initThree();
    this.bindEvents();
    this.emitHud();
    this.startLoop();
  }

  private detectSoftwareGl(): boolean {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  }

  private initThree(): void {
    this.isSoftwareGl = this.detectSoftwareGl();

    const renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !this.isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(this.container.clientWidth || window.innerWidth, this.container.clientHeight || window.innerHeight);

    this.container.innerHTML = '';
    this.container.appendChild(renderer.domElement);
    this.renderer = renderer;

    const scene = new THREE.Scene();
    const skyHex = 0xd2e6f7;
    scene.background = new THREE.Color(skyHex);
    scene.fog = new THREE.FogExp2(skyHex, 0.0068);
    this.scene = scene;

    // Mandatory studio environment map for PBR materials
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    // Isometric Orthographic Camera
    const aspect = (this.container.clientWidth || window.innerWidth) / Math.max(1, this.container.clientHeight || window.innerHeight);
    const halfH = this.frustumSize / 2;
    const halfW = halfH * aspect;
    const camera = new THREE.OrthographicCamera(-halfW, halfW, halfH, -halfH, 0.5, 240);
    camera.position.set(36, 33, 36);
    camera.lookAt(0, 0, 8);
    this.camera = camera;

    // Warm/cool 3-point alpine lighting rig
    const hemi = new THREE.HemisphereLight(0xc2e2ff, 0x4b5d73, 0.92);
    hemi.position.set(0, 40, 0);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff0d6, 2.05);
    sun.position.set(28, 42, 22);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const d = 32;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.camera.near = 4;
    sun.shadow.camera.far = 110;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    scene.add(sun);
    scene.add(sun.target);
    this.sunLight = sun;

    const rimLight = new THREE.DirectionalLight(0x9acdff, 0.55);
    rimLight.position.set(-30, 18, -28);
    scene.add(rimLight);

    // Procedural Textures
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const shadowTex = createRadialShadowTexture();
    const hazardTex = createHazardStripeTexture(maxAniso);
    const asphaltBump = createAsphaltBumpTexture(maxAniso);
    const snowSparkle = createSnowSparkleTexture(maxAniso);
    const flakeTex = createSnowflakeTexture();

    // Build Town World
    const town = buildTownWorld(shadowTex, asphaltBump, snowSparkle);
    scene.add(town.group);
    this.obstacles = town.obstacles;
    this.smokeOrigins = town.smokeOrigins;
    this.garageRing = town.garageRing;

    // Build Deformable Road Snow Field
    this.snowField = new SnowField();
    scene.add(this.snowField.mesh);

    // Build Hero 12-Part Snowplow Truck
    this.truck = createSnowplowTruck(shadowTex, hazardTex, getPaintFinish(this.paintId));
    this.truck.root.position.set(this.posX, 0, this.posZ);
    scene.add(this.truck.root);

    // Build Particle Pools
    this.initParticlePools(flakeTex);

    // Initial Priority Zones
    this.rebuildZoneMarkers(createPriorityZonesForShift(1));

    if (!this.isSoftwareGl) {
      renderer.compile(scene, camera);
    }
  }

  private initParticlePools(flakeTex: THREE.CanvasTexture): void {
    // 1. Plowed Snow Chunks (InstancedMesh)
    const chunkCount = 200;
    const chunkGeo = new THREE.DodecahedronGeometry(0.24, 0);
    const chunkMat = new THREE.MeshStandardMaterial({
      color: 0xf4f9ff,
      roughness: 0.65,
      metalness: 0.02,
    });
    this.chunkMesh = new THREE.InstancedMesh(chunkGeo, chunkMat, chunkCount);
    this.chunkMesh.frustumCulled = false;
    for (let i = 0; i < chunkCount; i++) {
      this.chunkPool.push({
        active: false,
        x: 0,
        y: -10,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rot: 0,
        vRot: 0,
        scale: 0,
        life: 0,
        maxLife: 1,
      });
      _dummy.position.set(0, -10, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      this.chunkMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.chunkMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.chunkMesh);

    // 2. Chimney Smoke, Drift Plumes & Boost Sparks (InstancedMesh)
    const puffCount = 150;
    const puffGeo = new THREE.SphereGeometry(0.32, 8, 6);
    const puffMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.0,
      transparent: true,
      opacity: 0.72,
    });
    this.puffMesh = new THREE.InstancedMesh(puffGeo, puffMat, puffCount);
    this.puffMesh.frustumCulled = false;
    for (let i = 0; i < puffCount; i++) {
      this.puffPool.push({
        active: false,
        x: 0,
        y: -10,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        scale: 0,
        life: 0,
        maxLife: 1,
        kind: 'smoke',
      });
      _dummy.position.set(0, -10, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      this.puffMesh.setMatrixAt(i, _dummy.matrix);
      _color.setHex(0xffffff);
      this.puffMesh.setColorAt(i, _color);
    }
    this.puffMesh.instanceMatrix.needsUpdate = true;
    if (this.puffMesh.instanceColor) this.puffMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.puffMesh);

    // 3. Ambient Falling Snowflakes (THREE.Points)
    const flakeCount = 650;
    const positions = new Float32Array(flakeCount * 3);
    for (let i = 0; i < flakeCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 90;
      positions[i * 3 + 1] = Math.random() * 26;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    this.snowFlakePositions = positions;
    const flakeGeo = new THREE.BufferGeometry();
    flakeGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const flakeMat = new THREE.PointsMaterial({
      map: flakeTex,
      color: 0xffffff,
      size: 0.58,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    this.snowFlakes = new THREE.Points(flakeGeo, flakeMat);
    this.scene.add(this.snowFlakes);
  }

  private rebuildZoneMarkers(zones: PriorityZone[]): void {
    // Clear existing
    for (const zv of this.zoneVisuals) {
      this.scene.remove(zv.group);
    }
    this.zoneVisuals = [];
    this.activeZones = zones;

    zones.forEach((zone) => {
      const group = new THREE.Group();
      group.position.set(zone.x, 0, zone.z);

      const ringGeo = new THREE.RingGeometry(zone.radius - 0.35, zone.radius, 36);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const outerRing = new THREE.Mesh(ringGeo, ringMat);
      outerRing.position.y = 0.08;
      group.add(outerRing);

      // Vertical floating diamond beacon above zone
      const beaconGeo = new THREE.OctahedronGeometry(0.62, 0);
      const beaconMat = new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.2,
        roughness: 0.25,
      });
      const beaconBeam = new THREE.Mesh(beaconGeo, beaconMat);
      beaconBeam.position.y = 3.2;
      group.add(beaconBeam);

      this.scene.add(group);
      this.zoneVisuals.push({ zone, group, outerRing, beaconBeam });
    });
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  private handleResize = (): void => {
    if (this.destroyed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    const aspect = w / h;
    const halfH = this.frustumSize / 2;
    const halfW = halfH * aspect;
    this.camera.left = -halfW;
    this.camera.right = halfW;
    this.camera.top = halfH;
    this.camera.bottom = -halfH;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }
    this.heldKeys.add(code);
    this.sound.unlock();
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.heldKeys.delete(e.code);
  };

  private handleBlur = (): void => {
    this.heldKeys.clear();
    this.virtualThrottle = 0;
    this.virtualSteer = 0;
    this.virtualDrift = false;
    this.virtualBoost = false;
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.callbacks.onContextLost(true);
  };

  private handleContextRestored = (): void => {
    this.callbacks.onContextLost(false);
  };

  // --- Public Game Actions ---

  public setVirtualInput(throttle: number, steer: number, drift: boolean, boost: boolean): void {
    this.virtualThrottle = throttle;
    this.virtualSteer = steer;
    this.virtualDrift = drift;
    this.virtualBoost = boost;
    this.sound.unlock();
  }

  public startNewGame(): void {
    this.sound.unlock();
    this.shift = 1;
    this.score = 0;
    this.coins = 50; // Cozy starter stipend so player can check out upgrades quickly
    this.upgrades = { ...DEFAULT_UPGRADES };
    this.setupShift(1);
    this.phase = 'playing';
    this.emitHud();
  }

  public startNextShift(): void {
    this.sound.unlock();
    this.shift += 1;
    this.setupShift(this.shift);
    this.phase = 'playing';
    this.emitHud();
  }

  private setupShift(shiftNum: number): void {
    this.snowField.resetForShift(shiftNum);
    this.rebuildZoneMarkers(createPriorityZonesForShift(shiftNum));

    this.posX = 0;
    this.posZ = 8;
    this.heading = 0;
    this.velX = 0;
    this.velZ = 0;
    this.steerAngle = 0;
    this.bodyRoll = 0;
    this.bodyPitch = 0;
    this.isDrifting = false;
    this.driftMultiplier = 1;
    this.driftProgress = 0;
    this.driftPointsPending = 0;
    this.comboTimer = 0;
    this.bestComboMultiplier = 1;
    this.shiftCoinsEarned = 0;
    this.targetPercent = Math.min(86, 60 + (shiftNum - 1) * 6);
    this.timeRemaining = 85 + Math.min(25, (shiftNum - 1) * 5);

    const stats = computeTruckStats(this.upgrades);
    this.boostCharge = stats.boostCapacity;
    this.truck.setBladeHalfWidth(stats.bladeHalfWidth);
    this.truck.root.position.set(this.posX, 0, this.posZ);
    this.truck.root.rotation.y = this.heading;
    this.camTarget.set(this.posX, 0, this.posZ);
  }

  public setPhase(next: GamePhase): void {
    this.phase = next;
    if (next !== 'playing') {
      this.heldKeys.clear();
      this.sound.updateContinuous(false, 0, 0, 0, false);
    }
    this.emitHud();
  }

  public toggleMute(): void {
    this.sound.unlock();
    this.sound.setMuted(!this.sound.isMuted());
    this.emitHud();
  }

  public buyUpgrade(key: UpgradeKey): boolean {
    const spec = UPGRADE_CATALOG.find((u) => u.key === key);
    if (!spec) return false;
    const current = this.upgrades[key];
    if (current >= spec.maxLevel) return false;
    const cost = getUpgradeCost(spec, current);
    if (this.coins < cost) return false;

    this.coins -= cost;
    this.upgrades = { ...this.upgrades, [key]: current + 1 };
    const stats = computeTruckStats(this.upgrades);
    this.truck.setBladeHalfWidth(stats.bladeHalfWidth);
    this.boostCharge = Math.min(stats.boostCapacity, this.boostCharge + 35);
    this.sound.playPurchase();
    this.emitHud();
    return true;
  }

  public selectPaint(id: PaintId): void {
    this.paintId = id;
    this.truck.setPaint(getPaintFinish(id));
    saveRecords({
      bestScore: this.bestScore,
      bestShift: this.bestShift,
      paintId: this.paintId,
    });
    this.sound.playPurchase();
    this.emitHud();
  }

  // --- Main Loop ---

  private startLoop(): void {
    this.lastTime = performance.now();
    const tick = () => {
      if (this.destroyed) return;
      const now = performance.now();
      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

      this.update(dt);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.destroyed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private update(dt: number): void {
    this.elapsed += dt;

    // Rotate roof amber beacon & ambient snow always
    this.truck.beaconGroup.rotation.y += dt * 7.5;
    this.garageRing.rotation.z += dt * 0.6;
    this.updateSnowflakes(dt);
    this.updateAmbientSmoke(dt);
    this.updateParticles(dt);

    if (this.phase === 'title') {
      // Slow cozy orbital camera around Town Square on title screen
      const angle = Math.PI / 4 + Math.sin(this.elapsed * 0.14) * 0.38;
      const dist = 48;
      this.camera.position.set(
        Math.cos(angle) * dist,
        32,
        Math.sin(angle) * dist + 4,
      );
      this.camera.lookAt(0, 1.5, 4);
      this.sound.updateContinuous(false, 0, 0, 0, false);
      return;
    }

    if (this.phase !== 'playing') {
      this.sound.updateContinuous(false, 0, 0, 0, false);
      this.updateCamera(dt);
      return;
    }

    // Brief tactile hitstop on heavy collision
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.updateCamera(dt);
      return;
    }

    if (this.bumpCooldown > 0) {
      this.bumpCooldown -= dt;
    }

    // Countdown Shift Timer
    this.timeRemaining -= dt;
    if (this.timeRemaining <= 0) {
      this.timeRemaining = 0;
      this.cashInDriftCombo();
      this.finishShiftOrGameOver();
      return;
    }

    this.stepVehiclePhysics(dt);
    this.updateZoneMarkers(dt);
    this.updateCamera(dt);

    // Check Shift Completion early if 98%+ cleared or target reached?
    // Let's keep shift running until timer OR 96% cleared, and allow finishing anytime once target is reached?
    // Even better: if clearPercent >= 96%, complete immediately with Time Bonus! Otherwise play until clock hits 0, and if clearPercent >= targetPercent at 0 or when pressing "End Shift" button, advance!
    const clearPct = this.snowField.getClearRatio() * 100;
    if (clearPct >= 95) {
      this.cashInDriftCombo();
      this.completeShift(true);
      return;
    }

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.08) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }
  }

  private stepVehiclePhysics(dt: number): void {
    const stats = computeTruckStats(this.upgrades);

    // Read continuous controls
    const up = this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp');
    const down = this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown');
    const left = this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft');
    const right = this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight');
    const driftHeld = this.heldKeys.has('Space') || this.virtualDrift;
    const boostHeld =
      this.heldKeys.has('ShiftLeft') ||
      this.heldKeys.has('ShiftRight') ||
      this.virtualBoost;

    let throttle = (up ? 1 : 0) - (down ? 1 : 0);
    if (throttle === 0 && Math.abs(this.virtualThrottle) > 0.05) {
      throttle = this.virtualThrottle;
    }

    let steerInput = (left ? 1 : 0) - (right ? 1 : 0);
    if (steerInput === 0 && Math.abs(this.virtualSteer) > 0.05) {
      steerInput = this.virtualSteer;
    }

    // Smooth steering wheel angle
    this.steerAngle = THREE.MathUtils.damp(this.steerAngle, steerInput * 0.48, 12, dt);
    this.truck.frontLeftSteer.rotation.y = this.steerAngle;
    this.truck.frontRightSteer.rotation.y = this.steerAngle;

    // Boost logic
    this.isBoosting = boostHeld && this.boostCharge > 4 && throttle >= 0;
    if (this.isBoosting) {
      if (!this.wasBoosting) {
        this.sound.playBoostBurst();
      }
      this.boostCharge = Math.max(0, this.boostCharge - 34 * dt);
    } else {
      const recharge = this.isDrifting ? 22 : 9;
      this.boostCharge = Math.min(stats.boostCapacity, this.boostCharge + recharge * dt);
    }
    this.wasBoosting = this.isBoosting;

    const fwdX = Math.sin(this.heading);
    const fwdZ = Math.cos(this.heading);
    const rightX = Math.cos(this.heading);
    const rightZ = -Math.sin(this.heading);

    const forwardSpeed = this.velX * fwdX + this.velZ * fwdZ;
    const lateralSpeed = this.velX * rightX + this.velZ * rightZ;
    const speedMag = Math.hypot(this.velX, this.velZ);

    // Determine active drifting state
    const canDrift = speedMag > 5.2 && (driftHeld || Math.abs(lateralSpeed) > 3.8);
    this.isDrifting = canDrift && (Math.abs(steerInput) > 0.1 || Math.abs(lateralSpeed) > 2.6);

    // Turn rate scales with forward velocity and sharpens during drift
    const speedFactor = Math.min(1, speedMag / 5.5);
    const reverseSign = forwardSpeed < -0.5 ? -1 : 1;
    const driftTurnMult = this.isDrifting ? 1.32 : 1.0;
    this.heading += steerInput * stats.turnRate * driftTurnMult * speedFactor * reverseSign * dt;

    // Recompute basis after yaw
    const nFwdX = Math.sin(this.heading);
    const nFwdZ = Math.cos(this.heading);
    const nRightX = Math.cos(this.heading);
    const nRightZ = -Math.sin(this.heading);

    // Accelerate along facing direction
    const effectiveMax = stats.maxSpeed * (this.isBoosting ? stats.boostSpeedMult : 1);
    const effectiveAccel = stats.accel * (this.isBoosting ? 1.55 : 1);
    let nextFwd = forwardSpeed;

    if (throttle > 0) {
      nextFwd += throttle * effectiveAccel * dt;
    } else if (throttle < 0) {
      nextFwd += throttle * effectiveAccel * 0.85 * dt;
    } else {
      nextFwd = THREE.MathUtils.damp(nextFwd, 0, 2.4, dt);
    }

    if (this.isBoosting && nextFwd < effectiveMax * 0.85) {
      nextFwd += effectiveAccel * 0.7 * dt;
    }
    nextFwd = THREE.MathUtils.clamp(nextFwd, -effectiveMax * 0.45, effectiveMax);

    // Lateral tire grip (lower grip during handbrake drift creates satisfying power slides!)
    const lateralGrip = this.isDrifting ? stats.driftGrip * 0.34 : stats.driftGrip * 2.1;
    const nextLat = THREE.MathUtils.damp(lateralSpeed, 0, lateralGrip, dt);

    this.velX = nFwdX * nextFwd + nRightX * nextLat;
    this.velZ = nFwdZ * nextFwd + nRightZ * nextLat;

    this.posX += this.velX * dt;
    this.posZ += this.velZ * dt;

    // Boundary containment (cozy town basin)
    const maxBound = 43;
    if (Math.abs(this.posX) > maxBound) {
      this.posX = THREE.MathUtils.clamp(this.posX, -maxBound, maxBound);
      this.velX *= -0.3;
    }
    if (Math.abs(this.posZ) > maxBound) {
      this.posZ = THREE.MathUtils.clamp(this.posZ, -maxBound, maxBound);
      this.velZ *= -0.3;
    }

    // Resolve obstacle collisions
    const truckRadius = 1.65;
    for (let i = 0; i < this.obstacles.length; i++) {
      const obs = this.obstacles[i];
      const dx = this.posX - obs.x;
      const dz = this.posZ - obs.z;
      const minDist = truckRadius + obs.radius;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist && distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const nz = dz / dist;
        const push = minDist - dist;
        this.posX += nx * push;
        this.posZ += nz * push;

        const vn = this.velX * nx + this.velZ * nz;
        if (vn < 0) {
          const impact = -vn;
          this.velX -= 1.45 * vn * nx;
          this.velZ -= 1.45 * vn * nz;
          this.velX *= 0.72;
          this.velZ *= 0.72;

          if (impact > 4.2 && this.bumpCooldown <= 0) {
            this.bumpCooldown = 0.45;
            this.shakeIntensity = Math.min(0.85, impact * 0.065);
            this.hitstopTimer = 0.04;
            this.sound.playBump();

            if (this.driftPointsPending > 25 && !stats.reinforcedBumper) {
              this.spawnPop(this.posX, 2.2, this.posZ, 'BUMP! COMBO LOST', undefined, 'danger');
              this.resetDriftCombo();
            } else if (this.driftPointsPending > 25 && stats.reinforcedBumper) {
              this.spawnPop(this.posX, 2.2, this.posZ, 'BUMPER SAVED!', undefined, 'cyan');
            }
          }
        }
      }
    }

    // Plow Snow at blade world position
    const bladeDist = 2.35;
    const bladeX = this.posX + nFwdX * bladeDist;
    const bladeZ = this.posZ + nFwdZ * bladeDist;
    const { newlyCleared, snowMoved } = this.snowField.plowBlade(
      bladeX,
      bladeZ,
      nFwdX,
      nFwdZ,
      stats.bladeHalfWidth,
    );

    if (newlyCleared > 0) {
      const basePts = newlyCleared * 6;
      const coinGain = Math.max(1, Math.round(newlyCleared * 0.45 * stats.coinMultiplier));

      if (this.isDrifting || this.comboTimer > 0) {
        this.driftPointsPending += basePts;
        this.comboTimer = this.comboGrace;
      } else {
        this.score += basePts;
      }
      this.coins += coinGain;
      this.shiftCoinsEarned += coinGain;
      this.bestScore = Math.max(this.bestScore, this.score);

      // Spawn crunchy snow chunks flying out to the sides of the blade
      const chunkEmit = Math.min(6, Math.ceil(newlyCleared / 2));
      for (let c = 0; c < chunkEmit; c++) {
        const side = Math.random() > 0.5 ? 1 : -1;
        const offset = (Math.random() - 0.5) * stats.bladeHalfWidth * 1.6;
        this.spawnSnowChunk(
          bladeX + nRightX * offset,
          0.35,
          bladeZ + nRightZ * offset,
          nRightX * side * (3.5 + Math.random() * 4.5) + this.velX * 0.25,
          3.2 + Math.random() * 3.6,
          nRightZ * side * (3.5 + Math.random() * 4.5) + this.velZ * 0.25,
        );
      }
    }

    // Drift combo progression & cash-in
    if (this.isDrifting && speedMag > 5.5) {
      this.comboTimer = this.comboGrace;
      const prevMultInt = Math.floor(this.driftMultiplier);
      this.driftProgress += dt * stats.comboRate * (newlyCleared > 0 ? 1.45 : 0.75);
      this.driftMultiplier = Math.min(5, 1 + Math.floor(this.driftProgress * 2) * 0.5);
      const nextMultInt = Math.floor(this.driftMultiplier);
      if (nextMultInt > prevMultInt && nextMultInt >= 2) {
        this.sound.playComboStep(nextMultInt);
        this.spawnPop(
          this.posX,
          2.6,
          this.posZ,
          `DRIFT ×${nextMultInt}!`,
          undefined,
          'cyan',
        );
      }
      this.bestComboMultiplier = Math.max(this.bestComboMultiplier, this.driftMultiplier);

      // Rear tire powder plumes
      if (Math.random() < 0.75) {
        [-0.95, 0.95].forEach((sideOffset) => {
          const rx = this.posX - nFwdX * 1.2 + nRightX * sideOffset;
          const rz = this.posZ - nFwdZ * 1.2 + nRightZ * sideOffset;
          this.spawnPuff(
            rx,
            0.25,
            rz,
            -nFwdX * 1.8 + (Math.random() - 0.5) * 1.5,
            0.9 + Math.random() * 1.1,
            -nFwdZ * 1.8 + (Math.random() - 0.5) * 1.5,
            'drift',
          );
        });
      }
    } else if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.cashInDriftCombo();
      }
    }

    // Boost exhaust flames/sparks
    if (this.isBoosting && Math.random() < 0.85) {
      this.spawnPuff(
        this.posX - nFwdX * 2.1,
        0.55,
        this.posZ - nFwdZ * 2.1,
        -nFwdX * 5 + (Math.random() - 0.5) * 1.2,
        0.5 + Math.random() * 0.8,
        -nFwdZ * 5 + (Math.random() - 0.5) * 1.2,
        'boost',
      );
    }

    // Suspension roll/pitch, wheel spin, & audio feedback
    const targetRoll = THREE.MathUtils.clamp(-lateralSpeed * 0.032 - steerInput * 0.05, -0.18, 0.18);
    const targetPitch = THREE.MathUtils.clamp(-throttle * 0.035, -0.08, 0.08);
    this.bodyRoll = THREE.MathUtils.damp(this.bodyRoll, targetRoll, 10, dt);
    this.bodyPitch = THREE.MathUtils.damp(this.bodyPitch, targetPitch, 10, dt);
    this.wheelSpin += (forwardSpeed / 0.46) * dt;

    this.truck.root.position.set(this.posX, 0, this.posZ);
    this.truck.root.rotation.y = this.heading;
    this.truck.chassisGroup.rotation.z = this.bodyRoll;
    this.truck.chassisGroup.rotation.x = this.bodyPitch;
    this.truck.wheels.forEach((w) => {
      w.rotation.x = this.wheelSpin;
    });
    this.truck.setLightsIntensity(throttle < -0.1 || driftHeld, this.isBoosting);

    const speedNorm = Math.min(1, speedMag / stats.maxSpeed);
    const plowIntensity = Math.min(1, snowMoved * 0.28);
    const driftAudio = this.isDrifting ? Math.min(1, speedNorm * 1.1) : 0;
    this.sound.updateContinuous(true, speedNorm, plowIntensity, driftAudio, this.isBoosting);
  }

  private cashInDriftCombo(): void {
    if (this.driftPointsPending > 0 && this.driftMultiplier >= 1.5) {
      const payout = Math.round(this.driftPointsPending * this.driftMultiplier);
      const bonusCoins = Math.round((payout / 35) * computeTruckStats(this.upgrades).coinMultiplier);
      this.score += payout;
      this.coins += bonusCoins;
      this.shiftCoinsEarned += bonusCoins;
      this.bestScore = Math.max(this.bestScore, this.score);
      this.sound.playCashIn(this.driftMultiplier);
      this.spawnPop(
        this.posX,
        2.9,
        this.posZ,
        `+${payout} PTS`,
        `×${this.driftMultiplier.toFixed(1)} DRIFT · +${bonusCoins} COINS`,
        'gold',
      );
    } else if (this.driftPointsPending > 0) {
      this.score += this.driftPointsPending;
      this.bestScore = Math.max(this.bestScore, this.score);
    }
    this.resetDriftCombo();
  }

  private resetDriftCombo(): void {
    this.driftPointsPending = 0;
    this.driftMultiplier = 1;
    this.driftProgress = 0;
    this.comboTimer = 0;
  }

  private updateZoneMarkers(dt: number): void {
    const stats = computeTruckStats(this.upgrades);
    for (let i = 0; i < this.zoneVisuals.length; i++) {
      const zv = this.zoneVisuals[i];
      if (zv.zone.cleared) continue;

      zv.beaconBeam.rotation.y += dt * 2.2;
      zv.beaconBeam.position.y = 3.0 + Math.sin(this.elapsed * 3.2 + i) * 0.35;

      const dist = Math.hypot(this.posX - zv.zone.x, this.posZ - zv.zone.z);
      if (dist <= zv.zone.radius + stats.bladeHalfWidth * 0.4) {
        const speedBonus = Math.max(0.35, Math.hypot(this.velX, this.velZ) / 10);
        zv.zone.progress = Math.min(1, zv.zone.progress + dt * 0.72 * speedBonus);

        // Pulse ring gold as it fills
        const mat = zv.outerRing.material as THREE.MeshBasicMaterial;
        mat.color.setHex(0xfbbf24);

        if (zv.zone.progress >= 1) {
          zv.zone.cleared = true;
          zv.group.visible = false;
          const rewardCoins = Math.round(zv.zone.rewardCoins * stats.coinMultiplier);
          this.coins += rewardCoins;
          this.shiftCoinsEarned += rewardCoins;
          this.score += zv.zone.rewardScore;
          this.bestScore = Math.max(this.bestScore, this.score);
          this.sound.playZoneClear();
          this.shakeIntensity = Math.max(this.shakeIntensity, 0.25);

          for (let c = 0; c < 18; c++) {
            const ang = (c / 18) * Math.PI * 2;
            this.spawnSnowChunk(
              zv.zone.x,
              0.6,
              zv.zone.z,
              Math.cos(ang) * 5.5,
              5.5 + Math.random() * 2.5,
              Math.sin(ang) * 5.5,
            );
          }

          this.spawnPop(
            zv.zone.x,
            3.1,
            zv.zone.z,
            `${zv.zone.label} CLEARED!`,
            `+${zv.zone.rewardScore} PTS · +${rewardCoins} COINS`,
            'warm',
          );
          this.emitHud();
        }
      }
    }
  }

  public finishShiftNow(): void {
    const clearPct = this.snowField.getClearRatio() * 100;
    if (clearPct >= this.targetPercent) {
      this.cashInDriftCombo();
      this.completeShift(false);
    }
  }

  private finishShiftOrGameOver(): void {
    const clearPct = this.snowField.getClearRatio() * 100;
    if (clearPct >= this.targetPercent) {
      this.completeShift(false);
    } else {
      this.bestScore = Math.max(this.bestScore, this.score);
      this.bestShift = Math.max(this.bestShift, this.shift);
      saveRecords({
        bestScore: this.bestScore,
        bestShift: this.bestShift,
        paintId: this.paintId,
      });
      this.phase = 'game_over';
      this.emitHud();
    }
  }

  private completeShift(earlyFullClear: boolean): void {
    const timeBonus = Math.round(this.timeRemaining * 18) + (earlyFullClear ? 350 : 0);
    const coinBonus = 45 + this.shift * 20;
    this.score += timeBonus;
    this.coins += coinBonus;
    this.shiftCoinsEarned += coinBonus;
    this.bestScore = Math.max(this.bestScore, this.score);
    this.bestShift = Math.max(this.bestShift, this.shift);

    saveRecords({
      bestScore: this.bestScore,
      bestShift: this.bestShift,
      paintId: this.paintId,
    });

    this.sound.playShiftFanfare();
    this.phase = 'shift_complete';
    this.emitHud();
  }

  private updateCamera(dt: number): void {
    // Look ahead slightly along truck velocity
    const lookAheadX = this.posX + this.velX * 0.22;
    const lookAheadZ = this.posZ + this.velZ * 0.22;
    this.camTarget.x = THREE.MathUtils.damp(this.camTarget.x, lookAheadX, 6.2, dt);
    this.camTarget.z = THREE.MathUtils.damp(this.camTarget.z, lookAheadZ, 6.2, dt);

    let sx = 0;
    let sy = 0;
    if (this.shakeIntensity > 0.005) {
      sx = (Math.random() - 0.5) * this.shakeIntensity;
      sy = (Math.random() - 0.5) * this.shakeIntensity;
      this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 14, dt);
    } else {
      this.shakeIntensity = 0;
    }

    this.camera.position.set(
      this.camTarget.x + 36 + sx,
      33 + sy,
      this.camTarget.z + 36,
    );
    this.camera.lookAt(this.camTarget.x, 0.5, this.camTarget.z);

    // Keep tight directional shadow frustum centered near truck
    this.sunLight.position.set(this.camTarget.x + 28, 42, this.camTarget.z + 22);
    this.sunLight.target.position.set(this.camTarget.x, 0, this.camTarget.z);
  }

  private spawnSnowChunk(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
  ): void {
    const p = this.chunkPool[this.chunkCursor];
    this.chunkCursor = (this.chunkCursor + 1) % this.chunkPool.length;
    p.active = true;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.rot = Math.random() * Math.PI;
    p.vRot = (Math.random() - 0.5) * 10;
    p.scale = 0.75 + Math.random() * 0.7;
    p.life = 0;
    p.maxLife = 0.55 + Math.random() * 0.3;
  }

  private spawnPuff(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    kind: 'smoke' | 'drift' | 'boost',
  ): void {
    const p = this.puffPool[this.puffCursor];
    this.puffCursor = (this.puffCursor + 1) % this.puffPool.length;
    p.active = true;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.scale = kind === 'smoke' ? 0.65 : kind === 'boost' ? 0.58 : 0.75;
    p.life = 0;
    p.maxLife = kind === 'smoke' ? 2.4 : kind === 'boost' ? 0.35 : 0.52;
    p.kind = kind;
  }

  private updateAmbientSmoke(dt: number): void {
    this.smokeSpawnTimer += dt;
    if (this.smokeSpawnTimer >= 0.42) {
      this.smokeSpawnTimer = 0;
      for (let i = 0; i < this.smokeOrigins.length; i++) {
        if (Math.random() > 0.55) continue;
        const o = this.smokeOrigins[i];
        this.spawnPuff(
          o.x + (Math.random() - 0.5) * 0.25,
          o.y,
          o.z + (Math.random() - 0.5) * 0.25,
          0.4 + Math.random() * 0.35,
          1.25 + Math.random() * 0.4,
          -0.25,
          'smoke',
        );
      }
    }
  }

  private updateParticles(dt: number): void {
    let chunksDirty = false;
    for (let i = 0; i < this.chunkPool.length; i++) {
      const c = this.chunkPool[i];
      if (!c.active) continue;
      chunksDirty = true;
      c.life += dt;
      if (c.life >= c.maxLife) {
        c.active = false;
        _dummy.position.set(0, -10, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        this.chunkMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }

      c.vy -= 18 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.z += c.vz * dt;
      c.rot += c.vRot * dt;
      if (c.y < 0.12) {
        c.y = 0.12;
        c.vy *= -0.35;
        c.vx *= 0.7;
        c.vz *= 0.7;
      }

      const t = c.life / c.maxLife;
      const s = c.scale * (1 - t * 0.8);
      _dummy.position.set(c.x, c.y, c.z);
      _dummy.rotation.set(c.rot, c.rot * 0.7, 0);
      _dummy.scale.setScalar(Math.max(0.001, s));
      _dummy.updateMatrix();
      this.chunkMesh.setMatrixAt(i, _dummy.matrix);
    }
    if (chunksDirty) {
      this.chunkMesh.instanceMatrix.needsUpdate = true;
    }

    let puffsDirty = false;
    for (let i = 0; i < this.puffPool.length; i++) {
      const p = this.puffPool[i];
      if (!p.active) continue;
      puffsDirty = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _dummy.position.set(0, -10, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        this.puffMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const t = p.life / p.maxLife;
      const grow = p.kind === 'smoke' ? 1 + t * 1.4 : 1 - t * 0.75;
      const s = p.scale * grow * (1 - Math.pow(t, 3));

      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.setScalar(Math.max(0.001, s));
      _dummy.updateMatrix();
      this.puffMesh.setMatrixAt(i, _dummy.matrix);

      if (p.kind === 'boost') {
        _color.setHex(t < 0.45 ? 0xfbbf24 : 0x38bdf8);
      } else if (p.kind === 'drift') {
        _color.setHex(0xeef6ff);
      } else {
        _color.setHex(0xdbe4ef);
      }
      this.puffMesh.setColorAt(i, _color);
    }
    if (puffsDirty) {
      this.puffMesh.instanceMatrix.needsUpdate = true;
      if (this.puffMesh.instanceColor) this.puffMesh.instanceColor.needsUpdate = true;
    }
  }

  private updateSnowflakes(dt: number): void {
    const pos = this.snowFlakePositions;
    const count = pos.length / 3;
    for (let i = 0; i < count; i++) {
      const idx = i * 3;
      pos[idx] += Math.sin(this.elapsed * 0.7 + i) * 0.65 * dt;
      pos[idx + 1] -= (2.1 + (i % 4) * 0.45) * dt;
      pos[idx + 2] += 0.55 * dt;

      if (pos[idx + 1] < 0.2) {
        pos[idx + 1] = 24 + (i % 5);
        pos[idx] = this.camTarget.x + (Math.random() - 0.5) * 76;
        pos[idx + 2] = this.camTarget.z + (Math.random() - 0.5) * 76;
      }
    }
    this.snowFlakes.geometry.attributes.position.needsUpdate = true;
  }

  private spawnPop(
    wx: number,
    wy: number,
    wz: number,
    text: string,
    subtext: string | undefined,
    tone: FloatingPop['tone'],
  ): void {
    _vec3A.set(wx, wy, wz);
    _vec3A.project(this.camera);
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const screenX = (_vec3A.x * 0.5 + 0.5) * w;
    const screenY = (-_vec3A.y * 0.5 + 0.5) * h;

    this.callbacks.onFloatingPop({
      id: this.popIdCounter++,
      text,
      subtext,
      screenX,
      screenY,
      tone,
      createdAt: performance.now(),
    });
  }

  private emitHud(): void {
    const stats = computeTruckStats(this.upgrades);
    const speedKmh = Math.round(Math.hypot(this.velX, this.velZ) * 3.6);
    const nearGarage = Math.hypot(this.posX - GARAGE_POS.x, this.posZ - GARAGE_POS.y) <= 5.2;

    this.callbacks.onHudUpdate({
      phase: this.phase,
      shift: this.shift,
      score: this.score,
      bestScore: this.bestScore,
      bestShift: this.bestShift,
      coins: this.coins,
      shiftCoinsEarned: this.shiftCoinsEarned,
      clearPercent: Math.round(this.snowField.getClearRatio() * 100),
      targetPercent: this.targetPercent,
      timeRemaining: Math.ceil(this.timeRemaining),
      speedKmh,
      boostCharge: Math.round((this.boostCharge / stats.boostCapacity) * 100),
      isBoosting: this.isBoosting,
      isDrifting: this.isDrifting,
      driftMultiplier: this.driftMultiplier,
      driftPointsPending: this.driftPointsPending,
      comboTimerRatio: this.comboTimer > 0 ? this.comboTimer / this.comboGrace : 0,
      bestComboMultiplier: this.bestComboMultiplier,
      nearGarage,
      activeZones: this.activeZones.map((z) => ({ ...z })),
      upgrades: { ...this.upgrades },
      paintId: this.paintId,
      muted: this.sound.isMuted(),
      snowClearedCells: this.snowField.getClearedCount(),
    });
  }

  public dispose(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);

    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.sound.dispose();
    this.snowField.dispose();

    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material?.dispose();
        }
      }
    });

    this.renderer.dispose();
  }
}
