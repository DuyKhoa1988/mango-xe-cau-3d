import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createHazardStripeTexture, createTrackTexture } from './textures.js';

const Z_AXIS = new THREE.Vector3(0, 0, 1);

export function createRCVehicle(scene, { envMap = null } = {}) {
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

  // Procedural fallback chassis (hidden once excavator_3d_model.glb finishes loading)
  const proceduralChassis = new THREE.Group();
  root.add(proceduralChassis);

  // Undercarriage & Rubber Tracks
  const chassisBase = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.34, 1.38), darkMetalMat);
  chassisBase.position.set(0, 0.38, 0);
  chassisBase.castShadow = true;
  chassisBase.receiveShadow = true;
  proceduralChassis.add(chassisBase);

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

    proceduralChassis.add(trackGroup);
  });

  // Slew ring turntable
  const slewRing = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.74, 0.18, 20), darkMetalMat);
  slewRing.position.set(0, 0.62, 0);
  proceduralChassis.add(slewRing);

  // Rotating Upper Turret / Cab
  const turret = new THREE.Group();
  turret.position.set(0, 0.72, 0);
  root.add(turret);

  const proceduralCab = new THREE.Group();
  turret.add(proceduralCab);

  // Main engine deck
  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.48, 1.56), yellowMat);
  deck.position.set(-0.22, 0.26, 0);
  deck.castShadow = true;
  deck.receiveShadow = true;
  proceduralCab.add(deck);

  // Rounded counterweight with hazard stripes
  const counterweight = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.62, 1.58), hazardMat);
  counterweight.position.set(-1.18, 0.34, 0);
  counterweight.castShadow = true;
  proceduralCab.add(counterweight);

  // Engine hood hump + exhaust pipe
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.36, 1.02), amberDarkMat);
  hood.position.set(-0.56, 0.64, -0.18);
  hood.castShadow = true;
  proceduralCab.add(hood);

  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.46, 10), darkMetalMat);
  exhaust.position.set(-0.82, 0.96, -0.45);
  proceduralCab.add(exhaust);

  // Cute operator cab on left side (+Z)
  const cabFloor = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.96, 0.76), yellowMat);
  cabFloor.position.set(0.24, 0.88, 0.34);
  cabFloor.castShadow = true;
  proceduralCab.add(cabFloor);

  const cabWindowFront = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.64, 0.62), glassMat);
  cabWindowFront.position.set(0.79, 0.94, 0.34);
  proceduralCab.add(cabWindowFront);

  const cabWindowSide = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.56, 0.8), glassMat);
  cabWindowSide.position.set(0.26, 0.96, 0.34);
  proceduralCab.add(cabWindowSide);

  const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.12, 0.88), amberDarkMat);
  cabRoof.position.set(0.24, 1.4, 0.34);
  cabRoof.castShadow = true;
  proceduralCab.add(cabRoof);

  // Cute orange beacon light on top of cab
  const beaconBase = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.08, 12), darkMetalMat);
  beaconBase.position.set(0.2, 1.49, 0.34);
  proceduralCab.add(beaconBase);

  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0xf97316,
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), beaconMat);
  beacon.position.set(0.2, 1.58, 0.34);
  proceduralCab.add(beacon);

  // Working front LED headlights
  const hlMat = new THREE.MeshStandardMaterial({
    color: 0xfffbeb,
    emissive: 0xfef08a,
    emissiveIntensity: 0.85,
  });
  [-0.45, 0.45].forEach((hz) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.18), hlMat);
    hl.position.set(0.85, 0.34, hz);
    proceduralCab.add(hl);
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
  const tempVecA = new THREE.Vector3();
  const tempQuat = new THREE.Quaternion();
  root.rotation.order = 'YXZ';

  // ------------------------------------------------------------------
  // 3) REALISTIC 3D EXCAVATOR GLB (excavator_3d_model.glb)
  //    Replaces procedural chassis/cab/excavator arm once loaded, while
  //    reusing the detailed GLB undercarriage+cab in Crane mode too!
  // ------------------------------------------------------------------
  const GLB_SCALE = 0.54;
  let glb = null;

  const wrapDeltaAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

  const vehicleObj = {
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
    glbLoaded: false,

    setMode(nextMode) {
      this.mode = nextMode;
      if (glb) {
        excavatorRig.visible = false;
        craneRig.visible = nextMode === 'crane';
        const armScale = nextMode === 'excavator' ? 1 : 0.0001;
        if (glb.boom) glb.boom.scale.setScalar(armScale);
        if (glb.boomCylBase) glb.boomCylBase.scale.setScalar(armScale);
      } else {
        excavatorRig.visible = nextMode === 'excavator';
        craneRig.visible = nextMode === 'crane';
      }
    },

    getHoldAnchor() {
      if (this.mode === 'excavator') {
        return glb ? glb.bucketHoldAnchor : bucketHoldAnchor;
      }
      return clawHoldAnchor;
    },

    getToolWorldPos(out = tempWorld) {
      if (this.mode === 'excavator') {
        const tip = glb ? glb.bucketTip : bucketTip;
        tip.getWorldPosition(out);
      } else {
        clawHoldAnchor.getWorldPosition(out);
      }
      return out;
    },

    getPulleyWorldPos(out = tempPulley) {
      cablePivot.getWorldPosition(out);
      return out;
    },

    setCabinView(active) {
      if (glb && glb.glassMats) {
        for (const m of glb.glassMats) {
          m.opacity = active ? 0.12 : 0.5;
        }
      }
      glassMat.opacity = active ? 0.16 : 0.72;
    },

    getCabinCameraVectors(eyeOut, lookOut, yawOffset = 0, pitchOffset = 0) {
      const isCrane = this.mode === 'crane';
      const baseYaw = isCrane ? 0.12 : 0.04;
      const basePitch = isCrane ? -0.05 : -0.22;
      const lookYaw = THREE.MathUtils.clamp(baseYaw - yawOffset, -0.85, 0.85);
      const lookPitch = THREE.MathUtils.clamp(basePitch - pitchOffset * 0.7, -0.72, 0.42);
      const dist = 5.5;
      const dx = Math.cos(lookPitch) * Math.cos(lookYaw) * dist;
      const dy = Math.sin(lookPitch) * dist;
      const dz = Math.cos(lookPitch) * Math.sin(lookYaw) * dist;

      if (glb && glb.cabinEyeAnchor && glb.turret) {
        glb.turret.updateWorldMatrix(true, false);
        glb.cabinEyeAnchor.getWorldPosition(eyeOut);
        // Aim forward from operator seat in turret local space (scaled by GLB_SCALE)
        const inv = 1 / GLB_SCALE;
        lookOut
          .copy(glb.cabinEyeAnchor.position)
          .add(tempVecA.set(dx * inv, dy * inv, dz * inv));
        glb.turret.localToWorld(lookOut);
      } else {
        turret.updateWorldMatrix(true, false);
        eyeOut.set(0.32, 1.05, 0.34);
        turret.localToWorld(eyeOut);
        lookOut.set(0.32 + dx, 1.05 + dy, 0.34 + dz);
        turret.localToWorld(lookOut);
      }
    },

    kickSuspension(impulse = -0.35) {
      this.suspensionVel += impulse;
    },

    scrollTracks(delta) {
      trackTex.offset.y -= delta * 0.35;
      if (glb && glb.trackMaps) {
        for (const tex of glb.trackMaps) {
          tex.offset.y -= delta * 0.68;
        }
      }
      for (const w of trackWheels) {
        w.rotation.z -= delta * 1.65;
      }
    },

    setSandFill(amount) {
      this.sandFill = Math.max(0, Math.min(1, amount));
      const targets = glb ? [bucketSand, glb.bucketSand] : [bucketSand];
      for (const sandMesh of targets) {
        if (this.sandFill <= 0.04) {
          sandMesh.visible = false;
        } else {
          sandMesh.visible = true;
          sandMesh.scale.set(
            0.7 + this.sandFill * 0.45,
            0.35 + this.sandFill * 0.55,
            0.72 + this.sandFill * 0.28
          );
        }
      }
    },

    applyTransforms(elapsed, groundY) {
      root.position.set(this.x, groundY + this.suspensionY, this.z);
      root.rotation.set(this.roll, this.heading, this.pitch);
      turret.rotation.y = this.turretAngle;

      // Beacon flash
      const flash = 0.45 + 0.55 * Math.pow(Math.sin(elapsed * 6.5) * 0.5 + 0.5, 2);
      beaconMat.emissiveIntensity = flash * 1.35;

      // Procedural Excavator joint rotations (fallback while GLB loads)
      boomPivot.rotation.z = this.boomAngle;
      stickPivot.rotation.z = this.stickAngle;
      bucketPivot.rotation.z = this.bucketAngle;

      // Rigged 3D GLB Excavator bone articulation
      if (glb) {
        if (glb.turret) {
          glb.turret.rotation.y = this.turretAngle;
        }
        if (this.mode === 'excavator' && glb.boom && glb.stick && glb.bucketPivot) {
          const dBoom = (this.boomAngle - 0.72) + 0.02;
          const dStick = (this.stickAngle - (-1.08)) + 0.62;
          // GLB bucket teeth curl inward toward cab, so negate bucketAngle delta
          const dBucket = -(this.bucketAngle - 0.25) + 0.35;

          glb.boom.quaternion
            .copy(glb.boomRestQ)
            .multiply(tempQuat.setFromAxisAngle(Z_AXIS, dBoom));
          glb.stick.quaternion
            .copy(glb.stickRestQ)
            .multiply(tempQuat.setFromAxisAngle(Z_AXIS, dStick));
          glb.bucketPivot.quaternion
            .copy(glb.bucketPivotRestQ)
            .multiply(tempQuat.setFromAxisAngle(Z_AXIS, dBucket));

          // Keep hydraulic cylinders telescopically aimed using fast 2D trig (no matrix traversal)
          if (glb.boomCylBase && glb.boomCylRod) {
            const cb = Math.cos(dBoom);
            const sb = Math.sin(dBoom);
            const rodX = glb.boom.position.x + glb.boomRodRelX * cb - glb.boomRodRelY * sb;
            const rodY = glb.boom.position.y + glb.boomRodRelX * sb + glb.boomRodRelY * cb;
            const boomCylNow = Math.atan2(
              rodY - glb.boomCylBase.position.y,
              rodX - glb.boomCylBase.position.x
            );
            const boomCylDelta = wrapDeltaAngle(boomCylNow - glb.boomCylRestAngle);
            glb.boomCylBase.quaternion
              .copy(glb.boomCylBaseRestQ)
              .multiply(tempQuat.setFromAxisAngle(Z_AXIS, boomCylDelta));
            glb.boomCylRod.quaternion
              .copy(glb.boomCylRodRestQ)
              .multiply(tempQuat.setFromAxisAngle(Z_AXIS, boomCylDelta - dBoom));
          }

          if (glb.stickCylBase && glb.stickCylRod) {
            const cs = Math.cos(dStick);
            const ss = Math.sin(dStick);
            const rodX = glb.stick.position.x + glb.stickRodRelX * cs - glb.stickRodRelY * ss;
            const rodY = glb.stick.position.y + glb.stickRodRelX * ss + glb.stickRodRelY * cs;
            const stickCylNow = Math.atan2(
              rodY - glb.stickCylBase.position.y,
              rodX - glb.stickCylBase.position.x
            );
            const stickCylDelta = wrapDeltaAngle(stickCylNow - glb.stickCylRestAngle);
            glb.stickCylBase.quaternion
              .copy(glb.stickCylBaseRestQ)
              .multiply(tempQuat.setFromAxisAngle(Z_AXIS, stickCylDelta));
            glb.stickCylRod.quaternion
              .copy(glb.stickCylRodRestQ)
              .multiply(tempQuat.setFromAxisAngle(Z_AXIS, stickCylDelta - dStick));
          }
        }
      }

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

  // Load the rigged 3D GLB excavator model asynchronously
  const gltfLoader = new GLTFLoader();
  gltfLoader.load(
    './excavator_3d_model.glb',
    (gltf) => {
      const glbRoot = new THREE.Group();
      glbRoot.scale.setScalar(GLB_SCALE);
      // Center up_body_03 turret pivot (-0.917, 0, 0) right over vehicle root (0, 0, 0)
      glbRoot.position.set(0.917 * GLB_SCALE, 0, 0);
      glbRoot.add(gltf.scene);
      root.add(glbRoot);

      const bones = {};
      const trackMapsSet = new Set();
      const glassMatsSet = new Set();
      gltf.scene.traverse((obj) => {
        if (obj.isMesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
          // Prevent SkinnedMesh frustum culling when turret/arm swings outside bind-pose sphere
          obj.frustumCulled = false;
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const mat of mats) {
            if (!mat) continue;
            if (envMap && 'envMap' in mat) {
              mat.envMap = envMap;
              mat.envMapIntensity = 0.72;
            }
            if (mat.name === 'Excavator_Glass') {
              glassMatsSet.add(mat);
            }
            if (mat.name === 'Excavator_03') {
              for (const tex of [mat.map, mat.normalMap, mat.roughnessMap, mat.metalnessMap, mat.aoMap]) {
                if (tex) {
                  tex.wrapS = THREE.RepeatWrapping;
                  tex.wrapT = THREE.RepeatWrapping;
                  trackMapsSet.add(tex);
                }
              }
            }
            mat.needsUpdate = true;
          }
        }
        if (obj.name) {
          bones[obj.name] = obj;
          // Register GLB drive sprockets & track rollers so they spin while driving
          if (
            (obj.name.startsWith('chilun_') || obj.name.startsWith('tyre_')) &&
            !obj.name.includes('_end_')
          ) {
            trackWheels.push(obj);
          }
        }
      });

      const glbTurret = bones['up_body_03'] || null;
      const glbBoom = bones['digger_01_015'] || null;
      const glbStick = bones['digger_02_018'] || null;
      const glbBucketPivot = bones['digger_09_023'] || null;
      const glbBucketBone = bones['digger_012_024'] || glbBucketPivot;
      const glbBoomCylBase = bones['digger_00_04'] || null;
      const glbBoomCylRod = bones['digger_011_017'] || null;
      const glbStickCylBase = bones['digger_010_016'] || null;
      const glbStickCylRod = bones['digger_03_026'] || null;

      if (!glbTurret || !glbBoom || !glbStick || !glbBucketPivot || !glbBucketBone) {
        console.warn('GLB excavator missing expected rig bones; keeping procedural fallback.');
        root.remove(glbRoot);
        return;
      }

      // Compute exact rest hydraulic aim angles & 2D rod offsets in bind pose once
      glbRoot.updateMatrixWorld(true);
      let boomCylRestAngle = 0;
      let boomRodRelX = 0;
      let boomRodRelY = 0;
      if (glbBoomCylBase && glbBoomCylRod) {
        glbBoomCylRod.getWorldPosition(tempVecA);
        glbTurret.worldToLocal(tempVecA);
        boomRodRelX = tempVecA.x - glbBoom.position.x;
        boomRodRelY = tempVecA.y - glbBoom.position.y;
        boomCylRestAngle = Math.atan2(
          tempVecA.y - glbBoomCylBase.position.y,
          tempVecA.x - glbBoomCylBase.position.x
        );
      }

      let stickCylRestAngle = 0;
      let stickRodRelX = 0;
      let stickRodRelY = 0;
      if (glbStickCylBase && glbStickCylRod) {
        glbStickCylRod.getWorldPosition(tempVecA);
        glbBoom.worldToLocal(tempVecA);
        stickRodRelX = tempVecA.x - glbStick.position.x;
        stickRodRelY = tempVecA.y - glbStick.position.y;
        stickCylRestAngle = Math.atan2(
          tempVecA.y - glbStickCylBase.position.y,
          tempVecA.x - glbStickCylBase.position.x
        );
      }

      // Attach sand mound, toy hold anchor (at 1:1 world scale!), and tip probe to GLB bucket
      const glbBucketSand = new THREE.Mesh(
        new THREE.SphereGeometry(0.58, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0xf6cf7c, roughness: 0.94 })
      );
      glbBucketSand.position.set(0.92, -0.32, 0.0);
      glbBucketSand.visible = false;
      glbBucketBone.add(glbBucketSand);

      const glbBucketHoldAnchor = new THREE.Object3D();
      glbBucketHoldAnchor.position.set(0.95, -0.35, 0.0);
      glbBucketHoldAnchor.scale.setScalar(1 / GLB_SCALE);
      glbBucketBone.add(glbBucketHoldAnchor);

      const glbBucketTip = new THREE.Object3D();
      glbBucketTip.position.set(1.55, -0.68, 0.0);
      glbBucketBone.add(glbBucketTip);

      // Operator eye position inside the GLB cab behind the twin joysticks looking out the windshield
      const glbCabinEyeAnchor = new THREE.Object3D();
      glbCabinEyeAnchor.position.set(0.24, 1.86, -0.81);
      glbTurret.add(glbCabinEyeAnchor);

      // Migrate any toy held during initial async load
      while (bucketHoldAnchor.children.length > 0) {
        glbBucketHoldAnchor.add(bucketHoldAnchor.children[0]);
      }

      glb = {
        root: glbRoot,
        turret: glbTurret,
        boom: glbBoom,
        stick: glbStick,
        bucketPivot: glbBucketPivot,
        bucketBone: glbBucketBone,
        boomRestQ: glbBoom.quaternion.clone(),
        stickRestQ: glbStick.quaternion.clone(),
        bucketPivotRestQ: glbBucketPivot.quaternion.clone(),
        boomCylBase: glbBoomCylBase,
        boomCylRod: glbBoomCylRod,
        boomCylBaseRestQ: glbBoomCylBase ? glbBoomCylBase.quaternion.clone() : null,
        boomCylRodRestQ: glbBoomCylRod ? glbBoomCylRod.quaternion.clone() : null,
        boomCylRestAngle,
        boomRodRelX,
        boomRodRelY,
        stickCylBase: glbStickCylBase,
        stickCylRod: glbStickCylRod,
        stickCylBaseRestQ: glbStickCylBase ? glbStickCylBase.quaternion.clone() : null,
        stickCylRodRestQ: glbStickCylRod ? glbStickCylRod.quaternion.clone() : null,
        stickCylRestAngle,
        stickRodRelX,
        stickRodRelY,
        bucketSand: glbBucketSand,
        bucketHoldAnchor: glbBucketHoldAnchor,
        bucketTip: glbBucketTip,
        cabinEyeAnchor: glbCabinEyeAnchor,
        trackMaps: Array.from(trackMapsSet),
        glassMats: Array.from(glassMatsSet),
      };

      // Hide procedural chassis/cab/excavator arm & align crane boom mount with GLB cab pocket
      proceduralChassis.visible = false;
      proceduralCab.visible = false;
      excavatorRig.visible = false;
      craneBoomPivot.position.set(0.30, 0.84, 0.14);

      vehicleObj.glbLoaded = true;
      vehicleObj.setSandFill(vehicleObj.sandFill);
      vehicleObj.setMode(vehicleObj.mode);
    },
    undefined,
    (err) => {
      console.warn('Could not load excavator_3d_model.glb, using procedural excavator:', err);
    }
  );

  return vehicleObj;
}
