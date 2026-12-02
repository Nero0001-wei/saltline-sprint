(() => {
  'use strict';

  const length = 3200;
  const pixelsPerMetre = 1.52;
  const laneWidth = 48;
  const sectors = [
    { start: 0, name: '盐湾渔港' },
    { start: 500, name: '海堤施工段' },
    { start: 1050, name: '跨海大桥' },
    { start: 1650, name: '港城街道' },
    { start: 2350, name: '灯塔岬角' }
  ];

  function sectorAt(s) {
    for (let i = sectors.length - 1; i > 0; i--) {
      if (s >= sectors[i].start) return sectors[i];
    }
    return sectors[0];
  }
  const bends = [
    { start: 35, end: 165, from: 0, to: 49 },
    { start: 225, end: 425, from: 49, to: -41 },
    { start: 486, end: 646, from: -41, to: 18 },
    { start: 702, end: 879, from: 18, to: -47 },
    { start: 945, end: 1090, from: -47, to: 0 },
    // The bridge's main span is straight, with a shallow right turn at its city end.
    { start: 1495, end: 1640, from: 0, to: 26 },
    { start: 1686, end: 1816, from: 26, to: -33 },
    { start: 1872, end: 2028, from: -33, to: 50 },
    { start: 2100, end: 2268, from: 50, to: -36 },
    { start: 2378, end: 2570, from: -36, to: 30 },
    { start: 2660, end: 2840, from: 30, to: -40 },
    { start: 2925, end: 3090, from: -40, to: 0 }
  ];
  const rad = Math.PI / 180;

  function heading(s) {
    for (const bend of bends) {
      if (s < bend.start) return bend.from * rad;
      if (s <= bend.end) {
        const t = (s - bend.start) / (bend.end - bend.start);
        return (bend.from + (bend.to - bend.from) * t * t * (3 - 2 * t)) * rad;
      }
    }
    return bends[bends.length - 1].to * rad;
  }

  function curvature(s) {
    const bend = bends.find(b => s > b.start && s < b.end);
    if (!bend) return 0;
    const span = bend.end - bend.start;
    const t = (s - bend.start) / span;
    return (bend.to - bend.from) * rad * 6 * t * (1 - t) / span;
  }

  // Integrate unit tangents at one-metre intervals to parameterize by distance travelled.
  const east = new Float64Array(length + 1);
  const south = new Float64Array(length + 1);
  for (let s = 1; s <= length; s++) {
    const bearing = heading(s - 0.5);
    east[s] = east[s - 1] + Math.sin(bearing) * pixelsPerMetre;
    south[s] = south[s - 1] - Math.cos(bearing) * pixelsPerMetre;
  }

  function point(s, lane = 0) {
    const station = Math.max(0, Math.min(length, Math.floor(s)));
    const bearing = heading(s);
    const along = (s - station) * pixelsPerMetre;
    const side = lane * laneWidth;
    return {
      x: east[station] + along * Math.sin(bearing) + side * Math.cos(bearing),
      y: south[station] - along * Math.cos(bearing) + side * Math.sin(bearing),
      heading: bearing
    };
  }

  window.RaceTrack = Object.freeze({ length, pixelsPerMetre, laneWidth, sectors, sectorAt, point, heading, curvature });
})();
