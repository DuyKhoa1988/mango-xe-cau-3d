import * as THREE from 'three';

function createCanvas(size = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  return canvas;
}

// Fine granular sand texture paired with dynamic vertex colors for wet/dry/pit contrast
export function createSandTexture() {
  const size = 256;
  const canvas = createCanvas(size);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f2e8d4';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = Math.random() * 1.8 + 0.5;
    const shade = Math.random();
    if (shade < 0.35) {
      ctx.fillStyle = 'rgba(205, 175, 128, 0.36)';
    } else if (shade < 0.72) {
      ctx.fillStyle = 'rgba(255, 248, 224, 0.4)';
    } else {
      ctx.fillStyle = 'rgba(176, 138, 86, 0.28)';
    }
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle wavy wind ripples
  ctx.strokeStyle = 'rgba(196, 160, 108, 0.14)';
  ctx.lineWidth = 4;
  for (let y = 16; y < size; y += 32) {
    ctx.beginPath();
    for (let x = 0; x <= size; x += 16) {
      const wy = y + Math.sin((x / size) * Math.PI * 2) * 3.5;
      if (x === 0) ctx.moveTo(x, wy);
      else ctx.lineTo(x, wy);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 5);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Warm wooden sandbox plank texture
export function createWoodTexture() {
  const size = 256;
  const canvas = createCanvas(size);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#c88b4b';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 2) {
    const wave = Math.sin(y * 0.11) * 14;
    const tone = 168 + wave + (Math.random() - 0.5) * 18;
    ctx.fillStyle = `rgb(${Math.round(tone * 1.15)}, ${Math.round(tone * 0.8)}, ${Math.round(tone * 0.43)})`;
    ctx.fillRect(0, y, size, 2);
  }

  // Plank seam
  ctx.fillStyle = 'rgba(92, 52, 20, 0.25)';
  ctx.fillRect(0, size * 0.5 - 2, size, 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Subtle grass texture for the backyard around the sandbox
export function createGrassTexture() {
  const size = 256;
  const canvas = createCanvas(size);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#73c057';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const h = 3 + Math.random() * 5;
    ctx.fillStyle = Math.random() > 0.45 ? 'rgba(92, 168, 62, 0.48)' : 'rgba(148, 214, 98, 0.42)';
    ctx.fillRect(x, y, 2, h);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 14);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Yellow/black safety stripe texture for RC vehicle counterweight
export function createHazardStripeTexture() {
  const size = 128;
  const canvas = createCanvas(size);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#1f2937';
  for (let i = -size; i < size * 2; i += 28) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 14, 0);
    ctx.lineTo(i - 26, size);
    ctx.lineTo(i - 40, size);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Cute rubber track tread texture
export function createTrackTexture() {
  const size = 128;
  const canvas = createCanvas(size);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#262b33';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#3d4654';
  for (let y = 0; y < size; y += 16) {
    ctx.fillRect(6, y + 3, size - 12, 8);
  }
  ctx.fillStyle = '#191d23';
  for (let y = 0; y < size; y += 16) {
    ctx.fillRect(0, y, size, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Gift wrap ribbon texture
export function createGiftTexture(baseColor = '#ef4444', ribbonColor = '#fde047') {
  const size = 128;
  const canvas = createCanvas(size);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = ribbonColor;
  ctx.fillRect(size * 0.41, 0, size * 0.18, size);
  ctx.fillRect(0, size * 0.41, size, size * 0.18);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
