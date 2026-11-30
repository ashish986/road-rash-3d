import * as THREE from 'three';
import { SoundEngine } from './audio.js';
import {
  ATTACK_STATS,
  animateCockpitCombat,
  animateThirdPersonCombat,
  applyWipeoutVisual,
  findHitTarget,
  resetBikerVisualPose,
} from './combat.js';
import {
  BIKES,
  RIVAL_PROFILES,
  createFirstPersonCockpit,
  createRivalBiker,
  createTrafficVehicle,
} from './models.js';
import {
  CountrysideTrack,
  LEFT_LANE_X,
  RACE_LENGTH,
  RIGHT_LANE_X,
  ROAD_WIDTH,
  getRoadFrame,
  getZoneAt,
} from './track.js';

export class RoadRashGame {
  constructor(canvas, ui) {
    this.canvas = canvas;
    this.ui = ui;
    this.sound = new SoundEngine();

    this.state = 'menu'; // menu | playing | paused | finished | wrecked | busted
    this.cameraMode = 'chase'; // chase | cockpit
    this.selectedBikeIdx = 0;
    this.bestRank = Number(localStorage.getItem('rr_best_rank') || 99);
    this.bestTime = Number(localStorage.getItem('rr_best_time') || 0);

    this.input = {
      left: false,
      right: false,
      accel: false,
      brake: false,
      gyroSteer: 0,
    };
    this.gyroEnabled = false;

    this._initScene();
    this.track = new CountrysideTrack(this.scene);
    this._rebuildCockpit();
    this._resetRaceState();
    this._bindResize();

    this.lastTime = performance.now();
    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);
  }

  _initScene() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x7cc4ff);
    this.scene.fog = new THREE.Fog(0xa8d5ff, 120, 330);

    this.camera = new THREE.PerspectiveCamera(
      64,
      window.innerWidth / window.innerHeight,
      0.08,
      480
    );
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x5c4a32, 1.15);
    this.scene.add(hemi);

    this.sun = new THREE.DirectionalLight(0xfffbeb, 1.9);
    this.sun.position.set(25, 42, 18);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.camera.near = 2;
    this.sun.shadow.camera.far = 140;
    this.sun.shadow.camera.left = -30;
    this.sun.shadow.camera.right = 30;
    this.sun.shadow.camera.top = 30;
    this.sun.shadow.camera.bottom = -30;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);
  }

  _rebuildCockpit() {
    if (this.cockpit) {
      this.camera.remove(this.cockpit.root);
    }
    if (this.playerVisual) {
      this.scene.remove(this.playerVisual.root);
    }
    const spec = BIKES[this.selectedBikeIdx];
    this.cockpit = createFirstPersonCockpit(spec.primary);
    this.camera.add(this.cockpit.root);

    this.playerVisual = createRivalBiker(
      {
        name: 'Mr. Moby',
        suit: 0x1e293b,
        trim: spec.primary,
        helmet: 0xf8fafc,
        bike: spec.primary,
      },
      false
    );
    this.scene.add(this.playerVisual.root);
    this._applyCameraModeVisibility();
  }

  _applyCameraModeVisibility() {
    const isCockpit = this.cameraMode === 'cockpit';
    if (this.cockpit) this.cockpit.root.visible = isCockpit;
    if (this.playerVisual) this.playerVisual.root.visible = !isCockpit;
  }

  setCameraMode(mode) {
    this.cameraMode = mode === 'cockpit' ? 'cockpit' : 'chase';
    this._applyCameraModeVisibility();
    return this.cameraMode;
  }

  toggleCameraMode() {
    return this.setCameraMode(this.cameraMode === 'chase' ? 'cockpit' : 'chase');
  }

  selectBike(idx) {
    this.selectedBikeIdx = idx;
    this._rebuildCockpit();
  }

  _clearEntities() {
    if (this.rivals) {
      for (const r of this.rivals) this.scene.remove(r.visual.root);
    }
    if (this.traffic) {
      for (const t of this.traffic) this.scene.remove(t.group);
    }
    if (this.police) {
      this.scene.remove(this.police.visual.root);
    }
    this.rivals = [];
    this.traffic = [];
    this.police = null;
  }

  _resetRaceState() {
    this._clearEntities();

    const spec = BIKES[this.selectedBikeIdx];
    this.playerS = 0;
    this.playerLat = RIGHT_LANE_X - 0.6;
    this.playerLatVel = 0;
    this.speed = 18; // rolling start (~65 km/h)
    this.rpm = 3.2;
    this.playerHp = spec.maxHp;
    this.playerMaxHp = spec.maxHp;
    this.elapsed = 0;
    this.knockdowns = 0;
    this.playerWipeTimer = 0;
    this.playerWipeDir = 1;
    this.shakeTimer = 0;
    this.bustedTimer = 0;
    this.trafficTimer = 0.7;
    this.currentZoneId = getZoneAt(0).id;

    this.attack = null; // { type, side, elapsed, hasHit }
    animateCockpitCombat(this.cockpit, null);
    if (this.playerVisual) {
      resetBikerVisualPose(this.playerVisual);
      animateThirdPersonCombat(this.playerVisual, null);
    }

    // Spawn 8 rival bikers in a classic Road Rash pack ahead
    RIVAL_PROFILES.forEach((profile, idx) => {
      const visual = createRivalBiker(profile, false);
      this.scene.add(visual.root);
      const laneSide = idx % 2 === 0 ? 1.0 : 4.2;
      this.rivals.push({
        profile,
        name: profile.name,
        visual,
        s: 14 + idx * 14,
        lat: laneSide + (Math.random() - 0.5) * 0.8,
        targetLat: laneSide,
        latVel: 0,
        speed: 38 + profile.skill * 22,
        hp: 100,
        maxHp: 100,
        wiped: false,
        wipeTimer: 0,
        wipeDir: 1,
        attackTimer: 0,
        attackCooldown: 1.4 + Math.random() * 1.2,
        attackSide: 1,
        attackHitDone: false,
      });
    });

    this.track.update(0, 0);
    this._syncCamera(0);
  }

  startRace() {
    this.sound.unlock();
    this._resetRaceState();
    this.state = 'playing';
  }

  pauseRace() {
    if (this.state === 'playing') {
      this.state = 'paused';
      this.sound.updateEngine(0, false, false);
      this.sound.updateSiren(false, 0, false);
    }
  }

  resumeRace() {
    if (this.state === 'paused') {
      this.sound.unlock();
      this.state = 'playing';
      this.lastTime = performance.now();
    }
  }

  toMenu() {
    this.state = 'menu';
    this._resetRaceState();
    this.sound.updateEngine(0, false, false);
    this.sound.updateSiren(false, 0, false);
  }

  triggerAttack(type, side = 0) {
    if (this.state !== 'playing' || this.playerWipeTimer > 0) return;
    if (this.attack) return;
    this.sound.unlock();
    this.attack = { type, side, elapsed: 0, hasHit: false };
    this.sound.playSwing(type === 'weapon');
  }

  _spawnTraffic() {
    const s = this.playerS + 170 + Math.random() * 60;
    for (const t of this.traffic) {
      if (Math.abs(t.s - s) < 24) return;
    }
    const roll = Math.random();
    const kind = roll < 0.22 ? 'truck' : roll < 0.52 ? 'suv' : 'sedan';
    const veh = createTrafficVehicle(kind, true);
    this.scene.add(veh.group);

    this.traffic.push({
      group: veh.group,
      s,
      lat: LEFT_LANE_X + (Math.random() - 0.5) * 1.4,
      width: veh.width,
      length: veh.length,
      speed: -(18 + Math.random() * 11), // oncoming toward player
      honked: false,
    });
  }

  _spawnPoliceChase() {
    if (this.police) {
      if (this.police.wiped) {
        this.police.wiped = false;
        this.police.hp = 120;
        resetBikerVisualPose(this.police.visual);
      }
      this.police.s = Math.max(0, this.playerS - 20);
      this.police.lat = RIGHT_LANE_X;
      return;
    }
    const visual = createRivalBiker({ name: 'Officer' }, true);
    this.scene.add(visual.root);
    this.police = {
      name: 'Officer',
      visual,
      s: Math.max(0, this.playerS - 22),
      lat: RIGHT_LANE_X,
      latVel: 0,
      speed: 55,
      hp: 120,
      maxHp: 120,
      wiped: false,
      wipeTimer: 0,
      wipeDir: 1,
      isPolice: true,
    };
    this.ui.showToast('SIRENS! POLICE IN PURSUIT!');
  }

  _triggerPlayerWipeout(dir, damage, reason = 'CRASH!') {
    if (this.playerWipeTimer > 0) return;
    this.sound.playCrash();
    this.playerHp = Math.max(0, this.playerHp - damage);
    this.shakeTimer = 0.5;
    this.attack = null;
    animateCockpitCombat(this.cockpit, null);
    animateThirdPersonCombat(this.playerVisual, null);

    if (this.playerHp <= 0) {
      this._endRace('wrecked');
      return;
    }

    this.playerWipeTimer = 1.65;
    this.playerWipeDir = dir || (Math.random() < 0.5 ? -1 : 1);
    this.speed = Math.min(this.speed, 12);
    this.ui.showToast(reason);

    // Police pursue on crashes!
    if (!this.police && Math.random() < 0.85) {
      this._spawnPoliceChase();
    }
  }

  _wipeRival(r, dir) {
    if (r.wiped) return;
    r.wiped = true;
    r.wipeTimer = 0;
    r.wipeDir = dir || (Math.random() < 0.5 ? -1 : 1);
    r.speed = 6;
    if (!r.isPolice) this.knockdowns += 1;
    this.sound.playCrash();
    this.ui.showToast(r.isPolice ? 'COP WIPED OUT!' : `${r.name.toUpperCase()} WIPED OUT!`);
  }

  _placeOnTrack(obj, s, lat, yawOffset = 0, roll = 0, yOffset = 0) {
    const f = getRoadFrame(s);
    const pos = f.pos.clone().addScaledVector(f.right, lat);
    pos.y += yOffset;
    obj.position.copy(pos);
    obj.rotation.order = 'YXZ';
    obj.rotation.y = f.yaw + yawOffset;
    obj.rotation.x = yawOffset === 0 ? f.pitch : -f.pitch;
    obj.rotation.z = roll;
  }

  _computeRank() {
    let rank = 1;
    for (const r of this.rivals) {
      if (r.s > this.playerS) rank += 1;
    }
    return rank;
  }

  _computeRpm(speedKmh, maxKmh, throttling) {
    // 5-speed gearbox curve
    const ratio = Math.max(0, Math.min(1, speedKmh / maxKmh));
    const gear = Math.min(4, Math.floor(ratio * 5));
    const gearSpan = 0.2;
    const gearLocal = (ratio - gear * gearSpan) / gearSpan;
    const baseRpm = 2.0 + gearLocal * 8.6 + (throttling ? 0.9 : 0);
    return Math.max(1.2, Math.min(11.8, baseRpm));
  }

  _syncCamera(dt, rollTilt = 0, speedRatio = 0) {
    // Update 3rd-person player biker mesh on track
    if (this.playerVisual) {
      if (this.playerWipeTimer > 0) {
        applyWipeoutVisual(this.playerVisual, 1.65 - this.playerWipeTimer, this.playerWipeDir);
        this._placeOnTrack(this.playerVisual.root, this.playerS, this.playerLat, 0, 0, 0);
      } else {
        const wSpin = (this.speed / 0.31) * dt;
        this.playerVisual.wheelF.rotation.x -= wSpin;
        this.playerVisual.wheelR.rotation.x -= wSpin;
        this._placeOnTrack(this.playerVisual.root, this.playerS, this.playerLat, 0, rollTilt * 1.45, 0);
      }
    }

    const isChase = this.cameraMode === 'chase';
    const camS = isChase ? this.playerS - 4.3 : this.playerS;
    const f = getRoadFrame(camS);
    const lookF = getRoadFrame(this.playerS + (isChase ? 13 : 16));

    const camLat = isChase ? this.playerLat * 0.78 : this.playerLat;
    const pos = f.pos.clone().addScaledVector(f.right, camLat);
    let eyeHeight = isChase ? 1.88 : 1.24;
    let camRoll = isChase ? rollTilt * 0.22 : rollTilt;

    if (this.playerWipeTimer > 0) {
      const p = 1 - this.playerWipeTimer / 1.65;
      eyeHeight = isChase ? 1.65 : 0.55 + Math.abs(Math.sin(p * Math.PI * 2)) * 0.35;
      camRoll = this.playerWipeDir * Math.sin(p * Math.PI) * (isChase ? 0.16 : 0.72);
    } else if (this.state === 'playing') {
      eyeHeight += Math.sin(this.elapsed * 36) * (isChase ? 0.004 : 0.006) * speedRatio;
    }

    if (this.shakeTimer > 0) {
      pos.x += (Math.random() - 0.5) * 0.14;
      eyeHeight += (Math.random() - 0.5) * 0.14;
    }
    pos.y += eyeHeight;
    this.camera.position.copy(pos);

    const lookTarget = lookF.pos
      .clone()
      .addScaledVector(lookF.right, this.playerLat * 0.85);
    lookTarget.y += isChase ? 1.0 : 1.05;

    const dir = lookTarget.sub(this.camera.position).normalize();
    const targetYaw = Math.atan2(-dir.x, -dir.z);
    const targetPitch = Math.asin(Math.max(-0.85, Math.min(0.85, dir.y)));

    this.camera.rotation.y = targetYaw;
    this.camera.rotation.x = targetPitch;
    this.camera.rotation.z = camRoll;

    const targetFov = 62 + speedRatio * 7;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 6);
      this.camera.updateProjectionMatrix();
    }

    // Subtle counter-lean on cockpit handlebars
    if (this.cockpit) {
      this.cockpit.root.rotation.z = rollTilt * 0.45;
      this.cockpit.root.position.y = Math.sin(this.elapsed * 28) * 0.004 * speedRatio;
    }

    // Keep sun shadow camera centered near player
    this.sun.position.set(pos.x + 25, pos.y + 42, pos.z + 18);
    this.sun.target.position.set(pos.x, pos.y, pos.z - 25);
  }

  _update(dt) {
    if (this.state === 'menu') {
      this.playerS += dt * 16;
      if (this.playerS > 400) this.playerS = 0;
      this.track.update(this.playerS, dt);
      this._syncCamera(dt, Math.sin(performance.now() * 0.001) * 0.04, 0.3);
      return;
    }

    if (this.state !== 'playing') return;

    this.elapsed += dt;
    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);

    const spec = BIKES[this.selectedBikeIdx];
    const maxSpeedMs = spec.maxSpeed / 3.6;

    // Recovery vs active riding
    if (this.playerWipeTimer > 0) {
      this.playerWipeTimer = Math.max(0, this.playerWipeTimer - dt);
      this.speed = Math.max(0, this.speed - 14 * dt);
      this.playerS += this.speed * dt;
      this.playerLat = Math.max(
        -ROAD_WIDTH * 0.48,
        Math.min(ROAD_WIDTH * 0.48, this.playerLat + this.playerWipeDir * 1.4 * dt)
      );
      if (this.playerWipeTimer === 0) {
        this.playerLat = RIGHT_LANE_X;
        this.speed = 20;
        if (this.playerVisual) resetBikerVisualPose(this.playerVisual);
      }
    } else {
      // Throttle / Coast / Brake
      if (this.input.brake) {
        this.speed = Math.max(8, this.speed - 44 * dt);
      } else if (this.input.accel) {
        this.speed = Math.min(maxSpeedMs, this.speed + spec.accel * dt);
      } else {
        // Classic Road Rash mild auto-cruise or gradual coast down
        const coastTarget = 26;
        if (this.speed > coastTarget) {
          this.speed = Math.max(coastTarget, this.speed - 12 * dt);
        } else {
          this.speed = Math.min(coastTarget, this.speed + 14 * dt);
        }
      }

      // Steering & bike lean (keyboard/touch buttons override gyro when held)
      const keySteer = (this.input.right ? 1 : 0) - (this.input.left ? 1 : 0);
      const steerDir = keySteer !== 0 ? keySteer : this.gyroEnabled ? this.input.gyroSteer : 0;
      const targetLatVel = steerDir * spec.handling;
      this.playerLatVel += (targetLatVel - this.playerLatVel) * Math.min(1, dt * 11);
      this.playerLat += this.playerLatVel * dt;

      // Off-shoulder rumble & boundary clamp
      const halfRoad = ROAD_WIDTH * 0.5;
      if (Math.abs(this.playerLat) > halfRoad + 1.8) {
        this.playerLat = Math.sign(this.playerLat) * (halfRoad + 1.8);
        this.playerLatVel *= -0.3;
        this.speed = Math.max(12, this.speed - 18 * dt);
      } else if (Math.abs(this.playerLat) > halfRoad) {
        // Dirt shoulder slows bike down & vibrates
        this.speed = Math.max(14, this.speed - 10 * dt);
        this.shakeTimer = Math.max(this.shakeTimer, 0.05);
      }

      this.playerS += this.speed * dt;
    }

    // Combat swing update & hit check
    if (this.attack) {
      this.attack.elapsed += dt;
      const cfg = ATTACK_STATS[this.attack.type];
      if (
        !this.attack.hasHit &&
        this.attack.elapsed >= cfg.hitStart &&
        this.attack.elapsed <= cfg.hitEnd
      ) {
        const target = findHitTarget({
          playerS: this.playerS,
          playerLat: this.playerLat,
          attackType: this.attack.type,
          side: this.attack.side,
          rivals: this.rivals,
          police: this.police,
        });
        if (target) {
          this.attack.hasHit = true;
          const dir = target.lat >= this.playerLat ? 1 : -1;
          target.hp = Math.max(0, target.hp - cfg.damage);
          target.latVel += dir * cfg.knockback;
          this.shakeTimer = 0.14;
          this.sound.playHit(this.attack.type === 'weapon');

          if (target.hp <= 0) {
            this._wipeRival(target, dir);
          } else {
            this.ui.showToast(
              `${this.attack.type.toUpperCase()} HIT ${target.name.toUpperCase()}!`
            );
          }
        }
      }
      animateCockpitCombat(this.cockpit, this.attack);
      animateThirdPersonCombat(this.playerVisual, this.attack);
      if (this.attack.elapsed >= cfg.duration) {
        this.attack = null;
        animateCockpitCombat(this.cockpit, null);
        animateThirdPersonCombat(this.playerVisual, null);
      }
    }

    // Update road & countryside spline
    this.track.update(this.playerS, dt);
    const zone = getZoneAt(this.playerS);
    if (zone.id !== this.currentZoneId) {
      this.currentZoneId = zone.id;
      this.ui.showToast(`ENTERING: ${zone.label}!`);
    }

    // Spawn & update oncoming traffic
    this.trafficTimer -= dt;
    if (this.trafficTimer <= 0) {
      this._spawnTraffic();
      this.trafficTimer = 0.85 + Math.random() * 0.9;
    }

    for (let i = this.traffic.length - 1; i >= 0; i--) {
      const t = this.traffic[i];
      t.s += t.speed * dt;
      this._placeOnTrack(t.group, t.s, t.lat, Math.PI, 0, 0);

      const dS = Math.abs(t.s - this.playerS);
      const dLat = Math.abs(t.lat - this.playerLat);

      if (!t.honked && dS < 22 && dLat < 3.6 && this.speed > 20) {
        t.honked = true;
        this.sound.playHorn();
      }

      if (
        this.playerWipeTimer === 0 &&
        dLat < t.width * 0.46 + 0.34 &&
        dS < t.length * 0.48 + 0.78
      ) {
        this._triggerPlayerWipeout(this.playerLat >= t.lat ? 1 : -1, 34, 'HEAD-ON COLLISION!');
        if (this.state !== 'playing') return;
      }

      if (t.s < this.playerS - 35 || t.s > this.playerS + 260) {
        this.scene.remove(t.group);
        this.traffic.splice(i, 1);
      }
    }

    // Update 8 Rival Bikers (pack AI, traffic weaving, combat & wipeout)
    let nearestRival = null;
    let nearestDist = Infinity;

    for (const r of this.rivals) {
      if (r.wiped) {
        r.wipeTimer += dt;
        r.s += Math.max(0, r.speed) * dt;
        r.speed = Math.max(0, r.speed - 9 * dt);
        r.lat += r.wipeDir * 1.8 * dt;
        applyWipeoutVisual(r.visual, r.wipeTimer, r.wipeDir);
        this._placeOnTrack(r.visual.root, r.s, r.lat, 0, 0, 0);

        // Respawn rival back into race pack after dramatic wipeout if far behind
        if (r.wipeTimer > 3.5 && r.s < this.playerS - 45) {
          r.wiped = false;
          r.hp = r.maxHp;
          r.lat = RIGHT_LANE_X;
          r.latVel = 0;
          r.s = this.playerS - 28;
          r.speed = 46;
          resetBikerVisualPose(r.visual);
        }
        continue;
      }

      // Rubber-banding so pack races closely around player
      const relS = r.s - this.playerS;
      let targetSpeed = 34 + r.profile.skill * 28;
      if (relS > 95) targetSpeed *= 0.84;
      else if (relS < -50) targetSpeed = Math.max(targetSpeed, this.speed + 14);
      r.speed += (targetSpeed - r.speed) * Math.min(1, dt * 1.8);
      r.s += r.speed * dt;

      // Avoid oncoming traffic in left lane
      let desiredLat = r.targetLat;
      for (const t of this.traffic) {
        if (t.s > r.s && t.s - r.s < 42 && Math.abs(t.lat - r.lat) < 2.6) {
          desiredLat = RIGHT_LANE_X + 1.2;
          break;
        }
      }
      if (Math.random() < dt * 0.45) {
        r.targetLat = 0.6 + Math.random() * 4.4;
      }

      // Aggressively move close to fight player if nearby
      if (Math.abs(relS) < 6 && r.profile.aggro > 0.68 && this.playerWipeTimer === 0) {
        desiredLat = this.playerLat + (r.lat >= this.playerLat ? 1.25 : -1.25);
      }

      const steer = Math.max(-6, Math.min(6, (desiredLat - r.lat) * 3.0));
      r.latVel += (steer - r.latVel) * Math.min(1, dt * 4.5);
      r.lat = Math.max(-ROAD_WIDTH * 0.48, Math.min(ROAD_WIDTH * 0.48, r.lat + r.latVel * dt));

      // Rival fights back when riding alongside player
      r.attackCooldown -= dt;
      if (
        r.attackTimer === 0 &&
        r.attackCooldown <= 0 &&
        this.playerWipeTimer === 0 &&
        Math.abs(relS) < 2.2 &&
        Math.abs(r.lat - this.playerLat) < 2.1
      ) {
        r.attackTimer = 0.45;
        r.attackSide = this.playerLat >= r.lat ? 1 : -1;
        r.attackHitDone = false;
        r.attackCooldown = 1.6 + Math.random() * 1.4;
      }

      if (r.attackTimer > 0) {
        r.attackTimer = Math.max(0, r.attackTimer - dt);
        const swing = Math.sin((1 - r.attackTimer / 0.45) * Math.PI);
        const arm = r.attackSide < 0 ? r.visual.leftArm : r.visual.rightArm;
        arm.rotation.z = -r.attackSide * swing * 1.45;
        arm.rotation.x = swing * 0.5;
        if (!r.attackHitDone && r.attackTimer < 0.24) {
          r.attackHitDone = true;
          if (Math.abs(r.s - this.playerS) < 2.3 && Math.abs(r.lat - this.playerLat) < 2.2) {
            const push = this.playerLat >= r.lat ? 1 : -1;
            this.playerLatVel += push * 7.5;
            this.playerHp = Math.max(0, this.playerHp - 12);
            this.shakeTimer = 0.2;
            this.sound.playHit(false);
            this.ui.showToast(`${r.name.toUpperCase()} HIT YOU!`);
            if (this.playerHp <= 0) {
              this._endRace('wrecked');
              return;
            }
          }
        }
      } else {
        r.visual.leftArm.rotation.set(0, 0, 0);
        r.visual.rightArm.rotation.set(0, 0, 0);
      }

      // Rival-traffic collision
      for (const t of this.traffic) {
        if (Math.abs(t.s - r.s) < t.length * 0.48 + 0.7 && Math.abs(t.lat - r.lat) < t.width * 0.46 + 0.3) {
          this._wipeRival(r, r.lat >= t.lat ? 1 : -1);
          break;
        }
      }

      if (!r.wiped) {
        const wSpin = (r.speed / 0.31) * dt;
        r.visual.wheelF.rotation.x -= wSpin;
        r.visual.wheelR.rotation.x -= wSpin;
        this._placeOnTrack(r.visual.root, r.s, r.lat, 0, -r.latVel * 0.048, 0);
      }

      const distToPlayer = Math.hypot(r.s - this.playerS, (r.lat - this.playerLat) * 2);
      if (distToPlayer < nearestDist) {
        nearestDist = distToPlayer;
        nearestRival = r;
      }
    }

    // Update Police pursuit bike
    let policeActive = false;
    if (this.police) {
      const p = this.police;
      if (p.wiped) {
        p.wipeTimer += dt;
        p.s += p.speed * dt;
        p.speed = Math.max(0, p.speed - 9 * dt);
        applyWipeoutVisual(p.visual, p.wipeTimer, p.wipeDir);
        this._placeOnTrack(p.visual.root, p.s, p.lat, 0, 0, 0);
        if (p.wipeTimer > 4.0) {
          this.scene.remove(p.visual.root);
          this.police = null;
        }
      } else {
        policeActive = true;
        const desiredS = this.playerS - 2.5;
        const targetSpd = this.playerS > p.s ? this.speed + 14 : Math.max(18, this.speed - 6);
        p.speed += (targetSpd - p.speed) * Math.min(1, dt * 3);
        p.s += p.speed * dt;

        const targetLat = this.playerLat + (p.lat >= this.playerLat ? 1.4 : -1.4);
        p.latVel += ((targetLat - p.lat) * 3 - p.latVel) * Math.min(1, dt * 4);
        p.lat = Math.max(-ROAD_WIDTH * 0.46, Math.min(ROAD_WIDTH * 0.46, p.lat + p.latVel * dt));

        // Flash red & blue beacons
        const flash = Math.floor(this.elapsed * 9) % 2 === 0;
        if (p.visual.redBeacon) p.visual.redBeacon.visible = flash;
        if (p.visual.blueBeacon) p.visual.blueBeacon.visible = !flash;

        const wSpin = (p.speed / 0.31) * dt;
        p.visual.wheelF.rotation.x -= wSpin;
        p.visual.wheelR.rotation.x -= wSpin;
        this._placeOnTrack(p.visual.root, p.s, p.lat, 0, -p.latVel * 0.045, 0);

        const copDist = Math.abs(p.s - this.playerS);
        if (copDist < 8 && (this.speed * 3.6 < 48 || this.playerWipeTimer > 0)) {
          this.bustedTimer += dt;
          if (this.bustedTimer > 2.2) {
            this._endRace('busted');
            return;
          }
        } else {
          this.bustedTimer = Math.max(0, this.bustedTimer - dt * 0.6);
        }

        // Escape if player outruns cop by > 55m
        if (this.playerS - p.s > 55 || desiredS - p.s < -65) {
          this.scene.remove(p.visual.root);
          this.police = null;
          policeActive = false;
          this.ui.showToast('ESCAPED THE COPS!');
        }
      }
    }

    // Finish line check
    if (this.playerS >= RACE_LENGTH) {
      this._endRace('finished');
      return;
    }

    const speedKmh = Math.round(this.speed * 3.6);
    const speedRatio = Math.min(1, this.speed / maxSpeedMs);
    this.rpm = this._computeRpm(speedKmh, spec.maxSpeed, this.input.accel);

    // First-person lean & camera follow
    const camRoll = -this.playerLatVel * 0.022;
    this._syncCamera(dt, camRoll, speedRatio);

    // Audio & Cockpit HUD update
    this.sound.updateEngine((this.rpm - 1.2) / 10.6, this.input.accel, true);
    this.sound.updateSiren(policeActive, dt, true);

    const hudTarget = this.police && !this.police.wiped && Math.abs(this.police.s - this.playerS) < 16
      ? this.police
      : nearestRival;

    this.ui.updateHud({
      speedKmh,
      rpm: this.rpm,
      rank: this._computeRank(),
      totalRacers: this.rivals.length + 1,
      elapsed: this.elapsed,
      progress: Math.min(1, this.playerS / RACE_LENGTH),
      zoneLabel: zone.label,
      playerName: 'Mr. Moby',
      playerHp: this.playerHp,
      playerMaxHp: this.playerMaxHp,
      rivalName: hudTarget ? hudTarget.name : '---',
      rivalHp: hudTarget ? hudTarget.hp : 0,
      rivalMaxHp: hudTarget ? hudTarget.maxHp : 100,
    });
  }

  _endRace(outcome) {
    this.state = outcome;
    this.sound.updateEngine(0, false, false);
    this.sound.updateSiren(false, 0, false);
    if (outcome === 'finished') this.sound.playFinish();
    else this.sound.playCrash();

    const rank = this._computeRank();
    if (outcome === 'finished') {
      if (rank < this.bestRank) {
        this.bestRank = rank;
        localStorage.setItem('rr_best_rank', String(rank));
      }
      if (this.bestTime === 0 || this.elapsed < this.bestTime) {
        this.bestTime = this.elapsed;
        localStorage.setItem('rr_best_time', this.elapsed.toFixed(1));
      }
    }

    this.ui.showResults({
      outcome,
      rank,
      totalRacers: this.rivals.length + 1,
      elapsed: this.elapsed,
      knockdowns: this.knockdowns,
      bestRank: this.bestRank,
    });
  }

  _bindResize() {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  _loop(now) {
    requestAnimationFrame(this._loop);
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;
    this._update(dt);
    this.renderer.render(this.scene, this.camera);
  }
}
