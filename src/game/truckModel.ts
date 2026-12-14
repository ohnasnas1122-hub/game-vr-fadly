import * as THREE from 'three';
import { PaintFinish } from './types';

export interface TruckRig {
  root: THREE.Group;
  chassisGroup: THREE.Group;
  cabMesh: THREE.Mesh;
  beaconGroup: THREE.Group;
  plowGroup: THREE.Group;
  bladeMesh: THREE.Mesh;
  bladeAccentMesh: THREE.Mesh;
  frontLeftSteer: THREE.Group;
  frontRightSteer: THREE.Group;
  wheels: THREE.Mesh[];
  brakeLights: THREE.MeshStandardMaterial;
  exhaustOrigin: THREE.Object3D;
  setPaint: (finish: PaintFinish) => void;
  setBladeHalfWidth: (halfWidth: number) => void;
  setLightsIntensity: (braking: boolean, boosting: boolean) => void;
}

export function createSnowplowTruck(
  shadowTexture: THREE.CanvasTexture,
  hazardTexture: THREE.CanvasTexture,
  initialPaint: PaintFinish,
): TruckRig {
  const root = new THREE.Group();
  const chassisGroup = new THREE.Group();
  root.add(chassisGroup);

  // Soft radial contact shadow directly beneath truck
  const shadowGeo = new THREE.PlaneGeometry(5.4, 6.8);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTexture,
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
  });
  const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
  shadowPlane.position.y = 0.03;
  root.add(shadowPlane);

  // Materials with calibrated roughness/metalness contrast
  const steelDarkMat = new THREE.MeshStandardMaterial({
    color: 0x263142,
    roughness: 0.45,
    metalness: 0.72,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xdbe5f0,
    roughness: 0.18,
    metalness: 0.92,
  });

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(initialPaint.hex),
    roughness: 0.28,
    metalness: 0.16,
    clearcoat: 0.78,
    clearcoatRoughness: 0.18,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(initialPaint.accentHex),
    roughness: 0.34,
    metalness: 0.45,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e354d,
    roughness: 0.08,
    metalness: 0.15,
    clearcoat: 1.0,
  });

  const oakMat = new THREE.MeshStandardMaterial({
    color: 0x8b5a3c,
    roughness: 0.82,
    metalness: 0.04,
  });

  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x1a1e24,
    roughness: 0.86,
    metalness: 0.06,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff6d6,
    emissive: 0xffdf85,
    emissiveIntensity: 1.6,
    roughness: 0.15,
  });

  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0xef4444,
    emissiveIntensity: 0.7,
    roughness: 0.2,
  });

  // 1. Heavy steel chassis frame rails + rear bumper
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.28, 3.9), steelDarkMat);
  frame.position.set(0, 0.56, -0.1);
  frame.castShadow = true;
  chassisGroup.add(frame);

  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.24, 0.24), chromeMat);
  rearBumper.position.set(0, 0.56, -2.06);
  rearBumper.castShadow = true;
  chassisGroup.add(rearBumper);

  // 2. Sculpted beveled cab silhouette (ExtrudeGeometry)
  const cabShape = new THREE.Shape();
  cabShape.moveTo(-0.85, 0);
  cabShape.lineTo(0.88, 0);
  cabShape.lineTo(0.95, 0.42);
  cabShape.lineTo(0.45, 0.56);
  cabShape.lineTo(0.28, 1.18);
  cabShape.lineTo(-0.78, 1.18);
  cabShape.lineTo(-0.85, 0.52);
  cabShape.closePath();

  const cabGeo = new THREE.ExtrudeGeometry(cabShape, {
    depth: 1.72,
    bevelEnabled: true,
    bevelThickness: 0.1,
    bevelSize: 0.08,
    bevelSegments: 3,
  });
  cabGeo.center();
  // Rotate so +Z is forward
  cabGeo.rotateY(-Math.PI / 2);

  const cabMesh = new THREE.Mesh(cabGeo, paintMat);
  cabMesh.position.set(0, 1.24, 0.65);
  cabMesh.castShadow = true;
  cabMesh.receiveShadow = true;
  chassisGroup.add(cabMesh);

  // Front grille
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.42, 0.12), chromeMat);
  grille.position.set(0, 0.96, 1.66);
  chassisGroup.add(grille);

  // 3. Recessed tinted cabin windshield & side glass
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.48, 0.14), glassMat);
  windshield.position.set(0, 1.44, 1.02);
  windshield.rotation.x = -0.24;
  chassisGroup.add(windshield);

  const sideWindows = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.42, 0.78), glassMat);
  sideWindows.position.set(0, 1.46, 0.46);
  chassisGroup.add(sideWindows);

  // 4. Rear wooden/steel cargo bed & salt-spreader hopper
  const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.18, 1.72), steelDarkMat);
  bedFloor.position.set(0, 0.78, -1.08);
  bedFloor.castShadow = true;
  chassisGroup.add(bedFloor);

  const leftRail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.46, 1.74), oakMat);
  leftRail.position.set(-0.92, 1.08, -1.08);
  leftRail.castShadow = true;
  chassisGroup.add(leftRail);

  const rightRail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.46, 1.74), oakMat);
  rightRail.position.set(0.92, 1.08, -1.08);
  rightRail.castShadow = true;
  chassisGroup.add(rightRail);

  const backGate = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.42, 0.14), oakMat);
  backGate.position.set(0, 1.06, -1.88);
  backGate.castShadow = true;
  chassisGroup.add(backGate);

  // Salt hopper cone inside rear bed
  const hopper = new THREE.Mesh(
    new THREE.CylinderGeometry(0.68, 0.38, 0.56, 8),
    accentMat,
  );
  hopper.position.set(0, 1.18, -1.08);
  hopper.castShadow = true;
  chassisGroup.add(hopper);

  // 5. Roof hazard amber beacon bar + rotating dome
  const beaconBar = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.1, 0.28), steelDarkMat);
  beaconBar.position.set(0, 1.94, 0.35);
  chassisGroup.add(beaconBar);

  const beaconGroup = new THREE.Group();
  beaconGroup.position.set(0, 2.08, 0.35);
  const beaconDome = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.17, 0.22, 12),
    new THREE.MeshStandardMaterial({
      color: 0xffb703,
      emissive: 0xff8800,
      emissiveIntensity: 1.8,
      roughness: 0.15,
    }),
  );
  beaconGroup.add(beaconDome);
  chassisGroup.add(beaconGroup);

  // 6. Chrome vertical exhaust stack & mirrors
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.28, 10), chromeMat);
  exhaust.position.set(-0.96, 1.48, -0.14);
  exhaust.castShadow = true;
  chassisGroup.add(exhaust);

  const exhaustOrigin = new THREE.Object3D();
  exhaustOrigin.position.set(-0.96, 2.15, -0.14);
  chassisGroup.add(exhaustOrigin);

  [-1, 1].forEach((side) => {
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.08), chromeMat);
    mirror.position.set(side * 1.06, 1.44, 0.94);
    chassisGroup.add(mirror);
  });

  // 7. Headlights & brake lamps
  [-0.58, 0.58].forEach((x) => {
    const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 12), headlightMat);
    hl.rotation.x = Math.PI / 2;
    hl.position.set(x, 0.96, 1.7);
    chassisGroup.add(hl);

    const bl = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.08), brakeLightMat);
    bl.position.set(x, 0.78, -2.02);
    chassisGroup.add(bl);
  });

  // 8. Four chunky winter tires with rim hubs (front two steer!)
  const wheelGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.36, 18);
  wheelGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.39, 10);
  hubGeo.rotateZ(Math.PI / 2);

  const wheels: THREE.Mesh[] = [];
  const createWheel = (x: number, z: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.46, z);
    const tire = new THREE.Mesh(wheelGeo, rubberMat);
    tire.castShadow = true;
    const hub = new THREE.Mesh(hubGeo, chromeMat);
    tire.add(hub);
    pivot.add(tire);
    chassisGroup.add(pivot);
    wheels.push(tire);
    return pivot;
  };

  const frontLeftSteer = createWheel(-0.98, 1.15);
  const frontRightSteer = createWheel(0.98, 1.15);
  createWheel(-0.98, -1.22);
  createWheel(0.98, -1.22);

  // 9. Articulated Front Snowplow Blade Assembly
  const plowGroup = new THREE.Group();
  plowGroup.position.set(0, 0.48, 2.15);
  chassisGroup.add(plowGroup);

  // Hydraulic arms
  [-0.52, 0.52].forEach((x) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.85), steelDarkMat);
    arm.position.set(x, 0.08, -0.35);
    arm.castShadow = true;
    plowGroup.add(arm);
  });

  // Curved steel plow blade (unit half-width = 1, scaled by bladeHalfWidth)
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0, -0.44);
  bladeShape.quadraticCurveTo(0.26, 0.0, 0.06, 0.46);
  bladeShape.lineTo(-0.08, 0.46);
  bladeShape.quadraticCurveTo(0.11, 0.0, -0.14, -0.44);
  bladeShape.closePath();

  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
    depth: 2.0,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  bladeGeo.center();
  bladeGeo.rotateY(Math.PI / 2);

  const bladeMat = new THREE.MeshStandardMaterial({
    map: hazardTexture,
    roughness: 0.34,
    metalness: 0.58,
  });

  const bladeMesh = new THREE.Mesh(bladeGeo, bladeMat);
  bladeMesh.position.set(0, 0.08, 0.14);
  bladeMesh.castShadow = true;
  bladeMesh.receiveShadow = true;
  plowGroup.add(bladeMesh);

  // Bright steel scraping cutting edge
  const edgeGeo = new THREE.BoxGeometry(2.04, 0.14, 0.1);
  const bladeAccentMesh = new THREE.Mesh(edgeGeo, chromeMat);
  bladeAccentMesh.position.set(0, -0.34, 0.18);
  plowGroup.add(bladeAccentMesh);

  const setPaint = (finish: PaintFinish) => {
    paintMat.color.set(finish.hex);
    accentMat.color.set(finish.accentHex);
  };

  const setBladeHalfWidth = (halfWidth: number) => {
    bladeMesh.scale.set(halfWidth, 1, 1);
    bladeAccentMesh.scale.set(halfWidth, 1, 1);
  };

  const setLightsIntensity = (braking: boolean, boosting: boolean) => {
    brakeLightMat.emissiveIntensity = braking ? 2.4 : 0.65;
    headlightMat.emissiveIntensity = boosting ? 2.8 : 1.55;
  };

  return {
    root,
    chassisGroup,
    cabMesh,
    beaconGroup,
    plowGroup,
    bladeMesh,
    bladeAccentMesh,
    frontLeftSteer,
    frontRightSteer,
    wheels,
    brakeLights: brakeLightMat,
    exhaustOrigin,
    setPaint,
    setBladeHalfWidth,
    setLightsIntensity,
  };
}
