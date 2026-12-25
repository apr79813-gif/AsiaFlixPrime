import * as THREE from 'three';

export interface PrimeXTexturePack {
  asphaltMap: THREE.CanvasTexture;
  asphaltRough: THREE.CanvasTexture;
  roadMarkedMap: THREE.CanvasTexture;
  grassMap: THREE.CanvasTexture;
  sandMap: THREE.CanvasTexture;
  concreteMap: THREE.CanvasTexture;
  concreteRough: THREE.CanvasTexture;
  stuccoMap: THREE.CanvasTexture;
  metalMap: THREE.CanvasTexture;
  metalRough: THREE.CanvasTexture;
  fabricMap: THREE.CanvasTexture;
  barkMap: THREE.CanvasTexture;
  woodCrateMap: THREE.CanvasTexture;
  foliageMap: THREE.CanvasTexture;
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
  for (let i = 0; i < 4500; i++) {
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
  const asphaltMap = reg(configureTexture(aC, { srgb: true, repeat: 8, anisotropy: maxAnisotropy }));
  const asphaltRough = reg(configureTexture(arC, { srgb: false, repeat: 8, anisotropy: maxAnisotropy }));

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
  const roadMarkedMap = reg(configureTexture(rmC, { srgb: true, repeat: 10, anisotropy: maxAnisotropy }));

  // Grass / Terrain albedo (richer olive-earth mix)
  const [gC, gCtx] = makeCanvas(256);
  gCtx.fillStyle = '#4e623f';
  gCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const shade = rand();
    gCtx.fillStyle =
      shade > 0.72 ? '#68794c' : shade > 0.42 ? '#445738' : shade > 0.16 ? '#5e563c' : '#35452e';
    gCtx.fillRect(x, y, 2 + rand() * 2.5, 2.5 + rand() * 2.5);
  }
  const grassMap = reg(configureTexture(gC, { srgb: true, repeat: 22, anisotropy: maxAnisotropy }));

  // Desert Canyon Sand
  const [sC, sCtx] = makeCanvas(256);
  sCtx.fillStyle = '#a47d54';
  sCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 6) {
    sCtx.fillStyle = y % 12 === 0 ? 'rgba(222,184,132,0.22)' : 'rgba(98,66,38,0.18)';
    sCtx.fillRect(0, y, 256, 4);
  }
  for (let i = 0; i < 2600; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    sCtx.fillStyle = rand() > 0.5 ? 'rgba(235,205,156,0.32)' : 'rgba(84,54,32,0.28)';
    sCtx.fillRect(x, y, 2, 2);
  }
  const sandMap = reg(configureTexture(sC, { srgb: true, repeat: 20, anisotropy: maxAnisotropy }));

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
  for (let i = 0; i < 1800; i++) {
    cCtx.fillStyle = rand() > 0.5 ? 'rgba(255,245,230,0.06)' : 'rgba(20,16,12,0.09)';
    cCtx.fillRect(rand() * 256, rand() * 256, 3, 2);
    const rv = 175 + Math.floor(rand() * 68);
    crCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    crCtx.fillRect(rand() * 256, rand() * 256, 4, 4);
  }
  const concreteMap = reg(configureTexture(cC, { srgb: true, repeat: 2, anisotropy: maxAnisotropy }));
  const concreteRough = reg(configureTexture(crC, { srgb: false, repeat: 2, anisotropy: maxAnisotropy }));

  // Weathered stucco / tactical plaster walls with subtle vertical rain grime
  const [stC, stCtx] = makeCanvas(256);
  stCtx.fillStyle = '#c5beb2';
  stCtx.fillRect(0, 0, 256, 256);
  const grime = stCtx.createLinearGradient(0, 0, 0, 256);
  grime.addColorStop(0, 'rgba(30,24,20,0.22)');
  grime.addColorStop(0.25, 'rgba(0,0,0,0)');
  grime.addColorStop(0.8, 'rgba(40,34,26,0.08)');
  grime.addColorStop(1, 'rgba(28,22,16,0.34)');
  stCtx.fillStyle = grime;
  stCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3200; i++) {
    stCtx.fillStyle = rand() > 0.5 ? 'rgba(255,250,240,0.09)' : 'rgba(50,42,34,0.1)';
    stCtx.fillRect(rand() * 256, rand() * 256, 2 + rand() * 2, 2);
  }
  const stuccoMap = reg(configureTexture(stC, { srgb: true, repeat: 2, anisotropy: maxAnisotropy }));

  // Brushed Gunmetal + Carbon sheen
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
  for (let i = 0; i < 420; i++) {
    bCtx.fillStyle = rand() > 0.5 ? 'rgba(30,20,12,0.45)' : 'rgba(120,96,70,0.22)';
    bCtx.fillRect(rand() * 128, rand() * 128, 2, 6 + rand() * 10);
  }
  const barkMap = reg(configureTexture(bC, { srgb: true, repeat: 2, anisotropy: maxAnisotropy }));

  // Wooden military ammo crate with iron corner straps
  const [wC, wCtx] = makeCanvas(256);
  wCtx.fillStyle = '#7c5634';
  wCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    wCtx.fillStyle = y % 64 === 0 ? 'rgba(0,0,0,0.1)' : 'rgba(255,230,190,0.06)';
    wCtx.fillRect(0, y, 256, 30);
    wCtx.fillStyle = '#3c2918';
    wCtx.fillRect(0, y + 30, 256, 2);
  }
  // Iron frame border + diagonal brace
  wCtx.strokeStyle = '#27292e';
  wCtx.lineWidth = 18;
  wCtx.strokeRect(9, 9, 238, 238);
  wCtx.beginPath();
  wCtx.moveTo(14, 14);
  wCtx.lineTo(242, 242);
  wCtx.stroke();
  const woodCrateMap = reg(configureTexture(wC, { srgb: true, clamp: true, anisotropy: maxAnisotropy }));

  // Mottled organic foliage grain
  const [foC, foCtx] = makeCanvas(128);
  foCtx.fillStyle = '#3f5f35';
  foCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 900; i++) {
    foCtx.fillStyle =
      rand() > 0.65 ? '#5c7c42' : rand() > 0.35 ? '#35522c' : rand() > 0.1 ? '#6e7c44' : '#243a1f';
    foCtx.beginPath();
    foCtx.arc(rand() * 128, rand() * 128, 2 + rand() * 3.5, 0, Math.PI * 2);
    foCtx.fill();
  }
  const foliageMap = reg(configureTexture(foC, { srgb: true, repeat: 2, anisotropy: maxAnisotropy }));

  // Glossy Reflective Hangar Lobby Floor Grid (warm amber + cyan esports vibe)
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
    concreteMap,
    concreteRough,
    stuccoMap,
    metalMap,
    metalRough,
    fabricMap,
    barkMap,
    woodCrateMap,
    foliageMap,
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
