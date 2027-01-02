import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  unlockAudio,
  toggleSound,
  updateEngineSound,
  playHydraulicWhir,
  playHonk,
  playScoopSand,
  playDumpSand,
  playWaterSplash,
  playClank,
  playPop,
  playScoreNote,
  playFanfare,
  playSparkle,
  playWrongBeep,
  speakVietnamese,
} from './audio.js';
import {
  SANDBOX,
  ITEM_TYPES,
  createSandboxWorld,
  createItemMesh,
  isPointInWater,
} from './scene.js';
import { createRCVehicle } from './vehicles.js';

const CHEER_LINES = [
  'Giỏi quá Bé Mango ơi!',
  'Tuyệt vời quá Mango!',
  'Xe cẩu siêu đỉnh luôn!',
  'Hoan hô Bé Mango!',
];

const CAMERA_MODES = [
  { id: 'rc', label: 'RC' },
  { id: 'cabin', label: 'Trong xe' },
  { id: 'overview', label: 'Toàn cảnh' },
  { id: 'close', label: 'Cận' },
];

// DOM elements
const canvas = document.getElementById('game-canvas');
const btnModeExcavator = document.getElementById('btn-mode-excavator');
const btnModeCrane = document.getElementById('btn-mode-crane');
const btnCamera = document.getElementById('btn-camera');
const cameraLabel = document.getElementById('camera-label');
const btnSound = document.getElementById('btn-sound');
const soundIcon = document.getElementById('sound-icon');
const toyLoadText = document.getElementById('toy-load-text');
const sandLoadText = document.getElementById('sand-load-text');
const cheerBanner = document.getElementById('cheer-banner');
const cheerText = document.getElementById('cheer-text');
const errorBanner = document.getElementById('error-banner');
const errorText = document.getElementById('error-text');
const hintPill = document.getElementById('hint-pill');

const btnAction = document.getElementById('btn-action');
const actionIcon = document.getElementById('action-icon');
const actionLabel = document.getElementById('action-label');
const btnHonk = document.getElementById('btn-honk');
const btnSpawn = document.getElementById('btn-spawn');
const btnResetSand = document.getElementById('btn-reset-sand');
const btnReachIn = document.getElementById('btn-reach-in');
const btnReachOut = document.getElementById('btn-reach-out');
const reachInLabel = document.getElementById('reach-in-label');
const reachOutLabel = document.getElementById('reach-out-label');
const rightJoyLabel = document.getElementById('right-joy-label');
const btnAutoSand = document.getElementById('btn-auto-sand');
const btnAutoToy = document.getElementById('btn-auto-toy');
const btnAutoDump = document.getElementById('btn-auto-dump');

// Three.js Renderer & Scene
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;

const scene = new THREE.Scene();
const pmremGenerator = new THREE.PMREMGenerator(renderer);
const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
pmremGenerator.dispose();

const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.08, 120);
camera.position.set(0, 12.5, 16.5);

const world = createSandboxWorld(scene);
const vehicle = createRCVehicle(scene, { envMap: envTex });

// Camera orbit & zoom state
let cameraModeIdx = 0;
let userYawOffset = 0;
let userPitchOffset = 0;
let userZoomScale = 1.0;
const camTarget = new THREE.Vector3();
const desiredCamPos = new THREE.Vector3();
const desiredLookAt = new THREE.Vector3();

// Toy items list
const items = [];
let heldItem = null;
let actionAnimTimer = 0;
let actionAnimKind = null; // 'scoop' | 'dump'
// Realistic hydraulic bucket stroke (strictly within ~106° curl/open range — never flips 180°/360°!)
const BUCKET_ANGLE_HOLD = 0.65;
const BUCKET_ANGLE_READY = 0.05;
const BUCKET_ANGLE_DUMP = -1.20;
let bucketActionKind = null; // null | 'dump' | 'scoop'
let bucketActionTimer = 0;
let bucketActionDumped = false;
let cheerTimeout = null;
let hintTimeout = null;
let lastTrackSplashTime = 0;
let lastWaterToolSplash = 0;
let lastSandDigSound = 0;
let lastSandDigParticle = 0;
let shownScoopFullHint = false;

function showHint(text, duration = 2600) {
  if (!hintPill) return;
  hintPill.textContent = text;
  hintPill.style.opacity = '1';
  if (hintTimeout) clearTimeout(hintTimeout);
  hintTimeout = setTimeout(() => {
    hintPill.style.opacity = '0';
  }, duration);
}

function showCheer(text) {
  const msg = text || CHEER_LINES[Math.floor(Math.random() * CHEER_LINES.length)];
  cheerText.textContent = msg;
  cheerBanner.hidden = false;
  speakVietnamese(msg);
  if (cheerTimeout) clearTimeout(cheerTimeout);
  cheerTimeout = setTimeout(() => {
    cheerBanner.hidden = true;
  }, 3000);
}

function updateActionUI() {
  const hasLoad = Boolean(heldItem) || vehicle.sandFill > 0.2;
  if (vehicle.mode === 'excavator') {
    actionIcon.textContent = hasLoad ? '🪣' : '⛏️';
    actionLabel.textContent = hasLoad ? 'ĐỔ GÀU' : 'MÚC GÀU';
    rightJoyLabel.textContent = 'CẦN MÚC';
    reachInLabel.textContent = 'Thu';
    reachOutLabel.textContent = 'Vươn';
  } else {
    actionIcon.textContent = hasLoad ? '📦' : '🪝';
    actionLabel.textContent = hasLoad ? 'THẢ XUỐNG' : 'GẮP ĐỒ';
    rightJoyLabel.textContent = 'CẦN CẨU';
    reachInLabel.textContent = 'Kéo lên';
    reachOutLabel.textContent = 'Thả dây';
  }
  btnAction.classList.toggle('is-holding', hasLoad);
}

let errorTimeout = null;

function showWrongCargoError(truck) {
  playWrongBeep();
  truck.triggerErrorShake();
  const isToyTruck = truck.cargoType === 'toy';
  const msg = isToyTruck
    ? 'Ôi nhầm rồi! Xe này chỉ chở đồ chơi thôi nhé!'
    : 'Ôi nhầm rồi! Xe này chỉ chở cát thôi nhé!';
  if (errorText && errorBanner) {
    errorText.textContent = msg;
    errorBanner.hidden = false;
    // Re-trigger shake animation cleanly
    errorBanner.style.animation = 'none';
    void errorBanner.offsetWidth;
    errorBanner.style.animation = '';
    if (errorTimeout) clearTimeout(errorTimeout);
    errorTimeout = setTimeout(() => {
      errorBanner.hidden = true;
    }, 3100);
  }
  speakVietnamese(msg);
}

function updateTruckHUD() {
  if (toyLoadText) toyLoadText.textContent = `${world.toyTruck.loadCount}/${world.toyTruck.maxLoad}`;
  if (sandLoadText) sandLoadText.textContent = `${world.sandTruck.loadCount}/${world.sandTruck.maxLoad}`;
}

function isNearAnyTruck(x, z, minDist = 2.95) {
  for (const t of world.trucks) {
    if (Math.hypot(x - t.homeX, z - t.homeZ) < minDist) return true;
  }
  return false;
}

function findNearestParkedTruck(x, z, maxDist = 2.95) {
  let best = null;
  let bestDist = maxDist;
  for (const t of world.trucks) {
    if (t.state !== 'parked') continue;
    const bp = t.getBedWorldPos();
    const d = Math.hypot(x - bp.x, z - bp.z);
    if (d < bestDist) {
      bestDist = d;
      best = t;
    }
  }
  return best;
}

const ITEM_PHYSICS = {
  duck: { radius: 0.34, mass: 0.5, buoyancy: 1.35, bounciness: 0.38, friction: 4.5 },
  mango: { radius: 0.3, mass: 0.65, buoyancy: 1.12, bounciness: 0.32, friction: 3.6 },
  block: { radius: 0.32, mass: 1.15, buoyancy: 0.45, bounciness: 0.25, friction: 5.5 },
  pebble: { radius: 0.28, mass: 1.75, buoyancy: 0.15, bounciness: 0.22, friction: 4.2 },
  star: { radius: 0.3, mass: 0.9, buoyancy: 0.6, bounciness: 0.4, friction: 4.4 },
  gift: { radius: 0.34, mass: 0.85, buoyancy: 0.85, bounciness: 0.28, friction: 5.8 },
};

const MAX_ITEMS = 20;

function spawnItems(count = 10, dropFromSky = false) {
  const available = Math.max(0, MAX_ITEMS - items.length);
  const spawnCount = Math.min(count, available);
  if (spawnCount <= 0) return 0;

  for (let i = 0; i < spawnCount; i++) {
    // Make sure duckies often spawn near/in the pond for fun!
    const type =
      i < 2
        ? 'duck'
        : ITEM_TYPES[Math.floor(Math.random() * ITEM_TYPES.length)];
    const phys = ITEM_PHYSICS[type] || ITEM_PHYSICS.block;

    let x = 0;
    let z = 0;
    if (type === 'duck' && Math.random() < 0.72) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 0.65;
      x = SANDBOX.waterCenterX + Math.cos(a) * SANDBOX.waterRx * r;
      z = SANDBOX.waterCenterZ + Math.sin(a) * SANDBOX.waterRz * r;
    } else {
      for (let attempt = 0; attempt < 24; attempt++) {
        x = (Math.random() - 0.5) * (SANDBOX.width - 3.0);
        z = (Math.random() - 0.5) * (SANDBOX.depth - 3.0);
        const nearTruck = isNearAnyTruck(x, z, 2.95);
        const nearVehicle = Math.hypot(x - vehicle.x, z - vehicle.z) < 2.2;
        if (!nearTruck && !nearVehicle) break;
      }
    }

    const mesh = createItemMesh(type);
    const groundY = Math.max(world.getSandHeight(x, z), phys.buoyancy > 1.0 && isPointInWater(x, z) ? SANDBOX.waterLevel : -99);
    const y = dropFromSky ? groundY + 3.8 + Math.random() * 2.2 : groundY;
    mesh.position.set(x, y, z);
    mesh.rotation.y = Math.random() * Math.PI * 2;
    scene.add(mesh);

    items.push({
      type,
      mesh,
      x,
      y,
      z,
      vx: dropFromSky ? (Math.random() - 0.5) * 1.4 : 0,
      vy: dropFromSky ? -1.5 : 0,
      vz: dropFromSky ? (Math.random() - 0.5) * 1.4 : 0,
      rotVelX: dropFromSky ? (Math.random() - 0.5) * 3.5 : 0,
      rotVelZ: dropFromSky ? (Math.random() - 0.5) * 3.5 : 0,
      radius: phys.radius,
      mass: phys.mass,
      buoyancy: phys.buoyancy,
      bounciness: phys.bounciness,
      friction: phys.friction,
      inWater: isPointInWater(x, z),
      wasSubmerged: isPointInWater(x, z) && y <= SANDBOX.waterLevel + 0.08,
      bobOffset: Math.random() * Math.PI * 2,
      state: 'ground', // 'ground' | 'held'
    });
  }
  return spawnCount;
}

// Initial cheerful sandbox toys!
spawnItems(12, false);

// Input state (Dual RC Joysticks + Reach Buttons + Keyboard)
const input = {
  driveX: 0, // left/right steering
  driveY: 0, // forward/back drive (-1..1, +1 forward)
  armX: 0,   // turret rotate
  armY: 0,   // boom lift/lower
  reach: 0,  // -1 retract/raise cable, +1 extend/lower cable
};

const keys = new Set();

function setupJoystick(baseEl, knobEl, onChange) {
  let activePointerId = null;
  let rect = null;
  let maxRadius = 40;

  function applyStick(clientX, clientY) {
    if (!rect) rect = baseEl.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    knobEl.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
    onChange(dx / maxRadius, -dy / maxRadius);
  }

  function resetStick() {
    activePointerId = null;
    knobEl.style.transform = 'translate(0px, 0px)';
    onChange(0, 0);
  }

  baseEl.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    unlockAudio();
    if (activePointerId !== null) return;
    activePointerId = e.pointerId;
    rect = baseEl.getBoundingClientRect();
    maxRadius = Math.max(26, rect.width * 0.34);
    baseEl.setPointerCapture(e.pointerId);
    applyStick(e.clientX, e.clientY);
  });

  baseEl.addEventListener('pointermove', (e) => {
    if (e.pointerId !== activePointerId) return;
    e.preventDefault();
    applyStick(e.clientX, e.clientY);
  });

  baseEl.addEventListener('pointerup', (e) => {
    if (e.pointerId !== activePointerId) return;
    e.preventDefault();
    resetStick();
  });

  baseEl.addEventListener('pointercancel', (e) => {
    if (e.pointerId !== activePointerId) return;
    resetStick();
  });
}

setupJoystick(
  document.getElementById('joy-drive'),
  document.getElementById('joy-drive-knob'),
  (x, y) => {
    input.driveX = x;
    input.driveY = y;
  }
);

setupJoystick(
  document.getElementById('joy-arm'),
  document.getElementById('joy-arm-knob'),
  (x, y) => {
    input.armX = x;
    input.armY = y;
  }
);

function bindHoldReach(el, dir) {
  const start = (e) => {
    e.preventDefault();
    unlockAudio();
    input.reach = dir;
    el.classList.add('is-pressed');
  };
  const end = () => {
    if (input.reach === dir) input.reach = 0;
    el.classList.remove('is-pressed');
  };
  el.addEventListener('pointerdown', start);
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('pointerleave', end);
}

bindHoldReach(btnReachIn, -1);
bindHoldReach(btnReachOut, 1);

const toolWorldVel = new THREE.Vector3();

function releaseBucketLoad(toolPos) {
  const targetTruck = findNearestParkedTruck(toolPos.x, toolPos.z, 2.95);
  const bedPos = targetTruck ? targetTruck.getBedWorldPos() : null;
  let acceptedToy = false;
  let rejectedWrong = false;

  if (heldItem) {
    const item = heldItem;
    heldItem = null;
    const anchor = vehicle.getHoldAnchor();
    anchor.remove(item.mesh);
    vehicle.kickSuspension(0.28);

    if (targetTruck && targetTruck.cargoType === 'toy') {
      // Correct! Toy goes into the Toy Truck!
      const idx = items.indexOf(item);
      if (idx !== -1) items.splice(idx, 1);
      targetTruck.addCargoVisual(item.mesh);
      handleTruckScored(targetTruck, bedPos);
      acceptedToy = true;
    } else if (targetTruck && targetTruck.cargoType === 'sand') {
      // WRONG TRUCK! Sand truck rejects toys with error alert & bounces toy back onto sand
      rejectedWrong = true;
      showWrongCargoError(targetTruck);
      const outAngle = Math.atan2(vehicle.z - targetTruck.homeZ, vehicle.x - targetTruck.homeX);
      const dropX = THREE.MathUtils.clamp(targetTruck.homeX + Math.cos(outAngle) * 2.4, -SANDBOX.halfW + 0.7, SANDBOX.halfW - 0.7);
      const dropZ = THREE.MathUtils.clamp(targetTruck.homeZ + Math.sin(outAngle) * 2.4, -SANDBOX.halfD + 0.7, SANDBOX.halfD - 0.7);
      item.x = dropX;
      item.z = dropZ;
      item.y = Math.max(toolPos.y, world.getSandHeight(dropX, dropZ) + 0.8);
      item.vx = Math.cos(outAngle) * 2.2;
      item.vy = 1.6;
      item.vz = Math.sin(outAngle) * 2.2;
      item.rotVelX = (Math.random() - 0.5) * 5.0;
      item.rotVelZ = (Math.random() - 0.5) * 5.0;
      item.wasSubmerged = false;
      item.state = 'ground';
      item.mesh.scale.setScalar(1);
      item.mesh.position.set(item.x, item.y, item.z);
      scene.add(item.mesh);
    } else {
      const dropX = THREE.MathUtils.clamp(toolPos.x, -SANDBOX.halfW + 0.7, SANDBOX.halfW - 0.7);
      const dropZ = THREE.MathUtils.clamp(toolPos.z, -SANDBOX.halfD + 0.7, SANDBOX.halfD - 0.7);
      item.x = dropX;
      item.z = dropZ;
      item.y = Math.max(toolPos.y, world.getSandHeight(dropX, dropZ) + 0.35);
      // Inherit real release momentum from moving bucket/claw!
      item.vx = THREE.MathUtils.clamp(toolWorldVel.x * 0.55, -4.5, 4.5);
      item.vy = THREE.MathUtils.clamp(toolWorldVel.y * 0.45 - 0.6, -3.0, 2.5);
      item.vz = THREE.MathUtils.clamp(toolWorldVel.z * 0.55, -4.5, 4.5);
      item.rotVelX = (Math.random() - 0.5) * 4.5;
      item.rotVelZ = (Math.random() - 0.5) * 4.5;
      item.wasSubmerged = false;
      item.state = 'ground';
      item.mesh.scale.setScalar(1);
      item.mesh.position.set(item.x, item.y, item.z);
      scene.add(item.mesh);
      playDumpSand();
    }
  }

  if (vehicle.sandFill > 0.2) {
    vehicle.kickSuspension(0.22);
    const fillAmount = vehicle.sandFill;
    if (targetTruck && targetTruck.cargoType === 'sand') {
      // Correct! Sand goes into the Sand Truck!
      targetTruck.setSandLevel((targetTruck.loadCount + 1) / targetTruck.maxLoad);
      handleTruckScored(targetTruck, bedPos);
    } else if (targetTruck && targetTruck.cargoType === 'toy') {
      // If bucket was carrying ONLY sand (not delivering a toy), reject & alert wrong truck!
      if (true) {
        showWrongCargoError(targetTruck);
        world.spawnParticles(
          toolPos.x,
          Math.max(toolPos.y, world.getSandHeight(toolPos.x, toolPos.z) + 0.35),
          toolPos.z,
          16,
          [0xfbbf24, 0xfde68a, 0xef4444],
          2.6,
          8.5,
          0.95
        );
      }
    } else {
      const dropX = THREE.MathUtils.clamp(toolPos.x, -SANDBOX.halfW + 0.8, SANDBOX.halfW - 0.8);
      const dropZ = THREE.MathUtils.clamp(toolPos.z, -SANDBOX.halfD + 0.8, SANDBOX.halfD - 0.8);
      if (isPointInWater(dropX, dropZ)) {
        playWaterSplash(0.95);
        world.spawnRipple(dropX, dropZ, 2.6);
        world.spawnParticles(dropX, SANDBOX.waterLevel + 0.08, dropZ, 18, [0x38bdf8, 0xfde68a, 0xffffff], 2.8, 8.0, 0.95);
      } else {
        world.deformSand(dropX, dropZ, 1.35, 0.26 * fillAmount, { passes: 3 });
        playDumpSand();
        world.spawnParticles(
          dropX,
          Math.max(toolPos.y, world.getSandHeight(dropX, dropZ) + 0.35),
          dropZ,
          24,
          [0xfbbf24, 0xfde68a, 0xd97706],
          2.6,
          9.2,
          1.0
        );
      }
    }
    vehicle.setSandFill(0);
    shownScoopFullHint = false;
  }

  updateActionUI();
}

// Primary Action: Excavator opens/curls bucket realistically (~105° hydraulic stroke); Crane grabs/drops!
function triggerPrimaryAction() {
  unlockAudio();
  const toolPos = vehicle.getToolWorldPos();

  if (vehicle.mode === 'excavator') {
    const sandY = world.getSandHeight(toolPos.x, toolPos.z);
    const hasLoad = Boolean(heldItem) || vehicle.sandFill > 0.2;
    const isLowEmpty = !hasLoad && toolPos.y <= sandY + 0.55;
    bucketActionKind = isLowEmpty ? 'scoop' : 'dump';
    bucketActionTimer = 0;
    bucketActionDumped = false;
    playHydraulicWhir(0.9);
    if (!hasLoad && !isLowEmpty) {
      showHint('Hạ cần múc xuống cát để múc nhé! ⬇️🏖️');
    }
    return;
  }

  // Crane mode: grapple claw grab/release
  const hasLoad = Boolean(heldItem) || vehicle.sandFill > 0.2;
  if (!hasLoad) {
    actionAnimKind = 'scoop';
    actionAnimTimer = 0.45;
    vehicle.clawOpen = 0.08;
    playClank(true);

    let bestItem = null;
    let bestDist = 1.55;
    for (const it of items) {
      if (it.state !== 'ground') continue;
      const dHoriz = Math.hypot(it.x - toolPos.x, it.z - toolPos.z);
      const dVert = Math.abs(it.y - toolPos.y);
      if (dHoriz < bestDist && dVert < 2.2) {
        bestDist = dHoriz;
        bestItem = it;
      }
    }

    if (bestItem) {
      bestItem.state = 'held';
      heldItem = bestItem;
      const anchor = vehicle.getHoldAnchor();
      scene.remove(bestItem.mesh);
      anchor.add(bestItem.mesh);
      bestItem.mesh.position.set(0, 0, 0);
      bestItem.mesh.rotation.set(0, 0, 0);
      playPop();
      if (bestItem.inWater) {
        playWaterSplash(0.8);
        world.spawnRipple(bestItem.x, bestItem.z, 2.5);
        world.spawnParticles(bestItem.x, SANDBOX.waterLevel + 0.1, bestItem.z, 12, [0x7dd3fc, 0xe0f2fe, 0xffffff], 2.4, 7.5, 0.9);
      }
      world.showTargetRing(bestItem.x, bestItem.z);
      showHint('Đem thả vào Xe Chở Đồ Chơi nhé! 🧸🚚');
      updateActionUI();
      return;
    }

    if (isPointInWater(toolPos.x, toolPos.z, 0.15) && toolPos.y < SANDBOX.waterLevel + 0.85) {
      playWaterSplash(1.1);
      world.spawnRipple(toolPos.x, toolPos.z, 3.2);
      world.spawnParticles(toolPos.x, SANDBOX.waterLevel + 0.08, toolPos.z, 20, [0x38bdf8, 0xbae6fd, 0xffffff], 3.2, 8.2, 1.05);
      showHint('Tõm! Bắn nước vui quá đi! 💦');
      updateActionUI();
      return;
    }

    playClank(false);
    showHint('Đưa càng gắp lại gần đồ chơi rồi bấm GẮP nhé! 🪝');
    updateActionUI();
    return;
  }

  actionAnimKind = 'dump';
  actionAnimTimer = 0.45;
  vehicle.clawOpen = 0.75;
  playClank(false);
  releaseBucketLoad(toolPos);
}

function handleTruckScored(truck, bedPos) {
  truck.loadCount += 1;
  if (truck.cargoType === 'sand') {
    truck.setSandLevel(truck.loadCount / truck.maxLoad);
  }
  updateTruckHUD();
  playScoreNote(truck.loadCount);
  world.spawnParticles(bedPos.x, bedPos.y + 0.4, bedPos.z, 18, [0xfbbf24, 0x34d399, 0x60a5fa, 0xf472b6], 3.2, 6.2, 1.1);

  const truckName = truck.cargoType === 'toy' ? 'Xe Đồ Chơi 🧸' : 'Xe Chở Cát 🏖️';

  if (truck.loadCount >= truck.maxLoad) {
    truck.state = 'leaving';
    truck.stateTimer = 0;
    playHonk();
    playFanfare();
    world.spawnConfetti(bedPos.x, bedPos.y + 1.1, bedPos.z, 54);
    showCheer();
    if (truck.cargoType === 'toy' && items.length < 8) {
      spawnItems(6, true);
    }
    setTimeout(() => {
      updateTruckHUD();
    }, 2400);
  } else {
    showHint(`Tuyệt! ${truckName} đã có ${truck.loadCount}/${truck.maxLoad}! 🚚`);
  }
}

// Vehicle Mode Switcher
function setMode(nextMode) {
  unlockAudio();
  if (vehicle.mode === nextMode) return;
  bucketActionKind = null;
  bucketActionTimer = 0;
  bucketActionDumped = false;
  if (heldItem || vehicle.sandFill > 0.2) {
    releaseBucketLoad(vehicle.getToolWorldPos());
  }
  vehicle.setMode(nextMode);
  btnModeExcavator.classList.toggle('is-active', nextMode === 'excavator');
  btnModeCrane.classList.toggle('is-active', nextMode === 'crane');
  playSparkle();
  showHint(
    nextMode === 'excavator'
      ? 'Hạ gàu xuống cát để múc, bấm 🪣 ĐỔ GÀU khi qua xe tải nhé!'
      : 'Đã đổi sang Xe Cẩu gắp đồ! 🏗️'
  );
  updateActionUI();
}

btnModeExcavator.addEventListener('click', () => setMode('excavator'));
btnModeCrane.addEventListener('click', () => setMode('crane'));

btnAction.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  triggerPrimaryAction();
});

btnHonk.addEventListener('click', () => {
  unlockAudio();
  playHonk();
  world.trucks.forEach((t) => {
    t.bounce = 0.2;
  });
  showHint('Bíp-Bíp! Xin chào Bé Mango! 📣');
});

btnSpawn.addEventListener('click', () => {
  unlockAudio();
  const added = spawnItems(5, true);
  if (added > 0) {
    playSparkle();
    showHint(`Thả thêm ${added} đồ chơi! (${items.length}/${MAX_ITEMS}) ✨`);
  } else {
    showHint(`Bãi cát đủ ${MAX_ITEMS} đồ chơi rồi! Múc bớt vào xe nhé! 🧸`);
  }
});

btnResetSand.addEventListener('click', () => {
  unlockAudio();
  world.resetSand();
  playSparkle();
  world.spawnParticles(0, 0.8, 0, 24, [0xfbbf24, 0xfde68a, 0x38bdf8], 3.5, 6.0, 1.0);
  showHint('Đã san phẳng bãi cát mới tinh! 🏖️');
});

btnCamera.addEventListener('click', () => {
  unlockAudio();
  cameraModeIdx = (cameraModeIdx + 1) % CAMERA_MODES.length;
  userYawOffset = 0;
  userPitchOffset = 0;
  userZoomScale = 1.0;
  const activeMode = CAMERA_MODES[cameraModeIdx];
  cameraLabel.textContent = activeMode.label;
  const isCabin = activeMode.id === 'cabin';
  vehicle.setCabinView(isCabin);
  if (isCabin) {
    vehicle.getCabinCameraVectors(desiredCamPos, desiredLookAt, 0, 0);
    camera.position.copy(desiredCamPos);
    camTarget.copy(desiredLookAt);
  }
  playPop();
  showHint(
    isCabin
      ? 'Góc nhìn trong cabin lái xe! Kéo màn hình để ngó quanh nhé! 🚜'
      : `Góc nhìn: ${activeMode.label} 🎥`
  );
});

btnSound.addEventListener('click', () => {
  const on = toggleSound();
  soundIcon.textContent = on ? '🔊' : '🔇';
  btnSound.setAttribute('aria-pressed', String(on));
  if (on) {
    unlockAudio();
    playPop();
  }
});

// Prevent iOS Safari browser-level pinch zoom & double-tap zoom so UI never locks zoomed in
document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });
document.addEventListener('gesturechange', (e) => e.preventDefault(), { passive: false });
document.addEventListener('gestureend', (e) => e.preventDefault(), { passive: false });

document.addEventListener(
  'touchmove',
  (e) => {
    if (e.touches.length > 1) {
      e.preventDefault();
    }
  },
  { passive: false }
);

let lastGlobalTouchEnd = 0;
document.addEventListener(
  'touchend',
  (e) => {
    const now = performance.now();
    const isButton = e.target && e.target.closest && e.target.closest('button');
    if (!isButton && now - lastGlobalTouchEnd <= 320) {
      e.preventDefault();
    }
    lastGlobalTouchEnd = now;
  },
  { passive: false }
);

// Canvas multi-touch orbit, 3D pinch-to-zoom, wheel zoom & playful tap interaction
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const canvasPointers = new Map();
let lastPinchDist = null;
let camDragMoved = 0;
let pinchUsed = false;

function getPinchDistance() {
  const pts = Array.from(canvasPointers.values());
  if (pts.length < 2) return null;
  return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
}

canvas.addEventListener('pointerdown', (e) => {
  unlockAudio();
  canvasPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  canvas.setPointerCapture(e.pointerId);
  if (canvasPointers.size === 1) {
    camDragMoved = 0;
    pinchUsed = false;
    lastPinchDist = null;
  } else if (canvasPointers.size === 2) {
    pinchUsed = true;
    lastPinchDist = getPinchDistance();
  }
});

canvas.addEventListener('pointermove', (e) => {
  if (!canvasPointers.has(e.pointerId)) return;
  const prev = canvasPointers.get(e.pointerId);
  const dx = e.clientX - prev.x;
  const dy = e.clientY - prev.y;
  prev.x = e.clientX;
  prev.y = e.clientY;

  if (canvasPointers.size === 2) {
    const dist = getPinchDistance();
    if (lastPinchDist && dist && dist > 10) {
      const ratio = lastPinchDist / dist;
      userZoomScale = THREE.MathUtils.clamp(userZoomScale * ratio, 0.55, 1.65);
    }
    lastPinchDist = dist;
    return;
  }

  if (canvasPointers.size === 1 && !pinchUsed) {
    camDragMoved += Math.hypot(dx, dy);
    userYawOffset -= dx * 0.0055;
    userPitchOffset = THREE.MathUtils.clamp(userPitchOffset + dy * 0.004, -0.35, 0.45);
  }
});

function endCanvasPointer(e, allowTap) {
  if (!canvasPointers.has(e.pointerId)) return;
  const remaining = canvasPointers.size - 1;
  canvasPointers.delete(e.pointerId);

  if (remaining < 2) {
    lastPinchDist = null;
  }

  if (allowTap && remaining === 0 && !pinchUsed && camDragMoved < 10) {
    ndc.x = (e.clientX / window.innerWidth) * 2 - 1;
    ndc.y = -(e.clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);

    // 1. Tap directly on a toy -> vehicle drives right to THAT toy and scoops it!
    const groundItems = items.filter((it) => it.state === 'ground');
    if (groundItems.length > 0) {
      const toyHits = raycaster.intersectObjects(
        groundItems.map((it) => it.mesh),
        true
      );
      if (toyHits.length > 0) {
        let hitObj = toyHits[0].object;
        const tappedToy = groundItems.find((it) => {
          let cur = hitObj;
          while (cur) {
            if (cur === it.mesh) return true;
            cur = cur.parent;
          }
          return false;
        });
        if (tappedToy) {
          startAutoToy({ targetItem: tappedToy });
          return;
        }
      }
    }

    // 2. Tap on either Dump Truck (Toy Truck or Sand Truck) -> vehicle drives over to THAT truck and dumps!
    for (const truck of world.trucks) {
      const truckHits = raycaster.intersectObject(truck.root, true);
      if (truckHits.length > 0) {
        playHonk();
        truck.bounce = 0.22;
        startAutoDump({ targetTruck: truck, force: true });
        return;
      }
    }

    // 3. Kid-friendly generous tap radius near a toy on sand/water (easy for little fingers on iPhone/iPad!)
    const surfaceHits = raycaster.intersectObjects([world.waterMesh, world.sandMesh], false);
    if (surfaceHits.length > 0) {
      const p = surfaceHits[0].point;
      let nearToy = null;
      let nearDist = 0.95;
      for (const it of groundItems) {
        const d = Math.hypot(it.x - p.x, it.z - p.z);
        if (d < nearDist) {
          nearDist = d;
          nearToy = it;
        }
      }
      if (nearToy) {
        startAutoToy({ targetItem: nearToy });
        return;
      }

      if (surfaceHits[0].object === world.waterMesh && isPointInWater(p.x, p.z)) {
        playWaterSplash(0.8);
        world.spawnRipple(p.x, p.z, 2.6);
        world.spawnParticles(p.x, SANDBOX.waterLevel + 0.06, p.z, 12, [0x38bdf8, 0xbae6fd, 0xffffff], 2.4, 7.6, 0.9);
        return;
      }

      // 4. Tap directly on dry sand -> excavator drives over and scoops sand right at that spot!
      const tapX = THREE.MathUtils.clamp(p.x, -SANDBOX.halfW + 0.85, SANDBOX.halfW - 0.85);
      const tapZ = THREE.MathUtils.clamp(p.z, -SANDBOX.halfD + 0.85, SANDBOX.halfD - 0.85);
      if (!isPointInWater(tapX, tapZ, 0.15) && !isNearAnyTruck(tapX, tapZ, 2.2)) {
        startAutoSand({ targetSpot: { x: tapX, z: tapZ } });
      } else {
        world.showTargetRing(p.x, p.z);
      }
    }
  }
}

canvas.addEventListener('pointerup', (e) => endCanvasPointer(e, true));
canvas.addEventListener('pointercancel', (e) => endCanvasPointer(e, false));

canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    const factor = e.deltaY > 0 ? 1.07 : 0.93;
    userZoomScale = THREE.MathUtils.clamp(userZoomScale * factor, 0.55, 1.65);
  },
  { passive: false }
);

// Keyboard support for desktop testing & play
window.addEventListener('keydown', (e) => {
  if (e.repeat && (e.code === 'Space' || e.code === 'KeyH' || e.code === 'KeyC')) return;
  keys.add(e.code);
  if (e.code === 'Space') {
    e.preventDefault();
    triggerPrimaryAction();
  } else if (e.code === 'KeyH') {
    playHonk();
    world.trucks.forEach((t) => {
      t.bounce = 0.2;
    });
  } else if (e.code === 'Digit1') {
    setMode('excavator');
  } else if (e.code === 'Digit2') {
    setMode('crane');
  } else if (e.code === 'KeyC') {
    btnCamera.click();
  }
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
});

// Responsive resize handling (iPad mini 6 & iPhone portrait/landscape)
function handleResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = w < h ? 58 : 45;
  camera.updateProjectionMatrix();
}

window.addEventListener('resize', handleResize);
window.addEventListener('orientationchange', () => setTimeout(handleResize, 120));
handleResize();
updateActionUI();
updateTruckHUD();

// ------------------------------------------------------------------
// Quick One-Tap Auto-Pilot (Tự múc cát · Tự múc đồ · Tự đổ vào xe)
// ------------------------------------------------------------------
const autoPilot = {
  kind: null, // 'sand' | 'toy' | 'dump' | null
  phase: null,
  timer: 0,
  targetX: 0,
  targetZ: 0,
  targetItem: null,
  chainDump: false,
};

function wrapAngle(a) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

function updateQuickButtonsUI() {
  if (btnAutoSand) btnAutoSand.classList.toggle('is-running', autoPilot.kind === 'sand' && !autoPilot.chainDump);
  if (btnAutoToy) btnAutoToy.classList.toggle('is-running', autoPilot.kind === 'toy' && !autoPilot.chainDump);
  if (btnAutoDump) btnAutoDump.classList.toggle('is-running', autoPilot.kind === 'dump' || autoPilot.chainDump);
}

function cancelAutoPilot(silent = false) {
  if (!autoPilot.kind) return;
  autoPilot.kind = null;
  autoPilot.phase = null;
  autoPilot.targetItem = null;
  autoPilot.chainDump = false;
  autoPilot.timer = 0;
  updateQuickButtonsUI();
  if (!silent) {
    showHint('Đã chuyển sang tự lái bằng tay! 🎮', 1600);
  }
}

function clampToDriveBounds(x, z, margin = 1.75) {
  return {
    x: THREE.MathUtils.clamp(x, -SANDBOX.halfW + margin, SANDBOX.halfW - margin),
    z: THREE.MathUtils.clamp(z, -SANDBOX.halfD + margin, SANDBOX.halfD - margin),
  };
}

// Compute a valid vehicle parking spot at ideal arm reach from (tx, tz)
function computeStandSpot(tx, tz, idealDist, avoidTruck = true) {
  const baseAngle = Math.atan2(vehicle.z - tz, vehicle.x - tx);
  const offsets = [0, 0.45, -0.45, 0.9, -0.9, 1.4, -1.4, 2.0, -2.0, Math.PI];
  let best = null;
  let bestScore = Infinity;

  for (const off of offsets) {
    const a = baseAngle + off;
    const rawX = tx + Math.cos(a) * idealDist;
    const rawZ = tz + Math.sin(a) * idealDist;
    const c = clampToDriveBounds(rawX, rawZ, 1.7);
    const actualDist = Math.hypot(c.x - tx, c.z - tz);
    if (actualDist < idealDist - 0.85 || actualDist > idealDist + 0.9) continue;

    if (avoidTruck && isNearAnyTruck(c.x, c.z, 2.95)) continue;

    const waterPenalty = isPointInWater(c.x, c.z, 0.1) ? 2.4 : 0;
    const travelDist = Math.hypot(c.x - vehicle.x, c.z - vehicle.z);
    const score = travelDist + waterPenalty + Math.abs(actualDist - idealDist) * 2.5;
    if (score < bestScore) {
      bestScore = score;
      best = c;
    }
  }

  if (best) return best;
  // Fallback toward center of sandbox
  const toCenter = Math.atan2(-tz, -tx);
  return clampToDriveBounds(tx + Math.cos(toCenter) * idealDist, tz + Math.sin(toCenter) * idealDist, 1.7);
}

// Find a genuine dry sand mound in the sandbox to drive to and dig
function findBestSandMound() {
  let best = null;
  let bestScore = -Infinity;
  for (let x = -SANDBOX.halfW + 1.5; x <= SANDBOX.halfW - 1.5; x += 1.2) {
    for (let z = -SANDBOX.halfD + 1.5; z <= SANDBOX.halfD - 1.5; z += 1.2) {
      if (isPointInWater(x, z, 0.65)) continue;
      if (isNearAnyTruck(x, z, 3.1)) continue;
      const h = world.getSandHeight(x, z);
      const dVeh = Math.hypot(x - vehicle.x, z - vehicle.z);
      // Prefer high mounds that are reasonably nearby (not directly under chassis)
      const tooClosePenalty = dVeh < 2.2 ? 0.5 : 0;
      const score = h * 3.5 - dVeh * 0.12 - tooClosePenalty;
      if (score > bestScore) {
        bestScore = score;
        best = { x, z };
      }
    }
  }
  return best || { x: -1.8, z: 2.3 };
}

function findNearestGroundToy() {
  let best = null;
  let bestDist = Infinity;
  for (const it of items) {
    if (it.state !== 'ground') continue;
    const d = Math.hypot(it.x - vehicle.x, it.z - vehicle.z);
    if (d < bestDist) {
      bestDist = d;
      best = it;
    }
  }
  return best;
}

function startAutoSand({ targetSpot = null, chainDump = false, silentVoice = false } = {}) {
  unlockAudio();
  if (!targetSpot && autoPilot.kind === 'sand' && !chainDump && !autoPilot.chainDump) {
    cancelAutoPilot();
    return;
  }
  if (vehicle.mode !== 'excavator') {
    setMode('excavator');
  }
  const spot = targetSpot
    ? {
        x: THREE.MathUtils.clamp(targetSpot.x, -SANDBOX.halfW + 0.85, SANDBOX.halfW - 0.85),
        z: THREE.MathUtils.clamp(targetSpot.z, -SANDBOX.halfD + 0.85, SANDBOX.halfD - 0.85),
      }
    : findBestSandMound();
  const stand = computeStandSpot(spot.x, spot.z, 3.25, true);
  autoPilot.kind = 'sand';
  autoPilot.phase = 'drive';
  autoPilot.timer = 0;
  autoPilot.targetX = spot.x;
  autoPilot.targetZ = spot.z;
  autoPilot.standX = stand.x;
  autoPilot.standZ = stand.z;
  autoPilot.targetItem = null;
  autoPilot.targetTruck = null;
  autoPilot.chainDump = chainDump;
  shownScoopFullHint = false;
  world.showTargetRing(spot.x, spot.z);
  updateQuickButtonsUI();
  if (!silentVoice) {
    showHint('Xe đang chạy tới chỗ cát đó để múc nhé! ⛏️');
    speakVietnamese('Xe đang tự múc cát nhé Bé Mango!');
  }
}

function startAutoToy({ targetItem = null, chainDump = false, silentVoice = false } = {}) {
  unlockAudio();
  if (!targetItem && autoPilot.kind === 'toy' && !chainDump && !autoPilot.chainDump) {
    cancelAutoPilot();
    return;
  }
  if (heldItem) {
    startAutoDump({ targetTruck: world.toyTruck, force: true });
    return;
  }
  let target = targetItem && targetItem.state === 'ground' ? targetItem : findNearestGroundToy();
  if (!target) {
    spawnItems(5, true);
    target = findNearestGroundToy();
  }
  if (!target) return;
  const idealDist = vehicle.mode === 'crane' ? 3.55 : 3.2;
  const stand = computeStandSpot(target.x, target.z, idealDist, true);
  autoPilot.kind = 'toy';
  autoPilot.phase = 'drive';
  autoPilot.timer = 0;
  autoPilot.targetItem = target;
  autoPilot.targetTruck = null;
  autoPilot.targetX = target.x;
  autoPilot.targetZ = target.z;
  autoPilot.standX = stand.x;
  autoPilot.standZ = stand.z;
  autoPilot.chainDump = chainDump;
  world.showTargetRing(target.x, target.z);
  updateQuickButtonsUI();
  if (!silentVoice) {
    showHint('Xe đang chạy tới đồ chơi để múc nào! 🧸');
    speakVietnamese('Xe đi múc đồ chơi nào!');
  }
}

function startAutoDump({ targetTruck = null, force = false } = {}) {
  unlockAudio();
  if (!force && (autoPilot.kind === 'dump' || autoPilot.chainDump)) {
    cancelAutoPilot();
    return;
  }
  const hasToy = Boolean(heldItem);
  const hasSand = vehicle.sandFill > 0.2;
  const hasLoad = hasToy || hasSand;

  if (!hasLoad) {
    showHint('Đem đổ vào xe tải thôi! 🚚');
    speakVietnamese('Đem đổ vào xe tải thôi!');
    if (targetTruck && targetTruck.cargoType === 'toy') {
      startAutoToy({ chainDump: true, silentVoice: true });
    } else if (targetTruck && targetTruck.cargoType === 'sand') {
      startAutoSand({ chainDump: true, silentVoice: true });
    } else if (vehicle.mode === 'excavator') {
      startAutoSand({ chainDump: true, silentVoice: true });
    } else {
      startAutoToy({ chainDump: true, silentVoice: true });
    }
    return;
  }

  // Pick matching truck automatically if none explicitly tapped
  const chosenTruck = targetTruck || (hasToy ? world.toyTruck : world.sandTruck);
  const bedPos = chosenTruck.getBedWorldPos();
  const idealDist = vehicle.mode === 'crane' ? 3.65 : 3.35;
  const stand = computeStandSpot(bedPos.x, bedPos.z, idealDist, true);
  autoPilot.kind = 'dump';
  autoPilot.phase = 'drive';
  autoPilot.timer = 0;
  autoPilot.targetItem = null;
  autoPilot.targetTruck = chosenTruck;
  autoPilot.targetX = bedPos.x;
  autoPilot.targetZ = bedPos.z;
  autoPilot.standX = stand.x;
  autoPilot.standZ = stand.z;
  autoPilot.chainDump = false;
  world.showTargetRing(bedPos.x, bedPos.z);
  updateQuickButtonsUI();
  const destLabel = chosenTruck.cargoType === 'toy' ? 'Xe Đồ Chơi 🧸' : 'Xe Chở Cát 🏖️';
  showHint(`Xe đang chạy tới ${destLabel} để đổ hàng! 🚚`);
  speakVietnamese('Đem đổ vào xe tải thôi!');
}

if (btnAutoSand) btnAutoSand.addEventListener('click', () => startAutoSand());
if (btnAutoToy) btnAutoToy.addEventListener('click', () => startAutoToy());
if (btnAutoDump) btnAutoDump.addEventListener('click', () => startAutoDump());

function stepAutoPilot(dt, toolPos) {
  const out = { driveX: 0, driveY: 0, armX: 0, armY: 0, reach: 0 };
  if (!autoPilot.kind) return out;

  autoPilot.timer += dt;

  // Drive cleanly to waypoint (wx, wz) with obstacle avoidance around BOTH parked trucks,
  // while simultaneously aiming turret toward (aimX, aimZ) and holding arm safely lifted!
  const driveToSpot = (wx, wz, aimX, aimZ, desiredBoom, desiredStick) => {
    let dx = wx - vehicle.x;
    let dz = wz - vehicle.z;
    const distToSpot = Math.hypot(dx, dz);

    // Gentle steering repulsion around any parked truck along the path
    if (distToSpot > 1.2) {
      for (const t of world.trucks) {
        if (t.state !== 'parked') continue;
        const tx = vehicle.x - t.homeX;
        const tz = vehicle.z - t.homeZ;
        const tDist = Math.hypot(tx, tz);
        if (tDist < 3.4 && tDist > 0.01) {
          const push = (3.4 - tDist) * 1.4;
          dx += (tx / tDist) * push;
          dz += (tz / tDist) * push;
        }
      }
    }

    const driveYaw = Math.atan2(-dz, dx);
    const headingErr = wrapAngle(driveYaw - vehicle.heading);

    // Aim turret toward final target while driving
    const aimYaw = Math.atan2(-(aimZ - vehicle.z), aimX - vehicle.x);
    const turretErr = wrapAngle(aimYaw - (vehicle.heading + vehicle.turretAngle));
    out.armX = THREE.MathUtils.clamp(-turretErr * 2.5, -1, 1);

    if (distToSpot > 0.42) {
      out.driveX = THREE.MathUtils.clamp(-headingErr * 1.85, -1, 1);
      if (Math.abs(headingErr) < 0.72) {
        out.driveY = THREE.MathUtils.clamp(distToSpot * 0.75, 0.35, 1.0);
      } else if (Math.abs(headingErr) > 2.45 && distToSpot < 2.2) {
        // Short reverse if parking spot is directly behind
        out.driveX = THREE.MathUtils.clamp(wrapAngle(headingErr - Math.PI) * 1.4, -1, 1);
        out.driveY = -0.65;
      }
    }

    if (vehicle.mode === 'excavator') {
      const boomErr = desiredBoom - vehicle.boomAngle;
      const stickErr = desiredStick - vehicle.stickAngle;
      if (Math.abs(boomErr) > 0.04) out.armY = THREE.MathUtils.clamp(boomErr * 3.0, -1, 1);
      if (Math.abs(stickErr) > 0.04) out.reach = THREE.MathUtils.clamp(-stickErr * 2.5, -1, 1);
    } else {
      const boomErr = desiredBoom - vehicle.craneBoomAngle;
      if (Math.abs(boomErr) > 0.04) out.armY = THREE.MathUtils.clamp(boomErr * 2.6, -1, 1);
      if (vehicle.cableLength > 2.0) out.reach = -0.95;
    }

    return { distToSpot, turretErr };
  };

  // Helper to aim turret & stick/boom directly at (tx, tz) once parked
  const aimArmAt = (tx, tz) => {
    const dx = tx - vehicle.x;
    const dz = tz - vehicle.z;
    const dist = Math.hypot(dx, dz);
    const desiredYaw = Math.atan2(-dz, dx);
    const turretErr = wrapAngle(desiredYaw - (vehicle.heading + vehicle.turretAngle));
    out.armX = THREE.MathUtils.clamp(-turretErr * 2.8, -1, 1);
    return { dist, turretErr };
  };

  // ----------------------------------------------------------------
  // 1) AUTO SCOOP SAND
  // ----------------------------------------------------------------
  if (autoPilot.kind === 'sand') {
    if (autoPilot.phase === 'drive') {
      const { distToSpot, turretErr } = driveToSpot(
        autoPilot.standX,
        autoPilot.standZ,
        autoPilot.targetX,
        autoPilot.targetZ,
        0.62,
        -1.15
      );
      const distToTarget = Math.hypot(autoPilot.targetX - vehicle.x, autoPilot.targetZ - vehicle.z);
      if ((distToSpot < 0.65 || (distToTarget >= 2.6 && distToTarget <= 3.85)) && Math.abs(turretErr) < 0.16) {
        autoPilot.phase = 'dig';
        autoPilot.timer = 0;
      } else if (autoPilot.timer > 10.0) {
        cancelAutoPilot(true);
      }
    } else if (autoPilot.phase === 'dig') {
      const { dist } = aimArmAt(autoPilot.targetX, autoPilot.targetZ);
      const targetStick = THREE.MathUtils.clamp(-1.85 + (dist - 2.3) * 0.55, -1.85, -0.55);
      out.reach = THREE.MathUtils.clamp(-(targetStick - vehicle.stickAngle) * 2.6, -1, 1);
      out.armY = -1.0; // lower bucket physically into the sand mound!

      if ((autoPilot.timer > 0.9 && vehicle.sandFill >= 0.92) || autoPilot.timer > 2.8) {
        autoPilot.phase = 'lift';
        autoPilot.timer = 0;
      }
    } else if (autoPilot.phase === 'lift') {
      out.armY = THREE.MathUtils.clamp((0.84 - vehicle.boomAngle) * 3.0, -1, 1);
      out.reach = THREE.MathUtils.clamp(-(-1.12 - vehicle.stickAngle) * 2.5, -1, 1);
      if (vehicle.boomAngle > 0.74 || autoPilot.timer > 1.3) {
        const shouldDump = autoPilot.chainDump;
        autoPilot.kind = null;
        autoPilot.chainDump = false;
        updateQuickButtonsUI();
        if (shouldDump) {
          startAutoDump();
        } else {
          showHint('Đã múc đầy cát rồi! Bấm 🚚 Đổ vào xe nhé!');
        }
      }
    }
    return out;
  }

  // ----------------------------------------------------------------
  // 2) AUTO SCOOP TOY
  // ----------------------------------------------------------------
  if (autoPilot.kind === 'toy') {
    const it = autoPilot.targetItem;
    if (!it || it.state !== 'ground') {
      if (heldItem) {
        autoPilot.phase = 'lift';
      } else {
        cancelAutoPilot(true);
        return out;
      }
    } else {
      // Track toy live in case it rolled or bobbed in water
      const moved = Math.hypot(it.x - autoPilot.targetX, it.z - autoPilot.targetZ);
      if (moved > 0.45) {
        autoPilot.targetX = it.x;
        autoPilot.targetZ = it.z;
        const idealDist = vehicle.mode === 'crane' ? 3.55 : 3.2;
        const stand = computeStandSpot(it.x, it.z, idealDist, true);
        autoPilot.standX = stand.x;
        autoPilot.standZ = stand.z;
      }
    }

    if (autoPilot.phase === 'drive') {
      const desiredBoom = vehicle.mode === 'crane' ? 0.86 : 0.66;
      const { distToSpot, turretErr } = driveToSpot(
        autoPilot.standX,
        autoPilot.standZ,
        autoPilot.targetX,
        autoPilot.targetZ,
        desiredBoom,
        -1.15
      );
      const distToToy = Math.hypot(it.x - vehicle.x, it.z - vehicle.z);
      const inReach = vehicle.mode === 'crane'
        ? distToToy >= 2.75 && distToToy <= 4.25
        : distToToy >= 2.55 && distToToy <= 3.95;

      if ((distToSpot < 0.65 || inReach) && Math.abs(turretErr) < 0.14) {
        autoPilot.phase = 'grab';
        autoPilot.timer = 0;
      } else if (autoPilot.timer > 11.0) {
        cancelAutoPilot(true);
      }
    } else if (autoPilot.phase === 'grab') {
      const { dist } = aimArmAt(it.x, it.z);
      const dTool = Math.hypot(it.x - toolPos.x, it.z - toolPos.z);

      // If toy somehow rolled out of reach, drive closer again instead of faking it!
      if (dist > 4.65 || dist < 2.15) {
        const idealDist = vehicle.mode === 'crane' ? 3.55 : 3.2;
        const stand = computeStandSpot(it.x, it.z, idealDist, true);
        autoPilot.standX = stand.x;
        autoPilot.standZ = stand.z;
        autoPilot.phase = 'drive';
        autoPilot.timer = 0;
        return out;
      }

      if (vehicle.mode === 'excavator') {
        const targetStick = THREE.MathUtils.clamp(-1.85 + (dist - 2.25) * 0.54, -1.85, -0.45);
        out.reach = THREE.MathUtils.clamp(-(targetStick - vehicle.stickAngle) * 2.8, -1, 1);
        out.armY = -0.95;

        // Pick up ONLY when bucket physically touches the toy (handles both dry sand & water pond toys!)
        if (!heldItem && dTool < 1.15 && Math.abs(it.y - toolPos.y) < 1.05) {
          it.state = 'held';
          it.vx = 0;
          it.vy = 0;
          it.vz = 0;
          heldItem = it;
          const anchor = vehicle.getHoldAnchor();
          scene.remove(it.mesh);
          anchor.add(it.mesh);
          it.mesh.position.set(0, 0, 0);
          it.mesh.rotation.set(0, 0, 0);
          vehicle.kickSuspension(-0.2);
          playPop();
          if (it.inWater) {
            playWaterSplash(0.8);
            world.spawnRipple(it.x, it.z, 2.4);
          }
          updateActionUI();
        }
        if (heldItem) {
          autoPilot.phase = 'lift';
          autoPilot.timer = 0;
        } else if (autoPilot.timer > 3.5) {
          cancelAutoPilot(true);
        }
      } else {
        // Crane mode: align boom angle to exact toy distance & lower cable until claw reaches toy
        const cosArg = THREE.MathUtils.clamp((dist - 0.45) / 4.95, 0.25, 0.92);
        const targetBoom = THREE.MathUtils.clamp(Math.acos(cosArg), 0.36, 1.24);
        out.armY = THREE.MathUtils.clamp((targetBoom - vehicle.craneBoomAngle) * 3.0, -1, 1);
        out.reach = 1.0;

        if (dTool < 1.15 && Math.abs(it.y - toolPos.y) < 1.05) {
          triggerPrimaryAction();
          if (heldItem) {
            autoPilot.phase = 'lift';
            autoPilot.timer = 0;
          }
        } else if (autoPilot.timer > 4.0) {
          cancelAutoPilot(true);
        }
      }
    } else if (autoPilot.phase === 'lift') {
      if (vehicle.mode === 'excavator') {
        out.armY = THREE.MathUtils.clamp((0.84 - vehicle.boomAngle) * 3.0, -1, 1);
        out.reach = THREE.MathUtils.clamp(-(-1.12 - vehicle.stickAngle) * 2.5, -1, 1);
        if (vehicle.boomAngle > 0.74 || autoPilot.timer > 1.3) {
          const shouldDump = autoPilot.chainDump;
          autoPilot.kind = null;
          autoPilot.chainDump = false;
          updateQuickButtonsUI();
          if (shouldDump) {
            startAutoDump();
          } else {
            showHint('Múc được đồ chơi rồi! Bấm 🚚 Đổ vào xe nhé!');
          }
        }
      } else {
        out.reach = -1.0;
        if (vehicle.cableLength < 1.85 || autoPilot.timer > 1.5) {
          const shouldDump = autoPilot.chainDump;
          autoPilot.kind = null;
          autoPilot.chainDump = false;
          updateQuickButtonsUI();
          if (shouldDump) {
            startAutoDump();
          } else {
            showHint('Gắp được đồ chơi rồi! Bấm 🚚 Đổ vào xe nhé!');
          }
        }
      }
    }
    return out;
  }

  // ----------------------------------------------------------------
  // 3) AUTO DRIVE TO DUMP TRUCK & DUMP
  // ----------------------------------------------------------------
  if (autoPilot.kind === 'dump') {
    const targetTruck = autoPilot.targetTruck || (heldItem ? world.toyTruck : world.sandTruck);
    if (targetTruck.state !== 'parked') {
      if (vehicle.mode === 'excavator') {
        out.armY = THREE.MathUtils.clamp((0.86 - vehicle.boomAngle) * 2.5, -1, 1);
      } else {
        out.reach = vehicle.cableLength > 1.8 ? -0.85 : 0;
      }
      return out;
    }

    const bedPos = targetTruck.getBedWorldPos();

    if (autoPilot.phase === 'drive') {
      const desiredBoom = vehicle.mode === 'excavator' ? 0.86 : 0.92;
      const { distToSpot, turretErr } = driveToSpot(
        autoPilot.standX,
        autoPilot.standZ,
        bedPos.x,
        bedPos.z,
        desiredBoom,
        -1.05
      );
      const distToBed = Math.hypot(bedPos.x - vehicle.x, bedPos.z - vehicle.z);
      const inDumpRange = distToSpot < 0.65 || (distToBed >= 2.8 && distToBed <= 4.1);

      if (inDumpRange && Math.abs(turretErr) < 0.16) {
        autoPilot.phase = 'align';
        autoPilot.timer = 0;
      } else if (autoPilot.timer > 12.0) {
        cancelAutoPilot(true);
      }
    } else if (autoPilot.phase === 'align') {
      // Fine-position the bucket/claw directly above the dump truck bed before dumping!
      const { dist, turretErr } = aimArmAt(bedPos.x, bedPos.z);
      if (vehicle.mode === 'excavator') {
        const targetStick = THREE.MathUtils.clamp(-1.6 + (dist - 2.6) * 0.5, -1.6, -0.65);
        out.reach = THREE.MathUtils.clamp(-(targetStick - vehicle.stickAngle) * 2.8, -1, 1);
        out.armY = THREE.MathUtils.clamp((0.84 - vehicle.boomAngle) * 3.0, -1, 1);
      } else {
        const cosArg = THREE.MathUtils.clamp((dist - 0.45) / 4.95, 0.25, 0.92);
        const targetBoom = THREE.MathUtils.clamp(Math.acos(cosArg), 0.4, 1.2);
        out.armY = THREE.MathUtils.clamp((targetBoom - vehicle.craneBoomAngle) * 2.8, -1, 1);
        if (vehicle.cableLength > 1.95) out.reach = -0.9;
      }

      const toolToBed = Math.hypot(toolPos.x - bedPos.x, toolPos.z - bedPos.z);
      if ((toolToBed < 1.65 && Math.abs(turretErr) < 0.14) || autoPilot.timer > 1.6) {
        autoPilot.phase = 'dump';
        autoPilot.timer = 0;
        triggerPrimaryAction(); // Open bucket outward or open crane claw right over the bed!
      }
    } else if (autoPilot.phase === 'dump') {
      aimArmAt(bedPos.x, bedPos.z);
      if (autoPilot.timer > 0.9 && !bucketActionKind) {
        autoPilot.kind = null;
        autoPilot.phase = null;
        updateQuickButtonsUI();
      }
    }
    return out;
  }

  return out;
}

// Main Simulation Loop
const clock = new THREE.Clock();
const prevToolPos = new THREE.Vector3();
const prevPulleyPos = new THREE.Vector3();
const prevPulleyVel = new THREE.Vector3();
const curPulleyPos = new THREE.Vector3();
const curPulleyVel = new THREE.Vector3();
let hasPrevPhysicsFrame = false;
let lastTrackImprintTime = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, clock.getDelta());
  const elapsed = clock.elapsedTime;

  // Combine virtual joysticks + keyboard
  let driveY = input.driveY;
  let driveX = input.driveX;
  let armX = input.armX;
  let armY = input.armY;
  let reach = input.reach;

  if (keys.has('KeyW')) driveY += 1;
  if (keys.has('KeyS')) driveY -= 1;
  if (keys.has('KeyA')) driveX -= 1;
  if (keys.has('KeyD')) driveX += 1;
  if (keys.has('ArrowLeft')) armX -= 1;
  if (keys.has('ArrowRight')) armX += 1;
  if (keys.has('ArrowUp')) armY += 1;
  if (keys.has('ArrowDown')) armY -= 1;
  if (keys.has('KeyQ')) reach -= 1;
  if (keys.has('KeyE')) reach += 1;

  // Manual joystick/keyboard input immediately overrides Auto-Pilot
  const hasManualInput =
    Math.abs(driveY) > 0.08 ||
    Math.abs(driveX) > 0.08 ||
    Math.abs(armX) > 0.08 ||
    Math.abs(armY) > 0.08 ||
    Math.abs(reach) > 0.08;

  if (hasManualInput && autoPilot.kind) {
    cancelAutoPilot();
  } else if (autoPilot.kind) {
    const autoCmd = stepAutoPilot(dt, prevToolPos);
    driveX = autoCmd.driveX;
    driveY = autoCmd.driveY;
    armX = autoCmd.armX;
    armY = autoCmd.armY;
    reach = autoCmd.reach;
  }

  driveY = THREE.MathUtils.clamp(driveY, -1, 1);
  driveX = THREE.MathUtils.clamp(driveX, -1, 1);
  armX = THREE.MathUtils.clamp(armX, -1, 1);
  armY = THREE.MathUtils.clamp(armY, -1, 1);
  reach = THREE.MathUtils.clamp(reach, -1, 1);

  // RC Chassis physics with smooth inertia, water drag & sand slope resistance
  const vehicleInWater = isPointInWater(vehicle.x, vehicle.z);
  const maxMoveSpeed = vehicleInWater ? 2.65 : 3.95;
  const maxSteerSpeed = vehicleInWater ? 1.55 : 2.0;

  const targetForward = driveY * maxMoveSpeed;
  const targetTurn = -driveX * maxSteerSpeed;
  const accelRate = Math.abs(driveY) > 0.05 ? 6.8 : 9.2;
  const turnRate = Math.abs(driveX) > 0.05 ? 7.5 : 10.5;

  vehicle.velForward = THREE.MathUtils.lerp(vehicle.velForward, targetForward, Math.min(1, dt * accelRate));
  vehicle.velTurn = THREE.MathUtils.lerp(vehicle.velTurn, targetTurn, Math.min(1, dt * turnRate));

  vehicle.heading += vehicle.velTurn * dt;
  const cosH = Math.cos(vehicle.heading);
  const sinH = Math.sin(vehicle.heading);
  const nextX = vehicle.x + cosH * vehicle.velForward * dt;
  const nextZ = vehicle.z - sinH * vehicle.velForward * dt;

  // Clamp softly inside wooden sandbox frame with subtle bumper recoil
  const boundX = SANDBOX.halfW - 1.55;
  const boundZ = SANDBOX.halfD - 1.55;
  const clampedX = THREE.MathUtils.clamp(nextX, -boundX, boundX);
  const clampedZ = THREE.MathUtils.clamp(nextZ, -boundZ, boundZ);
  if ((Math.abs(nextX) > boundX || Math.abs(nextZ) > boundZ) && Math.abs(vehicle.velForward) > 1.2) {
    vehicle.kickSuspension(-0.18);
    vehicle.velForward *= -0.15;
  }

  // Gentle collision with both parked trucks (Toy Truck & Sand Truck)
  vehicle.x = clampedX;
  vehicle.z = clampedZ;
  for (const t of world.trucks) {
    if (t.state !== 'parked') continue;
    const distTruck = Math.hypot(vehicle.x - t.homeX, vehicle.z - t.homeZ);
    if (distTruck < 2.65) {
      const pushAngle = Math.atan2(vehicle.z - t.homeZ, vehicle.x - t.homeX);
      vehicle.x = t.homeX + Math.cos(pushAngle) * 2.65;
      vehicle.z = t.homeZ + Math.sin(pushAngle) * 2.65;
      if (Math.abs(vehicle.velForward) > 1.0) {
        vehicle.kickSuspension(-0.2);
        t.bounce = Math.max(t.bounce, 0.1);
      }
      vehicle.velForward *= 0.2;
    }
  }

  // Animate rubber tracks, imprint twin sand ruts & spawn dust/water wakes
  const actualSpeed = Math.abs(vehicle.velForward) + Math.abs(vehicle.velTurn) * 0.7;
  if (actualSpeed > 0.12) {
    const wheelDelta = (vehicle.velForward * 1.25 + Math.abs(vehicle.velTurn) * 0.7) * dt;
    vehicle.scrollTracks(wheelDelta);

    if (elapsed - lastTrackImprintTime > 0.12 && !vehicleInWater && Math.abs(vehicle.velForward) > 0.35) {
      lastTrackImprintTime = elapsed;
      const sideX = sinH * 0.78;
      const sideZ = cosH * 0.78;
      world.imprintTrack(vehicle.x + sideX, vehicle.z + sideZ, 0.44, 0.015);
      world.imprintTrack(vehicle.x - sideX, vehicle.z - sideZ, 0.44, 0.015);
    }

    if (elapsed - lastTrackSplashTime > 0.14) {
      lastTrackSplashTime = elapsed;
      if (vehicleInWater) {
        world.spawnRipple(vehicle.x, vehicle.z, 2.2);
        world.spawnParticles(vehicle.x, SANDBOX.waterLevel + 0.08, vehicle.z, 5, [0x7dd3fc, 0xffffff], 1.8, 7.0, 0.78);
        playWaterSplash(0.45);
      } else {
        const backX = vehicle.x - cosH * 1.0;
        const backZ = vehicle.z + sinH * 1.0;
        world.spawnParticles(backX, world.getSandHeight(backX, backZ) + 0.12, backZ, 3, [0xf6cf7c, 0xd9a85a], 1.2, 4.2, 0.65);
      }
    }
  }

  // Smooth hydraulic turret & arm articulation
  const targetTurretVel = Math.abs(armX) > 0.05 ? -armX * 1.65 : 0;
  vehicle.turretVel = THREE.MathUtils.lerp(vehicle.turretVel, targetTurretVel, Math.min(1, dt * 8.5));
  vehicle.turretAngle += vehicle.turretVel * dt;
  if (Math.abs(armX) > 0.05) {
    playHydraulicWhir(armX);
  }

  if (vehicle.mode === 'excavator') {
    if (Math.abs(armY) > 0.05) {
      vehicle.boomAngle = THREE.MathUtils.clamp(vehicle.boomAngle + armY * 1.15 * dt, 0.02, 1.28);
      playHydraulicWhir(armY);
    }
    if (Math.abs(reach) > 0.05) {
      vehicle.stickAngle = THREE.MathUtils.clamp(vehicle.stickAngle - reach * 1.1 * dt, -1.95, -0.35);
      playHydraulicWhir(reach);
    }
    // Realistic hydraulic bucket curl/open stroke (~106° max travel — never flips 180°/360°!)
    if (bucketActionKind === 'dump') {
      bucketActionTimer += dt;
      if (bucketActionTimer < 0.56) {
        vehicle.bucketAngle = THREE.MathUtils.lerp(vehicle.bucketAngle, BUCKET_ANGLE_DUMP, Math.min(1, dt * 11.0));
      } else if (bucketActionTimer < 0.88) {
        vehicle.bucketAngle = THREE.MathUtils.lerp(vehicle.bucketAngle, BUCKET_ANGLE_READY, Math.min(1, dt * 9.5));
      } else {
        bucketActionKind = null;
        bucketActionTimer = 0;
        bucketActionDumped = false;
      }
    } else if (bucketActionKind === 'scoop') {
      bucketActionTimer += dt;
      if (bucketActionTimer < 0.22) {
        vehicle.bucketAngle = THREE.MathUtils.lerp(vehicle.bucketAngle, -0.55, Math.min(1, dt * 12.0));
      } else if (bucketActionTimer < 0.68) {
        vehicle.bucketAngle = THREE.MathUtils.lerp(vehicle.bucketAngle, BUCKET_ANGLE_HOLD, Math.min(1, dt * 10.5));
      } else {
        bucketActionKind = null;
        bucketActionTimer = 0;
      }
    } else {
      const targetBucket = heldItem || vehicle.sandFill > 0.2 ? BUCKET_ANGLE_HOLD : BUCKET_ANGLE_READY;
      vehicle.bucketAngle = THREE.MathUtils.lerp(vehicle.bucketAngle, targetBucket, Math.min(1, dt * 7.5));
    }
    vehicle.bucketAngle = THREE.MathUtils.clamp(vehicle.bucketAngle, BUCKET_ANGLE_DUMP, 0.78);
  } else {
    if (Math.abs(armY) > 0.05) {
      vehicle.craneBoomAngle = THREE.MathUtils.clamp(vehicle.craneBoomAngle + armY * 0.95 * dt, 0.35, 1.28);
      playHydraulicWhir(armY);
    }
    if (Math.abs(reach) > 0.05) {
      vehicle.cableLength = THREE.MathUtils.clamp(vehicle.cableLength + reach * 2.2 * dt, 0.95, 4.4);
      playHydraulicWhir(reach);
    }
    if (actionAnimTimer > 0) {
      actionAnimTimer = Math.max(0, actionAnimTimer - dt);
    }
    const targetOpen = heldItem ? 0.14 : 0.65;
    vehicle.clawOpen = THREE.MathUtils.lerp(vehicle.clawOpen, targetOpen, dt * 7);
  }

  // 4-point terrain sampling so RC vehicle pitches & rolls naturally over sand mounds and pits
  const sampleF = 1.05;
  const sampleS = 0.78;
  const hFront = Math.max(SANDBOX.waterLevel - 0.18, world.getSandHeight(vehicle.x + cosH * sampleF, vehicle.z - sinH * sampleF));
  const hBack = Math.max(SANDBOX.waterLevel - 0.18, world.getSandHeight(vehicle.x - cosH * sampleF, vehicle.z + sinH * sampleF));
  const hRight = Math.max(SANDBOX.waterLevel - 0.18, world.getSandHeight(vehicle.x + sinH * sampleS, vehicle.z + cosH * sampleS));
  const hLeft = Math.max(SANDBOX.waterLevel - 0.18, world.getSandHeight(vehicle.x - sinH * sampleS, vehicle.z - cosH * sampleS));

  const groundY = (hFront + hBack + hRight + hLeft) * 0.25;
  const targetPitch = THREE.MathUtils.clamp(Math.atan2(hFront - hBack, sampleF * 2), -0.34, 0.34);
  const targetRoll = THREE.MathUtils.clamp(Math.atan2(hLeft - hRight, sampleS * 2), -0.3, 0.3);

  vehicle.pitch = THREE.MathUtils.lerp(vehicle.pitch, targetPitch, Math.min(1, dt * 9.5));
  vehicle.roll = THREE.MathUtils.lerp(vehicle.roll, targetRoll, Math.min(1, dt * 9.5));

  // Spring-damper chassis suspension recoil
  const springForce = -vehicle.suspensionY * 68 - vehicle.suspensionVel * 11;
  vehicle.suspensionVel += springForce * dt;
  vehicle.suspensionY = THREE.MathUtils.clamp(vehicle.suspensionY + vehicle.suspensionVel * dt, -0.14, 0.14);

  // Subtle RC engine hum scaled by actual motion
  const driveIntensity = Math.min(1, actualSpeed / 3.8);
  updateEngineSound(Math.max(driveIntensity, Math.abs(vehicle.turretVel) * 0.35, Math.abs(armY) * 0.35));

  vehicle.applyTransforms(elapsed, groundY);
  vehicle.root.updateMatrixWorld(true);

  // Compute real world-space velocity of bucket/claw tip & spherical pendulum acceleration for crane cable
  const toolPos = vehicle.getToolWorldPos();
  vehicle.getPulleyWorldPos(curPulleyPos);

  if (hasPrevPhysicsFrame && dt > 0.0005) {
    toolWorldVel.subVectors(toolPos, prevToolPos).divideScalar(dt);
    curPulleyVel.subVectors(curPulleyPos, prevPulleyPos).divideScalar(dt);
    const ax = THREE.MathUtils.clamp((curPulleyVel.x - prevPulleyVel.x) / dt, -18, 18);
    const az = THREE.MathUtils.clamp((curPulleyVel.z - prevPulleyVel.z) / dt, -18, 18);

    // Transform pulley acceleration into turret local horizontal frame
    const totalYaw = vehicle.heading + vehicle.turretAngle;
    const cy = Math.cos(totalYaw);
    const sy = Math.sin(totalYaw);
    const localForwardAcc = ax * cy - az * sy;
    const localSideAcc = ax * sy + az * cy;

    // Real length-dependent 2D spherical pendulum (omega^2 = g / L)
    const effLen = Math.max(0.95, vehicle.cableLength);
    const omega2 = 9.8 / effLen;
    const loadScale = heldItem ? 1.25 : 1.0;
    const damp = heldItem ? 2.1 : 2.75;

    vehicle.swayVelZ += (-omega2 * vehicle.swayZ - damp * vehicle.swayVelZ - (localForwardAcc / effLen) * 0.28 * loadScale) * dt;
    vehicle.swayVelX += (-omega2 * vehicle.swayX - damp * vehicle.swayVelX + (localSideAcc / effLen) * 0.28 * loadScale) * dt;
    vehicle.swayZ = THREE.MathUtils.clamp(vehicle.swayZ + vehicle.swayVelZ * dt, -0.52, 0.52);
    vehicle.swayX = THREE.MathUtils.clamp(vehicle.swayX + vehicle.swayVelX * dt, -0.52, 0.52);
  } else {
    toolWorldVel.set(0, 0, 0);
    curPulleyVel.set(0, 0, 0);
  }
  prevToolPos.copy(toolPos);
  prevPulleyPos.copy(curPulleyPos);
  prevPulleyVel.copy(curPulleyVel);
  hasPrevPhysicsFrame = true;

  // Prevent crane claw from clipping below the sand surface
  if (vehicle.mode === 'crane') {
    const clawFloorY = world.getSandHeight(toolPos.x, toolPos.z) + 0.14;
    if (toolPos.y < clawFloorY) {
      const penetration = clawFloorY - toolPos.y;
      vehicle.cableLength = Math.max(0.95, vehicle.cableLength - penetration);
      vehicle.swayVelZ *= 0.7;
      vehicle.swayVelX *= 0.7;
    }
  }

  const toolSandY = world.getSandHeight(toolPos.x, toolPos.z);
  const toolInWater = isPointInWater(toolPos.x, toolPos.z);

  // Automatic splash when dipping bucket/claw into the water pond!
  if (
    toolInWater &&
    toolPos.y < SANDBOX.waterLevel + 0.18 &&
    elapsed - lastWaterToolSplash > 0.38
  ) {
    lastWaterToolSplash = elapsed;
    world.spawnRipple(toolPos.x, toolPos.z, 2.3);
    world.spawnParticles(toolPos.x, SANDBOX.waterLevel + 0.08, toolPos.z, 8, [0x38bdf8, 0xffffff], 2.0, 7.2, 0.85);
  }

  // Excavator physical sand scooping & gravity dump during realistic bucket open/curl stroke
  if (vehicle.mode === 'excavator') {
    const insideSandbox =
      Math.abs(toolPos.x) < SANDBOX.halfW - 0.45 &&
      Math.abs(toolPos.z) < SANDBOX.halfD - 0.45;
    const isBucketLowInSand = insideSandbox && !toolInWater && toolPos.y <= toolSandY + 0.36;
    const isDumpingOpen =
      bucketActionKind === 'dump' &&
      bucketActionTimer < 0.62 &&
      vehicle.bucketAngle <= -0.78;

    // 1. Physically dump sand/toy when bucket opens outward above sand or over either truck
    if (
      isDumpingOpen &&
      !bucketActionDumped &&
      (Boolean(heldItem) || vehicle.sandFill > 0.2)
    ) {
      const nearTruck = Boolean(findNearestParkedTruck(toolPos.x, toolPos.z, 2.95));
      if (nearTruck || toolPos.y > toolSandY + 0.42) {
        releaseBucketLoad(toolPos);
        bucketActionDumped = true;
      }
    }

    // 2. Physically dig sand & scoop up toys whenever the bucket is lowered into the sand!
    if (isBucketLowInSand && bucketActionKind !== 'dump') {
      const isScoopStroke = bucketActionKind === 'scoop';
      const digRate = isScoopStroke ? 0.55 : 0.32;
      world.deformSand(toolPos.x, toolPos.z, 1.15, -digRate * dt);

      if (vehicle.sandFill < 1.0 && !heldItem) {
        const prevFill = vehicle.sandFill;
        vehicle.setSandFill(prevFill + (isScoopStroke ? 2.2 : 1.45) * dt);
        if (prevFill <= 0.2 && vehicle.sandFill > 0.2) {
          vehicle.kickSuspension(-0.16);
          updateActionUI();
        }
        if (!shownScoopFullHint && vehicle.sandFill >= 0.85) {
          shownScoopFullHint = true;
          showHint('Đã múc đầy cát! Nâng cần lên & đưa qua Xe Chở Cát rồi bấm 🪣 ĐỔ GÀU nhé! 🚚');
        }
      }

      if (elapsed - lastSandDigSound > 0.34) {
        lastSandDigSound = elapsed;
        playScoopSand();
      }
      if (elapsed - lastSandDigParticle > 0.08) {
        lastSandDigParticle = elapsed;
        world.spawnParticles(
          toolPos.x,
          Math.max(toolSandY, toolPos.y) + 0.14,
          toolPos.z,
          5,
          [0xfbbf24, 0xf59e0b, 0xfde68a],
          2.0,
          7.6,
          0.82
        );
      }

      // Scoop up any nearby toy item automatically when bucket sweeps through it!
      if (!heldItem && vehicle.sandFill <= 0.2) {
        for (const it of items) {
          if (it.state !== 'ground') continue;
          const dHoriz = Math.hypot(it.x - toolPos.x, it.z - toolPos.z);
          const dVert = Math.abs(it.y - toolPos.y);
          if (dHoriz < 1.25 && dVert < 1.3) {
            it.state = 'held';
            it.vx = 0;
            it.vy = 0;
            it.vz = 0;
            heldItem = it;
            const anchor = vehicle.getHoldAnchor();
            scene.remove(it.mesh);
            anchor.add(it.mesh);
            it.mesh.position.set(0, 0, 0);
            it.mesh.rotation.set(0, 0, 0);
            vehicle.kickSuspension(-0.2);
            playPop();
            showHint('Đã múc được đồ chơi! Đưa qua Xe Đồ Chơi rồi bấm 🪣 ĐỔ GÀU nhé! 🚚');
            updateActionUI();
            break;
          }
        }
      }
    }
  }

  // Full 3D rigid-body physics for toys: gravity, slope rolling, water buoyancy/drag, vehicle & toy collisions
  const toyBoundX = SANDBOX.halfW - 0.55;
  const toyBoundZ = SANDBOX.halfD - 0.55;

  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i];
    if (it.state !== 'ground') continue;

    const sandY = world.getSandHeight(it.x, it.z);
    const waterNow = isPointInWater(it.x, it.z);
    const waterSurfaceY =
      SANDBOX.waterLevel +
      Math.sin(it.x * 1.4 + elapsed * 2.2) * 0.024 +
      Math.cos(it.z * 1.7 + elapsed * 1.8) * 0.02;
    const isSubmerged = waterNow && it.y < waterSurfaceY + 0.06;

    // 1. Vertical forces: gravity + water buoyancy/drag
    const gravity = 12.6;
    if (isSubmerged) {
      if (!it.wasSubmerged && it.vy < -1.4) {
        const splashPower = Math.min(1.3, Math.abs(it.vy) * 0.25);
        playWaterSplash(splashPower);
        world.spawnRipple(it.x, it.z, 1.8 + splashPower);
        world.spawnParticles(it.x, SANDBOX.waterLevel + 0.08, it.z, 10, [0x38bdf8, 0xbae6fd, 0xffffff], 2.2 * splashPower, 7.8, 0.85);
      }
      const subDepth = Math.min(0.65, Math.max(0, waterSurfaceY + 0.06 - it.y));
      const buoyAcc = it.buoyancy * gravity * Math.min(1.35, subDepth * 3.8 + 0.25);
      it.vy += (buoyAcc - gravity) * dt;
      // Water vertical & horizontal viscous drag
      const waterDrag = Math.exp(-3.4 * dt);
      it.vy *= waterDrag;
      it.vx *= Math.exp(-2.2 * dt);
      it.vz *= Math.exp(-2.2 * dt);

      // Gentle pond wave drift for floating toys
      if (it.buoyancy > 1.0) {
        it.vx += Math.cos(elapsed * 0.9 + it.bobOffset) * 0.14 * dt;
        it.vz += Math.sin(elapsed * 1.1 + it.bobOffset) * 0.14 * dt;
      }
    } else {
      it.vy -= gravity * dt;
    }
    it.wasSubmerged = isSubmerged;

    // 2. Integrate position
    it.x += it.vx * dt;
    it.y += it.vy * dt;
    it.z += it.vz * dt;

    // 3. Catch airborne toys in Toy Truck (score!) or reject in Sand Truck (error alert!)
    let caughtInTruck = false;
    for (const truck of world.trucks) {
      if (truck.state !== 'parked') continue;
      const bp = truck.getBedWorldPos();
      if (
        it.y > bp.y - 0.25 &&
        it.y < bp.y + 1.15 &&
        Math.hypot(it.x - bp.x, it.z - bp.z) < 1.35
      ) {
        if (truck.cargoType === 'toy') {
          scene.remove(it.mesh);
          items.splice(i, 1);
          truck.addCargoVisual(it.mesh);
          handleTruckScored(truck, bp);
          caughtInTruck = true;
        } else {
          // Reject toy landing in Sand Truck!
          showWrongCargoError(truck);
          const outA = Math.atan2(it.z - truck.homeZ, it.x - truck.homeX);
          it.x = truck.homeX + Math.cos(outA) * 2.3;
          it.z = truck.homeZ + Math.sin(outA) * 2.3;
          it.vx = Math.cos(outA) * 2.4;
          it.vy = 1.8;
          it.vz = Math.sin(outA) * 2.4;
        }
        break;
      }
    }
    if (caughtInTruck) continue;

    // 4. Sand floor collision + slope rolling + rolling friction
    const curSandY = world.getSandHeight(it.x, it.z);
    if (it.y <= curSandY) {
      it.y = curSandY;
      if (it.vy < -1.6) {
        it.vy = -it.vy * it.bounciness;
        if (!waterNow) {
          world.spawnParticles(it.x, curSandY + 0.08, it.z, 4, [0xf6cf7c, 0xd9a85a], 1.1, 6.0, 0.55);
        }
      } else {
        it.vy = 0;
      }

      // Slope downhill acceleration from real sand heightfield gradient
      const slope = world.getSandSlope(it.x, it.z);
      const slopeMag = Math.hypot(slope.gx, slope.gz);
      if (slopeMag > 0.14) {
        const rollFactor = it.type === 'mango' || it.type === 'pebble' ? 6.5 : 3.8;
        it.vx -= slope.gx * rollFactor * dt;
        it.vz -= slope.gz * rollFactor * dt;
      }

      // Sand ground friction
      const groundDrag = Math.exp(-it.friction * dt);
      it.vx *= groundDrag;
      it.vz *= groundDrag;
      if (Math.hypot(it.vx, it.vz) < 0.03) {
        it.vx = 0;
        it.vz = 0;
      }
    } else {
      // Light air drag while flying
      it.vx *= Math.exp(-0.35 * dt);
      it.vz *= Math.exp(-0.35 * dt);
    }

    // 5. Vehicle chassis pushes toys out of its path with realistic bounce!
    const vdx = it.x - vehicle.x;
    const vdz = it.z - vehicle.z;
    const vDist = Math.hypot(vdx, vdz);
    const minVehDist = 1.48 + it.radius;
    if (vDist > 0.001 && vDist < minVehDist && it.y < groundY + 1.2) {
      const nx = vdx / vDist;
      const nz = vdz / vDist;
      const overlap = minVehDist - vDist;
      it.x += nx * overlap;
      it.z += nz * overlap;
      const pushBoost = Math.max(1.1, Math.abs(vehicle.velForward) * 0.95);
      it.vx += nx * pushBoost * (0.7 / it.mass);
      it.vz += nz * pushBoost * (0.7 / it.mass);
      it.vy = Math.max(it.vy, 0.9);
    }

    // 6. Parked trucks side collision (keeps ground toys from clipping inside wheels)
    for (const truck of world.trucks) {
      if (truck.state !== 'parked') continue;
      const bp = truck.getBedWorldPos();
      const tdx = it.x - truck.homeX;
      const tdz = it.z - truck.homeZ;
      const tDist = Math.hypot(tdx, tdz);
      if (tDist > 0.001 && tDist < 1.95 && it.y < bp.y - 0.1) {
        const nx = tdx / tDist;
        const nz = tdz / tDist;
        it.x = truck.homeX + nx * 1.95;
        it.z = truck.homeZ + nz * 1.95;
        it.vx = nx * 1.2;
        it.vz = nz * 1.2;
      }
    }

    // 7. Wooden sandbox wall bounce
    if (it.x < -toyBoundX) {
      it.x = -toyBoundX;
      it.vx = Math.abs(it.vx) * 0.45;
    } else if (it.x > toyBoundX) {
      it.x = toyBoundX;
      it.vx = -Math.abs(it.vx) * 0.45;
    }
    if (it.z < -toyBoundZ) {
      it.z = -toyBoundZ;
      it.vz = Math.abs(it.vz) * 0.45;
    } else if (it.z > toyBoundZ) {
      it.z = toyBoundZ;
      it.vz = -Math.abs(it.vz) * 0.45;
    }

    // 8. Visual transform & natural rolling/bobbing rotation
    it.inWater = waterNow;
    it.mesh.position.set(it.x, it.y, it.z);

    if (it.buoyancy > 1.0 && isSubmerged) {
      it.mesh.rotation.z = THREE.MathUtils.lerp(
        it.mesh.rotation.z,
        Math.sin(elapsed * 2.4 + it.bobOffset) * 0.11 - it.vx * 0.12,
        dt * 6
      );
      it.mesh.rotation.x = THREE.MathUtils.lerp(
        it.mesh.rotation.x,
        Math.cos(elapsed * 2.0 + it.bobOffset) * 0.08 + it.vz * 0.12,
        dt * 6
      );
      if (it.type === 'duck') {
        it.mesh.rotation.y += dt * 0.18;
      }
    } else if (it.y > curSandY + 0.05) {
      // Tumble gently while airborne
      it.mesh.rotation.x += it.rotVelX * dt;
      it.mesh.rotation.z += it.rotVelZ * dt;
    } else {
      // Roll proportionally to horizontal speed, settle upright when resting
      const hSpeed = Math.hypot(it.vx, it.vz);
      if (hSpeed > 0.15) {
        it.mesh.rotation.x += (it.vz / Math.max(0.2, it.radius)) * dt;
        it.mesh.rotation.z -= (it.vx / Math.max(0.2, it.radius)) * dt;
      } else {
        it.mesh.rotation.x = THREE.MathUtils.lerp(it.mesh.rotation.x, 0, dt * 6);
        it.mesh.rotation.z = THREE.MathUtils.lerp(it.mesh.rotation.z, 0, dt * 6);
      }
    }
  }

  // 9. Soft toy-to-toy collisions so toys stack/bump naturally instead of overlapping
  for (let i = 0; i < items.length; i++) {
    const a = items[i];
    if (a.state !== 'ground') continue;
    for (let j = i + 1; j < items.length; j++) {
      const b = items[j];
      if (b.state !== 'ground') continue;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const dy = Math.abs(b.y - a.y);
      const minD = a.radius + b.radius;
      const distSq = dx * dx + dz * dz;
      if (dy < 0.55 && distSq > 0.0001 && distSq < minD * minD) {
        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const nz = dz / dist;
        const overlap = (minD - dist) * 0.5;
        a.x -= nx * overlap;
        a.z -= nz * overlap;
        b.x += nx * overlap;
        b.z += nz * overlap;

        const rvx = b.vx - a.vx;
        const rvz = b.vz - a.vz;
        const velAlongNormal = rvx * nx + rvz * nz;
        if (velAlongNormal < 0) {
          const impulse = -0.65 * velAlongNormal / (1 / a.mass + 1 / b.mass);
          a.vx -= (impulse / a.mass) * nx;
          a.vz -= (impulse / a.mass) * nz;
          b.vx += (impulse / b.mass) * nx;
          b.vz += (impulse / b.mass) * nz;
        }
      }
    }
  }

  // Update both trucks & sandbox world
  for (const truck of world.trucks) {
    truck.update(dt, elapsed);
  }
  world.updateWorld(dt, elapsed);

  // Smooth Camera Rig
  const isPortrait = window.innerWidth < window.innerHeight;
  const mode = CAMERA_MODES[cameraModeIdx].id;
  const targetFov = mode === 'cabin' ? (isPortrait ? 72 : 64) : (isPortrait ? 58 : 45);
  if (Math.abs(camera.fov - targetFov) > 0.05) {
    camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, Math.min(1, dt * 8));
    camera.updateProjectionMatrix();
  }

  if (mode === 'cabin') {
    vehicle.setCabinView(true);
    vehicle.getCabinCameraVectors(desiredCamPos, desiredLookAt, userYawOffset, userPitchOffset);
    // Tightly lock camera position to cab seat so turning never clips through cab walls
    camera.position.copy(desiredCamPos);
    camTarget.lerp(desiredLookAt, Math.min(1, dt * 16));
  } else {
    vehicle.setCabinView(false);
    if (mode === 'overview') {
      const yaw = userYawOffset;
      const pitch = THREE.MathUtils.clamp(0.72 + userPitchOffset, 0.35, 1.25);
      const dist = (isPortrait ? 25.5 : 19.5) * userZoomScale;
      desiredLookAt.set(0.2, 0.1, isPortrait ? 1.8 : 0.2);
      desiredCamPos.set(
        desiredLookAt.x + Math.sin(yaw) * Math.cos(pitch) * dist,
        desiredLookAt.y + Math.sin(pitch) * dist,
        desiredLookAt.z + Math.cos(yaw) * Math.cos(pitch) * dist
      );
    } else if (mode === 'close') {
      const yaw = -vehicle.heading - Math.PI * 0.35 + userYawOffset;
      const pitch = THREE.MathUtils.clamp(0.42 + userPitchOffset, 0.2, 0.9);
      const dist = (isPortrait ? 10.2 : 8.8) * userZoomScale;
      desiredLookAt.set(
        vehicle.x + Math.cos(vehicle.heading) * 1.4,
        groundY + (isPortrait ? 0.5 : 1.1),
        vehicle.z - Math.sin(vehicle.heading) * 1.4 + (isPortrait ? 0.9 : 0)
      );
      desiredCamPos.set(
        desiredLookAt.x + Math.sin(yaw) * Math.cos(pitch) * dist,
        desiredLookAt.y + Math.sin(pitch) * dist,
        desiredLookAt.z + Math.cos(yaw) * Math.cos(pitch) * dist
      );
    } else {
      // 'rc' default — friendly elevated 3D view tracking the RC excavator & keeping pond/truck visible
      const yaw = 0.28 + userYawOffset;
      const pitch = THREE.MathUtils.clamp(0.64 + userPitchOffset, 0.34, 1.15);
      const dist = (isPortrait ? 19.5 : 14.5) * userZoomScale;
      desiredLookAt.set(vehicle.x * 0.45, groundY + 0.55, vehicle.z * 0.45 + (isPortrait ? 1.4 : -0.1));
      desiredCamPos.set(
        desiredLookAt.x + Math.sin(yaw) * Math.cos(pitch) * dist,
        desiredLookAt.y + Math.sin(pitch) * dist,
        desiredLookAt.z + Math.cos(yaw) * Math.cos(pitch) * dist
      );
    }

    camera.position.lerp(desiredCamPos, Math.min(1, dt * 4.5));
    camTarget.lerp(desiredLookAt, Math.min(1, dt * 5.2));
  }
  camera.lookAt(camTarget);

  renderer.render(scene, camera);
}

animate();
