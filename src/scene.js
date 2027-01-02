import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  createSandTexture,
  createWoodTexture,
  createGrassTexture,
  createGiftTexture,
} from './textures.js';

export const SANDBOX = {
  width: 17,
  depth: 13.5,
  halfW: 8.5,
  halfD: 6.75,
  wallHeight: 0.72,
  wallThick: 0.56,
  segX: 56,
  segZ: 44,
  waterCenterX: 3.5,
  waterCenterZ: 1.5,
  waterRx: 3.45,
  waterRz: 2.55,
  waterLevel: -0.05,
};

const TRUCK_COLORS = [0xef4444, 0x3b82f6, 0x10b981, 0xf97316, 0xec4899, 0x8b5cf6];

export function isPointInWater(x, z, margin = 0) {
  const dx = (x - SANDBOX.waterCenterX) / (SANDBOX.waterRx + margin);
  const dz = (z - SANDBOX.waterCenterZ) / (SANDBOX.waterRz + margin);
  return dx * dx + dz * dz < 1.0;
}

export function waterDistanceNorm(x, z) {
  const dx = (x - SANDBOX.waterCenterX) / SANDBOX.waterRx;
  const dz = (z - SANDBOX.waterCenterZ) / SANDBOX.waterRz;
  return Math.sqrt(dx * dx + dz * dz);
}

export function createSandboxWorld(scene) {
  // Lighting — warm sunny backyard daylight
  const hemiLight = new THREE.HemisphereLight(0xfffbeb, 0x76b852, 0.92);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff3c4, 1.65);
  sunLight.position.set(11, 18, 9);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 2;
  sunLight.shadow.camera.far = 48;
  sunLight.shadow.camera.left = -13;
  sunLight.shadow.camera.right = 13;
  sunLight.shadow.camera.top = 13;
  sunLight.shadow.camera.bottom = -13;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.03;
  scene.add(sunLight);

  const fillLight = new THREE.DirectionalLight(0xbae6fd, 0.45);
  fillLight.position.set(-10, 8, -10);
  scene.add(fillLight);

  // Soft sky backdrop & subtle warm horizon fog
  scene.background = new THREE.Color(0x8cd5ff);
  scene.fog = new THREE.FogExp2(0xc4ebff, 0.011);

  // Backyard grass ground
  const grassTex = createGrassTexture();
  const grassMat = new THREE.MeshStandardMaterial({
    map: grassTex,
    roughness: 0.96,
    metalness: 0.0,
  });
  const grassMesh = new THREE.Mesh(new THREE.CircleGeometry(46, 48), grassMat);
  grassMesh.rotation.x = -Math.PI / 2;
  grassMesh.position.y = -0.18;
  grassMesh.receiveShadow = true;
  scene.add(grassMesh);

  // Deformable 3D Sand Heightfield
  const sandGeo = new THREE.PlaneGeometry(
    SANDBOX.width,
    SANDBOX.depth,
    SANDBOX.segX,
    SANDBOX.segZ
  );
  sandGeo.rotateX(-Math.PI / 2);

  const posAttr = sandGeo.attributes.position;
  const vertexCount = posAttr.count;
  const colors = new Float32Array(vertexCount * 3);
  const baseHeights = new Float32Array(vertexCount);

  for (let i = 0; i < vertexCount; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    let h =
      0.06 * Math.sin(x * 0.42 + 0.5) * Math.cos(z * 0.36) +
      0.04 * Math.sin(x * 0.85 - z * 0.6);

    // Build a couple of inviting digging mounds on the left/back
    const m1 = Math.hypot(x + 1.8, z - 2.3);
    if (m1 < 2.9) {
      h += Math.cos((m1 / 2.9) * Math.PI * 0.5) * 0.52;
    }
    const m2 = Math.hypot(x - 0.6, z + 3.4);
    if (m2 < 2.6) {
      h += Math.cos((m2 / 2.6) * Math.PI * 0.5) * 0.45;
    }
    const m3 = Math.hypot(x + 5.1, z - 1.2);
    if (m3 < 2.2) {
      h += Math.cos((m3 / 2.2) * Math.PI * 0.5) * 0.38;
    }

    // Carve smooth pond depression for the water area
    const dWater = waterDistanceNorm(x, z);
    if (dWater < 1.28) {
      const t = Math.max(0, 1 - dWater / 1.28);
      const smooth = t * t * (3 - 2 * t);
      h = h * (1 - smooth) - 0.64 * smooth;
    }

    // Gently keep sand slightly below rim along the wood border
    const edgeDist = Math.min(
      SANDBOX.halfW - Math.abs(x),
      SANDBOX.halfD - Math.abs(z)
    );
    if (edgeDist < 0.7) {
      const ef = Math.max(0, edgeDist / 0.7);
      h = Math.min(h, 0.28 * ef + 0.05);
    }

    baseHeights[i] = h;
    posAttr.setY(i, h);
  }

  sandGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  sandGeo.computeVertexNormals();

  const sandTex = createSandTexture();
  const sandMat = new THREE.MeshStandardMaterial({
    map: sandTex,
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.02,
  });
  const sandMesh = new THREE.Mesh(sandGeo, sandMat);
  sandMesh.receiveShadow = true;
  sandMesh.castShadow = false;
  scene.add(sandMesh);

  const colorDry = new THREE.Color(0xf6cf7c);
  const colorMound = new THREE.Color(0xffe09c);
  const colorPit = new THREE.Color(0xd5a458);
  const colorWet = new THREE.Color(0xb88642);
  const colorDeepWaterBed = new THREE.Color(0x7caea8);
  const tempColor = new THREE.Color();

  function refreshSandColors() {
    const cAttr = sandGeo.attributes.color;
    for (let i = 0; i < vertexCount; i++) {
      const x = posAttr.getX(i);
      const y = posAttr.getY(i);
      const z = posAttr.getZ(i);
      const dWater = waterDistanceNorm(x, z);

      if (y < SANDBOX.waterLevel - 0.06) {
        const depthT = Math.min(1, (SANDBOX.waterLevel - 0.06 - y) / 0.45);
        tempColor.copy(colorWet).lerp(colorDeepWaterBed, depthT * 0.78);
      } else if (dWater < 1.2 || y < SANDBOX.waterLevel + 0.14) {
        const wetT = Math.max(
          0,
          Math.min(1, 1 - Math.max(0, y - SANDBOX.waterLevel) / 0.24)
        );
        tempColor.copy(colorDry).lerp(colorWet, wetT * 0.85);
      } else if (y > 0.18) {
        const moundT = Math.min(1, (y - 0.18) / 0.65);
        tempColor.copy(colorDry).lerp(colorMound, moundT);
      } else {
        const pitT = Math.min(1, Math.max(0, (0.18 - y) / 0.35));
        tempColor.copy(colorDry).lerp(colorPit, pitT);
      }

      cAttr.setXYZ(i, tempColor.r, tempColor.g, tempColor.b);
    }
    cAttr.needsUpdate = true;
  }
  refreshSandColors();

  // Heightfield sampling helper (bilinear interpolation)
  function getSandHeight(wx, wz) {
    const u = ((wx + SANDBOX.halfW) / SANDBOX.width) * SANDBOX.segX;
    const v = ((wz + SANDBOX.halfD) / SANDBOX.depth) * SANDBOX.segZ;
    const cx = Math.max(0, Math.min(SANDBOX.segX - 0.001, u));
    const cz = Math.max(0, Math.min(SANDBOX.segZ - 0.001, v));
    const ix = Math.floor(cx);
    const iz = Math.floor(cz);
    const fx = cx - ix;
    const fz = cz - iz;
    const stride = SANDBOX.segX + 1;
    const h00 = posAttr.getY(iz * stride + ix);
    const h10 = posAttr.getY(iz * stride + ix + 1);
    const h01 = posAttr.getY((iz + 1) * stride + ix);
    const h11 = posAttr.getY((iz + 1) * stride + ix + 1);
    const hx0 = h00 + (h10 - h00) * fx;
    const hx1 = h01 + (h11 - h01) * fx;
    return hx0 + (hx1 - hx0) * fz;
  }

  // Heightfield gradient (dh/dx, dh/dz) for terrain tilt and slope rolling
  function getSandSlope(wx, wz) {
    const eps = 0.28;
    const hx1 = getSandHeight(wx + eps, wz);
    const hx0 = getSandHeight(wx - eps, wz);
    const hz1 = getSandHeight(wx, wz + eps);
    const hz0 = getSandHeight(wx, wz - eps);
    return {
      gx: (hx1 - hx0) / (2 * eps),
      gz: (hz1 - hz0) / (2 * eps),
    };
  }

  // Granular angle-of-repose relaxation so steep pits/mounds slump naturally like real sand
  function relaxSandArea(minIx, maxIx, minIz, maxIz, passes = 2) {
    const stride = SANDBOX.segX + 1;
    const cellW = SANDBOX.width / SANDBOX.segX;
    const maxStep = cellW * 0.56; // ~29° natural dry sand angle of repose

    const x0 = Math.max(1, minIx - 2);
    const x1 = Math.min(SANDBOX.segX - 1, maxIx + 2);
    const z0 = Math.max(1, minIz - 2);
    const z1 = Math.min(SANDBOX.segZ - 1, maxIz + 2);

    const neighbors = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];

    for (let p = 0; p < passes; p++) {
      for (let iz = z0; iz <= z1; iz++) {
        for (let ix = x0; ix <= x1; ix++) {
          const idx = iz * stride + ix;
          let h = posAttr.getY(idx);
          for (let n = 0; n < 4; n++) {
            const nix = ix + neighbors[n][0];
            const niz = iz + neighbors[n][1];
            const nIdx = niz * stride + nix;
            const nh = posAttr.getY(nIdx);
            const diff = h - nh;
            if (diff > maxStep) {
              const transfer = (diff - maxStep) * 0.24;
              h -= transfer;
              posAttr.setY(idx, h);
              posAttr.setY(nIdx, nh + transfer);
            }
          }
        }
      }
    }
  }

  function deformSand(wx, wz, radius, delta, opts = {}) {
    const stride = SANDBOX.segX + 1;
    const cellW = SANDBOX.width / SANDBOX.segX;
    const cellD = SANDBOX.depth / SANDBOX.segZ;
    const bermRadius = delta < 0 && opts.berm !== false ? radius * 1.42 : radius;
    const minIx = Math.max(1, Math.floor((wx - bermRadius + SANDBOX.halfW) / cellW));
    const maxIx = Math.min(SANDBOX.segX - 1, Math.ceil((wx + bermRadius + SANDBOX.halfW) / cellW));
    const minIz = Math.max(1, Math.floor((wz - bermRadius + SANDBOX.halfD) / cellD));
    const maxIz = Math.min(SANDBOX.segZ - 1, Math.ceil((wz + bermRadius + SANDBOX.halfD) / cellD));

    let changedVolume = 0;
    for (let iz = minIz; iz <= maxIz; iz++) {
      for (let ix = minIx; ix <= maxIx; ix++) {
        const idx = iz * stride + ix;
        const vx = posAttr.getX(idx);
        const vz = posAttr.getZ(idx);
        const d = Math.hypot(vx - wx, vz - wz);
        let applyDelta = 0;

        if (d < radius) {
          const t = 1 - d / radius;
          const w = t * t * (3 - 2 * t);
          applyDelta = delta * w;
        } else if (delta < 0 && opts.berm !== false && d < bermRadius) {
          // Displaced sand forms a soft raised rim around dug pits
          const rt = 1 - Math.abs((d - (radius + bermRadius) * 0.5) / ((bermRadius - radius) * 0.5));
          const rw = Math.max(0, rt);
          applyDelta = -delta * 0.22 * rw * rw;
        }

        if (Math.abs(applyDelta) > 0.0001) {
          const oldY = posAttr.getY(idx);
          const minY = isPointInWater(vx, vz, 0.25) ? -0.78 : -0.48;
          const maxY = 1.28;
          const newY = Math.max(minY, Math.min(maxY, oldY + applyDelta));
          if (Math.abs(newY - oldY) > 0.0001) {
            posAttr.setY(idx, newY);
            changedVolume += newY - oldY;
          }
        }
      }
    }

    if (Math.abs(changedVolume) > 0.0008) {
      if (opts.relax !== false) {
        relaxSandArea(minIx, maxIx, minIz, maxIz, opts.passes || 2);
      }
      posAttr.needsUpdate = true;
      sandGeo.computeVertexNormals();
      refreshSandColors();
    }
    return changedVolume;
  }

  // Lightly imprint rubber track ruts as the RC vehicle drives over sand
  function imprintTrack(wx, wz, radius = 0.42, depth = 0.018) {
    if (isPointInWater(wx, wz, -0.15)) return;
    deformSand(wx, wz, radius, -depth, { berm: false, relax: false });
  }

  function resetSand() {
    for (let i = 0; i < vertexCount; i++) {
      posAttr.setY(i, baseHeights[i]);
    }
    posAttr.needsUpdate = true;
    sandGeo.computeVertexNormals();
    refreshSandColors();
  }

  // Sparkling animated 3D Water Pond
  const waterGeo = new THREE.PlaneGeometry(SANDBOX.waterRx * 2.25, SANDBOX.waterRz * 2.25, 24, 18);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0x22d3ee,
    emissive: 0x0e7490,
    emissiveIntensity: 0.14,
    transparent: true,
    opacity: 0.72,
    roughness: 0.12,
    metalness: 0.08,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1,
    reflectivity: 0.85,
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.set(SANDBOX.waterCenterX, SANDBOX.waterLevel, SANDBOX.waterCenterZ);
  waterMesh.receiveShadow = true;
  scene.add(waterMesh);
  const waterBasePos = waterGeo.attributes.position.array.slice();

  // Subtle shoreline sparkle ring
  const foamRingGeo = new THREE.RingGeometry(0.86, 0.98, 40);
  foamRingGeo.rotateX(-Math.PI / 2);
  const foamRingMat = new THREE.MeshBasicMaterial({
    color: 0xe0f7ff,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  const foamRing = new THREE.Mesh(foamRingGeo, foamRingMat);
  foamRing.scale.set(SANDBOX.waterRx * 0.96, 1, SANDBOX.waterRz * 0.96);
  foamRing.position.set(SANDBOX.waterCenterX, SANDBOX.waterLevel + 0.015, SANDBOX.waterCenterZ);
  scene.add(foamRing);

  // Decorative smooth river stones tucked around the pond shore
  const shoreRockMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.78 });
  const shoreRocks = [
    [SANDBOX.waterCenterX - 3.3, SANDBOX.waterCenterZ - 0.6, 0.36],
    [SANDBOX.waterCenterX - 2.9, SANDBOX.waterCenterZ - 1.3, 0.25],
    [SANDBOX.waterCenterX + 3.1, SANDBOX.waterCenterZ - 1.1, 0.32],
    [SANDBOX.waterCenterX + 2.6, SANDBOX.waterCenterZ + 1.9, 0.3],
    [SANDBOX.waterCenterX - 1.2, SANDBOX.waterCenterZ + 2.55, 0.26],
  ];
  shoreRocks.forEach(([rx, rz, rs], i) => {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rs, 1), shoreRockMat);
    rock.scale.set(1.2, 0.58, 0.95);
    rock.position.set(rx, getSandHeight(rx, rz) + rs * 0.22, rz);
    rock.rotation.set(i * 0.4, i * 1.1, 0.2);
    rock.castShadow = true;
    rock.receiveShadow = true;
    scene.add(rock);
  });

  // Wooden Sandbox Frame & Corner Seats
  const woodTex = createWoodTexture();
  const woodMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    roughness: 0.76,
    metalness: 0.04,
  });
  const wallH = SANDBOX.wallHeight;
  const wallT = SANDBOX.wallThick;
  const outerW = SANDBOX.width + wallT * 2;

  const northWall = new THREE.Mesh(new THREE.BoxGeometry(outerW, wallH, wallT), woodMat);
  northWall.position.set(0, wallH / 2 - 0.2, -SANDBOX.halfD - wallT / 2);
  northWall.castShadow = true;
  northWall.receiveShadow = true;
  scene.add(northWall);

  const southWall = northWall.clone();
  southWall.position.z = SANDBOX.halfD + wallT / 2;
  scene.add(southWall);

  const westWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, wallH, SANDBOX.depth), woodMat);
  westWall.position.set(-SANDBOX.halfW - wallT / 2, wallH / 2 - 0.2, 0);
  westWall.castShadow = true;
  westWall.receiveShadow = true;
  scene.add(westWall);

  const eastWall = westWall.clone();
  eastWall.position.x = SANDBOX.halfW + wallT / 2;
  scene.add(eastWall);

  // Cute painted corner bench seats on the sandbox frame
  const seatColors = [0xfb7185, 0x38bdf8, 0xfbbf24, 0x34d399];
  const corners = [
    [-SANDBOX.halfW + 0.35, -SANDBOX.halfD + 0.35],
    [SANDBOX.halfW - 0.35, -SANDBOX.halfD + 0.35],
    [-SANDBOX.halfW + 0.35, SANDBOX.halfD - 0.35],
    [SANDBOX.halfW - 0.35, SANDBOX.halfD - 0.35],
  ];
  corners.forEach(([cx, cz], idx) => {
    const seat = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 1.0, 0.16, 18),
      new THREE.MeshStandardMaterial({ color: seatColors[idx], roughness: 0.48 })
    );
    seat.position.set(cx, wallH - 0.12, cz);
    seat.castShadow = true;
    seat.receiveShadow = true;
    scene.add(seat);
  });

  // Mini Sandcastle decor at the back-right corner
  buildMiniSandcastle(scene, 6.2, getSandHeight(6.2, -4.6), -4.6);

  // Mango trees around the backyard
  buildMangoTree(scene, -11.5, -7.8, 1.15);
  buildMangoTree(scene, 11.2, -8.5, 1.28);
  buildMangoTree(scene, -12.6, 5.2, 0.95);
  buildMangoTree(scene, 12.2, 4.4, 1.08);
  buildMangoTree(scene, -2.5, -11.8, 1.1);

  // Traffic cones outside/corner of sandbox
  buildCone(scene, -6.9, 5.2);
  buildCone(scene, -2.0, -5.7);
  buildCone(scene, 7.2, -2.6);

  // Cute wooden site sign: "BÃI CÁT MANGO"
  buildSiteSign(scene, 0.4, -7.45);

  // Sunny smiling sky sun & drifting puffy clouds
  const sunGroup = new THREE.Group();
  const sunCore = new THREE.Mesh(
    new THREE.SphereGeometry(2.2, 24, 24),
    new THREE.MeshBasicMaterial({ color: 0xffe066 })
  );
  sunGroup.add(sunCore);
  sunGroup.position.set(16, 18, -22);
  scene.add(sunGroup);

  const clouds = [];
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.95,
    emissive: 0xfff8e7,
    emissiveIntensity: 0.25,
  });
  for (let i = 0; i < 6; i++) {
    const cg = new THREE.Group();
    const puffs = [
      [0, 0, 0, 1.35],
      [1.15, -0.18, 0.1, 1.0],
      [-1.1, -0.15, -0.1, 0.95],
      [0.4, 0.55, 0, 0.85],
    ];
    puffs.forEach(([px, py, pz, pr]) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(pr, 14, 12), cloudMat);
      m.position.set(px, py, pz);
      m.scale.set(1.2, 0.72, 0.9);
      cg.add(m);
    });
    cg.position.set(-18 + i * 7.8, 12.5 + (i % 3) * 1.4, -18 - (i % 2) * 5);
    cg.userData.speed = 0.28 + (i % 3) * 0.1;
    clouds.push(cg);
    scene.add(cg);
  }

  // Two dedicated Dump Trucks: one for Toys (left-back) and one for Sand (back-right)
  const toyTruck = buildDumpTruck(scene, {
    cargoType: 'toy',
    modelUrl: './dump_truck.glb',
    glbColors: {
      bed: 0x2563eb, // bright royal blue bed matching 🧸 badge
      cab: 0xef4444, // cheerful red outer cab shell
      interior: 0x334155,
    },
    label: '🧸 ĐỒ CHƠI',
    badgeBg: '#e0f2fe',
    badgeBorder: '#0284c7',
    badgeText: '#0369a1',
    homeX: -5.3,
    homeZ: -3.65,
    homeRot: -Math.PI * 0.14,
    leaveDir: -1,
    colors: [0x2563eb, 0xef4444, 0xec4899, 0x8b5cf6, 0x10b981],
    cabColor: 0xfef08a,
    haloColor: 0x38bdf8,
  });

  const sandTruck = buildDumpTruck(scene, {
    cargoType: 'sand',
    modelUrl: './dump_truck.glb',
    label: '🏖️ CHỞ CÁT',
    badgeBg: '#fef3c7',
    badgeBorder: '#d97706',
    badgeText: '#92400e',
    homeX: 1.55,
    homeZ: -4.15,
    homeRot: Math.PI * 0.12,
    leaveDir: 1,
    colors: [0xf59e0b, 0xf97316, 0xeab308],
    cabColor: 0xfffbeb,
    haloColor: 0xfbbf24,
  });

  const trucks = [toyTruck, sandTruck];

  // Particle Pool (sand, water splashes, dust, confetti)
  const particlePool = createParticleSystem(scene);

  // Water Ripple Ring Pool
  const ripples = [];
  const rippleGeo = new THREE.RingGeometry(0.16, 0.28, 28);
  rippleGeo.rotateX(-Math.PI / 2);

  function spawnRipple(x, z, scaleMax = 2.6) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(rippleGeo, mat);
    mesh.position.set(x, SANDBOX.waterLevel + 0.03, z);
    scene.add(mesh);
    ripples.push({ mesh, age: 0, life: 0.9, scaleMax });
  }

  // Target ring indicator (when tapping sand/items)
  const targetRing = new THREE.Mesh(
    new THREE.RingGeometry(0.42, 0.56, 28),
    new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  targetRing.rotation.x = -Math.PI / 2;
  targetRing.position.y = 0.2;
  scene.add(targetRing);
  let targetRingAge = 99;

  function showTargetRing(x, z) {
    targetRing.position.set(x, Math.max(SANDBOX.waterLevel, getSandHeight(x, z)) + 0.08, z);
    targetRingAge = 0;
  }

  function updateWorld(dt, elapsed) {
    // Animate gentle water waves
    const wp = waterGeo.attributes.position;
    for (let i = 0; i < wp.count; i++) {
      const bx = waterBasePos[i * 3];
      const bz = waterBasePos[i * 3 + 2];
      const wave =
        Math.sin(bx * 1.4 + elapsed * 2.2) * 0.022 +
        Math.cos(bz * 1.7 + elapsed * 1.8) * 0.018;
      wp.setY(i, wave);
    }
    wp.needsUpdate = true;

    foamRing.scale.set(
      SANDBOX.waterRx * (0.95 + Math.sin(elapsed * 2.0) * 0.018),
      1,
      SANDBOX.waterRz * (0.95 + Math.cos(elapsed * 2.0) * 0.018)
    );

    // Drift clouds gently across sky
    for (const c of clouds) {
      c.position.x += c.userData.speed * dt;
      if (c.position.x > 26) c.position.x = -26;
    }

    // Update water ripples
    for (let i = ripples.length - 1; i >= 0; i--) {
      const r = ripples[i];
      r.age += dt;
      const t = r.age / r.life;
      if (t >= 1) {
        scene.remove(r.mesh);
        r.mesh.material.dispose();
        ripples.splice(i, 1);
      } else {
        const s = 0.6 + t * r.scaleMax;
        r.mesh.scale.set(s, 1, s);
        r.mesh.material.opacity = (1 - t) * 0.78;
      }
    }

    // Update target ring fade
    if (targetRingAge < 0.85) {
      targetRingAge += dt;
      const t = targetRingAge / 0.85;
      targetRing.material.opacity = (1 - t) * 0.88;
      const s = 0.85 + t * 0.9;
      targetRing.scale.set(s, s, 1);
    } else if (targetRing.material.opacity > 0) {
      targetRing.material.opacity = 0;
    }

    // Update particles
    particlePool.update(dt);
  }

  return {
    sandMesh,
    waterMesh,
    dumpTruck: toyTruck,
    toyTruck,
    sandTruck,
    trucks,
    getSandHeight,
    getSandSlope,
    deformSand,
    imprintTrack,
    resetSand,
    spawnRipple,
    showTargetRing,
    spawnParticles: particlePool.spawn,
    spawnConfetti: particlePool.spawnConfetti,
    updateWorld,
  };
}

function buildMiniSandcastle(scene, x, y, z) {
  const castle = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0xf4cf82, roughness: 0.92 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.55, 1.4), mat);
  base.position.y = 0.25;
  base.castShadow = true;
  base.receiveShadow = true;
  castle.add(base);

  const offsets = [
    [-0.55, -0.55],
    [0.55, -0.55],
    [-0.55, 0.55],
    [0.55, 0.55],
  ];
  offsets.forEach(([ox, oz]) => {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.95, 12), mat);
    tower.position.set(ox, 0.45, oz);
    tower.castShadow = true;
    castle.add(tower);
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(0.28, 0.42, 12),
      new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5 })
    );
    roof.position.set(ox, 1.1, oz);
    roof.castShadow = true;
    castle.add(roof);
  });

  // Cute flag on top
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.03, 0.85, 8),
    new THREE.MeshStandardMaterial({ color: 0x78350f })
  );
  pole.position.set(0, 0.85, 0);
  castle.add(pole);
  const flag = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.24, 0.04),
    new THREE.MeshStandardMaterial({ color: 0xef4444 })
  );
  flag.position.set(0.22, 1.18, 0);
  castle.add(flag);

  castle.position.set(x, Math.max(0.02, y - 0.05), z);
  scene.add(castle);
}

function buildMangoTree(scene, x, z, scale = 1) {
  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.38, 2.7, 10),
    new THREE.MeshStandardMaterial({ color: 0x8d5a2b, roughness: 0.9 })
  );
  trunk.position.y = 1.2;
  trunk.castShadow = true;
  tree.add(trunk);

  const leafMat1 = new THREE.MeshStandardMaterial({ color: 0x38a147, roughness: 0.82 });
  const leafMat2 = new THREE.MeshStandardMaterial({ color: 0x52c156, roughness: 0.8 });
  const blobs = [
    [0, 3.0, 0, 1.35, leafMat1],
    [0.85, 2.65, 0.45, 0.92, leafMat2],
    [-0.85, 2.7, -0.35, 0.96, leafMat2],
    [0.1, 3.7, -0.25, 0.85, leafMat2],
    [-0.2, 2.8, 0.82, 0.88, leafMat1],
  ];
  blobs.forEach(([bx, by, bz, br, mat]) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(br, 12, 10), mat);
    m.position.set(bx, by, bz);
    m.castShadow = true;
    tree.add(m);
  });

  // Little hanging mangos!
  const mangoMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.35 });
  [
    [0.7, 2.1, 0.8],
    [-0.6, 2.0, 0.7],
    [0.2, 2.15, -0.95],
  ].forEach(([mx, my, mz]) => {
    const mango = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), mangoMat);
    mango.scale.set(0.9, 1.25, 0.85);
    mango.position.set(mx, my, mz);
    tree.add(mango);
  });

  tree.scale.setScalar(scale);
  tree.position.set(x, -0.18, z);
  scene.add(tree);
}

function buildCone(scene, x, z) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.08, 0.56),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 })
  );
  base.position.y = 0.04;
  g.add(base);
  const cone = new THREE.Mesh(
    new THREE.ConeGeometry(0.22, 0.62, 14),
    new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45 })
  );
  cone.position.y = 0.35;
  cone.castShadow = true;
  g.add(cone);
  const stripe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.15, 0.13, 14),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 })
  );
  stripe.position.y = 0.35;
  g.add(stripe);
  g.position.set(x, 0.05, z);
  scene.add(g);
}

function buildSiteSign(scene, x, z) {
  const g = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85 });
  const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.5, 8), postMat);
  p1.position.set(-1.15, 0.65, -0.1);
  g.add(p1);
  const p2 = p1.clone();
  p2.position.x = 1.15;
  g.add(p2);

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fffbeb';
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, 498, 146);
  ctx.fillStyle = '#b45309';
  ctx.font = 'bold 48px Nunito, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('BÃI CÁT BÉ MANGO', 256, 82);
  const signTex = new THREE.CanvasTexture(canvas);
  signTex.colorSpace = THREE.SRGBColorSpace;

  const board = new THREE.Mesh(
    new THREE.BoxGeometry(3.35, 1.02, 0.12),
    new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.55 })
  );
  board.position.set(0, 1.4, 0.02);
  board.castShadow = true;
  g.add(board);

  g.position.set(x, -0.1, z);
  scene.add(g);
}

function buildDumpTruck(scene, cfg = {}) {
  const root = new THREE.Group();
  const cargoType = cfg.cargoType || 'toy';
  const homeX = cfg.homeX ?? -5.3;
  const homeZ = cfg.homeZ ?? -3.65;
  const homeRot = cfg.homeRot ?? -Math.PI * 0.14;
  const leaveDir = cfg.leaveDir ?? -1;
  const palette = cfg.colors || TRUCK_COLORS;
  const haloHex = cfg.haloColor ?? 0xfbbf24;
  root.position.set(homeX, 0.16, homeZ);
  root.rotation.y = homeRot;

  let colorIdx = 0;
  const bodyMat = new THREE.MeshStandardMaterial({
    color: palette[0],
    roughness: 0.35,
    metalness: 0.1,
  });
  const cabMat = new THREE.MeshStandardMaterial({
    color: cfg.cabColor ?? 0xfef08a,
    roughness: 0.32,
    metalness: 0.08,
  });
  const chassisMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 });

  // Procedural fallback groups (hidden automatically if cfg.modelUrl GLB loads)
  const proceduralBody = new THREE.Group();
  root.add(proceduralBody);

  // Chassis
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.35, 1.8), chassisMat);
  chassis.position.set(0, 0.5, 0);
  chassis.castShadow = true;
  proceduralBody.add(chassis);

  // Cute Cab
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.15, 1.65), bodyMat);
  cab.position.set(1.2, 1.18, 0);
  cab.castShadow = true;
  proceduralBody.add(cab);

  const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.16, 1.72), cabMat);
  cabRoof.position.set(1.2, 1.8, 0);
  proceduralBody.add(cabRoof);

  // Clear floating cargo badge above cab so bé Mango knows which truck carries Toys vs Sand!
  let badgeSprite = null;
  if (cfg.label) {
    const badgeCanvas = document.createElement('canvas');
    badgeCanvas.width = 320;
    badgeCanvas.height = 104;
    const bctx = badgeCanvas.getContext('2d');
    bctx.fillStyle = cfg.badgeBg || '#fffbeb';
    bctx.beginPath();
    bctx.roundRect(6, 6, 308, 92, 26);
    bctx.fill();
    bctx.strokeStyle = cfg.badgeBorder || '#f59e0b';
    bctx.lineWidth = 10;
    bctx.stroke();
    bctx.fillStyle = cfg.badgeText || '#92400e';
    bctx.font = '900 42px Nunito, system-ui, sans-serif';
    bctx.textAlign = 'center';
    bctx.textBaseline = 'middle';
    bctx.fillText(cfg.label, 160, 54);
    const badgeTex = new THREE.CanvasTexture(badgeCanvas);
    badgeTex.colorSpace = THREE.SRGBColorSpace;
    badgeSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: badgeTex, transparent: true, depthTest: false })
    );
    badgeSprite.scale.set(2.3, 0.75, 1);
    badgeSprite.position.set(0.35, 2.75, 0);
    badgeSprite.renderOrder = 5;
    root.add(badgeSprite);
  }

  const windshield = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 0.58, 1.38),
    new THREE.MeshStandardMaterial({ color: 0xbae6fd, roughness: 0.12, metalness: 0.25 })
  );
  windshield.position.set(1.78, 1.34, 0);
  proceduralBody.add(windshield);

  // Headlights
  const hlMat = new THREE.MeshStandardMaterial({
    color: 0xfff7ed,
    emissive: 0xfde047,
    emissiveIntensity: 0.65,
  });
  [-0.55, 0.55].forEach((hz) => {
    const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 12), hlMat);
    hl.rotation.z = Math.PI / 2;
    hl.position.set(1.82, 0.72, hz);
    proceduralBody.add(hl);
  });

  // Tipping Bed Pivot
  const bedPivot = new THREE.Group();
  bedPivot.position.set(-1.35, 0.72, 0);
  root.add(bedPivot);

  const proceduralBed = new THREE.Group();
  bedPivot.add(proceduralBed);

  const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.14, 1.86), bodyMat);
  bedFloor.position.set(1.0, 0, 0);
  bedFloor.castShadow = true;
  bedFloor.receiveShadow = true;
  proceduralBed.add(bedFloor);

  const bedLeft = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.82, 0.14), bodyMat);
  bedLeft.position.set(1.0, 0.42, 0.88);
  bedLeft.castShadow = true;
  proceduralBed.add(bedLeft);

  const bedRight = bedLeft.clone();
  bedRight.position.z = -0.88;
  proceduralBed.add(bedRight);

  const bedFront = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.92, 1.86), bodyMat);
  bedFront.position.set(2.1, 0.47, 0);
  bedFront.castShadow = true;
  proceduralBed.add(bedFront);

  const bedTail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.65, 1.8), cabMat);
  bedTail.position.set(-0.12, 0.34, 0);
  bedTail.castShadow = true;
  proceduralBed.add(bedTail);

  // Sand fill inside truck bed (scales up as player dumps sand!)
  let usingGlb = false;
  const bedSand = new THREE.Mesh(
    new THREE.SphereGeometry(0.95, 14, 10),
    new THREE.MeshStandardMaterial({ color: 0xf6cf7c, roughness: 0.94 })
  );
  bedSand.scale.set(1.05, 0.45, 0.8);
  bedSand.position.set(0.98, 0.18, 0);
  bedSand.visible = false;
  bedPivot.add(bedSand);

  // Drop target glow halo around the bed so bé Mango easily spots where to dump!
  const dropZoneRing = new THREE.Mesh(
    new THREE.RingGeometry(1.38, 1.62, 32),
    new THREE.MeshBasicMaterial({
      color: haloHex,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  dropZoneRing.rotation.x = -Math.PI / 2;
  dropZoneRing.position.set(-0.35, -0.02, 0);
  root.add(dropZoneRing);

  // Wheels
  const wheels = [];
  [
    [1.1, 0.42, 0.96],
    [1.1, 0.42, -0.96],
    [-0.95, 0.42, 0.96],
    [-0.95, 0.42, -0.96],
  ].forEach(([wx, wy, wz]) => {
    const wg = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.28, 16), tireMat);
    tire.rotation.x = Math.PI / 2;
    tire.castShadow = true;
    wg.add(tire);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.3, 12), rimMat);
    rim.rotation.x = Math.PI / 2;
    wg.add(rim);
    wg.position.set(wx, wy, wz);
    wheels.push(wg);
    proceduralBody.add(wg);
  });

  // Cargo items currently resting visually in the bed
  const cargoGroup = new THREE.Group();
  cargoGroup.position.set(1.0, 0.34, 0);
  bedPivot.add(cargoGroup);

  // Optional realistic GLB Dump Truck model (recolored via cfg.glbColors for Toy Truck!)
  let glbBedMat = null;
  if (cfg.modelUrl) {
    const gltfLoader = new GLTFLoader();
    gltfLoader.load(
      cfg.modelUrl,
      (gltf) => {
        const glbRoot = new THREE.Group();
        const GLB_SCALE = 0.78;
        glbRoot.scale.setScalar(GLB_SCALE);
        // Lift slightly so all 3 axles rest cleanly on top of the sand heightfield
        glbRoot.position.y = 0.08;
        // Model cab faces +Z and bed faces -Z; rotate +90° Y so cab faces +X and bed faces -X
        glbRoot.rotation.y = Math.PI / 2;
        glbRoot.add(gltf.scene);
        root.add(glbRoot);

        let bedMesh = null;
        gltf.scene.traverse((obj) => {
          if (obj.isMesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
            const n = obj.name || '';
            if (n.includes('M_dump_truck_A_01')) {
              bedMesh = obj;
              if (cfg.glbColors?.bed != null) {
                glbBedMat = new THREE.MeshStandardMaterial({
                  color: cfg.glbColors.bed,
                  roughness: 0.42,
                  metalness: 0.14,
                  side: THREE.DoubleSide,
                });
                obj.material = glbBedMat;
              }
            } else if (
              cfg.glbColors?.cab != null &&
              (n.includes('M_dumb_truck_B_011') || n.includes('M_dumb_truck_B_01.1'))
            ) {
              obj.material = new THREE.MeshStandardMaterial({
                color: cfg.glbColors.cab,
                roughness: 0.36,
                metalness: 0.14,
                side: THREE.DoubleSide,
              });
            } else if (cfg.glbColors?.interior != null && n.includes('M_dump_truck_D_01')) {
              obj.material = new THREE.MeshStandardMaterial({
                color: cfg.glbColors.interior,
                roughness: 0.65,
                metalness: 0.08,
                side: THREE.DoubleSide,
              });
            }
          }
        });

        // Move rear tipping hinge to match GLB dump bed rear edge
        root.updateMatrixWorld(true);
        bedPivot.position.set(-1.95, 0.84, 0);
        if (bedMesh) {
          root.updateMatrixWorld(true);
          bedPivot.attach(bedMesh);
        }

        // Fit sand pile, toy cargo & drop target halo cleanly inside the real 3D dump bed
        bedSand.position.set(1.18, 0.32, 0);
        cargoGroup.position.set(1.18, 0.42, 0);
        dropZoneRing.position.set(-0.72, -0.02, 0);
        dropZoneRing.scale.set(1.05, 1.05, 1);
        if (badgeSprite) {
          badgeSprite.position.set(0.2, 2.75, 0);
        }

        proceduralBody.visible = false;
        proceduralBed.visible = false;
        usingGlb = true;
      },
      undefined,
      (err) => {
        console.warn(`Could not load ${cfg.modelUrl}, keeping procedural truck:`, err);
      }
    );
  }

  scene.add(root);

  const worldBedPos = new THREE.Vector3();

  return {
    cargoType,
    root,
    bedPivot,
    bedSand,
    cargoGroup,
    dropZoneRing,
    wheels,
    bodyMat,
    homeX,
    homeZ,
    homeRot,
    state: 'parked', // 'parked' | 'leaving' | 'returning'
    stateTimer: 0,
    bounce: 0,
    errorShake: 0,
    loadCount: 0,
    maxLoad: 5,
    triggerErrorShake() {
      this.errorShake = 0.75;
      this.bounce = 0.16;
    },
    setSandLevel(ratio) {
      if (ratio <= 0.02) {
        bedSand.visible = false;
      } else {
        bedSand.visible = true;
        const r = Math.min(1, ratio);
        if (usingGlb) {
          bedSand.scale.set(1.22, 0.18 + r * 0.52, 0.68);
          bedSand.position.set(1.18, 0.30 + r * 0.28, 0);
        } else {
          bedSand.scale.set(1.05, 0.16 + r * 0.56, 0.8);
          bedSand.position.set(0.98, 0.08 + r * 0.26, 0);
        }
      }
    },
    cycleColor() {
      colorIdx = (colorIdx + 1) % palette.length;
      bodyMat.color.setHex(palette[colorIdx]);
      if (glbBedMat) {
        glbBedMat.color.setHex(palette[colorIdx]);
      }
    },
    getBedWorldPos() {
      bedPivot.localToWorld(worldBedPos.set(1.0, 0.55, 0));
      return worldBedPos;
    },
    clearCargo() {
      while (cargoGroup.children.length > 0) {
        cargoGroup.remove(cargoGroup.children[0]);
      }
      this.setSandLevel(0);
    },
    addCargoVisual(itemMesh) {
      const idx = cargoGroup.children.length;
      const offsetX = ((idx % 3) - 1) * 0.42;
      const offsetZ = (Math.floor(idx / 3) - 0.3) * 0.44;
      itemMesh.position.set(offsetX, 0.12 + idx * 0.08, offsetZ);
      itemMesh.scale.setScalar(0.86);
      cargoGroup.add(itemMesh);
      this.bounce = 0.18;
    },
    update(dt, elapsed) {
      // Gentle drop halo pulse when parked (flashes red on wrong cargo!)
      const showHalo = this.state === 'parked';
      dropZoneRing.visible = showHalo;
      if (showHalo) {
        const pulse = 1 + Math.sin(elapsed * 3.8) * 0.05;
        dropZoneRing.scale.set(pulse, pulse, 1);
        if (this.errorShake > 0) {
          dropZoneRing.material.color.setHex(0xef4444);
          dropZoneRing.material.opacity = 0.85;
        } else {
          dropZoneRing.material.color.setHex(haloHex);
          dropZoneRing.material.opacity = 0.38 + Math.sin(elapsed * 3.8) * 0.16;
        }
      }

      if (this.errorShake > 0) {
        this.errorShake = Math.max(0, this.errorShake - dt);
        root.rotation.y = homeRot + Math.sin(this.errorShake * Math.PI * 10) * 0.16;
      } else {
        root.rotation.y = homeRot;
      }

      if (this.bounce > 0) {
        this.bounce = Math.max(0, this.bounce - dt * 1.1);
        root.position.y = 0.16 + Math.sin(this.bounce * Math.PI * 5) * this.bounce * 0.35;
      } else {
        root.position.y = 0.16;
      }

      if (this.state === 'leaving') {
        this.stateTimer += dt;
        if (this.stateTimer < 0.75) {
          bedPivot.rotation.z = THREE.MathUtils.lerp(bedPivot.rotation.z, 0.52, dt * 6);
        } else {
          bedPivot.rotation.z = THREE.MathUtils.lerp(bedPivot.rotation.z, 0, dt * 5);
          root.position.x += leaveDir * Math.cos(homeRot) * 7.8 * dt;
          root.position.z -= leaveDir * Math.sin(homeRot) * 7.8 * dt;
          wheels.forEach((w) => {
            w.rotation.z -= leaveDir * 7.5 * dt;
          });
        }
        if (this.stateTimer > 2.2) {
          this.clearCargo();
          this.cycleColor();
          this.loadCount = 0;
          root.position.set(
            homeX + leaveDir * Math.cos(homeRot) * 11.5,
            0.16,
            homeZ - leaveDir * Math.sin(homeRot) * 11.5
          );
          this.state = 'returning';
          this.stateTimer = 0;
        }
      } else if (this.state === 'returning') {
        this.stateTimer += dt;
        root.position.x = THREE.MathUtils.lerp(root.position.x, homeX, dt * 2.8);
        root.position.z = THREE.MathUtils.lerp(root.position.z, homeZ, dt * 2.8);
        wheels.forEach((w) => {
          w.rotation.z += leaveDir * 6.0 * dt;
        });
        if (Math.hypot(root.position.x - homeX, root.position.z - homeZ) < 0.08) {
          root.position.set(homeX, 0.16, homeZ);
          this.state = 'parked';
          this.bounce = 0.16;
        }
      } else {
        bedPivot.rotation.z = THREE.MathUtils.lerp(bedPivot.rotation.z, 0, dt * 6);
      }
    },
  };
}

// Create playful 3D toy items to scoop, grab, splash & deliver
const sharedGiftTex = [
  createGiftTexture('#ef4444', '#fde047'),
  createGiftTexture('#3b82f6', '#ffffff'),
  createGiftTexture('#ec4899', '#fef08a'),
];

export const ITEM_TYPES = ['mango', 'duck', 'block', 'pebble', 'star', 'gift'];

export function createItemMesh(type) {
  const g = new THREE.Group();

  if (type === 'mango') {
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 14, 12),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.34 })
    );
    body.scale.set(0.92, 1.18, 0.88);
    body.position.y = 0.28;
    body.castShadow = true;
    g.add(body);
    const leaf = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.5 })
    );
    leaf.scale.set(1.5, 0.45, 0.7);
    leaf.position.set(0.12, 0.58, 0);
    leaf.rotation.z = -0.35;
    g.add(leaf);
  } else if (type === 'duck') {
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.3 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 12), yellowMat);
    body.scale.set(1.22, 0.86, 0.96);
    body.position.y = 0.22;
    body.castShadow = true;
    g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 12), yellowMat);
    head.position.set(0.2, 0.44, 0);
    head.castShadow = true;
    g.add(head);
    const beak = new THREE.Mesh(
      new THREE.ConeGeometry(0.07, 0.16, 10),
      new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4 })
    );
    beak.rotation.z = -Math.PI / 2;
    beak.position.set(0.39, 0.42, 0);
    g.add(beak);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111827 });
    [-0.08, 0.08].forEach((ez) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), eyeMat);
      eye.position.set(0.32, 0.49, ez);
      g.add(eye);
    });
  } else if (type === 'block') {
    const colors = [0xef4444, 0x3b82f6, 0x22c55e, 0xa855f7, 0xf97316];
    const c = colors[Math.floor(Math.random() * colors.length)];
    const cube = new THREE.Mesh(
      new THREE.BoxGeometry(0.44, 0.44, 0.44),
      new THREE.MeshStandardMaterial({ color: c, roughness: 0.38 })
    );
    cube.position.y = 0.22;
    cube.castShadow = true;
    g.add(cube);
  } else if (type === 'pebble') {
    const stoneColors = [0x94a3b8, 0x64748b, 0x78716c, 0x9ca3af];
    const rock = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.26, 1),
      new THREE.MeshStandardMaterial({
        color: stoneColors[Math.floor(Math.random() * stoneColors.length)],
        roughness: 0.72,
      })
    );
    rock.scale.set(1.15, 0.72, 0.96);
    rock.position.y = 0.19;
    rock.castShadow = true;
    g.add(rock);
  } else if (type === 'star') {
    const starShape = new THREE.Shape();
    const outerR = 0.28;
    const innerR = 0.13;
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      if (i === 0) starShape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else starShape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    starShape.closePath();
    const geo = new THREE.ExtrudeGeometry(starShape, {
      depth: 0.12,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.02,
      bevelSegments: 2,
    });
    geo.center();
    const star = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xd97706,
        emissiveIntensity: 0.2,
        roughness: 0.25,
        metalness: 0.35,
      })
    );
    star.position.y = 0.24;
    star.rotation.x = Math.PI * 0.18;
    star.castShadow = true;
    g.add(star);
  } else {
    const tex = sharedGiftTex[Math.floor(Math.random() * sharedGiftTex.length)];
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.42, 0.46),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4 })
    );
    box.position.y = 0.21;
    box.castShadow = true;
    g.add(box);
  }

  return g;
}

function createParticleSystem(scene) {
  const maxParticles = 220;
  const particles = [];
  const geo = new THREE.BoxGeometry(0.11, 0.11, 0.11);

  function spawn(x, y, z, count, colors, speed = 2.6, gravity = 7.5, size = 1) {
    for (let i = 0; i < count; i++) {
      if (particles.length >= maxParticles) {
        const old = particles.shift();
        scene.remove(old.mesh);
        old.mesh.material.dispose();
      }
      const c = colors[Math.floor(Math.random() * colors.length)];
      const mat = new THREE.MeshBasicMaterial({ color: c });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      const s = size * (0.65 + Math.random() * 0.7);
      mesh.scale.setScalar(s);
      scene.add(mesh);

      const angle = Math.random() * Math.PI * 2;
      const horiz = speed * (0.28 + Math.random() * 0.82);
      particles.push({
        mesh,
        vx: Math.cos(angle) * horiz,
        vy: speed * (0.65 + Math.random() * 0.9),
        vz: Math.sin(angle) * horiz,
        gravity,
        age: 0,
        life: 0.55 + Math.random() * 0.55,
        spin: (Math.random() - 0.5) * 9,
      });
    }
  }

  function spawnConfetti(x, y, z, count = 48) {
    spawn(
      x,
      y,
      z,
      count,
      [0xef4444, 0xfbbf24, 0x22c55e, 0x3b82f6, 0xec4899, 0xa855f7],
      4.4,
      5.2,
      1.35
    );
  }

  function update(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        scene.remove(p.mesh);
        p.mesh.material.dispose();
        particles.splice(i, 1);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += p.spin * dt;
      p.mesh.rotation.y += p.spin * 0.7 * dt;
      const fade = 1 - p.age / p.life;
      p.mesh.scale.setScalar(Math.max(0.01, fade));
    }
  }

  return { spawn, spawnConfetti, update };
}
