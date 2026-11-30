import * as THREE from 'three';

export const ROAD_WIDTH = 13.0;
export const RACE_LENGTH = 4200; // meters (~4.2 km classic stage)
export const LEFT_LANE_X = -3.2; // oncoming civilian traffic
export const RIGHT_LANE_X = 3.2; // main travel lane

export const ZONES = [
  { id: 'highway', label: 'COUNTRY HIGHWAY', fog: 0xa8d5ff },
  { id: 'mountain', label: 'MOUNTAIN HILLS', fog: 0x9fc8f5 },
  { id: 'city', label: 'HIGHWAY CITY', fog: 0xd8c3b8 },
];

export function getZoneAt(s) {
  const m = ((s % RACE_LENGTH) + RACE_LENGTH) % RACE_LENGTH;
  if (m < 1400) return ZONES[0];
  if (m < 2800) return ZONES[1];
  return ZONES[2];
}

function getZoneWeights(s) {
  const m = ((s % RACE_LENGTH) + RACE_LENGTH) % RACE_LENGTH;
  const blend = 140;
  // Smooth transitions at 1400m and 2800m
  const mtnIn = smoothstep(1400 - blend, 1400 + blend, m);
  const cityIn = smoothstep(2800 - blend, 2800 + blend, m);
  const highway = 1 - mtnIn;
  const mountain = Math.max(0, mtnIn - cityIn);
  const city = cityIn;
  return { highway, mountain, city };
}

const CHUNK_LEN = 25;
const CHUNK_STEPS = 5; // 5m longitudinal resolution for smooth curves & hills
const CHUNK_COUNT = 15; // 375m sliding window

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function roadCenterX(s) {
  const w = smoothstep(35, 160, s);
  return (
    42 * Math.sin(s * 0.0068) +
    19 * Math.sin(s * 0.0145 + 0.5) +
    9 * Math.sin(s * 0.027)
  ) * w;
}

export function roadElevationY(s) {
  const w = smoothstep(25, 130, s);
  return (
    10.5 * Math.sin(s * 0.0105) +
    5.0 * Math.sin(s * 0.022 + 0.9) +
    2.4 * Math.cos(s * 0.039)
  ) * w;
}

export function getRoadFrame(s) {
  const eps = 0.25;
  const x0 = roadCenterX(s - eps);
  const x1 = roadCenterX(s + eps);
  const y0 = roadElevationY(s - eps);
  const y1 = roadElevationY(s + eps);

  const dx = (x1 - x0) / (2 * eps);
  const dy = (y1 - y0) / (2 * eps);
  const dz = -1;

  const tangent = new THREE.Vector3(dx, dy, dz).normalize();
  const horizLen = Math.hypot(dx, 1);
  // Cross((dx, 0, -1), (0, 1, 0)) = (1, 0, dx) -> points right of forward travel
  const right = new THREE.Vector3(1 / horizLen, 0, dx / horizLen);
  const up = new THREE.Vector3().crossVectors(right, tangent).normalize();
  const yaw = Math.atan2(-dx, 1); // rotation.y so local -Z aligns with horizontal tangent
  const pitch = Math.atan2(dy, horizLen);

  return {
    pos: new THREE.Vector3(roadCenterX(s), roadElevationY(s), -s),
    tangent,
    right,
    up,
    dx,
    dy,
    yaw,
    pitch,
  };
}

export function getRoadCurvature(s) {
  const f0 = getRoadFrame(s - 6);
  const f1 = getRoadFrame(s + 6);
  return (f1.dx - f0.dx) / 12;
}

export function getHillOffset(s, lat) {
  const absLat = Math.abs(lat);
  const edge = ROAD_WIDTH * 0.5;
  if (absLat <= edge + 0.5) return -0.02;
  if (absLat <= edge + 3.5) return -0.1;

  const d = absLat - (edge + 3.5);
  const w = getZoneWeights(s);
  const sideBias = lat < 0 ? 1.15 : 0.95;

  const countryWave =
    0.55 +
    0.45 * Math.sin(s * 0.018 + (lat < 0 ? 0.7 : 2.2)) +
    0.25 * Math.cos(s * 0.041 + absLat * 0.08);
  const mountainWave =
    1.15 +
    0.75 * Math.abs(Math.sin(s * 0.024 + (lat < 0 ? 1.1 : 2.9))) +
    0.45 * Math.cos(s * 0.055 + absLat * 0.11);

  const heightMult = w.highway * 1.0 + w.mountain * 2.15 + w.city * 0.12;
  const wave = w.highway * countryWave + w.mountain * mountainWave + w.city * 0.35;
  const rise = Math.pow(Math.min(1, d / 75), 1.2) * 26 * wave * sideBias * heightMult;
  return -0.1 + rise;
}

export function getWorldPoint(s, lat, yOffset = 0) {
  const f = getRoadFrame(s);
  return f.pos
    .clone()
    .addScaledVector(f.right, lat)
    .add(new THREE.Vector3(0, yOffset, 0));
}

function makeAsphaltTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  // Classic Road Rash dark slate asphalt
  ctx.fillStyle = '#363c46';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle lane tire-wear shading
  for (const lx of [128, 384]) {
    const g = ctx.createLinearGradient(lx - 64, 0, lx + 64, 0);
    g.addColorStop(0, 'rgba(20,24,30,0)');
    g.addColorStop(0.5, 'rgba(18,22,28,0.28)');
    g.addColorStop(1, 'rgba(20,24,30,0)');
    ctx.fillStyle = g;
    ctx.fillRect(lx - 64, 0, 128, 512);
  }

  // Asphalt grain
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 42 + Math.floor(Math.random() * 36);
    ctx.fillStyle = `rgb(${v},${v + 4},${v + 10})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Solid white outer lane boundary lines
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(16, 0, 9, 512);
  ctx.fillRect(487, 0, 9, 512);

  // Dashed white outer/inner lane divider lines
  for (let y = 20; y < 512; y += 128) {
    ctx.fillRect(136, y, 7, 72);
    ctx.fillRect(369, y, 7, 72);
  }

  // Double yellow center lines
  ctx.fillStyle = '#facc15';
  ctx.fillRect(247, 0, 7, 512);
  ctx.fillRect(258, 0, 7, 512);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeTerrainDetailTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#d8d8d8';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle countryside field / grass stripes + speckle
  for (let y = 0; y < 256; y += 16) {
    ctx.fillStyle = y % 32 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.07)';
    ctx.fillRect(0, y, 256, 16);
  }
  for (let i = 0; i < 3200; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const v = 180 + Math.floor(Math.random() * 65);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBillboardTexture(title, subtitle, bg, accent) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 244, 116);

  ctx.fillStyle = accent;
  ctx.font = 'bold 28px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 128, 58);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText(subtitle, 128, 92);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCurveSignTexture(dir) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 116, 116);

  // Curved arrow
  ctx.strokeStyle = '#111827';
  ctx.fillStyle = '#111827';
  ctx.lineWidth = 12;
  ctx.beginPath();
  if (dir > 0) {
    ctx.moveTo(42, 102);
    ctx.quadraticCurveTo(42, 54, 86, 40);
  } else {
    ctx.moveTo(86, 102);
    ctx.quadraticCurveTo(86, 54, 42, 40);
  }
  ctx.stroke();

  ctx.beginPath();
  if (dir > 0) {
    ctx.moveTo(98, 38);
    ctx.lineTo(70, 24);
    ctx.lineTo(76, 56);
  } else {
    ctx.moveTo(30, 38);
    ctx.lineTo(58, 24);
    ctx.lineTo(52, 56);
  }
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBannerTexture(text, checkered = false) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (checkered) {
    for (let y = 0; y < 128; y += 32) {
      for (let x = 0; x < 512; x += 32) {
        ctx.fillStyle = ((x + y) / 32) % 2 === 0 ? '#111827' : '#f8fafc';
        ctx.fillRect(x, y, 32, 32);
      }
    }
    ctx.fillStyle = 'rgba(220,38,38,0.88)';
    ctx.fillRect(110, 26, 292, 76);
  } else {
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 0, 512, 12);
    ctx.fillRect(0, 116, 512, 12);
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 46px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 64);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCityFacadeTexture(baseHex, litHex) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 256);

  for (let y = 12; y < 246; y += 20) {
    for (let x = 10; x < 118; x += 18) {
      const lit = (x * 7 + y * 13) % 5 !== 0;
      ctx.fillStyle = lit ? litHex : '#111827';
      ctx.fillRect(x, y, 11, 12);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class CountrysideTrack {
  constructor(scene) {
    this.scene = scene;
    this.chunks = [];
    this.clouds = [];

    this.asphaltMat = new THREE.MeshStandardMaterial({
      map: makeAsphaltTexture(),
      roughness: 0.85,
      metalness: 0.05,
    });
    this.terrainMat = new THREE.MeshStandardMaterial({
      map: makeTerrainDetailTexture(),
      vertexColors: true,
      roughness: 0.96,
      metalness: 0.0,
    });
    this.trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.9 });
    this.foliageMatA = new THREE.MeshStandardMaterial({ color: 0x2f7d32, roughness: 0.85 });
    this.foliageMatB = new THREE.MeshStandardMaterial({ color: 0x4d8b31, roughness: 0.85 });
    this.pineMat = new THREE.MeshStandardMaterial({ color: 0x1e5631, roughness: 0.88 });
    this.rockMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.92, flatShading: true });
    this.railMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.6, roughness: 0.35 });
    this.lampGlowMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    this.postMat = new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.7, metalness: 0.3 });

    this.cityBuildingMats = [
      new THREE.MeshStandardMaterial({ map: makeCityFacadeTexture('#334155', '#bae6fd'), roughness: 0.65 }),
      new THREE.MeshStandardMaterial({ map: makeCityFacadeTexture('#475569', '#fde68a'), roughness: 0.7 }),
      new THREE.MeshStandardMaterial({ map: makeCityFacadeTexture('#3f3f46', '#93c5fd'), roughness: 0.6 }),
      new THREE.MeshStandardMaterial({ map: makeCityFacadeTexture('#57534e', '#fed7aa'), roughness: 0.75 }),
    ];
    this.roofMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });

    this.billboardMats = [
      new THREE.MeshBasicMaterial({ map: makeBillboardTexture('ROAD RASH', 'CLASSIC 95 TOUR', '#1e3a8a', '#facc15') }),
      new THREE.MeshBasicMaterial({ map: makeBillboardTexture('TURBO OIL', 'FULL SYNTHETIC', '#7f1d1d', '#fb923c') }),
      new THREE.MeshBasicMaterial({ map: makeBillboardTexture('DINER 66', 'COLD SODA & BURGERS', '#14532d', '#fde047') }),
      new THREE.MeshBasicMaterial({ map: makeBillboardTexture('NITRO GARAGE', 'PARTS & REPAIRS', '#312e81', '#38bdf8') }),
    ];
    this.curveRightMat = new THREE.MeshBasicMaterial({ map: makeCurveSignTexture(1) });
    this.curveLeftMat = new THREE.MeshBasicMaterial({ map: makeCurveSignTexture(-1) });

    this._initSkyAndClouds();
    this._initGantries();
    this._initChunks();
    this.update(0, 0);
  }

  _initSkyAndClouds() {
    // Sky dome gradient
    const skyGeo = new THREE.SphereGeometry(420, 24, 16);
    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 4;
    skyCanvas.height = 256;
    const ctx = skyCanvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, '#2563eb');
    grad.addColorStop(0.35, '#4f96eb');
    grad.addColorStop(0.55, '#a8d5ff');
    grad.addColorStop(1.0, '#dbeafe');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 4, 256);
    const skyTex = new THREE.CanvasTexture(skyCanvas);
    skyTex.colorSpace = THREE.SRGBColorSpace;

    this.skyDome = new THREE.Mesh(
      skyGeo,
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, depthWrite: false, fog: false })
    );
    this.scene.add(this.skyDome);

    // Scattered white fluffy cloud clusters
    const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, fog: false });
    for (let i = 0; i < 22; i++) {
      const cGroup = new THREE.Group();
      const puffs = 3 + (i % 3);
      for (let p = 0; p < puffs; p++) {
        const r = 7 + ((i * 3 + p * 5) % 6);
        const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), cloudMat);
        puff.scale.set(1.5, 0.55, 1.0);
        puff.position.set((p - 1) * 8.5, (p % 2) * 2.4, ((p * 3) % 5) - 2);
        cGroup.add(puff);
      }
      const angle = (i / 22) * Math.PI * 2;
      const dist = 160 + (i % 4) * 45;
      cGroup.userData.offsetX = Math.cos(angle) * dist;
      cGroup.userData.offsetZ = Math.sin(angle) * dist;
      cGroup.userData.height = 46 + (i % 5) * 10;
      this.scene.add(cGroup);
      this.clouds.push(cGroup);
    }
  }

  _buildGantry(sPos, label, checkered) {
    const f = getRoadFrame(sPos);
    const g = new THREE.Group();
    g.position.copy(f.pos);
    g.rotation.y = f.yaw;

    const span = ROAD_WIDTH + 1.6;
    for (const sx of [-1, 1]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.45, 6.2, 0.45), this.postMat);
      pillar.position.set(sx * span * 0.5, 3.1, 0);
      pillar.castShadow = true;
      g.add(pillar);
    }
    const banner = new THREE.Mesh(
      new THREE.BoxGeometry(span + 0.6, 1.75, 0.28),
      new THREE.MeshBasicMaterial({ map: makeBannerTexture(label, checkered) })
    );
    banner.position.set(0, 5.4, 0);
    g.add(banner);
    this.scene.add(g);
  }

  _initGantries() {
    this._buildGantry(2, 'ROAD RASH START', false);
    this._buildGantry(1400, 'MOUNTAIN HILLS', false);
    this._buildGantry(2800, 'HIGHWAY CITY', false);
    this._buildGantry(RACE_LENGTH, 'FINISH LINE', true);
  }

  _initChunks() {
    for (let i = 0; i < CHUNK_COUNT; i++) {
      const grp = new THREE.Group();
      this.scene.add(grp);
      this.chunks.push({ index: -9999, group: grp });
    }
  }

  _createTree(seed) {
    const g = new THREE.Group();
    const h = 3.2 + (seed % 4) * 0.85;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.35, h * 0.45, 6), this.trunkMat);
    trunk.position.y = h * 0.22;
    trunk.castShadow = true;
    g.add(trunk);

    const mat = seed % 2 === 0 ? this.foliageMatA : this.foliageMatB;
    const crown1 = new THREE.Mesh(new THREE.ConeGeometry(1.6 + (seed % 3) * 0.3, h * 0.72, 7), mat);
    crown1.position.y = h * 0.65;
    crown1.castShadow = true;
    g.add(crown1);

    const crown2 = new THREE.Mesh(new THREE.ConeGeometry(1.15, h * 0.5, 7), mat);
    crown2.position.y = h * 0.92;
    g.add(crown2);
    return g;
  }

  _createBoulder(seed) {
    const r = 1.4 + (seed % 4) * 0.75;
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), this.rockMat);
    rock.scale.set(1.2, 0.8 + (seed % 3) * 0.25, 1.0);
    rock.position.y = r * 0.45;
    rock.castShadow = true;
    return rock;
  }

  _createCityBuilding(seed, yaw) {
    const g = new THREE.Group();
    const w = 6.5 + (seed % 3) * 2.2;
    const d = 7.5 + ((seed * 3) % 3) * 2.5;
    const h = 11 + (seed % 5) * 5.2;
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      this.cityBuildingMats[seed % this.cityBuildingMats.length]
    );
    body.position.y = h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(w * 0.8, 1.1, d * 0.8), this.roofMat);
    roof.position.y = h + 0.55;
    g.add(roof);
    g.rotation.y = yaw;
    return g;
  }

  _createHighwayLamp(side, yaw) {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 5.6, 6), this.railMat);
    pole.position.y = 2.8;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.1, 0.1), this.railMat);
    arm.position.set(-side * 0.9, 5.55, 0);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.12, 0.24), this.lampGlowMat);
    bulb.position.set(-side * 1.55, 5.46, 0);
    g.add(pole, arm, bulb);
    g.rotation.y = yaw;
    return g;
  }

  _createBillboard(seed, yaw) {
    const g = new THREE.Group();
    for (const sx of [-1.4, 1.4]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 4.2, 6), this.postMat);
      post.position.set(sx, 2.1, 0);
      post.castShadow = true;
      g.add(post);
    }
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(5.2, 2.5, 0.22),
      this.billboardMats[seed % this.billboardMats.length]
    );
    board.position.set(0, 3.6, 0);
    board.castShadow = true;
    g.add(board);
    g.rotation.y = yaw;
    return g;
  }

  _createCurveSign(dir, yaw) {
    const g = new THREE.Group();
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.4, 6), this.postMat);
    post.position.y = 1.2;
    g.add(post);

    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 1.15, 0.08),
      dir > 0 ? this.curveRightMat : this.curveLeftMat
    );
    plate.position.y = 2.45;
    plate.rotation.z = Math.PI / 4;
    g.add(plate);
    g.rotation.y = yaw;
    return g;
  }

  _rebuildChunk(chunkObj, chunkIdx) {
    chunkObj.index = chunkIdx;
    const grp = chunkObj.group;
    while (grp.children.length > 0) {
      const child = grp.children[0];
      if (child.geometry) child.geometry.dispose();
      grp.remove(child);
    }

    const sStart = chunkIdx * CHUNK_LEN;
    const stepLen = CHUNK_LEN / CHUNK_STEPS;
    const halfW = ROAD_WIDTH * 0.5;

    // 1. Road Asphalt Strip Geometry
    const rPos = [];
    const rUv = [];
    const rIdx = [];
    for (let i = 0; i <= CHUNK_STEPS; i++) {
      const s = sStart + i * stepLen;
      const f = getRoadFrame(s);
      const pL = f.pos.clone().addScaledVector(f.right, -halfW);
      const pR = f.pos.clone().addScaledVector(f.right, halfW);
      rPos.push(pL.x, pL.y + 0.02, pL.z, pR.x, pR.y + 0.02, pR.z);
      const v = (i / CHUNK_STEPS) * 2.0;
      rUv.push(0, v, 1, v);

      if (i < CHUNK_STEPS) {
        const b = i * 2;
        rIdx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }
    const roadGeo = new THREE.BufferGeometry();
    roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(rPos, 3));
    roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(rUv, 2));
    roadGeo.setIndex(rIdx);
    roadGeo.computeVertexNormals();
    const roadMesh = new THREE.Mesh(roadGeo, this.asphaltMat);
    roadMesh.receiveShadow = true;
    grp.add(roadMesh);

    // 2. Rolling Green & Brown Countryside Hills on Left & Right
    const latOffsets = [-95, -62, -36, -18, -9.5, -halfW, halfW, 9.5, 18, 36, 62, 95];
    const cols = latOffsets.length;
    const tPos = [];
    const tCol = [];
    const tUv = [];
    const tIdx = [];

    for (let i = 0; i <= CHUNK_STEPS; i++) {
      const s = sStart + i * stepLen;
      const f = getRoadFrame(s);
      const w = getZoneWeights(s);
      const fieldWave = 0.5 + 0.5 * Math.sin(s * 0.015);
      for (let j = 0; j < cols; j++) {
        const lat = latOffsets[j];
        const pt = f.pos.clone().addScaledVector(f.right, lat);
        const yOff = getHillOffset(s, lat);
        tPos.push(pt.x, pt.y + yOff, pt.z);
        tUv.push((lat + 95) * 0.05, (i / CHUNK_STEPS) * 2);

        const absL = Math.abs(lat);
        // Country Highway colors
        let cr, cg, cb;
        if (absL <= halfW + 3.6) {
          cr = 0.52; cg = 0.44; cb = 0.32;
        } else if (lat < 0) {
          cr = 0.45 + 0.14 * fieldWave;
          cg = 0.30 + 0.12 * fieldWave;
          cb = 0.16;
        } else {
          cr = 0.24 + 0.10 * fieldWave;
          cg = 0.56 + 0.14 * fieldWave;
          cb = 0.20;
        }

        // Mountain Hills colors (rocky slate/brown + snow high peaks)
        let mr, mg, mb;
        if (absL <= halfW + 3.6) {
          mr = 0.42; mg = 0.40; mb = 0.38;
        } else if (yOff > 18) {
          mr = 0.88; mg = 0.91; mb = 0.95; // snow ridge
        } else {
          mr = 0.40 + 0.08 * fieldWave;
          mg = 0.38 + 0.07 * fieldWave;
          mb = 0.36;
        }

        // Highway City colors (concrete sidewalk + dark urban ground)
        let ur, ug, ub;
        if (absL <= halfW + 3.6) {
          ur = 0.54; ug = 0.56; ub = 0.60;
        } else {
          ur = 0.20; ug = 0.23; ub = 0.28;
        }

        const r = cr * w.highway + mr * w.mountain + ur * w.city;
        const g = cg * w.highway + mg * w.mountain + ug * w.city;
        const b = cb * w.highway + mb * w.mountain + ub * w.city;
        tCol.push(r, g, b);
      }
      if (i < CHUNK_STEPS) {
        for (let j = 0; j < cols - 1; j++) {
          // Skip bridge triangles across the asphalt road itself (between -halfW and +halfW)
          if (latOffsets[j] === -halfW && latOffsets[j + 1] === halfW) continue;
          const a = i * cols + j;
          const b = a + 1;
          const c = (i + 1) * cols + j;
          const d = c + 1;
          tIdx.push(a, b, c, b, d, c);
        }
      }
    }
    const terrGeo = new THREE.BufferGeometry();
    terrGeo.setAttribute('position', new THREE.Float32BufferAttribute(tPos, 3));
    terrGeo.setAttribute('color', new THREE.Float32BufferAttribute(tCol, 3));
    terrGeo.setAttribute('uv', new THREE.Float32BufferAttribute(tUv, 2));
    terrGeo.setIndex(tIdx);
    terrGeo.computeVertexNormals();
    const terrMesh = new THREE.Mesh(terrGeo, this.terrainMat);
    terrMesh.receiveShadow = true;
    grp.add(terrMesh);

    // 3. Biome-specific roadside props
    const seed = Math.abs(chunkIdx * 73 + 17);
    const sMid = sStart + CHUNK_LEN * 0.5;
    const fMid = getRoadFrame(sMid);
    const zone = getZoneAt(sMid);

    if (zone.id === 'city') {
      // Highway City: guardrails, streetlamps, and stylized multi-story buildings
      for (const sx of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.55, CHUNK_LEN * 0.96), this.railMat);
        const rPos = fMid.pos.clone().addScaledVector(fMid.right, sx * (halfW + 0.85));
        rail.position.set(rPos.x, rPos.y + 0.45, rPos.z);
        rail.rotation.order = 'YXZ';
        rail.rotation.y = fMid.yaw;
        rail.rotation.x = fMid.pitch;
        grp.add(rail);

        const lamp = this._createHighwayLamp(sx, fMid.yaw);
        const lPos = fMid.pos.clone().addScaledVector(fMid.right, sx * (halfW + 1.4));
        lamp.position.copy(lPos);
        grp.add(lamp);

        for (const zOff of [-CHUNK_LEN * 0.24, CHUNK_LEN * 0.24]) {
          const sB = sMid + zOff;
          const fB = getRoadFrame(sB);
          const latB = sx * (halfW + 8.5 + ((seed + (sx > 0 ? 3 : 0)) % 4));
          const bldg = this._createCityBuilding(seed + (sx > 0 ? 5 : 0) + (zOff > 0 ? 2 : 0), fB.yaw);
          const bPos = fB.pos.clone().addScaledVector(fB.right, latB);
          bPos.y += getHillOffset(sB, latB);
          bldg.position.copy(bPos);
          grp.add(bldg);
        }
      }
    } else if (zone.id === 'mountain') {
      // Mountain Hills: rocky boulders, alpine pines, and cliff guardrails
      for (const sx of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.52, CHUNK_LEN * 0.96), this.railMat);
        const rPos = fMid.pos.clone().addScaledVector(fMid.right, sx * (halfW + 0.85));
        rail.position.set(rPos.x, rPos.y + 0.42, rPos.z);
        rail.rotation.order = 'YXZ';
        rail.rotation.y = fMid.yaw;
        rail.rotation.x = fMid.pitch;
        grp.add(rail);
      }
      for (let b = 0; b < 3; b++) {
        const sR = sStart + 4 + ((seed + b * 7) % (CHUNK_LEN - 6));
        const fR = getRoadFrame(sR);
        const side = (b + chunkIdx) % 2 === 0 ? 1 : -1;
        const lat = side * (halfW + 3.8 + ((seed + b * 5) % 12));
        const obj = b === 1 ? this._createTree(seed + b) : this._createBoulder(seed + b);
        const pos = fR.pos.clone().addScaledVector(fR.right, lat);
        pos.y += getHillOffset(sR, lat);
        obj.position.copy(pos);
        grp.add(obj);
      }
    } else {
      // Country Highway: trees & retro roadside billboards
      for (let t = 0; t < 3; t++) {
        const sTree = sStart + 4 + ((seed + t * 9) % (CHUNK_LEN - 6));
        const fTree = getRoadFrame(sTree);
        const side = (t + chunkIdx) % 2 === 0 ? 1 : -1;
        const lat = side * (12.5 + ((seed + t * 11) % 22));
        const tree = this._createTree(seed + t);
        const pos = fTree.pos.clone().addScaledVector(fTree.right, lat);
        pos.y += getHillOffset(sTree, lat);
        tree.position.copy(pos);
        grp.add(tree);
      }

      if (chunkIdx > 0 && chunkIdx % 4 === 2) {
        const side = (chunkIdx / 2) % 2 === 0 ? 1 : -1;
        const lat = side * (halfW + 5.2);
        const bb = this._createBillboard(chunkIdx, fMid.yaw + (side > 0 ? -0.22 : 0.22));
        const pos = fMid.pos.clone().addScaledVector(fMid.right, lat);
        pos.y += getHillOffset(sMid, lat);
        bb.position.copy(pos);
        grp.add(bb);
      }
    }

    // Yellow curve warning sign in all non-city zones when curve bends ahead
    const curv = getRoadCurvature(sMid + 20);
    if (zone.id !== 'city' && chunkIdx > 1 && Math.abs(curv) > 0.0045 && chunkIdx % 2 === 0) {
      const dir = curv > 0 ? 1 : -1;
      const lat = (dir > 0 ? -1 : 1) * (halfW + 1.8);
      const sign = this._createCurveSign(dir, fMid.yaw);
      const pos = fMid.pos.clone().addScaledVector(fMid.right, lat);
      pos.y += getHillOffset(sMid, lat);
      sign.position.copy(pos);
      grp.add(sign);
    }
  }

  update(playerS, dt) {
    const startChunk = Math.floor((playerS - 45) / CHUNK_LEN);
    const needed = new Set();
    for (let i = 0; i < CHUNK_COUNT; i++) {
      needed.add(startChunk + i);
    }

    const free = [];
    const active = new Set();
    for (const c of this.chunks) {
      if (needed.has(c.index)) {
        active.add(c.index);
      } else {
        free.push(c);
      }
    }
    for (const idx of needed) {
      if (!active.has(idx)) {
        const slot = free.pop();
        if (slot) this._rebuildChunk(slot, idx);
      }
    }

    // Keep sky dome & clouds anchored around player position + blend fog by zone
    const zone = getZoneAt(playerS);
    if (this.scene.fog) {
      this.scene.fog.color.lerp(new THREE.Color(zone.fog), Math.min(1, dt * 1.6));
    }
    const f = getRoadFrame(playerS);
    this.skyDome.position.copy(f.pos);
    for (const cl of this.clouds) {
      cl.userData.offsetX += dt * 1.4;
      if (cl.userData.offsetX > 240) cl.userData.offsetX -= 480;
      cl.position.set(
        f.pos.x + cl.userData.offsetX,
        f.pos.y + cl.userData.height,
        f.pos.z + cl.userData.offsetZ
      );
    }
  }
}
