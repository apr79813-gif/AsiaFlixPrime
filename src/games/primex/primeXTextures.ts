import * as THREE from 'three';

export interface PrimeXTexturePack {
  asphaltMap: THREE.CanvasTexture;
  asphaltRough: THREE.CanvasTexture;
  roadMarkedMap: THREE.CanvasTexture;
  grassMap: THREE.CanvasTexture;
  sandMap: THREE.CanvasTexture;
  snowMap: THREE.CanvasTexture;
  redRockMap: THREE.CanvasTexture;
  sciFiPlazaMap: THREE.CanvasTexture;
  tileFloorMap: THREE.CanvasTexture;
  harborWoodMap: THREE.CanvasTexture;
  waterMap: THREE.CanvasTexture;
  containerMap: THREE.CanvasTexture;
  railTrackMap: THREE.CanvasTexture;
  concreteMap: THREE.CanvasTexture;
  concreteRough: THREE.CanvasTexture;
  stuccoMap: THREE.CanvasTexture;
  metalMap: THREE.CanvasTexture;
  metalRough: THREE.CanvasTexture;
  fabricMap: THREE.CanvasTexture;
  barkMap: THREE.CanvasTexture;
  woodCrateMap: THREE.CanvasTexture;
  foliageMap: THREE.CanvasTexture;
  pineFoliageMap: THREE.CanvasTexture;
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
  opts: { srgb?: boolean; repeat?: number; repeatX?: number; repeatY?: number; anisotropy?: number; clamp?: boolean } = {}
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = opts.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (opts.clamp) {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  } else {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    const rx = opts.repeatX ?? opts.repeat ?? 1;
    const ry = opts.repeatY ?? opts.repeat ?? 1;
    tex.repeat.set(rx, ry);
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

  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Asphalt albedo + roughness
  const [aC, aCtx] = makeCanvas(256);
  const [arC, arCtx] = makeCanvas(256);
  aCtx.fillStyle = '#30343d';
  aCtx.fillRect(0, 0, 256, 256);
  arCtx.fillStyle = '#c8c8c8';
  arCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const v = 34 + Math.floor(rand() * 34);
    aCtx.fillStyle = `rgb(${v},${v + 1},${v + 4})`;
    aCtx.fillRect(x, y, 2, 2);
    const rv = 148 + Math.floor(rand() * 88);
    arCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    arCtx.fillRect(x, y, 2, 2);
  }
  aCtx.strokeStyle = 'rgba(18,20,24,0.45)';
  aCtx.lineWidth = 1.4;
  aCtx.beginPath();
  aCtx.moveTo(0, 90);
  aCtx.lineTo(118, 108);
  aCtx.lineTo(256, 96);
  aCtx.stroke();
  const asphaltMap = reg(configureTexture(aC, { srgb: true, repeat: 12, anisotropy: maxAnisotropy }));
  const asphaltRough = reg(configureTexture(arC, { srgb: false, repeat: 12, anisotropy: maxAnisotropy }));

  // Marked tactical road with dashed yellow center line & white shoulders
  const [rmC, rmCtx] = makeCanvas(256);
  rmCtx.drawImage(aC, 0, 0);
  rmCtx.fillStyle = 'rgba(235, 232, 220, 0.58)';
  rmCtx.fillRect(10, 0, 5, 256);
  rmCtx.fillRect(241, 0, 5, 256);
  rmCtx.fillStyle = 'rgba(245, 190, 75, 0.78)';
  for (let y = 10; y < 256; y += 52) {
    rmCtx.fillRect(124, y, 8, 28);
  }
  const roadMarkedMap = reg(configureTexture(rmC, { srgb: true, repeatX: 1, repeatY: 16, anisotropy: maxAnisotropy }));

  // Grass / Terrain albedo (lush sunlit meadow & tropical island green)
  const [gC, gCtx] = makeCanvas(256);
  gCtx.fillStyle = '#5a8a3d';
  gCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4600; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const shade = rand();
    gCtx.fillStyle =
      shade > 0.76 ? '#78ab52' : shade > 0.45 ? '#6fa14a' : shade > 0.2 ? '#497532' : '#5e9240';
    gCtx.fillRect(x, y, 2 + rand() * 3, 2.5 + rand() * 2.5);
  }
  const grassMap = reg(configureTexture(gC, { srgb: true, repeat: 32, anisotropy: maxAnisotropy }));

  // Desert Canyon Sand
  const [sC, sCtx] = makeCanvas(256);
  sCtx.fillStyle = '#b48356';
  sCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 6) {
    sCtx.fillStyle = y % 12 === 0 ? 'rgba(232,190,136,0.25)' : 'rgba(104,64,34,0.2)';
    sCtx.fillRect(0, y, 256, 4);
  }
  for (let i = 0; i < 2400; i++) {
    sCtx.fillStyle = rand() > 0.5 ? 'rgba(240,210,164,0.32)' : 'rgba(92,54,30,0.28)';
    sCtx.fillRect(rand() * 256, rand() * 256, 2, 2);
  }
  const sandMap = reg(configureTexture(sC, { srgb: true, repeat: 30, anisotropy: maxAnisotropy }));

  // Alpine Snow Pack
  const [snC, snCtx] = makeCanvas(256);
  snCtx.fillStyle = '#dce8f2';
  snCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    const shade = rand();
    snCtx.fillStyle = shade > 0.55 ? 'rgba(255,255,255,0.65)' : shade > 0.2 ? 'rgba(176,200,224,0.38)' : 'rgba(130,158,184,0.24)';
    snCtx.fillRect(rand() * 256, rand() * 256, 3 + rand() * 4, 2 + rand() * 3);
  }
  const snowMap = reg(configureTexture(snC, { srgb: true, repeat: 28, anisotropy: maxAnisotropy }));

  // Red Rock Canyon Cliff
  const [rrC, rrCtx] = makeCanvas(256);
  rrCtx.fillStyle = '#9c563a';
  rrCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 8) {
    rrCtx.fillStyle = y % 16 === 0 ? 'rgba(196,118,74,0.35)' : 'rgba(84,38,24,0.32)';
    rrCtx.fillRect(0, y, 256, 6);
  }
  for (let i = 0; i < 1600; i++) {
    rrCtx.fillStyle = rand() > 0.5 ? 'rgba(232,162,116,0.18)' : 'rgba(58,24,14,0.22)';
    rrCtx.fillRect(rand() * 256, rand() * 256, 3, 2);
  }
  const redRockMap = reg(configureTexture(rrC, { srgb: true, repeat: 2, anisotropy: maxAnisotropy }));

  // Sci-Fi Nextera Plaza
  const [sfC, sfCtx] = makeCanvas(256);
  sfCtx.fillStyle = '#252c3f';
  sfCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 64) {
    for (let x = 0; x < 256; x += 64) {
      sfCtx.fillStyle = (x + y) % 128 === 0 ? '#2e3852' : '#262f45';
      sfCtx.fillRect(x + 2, y + 2, 60, 60);
      sfCtx.strokeStyle = 'rgba(34,211,238,0.28)';
      sfCtx.lineWidth = 1.5;
      sfCtx.strokeRect(x + 1, y + 1, 62, 62);
    }
  }
  const sciFiPlazaMap = reg(configureTexture(sfC, { srgb: true, repeat: 24, anisotropy: maxAnisotropy }));

  // House Interior Tiled Floor
  const [tfC, tfCtx] = makeCanvas(256);
  tfCtx.fillStyle = '#b4ab9c';
  tfCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    for (let x = 0; x < 256; x += 32) {
      tfCtx.fillStyle = (x / 32 + y / 32) % 2 === 0 ? '#cfc7b9' : '#bfb6a6';
      tfCtx.fillRect(x + 1, y + 1, 30, 30);
    }
  }
  const tileFloorMap = reg(configureTexture(tfC, { srgb: true, repeat: 3, anisotropy: maxAnisotropy }));

  // Coastal Harbor Wood Deck
  const [hwC, hwCtx] = makeCanvas(256);
  hwCtx.fillStyle = '#7d5b3e';
  hwCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 24) {
    hwCtx.fillStyle = y % 48 === 0 ? 'rgba(255,228,196,0.12)' : 'rgba(40,26,14,0.18)';
    hwCtx.fillRect(0, y, 256, 22);
    hwCtx.fillStyle = '#3c2a1b';
    hwCtx.fillRect(0, y + 22, 256, 2);
  }
  const harborWoodMap = reg(configureTexture(hwC, { srgb: true, repeat: 6, anisotropy: maxAnisotropy }));

  // Water Shimmer Surface (River & Harbor)
  const [wtC, wtCtx] = makeCanvas(256);
  wtCtx.fillStyle = '#1b6d8a';
  wtCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 60; i++) {
    wtCtx.fillStyle = i % 2 === 0 ? 'rgba(130,224,250,0.22)' : 'rgba(14,72,102,0.26)';
    wtCtx.beginPath();
    wtCtx.ellipse(rand() * 256, rand() * 256, 18 + rand() * 26, 3 + rand() * 5, 0, 0, Math.PI * 2);
    wtCtx.fill();
  }
  const waterMap = reg(configureTexture(wtC, { srgb: true, repeatX: 10, repeatY: 4, anisotropy: maxAnisotropy }));

  // Corrugated Shipping Container
  const [ctC, ctCtx] = makeCanvas(256);
  ctCtx.fillStyle = '#d4d8dc';
  ctCtx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 12) {
    ctCtx.fillStyle = 'rgba(0,0,0,0.16)';
    ctCtx.fillRect(x, 0, 5, 256);
    ctCtx.fillStyle = 'rgba(255,255,255,0.16)';
    ctCtx.fillRect(x + 5, 0, 4, 256);
  }
  ctCtx.strokeStyle = 'rgba(0,0,0,0.28)';
  ctCtx.lineWidth = 8;
  ctCtx.strokeRect(4, 4, 248, 248);
  const containerMap = reg(configureTexture(ctC, { srgb: true, clamp: true, anisotropy: maxAnisotropy }));

  // Alpine Railroad Ties & Rails
  const [rtC, rtCtx] = makeCanvas(256);
  rtCtx.fillStyle = '#5c6670';
  rtCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 28) {
    rtCtx.fillStyle = '#4a3525';
    rtCtx.fillRect(28, y, 200, 12);
  }
  rtCtx.fillStyle = '#a4b0bc';
  rtCtx.fillRect(58, 0, 14, 256);
  rtCtx.fillRect(184, 0, 14, 256);
  const railTrackMap = reg(configureTexture(rtC, { srgb: true, repeatX: 1, repeatY: 20, anisotropy: maxAnisotropy }));

  // Concrete panels
  const [cC, cCtx] = makeCanvas(256);
  const [crC, crCtx] = makeCanvas(256);
  cCtx.fillStyle = '#7c818a';
  cCtx.fillRect(0, 0, 256, 256);
  crCtx.fillStyle = '#d4d4d4';
  crCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 64) {
    for (let x = 0; x < 256; x += 64) {
      const shade = 112 + Math.floor(rand() * 24);
      cCtx.fillStyle = `rgb(${shade + 4},${shade + 2},${shade - 2})`;
      cCtx.fillRect(x + 2, y + 2, 60, 60);
      cCtx.strokeStyle = 'rgba(25,22,20,0.42)';
      cCtx.lineWidth = 2;
      cCtx.strokeRect(x + 1, y + 1, 62, 62);
    }
  }
  for (let i = 0; i < 1600; i++) {
    cCtx.fillStyle = rand() > 0.5 ? 'rgba(255,245,230,0.06)' : 'rgba(20,16,12,0.09)';
    cCtx.fillRect(rand() * 256, rand() * 256, 3, 2);
    const rv = 175 + Math.floor(rand() * 68);
    crCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    crCtx.fillRect(rand() * 256, rand() * 256, 4, 4);
  }
  const concreteMap = reg(configureTexture(cC, { srgb: true, repeat: 2, anisotropy: maxAnisotropy }));
  const concreteRough = reg(configureTexture(crC, { srgb: false, repeat: 2, anisotropy: maxAnisotropy }));

  // Weathered stucco / tactical plaster walls
  const [stC, stCtx] = makeCanvas(256);
  stCtx.fillStyle = '#c8c0b4';
  stCtx.fillRect(0, 0, 256, 256);
  const grime = stCtx.createLinearGradient(0, 0, 0, 256);
  grime.addColorStop(0, 'rgba(30,24,20,0.2)');
  grime.addColorStop(0.28, 'rgba(0,0,0,0)');
  grime.addColorStop(0.8, 'rgba(40,34,26,0.08)');
  grime.addColorStop(1, 'rgba(28,22,16,0.32)');
  stCtx.fillStyle = grime;
  stCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2800; i++) {
    stCtx.fillStyle = rand() > 0.5 ? 'rgba(255,250,240,0.09)' : 'rgba(50,42,34,0.1)';
    stCtx.fillRect(rand() * 256, rand() * 256, 2 + rand() * 2, 2);
  }
  const stuccoMap = reg(configureTexture(stC, { srgb: true, repeat: 2, anisotropy: maxAnisotropy }));

  // Brushed Gunmetal
  const [mC, mCtx] = makeCanvas(256);
  const [mrC, mrCtx] = makeCanvas(256);
  mCtx.fillStyle = '#2d3442';
  mCtx.fillRect(0, 0, 256, 256);
  mrCtx.fillStyle = '#686868';
  mrCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    const v = 38 + Math.floor(rand() * 22);
    mCtx.fillStyle = `rgb(${v},${v + 5},${v + 12})`;
    mCtx.fillRect(0, y, 256, 1.5);
    const rv = 70 + Math.floor(rand() * 48);
    mrCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    mrCtx.fillRect(0, y, 256, 1.5);
  }
  const metalMap = reg(configureTexture(mC, { srgb: true, repeat: 2, anisotropy: maxAnisotropy }));
  const metalRough = reg(configureTexture(mrC, { srgb: false, repeat: 2, anisotropy: maxAnisotropy }));

  // Tactical woven fabric
  const [fC, fCtx] = makeCanvas(128);
  fCtx.fillStyle = '#2c333f';
  fCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 4) {
    for (let x = 0; x < 128; x += 4) {
      fCtx.fillStyle = (x + y) % 8 === 0 ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.16)';
      fCtx.fillRect(x, y, 2, 2);
    }
  }
  const fabricMap = reg(configureTexture(fC, { srgb: true, repeat: 3, anisotropy: maxAnisotropy }));

  // Organic tree bark grooves
  const [bC, bCtx] = makeCanvas(128);
  bCtx.fillStyle = '#4e3b2b';
  bCtx.fillRect(0, 0, 128, 128);
  for (let x = 0; x < 128; x += 4) {
    const d = Math.floor(rand() * 24) - 12;
    bCtx.fillStyle = `rgb(${76 + d},${56 + d},${38 + d})`;
    bCtx.fillRect(x, 0, 3 + rand() * 2, 128);
  }
  for (let i = 0; i < 380; i++) {
    bCtx.fillStyle = rand() > 0.5 ? 'rgba(30,20,12,0.45)' : 'rgba(120,96,70,0.22)';
    bCtx.fillRect(rand() * 128, rand() * 128, 2, 6 + rand() * 10);
  }
  const barkMap = reg(configureTexture(bC, { srgb: true, repeat: 2, anisotropy: maxAnisotropy }));

  // Wooden military ammo crate
  const [wC, wCtx] = makeCanvas(256);
  wCtx.fillStyle = '#7c5634';
  wCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    wCtx.fillStyle = y % 64 === 0 ? 'rgba(0,0,0,0.1)' : 'rgba(255,230,190,0.06)';
    wCtx.fillRect(0, y, 256, 30);
    wCtx.fillStyle = '#3c2918';
    wCtx.fillRect(0, y + 30, 256, 2);
  }
  wCtx.strokeStyle = '#27292e';
  wCtx.lineWidth = 18;
  wCtx.strokeRect(9, 9, 238, 238);
  wCtx.beginPath();
  wCtx.moveTo(14, 14);
  wCtx.lineTo(242, 242);
  wCtx.stroke();
  const woodCrateMap = reg(configureTexture(wC, { srgb: true, clamp: true, anisotropy: maxAnisotropy }));

  // Mottled organic foliage
  const [foC, foCtx] = makeCanvas(128);
  foCtx.fillStyle = '#3f5f35';
  foCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 820; i++) {
    foCtx.fillStyle =
      rand() > 0.65 ? '#5c7c42' : rand() > 0.35 ? '#35522c' : rand() > 0.1 ? '#6e7c44' : '#243a1f';
    foCtx.beginPath();
    foCtx.arc(rand() * 128, rand() * 128, 2 + rand() * 3.5, 0, Math.PI * 2);
    foCtx.fill();
  }
  const foliageMap = reg(configureTexture(foC, { srgb: true, repeat: 2, anisotropy: maxAnisotropy }));

  // Alpine frosted pine foliage
  const [pfC, pfCtx] = makeCanvas(128);
  pfCtx.fillStyle = '#24423a';
  pfCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 700; i++) {
    const r = rand();
    pfCtx.fillStyle = r > 0.72 ? '#e2eef5' : r > 0.35 ? '#2f594c' : '#1b352d';
    pfCtx.fillRect(rand() * 128, rand() * 128, 3, 2);
  }
  const pineFoliageMap = reg(configureTexture(pfC, { srgb: true, repeat: 2, anisotropy: maxAnisotropy }));

  // Glossy Reflective Hangar Lobby Floor Grid
  const [flC, flCtx] = makeCanvas(512);
  const grad = flCtx.createRadialGradient(256, 256, 18, 256, 256, 256);
  grad.addColorStop(0, '#27314a');
  grad.addColorStop(0.5, '#121826');
  grad.addColorStop(1, '#070a12');
  flCtx.fillStyle = grad;
  flCtx.fillRect(0, 0, 512, 512);
  flCtx.strokeStyle = 'rgba(245, 158, 11, 0.18)';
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
  flCtx.strokeStyle = 'rgba(245, 158, 11, 0.65)';
  flCtx.lineWidth = 4;
  flCtx.beginPath();
  flCtx.arc(256, 256, 122, 0, Math.PI * 2);
  flCtx.stroke();
  flCtx.strokeStyle = 'rgba(34, 211, 238, 0.72)';
  flCtx.lineWidth = 2;
  flCtx.beginPath();
  flCtx.arc(256, 256, 98, 0, Math.PI * 2);
  flCtx.stroke();
  const floorGridMap = reg(configureTexture(flC, { srgb: true, repeat: 1, anisotropy: maxAnisotropy, clamp: true }));

  // Soft Contact Shadow radial disc
  const [shC, shCtx] = makeCanvas(128);
  const shGrad = shCtx.createRadialGradient(64, 64, 6, 64, 64, 62);
  shGrad.addColorStop(0, 'rgba(0,0,0,0.68)');
  shGrad.addColorStop(0.55, 'rgba(0,0,0,0.32)');
  shGrad.addColorStop(1, 'rgba(0,0,0,0)');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadowMap = reg(configureTexture(shC, { srgb: true, clamp: true }));

  // Crisp holographic energy ring / reticle
  const [rC, rCtx] = makeCanvas(128);
  rCtx.clearRect(0, 0, 128, 128);
  rCtx.strokeStyle = '#f59e0b';
  rCtx.lineWidth = 4;
  rCtx.beginPath();
  rCtx.arc(64, 64, 48, 0, Math.PI * 2);
  rCtx.stroke();
  const reticleMap = reg(configureTexture(rC, { srgb: true, clamp: true }));

  return {
    asphaltMap,
    asphaltRough,
    roadMarkedMap,
    grassMap,
    sandMap,
    snowMap,
    redRockMap,
    sciFiPlazaMap,
    tileFloorMap,
    harborWoodMap,
    waterMap,
    containerMap,
    railTrackMap,
    concreteMap,
    concreteRough,
    stuccoMap,
    metalMap,
    metalRough,
    fabricMap,
    barkMap,
    woodCrateMap,
    foliageMap,
    pineFoliageMap,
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

const faceTextureCache = new Map<string, THREE.CanvasTexture>();

/** Generates a crisp realistic painted human face CanvasTexture (mapped onto curved front face patch). */
export function createHumanFaceTexture(skinHex: string, irisHex = '#2c4a3e'): THREE.CanvasTexture {
  const key = `${skinHex}|${irisHex}`;
  const existing = faceTextureCache.get(key);
  if (existing) return existing;

  const [c, ctx] = makeCanvas(256);

  // Base warm skin fill + subtle cheekbone & jawline shading
  ctx.fillStyle = skinHex || '#e5b89b';
  ctx.fillRect(0, 0, 256, 256);

  const faceGrad = ctx.createRadialGradient(128, 118, 22, 128, 128, 132);
  faceGrad.addColorStop(0, 'rgba(255,244,232,0.22)');
  faceGrad.addColorStop(0.65, 'rgba(255,210,185,0.0)');
  faceGrad.addColorStop(1, 'rgba(68,36,20,0.28)');
  ctx.fillStyle = faceGrad;
  ctx.fillRect(0, 0, 256, 256);

  // Warm cheek blush
  [66, 190].forEach((cx) => {
    const blush = ctx.createRadialGradient(cx, 146, 4, cx, 146, 32);
    blush.addColorStop(0, 'rgba(218,98,84,0.16)');
    blush.addColorStop(1, 'rgba(218,98,84,0)');
    ctx.fillStyle = blush;
    ctx.fillRect(cx - 34, 112, 68, 68);
  });

  // Eyebrows (expressive angled tactical look)
  ctx.strokeStyle = '#1f1612';
  ctx.lineCap = 'round';
  ctx.lineWidth = 8.5;
  ctx.beginPath();
  ctx.moveTo(54, 92);
  ctx.quadraticCurveTo(82, 81, 108, 91);
  ctx.moveTo(202, 92);
  ctx.quadraticCurveTo(174, 81, 148, 91);
  ctx.stroke();

  // Realistic Eyes (sclera, dark crease, iris, pupil, eyelashes, specular glint)
  [82, 174].forEach((ex) => {
    // Upper eyelid crease shadow
    ctx.strokeStyle = 'rgba(72,38,24,0.45)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(ex, 116, 24, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();

    // Eye white (sclera)
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.ellipse(ex, 114, 21, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    // Iris
    ctx.fillStyle = irisHex;
    ctx.beginPath();
    ctx.arc(ex, 114, 9.5, 0, Math.PI * 2);
    ctx.fill();

    // Pupil
    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.arc(ex, 114, 4.8, 0, Math.PI * 2);
    ctx.fill();

    // Specular highlight glint
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.arc(ex - 3.2, 110.5, 2.4, 0, Math.PI * 2);
    ctx.fill();

    // Upper lash line
    ctx.strokeStyle = '#14100d';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.ellipse(ex, 114, 22, 11.5, 0, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
  });

  // Nose bridge highlight & subtle nostril shading
  ctx.strokeStyle = 'rgba(255,244,230,0.34)';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(128, 108);
  ctx.lineTo(128, 152);
  ctx.stroke();

  ctx.fillStyle = 'rgba(92,50,32,0.38)';
  ctx.beginPath();
  ctx.ellipse(118, 158, 7.5, 4, 0.25, 0, Math.PI * 2);
  ctx.ellipse(138, 158, 7.5, 4, -0.25, 0, Math.PI * 2);
  ctx.fill();

  // Subtle determined mouth / lips
  ctx.fillStyle = '#a85a50';
  ctx.beginPath();
  ctx.moveTo(100, 188);
  ctx.quadraticCurveTo(128, 181, 156, 188);
  ctx.quadraticCurveTo(128, 200, 100, 188);
  ctx.fill();

  ctx.strokeStyle = '#6d342c';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(99, 188);
  ctx.quadraticCurveTo(128, 191, 157, 188);
  ctx.stroke();

  // Chin highlight & subtle jaw contour
  ctx.strokeStyle = 'rgba(72,40,22,0.22)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(128, 196, 36, Math.PI * 0.22, Math.PI * 0.78);
  ctx.stroke();

  const tex = configureTexture(c, { srgb: true, clamp: true });
  faceTextureCache.set(key, tex);
  return tex;
}

