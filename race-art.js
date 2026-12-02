// Horizontal cross-sections, measured in pixels. Forward is negative local Y.
(() => {
  'use strict';

  const schemes = {
    player: { shadow: '#783b2c', body: '#d56a31', mid: '#ef8937', top: '#ffac46', rim: '#ffda72', stripe: '#fff0ad' },
    apex:   { shadow: '#782431', body: '#ba352f', mid: '#e54d36', top: '#fa6549', rim: '#ff9e70', stripe: '#ffd4a1' },
    gt:     { shadow: '#143a38', body: '#205549', mid: '#328065', top: '#529779', rim: '#9dc2a2', stripe: '#efd7a0' },
    pulse:  { shadow: '#31395e', body: '#677b9e', mid: '#99becb', top: '#ccedf0', rim: '#e7ffff', stripe: '#60f4ed' },
    rivalRed: { shadow: '#702335', body: '#b92d43', mid: '#df3c4b', top: '#fb5454', rim: '#ff9e7b', stripe: '#fff0d0' },
    rivalBlue: { shadow: '#202f62', body: '#304a99', mid: '#4268c4', top: '#518bea', rim: '#9dc6ff', stripe: '#ffe17d' },
    cyan:   { shadow: '#215369', body: '#258c9a', mid: '#39aeb4', top: '#70d5cd', rim: '#b5eee0', stripe: '#174958' },
    pink:   { shadow: '#733e52', body: '#b15d74', mid: '#db8090', top: '#ed9ca8', rim: '#ffd4cc', stripe: '#813f56' },
    van:    { shadow: '#515f67', body: '#859797', mid: '#abbab2', top: '#d2d5bd', rim: '#f2ead0', stripe: '#6c8d8d' }
  };
  const rubber = '#394047';
  const glass = '#314858';
  const reflection = '#739395';
  const cars = new Map();
  const chaseSprites = new Map();
  const props = new Map();

  // At each longitudinal station, specify the half-width and centre deck
  // height. The raised arches and glasshouse are stacked onto this body.
  const sports = {
    apex: {
      body: [[-17,3.2,2.8],[-15,7.4,3.8],[-11,9.1,4.8],[-5,8.5,5.3],[2,8.0,5.4],[9,9.7,6.0],[14,9.25,5.8],[16.5,8.15,5.1]],
      axles: [-10.55,10.1], canopy: { base: 5.1, roof: 9.0, front: -11.1, rear: 6.5, topFront: -4.4, topRear: 1.2, width: 7.1, crown: 5.4 }
    },
    gt: {
      body: [[-17.2,4.4,3.5],[-15.2,7.7,4.9],[-10,9.1,5.9],[-5.8,8.25,5.9],[0,7.9,5.4],[6.8,8.65,5.8],[10.1,9.2,6.1],[14.3,8.35,5.8],[16.4,6.95,5.2]],
      axles: [-10.85,9.4], canopy: { base: 5.2, roof: 10.5, front: -5.7, rear: 13.3, topFront: -.5, topRear: 5.8, width: 7.4, crown: 5.65 }
    },
    pulse: {
      body: [[-16.4,5.8,3.2],[-14.5,8.2,4.1],[-10.4,9.35,4.9],[-6,8.75,5.3],[.8,8.05,5.4],[6.8,9.0,5.8],[10.2,9.65,6.1],[13.5,9.45,5.9],[14.8,8.7,5.8]],
      axles: [-10.0,9.1], canopy: { base: 5.1, roof: 9.6, front: -12.0, rear: 11.25, topFront: -3.5, topRear: 4.6, width: 7.75, crown: 5.0 }
    }
  };

  function tile(width, height, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    paint(canvas.getContext('2d'));
    return canvas;
  }

  function pixelTile(width, height, sample) {
    return tile(width, height, context => {
      const cx = Math.floor(width / 2);
      const cy = Math.floor(height / 2);
      for (let row = 0; row < height; row++) {
        for (let column = 0; column < width; column++) {
          const ink = sample(column - cx, row - cy);
          if (ink) {
            context.fillStyle = ink;
            context.fillRect(column, row, 1, 1);
          }
        }
      }
    });
  }

  // One original car unit now holds three texels along each axis. Coordinates are
  // sampled at texel centers so chamfers, glass seals and wheel wells survive rotation.
  const texelsPerUnit = 3;
  const sliceWidth = 61, sliceLength = 105;
  const rgbaByColor = new Map();

  function ink32(color) {
    let value = rgbaByColor.get(color);
    if (value === undefined) {
      const rgb = Number.parseInt(color.slice(1), 16);
      value = (0xff000000 | ((rgb & 255) << 16) | (rgb & 0xff00) | (rgb >>> 16)) >>> 0;
      rgbaByColor.set(color, value);
    }
    return value;
  }

  function tyre(ax, dy, z) {
    const dz = z - 3.12;
    const r2 = dy * dy + dz * dz;
    if (ax < 6.85 || ax > 9.16 || r2 > 9.72) return null;
    if (ax < 8.73) return r2 > 8.6 ? '#31363a' : '#20252b';
    if (r2 > 7.2) return '#25292f';
    if (r2 > 4.9) return '#384149';
    if (r2 > 3.85) return '#bfccc5';
    if (r2 < 0.48) return '#d2d3be';
    const spoke = Math.cos(Math.atan2(dz, dy) * 5 + 0.45);
    return spoke > 0.42 ? '#899e9f' : '#364450';
  }

  function glassInk(x, z) {
    const band = x + (z - 8) * 0.95;
    if (band > -4.4 && band < -3.8) return '#8faaa8';
    if (band > -3.8 && band < -2.05) return '#617e87';
    if (band > 3.9 && band < 4.45) return '#69838a';
    return z > 9.4 ? '#466774' : glass;
  }

  function stripe(x, kind, p) {
    if (kind === 'player' && ((x > -3.4 && x < -1.55) || (x > -1.22 && x < -0.82))) return p.stripe;
    if (kind === 'cyan' && Math.abs(x) < 0.62) return p.stripe;
    if (kind === 'rivalRed' && Math.abs(Math.abs(x) - 2.0) < .92) return p.stripe;
    if (kind === 'rivalBlue' && x > -3.4 && x < -.15) return p.stripe;
    return null;
  }

  function cabin(x, y, z, kind, p) {
    const a = Math.abs(x);
    const van = kind === 'van';
    const base = z - 6.3;
    const roundTop = Math.max(0, z - (van ? 12.7 : 10.0));
    const front = van ? -12.9 + base * 0.37 : -10.8 + base * 1.37;
    const rear = van ? 15.4 - roundTop * 0.8 : (kind === 'pink' ? 13.6 : 12.7) - base * 1.48;
    const shoulder = (van ? 7.66 : 7.51) - base * (van ? 0.065 : 0.235) - roundTop * 0.56;
    const width = shoulder - Math.max(0, Math.abs(y - (rear+front)/2) - (rear-front)/2+1.7)*.44;
    if (y < front || y > rear || a > width) return null;

    const upper = z > (van ? 12.75 : 10.2);
    const glassHeight = z > 6.98 && !upper;
    if (van && glassHeight && y > rear - .65 && a < 6.05) {
      if (a < .44 || z > 11.7) return p.mid;
      return glassInk(x,z);
    }
    // Extend the painted pillar into the slice. A thin border at a single
    // depth would expose alternating trim and interior through a shallow view.
    if (!van && y > rear - 2.9 && a > shoulder - 1.48) return x < 0 ? p.top : p.mid;
    if (glassHeight && a < width-.48 && (y < front+1.05 || (!van && y > rear-1.18))) {
      if (a > width-1.0 || z < 7.32) return '#263844';
      return glassInk(x,z);
    }
    if (glassHeight && a > width - .83) {
      // Slim pillars split the side windows; the van's rear side is solid panel.
      if (van && y > 0.65) return y > 1.4 && y < 1.85 ? p.shadow : p.mid;
      if (y < front + 1.16 || y > rear-1.05 || Math.abs(y-1.7)<.46) return p.mid;
      if (z < 7.34 || z > (van ? 11.8 : 9.84)) return '#253842';
      return y < -4.1 ? reflection : y < .7 ? '#456673' : glass;
    }
    if (van && upper && y > -2 && y < 11.5 && Math.abs((x + 9) % 3 - 1.5) < .28) return p.mid;
    if (upper) return stripe(x, kind, p) || (x < -width+1.05 ? p.rim : p.top);
    return x < 0 ? p.top : p.mid;
  }

  function rearFace(x, z, p) {
    const a = Math.abs(x);
    if (z < 3.28) {
      if (z > 2.35 && z < 2.98 && a > 4.3 && a < 5.85) return '#adbbb6';
      if (a > 1.2 && a < 3.4 && Math.abs((a-1.2)%1.5) < .38) return '#354149';
      return '#232c35';
    }
    if (z < 3.7) return p.shadow;
    if (z < 4.05) return p.mid;
    if (z > 5.7) return z < 6.01 ? p.shadow : p.body;
    if (a > 3.23 && a < 7.98 && z > 4.53) {
      if (a > 7.3) return '#ff9c58';
      if (a > 4.6 && a < 5.01 || a > 6.16 && a < 6.53) return '#9d3734';
      return z > 5.3 ? '#ff9373' : '#e75142';
    }
    if (a < 1.69 && z > 4.14 && z < 5.24) {
      if (z < 4.86 && (Math.abs(x+.8)<.22 || Math.abs(x-.16)<.22 || Math.abs(x-.94)<.22)) return '#657071';
      return '#eee4bb';
    }
    if (z > 5.28 && a < .72) return '#dfd4ae';
    return '#383940';
  }

  function bodyPixel(x,y,z,kind,p) {
    const a = Math.abs(x);
    const van = kind === 'van';
    const dy = Math.abs(y) - (van ? 10.7 : 9.95);
    const dz = z - 3.12;
    const r2 = dy * dy + dz * dz;
    const wheel = a > 6.55 && r2 < 10 ? tyre(a,dy,z) : null;

    // Mirrors, wing and its two supports leave actual gaps in intermediate slices.
    if (!van && z > 6.03 && z < 7.27 && y > -7.4 && y < -5.5 && a > 7.0 && a < 9.63) {
      return z < 6.4 ? '#354049' : y > -5.95 ? '#668088' : p.mid;
    }
    const rival = kind === 'rivalRed' || kind === 'rivalBlue';
    if ((kind === 'player' || kind === 'cyan' || rival) && y > 12.0 && y < 13.9) {
      if (rival && z > 7.5 && z < 8.25 && a < 9.25) return a > 8.3 ? p.rim : '#29333d';
      if (z > 7.17 && z < 7.86 && a < 8.1) return z < 7.48 ? p.shadow : x < 0 ? p.top : p.mid;
      if (z > 6.18 && z <= 7.17 && a > 5.25 && a < 5.96) return '#41444a';
    }
    if (z >= 6.30) {
      const roof = cabin(x,y,z,kind,p);
      if (roof) return roof;
    }
    const length = van ? 16.55 : 16.16;
    const end = Math.max(0,Math.abs(y) - length + 2.85);
    const flare = Math.max(0,1 - Math.abs(dy) / 4.8);
    const halfWidth = 8.43 + flare * .65 - end * .65 - Math.max(0, 2.9-z) * .38;
    const nose = -length + Math.max(0,2.95-z)*.59 + Math.max(0,z-5.0)*.5;
    const tail = length - Math.max(0,2.95-z)*.48 - Math.max(0,z-5.36)*.36;
    const deck = van ? 6.62 : 6.38 + flare*.44 - Math.max(0,-y-11)*.2;
    if (y < nose || y > tail || a > halfWidth || z < 1.67 || z > deck) return wheel;

    // Leave room under both fenders for the cylinder and its machined rim.
    if (a > 6.7 && r2 < 12.3) return wheel;
    if (a > halfWidth-.7 && r2 < 14 && z > 2.7) return x<0 ? p.rim : p.mid;
    if (y > tail-.76 || (y > tail-1.7 && a > halfWidth-1.2)) return rearFace(x,z,p);
    if (y < nose+1 && z > 3.05 && z < 4.8) {
      if (a > 4.3) return z > 4.3 ? '#fff5c6' : '#aac4bb';
      return a < 3.7 ? '#344350' : p.mid;
    }
    if (z < 2.65) return '#333940';
    if (a > halfWidth-.69) {
      if (z < 3.0) return p.shadow;
      if (y > -5.6 && y < 4.96) {
        if (y > 3.0 && y < 4.53 && z > 5.05 && z < 5.55) return '#3b444a';
        if (y > 4.46 && y < 4.91 && z > 3.35 && z < 5.63) return p.shadow;
        if (z > 3.17 && z < 3.52) return p.rim;
      }
      if (y > 12.2 && z > 4.8 && z < 5.42) return '#ed6b45';
      return z > 5.43 ? (x < 0 ? p.rim : p.top) : (x < 0 ? p.mid : p.body);
    }
    if (z < 4.28) return p.shadow;
    if (Math.abs(y) > 10) {
      const line = stripe(x,kind,p);
      if (line) return line;
      if (!van && y < -9 && x > 2 && x < 4.6 && Math.abs((y+16)%1.3-.65)<.2) return p.body;
    }
    if (a > halfWidth-1.35) return x<0 ? p.rim : p.mid;
    return z > 5.5 ? p.top : p.mid;
  }

  function profileAt(points, y) {
    if (y < points[0][0]) return null;
    for (let i = 1; i < points.length; i++) {
      const end = points[i];
      if (y > end[0]) continue;
      const start = points[i-1];
      const t = (y - start[0]) / (end[0] - start[0]);
      return { width: start[1] + (end[1]-start[1]) * t, deck: start[2] + (end[2]-start[2]) * t };
    }
    return null;
  }

  function sportGlass(x, y, z, kind, p, canopy) {
    if (z < canopy.base || z > canopy.roof) return null;
    const t = (z-canopy.base) / (canopy.roof-canopy.base);
    const front = canopy.front + (canopy.topFront-canopy.front)*t;
    const rear = canopy.rear + (canopy.topRear-canopy.rear)*t;
    const width = canopy.width + (canopy.crown-canopy.width)*t -
      .30 * Math.max(0, 2.4 - Math.min(y-front, rear-y));
    const a = Math.abs(x);
    if (y < front || y > rear || a > width) return null;
    const roof = t > .90;
    const side = a > width-.75;
    const quarterPillar = y > rear-1.25 && a > width-1.15;
    if (roof && kind !== 'pulse') {
      if (kind === 'gt' && a < 1.2) return p.stripe;
      return x < -width+1 ? p.rim : x > width-1 ? p.mid : p.top;
    }
    if (quarterPillar || (side && (t < .11 || t > .88))) return x < 0 ? p.top : p.mid;
    if (side) {
      if (y < front+.64 || Math.abs(y-(kind === 'gt' ? 4.5 : 1.2)) < .34) return '#27353c';
      if (y > rear-1) return p.body;
      if (y < front+2.25 && t > .45) return x < 0 ? '#8db2ba' : '#647e8d';
      if (t < .25) return '#293c49';
      return y+t*3 < 1 ? '#486171' : '#364a5a';
    }
    if (kind === 'pulse' && roof && a > width-1.2) return p.top;
    if (t < .12) return '#22313c';
    const streak = x + (z-canopy.base) * .73 - 1.8;
    if (streak > -3.5 && streak < -2.8) return '#8bafbc';
    if (streak >= -2.8 && streak < -1.3) return '#678c9c';
    if (t < .24) return '#304451';
    if (streak < -3.5) return '#526f80';
    if (a > width-1.25) return '#25394a';
    return kind === 'pulse' ? (streak < 3 ? '#354967' : '#27384f') : '#3d5361';
  }

  function sportTail(a, z, kind, p) {
    if (z < 3.0) {
      if (kind !== 'pulse' && a > 4.0 && a < 5.4 && z > 2.15) return '#b3aba0';
      return Math.abs((a+.2)%2-1)<.22 ? '#49505a' : '#1e242e';
    }
    if (kind === 'gt') {
      const lamp = Math.min(Math.hypot(a-4.35,z-4.58), Math.hypot(a-6.0,z-4.58));
      if (lamp < .54) return '#ff704f';
      if (lamp < .90) return '#743539';
      if (z > 3.37 && z < 3.75) return '#c6bea0';
      if (a < 1.4 && z < 4.5) return '#cbbf9d';
      return z > 5.02 ? p.mid : '#213b3a';
    }
    if (kind === 'pulse') {
      const light = 4.15 + Math.max(0,a-5)*.25;
      if (a > .6 && a < 8.4 && z > light && z < light+.6) return '#ff6285';
      if (z > 3.6 && z < 5.1) return '#292e4b';
      return z >= 5.1 ? p.mid : p.shadow;
    }
    const light = 4.1 + Math.max(0,a-3.25)*.18;
    if (a > 2.5 && a < 8.0 && z >= light && z < light+.56) return '#ff9273';
    if (a < 2.35 && z < 4.0) return '#686973';
    return z < 4.95 ? '#3e2a35' : p.body;
  }

  function sportPixel(x,y,z,kind,p,car,section) {
    const a = Math.abs(x);
    const dy = Math.min(Math.abs(y-car.axles[0]), Math.abs(y-car.axles[1]));
    const r2 = dy*dy + (z-3.12)*(z-3.12);
    const wheel = r2 <= 9.72 ? tyre(a,dy,z) : null;
    if (kind === 'apex' && y > 12.4 && y < 14.7) {
      if (a > 8.25 && a < 9.55 && z > 7.1 && z < 8.57) return p.body;
      if (a < 9.4 && z > 7.4 && z < 8.0) return y < 13.15 ? '#515660' : '#2c3039';
      if (a > 4.4 && a < 5.25 && z > 5.35 && z < 7.55) return '#383c45';
    }
    const mirrorY = car.canopy.front + 3.8;
    if (a > 6.5 && a < 9.6 && Math.abs(y-mirrorY) < .91 && z >= 5.85 && z < 6.84) {
      return a < 8.05 ? '#32414a' : y > mirrorY+.38 ? '#b0c6c6' : p.mid;
    }
    const canopy = sportGlass(x,y,z,kind,p,car.canopy);
    if (canopy) return canopy;
    if (!section) return wheel;
    const haunch = Math.max(0, 1 - dy / 5.8) * Math.min(1, Math.max(0, (a-4.75)/2.2));
    const width = section.width - Math.max(0,3.2-z)*.40;
    const roof = section.deck + (7.05-section.deck)*haunch - Math.max(0,a-width+1.15)*.38;
    if (z < 1.55 || z > roof || a > width || (a > 6.7 && r2 < 11.85)) return wheel;
    const rear = car.body[car.body.length-1][0];
    const nose = car.body[0][0];
    if (y > rear-1.2) return sportTail(a,z,kind,p);
    if (z < 2.50) return '#262d36';

    const top = z >= roof-.55;
    const edge = a > width-.78;
    if (kind === 'gt' && y < -11.4) {
      const lens = ((a-6.15)/1.62)**2 + ((y+13.65)/1.60)**2;
      if (lens <= 1 && top) {
        if (lens > .67) return '#c6bd96';
        return y < -13.5 ? '#fff0cb' : '#adb9ab';
      }
      if (y < -15.65) {
        const grille = (a/4.0)**2 + ((z-3.54)/.85)**2;
        if (grille < .72) return a%1.42 < .33 ? '#758a84' : '#263735';
        if (grille < 1.2) return '#b7b99c';
        return top ? p.top : p.body;
      }
    }
    if (y < nose+5.0 && (edge || top)) {
      const lampBand = y-nose - (1.4+(a-4)*.55);
      if (kind !== 'gt' && a > 4.25 && Math.abs(lampBand) < .62) {
        return lampBand < .30 ? '#fff5d7' : '#9ebbc3';
      }
      if (kind === 'pulse' && a < 4.35 && y < nose+.85 && z > 2.85) return p.stripe;
    }
    if (y < nose+1.1) return a < 4 && z < 3.9 ? '#263037' : p.mid;
    if (edge && !top) {
      if (dy < 3.75 && r2 < 14.4) return x < 0 ? p.rim : p.mid;
      if (kind === 'apex' && y > -.8 && y < 5.8 && z > 2.9 && z < 3.25+(y+.8)*.35) return '#352f34';
      if (kind === 'pulse' && z < 3.75) return z < 3.05 ? p.stripe : p.shadow;
      if (kind === 'gt' && z < 2.98) return p.stripe;
      if (kind === 'gt' && y > -6.65 && y < -3.4 && z > 3.95 && z < 4.95) {
        return (y+6.65)%1.12 < .68 ? p.shadow : p.mid;
      }
      if (y > -5.4 && y < 5.5 && z > 4.65 && Math.abs(y-2.1) < .8) return '#39474c';
      return z < 3.55 ? p.shadow : x < 0 ? p.mid : p.body;
    }
    if (kind === 'gt') {
      if (a < 1.05 || (a > 1.52 && a < 1.90)) return p.stripe;
      if (a > 4.55 && a < 5.12 && y < -5.8 && y > -14.6) return p.mid;
    } else if (kind === 'apex') {
      if (y > 5.1 && y < 11.8 && a < 4.35) {
        return (y-5.1)%1.55 < .63 ? '#625456' : '#302e37';
      }
      if (y < -9 && a < .66) return p.stripe;
      if (y < -10 && a > 2.45 && a < 3.70 && y > -13.75) return p.body;
    } else {
      if (y > 10.2 && y < 13.7 && a < 5.0) return a < 1.1 ? p.stripe : '#465772';
      if (y < -8.7 && a > 3.4 && a < 4.2) return p.body;
    }
    if (a > width-1.4) return x < 0 ? p.rim : p.mid;
    return top || z > 4.7 ? p.top : p.mid;
  }

  function makeCar(kind) {
    const p = schemes[kind];
    const sport = sports[kind];
    const sections = sport && Array.from({length:sliceLength}, (_,row) =>
      profileAt(sport.body,(row+.5-sliceLength/2)/texelsPerUnit));
    const count = kind === 'van' ? 40 : 33;
    const slices = Array.from({length:count}, (_,zIndex) =>
      tile(sliceWidth,sliceLength,ctx => {
        const image = ctx.createImageData(sliceWidth,sliceLength);
        const pixels = new Uint32Array(image.data.buffer);
        const z = (zIndex+.5)/texelsPerUnit;
        for (let row=0;row<sliceLength;row++) {
          const y = (row+.5 - sliceLength/2)/texelsPerUnit;
          for (let col=0;col<sliceWidth;col++) {
            const x = (col+.5 - sliceWidth/2)/texelsPerUnit;
            const color = sport ? sportPixel(x,y,z,kind,p,sport,sections[row]) : bodyPixel(x,y,z,kind,p);
            if (color) pixels[row*sliceWidth+col] = ink32(color);
          }
        }
        ctx.putImageData(image,0,0);
      })
    );
    const shadow = pixelTile(25, 39, (x, y) => {
      const dx = Math.max(0, Math.abs(x) - 6);
      const dy = Math.max(0, Math.abs(y) - 13);
      if (dx * dx + dy * dy <= 16) return 'rgba(28,39,48,0.28)';
      if (dx * dx + dy * dy <= 26) return 'rgba(28,39,48,0.13)';
      return null;
    });
    return { slices, shadow };
  }

  function drawCar(ctx, x, y, angle = 0, kind = 'player', scale = 1) {
    if (!Object.hasOwn(schemes,kind)) kind = 'player';
    if (!cars.has(kind)) cars.set(kind,makeCar(kind));
    const {slices,shadow} = cars.get(kind);
    const c = Math.cos(angle), s = Math.sin(angle);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(x,y);
    ctx.scale(scale,scale);
    ctx.save();
    ctx.translate(2,2);
    ctx.transform(c, .86*s, -s, .86*c, 0,0);
    ctx.drawImage(shadow,-shadow.width/2,-shadow.height/2);
    ctx.restore();
    slices.forEach((slice,i) => {
      ctx.save();
      ctx.translate(0,-i*.64/texelsPerUnit);
      ctx.transform(c,.86*s,-s,.86*c,0,0);
      ctx.drawImage(slice,-sliceWidth/2/texelsPerUnit,-sliceLength/2/texelsPerUnit,sliceWidth/texelsPerUnit,sliceLength/texelsPerUnit);
      ctx.restore();
    });
    ctx.restore();
  }

  function barrier() {
    return pixelTile(23, 11, (x, y) => {
      const ax = Math.abs(x);
      if (y >= 2 && ax >= 6 && ax <= 9) return y >= 4 ? rubber : '#775849';
      if (ax > 10 || y < -4 || y > 2) return null;
      if (y === -4) return '#ffe7a1';
      if (y === 2 || ax === 10) return '#704c43';
      return ((x - y + 30) % 8 < 4) ? '#f5bc64' : '#654347';
    });
  }

  function cone() {
    return pixelTile(11, 13, (x, y) => {
      const ax = Math.abs(x);
      if (y >= 3 && y <= 5 && ax <= 4) return y === 5 ? '#5b4a43' : '#ed8046';
      if (y < -5 || y >= 3 || ax > Math.floor((y + 5) / 2.7)) return null;
      if (y === -2 || y === -1) return '#ffeec6';
      return x > 0 ? '#b9553d' : '#ff9d55';
    });
  }

  function crate() {
    return pixelTile(23, 18, (x, y) => {
      const top = -7 + Math.floor((x + 8) / 9);
      if (x < -10 || x > 10 || y < top || y > 7) return null;
      if (y === 7) return '#4a3c35';
      if (x > 6) return y < -2 ? '#b28859' : x === 8 ? '#c19b69' : '#875d45';
      if (y <= -4) return x === -6 || x === 4 ? '#806e57' : '#e1b47c';
      if (x === -10 || x === 6 || y === -3 || y === 6) return '#79543e';
      if (Math.abs((x + 8) * .54 - (y + 2)) < 1.15) return '#efbb7c';
      if (x === -8 || x === 4) return '#b89467';
      if (y === 1 || y === 4) return '#9c694b';
      return '#c48c5e';
    });
  }

  function boost() {
    return pixelTile(23, 13, (x, y) => {
      const ax = Math.abs(x);
      if (ax > 10 || Math.abs(y) > 5 || ax + Math.abs(y) > 14) return null;
      if (ax >= 9) return y % 3 === 0 ? '#defcac' : '#81ba88';
      if (Math.abs(y) === 5) return '#5f9b7b';
      const chevron = y - Math.floor(ax / 2);
      if (ax <= 6 && [-4, -3, 0, 1].includes(chevron)) return '#c7fc75';
      return '#38756a';
    });
  }

  function oil() {
    return pixelTile(23, 11, (x, y) => {
      if ((x === 10 && y === 1) || (x === -10 && y === 3)) return '#534968';
      const d1 = ((x + 3) / 7) ** 2 + (y / 3.4) ** 2;
      const d2 = ((x - 4) / 5) ** 2 + ((y + 1) / 2.8) ** 2;
      if (Math.min(d1, d2) > 1) return null;
      if ((y === -2 && x >= -5 && x < 0) || (y === -3 && x >= 3 && x < 6)) return '#9d83b0';
      if (x >= 0 && x <= 5 && y === 1) return '#668e98';
      return y >= 2 ? '#564e65' : '#393d50';
    });
  }

  function tree() {
    // Wind-shaped coastal pine: displaced crowns above a visibly leaning trunk.
    return pixelTile(39, 45, (x, y) => {
      const crowns = [
        [-6, -12, 8, 6], [-1, -16, 8, 5], [5, -13, 9, 5],
        [8, -8, 10, 5], [-6, -6, 8, 5], [0, -9, 13, 5]
      ];
      for (const [cx, cy, rx, ry] of crowns) {
        const dx = x - cx;
        const dy = y - cy;
        const irregular = Math.abs((x * 31 + cy * 7) % 5) === 0 ? 0.13 : 0;
        if ((dx / rx) ** 2 + (dy / ry) ** 2 > 1 - irregular) continue;
        if (dy < -ry * 0.45 && dx < rx * 0.55) return '#679876';
        if (dy < ry * 0.05) return dx > rx * 0.6 ? '#447965' : '#54876a';
        return dy > ry * 0.58 ? '#315d53' : '#3c705c';
      }
      const trunkX = Math.min(2, Math.max(-2, Math.round(-y * 0.22)));
      if (y >= -9 && y <= 3 && Math.abs(x - trunkX) < 2) return x < trunkX ? '#967758' : '#685945';
      if (y >= 0 && ((x - 4) / 10) ** 2 + ((y - 3) / 3) ** 2 < 1) return 'rgba(31,67,57,0.22)';
      return null;
    });
  }

  const propFactories = {barrier, cone, crate, tree, boost, oil};
  function drawProp(ctx, x, y, kind, scale = 1) {
    if (!Object.hasOwn(propFactories, kind)) return;
    if (!props.has(kind)) props.set(kind, propFactories[kind]());
    const image = props.get(kind);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(Math.round(x), Math.round(y));
    ctx.scale(scale, scale);
    ctx.drawImage(image, -Math.floor(image.width / 2), -Math.floor(image.height / 2));
    ctx.restore();
  }

  // Bake a directional frame from the actual slice textures. Two passes per slice
  // give its edge thickness at the resolution of the game buffer.
  const stampDensity = 6;
  const chasePitch = 0.25;
  const chaseLift = Math.sqrt(1 - chasePitch * chasePitch);
  const stampWidth = 264, stampHeight = 156;
  const groundX = 132, groundY = 115;
  const maxStamps = 96;

  // These textures are fitted to the rear glass and outer rim planes. Registering
  // planar details across the layers keeps window seals and spokes unbroken when
  // viewed almost edge-on. The surrounding geometry still comes from the slices.
  const faceDensity = 6;
  const alloys = new Map();
  const rearWindows = new Map();

  function wheelFace(kind) {
    const style = sports[kind] ? kind : 'standard';
    if (alloys.has(style)) return alloys.get(style);
    const alloy = pixelTile(37,37,(col,row) => {
      const a = col/faceDensity, b = row/faceDensity;
      const r = Math.hypot(a,b);
      if (r > 2.96) return null;
      if (r > 2.72) return '#252a30';
      if (r > 2.31) return '#3a424a';
      if (r > 2.05) return b < .2 ? '#c5cdc6' : '#819194';
      if (r < .52) return '#bfc8bd';
      const angle = Math.atan2(b,a);
      if (style === 'gt') {
        if (r < .66) return '#e7d8ad';
        return Math.cos(angle*9 + r*.5) > .12 ? '#b6a27c' : '#53504b';
      }
      if (style === 'pulse') {
        if (r > 1.85) return '#7fc5ca';
        return Math.cos(angle*3-r*.55) > -.35 ? '#acbec9' : '#38445a';
      }
      const spoke = Math.cos(angle * (style === 'apex' ? 7 : 5) + .45);
      if (spoke > .69) return b < .5 ? '#a9b5b1' : '#91a09f';
      if (spoke > .44) return '#727f84';
      return '#354049';
    });
    alloys.set(style,alloy);
    return alloy;
  }

  function rearWindow(kind) {
    if (rearWindows.has(kind)) return rearWindows.get(kind);
    const p = schemes[kind];
    const image = pixelTile(85,19,(col,row) => {
      const x = col/faceDensity, z = 8.87-row/faceDensity;
      const a = Math.abs(x);
      const half = 6.55-(z-7.37)*.23;
      if (a > half || z < 7.37 || z > 10.35) return null;
      if (a > half-.65) return x < 0 ? p.top : p.mid;
      if (a > half-.94 || z < 7.64 || z > 10.08) return '#293a42';
      if (z < 7.89) return '#69818a';
      return glassInk(x,z);
    });
    rearWindows.set(kind,image);
    return image;
  }

  function makeChaseSprite(kind, angle, braking) {
    if (!cars.has(kind)) cars.set(kind, makeCar(kind));
    const { slices, shadow } = cars.get(kind);
    const sport = sports[kind];
    const c = Math.cos(angle), s = Math.sin(angle);
    return tile(stampWidth, stampHeight, ctx => {
      ctx.imageSmoothingEnabled = false;
      // Draw cached slice images at their authored resolution, with no interpolation.
      function layer(image, density, lift, ox = 0, oy = 0) {
        const k = stampDensity / density;
        ctx.setTransform(c*k, chasePitch*s*k, -s*k, chasePitch*c*k,
          groundX+ox*stampDensity, groundY+(oy-lift)*stampDensity);
        ctx.drawImage(image, -image.width/2, -image.height/2);
      }
      layer(shadow,1,0,1,1);
      slices.forEach((slice,i) => {
        layer(slice,texelsPerUnit,i/texelsPerUnit*chaseLift);
        layer(slice,texelsPerUnit,(i+.5)/texelsPerUnit*chaseLift);
      });
      if (Math.abs(s) > .06) {
        const side = Math.sign(s)*9.13;
        const image = wheelFace(kind);
        const k = stampDensity/faceDensity;
        const axleDistance = kind === 'van' ? 10.7 : 9.95;
        for (const y of sport ? sport.axles : [-axleDistance, axleDistance]) {
          ctx.setTransform(-s*k,chasePitch*c*k,0,chaseLift*k,
            groundX+(c*side-s*y)*stampDensity,
            groundY+(chasePitch*(s*side+c*y)-3.12*chaseLift)*stampDensity);
          ctx.drawImage(image,-image.width/2,-image.height/2);
        }
      }
      if (!sport && kind !== 'van' && c > .12) {
        const image = rearWindow(kind);
        const z = 8.87;
        const y = (kind === 'pink' ? 13.6 : 12.7) - (z-6.3)*1.48;
        const k = stampDensity/faceDensity;
        ctx.setTransform(c*k,chasePitch*s*k,-1.48*s*k,(chaseLift+1.48*chasePitch*c)*k,
          groundX-s*y*stampDensity,groundY+(chasePitch*c*y-z*chaseLift)*stampDensity);
        ctx.drawImage(image,-image.width/2,-image.height/2);
      }
      if (braking && c > .15) {
        const rear = sport ? sport.body[sport.body.length-1][0] : kind === 'van' ? 16.4 : 16;
        ctx.setTransform(c*stampDensity,chasePitch*s*stampDensity,0,chaseLift*stampDensity,
          groundX - s*rear*stampDensity,groundY + chasePitch*c*rear*stampDensity);
        if (sport) {
          for (let x = -8; x <= 8; x += 1/3) {
            const a = Math.abs(x);
            if (kind === 'gt') {
              if (Math.min(Math.abs(a-4.35),Math.abs(a-6)) > .61) continue;
              ctx.fillStyle = '#ffb799';
              ctx.fillRect(x,-4.94,.35,.74);
            } else {
              if (a < (kind === 'pulse' ? .6 : 2.5)) continue;
              const z = kind === 'pulse' ? 4.15+Math.max(0,a-5)*.25 : 4.1+Math.max(0,a-3.25)*.18;
              ctx.fillStyle = '#fff2c6';
              ctx.fillRect(x,-z-.55,.35,.56);
            }
          }
          return;
        }
        for (const side of [-1,1]) {
          for (let i = 0; i < 3; i++) {
            ctx.fillStyle = '#fff2af';
            ctx.fillRect(side*(3.8+i*1.22)-.45,-5.51,.9,.44);
            ctx.fillStyle = '#ff7957';
            ctx.fillRect(side*(3.8+i*1.22)-.45,-5.07,.9,.44);
          }
        }
        if (kind !== 'van') {
          ctx.fillStyle = '#ff7e62';
          ctx.fillRect(-1.26,-6.03,2.52,.38);
        }
      }
    });
  }

  function drawChaseCar(ctx, x, y, angle = 0, kind = 'player', scale = 1, braking = false) {
    if (!Object.hasOwn(schemes, kind)) kind = 'player';
    const turns = kind === 'player' || sports[kind] ? 512 : 128;
    const sector = (Math.round(angle * turns / (2 * Math.PI)) % turns + turns) % turns;
    const key = kind + '/' + sector + (braking ? '/brake' : '');
    let image = chaseSprites.get(key);
    if (image) {
      chaseSprites.delete(key);
    } else {
      image = makeChaseSprite(kind, sector * 2 * Math.PI / turns, braking);
      if (chaseSprites.size >= maxStamps) chaseSprites.delete(chaseSprites.keys().next().value);
    }
    chaseSprites.set(key,image);
    const factor = scale / stampDensity;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(image,x-groundX*factor,y-groundY*factor,stampWidth*factor,stampHeight*factor);
    ctx.restore();
  }

  function drawChaseProp(ctx, x, y, angle, kind, scale, groundPitch = 0.30) {
    if (!Object.hasOwn(propFactories, kind)) return;
    if (!props.has(kind)) props.set(kind, propFactories[kind]());
    const image = props.get(kind);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(Math.round(x), Math.round(y));
    ctx.scale(scale, scale);
    if (kind === 'boost' || kind === 'oil') {
      const c = Math.cos(angle), s = Math.sin(angle);
      const pitch = Math.max(0.04, Math.min(0.95,groundPitch));
      ctx.transform(c, pitch * s, -s, pitch * c, 0, 0);
      ctx.drawImage(image, -image.width/2, -image.height, image.width, image.height*2);
    } else {
      // Barrier boards stand upright but their long axis follows the road.
      if (kind === 'barrier') ctx.transform(Math.max(0.15,Math.abs(Math.cos(angle))), Math.sin(angle) * chasePitch,0,1,0,0);
      ctx.drawImage(image, -image.width/2, -image.height+1);
    }
    ctx.restore();
  }

  window.RaceArt = Object.freeze({drawCar, drawProp, drawChaseCar, drawChaseProp});
})();
