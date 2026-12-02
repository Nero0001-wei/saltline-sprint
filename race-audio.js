(() => {
  'use strict';

  const gearLimits = [16, 31, 46, 64];
  const gearRatios = [6.4, 3.95, 2.9, 2.14, 1.63];

  function create() {
    let ctx, mix, noise, exhaustWave, engine;
    let phase = 'ready';
    let muted = false;
    let gear = 0;
    let speed = 0, throttle = 0, skid = 0, gravel = 0;
    const effects = new Set();
    const targets = new WeakMap();

    function gain(destination, volume = 0) {
      const node = ctx.createGain();
      node.gain.value = volume;
      node.connect(destination);
      return node;
    }

    function glide(param, value, seconds) {
      if (targets.get(param) === value) return;
      targets.set(param, value);
      param.setTargetAtTime(value, ctx.currentTime, seconds);
    }

    function noiseSource() {
      const source = ctx.createBufferSource();
      source.buffer = noise;
      source.loop = true;
      return source;
    }

    function tuneEngine() {
      if (!engine) return;
      // The firing frequency climbs under load and drops on each upshift.
      // Hysteresis keeps the gearbox quiet when speed hovers near a shift point.
      while (gear < gearLimits.length && speed > gearLimits[gear]) gear++;
      while (gear > 0 && speed < gearLimits[gear - 1] - 2) gear--;
      const firing = 34 + speed * gearRatios[gear] + throttle * 9;
      glide(engine.motor.frequency, firing, .065);
      glide(engine.low.frequency, firing / 2, .085);
      glide(engine.intake.frequency, 220 + firing * 2.4 + throttle * 350, .09);
      // Speed sets the engine's loudness independently of the pitch dip at a shift.
      const power = (.072 + speed * .0051) * (1 + throttle * .18);
      glide(engine.power.gain, power, .085);
      glide(engine.tires.frequency, 335 + speed * 6 + skid * 770, .065);
      glide(engine.tireLevel.gain, Math.min(1, speed / 9) *
        (.008 + speed * .00038 + skid * .21 + gravel * .09), .055);
    }

    function startEngine() {
      if (!ctx || ctx.state !== 'running' || muted || phase !== 'running' || engine) return;
      const out = gain(mix);
      const power = gain(out);
      const intake = ctx.createBiquadFilter();
      intake.type = 'lowpass';
      intake.Q.value = .65;
      intake.connect(power);
      const motor = ctx.createOscillator();
      motor.setPeriodicWave(exhaustWave);
      motor.connect(intake);
      const low = ctx.createOscillator();
      low.type = 'triangle';
      const lowLevel = gain(intake, .24);
      low.connect(lowLevel);
      const tireLevel = gain(out);
      const tires = ctx.createBiquadFilter();
      tires.type = 'bandpass';
      tires.Q.value = .78;
      tires.connect(tireLevel);
      const road = noiseSource();
      road.connect(tires);
      motor.frequency.value = 34 + speed * gearRatios[gear] + throttle * 9;
      low.frequency.value = motor.frequency.value / 2;
      engine = { out, power, intake, motor, low, tireLevel, tires, road };
      tuneEngine();
      motor.start();
      low.start();
      road.start();
      glide(out.gain, 1, .025);
    }

    function stopEngine() {
      if (!engine) return;
      const { out, motor, low, road } = engine;
      engine = null;
      glide(out.gain, 0, .009);
      const stop = ctx.currentTime + .055;
      road.onended = () => out.disconnect();
      for (const source of [motor, low, road]) source.stop(stop);
    }

    function unlock() {
      // A fresh gesture can resume audio after the browser or device interrupted it.
      try {
        if (!ctx) {
          const Audio = window.AudioContext || window.webkitAudioContext;
          if (!Audio) return;
          ctx = new Audio();
          mix = gain(ctx.destination, .72);
          const imaginary = Float32Array.of(0, .8, .34, .41, .19, .23, .11, .12, .05);
          exhaustWave = ctx.createPeriodicWave(new Float32Array(imaginary.length), imaginary);
          noise = ctx.createBuffer(1, Math.round(ctx.sampleRate * 1.35), ctx.sampleRate);
          const samples = noise.getChannelData(0);
          for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
          ctx.onstatechange = startEngine;
        }
        if (ctx.state === 'running') startEngine();
        else if (ctx.state !== 'closed') ctx.resume().then(startEngine).catch(() => {});
      } catch {
        // A disabled audio device still allows the race to run.
      }
    }

    function update(state, input) {
      speed = Math.round(state.speed * 10) / 10;
      const braking = input.down && !state.reversing;
      const onThrottle = input.up || (state.reversing && input.down);
      throttle = braking ? 0 : state.boost > 0 ? 1 : onThrottle ? .85 : .22;
      skid = Math.max(state.slip > 0 ? .9 : 0, braking ? Math.min(1, speed / 60) : 0,
        Math.abs(state.turnAmount) * Math.max(0, speed - 32) / 95);
      gravel = Math.abs(state.x) > 1.42 ? 1 : 0;
      tuneEngine();
    }

    function burst(type, from, to, duration, volume, delay = 0, attack = .009) {
      const start = ctx.currentTime + delay;
      const end = start + duration;
      const envelope = gain(mix);
      const source = type === 'noise' ? noiseSource() : ctx.createOscillator();
      let pitch;
      if (type === 'noise') {
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.Q.value = .85;
        source.connect(filter);
        filter.connect(envelope);
        pitch = filter.frequency;
      } else {
        source.type = type;
        source.connect(envelope);
        pitch = source.frequency;
      }
      pitch.setValueAtTime(from, start);
      pitch.exponentialRampToValueAtTime(to, end);
      envelope.gain.setValueAtTime(0, start);
      envelope.gain.linearRampToValueAtTime(volume, start + attack);
      envelope.gain.exponentialRampToValueAtTime(.0001, end);
      const voice = { source, envelope };
      effects.add(voice);
      source.onended = () => {
        source.disconnect();
        envelope.disconnect();
        effects.delete(voice);
      };
      if (type === 'noise') source.start(start, Math.random() * noise.duration);
      else source.start(start);
      source.stop(end + .005);
    }

    function stopEffects() {
      for (const { source, envelope } of effects) {
        const now = ctx.currentTime;
        const level = envelope.gain.value;
        envelope.gain.cancelScheduledValues(now);
        envelope.gain.setValueAtTime(level, now);
        envelope.gain.linearRampToValueAtTime(0, now + .012);
        source.stop(now + .015);
      }
      effects.clear();
    }

    function play(cue) {
      if (!ctx || ctx.state !== 'running' || muted || phase !== 'running') return;
      switch (cue) {
        case 'boost':
          burst('noise', 390, 2600, .49, .31, 0, .10);
          burst('triangle', 150, 490, .31, .10, .015, .04);
          break;
        case 'oil':
          burst('noise', 1870, 680, .32, .26);
          burst('triangle', 820, 355, .22, .047);
          break;
        case 'cone':
          burst('triangle', 320, 95, .105, .23);
          burst('noise', 1850, 850, .09, .20);
          break;
        case 'crate':
          burst('triangle', 189, 79, .15, .31, 0, .003);
          burst('noise', 1490, 580, .12, .31);
          break;
        case 'barrier':
        case 'traffic':
        case 'shoulder':
          burst('sine', cue === 'barrier' ? 122 : 89, 43, .23, .48, 0, .004);
          burst('noise', cue === 'shoulder' ? 920 : 2250, 320,
            cue === 'traffic' ? .38 : .23, .44, 0, .004);
          break;
        case 'overtake':
          burst('noise', 900, 280, .28, .18, 0, .065);
          burst('triangle', 165, 75, .26, .09, 0, .055);
          break;
        case 'checkpoint':
          burst('sine', 740, 740, .12, .20);
          burst('sine', 988, 988, .21, .22, .10);
          break;
      }
    }

    function setMuted(value) {
      muted = Boolean(value);
      if (muted) {
        stopEngine();
        stopEffects();
      } else startEngine();
    }

    function setPhase(next) {
      if (phase === next) return;
      const freshRace = next === 'running' && phase !== 'paused';
      phase = next;
      stopEffects();
      if (freshRace) {
        speed = throttle = skid = gravel = gear = 0;
      }
      if (phase === 'running') startEngine();
      else stopEngine();
      if (phase === 'finished' && ctx?.state === 'running' && !muted) {
        [523, 659, 784, 1047].forEach((note, i) =>
          burst('triangle', note, note, i === 3 ? .42 : .16, .21, i * .105));
      }
    }

    return Object.freeze({ unlock, setMuted, setPhase, update, play });
  }

  window.RaceAudio = Object.freeze({ create });
})();
