import * as THREE from 'three';

export const BIKES = [
  { id: 'stiletto', name: 'Stiletto 600', primary: 0xdc2626, maxSpeed: 265, accel: 46, handling: 9.8, maxHp: 100 },
  { id: 'corsair', name: 'Corsair 900', primary: 0x2563eb, maxSpeed: 290, accel: 54, handling: 10.6, maxHp: 115 },
  { id: 'diablo', name: 'Diablo 1200', primary: 0xeab308, maxSpeed: 315, accel: 62, handling: 11.2, maxHp: 125 },
];

export const RIVAL_PROFILES = [
  { name: 'Axle', suit: 0xeab308, trim: 0xa21caf, helmet: 0xfacc15, bike: 0x7e22ce, skill: 0.94, aggro: 0.72 },
  { name: 'Viper', suit: 0xdc2626, trim: 0x1d4ed8, helmet: 0xb91c1c, bike: 0x1e293b, skill: 0.98, aggro: 0.85 },
  { name: 'Kobra', suit: 0x16a34a, trim: 0x111827, helmet: 0x22c55e, bike: 0x15803d, skill: 0.91, aggro: 0.68 },
  { name: 'Sid', suit: 0xf97316, trim: 0xf8fafc, helmet: 0xea580c, bike: 0xc2410c, skill: 0.89, aggro: 0.62 },
  { name: 'Razor', suit: 0x06b6d4, trim: 0x0f172a, helmet: 0x22d3ee, bike: 0x0369a1, skill: 0.96, aggro: 0.78 },
  { name: 'Jinx', suit: 0xdb2777, trim: 0xfde047, helmet: 0xf472b6, bike: 0x9d174d, skill: 0.87, aggro: 0.65 },
  { name: 'Diesel', suit: 0x475569, trim: 0xef4444, helmet: 0x1e293b, bike: 0x64748b, skill: 0.93, aggro: 0.88 },
  { name: 'Blaze', suit: 0x2563eb, trim: 0xfacc15, helmet: 0x3b82f6, bike: 0x1d4ed8, skill: 0.90, aggro: 0.70 },
];

function makeWheel(radius, width, rimColor = 0x334155) {
  const w = new THREE.Group();
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.82, metalness: 0.05 });
  const rimMat = new THREE.MeshStandardMaterial({ color: rimColor, metalness: 0.75, roughness: 0.28 });

  const tubeR = width * 0.44;
  const majorR = radius - tubeR;
  const tireGeo = new THREE.TorusGeometry(majorR, tubeR, 12, 22);
  tireGeo.rotateY(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  w.add(tire);

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(majorR * 0.58, majorR * 0.58, width * 0.7, 14), rimMat);
  hub.rotation.z = Math.PI / 2;
  w.add(hub);

  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.025, majorR * 1.4, 0.03), rimMat);
    spoke.rotation.x = a;
    w.add(spoke);
  }
  return w;
}

export function createFirstPersonCockpit(bikeColor = 0xdc2626) {
  const root = new THREE.Group();

  const cowlMat = new THREE.MeshPhysicalMaterial({
    color: 0x181c24,
    metalness: 0.35,
    roughness: 0.4,
    clearcoat: 0.7,
  });
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: bikeColor,
    metalness: 0.4,
    roughness: 0.28,
    clearcoat: 0.85,
  });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.25 });
  const gripMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 });
  const screenMat = new THREE.MeshPhysicalMaterial({
    color: 0xbae6fd,
    transparent: true,
    opacity: 0.2,
    roughness: 0.08,
    clearcoat: 1.0,
  });

  // Upper nose cowl & windscreen rim visible just above bottom HUD
  const cowl = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 0.42), paintMat);
  cowl.position.set(0, -0.30, -0.58);
  cowl.rotation.x = 0.26;
  root.add(cowl);

  const innerDash = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.12, 0.26), cowlMat);
  innerDash.position.set(0, -0.25, -0.46);
  innerDash.rotation.x = 0.38;
  root.add(innerDash);

  const screen = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.26, 16, 1, true, -0.9, 1.8), screenMat);
  screen.rotation.x = -0.82;
  screen.rotation.y = Math.PI;
  screen.position.set(0, -0.14, -0.62);
  root.add(screen);

  // Clip-on handlebars + grips + mirrors
  for (const sx of [-1, 1]) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.24, 8), metalMat);
    bar.rotation.z = Math.PI / 2 - sx * 0.18;
    bar.position.set(sx * 0.24, -0.25, -0.40);
    root.add(bar);

    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.13, 8), gripMat);
    grip.rotation.z = Math.PI / 2 - sx * 0.18;
    grip.position.set(sx * 0.34, -0.27, -0.39);
    root.add(grip);

    const mirrorStem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 6), metalMat);
    mirrorStem.position.set(sx * 0.31, -0.15, -0.54);
    mirrorStem.rotation.z = -sx * 0.48;
    root.add(mirrorStem);

    const mirrorHead = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, 0.03), cowlMat);
    mirrorHead.position.set(sx * 0.38, -0.09, -0.54);
    root.add(mirrorHead);
  }

  // First-person combat arms (leather sleeve + gloved fist)
  const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72 });
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.6 });

  function makeCombatArm(sx) {
    const armPivot = new THREE.Group();
    armPivot.position.set(sx * 0.30, -0.34, -0.16);
    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.26, 6, 10), sleeveMat);
    forearm.rotation.x = Math.PI / 2;
    forearm.position.set(0, 0.04, -0.14);
    const fist = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 8), gloveMat);
    fist.scale.set(1.0, 0.9, 1.25);
    fist.position.set(0, 0.05, -0.30);
    armPivot.add(forearm, fist);
    root.add(armPivot);
    return armPivot;
  }

  const leftArm = makeCombatArm(-1);
  const rightArm = makeCombatArm(1);

  // First-person kick boots (tucked down until Z / C kick triggers)
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.7 });
  function makeKickLeg(sx) {
    const legPivot = new THREE.Group();
    legPivot.position.set(sx * 0.22, -0.52, -0.12);
    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.28, 6, 8), sleeveMat);
    shin.rotation.x = Math.PI / 2 - 0.2;
    shin.position.set(0, 0, -0.16);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.09, 0.20), bootMat);
    boot.position.set(0, -0.02, -0.33);
    legPivot.add(shin, boot);
    legPivot.visible = false;
    root.add(legPivot);
    return legPivot;
  }

  const leftLeg = makeKickLeg(-1);
  const rightLeg = makeKickLeg(1);

  // Melee Weapon (Steel Chain / Heavy Club) swung on Space
  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0.28, -0.22, -0.22);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.20, 8), gripMat);
  handle.rotation.x = Math.PI / 2;
  handle.position.set(0, 0, -0.10);
  weaponPivot.add(handle);

  // Chain links + heavy spiked head
  const chainMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9, roughness: 0.22 });
  for (let i = 0; i < 6; i++) {
    const link = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.007, 6, 10), chainMat);
    link.position.set(0, 0, -0.20 - i * 0.055);
    if (i % 2 === 1) link.rotation.z = Math.PI / 2;
    weaponPivot.add(link);
  }
  const clubHead = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.032, 0.11, 8), metalMat);
  clubHead.rotation.x = Math.PI / 2;
  clubHead.position.set(0, 0, -0.54);
  weaponPivot.add(clubHead);
  weaponPivot.visible = false;
  root.add(weaponPivot);

  return { root, leftArm, rightArm, leftLeg, rightLeg, weaponPivot };
}

export function createRivalBiker(profile, isPolice = false) {
  const root = new THREE.Group();
  const leanGroup = new THREE.Group();
  root.add(leanGroup);

  const bikeGroup = new THREE.Group();
  const riderGroup = new THREE.Group();
  leanGroup.add(bikeGroup, riderGroup);

  const bikeColor = isPolice ? 0xf8fafc : profile.bike;
  const suitColor = isPolice ? 0x0f172a : profile.suit;
  const trimColor = isPolice ? 0x2563eb : profile.trim;
  const helmetColor = isPolice ? 0xf8fafc : profile.helmet;

  const paintMat = new THREE.MeshStandardMaterial({ color: bikeColor, roughness: 0.35, metalness: 0.35 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.75 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.85, roughness: 0.2 });
  const suitMat = new THREE.MeshStandardMaterial({ color: suitColor, roughness: 0.65 });
  const trimMat = new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.55 });
  const helmetMat = new THREE.MeshStandardMaterial({ color: helmetColor, roughness: 0.25, metalness: 0.3 });
  const visorMat = new THREE.MeshStandardMaterial({ color: 0x020617, roughness: 0.1, metalness: 0.8 });

  // Bike wheels
  const wheelF = makeWheel(0.31, 0.14);
  wheelF.position.set(0, 0.31, -0.74);
  const wheelR = makeWheel(0.32, 0.20);
  wheelR.position.set(0, 0.32, 0.70);
  bikeGroup.add(wheelF, wheelR);

  // Classic 90s Sportbike / Police Cruiser frame
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.38, 1.38), paintMat);
  body.position.set(0, 0.58, -0.02);
  body.castShadow = true;
  bikeGroup.add(body);

  const tank = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.48), paintMat);
  tank.position.set(0, 0.82, -0.26);
  tank.castShadow = true;
  bikeGroup.add(tank);

  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.28, 0.36), paintMat);
  nose.position.set(0, 0.76, -0.66);
  nose.rotation.x = -0.35;
  bikeGroup.add(nose);

  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.42), paintMat);
  tail.position.set(0, 0.78, 0.68);
  tail.rotation.x = 0.22;
  bikeGroup.add(tail);

  const tailLight = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.08, 0.05),
    new THREE.MeshBasicMaterial({ color: 0xef4444 })
  );
  tailLight.position.set(0, 0.79, 0.89);
  bikeGroup.add(tailLight);

  for (const sx of [-0.14, 0.14]) {
    const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.62, 8), chromeMat);
    fork.position.set(sx * 0.7, 0.56, -0.64);
    fork.rotation.x = -0.36;
    bikeGroup.add(fork);

    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.028, 0.72, 8), chromeMat);
    pipe.rotation.x = Math.PI / 2 - 0.1;
    pipe.position.set(sx * 1.15, 0.36, 0.45);
    bikeGroup.add(pipe);
  }

  // Police flashing beacon & saddlebags
  let redBeacon = null;
  let blueBeacon = null;
  if (isPolice) {
    for (const sx of [-0.22, 0.22]) {
      const bag = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.26, 0.36), darkMat);
      bag.position.set(sx, 0.62, 0.60);
      bikeGroup.add(bag);
    }
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.42, 6), chromeMat);
    pole.position.set(-0.22, 1.02, 0.72);
    bikeGroup.add(pole);

    redBeacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xef4444 })
    );
    redBeacon.position.set(-0.22, 1.24, 0.72);
    blueBeacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0x3b82f6 })
    );
    blueBeacon.position.set(0.22, 0.96, -0.58);
    bikeGroup.add(redBeacon, blueBeacon);
  }

  // Articulated Rider (placed at riderGroup so it can eject on wipeout!)
  riderGroup.position.set(0, 0.80, 0.14);

  const pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), trimMat);
  pelvis.scale.set(1.1, 0.8, 0.9);
  riderGroup.add(pelvis);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.28, 6, 10), suitMat);
  torso.scale.set(1.15, 1.0, 0.82);
  torso.rotation.x = 0.58;
  torso.position.set(0, 0.24, -0.14);
  torso.castShadow = true;
  riderGroup.add(torso);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.26, 0.06), trimMat);
  stripe.rotation.x = 0.58;
  stripe.position.set(0, 0.26, -0.02);
  riderGroup.add(stripe);

  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.155, 14, 10), helmetMat);
  helmet.scale.set(0.95, 1.02, 1.12);
  helmet.position.set(0, 0.49, -0.28);
  helmet.castShadow = true;
  riderGroup.add(helmet);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.14), visorMat);
  visor.position.set(0, 0.49, -0.37);
  riderGroup.add(visor);

  // Arms (pivoted at shoulder so rival can punch/swing!)
  function makeArm(sx) {
    const pivot = new THREE.Group();
    pivot.position.set(sx * 0.21, 0.36, -0.22);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.22, 5, 8), suitMat);
    upper.rotation.x = 0.9;
    upper.position.set(0, -0.08, -0.14);
    const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.20, 5, 8), trimMat);
    fore.rotation.x = 1.25;
    fore.position.set(0, -0.16, -0.32);
    pivot.add(upper, fore);
    riderGroup.add(pivot);
    return pivot;
  }

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Chain / club weapon attached to right hand for melee swings
  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0, -0.16, -0.34);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.22, 6), darkMat);
  handle.rotation.x = Math.PI / 2;
  handle.position.z = -0.1;
  weaponPivot.add(handle);
  for (let i = 0; i < 4; i++) {
    const link = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.006, 5, 8), chromeMat);
    link.position.z = -0.22 - i * 0.05;
    weaponPivot.add(link);
  }
  const club = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.03, 0.12, 6), chromeMat);
  club.rotation.x = Math.PI / 2;
  club.position.z = -0.44;
  weaponPivot.add(club);
  weaponPivot.visible = false;
  rightArm.add(weaponPivot);

  function makeLeg(sx) {
    const legPivot = new THREE.Group();
    legPivot.position.set(sx * 0.16, -0.02, -0.02);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.24, 5, 8), suitMat);
    thigh.position.set(sx * 0.02, -0.06, -0.08);
    thigh.rotation.x = -0.82;
    thigh.rotation.z = -sx * 0.22;
    legPivot.add(thigh);

    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.24, 5, 8), darkMat);
    shin.position.set(sx * 0.04, -0.28, -0.10);
    shin.rotation.x = 0.45;
    legPivot.add(shin);
    riderGroup.add(legPivot);
    return legPivot;
  }

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  return {
    root,
    leanGroup,
    bikeGroup,
    riderGroup,
    wheelF,
    wheelR,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    weaponPivot,
    redBeacon,
    blueBeacon,
  };
}

export function createTrafficVehicle(kind, oncoming = true) {
  const g = new THREE.Group();
  const palette = [0xe2e8f0, 0x2563eb, 0x059669, 0xd97706, 0xb91c1c, 0x64748b, 0xf59e0b];
  const color = palette[Math.floor(Math.random() * palette.length)];
  const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.35 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.15, metalness: 0.7 });

  let length = 4.0;
  let width = 1.78;

  if (kind === 'truck') {
    length = 6.2;
    width = 2.1;
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.96, 1.55, 1.75), bodyMat);
    cab.position.set(0, 1.0, oncoming ? 2.1 : -2.1);
    cab.castShadow = true;
    const trailer = new THREE.Mesh(
      new THREE.BoxGeometry(2.04, 2.2, 4.1),
      new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.6 })
    );
    trailer.position.set(0, 1.35, oncoming ? -0.9 : 0.9);
    trailer.castShadow = true;
    g.add(cab, trailer);
  } else if (kind === 'suv') {
    length = 4.3;
    width = 1.85;
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.80, 0.72, 4.15), bodyMat);
    base.position.set(0, 0.62, 0);
    base.castShadow = true;
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.64, 2.25), glassMat);
    cab.position.set(0, 1.24, 0.1);
    g.add(base, cab);
  } else {
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.58, 3.9), bodyMat);
    base.position.set(0, 0.54, 0);
    base.castShadow = true;
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.54, 1.85), glassMat);
    cab.position.set(0, 1.06, 0.05);
    g.add(base, cab);
  }

  const wx = width * 0.45;
  const wz = length * 0.32;
  for (const sx of [-wx, wx]) {
    for (const sz of [-wz, wz]) {
      const w = makeWheel(0.32, 0.20, 0xcbd5e1);
      w.position.set(sx, 0.32, sz);
      g.add(w);
    }
  }

  const headMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const lightZ = oncoming ? length * 0.505 : -length * 0.505;
  for (const sx of [-width * 0.34, width * 0.34]) {
    const lamp = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.12, 0.06),
      oncoming ? headMat : tailMat
    );
    lamp.position.set(sx, 0.62, lightZ);
    g.add(lamp);
  }

  return { group: g, width, length };
}
