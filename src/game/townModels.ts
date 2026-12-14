import * as THREE from 'three';
import {
  BuildingSpec,
  GARAGE_POS,
  isPointOnRoad,
  ObstacleCircle,
  ROAD_BOXES,
  TOWN_BUILDINGS,
  TOWN_HALF_SIZE,
} from './townLayout';

export interface TownBuildResult {
  group: THREE.Group;
  obstacles: ObstacleCircle[];
  smokeOrigins: THREE.Vector3[];
  garageRing: THREE.Mesh;
  zoneMarkers: Map<string, { group: THREE.Group; ring: THREE.Mesh }>;
}

function buildCompositeBuilding(
  spec: BuildingSpec,
  shadowTexture: THREE.CanvasTexture,
): { group: THREE.Group; smokePos: THREE.Vector3; radius: number } {
  const group = new THREE.Group();
  group.position.set(spec.x, 0, spec.z);
  group.rotation.y = spec.rotY;

  const { width: w, depth: d, height: h } = spec;

  // Grounded radial contact shadow
  const shadowGeo = new THREE.PlaneGeometry(w + 2.6, d + 2.6);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTexture,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.position.y = 0.025;
  group.add(shadow);

  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.88,
    metalness: 0.05,
  });

  const wallMat = new THREE.MeshStandardMaterial({
    color: spec.wallColor,
    roughness: 0.78,
    metalness: 0.03,
  });

  const timberMat = new THREE.MeshStandardMaterial({
    color: 0x4a3222,
    roughness: 0.84,
    metalness: 0.04,
  });

  const roofMat = new THREE.MeshStandardMaterial({
    color: spec.roofColor,
    roughness: 0.65,
    metalness: 0.08,
  });

  const snowCapMat = new THREE.MeshStandardMaterial({
    color: 0xf4f8ff,
    roughness: 0.55,
    metalness: 0.02,
  });

  const windowMat = new THREE.MeshStandardMaterial({
    color: 0xffd584,
    emissive: 0xffa73b,
    emissiveIntensity: 1.35,
    roughness: 0.2,
  });

  // 1. Stone foundation plinth
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.35, 0.55, d + 0.35), stoneMat);
  plinth.position.y = 0.275;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  // 2. Main timber/plaster body
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
  body.position.y = 0.55 + h / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // 3. Corner timber beams
  [-1, 1].forEach((sx) => {
    [-1, 1].forEach((sz) => {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.28, h + 0.1, 0.28), timberMat);
      beam.position.set(sx * (w / 2 - 0.06), 0.55 + h / 2, sz * (d / 2 - 0.06));
      group.add(beam);
    });
  });

  // 4. Steep pitched gable roof + overhanging snow cap (ExtrudeGeometry)
  const roofPeak = Math.min(w, d) * 0.42;
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-d / 2 - 0.55, 0);
  roofShape.lineTo(0, roofPeak);
  roofShape.lineTo(d / 2 + 0.55, 0);
  roofShape.lineTo(d / 2 + 0.3, -0.18);
  roofShape.lineTo(0, roofPeak - 0.26);
  roofShape.lineTo(-d / 2 - 0.3, -0.18);
  roofShape.closePath();

  const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
    depth: w + 0.9,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  roofGeo.center();
  roofGeo.rotateY(Math.PI / 2);

  const roofMesh = new THREE.Mesh(roofGeo, roofMat);
  roofMesh.position.y = 0.55 + h + roofPeak * 0.48;
  roofMesh.castShadow = true;
  roofMesh.receiveShadow = true;
  group.add(roofMesh);

  // Fluffy snow blanket on top of roof
  const snowRoofShape = new THREE.Shape();
  snowRoofShape.moveTo(-d / 2 - 0.48, 0.06);
  snowRoofShape.lineTo(0, roofPeak + 0.18);
  snowRoofShape.lineTo(d / 2 + 0.48, 0.06);
  snowRoofShape.lineTo(d / 2 + 0.44, -0.05);
  snowRoofShape.lineTo(0, roofPeak + 0.02);
  snowRoofShape.lineTo(-d / 2 - 0.44, -0.05);
  snowRoofShape.closePath();

  const snowRoofGeo = new THREE.ExtrudeGeometry(snowRoofShape, {
    depth: w + 0.84,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  snowRoofGeo.center();
  snowRoofGeo.rotateY(Math.PI / 2);
  const snowRoof = new THREE.Mesh(snowRoofGeo, snowCapMat);
  snowRoof.position.y = 0.55 + h + roofPeak * 0.54;
  snowRoof.castShadow = true;
  snowRoof.receiveShadow = true;
  group.add(snowRoof);

  // 5. Glowing warm windows on front and sides
  const winCount = Math.max(2, Math.floor(w / 2.6));
  for (let i = 0; i < winCount; i++) {
    const wx = -w / 2 + ((i + 0.5) * w) / winCount;
    const winFront = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.05, 0.12), windowMat);
    winFront.position.set(wx, 0.55 + h * 0.56, d / 2 + 0.04);
    group.add(winFront);

    const winBack = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.05, 0.12), windowMat);
    winBack.position.set(wx, 0.55 + h * 0.56, -d / 2 - 0.04);
    group.add(winBack);
  }

  // Front wooden door
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.85, 0.14), timberMat);
  door.position.set(0, 0.55 + 0.92, d / 2 + 0.05);
  group.add(door);

  // Optional cozy striped awning or garage bay door
  if (spec.awningColor) {
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.65, 0.18, 1.2),
      new THREE.MeshStandardMaterial({ color: spec.awningColor, roughness: 0.7 }),
    );
    awning.position.set(0, 2.75, d / 2 + 0.55);
    awning.rotation.x = 0.25;
    awning.castShadow = true;
    group.add(awning);
  }

  if (spec.isGarage) {
    const bayDoor = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 2.6, 0.16),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45, metalness: 0.35 }),
    );
    bayDoor.position.set(0, 1.85, d / 2 + 0.06);
    group.add(bayDoor);
  }

  // 6. Stone Chimney + world-space smoke origin
  const chimneyX = w * 0.28;
  const chimneyZ = -d * 0.18;
  const chimneyTopY = 0.55 + h + roofPeak + 1.05;
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.85, 2.2, 0.85), stoneMat);
  chimney.position.set(chimneyX, chimneyTopY - 0.9, chimneyZ);
  chimney.castShadow = true;
  group.add(chimney);

  // Optional Town Hall / Chapel Clocktower Spire
  if (spec.hasTower) {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(2.3, 3.6, 2.3), wallMat);
    tower.position.set(0, 0.55 + h + roofPeak + 1.2, 0);
    tower.castShadow = true;
    group.add(tower);

    const spire = new THREE.Mesh(new THREE.ConeGeometry(1.75, 2.8, 4), roofMat);
    spire.rotation.y = Math.PI / 4;
    spire.position.set(0, 0.55 + h + roofPeak + 4.3, 0);
    spire.castShadow = true;
    group.add(spire);

    const clockFace = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.14, 16), windowMat);
    clockFace.rotation.x = Math.PI / 2;
    clockFace.position.set(0, 0.55 + h + roofPeak + 1.9, 1.18);
    group.add(clockFace);
  }

  const localSmoke = new THREE.Vector3(chimneyX, chimneyTopY + 0.3, chimneyZ);
  localSmoke.applyAxisAngle(new THREE.Vector3(0, 1, 0), spec.rotY);
  localSmoke.add(new THREE.Vector3(spec.x, 0, spec.z));

  const radius = Math.max(w, d) * 0.54;
  return { group, smokePos: localSmoke, radius };
}

export function buildTownWorld(
  shadowTexture: THREE.CanvasTexture,
  asphaltBump: THREE.CanvasTexture,
  snowSparkleTex: THREE.CanvasTexture,
): TownBuildResult {
  const group = new THREE.Group();
  const obstacles: ObstacleCircle[] = [];
  const smokeOrigins: THREE.Vector3[] = [];
  const zoneMarkers = new Map<string, { group: THREE.Group; ring: THREE.Mesh }>();

  // 1. Extended Mountain Valley Base Terrain (240m x 240m, no floating box edges)
  const terrainGeo = new THREE.PlaneGeometry(240, 240, 48, 48);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const distFromTown = Math.max(Math.abs(x), Math.abs(z));
    if (distFromTown > TOWN_HALF_SIZE + 2) {
      const t = (distFromTown - (TOWN_HALF_SIZE + 2)) / 48;
      const hill =
        Math.pow(t, 1.45) * 14 +
        Math.sin(x * 0.09) * Math.cos(z * 0.08) * 2.2 * Math.min(1, t * 2);
      posAttr.setY(i, hill);
    }
  }
  terrainGeo.computeVertexNormals();

  const snowTerrainMat = new THREE.MeshStandardMaterial({
    map: snowSparkleTex,
    color: 0xebf3fc,
    roughness: 0.85,
    metalness: 0.02,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, snowTerrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // 2. Sculpted Snowy Alpine Mountain Peaks ringing the valley horizon
  const mountainMat = new THREE.MeshStandardMaterial({
    color: 0x7e94ad,
    roughness: 0.88,
    metalness: 0.05,
    flatShading: true,
  });
  const peakSnowMat = new THREE.MeshStandardMaterial({
    color: 0xf4f8ff,
    roughness: 0.72,
    metalness: 0.02,
    flatShading: true,
  });

  const peakCount = 26;
  for (let i = 0; i < peakCount; i++) {
    const angle = (i / peakCount) * Math.PI * 2 + (i % 2) * 0.08;
    const dist = 76 + (i % 3) * 14;
    const px = Math.cos(angle) * dist;
    const pz = Math.sin(angle) * dist;
    const height = 18 + (i % 4) * 7;
    const radius = 16 + (i % 3) * 4;

    const peakGroup = new THREE.Group();
    peakGroup.position.set(px, 1.5, pz);
    peakGroup.rotation.y = angle;

    const baseCone = new THREE.Mesh(new THREE.ConeGeometry(radius, height, 6), mountainMat);
    baseCone.position.y = height / 2;
    peakGroup.add(baseCone);

    const capCone = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.56, height * 0.55, 6), peakSnowMat);
    capCone.position.y = height * 0.73;
    peakGroup.add(capCone);

    group.add(peakGroup);
  }

  // 3. Clean Town Asphalt & Cobble Plaza Roads underneath the plowable snow
  const roadMat = new THREE.MeshStandardMaterial({
    color: 0x3b4656,
    bumpMap: asphaltBump,
    bumpScale: 0.035,
    roughness: 0.86,
    metalness: 0.06,
  });

  ROAD_BOXES.forEach((box, idx) => {
    const w = box.maxX - box.minX;
    const d = box.maxZ - box.minZ;
    const cx = (box.minX + box.maxX) / 2;
    const cz = (box.minZ + box.maxZ) / 2;
    const roadMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), roadMat);
    roadMesh.rotation.x = -Math.PI / 2;
    // Slight offset to eliminate coplanar Z-fighting
    roadMesh.position.set(cx, 0.02 + idx * 0.0005, cz);
    roadMesh.receiveShadow = true;
    group.add(roadMesh);
  });

  // Town Square decorative stone medallion in the center
  const plazaMedallion = new THREE.Mesh(
    new THREE.RingGeometry(4.2, 6.2, 24),
    new THREE.MeshStandardMaterial({ color: 0x5d6b7e, roughness: 0.78 }),
  );
  plazaMedallion.rotation.x = -Math.PI / 2;
  plazaMedallion.position.set(0, 0.032, 0);
  plazaMedallion.receiveShadow = true;
  group.add(plazaMedallion);

  // 4. Glowing Garage Upgrade Pad
  const garageRingMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.9,
    roughness: 0.3,
  });
  const garageRing = new THREE.Mesh(new THREE.RingGeometry(2.6, 3.2, 28), garageRingMat);
  garageRing.rotation.x = -Math.PI / 2;
  garageRing.position.set(GARAGE_POS.x, 0.055, GARAGE_POS.y);
  group.add(garageRing);

  // 5. Composite Alpine Buildings
  TOWN_BUILDINGS.forEach((spec) => {
    const { group: bGroup, smokePos, radius } = buildCompositeBuilding(spec, shadowTexture);
    group.add(bGroup);
    smokeOrigins.push(smokePos);
    obstacles.push({ x: spec.x, z: spec.z, radius, label: spec.label });
  });

  // 6. Instanced Multi-Tier Snow-Dusted Pine Groves (156 trees)
  const treePositions: Array<{ x: number; z: number; scale: number }> = [];

  // Deterministic pseudo-random generator for stable tree placement
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Town park corners + outer pine forest ring
  for (let attempt = 0; attempt < 950 && treePositions.length < 164; attempt++) {
    const rx = (rand() * 2 - 1) * 66;
    const rz = (rand() * 2 - 1) * 66;
    if (Math.abs(rx) < 42 && Math.abs(rz) < 42) {
      // Inside town: only place in non-road grassy pockets away from buildings
      if (isPointOnRoad(rx, rz)) continue;
      let tooClose = false;
      for (const b of TOWN_BUILDINGS) {
        if (Math.hypot(rx - b.x, rz - b.z) < Math.max(b.width, b.depth) * 0.72 + 2.2) {
          tooClose = true;
          break;
        }
      }
      // Keep away from road edges by 2.3m
      for (const road of ROAD_BOXES) {
        if (
          rx >= road.minX - 2.3 &&
          rx <= road.maxX + 2.3 &&
          rz >= road.minZ - 2.3 &&
          rz <= road.maxZ + 2.3
        ) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;
    }

    // Also keep trees spaced apart
    let overlapsTree = false;
    for (const tp of treePositions) {
      if (Math.hypot(rx - tp.x, rz - tp.z) < 3.4) {
        overlapsTree = true;
        break;
      }
    }
    if (overlapsTree) continue;

    treePositions.push({ x: rx, z: rz, scale: 0.85 + rand() * 0.38 });
  }

  const count = treePositions.length;
  const trunkGeo = new THREE.CylinderGeometry(0.24, 0.34, 1.4, 7);
  trunkGeo.translate(0, 0.7, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4f3524, roughness: 0.9 });

  const lowerConeGeo = new THREE.ConeGeometry(1.55, 2.8, 7);
  lowerConeGeo.translate(0, 2.35, 0);
  const pineMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82 });

  const upperConeGeo = new THREE.ConeGeometry(1.08, 2.2, 7);
  upperConeGeo.translate(0, 3.85, 0);

  const snowTopGeo = new THREE.ConeGeometry(0.68, 1.2, 7);
  snowTopGeo.translate(0, 4.45, 0);
  const treeSnowMat = new THREE.MeshStandardMaterial({ color: 0xf1f7ff, roughness: 0.6 });

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
  const lowerCones = new THREE.InstancedMesh(lowerConeGeo, pineMat, count);
  const upperCones = new THREE.InstancedMesh(upperConeGeo, pineMat, count);
  const snowTops = new THREE.InstancedMesh(snowTopGeo, treeSnowMat, count);

  trunks.castShadow = true;
  lowerCones.castShadow = true;
  lowerCones.receiveShadow = true;
  upperCones.castShadow = true;
  snowTops.castShadow = true;

  const dummy = new THREE.Object3D();
  const pineTint = new THREE.Color();

  treePositions.forEach((tp, idx) => {
    const distFromTown = Math.max(Math.abs(tp.x), Math.abs(tp.z));
    const groundY = distFromTown > TOWN_HALF_SIZE + 2 ? Math.pow((distFromTown - (TOWN_HALF_SIZE + 2)) / 48, 1.45) * 12 : 0;

    dummy.position.set(tp.x, groundY, tp.z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.setScalar(tp.scale);
    dummy.updateMatrix();

    trunks.setMatrixAt(idx, dummy.matrix);
    lowerCones.setMatrixAt(idx, dummy.matrix);
    upperCones.setMatrixAt(idx, dummy.matrix);
    snowTops.setMatrixAt(idx, dummy.matrix);

    // Subtle natural evergreen tint variation
    pineTint.setHSL(0.39 + (rand() - 0.5) * 0.04, 0.42, 0.24 + rand() * 0.09);
    lowerCones.setColorAt(idx, pineTint);
    upperCones.setColorAt(idx, pineTint);

    if (Math.abs(tp.x) < TOWN_HALF_SIZE && Math.abs(tp.z) < TOWN_HALF_SIZE) {
      obstacles.push({ x: tp.x, z: tp.z, radius: 1.15 * tp.scale, label: 'Pine Tree' });
    }
  });

  trunks.instanceMatrix.needsUpdate = true;
  lowerCones.instanceMatrix.needsUpdate = true;
  upperCones.instanceMatrix.needsUpdate = true;
  snowTops.instanceMatrix.needsUpdate = true;
  if (lowerCones.instanceColor) lowerCones.instanceColor.needsUpdate = true;
  if (upperCones.instanceColor) upperCones.instanceColor.needsUpdate = true;

  trunks.computeBoundingSphere();
  lowerCones.computeBoundingSphere();
  upperCones.computeBoundingSphere();
  snowTops.computeBoundingSphere();

  group.add(trunks, lowerCones, upperCones, snowTops);

  // 7. Cozy Warm Streetlamps at main intersections (strictly outside roadboxes)
  const lampCoords: Array<[number, number]> = [
    [-13.5, -13.5],
    [13.5, -13.5],
    [-13.5, 13.5],
    [13.5, 13.5],
    [-23.5, -23.5],
    [23.5, -23.5],
    [23.5, 23.5],
    [-23.5, 23.5],
  ];

  const postMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.75 });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xffe4a0,
    emissive: 0xffb74d,
    emissiveIntensity: 1.9,
    roughness: 0.2,
  });

  lampCoords.forEach(([lx, lz]) => {
    const lampGroup = new THREE.Group();
    lampGroup.position.set(lx, 0, lz);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.5, 8), postMat);
    base.position.y = 0.25;
    lampGroup.add(base);

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 3.6, 8), postMat);
    pole.position.y = 2.05;
    pole.castShadow = true;
    lampGroup.add(pole);

    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.18, 0.44, 6), bulbMat);
    lantern.position.y = 3.95;
    lampGroup.add(lantern);

    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.24, 6), postMat);
    cap.position.y = 4.26;
    lampGroup.add(cap);

    group.add(lampGroup);
    obstacles.push({ x: lx, z: lz, radius: 0.55, label: 'Streetlamp' });
  });

  // 8. Town Square Cozy Snowman Landmark (just outside central plaza traffic)
  const snowman = new THREE.Group();
  snowman.position.set(-8.5, 0, -8.5);
  const smSnowMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.72 });
  const smBottom = new THREE.Mesh(new THREE.SphereGeometry(0.72, 14, 12), smSnowMat);
  smBottom.position.y = 0.65;
  smBottom.castShadow = true;
  const smMid = new THREE.Mesh(new THREE.SphereGeometry(0.52, 14, 12), smSnowMat);
  smMid.position.y = 1.62;
  smMid.castShadow = true;
  const smHead = new THREE.Mesh(new THREE.SphereGeometry(0.36, 14, 12), smSnowMat);
  smHead.position.y = 2.34;
  smHead.castShadow = true;
  const smScarf = new THREE.Mesh(
    new THREE.TorusGeometry(0.36, 0.08, 8, 16),
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.8 }),
  );
  smScarf.rotation.x = Math.PI / 2;
  smScarf.position.y = 2.04;
  const smNose = new THREE.Mesh(
    new THREE.ConeGeometry(0.07, 0.34, 8),
    new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.6 }),
  );
  smNose.rotation.x = Math.PI / 2;
  smNose.position.set(0, 2.34, 0.42);
  snowman.add(smBottom, smMid, smHead, smScarf, smNose);
  group.add(snowman);
  obstacles.push({ x: -8.5, z: -8.5, radius: 0.85, label: 'Town Snowman' });

  return {
    group,
    obstacles,
    smokeOrigins,
    garageRing,
    zoneMarkers,
  };
}
