import './style.css';
import { BIKES } from './models.js';
import { RoadRashGame } from './game.js';

const canvas = document.getElementById('game-canvas');
const hud = document.getElementById('hud');
const menuOverlay = document.getElementById('menu-overlay');
const pauseOverlay = document.getElementById('pause-overlay');
const resultsOverlay = document.getElementById('results-overlay');

const hudDist = document.getElementById('hud-dist');
const hudZone = document.getElementById('hud-zone');
const hudRank = document.getElementById('hud-rank');
const hudTimer = document.getElementById('hud-timer');
const playerNameEl = document.getElementById('player-name');
const rivalNameEl = document.getElementById('rival-name');
const speedNeedle = document.getElementById('speed-needle');
const rpmNeedle = document.getElementById('rpm-needle');
const combatToast = document.getElementById('combat-toast');

const bikeGrid = document.getElementById('bike-grid');
const menuBestRank = document.getElementById('menu-best-rank');
const menuBestTime = document.getElementById('menu-best-time');

// Build SVG analog dial ticks (0-320 km/h and 0-12 RPM x1000)
function buildDialTicks(groupId, count, maxVal, stepLabel, redFrom = Infinity) {
  const g = document.getElementById(groupId);
  const startDeg = -135;
  const sweepDeg = 270;
  for (let i = 0; i <= count; i++) {
    const val = (i / count) * maxVal;
    const deg = startDeg + (i / count) * sweepDeg;
    const rad = ((deg - 90) * Math.PI) / 180;
    const isMajor = i % 2 === 0;
    const rOuter = 54;
    const rInner = isMajor ? 45 : 49;

    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('x1', (70 + Math.cos(rad) * rInner).toFixed(1));
    line.setAttribute('y1', (70 + Math.sin(rad) * rInner).toFixed(1));
    line.setAttribute('x2', (70 + Math.cos(rad) * rOuter).toFixed(1));
    line.setAttribute('y2', (70 + Math.sin(rad) * rOuter).toFixed(1));
    line.setAttribute('stroke', val >= redFrom ? '#dc2626' : '#0f172a');
    line.setAttribute('stroke-width', isMajor ? '2.4' : '1.4');
    g.appendChild(line);

    if (isMajor && val % stepLabel === 0) {
      const rTxt = 35;
      const txt = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      txt.setAttribute('x', (70 + Math.cos(rad) * rTxt).toFixed(1));
      txt.setAttribute('y', (73 + Math.sin(rad) * rTxt).toFixed(1));
      txt.setAttribute('text-anchor', 'middle');
      txt.setAttribute('font-size', maxVal > 100 ? '9.5' : '10.5');
      txt.setAttribute('font-weight', '800');
      txt.setAttribute('fill', val >= redFrom ? '#dc2626' : '#1e293b');
      txt.textContent = String(Math.round(val));
      g.appendChild(txt);
    }
  }
}

buildDialTicks('speed-ticks', 16, 320, 40);
buildDialTicks('rpm-ticks', 12, 12, 2, 10);

// Build horizontal segmented bars (10 cells each)
function makeSegments(containerId, count = 10) {
  const el = document.getElementById(containerId);
  const cells = [];
  for (let i = 0; i < count; i++) {
    const d = document.createElement('div');
    d.className = 'seg-cell';
    el.appendChild(d);
    cells.push(d);
  }
  return cells;
}

const playerSegs = makeSegments('player-hp-segs', 10);
const rivalSegs = makeSegments('rival-hp-segs', 10);
const progSegs = makeSegments('progress-segments', 10);

function renderHealthBar(cells, ratio) {
  const lit = Math.ceil(Math.max(0, Math.min(1, ratio)) * cells.length);
  cells.forEach((cell, i) => {
    cell.className = 'seg-cell';
    if (i < lit) {
      if (i < 3) cell.classList.add('on-red');
      else if (i < 6) cell.classList.add('on-yellow');
      else cell.classList.add('on-green');
    }
  });
}

let toastTimer = null;

const ui = {
  updateHud(d) {
    const speedDeg = -135 + Math.min(1, d.speedKmh / 320) * 270;
    const rpmDeg = -135 + Math.min(1, d.rpm / 12) * 270;
    speedNeedle.setAttribute('transform', `rotate(${speedDeg.toFixed(1)} 70 70)`);
    rpmNeedle.setAttribute('transform', `rotate(${rpmDeg.toFixed(1)} 70 70)`);

    hudRank.textContent = String(d.rank);
    hudTimer.textContent = d.elapsed < 60
      ? d.elapsed.toFixed(1).padStart(4, '0')
      : `${Math.floor(d.elapsed / 60)}:${(d.elapsed % 60).toFixed(1).padStart(4, '0')}`;
    hudDist.textContent = `${(d.progress * 4.2).toFixed(2)} / 4.2 km`;
    if (d.zoneLabel && hudZone) hudZone.textContent = d.zoneLabel;

    playerNameEl.textContent = d.playerName;
    rivalNameEl.textContent = d.rivalName;

    renderHealthBar(playerSegs, d.playerHp / d.playerMaxHp);
    renderHealthBar(rivalSegs, d.rivalHp / d.rivalMaxHp);
    renderHealthBar(progSegs, d.progress);
  },
  showToast(text) {
    combatToast.textContent = text;
    combatToast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => combatToast.classList.add('hidden'), 1150);
  },
  showResults({ outcome, rank, totalRacers, elapsed, knockdowns, bestRank }) {
    hud.classList.add('hidden');
    resultsOverlay.classList.remove('hidden');

    const badge = document.getElementById('res-badge');
    const title = document.getElementById('res-title');
    if (outcome === 'finished') {
      badge.className = 'retro-badge';
      badge.textContent = rank === 1 ? '1ST PLACE VICTORY!' : 'RACE FINISHED!';
      title.textContent = rank <= 3 ? 'PODIUM FINISH' : 'CROSSED THE LINE';
    } else if (outcome === 'busted') {
      badge.className = 'retro-badge danger';
      badge.textContent = 'BUSTED!';
      title.textContent = 'ARRESTED BY PATROL';
    } else {
      badge.className = 'retro-badge danger';
      badge.textContent = 'WRECKED!';
      title.textContent = 'BIKE TOTALED';
    }

    document.getElementById('res-rank').textContent = `${rank} / ${totalRacers}`;
    document.getElementById('res-time').textContent = `${elapsed.toFixed(1)}s`;
    document.getElementById('res-kos').textContent = String(knockdowns);
    document.getElementById('res-best').textContent = bestRank < 99 ? `#${bestRank}` : '--';
    refreshBestLabels();
  },
};

const game = new RoadRashGame(canvas, ui);

function refreshBestLabels() {
  menuBestRank.textContent = game.bestRank < 99 ? `#${game.bestRank}` : '--';
  menuBestTime.textContent = game.bestTime > 0 ? `${game.bestTime.toFixed(1)}s` : '--';
}
refreshBestLabels();

// Bike selection cards
BIKES.forEach((b, idx) => {
  const card = document.createElement('button');
  card.className = `bike-card${idx === 0 ? ' active' : ''}`;
  const hex = `#${b.primary.toString(16).padStart(6, '0')}`;
  card.innerHTML = `<span class="bike-swatch" style="background:${hex}"></span><span>${b.name}</span><span>${b.maxSpeed} km/h</span>`;
  card.onclick = () => {
    document.querySelectorAll('.bike-card').forEach((el) => el.classList.remove('active'));
    card.classList.add('active');
    game.selectBike(idx);
  };
  bikeGrid.appendChild(card);
});

function beginRace() {
  menuOverlay.classList.add('hidden');
  resultsOverlay.classList.add('hidden');
  pauseOverlay.classList.add('hidden');
  hud.classList.remove('hidden');
  game.startRace();
}

document.getElementById('btn-start').onclick = beginRace;
document.getElementById('btn-retry').onclick = beginRace;

document.getElementById('btn-pause').onclick = () => {
  game.pauseRace();
  pauseOverlay.classList.remove('hidden');
};

document.getElementById('btn-resume').onclick = () => {
  pauseOverlay.classList.add('hidden');
  game.resumeRace();
};

function goMenu() {
  pauseOverlay.classList.add('hidden');
  resultsOverlay.classList.add('hidden');
  hud.classList.add('hidden');
  menuOverlay.classList.remove('hidden');
  game.toMenu();
}

document.getElementById('btn-quit').onclick = goMenu;
document.getElementById('btn-menu').onclick = goMenu;

const camBtn = document.getElementById('btn-cam');

function syncCameraUI(mode) {
  hud.classList.toggle('hud-chase', mode === 'chase');
  hud.classList.toggle('hud-cockpit', mode === 'cockpit');
  camBtn.textContent = mode === 'cockpit' ? '📷 BIKER' : '📷 COCKPIT';
  document.querySelectorAll('.mode-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.cam === mode);
  });
}

camBtn.onclick = () => {
  syncCameraUI(game.toggleCameraMode());
};

document.querySelectorAll('.mode-btn').forEach((btn) => {
  btn.onclick = () => {
    syncCameraUI(game.setCameraMode(btn.dataset.cam));
  };
});

syncCameraUI(game.cameraMode);

// Enable touch overlay automatically on touch-capable devices
if ('ontouchstart' in window || navigator.maxTouchPoints > 0) {
  hud.classList.add('is-touch');
}

// Gyroscope (DeviceOrientation) tilt steering with iOS 13+ permission & orientation support
const gyroBtn = document.getElementById('btn-gyro');
let gyroListening = false;

function handleOrientation(e) {
  if (!game.gyroEnabled) return;
  const angle = window.screen?.orientation?.angle ?? window.orientation ?? 0;
  let tilt = 0;
  if (angle === 90) {
    tilt = e.beta ?? 0;
  } else if (angle === -90 || angle === 270) {
    tilt = -(e.beta ?? 0);
  } else if (angle === 180) {
    tilt = -(e.gamma ?? 0);
  } else {
    tilt = e.gamma ?? 0;
  }
  const deadzone = 4;
  const maxTilt = 32;
  if (Math.abs(tilt) <= deadzone) {
    game.input.gyroSteer = 0;
  } else {
    const sign = Math.sign(tilt);
    const mag = Math.min(1, (Math.abs(tilt) - deadzone) / (maxTilt - deadzone));
    game.input.gyroSteer = sign * mag;
  }
}

function syncGyroUI(enabled) {
  gyroBtn.textContent = enabled ? '📱 GYRO: ON' : '📱 GYRO: OFF';
  gyroBtn.classList.toggle('active-gyro', enabled);
  document.querySelectorAll('.steer-mode-btn').forEach((btn) => {
    btn.classList.toggle('active', (btn.dataset.gyro === 'on') === enabled);
  });
}

async function setGyroEnabled(enable) {
  if (enable) {
    if (
      typeof DeviceOrientationEvent !== 'undefined' &&
      typeof DeviceOrientationEvent.requestPermission === 'function'
    ) {
      try {
        const res = await DeviceOrientationEvent.requestPermission();
        if (res !== 'granted') {
          ui.showToast('GYRO PERMISSION DENIED');
          game.gyroEnabled = false;
          syncGyroUI(false);
          return;
        }
      } catch {
        ui.showToast('GYRO UNAVAILABLE');
        game.gyroEnabled = false;
        syncGyroUI(false);
        return;
      }
    }
    if (!gyroListening) {
      window.addEventListener('deviceorientation', handleOrientation);
      gyroListening = true;
    }
    game.gyroEnabled = true;
    ui.showToast('GYRO STEERING ON!');
  } else {
    game.gyroEnabled = false;
    game.input.gyroSteer = 0;
  }
  syncGyroUI(game.gyroEnabled);
}

gyroBtn.onclick = () => {
  setGyroEnabled(!game.gyroEnabled);
};

document.querySelectorAll('.steer-mode-btn').forEach((btn) => {
  btn.onclick = () => {
    setGyroEnabled(btn.dataset.gyro === 'on');
  };
});

syncGyroUI(false);

const muteBtn = document.getElementById('btn-mute');
muteBtn.onclick = () => {
  const next = !game.sound.muted;
  game.sound.setMuted(next);
  muteBtn.textContent = next ? '🔇' : '🔊';
};

// Touch hold controls for mobile devices
function bindHold(id, key) {
  const el = document.getElementById(id);
  if (!el) return;
  const down = (e) => {
    e.preventDefault();
    game.sound.unlock();
    game.input[key] = true;
    el.classList.add('pressed');
  };
  const up = (e) => {
    e.preventDefault();
    game.input[key] = false;
    el.classList.remove('pressed');
  };
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('pointerleave', up);
}

bindHold('t-left', 'left');
bindHold('t-right', 'right');
bindHold('t-accel', 'accel');
bindHold('t-brake', 'brake');

function bindTap(id, type, side) {
  const el = document.getElementById(id);
  if (!el) return;
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    game.triggerAttack(type, side);
  });
}

bindTap('t-punch-l', 'punch', -1);
bindTap('t-punch-r', 'punch', 1);
bindTap('t-kick-l', 'kick', -1);
bindTap('t-kick-r', 'kick', 1);
bindTap('t-weapon', 'weapon', 0);

// Keyboard controls
window.addEventListener('keydown', (e) => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') game.input.left = true;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') game.input.right = true;
  if (e.code === 'ArrowUp' || e.code === 'KeyW') game.input.accel = true;
  if (e.code === 'ArrowDown' || e.code === 'KeyS') game.input.brake = true;

  if (!e.repeat) {
    if (e.code === 'KeyQ') game.triggerAttack('punch', -1);
    if (e.code === 'KeyE') game.triggerAttack('punch', 1);
    if (e.code === 'KeyZ') game.triggerAttack('kick', -1);
    if (e.code === 'KeyC') game.triggerAttack('kick', 1);
    if (e.code === 'Space') {
      e.preventDefault();
      game.triggerAttack('weapon', 0);
    }
    if (e.code === 'KeyV') {
      syncCameraUI(game.toggleCameraMode());
    }
    if (e.code === 'KeyP' || e.code === 'Escape') {
      if (game.state === 'playing') {
        game.pauseRace();
        pauseOverlay.classList.remove('hidden');
      } else if (game.state === 'paused') {
        pauseOverlay.classList.add('hidden');
        game.resumeRace();
      }
    }
  }
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') game.input.left = false;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') game.input.right = false;
  if (e.code === 'ArrowUp' || e.code === 'KeyW') game.input.accel = false;
  if (e.code === 'ArrowDown' || e.code === 'KeyS') game.input.brake = false;
});
