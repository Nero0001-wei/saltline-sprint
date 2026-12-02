(() => {
  'use strict';

  const courseLength = RaceTrack.length;
  const tick = 1 / 120;
  const topSpeed = 75;
  const boostSpeed = 91;
  const cruiseSpeed = 43;
  const metresPerLane = RaceTrack.laneWidth / RaceTrack.pixelsPerMetre;
  const shoulderEdge = 1.65;
  const contacts = {
    cyan:    { width: 0.39, depth: 15 },
    pink:    { width: 0.39, depth: 15 },
    van:     { width: 0.42, depth: 16 },
    crate:   { width: 0.46, depth: 11 },
    barrier: { width: 0.48, depth: 10 },
    cone:    { width: 0.32, depth: 9 },
    oil:     { width: 0.50, depth: 10 },
    boost:   { width: 0.49, depth: 9 }
  };

  // Leave the bridge span clear for overtaking. The delivery crates return
  // in town; on the cape, pairs of boost pads reward holding a clean line.
  const roadBook = [
    [82, 0, 'boost'], [176, -1, 'crate'], [242, 1, 'boost'],
    [322, 0, 'crate'], [410, -1, 'oil'], [423, 1, 'boost'],

    [549, 1, 'cone'], [575, 1, 'barrier'], [599, 1, 'cone'], [627, -1, 'boost'],
    [721, -1, 'cone'], [748, -1, 'barrier'], [773, -1, 'cone'], [805, 1, 'boost'],
    [901, 0, 'barrier'], [930, 0, 'cone'], [993, -1, 'oil'],

    [1122, -1, 'boost'], [1250, -1, 'boost'], [1410, 1, 'boost'],
    [1490, 0, 'oil'], [1500, 1, 'boost'],

    [1708, 1, 'cone'], [1734, 1, 'crate'], [1810, 0, 'boost'],
    [1920, -1, 'crate'], [1950, -1, 'cone'], [2040, 1, 'boost'],
    [2174, 0, 'oil'], [2265, 0, 'crate'], [2296, -1, 'boost'],

    [2420, 1, 'boost'], [2516, 0, 'oil'], [2524, 1, 'boost'],
    [2660, -1, 'cone'], [2730, -1, 'boost'], [2830, 0, 'oil'],
    [2850, -1, 'boost'], [3015, 0, 'boost'], [3110, 0, 'boost']
  ];

  // Faster traffic starts farther up the road, so these gaps can only grow.
  const trafficPlan = [
    [92, -1, 14.8, 'van'], [194, 1, 15.3, 'cyan'],
    [312, 0, 16.2, 'pink'], [404, -1, 16.2, 'van'],
    [500, 1, 16.8, 'pink'], [632, 0, 17.4, 'cyan'],
    [703, -1, 17.4, 'van'], [834, 1, 18.0, 'cyan'],
    [944, -1, 18.5, 'pink'], [1015, 0, 18.5, 'van'],
    [1120, 1, 19.0, 'cyan'], [1192, -1, 19.2, 'van'],
    [1327, 0, 19.5, 'pink'], [1454, 1, 20.0, 'van'],
    [1560, -1, 20.4, 'cyan'], [1705, 0, 20.8, 'pink']
  ];

  function createRival(kind, lane, pace, acceleration) {
    return {
      id: kind, kind, active: true, s: 0, speed: 0, angle: 0, x: lane, vx: 0,
      homeLane: lane, targetLane: lane, pace, acceleration, decisionIn: 0,
      boost: 0, lastPad: null, wait: 0, finishTime: null
    };
  }

  function create(seed = 1976) {
    const orientation = (seed & 1) === 0 ? 1 : -1;
    const objects = roadBook.map(([s, lane, kind], index) => ({
      id: 'road-' + index, x: lane * orientation, s, kind, active: true, touched: false
    }));
    trafficPlan.forEach(([s, lane, speed, kind], index) => {
      const baseLane = lane * orientation;
      const detours = roadBook.filter(([, atLane, prop]) =>
        atLane === lane && (prop === 'barrier' || prop === 'cone' || prop === 'crate')
      ).map(([distance]) => distance);
      const car = {
        id: 'car-' + index, x: baseLane, lane: baseLane, angle: 0, detours, s, speed, kind,
        active: true, touched: false, overtaken: false, cruise: speed, wait: 0
      };
      moveTraffic(car, 0);
      objects.push(car);
    });
    return {
      length: courseLength, s: 0, x: 0, speed: 0, vx: 0, angle: 0, time: 0,
      worldX: 0, worldY: 0, heading: RaceTrack.heading(0), travelHeading: RaceTrack.heading(0),
      turnAmount: 0, blocked: '', recovery: false, reversing: false, impactSpeed: 0, contactBodies: new Set(),
      finished: false, boost: 0, slip: 0, cooldown: 0, event: '', eventTimer: 0,
      passed: 0, hits: 0, boosts: 0, carry: 0, splitTimes: [], events: [], objects,
      position: 1, finishPosition: null,
      rivals: [createRival('rivalRed', -1, 75, 27), createRival('rivalBlue', 1, 72, 25)]
    };
  }

  function message(state, label) {
    state.event = label;
    state.eventTimer = 1.35;
  }

  function approach(value, target, rate, dt) {
    const change = Math.min(Math.abs(target - value), rate * dt);
    return value + Math.sign(target - value) * change;
  }

  // Rounded footprints are measured in the same world units as the sprites.
  // Sweep their constituent circles to find the first surface hit, including
  // during a turn or a moving car's lane change.
  const carHull = { radius: 8.9, forward: [-7.5, 0, 7.5] };
  const hulls = {
    player: { radius: 9, forward: [-8, 0, 8] },
    cyan: carHull, pink: carHull, rivalRed: carHull, rivalBlue: carHull,
    van: { radius: 9.1, forward: [-7.5, 0, 7.5] },
    crate: { radius: 6.5, side: [-4, 0, 4] },
    barrier: { radius: 1.8, side: [-8.5, -4.2, 0, 4.2, 8.5] },
    cone: { radius: 4, side: [0] }
  };

  function footprint(kind, x, y, heading) {
    const shape = hulls[kind];
    const a = shape.forward ? heading : heading + Math.PI / 2;
    const dx = Math.sin(a), dy = -Math.cos(a);
    return { radius: shape.radius, points: (shape.forward || shape.side).map(
      offset => ({ x: x + dx * offset, y: y + dy * offset })) };
  }

  function bodyFootprint(body) {
    const p = RaceTrack.point(body.s, body.x);
    return footprint(body.kind, p.x, p.y, p.heading + (body.angle || 0));
  }

  function playerFootprint(state) {
    return footprint('player', state.worldX, state.worldY, state.heading);
  }

  function nearContact(a, b) {
    const limit = (a.radius + b.radius + 1) ** 2;
    return a.points.some(p => b.points.some(q => (p.x-q.x)**2 + (p.y-q.y)**2 < limit));
  }

  function hitFraction(from, to, other) {
    const radius = from.radius + other.radius;
    let first = 1;
    for (let i = 0; i < from.points.length; i++) {
      const p = from.points[i], q = to.points[i];
      const dx = q.x - p.x, dy = q.y - p.y;
      const length2 = dx * dx + dy * dy;
      if (length2 < 1e-16) continue;
      for (const c of other.points) {
        const x = p.x - c.x, y = p.y - c.y;
        const dot = x * dx + y * dy;
        if (dot >= 0) continue;
        const clearance = x * x + y * y - radius * radius;
        if (clearance <= 0) return 0;
        const disc = dot * dot - length2 * clearance;
        if (disc <= 0) continue;
        first = Math.min(first, clearance / (-dot + Math.sqrt(disc)));
      }
    }
    return first;
  }

  function firstSolid(state, field, from, to) {
    let solid = null, travel = 1;
    for (const body of field) {
      if (!hulls[body.kind] || body.active === false || Math.abs(body.s - state.s) > 65) continue;
      const t = hitFraction(from, to, bodyFootprint(body));
      if (t < travel) { travel = t; solid = body; }
    }
    return { body: solid, travel };
  }

  function relativeSpeed(state, body) {
    const playerSpeed = state.reversing ? -state.speed : state.speed;
    if (!body.speed) return state.speed;
    const angle = RaceTrack.heading(body.s) + (body.angle || 0) - state.travelHeading;
    return Math.hypot(playerSpeed - body.speed * Math.cos(angle), body.speed * Math.sin(angle));
  }

  const impactLabels = { cone: '撞到路锥', barrier: '撞到路障', crate: '撞到货箱',
    rivalRed: '撞到对手', rivalBlue: '撞到对手', shoulder: '撞到护栏', start: '起点边界' };

  function stopAtImpact(state, body, speed) {
    state.speed = state.vx = state.boost = state.slip = 0;
    state.recovery = true;
    state.reversing = false;
    state.travelHeading = state.heading;
    if (state.contactBodies.has(body)) return;
    state.contactBodies.add(body);
    state.hits++;
    state.cooldown = .50;
    state.impactSpeed = Math.max(state.impactSpeed, speed, 1);
    const kind = typeof body === 'string' ? body : body.kind;
    if (body.cruise || body.pace) {
      body.speed = 0;
      body.wait = .50;
    }
    state.events.push(kind === 'start' || kind === 'shoulder' ? 'shoulder' :
      body.cruise || body.pace ? 'traffic' : kind);
    message(state, (impactLabels[kind] || '撞到车辆') + ' · 倒车或转向脱困');
  }

  function crossSurface(state, object) {
    object.touched = true;
    state.events.push(object.kind);
    if (object.kind === 'boost') {
      object.active = false;
      state.boosts++;
      state.boost = 2.1;
      state.speed = Math.min(boostSpeed, Math.max(51, state.speed + 13));
      message(state, '加速带');
    } else {
      state.slip = 1.35;
      state.travelHeading += (state.x > 0 ? -1 : 1) * 0.24;
      state.speed *= 0.92;
      message(state, '油渍 · 抓地力下降');
    }
  }

  // Project a proposed world position onto the local section of the course.
  // A tick moves less than one metre, so the previous station is a close initial guess.
  function locate(worldX, worldY, station) {
    let s = station;
    let lane = 0;
    for (let i = 0; i < 4; i++) {
      const p = RaceTrack.point(s);
      const sin = Math.sin(p.heading), cos = Math.cos(p.heading);
      const dx = worldX - p.x, dy = worldY - p.y;
      const outward = dx * cos + dy * sin;
      const forward = dx * sin - dy * cos;
      lane = outward / RaceTrack.laneWidth;
      if (Math.abs(forward) < 0.00001) break;
      const arcScale = RaceTrack.pixelsPerMetre - outward * RaceTrack.curvature(s);
      s += forward / Math.max(0.45, arcScale);
    }
    return { s, lane };
  }

  function signedAngle(angle) {
    return Math.atan2(Math.sin(angle), Math.cos(angle));
  }

  function drive(state, input, dt, field) {
    let oldHeading = state.heading;
    const brake = Boolean(input.down);
    const accelerating = state.boost > 0 || Boolean(input.up);
    const roadSpeed = state.boost > 0 ? boostSpeed : accelerating ? topSpeed : cruiseSpeed;
    if (state.reversing && !brake) {
      state.speed = 0;
      state.reversing = false;
    }
    if (state.recovery && brake && state.speed === 0) state.reversing = true;
    const holding = state.cooldown > 0 || (state.recovery && !input.up && !state.reversing);
    const desiredSpeed = holding ? 0 : state.reversing ? 8 : brake ? 0 : Math.abs(state.x) > 1.42 ? Math.min(roadSpeed, 38) : roadSpeed;
    const rate = state.reversing ? 12 : brake ? 43 : state.boost > 0 ? 34 : state.speed > desiredSpeed ? 10 : accelerating ? 24 : 14;
    state.speed = approach(state.speed, desiredSpeed, rate, dt);

    const steer = Number(Boolean(input.right)) - Number(Boolean(input.left));
    state.turnAmount = steer ? approach(state.turnAmount, steer, 8.6, dt) : 0;
    const turnAuthority = state.blocked || state.recovery ? 1 : Math.min(1, state.speed / 8);
    const yawRate = state.slip > 0 ? 1.03 : 1.62;
    const direction = state.reversing ? -1 : 1;
    state.heading += direction * state.turnAmount * turnAuthority * yawRate * dt;
    if (state.recovery && steer) {
      // Let the driver turn away even while holding the accelerator against a
      // bumper. Test the pivot independently so rejected travel cannot undo it.
      const from = footprint('player', state.worldX, state.worldY, oldHeading);
      const to = playerFootprint(state);
      const pivot = firstSolid(state, field, from, to);
      state.heading = oldHeading + (state.heading - oldHeading) * pivot.travel;
      oldHeading = state.heading;
    }
    state.angle = signedAngle(state.heading - RaceTrack.heading(state.s));
    if (state.slip > 0) {
      const correction = signedAngle(state.heading - state.travelHeading);
      state.travelHeading += correction * (1 - Math.exp(-1.7 * dt));
    } else {
      state.travelHeading = state.heading;
    }

    // Once the nose meets a barrier, steering away is required to leave it.
    // Sliding along the barrier would let an unattended car negotiate the bend.
    if (state.blocked) {
      const side = Math.sign(state.x);
      const canRejoin = state.blocked === 'start'
        ? direction * Math.cos(state.angle) > 0.05
        : direction * side * Math.sin(state.angle) < -0.05;
      if (!canRejoin) {
        state.speed = 0;
        state.vx = 0;
        state.eventTimer = 1.35;
        return dt;
      }
      state.blocked = '';
      state.travelHeading = state.heading;
    }

    const dist = direction * state.speed * dt * RaceTrack.pixelsPerMetre;
    const dx = Math.sin(state.travelHeading) * dist;
    const dy = -Math.cos(state.travelHeading) * dist;
    const next = locate(state.worldX + dx, state.worldY + dy, state.s);
    // Narrow the run-off area before the flag so the finish crosses the asphalt.
    const taper = Math.max(0, Math.min(1, (next.s - (courseLength - 95)) / 60));
    // Ease the shoulder in before the deck. This leaves room for the whole
    // car, even sideways, between the railings.
    const bridgeStart = RaceTrack.sectors[2].start, bridgeEnd = RaceTrack.sectors[3].start;
    const onDeck = Math.max(0, Math.min(1, (next.s - bridgeStart + 40) / 40, (bridgeEnd + 40 - next.s) / 40));
    const edge = shoulderEdge - Math.max(0.11 * onDeck, 0.25 * taper);
    if (Math.abs(next.lane) > edge || next.s < -0.0001) {
      state.blocked = next.s < 0 ? 'start' : 'shoulder';
      stopAtImpact(state, state.blocked, state.speed);
      return dt;
    }

    const from = footprint('player', state.worldX, state.worldY, oldHeading);
    const to = footprint('player', state.worldX + dx, state.worldY + dy, state.heading);
    const fraction = next.s > courseLength ? (courseLength - state.s) / (next.s - state.s) : 1;
    const contact = firstSolid(state, field, from, to);
    const solid = contact.body;
    if (solid && contact.travel < fraction) {
      // Leave a sub-pixel gap so resting contact is stable across repeated inputs.
      const travel = Math.max(0, contact.travel - .0001);
      state.worldX += dx * travel;
      state.worldY += dy * travel;
      state.heading = oldHeading + (state.heading - oldHeading) * travel;
      const stopped = locate(state.worldX, state.worldY, state.s);
      state.s = Math.max(0, stopped.s);
      state.x = stopped.lane;
      state.angle = signedAngle(state.heading - RaceTrack.heading(state.s));
      stopAtImpact(state, solid, relativeSpeed(state, solid));
      return dt;
    }
    if (state.recovery && !state.reversing && state.speed > 4 && !state.contactBodies.size) state.recovery = false;

    state.worldX += dx * fraction;
    state.worldY += dy * fraction;
    state.vx = (next.lane - state.x) / dt;
    state.x += (next.lane - state.x) * fraction;
    state.s = Math.max(0, Math.min(courseLength, next.s));
    state.angle = signedAngle(state.heading - RaceTrack.heading(state.s));
    return dt * fraction;
  }

  function moveTraffic(car, dt) {
    car.speed = approach(car.speed, car.cruise, 8, dt);
    car.s += car.speed * dt;
    // Ease just beyond the obstacle, then settle back into the original lane.
    let ahead = Infinity;
    for (const station of car.detours) {
      if (Math.abs(station - car.s) < Math.abs(ahead)) ahead = station - car.s;
    }
    if (Math.abs(ahead) >= 54) {
      car.x = car.lane;
      car.angle = 0;
      return;
    }
    const side = car.lane > 0 ? -1 : 1;
    const t = Math.min(1, (54 - Math.abs(ahead)) / 38);
    car.x = car.lane + side * 0.56 * t * t * (3 - 2 * t);
    car.angle = side * Math.sign(ahead) * t * (1 - t) * 0.95;
  }

  function chooseLane(car, nearby, bend) {
    const inside = Math.abs(bend) > .004 ? Math.sign(bend) : car.homeLane;
    let bestCost = Infinity;
    let bestLane = car.targetLane;
    for (const lane of [-1, 0, 1]) {
      // Retaining a passing line matters more than a marginally shorter bend.
      let cost = .40 * Math.abs(lane - car.targetLane) + .20 * Math.abs(lane - car.x)
        + .23 * Math.abs(lane - car.homeLane) + .13 * Math.abs(lane - inside);
      for (const body of nearby) {
        const ahead = body.s - car.s;
        if (body.kind === 'boost') {
          if (ahead > 5 && ahead < 85 && Math.abs(lane - body.x) < .5) cost -= .38;
          continue;
        }
        // A distant car doing the same speed is safe to follow. A very close
        // car, even in the blind spot, makes a lane change expensive.
        const closing = Math.max(0, car.speed - (body.speed || 0));
        const timeToPass = Math.max(0, ahead - 16) / Math.max(5, closing);
        const passX = approach(car.x, lane, 1.2, timeToPass);
        const range = 27 + closing * 1.40;
        const urgency = Math.max(0, 1 - Math.max(0, Math.abs(ahead) - 14) / range);
        const crossesBody = (lane - body.x) * (car.x - body.x) < 0 && Math.abs(car.x - body.x) > .15;
        if (crossesBody && (Math.abs(passX - body.x) < .55 || Math.abs(ahead) < 23)) cost += 7 * urgency;
        const lateral = Math.abs(lane - body.x);
        if (lateral >= .82) continue;
        cost += (body.kind === 'oil' ? 3 : 8) * urgency * Math.min(1, (.82 - lateral) * 3);
      }
      if (cost < bestCost) { bestCost = cost; bestLane = lane; }
    }
    car.targetLane = bestLane;
  }

  function moveRival(car, field, startTime, dt) {
    if (!car.active) return;
    if (car.finishTime !== null) {
      car.s += car.speed * dt;
      if (car.s > courseLength + 100) car.active = false;
      return;
    }
    const nearby = field.filter(body => body !== car && body.active !== false &&
      body.finishTime == null && body.s > car.s - 17 && body.s < car.s + 152);
    const bend = RaceTrack.curvature(car.s);
    const upcomingBend = RaceTrack.curvature(car.s + 24 + car.speed * .20);
    car.decisionIn -= dt;
    if (car.decisionIn <= 0) {
      chooseLane(car, nearby, upcomingBend);
      car.decisionIn = .15;
    }

    car.boost = Math.max(0, car.boost - dt);
    const cornerLoad = Math.min(.16, 8 * Math.max(Math.abs(bend), Math.abs(upcomingBend)));
    let desiredSpeed = (car.pace + (car.boost > 0 ? 11 : 0)) * (1 - cornerLoad);
    // S is distance along the centre stripe. The outside line covers more
    // metres than the inside line for the same change in S.
    const arcScale = Math.max(.52, 1 - car.x * metresPerLane * bend);
    const maxLateral = Math.min(1.50, .28 + car.speed * .021);
    const wantedVx = Math.max(-maxLateral, Math.min(maxLateral, (car.targetLane - car.x) * 3.6));
    car.vx = approach(car.vx, wantedVx, 4.7, dt);
    let x = car.x + car.vx * dt;
    for (const body of nearby) {
      if (body.kind === 'boost' || body.kind === 'oil' || Math.abs(body.s - car.s) > 15) continue;
      const gap = Math.abs(x - body.x);
      if (gap < .46 && gap < Math.abs(car.x - body.x)) { x = car.x; break; }
    }
    car.vx = (x - car.x) / dt;
    car.x = x;

    let freeDistance = Infinity;
    for (const body of nearby) {
      if (Math.abs(car.x - body.x) > .49) continue;
      const ahead = body.s - car.s;
      if (body.kind === 'boost') {
        if (Math.abs(ahead) <= 8 && body.id !== car.lastPad) {
          car.boost = 1.6;
          car.lastPad = body.id;
        }
      } else if (body.kind !== 'oil' && ahead > 0) {
        const gap = Math.max(0, ahead - Math.max(15, contacts[body.kind]?.depth || 0));
        desiredSpeed = Math.min(desiredSpeed, (body.speed || 0) + gap * 1.8);
        freeDistance = Math.min(freeDistance, gap);
      }
    }
    car.speed = approach(car.speed, desiredSpeed, desiredSpeed < car.speed ? 51 : car.acceleration, dt);
    // Use forward speed after accounting for the distance driven sideways.
    const lateralSpeed = car.vx * metresPerLane;
    const forward = Math.sqrt(Math.max(0, car.speed * car.speed - lateralSpeed * lateralSpeed));
    car.angle = Math.atan2(lateralSpeed, Math.max(8, forward));
    const distance = Math.min(freeDistance, forward * dt / arcScale);
    if (car.s + distance >= courseLength) {
      car.finishTime = startTime + dt * (courseLength - car.s) / distance;
    }
    car.s += distance;
  }

  function moveVehicle(state, car, field, dt) {
    if (car.wait > 0) {
      car.wait = Math.max(0, car.wait - dt);
      return;
    }
    const close = Math.abs(car.s - state.s) < 65;
    const from = close && bodyFootprint(car);
    const s = car.s, x = car.x, angle = car.angle;
    if (car.cruise) moveTraffic(car, dt);
    else moveRival(car, field, state.time - dt, dt);
    if (!close) return;
    const t = hitFraction(from, bodyFootprint(car), playerFootprint(state));
    if (t >= 1) return;
    const speedAtImpact = relativeSpeed(state, car);
    const safe = Math.max(0, t - .0001);
    car.s = s + (car.s - s) * safe;
    car.x = x + (car.x - x) * safe;
    car.angle = angle + (car.angle - angle) * safe;
    if (car.finishTime != null && car.s < courseLength) car.finishTime = null;
    stopAtImpact(state, car, speedAtImpact);
    car.speed = 0;
  }

  function raceRivals(state, field, dt) {
    let ahead = 0;
    for (const rival of state.rivals) {
      if (rival.active) moveVehicle(state, rival, field, dt);
      const leadsPlayer = state.s < courseLength ? rival.s > state.s
        : rival.finishTime !== null && rival.finishTime < state.time;
      if (leadsPlayer) ahead++;
    }
    state.position = 1 + ahead;
  }

  function advance(state, input, field) {
    state.boost = Math.max(0, state.boost - tick);
    state.slip = Math.max(0, state.slip - tick);
    state.cooldown = Math.max(0, state.cooldown - tick);
    state.eventTimer = Math.max(0, state.eventTimer - tick);
    if (state.eventTimer === 0) state.event = '';
    for (const body of state.contactBodies) {
      const separated = typeof body === 'string' ? body !== state.blocked :
        !body.active || Math.abs(body.s - state.s) > 65 || !nearContact(playerFootprint(state), bodyFootprint(body));
      if (separated) state.contactBodies.delete(body);
    }
    const before = state.s;
    const dt = drive(state, input, tick, field);
    state.time += dt;
    const nextSector = RaceTrack.sectors[state.splitTimes.length + 1];
    const line = nextSector ? nextSector.start : courseLength;
    if (before < line && state.s >= line) {
      const overshoot = (state.s - line) / (state.s - before);
      state.splitTimes.push(state.time - dt * overshoot);
      if (nextSector) state.events.push('checkpoint');
    }

    for (const object of state.objects) {
      if (!object.active) continue;
      if (object.cruise) {
        moveVehicle(state, object, field, dt);
        if (object.s > state.length + 45) object.active = false;
        if (!object.overtaken && object.s < state.s - contacts[object.kind].depth) {
          object.overtaken = true;
          state.passed++;
          state.events.push('overtake');
        }
      }
      const contact = contacts[object.kind];
      if ((object.kind === 'boost' || object.kind === 'oil') && !state.recovery &&
          Math.abs(state.x) <= 1.5 && !object.touched &&
          Math.abs(state.s - object.s) <= contact.depth &&
          Math.abs(state.x - object.x) <= contact.width) crossSurface(state, object);
    }
    raceRivals(state, field, dt);
    if (state.s >= state.length) {
      state.finished = true;
      state.finishPosition = state.position;
    }
  }

  function step(state, dt, input = {}) {
    state.events.length = 0;
    state.impactSpeed = 0;
    if (state.finished || !Number.isFinite(dt) || dt <= 0) return state;
    state.carry += dt;
    const field = state.objects.concat(state.rivals, state);
    while (state.carry + 1e-10 >= tick && !state.finished) {
      state.carry -= tick;
      advance(state, input, field);
    }
    return state;
  }

  window.RaceSim = { create, step, topSpeed, boostSpeed };
})();
