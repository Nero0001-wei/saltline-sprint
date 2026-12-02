(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const brakeButton = document.querySelector('[data-key="down"]');
  const canvas = el('track');
  const ctx = canvas.getContext('2d');
  const viewport = { width: 400, height: 300 };
  const mirror = el('mirror');
  const mirrorCtx = mirror.getContext('2d');
  const rearScene = document.createElement('canvas');
  rearScene.width = mirror.width;
  rearScene.height = mirror.height;
  const rearCtx = rearScene.getContext('2d', { alpha: false });
  mirrorCtx.setTransform(-1, 0, 0, 1, mirror.width, 0);
  const terrainCanvas = document.createElement('canvas');
  terrainCanvas.width = viewport.width;
  terrainCanvas.height = viewport.height;
  const terrainCtx = terrainCanvas.getContext('2d', { alpha: false });
  ctx.scale(canvas.width / viewport.width, canvas.height / viewport.height);
  const chaseView = { focal: 216, height: 43, setback: 64, horizon: 90, near: 4,
    followTime: 0.21, maxLag: 17 * Math.PI / 180 };
  const mirrorView = { focal: 70, height: 15, setback: -13, horizon: 11, near: 3 };
  const recordKey = 'saltline-coast-3200-rivals-v2-best';
  const audio = RaceAudio.create();
  const garage = RaceGarage.create();
  const soundKey = 'saltline-sound-enabled';
  let soundEnabled = true;
  try { soundEnabled = localStorage.getItem(soundKey) !== 'off'; } catch { /* Use the session setting. */ }
  const rivalPlates = {
    rivalRed: { number: '07', color: '#8b2630' },
    rivalBlue: { number: '12', color: '#253c79' }
  };
  const carKinds = new Set(['cyan', 'pink', 'van', ...Object.keys(rivalPlates)]);
  const keyMap = { ArrowUp:'up', ArrowDown:'down', ArrowLeft:'left', ArrowRight:'right' };
  const keyboard = new Set();
  const fingers = new Map();
  const marks = [];
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let impactAnimation;
  let state = RaceSim.create();
  let cameraHeading = state.heading;
  let phase = 'ready';
  let previousFrame;
  let lastMirrorTime = -Infinity;
  let best = readBest();
  let newBest = false;

  function syncSoundButton() {
    const supported = Boolean(window.AudioContext || window.webkitAudioContext);
    audio.setMuted(!soundEnabled || !supported);
    el('sound').disabled = !supported;
    el('sound').setAttribute('aria-pressed', String(supported && soundEnabled));
    el('sound-label').textContent = supported ? (soundEnabled ? '音效开' : '音效关') : '音效不可用';
  }

  function toggleSound() {
    if (el('sound').disabled) return;
    soundEnabled = !soundEnabled;
    syncSoundButton();
    if (soundEnabled) audio.unlock();
    try { localStorage.setItem(soundKey, soundEnabled ? 'on' : 'off'); } catch { /* Keep the choice for this session. */ }
  }

  function readBest() {
    try {
      const time = Number(localStorage.getItem(recordKey));
      return Number.isFinite(time) && time > 0 ? time : null;
    } catch { return null; }
  }

  function timeText(time) {
    if (time == null) return '--:--.--';
    const ticks = Math.floor(time * 100);
    const digits = n => String(n).padStart(2,'0');
    return digits(Math.floor(ticks / 6000)) + ':' + digits(Math.floor(ticks / 100) % 60) + '.' + digits(ticks % 100);
  }

  const copy = {
    ready: ['确认发车','▶','Enter','选择赛车'],
    running: ['暂停','Ⅱ','Space','冲刺中'],
    paused: ['继续驾驶','▶','Space','已暂停'],
    finished: ['再跑一次','↻','Enter','已完赛']
  };

  function sectorTime(i) {
    return state.splitTimes[i] - (state.splitTimes[i - 1] || 0);
  }

  function updateHUD() {
    el('speed').textContent = Math.round(state.speed * 3.6);
    const unit = state.reversing ? 'R · KM/H' : 'KM/H';
    if (el('speed-unit').textContent !== unit) el('speed-unit').textContent = unit;
    const brakeLabel = state.reversing || (state.recovery && state.speed < 4) ? '倒车' : '刹车';
    if (brakeButton.textContent !== brakeLabel) brakeButton.textContent = brakeLabel;
    el('clock').textContent = timeText(state.time);
    el('best').textContent = timeText(best);
    el('distance').textContent = Math.floor(state.s);
    el('progress').value = state.s;
    const place = (state.time === 0 ? '—' : state.finishPosition ?? state.position) + '/3';
    if (el('position').textContent !== place) el('position').textContent = place;
    const sectorName = RaceTrack.sectorAt(state.s).name;
    if (el('sector').textContent !== sectorName) el('sector').textContent = sectorName;
    document.querySelector('.rev-meter').style.setProperty('--rev', Math.min(100,state.speed / RaceSim.boostSpeed * 100) + '%');
    let message = '';
    if (phase === 'running') {
      const i = state.splitTimes.length - 1;
      if (state.eventTimer > 0) message = state.event;
      else if (state.recovery && !state.reversing && state.speed < .5) {
        message = state.contactBodies.size ? '倒车留出空间，再转向绕开' : '踩油门重新起步';
      } else if (i >= 0 && state.time - state.splitTimes[i] < 3) {
        message = RaceTrack.sectors[i].name + '用时 ' + timeText(sectorTime(i));
      }
    }
    if (el('signal').textContent !== message) el('signal').textContent = message;
    el('signal').hidden = !message;
  }

  function setPhase(next) {
    phase = next;
    if (next !== 'running') impactAnimation?.cancel();
    el('cockpit').dataset.phase = next;
    audio.setPhase(next);
    const [label, icon, shortcut, title] = copy[next];
    el('action-label').textContent = label;
    el('action-icon').textContent = icon;
    el('shortcut').textContent = shortcut;
    el('phase').textContent = title;
    el('panel').hidden = next !== 'paused' && next !== 'finished';
    el('split-results').hidden = next !== 'finished';
    if (next === 'finished') {
      const results = el('split-results');
      results.replaceChildren();
      RaceTrack.sectors.forEach((sector, i) => {
        const label = document.createElement('dt');
        const value = document.createElement('dd');
        label.textContent = sector.name;
        value.textContent = timeText(sectorTime(i));
        results.append(label, value);
      });
    }
    if (next === 'paused' || next === 'finished') {
      keyboard.clear();
      fingers.clear();
      const paused = next === 'paused';
      el('change-car').textContent = paused ? '结束本局并换车' : '返回车库';
      el('panel-title').textContent = paused ? '已暂停' : '第 ' + state.finishPosition + ' 名完赛';
      el('panel-value').textContent = paused ? '' : timeText(state.time);
      el('panel-detail').textContent = paused ? '按空格继续驾驶' :
        (newBest ? '个人新纪录 · ' : '') + '超越交通车 ' + state.passed + ' 辆 · 命中加速带 ' + state.boosts + ' 次';
    }
    updateHUD();
  }

  function toggle() {
    if (phase === 'running') { setPhase('paused'); return; }
    if (soundEnabled) audio.unlock();
    if (phase !== 'paused') {
      state = RaceSim.create();
      cameraHeading = state.heading;
      newBest = false;
      marks.length = 0;
      lastMirrorTime = -Infinity;
    }
    previousFrame = undefined;
    setPhase('running');
    canvas.focus({ preventScroll: true });
  }

  function finish() {
    newBest = best === null || state.time < best;
    if (newBest) {
      best = state.time;
      try { localStorage.setItem(recordKey, String(best)); } catch { /* The session still retains its best time. */ }
    }
    setPhase('finished');
  }

  function followTurn(previousHeading, dt) {
    if (dt <= 0) return;
    // Follow a moving heading exponentially, at the same rate across frame rates.
    const interval = dt / chaseView.followTime;
    const blend = -Math.expm1(-interval);
    const turn = state.heading - previousHeading;
    const lag = (previousHeading - cameraHeading) * (1 - blend) + turn * blend / interval;
    cameraHeading = state.heading - Math.max(-chaseView.maxLag, Math.min(chaseView.maxLag, lag));
  }

  function shakeOnImpact(speed) {
    if (reducedMotion.matches) return;
    const strength = .35 + .65 * Math.min(speed / RaceSim.topSpeed, 1);
    // Crop just enough extra road at each offset to keep the viewport filled.
    function kick(x, y) {
      const zoom = 1 + .021 * strength * Math.max(Math.abs(x), Math.abs(y));
      return { transform: 'translate(' + x * strength + '%, ' + y * strength + '%) scale(' + zoom + ')' };
    }
    impactAnimation?.cancel();
    impactAnimation = canvas.animate([
      kick(.26, 1.15), kick(-.75, -.68), kick(.59, .36),
      kick(-.32, -.21), kick(.12, .08), kick(0, 0)
    ], { duration: 190 + 140 * strength, easing: 'ease-out' });
  }

  function driverCamera(view, heading, size, setback = view.setback) {
    const { focal, height, horizon, near } = view;
    const sine = Math.sin(heading);
    const cosine = Math.cos(heading);
    const x = state.worldX - setback * sine;
    const y = state.worldY + setback * cosine;

    // Ground, sprites and scenery share each camera's vanishing point.
    function project(point, elevation = 0) {
      const dx = point.x - x, dy = point.y - y;
      const depth = dx * sine - dy * cosine;
      const scale = focal / Math.max(near, depth);
      return { x: size.width / 2 + (dx * cosine + dy * sine) * scale,
        y: horizon + (height - elevation) * scale, depth, scale };
    }
    return { x, y, sine, cosine, heading, horizon, height, focal, near, project, width: size.width, heightPixels: size.height };
  }

  function addSkid(input) {
    if (state.reversing || state.speed < 5 || (!input.down && state.slip <= 0)) return;
    const last = marks[marks.length - 1];
    if (last && Math.hypot(state.worldX - last.x, state.worldY - last.y) < 2) return;
    marks.push({ x: state.worldX, y: state.worldY, heading: state.heading });
    if (marks.length > 180) marks.shift();
  }

  function drawSkids(context, camera) {
    context.fillStyle = '#4a4544';
    for (const mark of marks) {
      const sin = Math.sin(mark.heading), cos = Math.cos(mark.heading);
      for (const offset of [-7, 7]) {
        const p = camera.project({ x: mark.x + offset * cos - 11 * sin, y: mark.y + offset * sin + 11 * cos });
        if (p.depth < camera.near || p.y > camera.heightPixels || p.x < 0 || p.x >= camera.width) continue;
        context.fillRect(Math.round(p.x), Math.round(p.y), Math.max(1, Math.round(p.scale * 1.4)),
          Math.max(1, Math.round(p.scale * camera.height / p.depth * 1.8)));
      }
    }
  }

  function drawPlayer(p, viewAngle, braking) {
    ctx.save();
    if (state.boost > 0) {
      const rhythm = Math.floor(state.time * 24) % 4;
      const sine = Math.sin(viewAngle), cosine = Math.cos(viewAngle);
      for (const side of [-1, 1]) {
        const tail = 15.5, exhaust = side * 4.5;
        const x = p.x + p.scale * (exhaust * cosine - tail * sine);
        const y = p.y + p.scale * (0.25 * (exhaust * sine + tail * cosine) - 2);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(viewAngle);
        ctx.fillStyle = '#49a8ae';
        ctx.fillRect(-3, 0, 6, 7 + rhythm);
        ctx.fillStyle = '#d4f4ab';
        ctx.fillRect(-1, 0, 3, 4 + rhythm);
        ctx.restore();
      }
    }
    RaceArt.drawChaseCar(ctx, p.x, p.y, viewAngle, garage.car, p.scale, braking);
    ctx.restore();
  }

  function drawRivalPlate(context, p, plate) {
    const x = Math.round(p.x), y = Math.round(p.y - 13 * p.scale - 4);
    const width = p.depth < 150 ? 15 : 12;
    context.save();
    context.fillStyle = plate.color;
    context.fillRect(x - Math.floor(width / 2), y - 8, width, 8);
    context.fillRect(x - 1, y, 3, 2);
    context.font = 'bold 7px monospace';
    context.textAlign = 'center';
    context.fillStyle = '#fff3d3';
    context.fillText(plate.number, x + .5, y - 1.5);
    context.restore();
  }

  function roadObjects(context, camera) {
    drawSkids(context, camera);
    const entities = RaceScene.scenery(state, camera);
    for (const object of state.objects.concat(state.rivals)) {
      if (!object.active) continue;
      const world = RaceTrack.point(object.s, object.x);
      const p = camera.project(world);
      if (p.depth < camera.near || p.depth > 1400 ||
          p.x < -24 * p.scale || p.x > camera.width + 24 * p.scale ||
          p.y > camera.heightPixels + 25 * p.scale) continue;
      const angle = world.heading + (object.angle || 0) - camera.heading;
      if (object.kind === 'boost' || object.kind === 'oil') {
        // Flush road markings always sit below vehicles and roadside objects.
        RaceArt.drawChaseProp(context, p.x, p.y, angle, object.kind, p.scale, camera.height / p.depth);
      } else if (carKinds.has(object.kind)) {
        const rayHeading = Math.atan2(world.x - camera.x, camera.y - world.y);
        const viewAngle = world.heading + (object.angle || 0) - rayHeading;
        const plate = rivalPlates[object.kind];
        entities.push({depth:p.depth, draw: target => {
          RaceArt.drawChaseCar(target, p.x, p.y, viewAngle, object.kind, p.scale);
          if (plate && context === ctx && p.depth < 350) drawRivalPlate(target, p, plate);
        }});
      } else {
        entities.push({depth:p.depth, draw: target => RaceArt.drawChaseProp(target, p.x, p.y, angle,
          object.kind, p.scale, camera.height / p.depth)});
      }
    }
    return entities;
  }

  function drawEntities(context, entities) {
    entities.sort((a, b) => b.depth - a.depth);
    for (const entity of entities) entity.draw(context);
  }

  function render() {
    const gridSetback = 10 * Math.max(0, 1 - state.s / 45);
    const camera = driverCamera(chaseView, cameraHeading, viewport, chaseView.setback + gridSetback);
    ctx.imageSmoothingEnabled = false;
    RaceScene.draw(terrainCtx, state, camera);
    ctx.drawImage(terrainCanvas, 0, 0);
    const entities = roadObjects(ctx, camera);
    const player = camera.project({ x:state.worldX, y:state.worldY });
    const braking = !state.reversing && (keyboard.has('down') || [...fingers.values()].includes('down'));
    const viewAngle = state.heading - camera.heading;
    entities.push({depth:player.depth, draw: () => drawPlayer(player, viewAngle, braking)});
    drawEntities(ctx, entities);

    if (state.time - lastMirrorTime >= 1 / 24) {
      const rear = driverCamera(mirrorView, state.heading + Math.PI, rearScene);
      RaceScene.draw(rearCtx, state, rear);
      drawEntities(rearCtx, roadObjects(rearCtx, rear));
      mirrorCtx.drawImage(rearScene, 0, 0);
      lastMirrorTime = state.time;
    }
  }

  function frame(now) {
    if (phase === 'ready') garage.animate(now);
    if (phase === 'running') {
      const dt = previousFrame === undefined ? 0 : Math.min(0.1,(now-previousFrame)/1000);
      const input = Object.fromEntries([...keyboard, ...fingers.values()].map(k=>[k,true]));
      const previousHeading = state.heading;
      RaceSim.step(state,dt,input);
      if (state.impactSpeed > 0) shakeOnImpact(state.impactSpeed);
      audio.update(state,input);
      for (const cue of state.events) audio.play(cue);
      followTurn(previousHeading, dt);
      addSkid(input);
      if (state.finished) finish();
      render();
      updateHUD();
    }
    previousFrame = now;
    requestAnimationFrame(frame);
  }

  el('action').addEventListener('click',toggle);
  el('change-car').addEventListener('click', () => {
    if (phase !== 'paused' && phase !== 'finished') return;
    setPhase('ready');
    garage.showCar();
    el('garage').querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
  });
  el('sound').addEventListener('click', event => {
    toggleSound();
    if (event.detail > 0 && phase === 'running') canvas.focus({ preventScroll: true });
  });

  const game = el('game');
  const fullscreen = el('fullscreen');
  function inFullscreen() {
    return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
  }
  function syncFullscreenButton() {
    const enabled = Boolean((game.requestFullscreen && document.fullscreenEnabled !== false) ||
      (game.webkitRequestFullscreen && document.webkitFullscreenEnabled !== false));
    fullscreen.hidden = !enabled;
    fullscreen.setAttribute('aria-pressed', String(inFullscreen()));
    const label = inFullscreen() ? '退出全屏' : '进入全屏';
    fullscreen.setAttribute('aria-label', label);
    fullscreen.title = label;
  }
  fullscreen.addEventListener('click', async event => {
    try {
      if (inFullscreen()) await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      else await (game.requestFullscreen || game.webkitRequestFullscreen).call(game);
      if (event.detail > 0) canvas.focus({ preventScroll: true });
    } catch {
      fullscreen.title = '当前窗口限制了系统全屏';
    }
  });
  document.addEventListener('fullscreenchange', syncFullscreenButton);
  document.addEventListener('webkitfullscreenchange', syncFullscreenButton);
  window.addEventListener('keydown',event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.code === 'KeyM') {
      event.preventDefault();
      if (!event.repeat) toggleSound();
      return;
    }
    if (event.code === 'Space' || event.code === 'Enter') {
      if (event.target === el('sound') || event.target === fullscreen || event.target === el('change-car')) return;
      const choice = event.target.closest?.('button[data-car]');
      if (phase === 'ready' && choice && (event.code === 'Space' || choice.dataset.car !== garage.car)) return;
      event.preventDefault();
      if (!event.repeat) toggle();
      return;
    }
    const key = keyMap[event.key];
    if (!key) return;
    event.preventDefault();
    if (phase === 'ready' && (key === 'left' || key === 'right')) {
      if (!event.repeat) garage.browse(key === 'left' ? -1 : 1);
      return;
    }
    if (phase === 'ready' && key === 'up') toggle();
    if (phase === 'running') {
      if (!event.repeat && soundEnabled) audio.unlock();
      keyboard.add(key);
    }
  });
  window.addEventListener('keyup',event => keyboard.delete(keyMap[event.key]));
  for (const button of document.querySelectorAll('[data-key]')) {
    button.addEventListener('pointerdown',event => {
      event.preventDefault();
      if (phase === 'ready' && button.dataset.key === 'up') toggle();
      if (phase !== 'running') return;
      if (soundEnabled) audio.unlock();
      button.setPointerCapture(event.pointerId);
      fingers.set(event.pointerId,button.dataset.key);
    });
    button.addEventListener('lostpointercapture',event => fingers.delete(event.pointerId));
    button.addEventListener('pointerup', event => {
      fingers.delete(event.pointerId);
      // Touch browsers grant audio activation when the first finger lifts.
      if (event.pointerType === 'touch' && phase === 'running' && soundEnabled) audio.unlock();
    });
    button.addEventListener('pointercancel',event => fingers.delete(event.pointerId));
  }
  function pauseIfRacing() { if (phase === 'running') setPhase('paused'); }
  window.addEventListener('blur',pauseIfRacing);
  document.addEventListener('visibilitychange',() => { if (document.hidden) pauseIfRacing(); });
  el('progress').max = RaceTrack.length;
  for (const sector of RaceTrack.sectors.slice(1)) {
    const tick = document.createElement('i');
    tick.setAttribute('aria-hidden', 'true');
    tick.style.left = (sector.start / RaceTrack.length * 100) + '%';
    el('progress').parentElement.append(tick);
  }
  syncSoundButton();
  syncFullscreenButton();
  setPhase('ready');
  requestAnimationFrame(frame);
})();
