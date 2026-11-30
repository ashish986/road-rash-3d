// Close-range motorcycle combat mechanics, cockpit swing animation, and wipeout physics.

export const ATTACK_STATS = {
  punch: { duration: 0.34, hitStart: 0.06, hitEnd: 0.22, latRange: 2.3, sRange: 2.6, damage: 22, knockback: 6.5 },
  kick: { duration: 0.44, hitStart: 0.08, hitEnd: 0.26, latRange: 2.5, sRange: 2.7, damage: 18, knockback: 11.8 },
  weapon: { duration: 0.56, hitStart: 0.10, hitEnd: 0.32, latRange: 2.8, sRange: 3.1, damage: 36, knockback: 9.0 },
};

export function findHitTarget({ playerS, playerLat, attackType, side, rivals, police }) {
  const cfg = ATTACK_STATS[attackType];
  if (!cfg) return null;

  const candidates = police && !police.wiped ? [...rivals, police] : rivals;
  let best = null;
  let bestDist = Infinity;

  for (const r of candidates) {
    if (r.wiped) continue;
    const dS = Math.abs(r.s - playerS);
    const dLat = r.lat - playerLat;
    if (dS > cfg.sRange) continue;
    if (Math.abs(dLat) > cfg.latRange) continue;

    // For directional punch/kick, require target on the chosen side (or directly overlapping)
    if (side !== 0) {
      if (side < 0 && dLat > 0.45) continue;
      if (side > 0 && dLat < -0.45) continue;
    }

    const scoreDist = dS + Math.abs(dLat) * 0.9;
    if (scoreDist < bestDist) {
      bestDist = scoreDist;
      best = r;
    }
  }
  return best;
}

export function animateCockpitCombat(cockpit, attack) {
  if (!cockpit) return;
  const { leftArm, rightArm, leftLeg, rightLeg, weaponPivot } = cockpit;

  // Reset rest poses
  leftArm.position.set(-0.30, -0.34, -0.16);
  leftArm.rotation.set(0, 0, 0);
  rightArm.position.set(0.30, -0.34, -0.16);
  rightArm.rotation.set(0, 0, 0);
  leftLeg.visible = false;
  rightLeg.visible = false;
  weaponPivot.visible = false;

  if (!attack) return;
  const cfg = ATTACK_STATS[attack.type];
  const p = Math.min(1, attack.elapsed / cfg.duration);
  const swing = Math.sin(p * Math.PI); // 0 -> 1 -> 0

  if (attack.type === 'punch') {
    const arm = attack.side < 0 ? leftArm : rightArm;
    arm.position.x = attack.side * (0.28 + swing * 0.14);
    arm.position.y = -0.30 + swing * 0.14;
    arm.position.z = -0.16 - swing * 0.24;
    arm.rotation.y = -attack.side * swing * 0.45;
  } else if (attack.type === 'kick') {
    const leg = attack.side < 0 ? leftLeg : rightLeg;
    leg.visible = true;
    leg.position.x = attack.side * (0.22 + swing * 0.28);
    leg.position.y = -0.44 + swing * 0.24;
    leg.rotation.y = -attack.side * swing * 0.65;
    leg.rotation.z = -attack.side * swing * 0.35;
  } else if (attack.type === 'weapon') {
    weaponPivot.visible = true;
    rightArm.position.y = -0.26 + swing * 0.12;
    rightArm.rotation.z = -0.5 + swing * 1.4;
    weaponPivot.position.set(0.24 - swing * 0.36, -0.14 + Math.sin(p * Math.PI) * 0.12, -0.26 - swing * 0.16);
    weaponPivot.rotation.y = -0.9 + p * 2.4;
    weaponPivot.rotation.z = -0.3 + swing * 0.7;
  }
}

export function animateThirdPersonCombat(visual, attack) {
  if (!visual) return;
  const { leftArm, rightArm, leftLeg, rightLeg, weaponPivot } = visual;

  leftArm.rotation.set(0, 0, 0);
  rightArm.rotation.set(0, 0, 0);
  if (leftLeg) leftLeg.rotation.set(0, 0, 0);
  if (rightLeg) rightLeg.rotation.set(0, 0, 0);
  if (weaponPivot) weaponPivot.visible = false;

  if (!attack) return;
  const cfg = ATTACK_STATS[attack.type];
  const p = Math.min(1, attack.elapsed / cfg.duration);
  const swing = Math.sin(p * Math.PI);

  if (attack.type === 'punch') {
    const arm = attack.side < 0 ? leftArm : rightArm;
    arm.rotation.z = -attack.side * swing * 1.45;
    arm.rotation.x = swing * 0.55;
  } else if (attack.type === 'kick') {
    const leg = attack.side < 0 ? leftLeg : rightLeg;
    if (leg) {
      leg.rotation.z = attack.side * swing * 1.15;
      leg.rotation.x = swing * 0.35;
    }
  } else if (attack.type === 'weapon') {
    rightArm.rotation.z = -1.35 * swing;
    rightArm.rotation.y = -0.6 + p * 2.1;
    rightArm.rotation.x = swing * 0.5;
    if (weaponPivot) weaponPivot.visible = true;
  }
}

export function applyWipeoutVisual(visual, t, dir) {
  // Bike tumbles and slides sideways; rider launches and tumbles separately
  const slide = Math.min(1, t / 1.2);
  visual.bikeGroup.rotation.z = dir * Math.min(Math.PI * 0.48, t * 3.8);
  visual.bikeGroup.rotation.y = dir * t * 1.9;
  visual.bikeGroup.position.y = Math.max(0, Math.sin(Math.min(Math.PI, t * 4.5)) * 0.45);

  const arcY = Math.max(-0.5, Math.sin(Math.min(Math.PI, t * 2.8)) * 1.85 - t * 0.35);
  visual.riderGroup.position.set(dir * slide * 2.2, 0.8 + arcY, 0.14 - slide * 1.4);
  visual.riderGroup.rotation.set(t * 5.2, dir * t * 2.5, dir * t * 4.1);
}

export function resetBikerVisualPose(visual) {
  visual.bikeGroup.rotation.set(0, 0, 0);
  visual.bikeGroup.position.set(0, 0, 0);
  visual.riderGroup.position.set(0, 0.8, 0.14);
  visual.riderGroup.rotation.set(0, 0, 0);
}
