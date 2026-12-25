import * as THREE from 'three';

export interface PrimeXTexturePack {
  asphaltMap: THREE.CanvasTexture;
  asphaltRough: THREE.CanvasTexture;
  grassMap: THREE.CanvasTexture;
  sandMap: THREE.CanvasTexture;
  concreteMap: THREE.CanvasTexture;
  concreteRough: THREE.CanvasTexture;
  metalMap: THREE.CanvasTexture;
  metalRough: THREE.CanvasTexture;
  fabricMap: THREE.CanvasTexture;
  floorGridMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  reticleMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function configureTexture(
  canvas: HTMLCanvasElement,
  opts: { srgb?: boolean; repeat?: number; anisotropy?: number; clamp?: boolean } = {}
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = opts.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (opts.clamp) {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  } else {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    const rep = opts.repeat ?? 1;
    tex.repeat.set(rep, rep);
  }
  tex.anisotropy = Math.max(1, opts.anisotropy ?? 4);
  tex.needsUpdate = true;
  return tex;
}

export function createPrimeXTexturePack(maxAnisotropy = 4): PrimeXTexturePack {
  const all: THREE.CanvasTexture[] = [];
  const reg = (t: THREE.CanvasTexture) => {
    all.push(t);
    return t;
  };

  // Seeded pseudo-random for crisp deterministic textures
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Asphalt albedo + roughness
  const [aC, aCtx] = makeCanvas(256);
  const [arC, arCtx] = makeCanvas(256);
  aCtx.fillStyle = '#313642';
  aCtx.fillRect(0, 0, 256, 256);
  arCtx.fillStyle = '#c8c8c8';
  arCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const v = 36 + Math.floor(rand() * 34);
    aCtx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    aCtx.fillRect(x, y, 2, 2);
    const rv = 150 + Math.floor(rand() * 85);
    arCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    arCtx.fillRect(x, y, 2, 2);
  }
  aCtx.strokeStyle = 'rgba(18,20,28,0.45)';
  aCtx.lineWidth = 1.5;
  aCtx.beginPath();
  aCtx.moveTo(0, 90);
  aCtx.lineTo(120, 108);
  aCtx.lineTo(256, 98);
  aCtx.stroke();
  const asphaltMap = reg(configureTexture(aC, { srgb: true, repeat: 8, anisotropy: maxAnisotropy }));
  const asphaltRough = reg(configureTexture(arC, { srgb: false, repeat: 8, anisotropy: maxAnisotropy }));

  // Grass / Terrain albedo
  const [gC, gCtx] = makeCanvas(256);
  gCtx.fillStyle = '#4e6f48';
  gCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3800; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const shade = rand();
    gCtx.fillStyle = shade > 0.6 ? '#618253' : shade > 0.25 ? '#43603f' : '#6c6848';
    gCtx.fillRect(x, y, 2 + rand() * 2, 3 + rand() * 2);
  }
  const grassMap = reg(configureTexture(gC, { srgb: true, repeat: 20, anisotropy: maxAnisotropy }));

  // Desert Canyon Sand
  const [sC, sCtx] = makeCanvas(256);
  sCtx.fillStyle = '#a9855a';
  sCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 6) {
    sCtx.fillStyle = y % 12 === 0 ? 'rgba(218,185,138,0.2)' : 'rgba(98,66,40,0.16)';
    sCtx.fillRect(0, y, 256, 4);
  }
  for (let i = 0; i < 2400; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    sCtx.fillStyle = rand() > 0.5 ? 'rgba(235,205,160,0.3)' : 'rgba(84,58,36,0.28)';
    sCtx.fillRect(x, y, 2, 2);
  }
  const sandMap = reg(configureTexture(sC, { srgb: true, repeat: 18, anisotropy: maxAnisotropy }));

  // Concrete panels + windows hint
  const [cC, cCtx] = makeCanvas(256);
  const [crC, crCtx] = makeCanvas(256);
  cCtx.fillStyle = '#737c8c';
  cCtx.fillRect(0, 0, 256, 256);
  crCtx.fillStyle = '#d4d4d4';
  crCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 64) {
    for (let x = 0; x < 256; x += 64) {
      const shade = 104 + Math.floor(rand() * 26);
      cCtx.fillStyle = `rgb(${shade},${shade + 4},${shade + 10})`;
      cCtx.fillRect(x + 2, y + 2, 60, 60);
      cCtx.strokeStyle = 'rgba(20,24,32,0.45)';
      cCtx.lineWidth = 2;
      cCtx.strokeRect(x + 1, y + 1, 62, 62);
    }
  }
  for (let i = 0; i < 1600; i++) {
    cCtx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
    cCtx.fillRect(rand() * 256, rand() * 256, 3, 2);
    const rv = 175 + Math.floor(rand() * 65);
    crCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    crCtx.fillRect(rand() * 256, rand() * 256, 4, 4);
  }
  const concreteMap = reg(configureTexture(cC, { srgb: true, repeat: 2, anisotropy: maxAnisotropy }));
  const concreteRough = reg(configureTexture(crC, { srgb: false, repeat: 2, anisotropy: maxAnisotropy }));

  // Brushed Gunmetal + Carbon weave
  const [mC, mCtx] = makeCanvas(256);
  const [mrC, mrCtx] = makeCanvas(256);
  mCtx.fillStyle = '#2d3442';
  mCtx.fillRect(0, 0, 256, 256);
  mrCtx.fillStyle = '#707070';
  mrCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    const v = 38 + Math.floor(rand() * 18);
    mCtx.fillStyle = `rgb(${v},${v + 5},${v + 12})`;
    mCtx.fillRect(0, y, 256, 1.5);
    const rv = 80 + Math.floor(rand() * 48);
    mrCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    mrCtx.fillRect(0, y, 256, 1.5);
  }
  const metalMap = reg(configureTexture(mC, { srgb: true, repeat: 2, anisotropy: maxAnisotropy }));
  const metalRough = reg(configureTexture(mrC, { srgb: false, repeat: 2, anisotropy: maxAnisotropy }));

  // Tactical woven fabric
  const [fC, fCtx] = makeCanvas(128);
  fCtx.fillStyle = '#28303d';
  fCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 4) {
    for (let x = 0; x < 128; x += 4) {
      fCtx.fillStyle = (x + y) % 8 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.14)';
      fCtx.fillRect(x, y, 2, 2);
    }
  }
  const fabricMap = reg(configureTexture(fC, { srgb: true, repeat: 3, anisotropy: maxAnisotropy }));

  // Glossy Reflective Hangar Lobby Floor Grid
  const [flC, flCtx] = makeCanvas(512);
  const grad = flCtx.createRadialGradient(256, 256, 24, 256, 256, 256);
  grad.addColorStop(0, '#22314a');
  grad.addColorStop(0.55, '#111827');
  grad.addColorStop(1, '#080c16');
  flCtx.fillStyle = grad;
  flCtx.fillRect(0, 0, 512, 512);
  flCtx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
  flCtx.lineWidth = 2;
  for (let i = 0; i <= 512; i += 64) {
    flCtx.beginPath();
    flCtx.moveTo(i, 0);
    flCtx.lineTo(i, 512);
    flCtx.stroke();
    flCtx.beginPath();
    flCtx.moveTo(0, i);
    flCtx.lineTo(512, i);
    flCtx.stroke();
  }
  // Center pedestal ring
  flCtx.strokeStyle = 'rgba(244, 63, 94, 0.5)';
  flCtx.lineWidth = 4;
  flCtx.beginPath();
  flCtx.arc(256, 256, 118, 0, Math.PI * 2);
  flCtx.stroke();
  flCtx.strokeStyle = 'rgba(34, 211, 238, 0.7)';
  flCtx.lineWidth = 2;
  flCtx.beginPath();
  flCtx.arc(256, 256, 98, 0, Math.PI * 2);
  flCtx.stroke();
  const floorGridMap = reg(configureTexture(flC, { srgb: true, repeat: 1, anisotropy: maxAnisotropy, clamp: true }));

  // Soft Contact Shadow radial disc
  const [shC, shCtx] = makeCanvas(128);
  const shGrad = shCtx.createRadialGradient(64, 64, 6, 64, 64, 62);
  shGrad.addColorStop(0, 'rgba(0,0,0,0.62)');
  shGrad.addColorStop(0.55, 'rgba(0,0,0,0.28)');
  shGrad.addColorStop(1, 'rgba(0,0,0,0)');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadowMap = reg(configureTexture(shC, { srgb: true, clamp: true }));

  // Crisp holographic energy ring / reticle
  const [rC, rCtx] = makeCanvas(128);
  rCtx.clearRect(0, 0, 128, 128);
  rCtx.strokeStyle = '#22d3ee';
  rCtx.lineWidth = 4;
  rCtx.beginPath();
  rCtx.arc(64, 64, 48, 0, Math.PI * 2);
  rCtx.stroke();
  const reticleMap = reg(configureTexture(rC, { srgb: true, clamp: true }));

  return {
    asphaltMap,
    asphaltRough,
    grassMap,
    sandMap,
    concreteMap,
    concreteRough,
    metalMap,
    metalRough,
    fabricMap,
    floorGridMap,
    contactShadowMap,
    reticleMap,
    dispose: () => {
      all.forEach((t) => {
        try {
          t.dispose();
        } catch {}
      });
    },
  };
}
