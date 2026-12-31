import * as THREE from 'three';
import { createHazardStripeTexture, createTrackTexture } from './textures.js';

export function createRCVehicle(scene) {
  const root = new THREE.Group();

  const yellowMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    roughness: 0.34,
    metalness: 0.14,
  });
  const amberDarkMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.38,
    metalness: 0.12,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.52,
    metalness: 0.38,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.2,
    metalness: 0.85,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xbae6fd,
    roughness: 0.08,
    metalness: 0.15,
    transparent: true,
    opacity: 0.72,
    clearcoat: 1.0,
  });
  const hazardTex = createHazardStripeTexture();
  const hazardMat = new THREE.MeshStandardMaterial({
    map: hazardTex,
    roughness: 0.48,
  });

  const trackTex = createTrackTexture();
  const trackMat = new THREE.MeshStandardMaterial({
    map: trackTex,
    roughness: 0.9,
    metalness: 0.05,
  });

  // Undercarriage & Rubber Tracks
  const chassisBase = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.34, 1.38), darkMetalMat);
  chassisBase.position.set(0, 0.38, 0);
  chassisBase.castShadow = true;
  chassisBase.receiveShadow = true;
  root.add(chassisBase);

  const trackWheels = [];
  [-0.78, 0.78].forEach((tz) => {
    const trackGroup = new THREE.Group();
    trackGroup.position.set(0, 0.29, tz);

    const trackBody = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.54, 0.42), trackMat);
    trackBody.castShadow = true;
    trackBody.receiveShadow = true;
    trackGroup.add(trackBody);

    // Rounded end caps so tracks look authentically curved
    [-1.12, 1.12].forEach((ex) => {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.42, 14), trackMat);
      cap.rotation.x = Math.PI / 2;
      cap.position.x = ex;
      cap.castShadow = true;
      trackGroup.add(cap);
    });

    // Yellow drive sprockets / rollers
    [-1.08, -0.54, 0, 0.54, 1.08].forEach((wx, i) => {
      const r = i === 0 || i === 4 ? 0.19 : 0.14;
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.46, 12), yellowMat);
      wheel.rotation.x = Math.PI / 2;
      wheel.position.x = wx;
      trackGroup.add(wheel);
      trackWheels.push(wheel);
    });

    root.add(trackGroup);
  });

  // Slew ring turntable
  const slewRing = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.74, 0.18, 20), darkMetalMat);
  slewRing.position.set(0, 0.62, 0);
  root.add(slewRing);

  // Rotating Upper Turret / Cab
  const turret = new THREE.Group();
  turret.position.set(0, 0.72, 0);
  root.add(turret);

  // Main engine deck
  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.48, 1.56), yellowMat);
  deck.position.set(-0.22, 0.26, 0);
  deck.castShadow = true;
  deck.receiveShadow = true;
  turret.add(deck);

  // Rounded counterweight with hazard stripes
  const counterweight = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.62, 1.58), hazardMat);
  counterweight.position.set(-1.18, 0.34, 0);
  counterweight.castShadow = true;
  turret.add(counterweight);

  // Engine hood hump + exhaust pipe
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.36, 1.02), amberDarkMat);
  hood.position.set(-0.56, 0.64, -0.18);
  hood.castShadow = true;
  turret.add(hood);

  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.46, 10), darkMetalMat);
  exhaust.position.set(-0.82, 0.96, -0.45);
  turret.add(exhaust);

  // Cute operator cab on left side (+Z)
  const cabFloor = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.96, 0.76), yellowMat);
  cabFloor.position.set(0.24, 0.88, 0.34);
  cabFloor.castShadow = true;
  turret.add(cabFloor);

  const cabWindowFront = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.64, 0.62), glassMat);
  cabWindowFront.position.set(0.79, 0.94, 0.34);
  turret.add(cabWindowFront);

  const cabWindowSide = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.56, 0.8), glassMat);
  cabWindowSide.position.set(0.26, 0.96, 0.34);
  turret.add(cabWindowSide);

  const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.12, 0.88), amberDarkMat);
  cabRoof.position.set(0.24, 1.4, 0.34);
  cabRoof.castShadow = true;
  turret.add(cabRoof);

  // Cute orange beacon light on top of cab
  const beaconBase = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.08, 12), darkMetalMat);
  beaconBase.position.set(0.2, 1.49, 0.34);
  turret.add(beaconBase);

  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0xf97316,
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), beaconMat);
  beacon.position.set(0.2, 1.58, 0.34);
  turret.add(beacon);

  // Working front LED headlights
  const hlMat = new THREE.MeshStandardMaterial({
    color: 0xfffbeb,
    emissive: 0xfef08a,
    emissiveIntensity: 0.85,
  });
  [-0.45, 0.45].forEach((hz) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.18), hlMat);
    hl.position.set(0.85, 0.34, hz);
    turret.add(hl);
  });

  // ------------------------------------------------------------------
  // 1) EXCAVATOR RIG (Boom -> Stick/Arm -> Curling Bucket with sand)
  // ------------------------------------------------------------------
  const excavatorRig = new THREE.Group();
  turret.add(excavatorRig);

  const boomPivot = new THREE.Group();
  boomPivot.position.set(0.58, 0.56, -0.2);
  excavatorRig.add(boomPivot);

  // Main boom beam
  const boomBeam = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.32, 0.28), yellowMat);
  boomBeam.position.set(1.2, 0.04, 0);
  boomBeam.castShadow = true;
  boomPivot.add(boomBeam);

  // Boom pivot hinge cap
  const hingeGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.34, 14);
  hingeGeo.rotateX(Math.PI / 2);
  const boomCap = new THREE.Mesh(hingeGeo, darkMetalMat);
  boomPivot.add(boomCap);

  // Decorative hydraulic piston on boom
  const pistonBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 1.15, 10), darkMetalMat);
  pistonBarrel.rotation.z = Math.PI / 2 - 0.22;
  pistonBarrel.position.set(0.75, 0.32, 0);
  boomPivot.add(pistonBarrel);
  const pistonRod = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.9, 10), chromeMat);
  pistonRod.rotation.z = Math.PI / 2 - 0.22;
  pistonRod.position.set(1.45, 0.18, 0);
  boomPivot.add(pistonRod);

  // Stick (forearm)
  const stickPivot = new THREE.Group();
  stickPivot.position.set(2.42, 0.04, 0);
  boomPivot.add(stickPivot);

  const stickCap = new THREE.Mesh(hingeGeo, darkMetalMat);
  stickCap.scale.setScalar(0.82);
  stickPivot.add(stickCap);

  const stickBeam = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.24, 0.22), amberDarkMat);
  stickBeam.position.set(0.95, 0, 0);
  stickBeam.castShadow = true;
  stickPivot.add(stickBeam);

  // Stick top hydraulic cylinder
  const stickPiston = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.88, 10), darkMetalMat);
  stickPiston.rotation.z = Math.PI / 2;
  stickPiston.position.set(0.68, 0.21, 0);
  stickPivot.add(stickPiston);

  // Bucket
  const bucketPivot = new THREE.Group();
  bucketPivot.position.set(1.88, 0, 0);
  stickPivot.add(bucketPivot);

  const bucketGroup = new THREE.Group();
  bucketPivot.add(bucketGroup);

  const bucketMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.44,
    metalness: 0.45,
  });

  const bucketBack = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.1, 0.68), bucketMat);
  bucketBack.position.set(0.26, -0.06, 0);
  bucketBack.castShadow = true;
  bucketGroup.add(bucketBack);

  const bucketFloor = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.1, 0.68), bucketMat);
  bucketFloor.position.set(0.45, -0.42, 0);
  bucketFloor.rotation.z = -0.35;
  bucketFloor.castShadow = true;
  bucketGroup.add(bucketFloor);

  const bucketCurve = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.46, 0.68), bucketMat);
  bucketCurve.position.set(0.08, -0.24, 0);
  bucketCurve.rotation.z = 0.24;
  bucketCurve.castShadow = true;
  bucketGroup.add(bucketCurve);

  [-0.31, 0.31].forEach((sz) => {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.42, 0.06), bucketMat);
    side.position.set(0.32, -0.26, sz);
    bucketGroup.add(side);
  });

  // Cute chunky digging teeth
  [-0.22, -0.075, 0.075, 0.22].forEach((tz) => {
    const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.2, 6), yellowMat);
    tooth.rotation.z = -Math.PI / 2 - 0.32;
    tooth.position.set(0.79, -0.48, tz);
    bucketGroup.add(tooth);
  });

  // Sand mound inside bucket (scales with sandFill 0..1)
  const bucketSand = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0xf6cf7c, roughness: 0.94 })
  );
  bucketSand.scale.set(1.0, 0.72, 0.92);
  bucketSand.position.set(0.38, -0.2, 0);
  bucketSand.visible = false;
  bucketGroup.add(bucketSand);

  // Anchor where scooped toy sits inside bucket
  const bucketHoldAnchor = new THREE.Object3D();
  bucketHoldAnchor.position.set(0.42, -0.22, 0);
  bucketGroup.add(bucketHoldAnchor);

  // Exact world-space tip probe for digging & splashing
  const bucketTip = new THREE.Object3D();
  bucketTip.position.set(0.68, -0.46, 0);
  bucketGroup.add(bucketTip);

  // ------------------------------------------------------------------
  // 2) CRANE RIG (Tall lattice boom + swaying cable + grapple claw)
  // ------------------------------------------------------------------
  const craneRig = new THREE.Group();
  craneRig.visible = false;
  turret.add(craneRig);

  const craneBoomPivot = new THREE.Group();
  craneBoomPivot.position.set(0.45, 0.56, -0.18);
  craneRig.add(craneBoomPivot);

  const craneLen = 4.95;
  const craneRails = [
    [-0.14, 0.14],
    [0.14, 0.14],
    [-0.14, -0.14],
    [0.14, -0.14],
  ];
  craneRails.forEach(([ry, rz]) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(craneLen, 0.075, 0.075), yellowMat);
    rail.position.set(craneLen / 2, ry, rz);
    rail.castShadow = true;
    craneBoomPivot.add(rail);
  });

  // Cross braces along lattice boom
  for (let i = 0; i < 8; i++) {
    const bx = 0.32 + i * 0.58;
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.36, 0.32), amberDarkMat);
    strut.position.set(bx, 0, 0);
    strut.rotation.z = i % 2 === 0 ? 0.55 : -0.55;
    craneBoomPivot.add(strut);
  }

  // Pulley head at tip
  const pulley = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.22, 0.12, 16),
    darkMetalMat
  );
  pulley.rotation.x = Math.PI / 2;
  pulley.position.set(craneLen, 0, 0);
  craneBoomPivot.add(pulley);

  // Hanging cable pivot (kept vertical in world space + gentle sway!)
  const cablePivot = new THREE.Group();
  cablePivot.position.set(craneLen, -0.05, 0);
  craneBoomPivot.add(cablePivot);

  const cableLine = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.025, 1, 8),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.7 })
  );
  cableLine.position.y = -0.5;
  cablePivot.add(cableLine);

  const clawGroup = new THREE.Group();
  clawGroup.position.y = -1.0;
  cablePivot.add(clawGroup);

  const hookBlock = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.28), hazardMat);
  hookBlock.castShadow = true;
  clawGroup.add(hookBlock);

  const clawLeftPivot = new THREE.Group();
  clawLeftPivot.position.set(-0.1, -0.1, 0);
  clawGroup.add(clawLeftPivot);
  const clawLeftArm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 0.14), amberDarkMat);
  clawLeftArm.position.set(-0.12, -0.2, 0);
  clawLeftArm.rotation.z = -0.35;
  clawLeftArm.castShadow = true;
  clawLeftPivot.add(clawLeftArm);

  const clawRightPivot = new THREE.Group();
  clawRightPivot.position.set(0.1, -0.1, 0);
  clawGroup.add(clawRightPivot);
  const clawRightArm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 0.14), amberDarkMat);
  clawRightArm.position.set(0.12, -0.2, 0);
  clawRightArm.rotation.z = 0.35;
  clawRightArm.castShadow = true;
  clawRightPivot.add(clawRightArm);

  const clawHoldAnchor = new THREE.Object3D();
  clawHoldAnchor.position.set(0, -0.38, 0);
  clawGroup.add(clawHoldAnchor);

  scene.add(root);

  const tempWorld = new THREE.Vector3();
  const tempPulley = new THREE.Vector3();
  root.rotation.order = 'YXZ';

  return {
    root,
    turret,
    trackTex,
    trackWheels,
    beaconMat,
    excavatorRig,
    craneRig,
    bucketSand,
    bucketHoldAnchor,
    bucketTip,
    clawHoldAnchor,
    // State
    mode: 'excavator', // 'excavator' | 'crane'
    x: -1.8,
    z: 1.5,
    heading: -0.28,
    pitch: 0,
    roll: 0,
    velForward: 0,
    velTurn: 0,
    turretAngle: 0,
    turretVel: 0,
    suspensionY: 0,
    suspensionVel: 0,
    boomAngle: 0.72,
    stickAngle: -1.08,
    bucketAngle: 0.25,
    craneBoomAngle: 0.92,
    cableLength: 2.4,
    clawOpen: 0.55,
    swayZ: 0,
    swayX: 0,
    swayVelZ: 0,
    swayVelX: 0,
    sandFill: 0,

    setMode(nextMode) {
      this.mode = nextMode;
      excavatorRig.visible = nextMode === 'excavator';
      craneRig.visible = nextMode === 'crane';
    },

    getHoldAnchor() {
      return this.mode === 'excavator' ? bucketHoldAnchor : clawHoldAnchor;
    },

    getToolWorldPos(out = tempWorld) {
      if (this.mode === 'excavator') {
        bucketTip.getWorldPosition(out);
      } else {
        clawHoldAnchor.getWorldPosition(out);
      }
      return out;
    },

    getPulleyWorldPos(out = tempPulley) {
      cablePivot.getWorldPosition(out);
      return out;
    },

    kickSuspension(impulse = -0.35) {
      this.suspensionVel += impulse;
    },

    setSandFill(amount) {
      this.sandFill = Math.max(0, Math.min(1, amount));
      if (this.sandFill <= 0.04) {
        bucketSand.visible = false;
      } else {
        bucketSand.visible = true;
        bucketSand.scale.set(
          0.7 + this.sandFill * 0.45,
          0.35 + this.sandFill * 0.55,
          0.72 + this.sandFill * 0.28
        );
      }
    },

    applyTransforms(elapsed, groundY) {
      root.position.set(this.x, groundY + this.suspensionY, this.z);
      root.rotation.set(this.roll, this.heading, this.pitch);
      turret.rotation.y = this.turretAngle;

      // Beacon flash
      const flash = 0.45 + 0.55 * Math.pow(Math.sin(elapsed * 6.5) * 0.5 + 0.5, 2);
      beaconMat.emissiveIntensity = flash * 1.35;

      // Excavator joint rotations
      boomPivot.rotation.z = this.boomAngle;
      stickPivot.rotation.z = this.stickAngle;
      bucketPivot.rotation.z = this.bucketAngle;

      // Crane joint rotations & counter-leveled swaying cable
      craneBoomPivot.rotation.z = this.craneBoomAngle;
      cablePivot.rotation.z = -this.craneBoomAngle - this.pitch + this.swayZ;
      cablePivot.rotation.x = -this.roll + this.swayX;

      cableLine.scale.y = this.cableLength;
      cableLine.position.y = -this.cableLength / 2;
      clawGroup.position.y = -this.cableLength;

      const jaw = 0.08 + this.clawOpen * 0.62;
      clawLeftPivot.rotation.z = -jaw;
      clawRightPivot.rotation.z = jaw;
    },
  };
}
