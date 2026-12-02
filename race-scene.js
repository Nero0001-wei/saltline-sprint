(() => {
  'use strict';

  let terrain;

  function noise(n) {
    let value = Math.imul(n ^ 117387, 0x45d9f3b);
    value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
    return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
  }

  function rect(ctx, x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  function coast(y) {
    return Math.round(39 + Math.sin(y * 0.016) * 8 + Math.sin(y * 0.052) * 3 + Math.sin(y * 0.0031) * 8);
  }

  function paintTerrain(length) {
    // Carry the road beyond both gates, far enough to cover a rotated viewport.
    const start = -270;
    const end = length + 270;
    const point = (s, lateral = 0) => RaceTrack.point(s, lateral / RaceTrack.laneWidth);
    const samples = [];
    for (let s = start; s < end; s += 3) samples.push(s);
    samples.push(end);
    const centers = samples.map(s => point(s));
    const margin = 430;
    const left = Math.floor(Math.min(...centers.map(p => p.x))) - margin;
    const top = Math.floor(Math.min(...centers.map(p => p.y))) - margin;
    const right = Math.ceil(Math.max(...centers.map(p => p.x))) + margin;
    const bottom = Math.ceil(Math.max(...centers.map(p => p.y))) + margin;
    const tile = document.createElement('canvas');
    tile.width = right - left;
    tile.height = bottom - top;
    const ctx = tile.getContext('2d', { alpha: false });
    ctx.translate(-left, -top);
    rect(ctx, left, top, tile.width, tile.height, '#debf91');

    function path(points, color) {
      const shape = new Path2D();
      shape.moveTo(points[0].x, points[0].y);
      for (let i = 1; i < points.length; i++) shape.lineTo(points[i].x, points[i].y);
      shape.closePath();
      ctx.fillStyle = color;
      ctx.fill(shape);
      return shape;
    }
    function band(stations, inner, outer, color) {
      const a = stations.map(s => point(s, inner));
      const b = stations.map(s => point(s, outer)).reverse();
      path(a.concat(b), color);
    }
    function sectionBand(first, last, inner, outer, color) {
      band([first, ...samples.filter(s => s > first && s < last), last], inner, outer, color);
    }
    function place(s, lateral, paint, align = false) {
      const p = point(s, lateral);
      ctx.save();
      ctx.translate(Math.round(p.x), Math.round(p.y));
      if (align) ctx.rotate(p.heading);
      paint();
      ctx.restore();
    }

    // The entire ocean is opaque, including corners exposed when steering.
    // Each shallower contour follows the same irregular waterline.
    const shore = s => coast(s * RaceTrack.pixelsPerMetre) - 160;
    const waterlines = [
      [6,'#c8ae87'], [2,'#f3deb5'], [0,'#9ec5ac'],
      [-4,'#64a69d'], [-11,'#468f92'], [-24,'#387d86']
    ];
    function sprinkle(spacing, colors, maxWidth, seed) {
      const count = tile.width * tile.height / spacing;
      for (let i = 0; i < count; i++) {
        const n = seed + i * 3;
        rect(ctx, left+noise(n)*tile.width, top+noise(n+1)*tile.height,
          1+noise(n+2)*maxWidth, 1, colors[i % colors.length]);
      }
    }
    sprinkle(90,['#caae88','#e8cda1','#e8cda1'],2,3);
    let water;
    for (const [offset, color] of waterlines) {
      const edge = samples.map(s => point(s, shore(s) + offset));
      const shape = path([...edge, {x: left-1, y: top-1}, {x: left-1, y: bottom+1}], color);
      if (offset === -4) water = shape;
    }
    ctx.save();
    ctx.clip(water);
    sprinkle(90,['#79b0a7','#579595','#579595','#579595'],4,7);
    ctx.restore();

    const [, works, bridge, town, cape] = RaceTrack.sectors;
    // The harbour has a squared-off landing quay and short timber finger piers.
    for (const [first,last] of [[-65,210],[395,467]]) {
      sectionBand(first,last,-144,-82,'#b7b09a');
      sectionBand(first,last,-146,-142,'#627d79');
      sectionBand(first,last,-142,-139,'#dbcead');
      for (let s=first+7; s<last-4; s+=16) band([s,s+.85],-142,-88,'#9c9b87');
    }
    for (const s of [67,140,418]) {
      band([s,s+5,s+9],-191,-141,'#8d7156');
      for (let x=-189;x<-142;x+=5) band([s,s+9],x,x+1,'#b99c78');
    }
    // Grading machinery works behind the shoulder; tyre tracks stay on its apron.
    for (const [first,last,side] of [[works.start+12,685,-1],[742,887,1]]) {
      sectionBand(first,last,86*side,177*side,'#947e63');
      sectionBand(first+2,last-2,86*side,171*side,'#bc9a72');
      for (const lateral of [112,121]) {
        sectionBand(first+6,last-9,lateral*side,(lateral+1.6)*side,'#a68a69');
      }
    }
    sectionBand(cape.start,end,87,147,'#acae85');
    sectionBand(cape.start+13,end,147,205,'#a2aa83');
    for (let i=0;i<560;i++) {
      const p=point(cape.start+noise(i+166)*(end-cape.start),90+noise(i+433)*110);
      rect(ctx,p.x,p.y,2+noise(i+75)*4,1,i%3?'#95a180':'#bfc197');
    }
    // The causeway crosses a tidal inlet. Paint water right across the world map
    // before laying the road and its raised concrete deck over the channel.
    const mouth = point(bridge.start + 45), outlet = point(town.start - 83);
    const inlet = path([{x:left,y:mouth.y},{x:right,y:mouth.y-69},
      {x:right,y:outlet.y+38},{x:left,y:outlet.y}], '#418890');
    ctx.save();
    ctx.clip(inlet);
    for (let i=0;i<4200;i++) {
      const x=left+noise(i*3+11)*tile.width;
      const y=outlet.y-73+noise(i*3+12)*(mouth.y-outlet.y+150);
      rect(ctx,x,y,2+noise(i*3+13)*12,1,i%5?'#559497':'#80b2aa');
    }
    ctx.restore();
    sectionBand(town.start-27,cape.start+12,-245,245,'#b1a894');
    for (const side of [-1,1]) {
      sectionBand(town.start-19,cape.start,77*side,122*side,'#c3b9a5');
      for(let s=town.start-17;s<cape.start;s+=12)
        band([s,s+.9],83*side,121*side,'#aaa491');
    }
    band(samples,-88,86,'#bfae91');
    band(samples,-87,-85,'#e2d3ad');
    band(samples,-80,-76,'#928b77');
    band(samples,74,85,'#cfb996');
    band(samples,84,86,'#ab967c');
    for (let s = start; s < end; s += 13) {
      band([s,s+.75],-86,-77,'#a0937d');
      band([s,s+.75],75,84,'#b9a488');
    }
    sectionBand(bridge.start+7,town.start-37,-97,97,'#53686a');
    sectionBand(bridge.start+7,town.start-37,-93,93,'#b5b4a7');
    for(const side of [-1,1]) {
      sectionBand(bridge.start+10,town.start-38,76*side,80*side,'#797d76');
      sectionBand(bridge.start+10,town.start-38,88*side,90*side,'#d4c7a9');
    }
    band(samples,-74,74,'#514f53');
    band(samples,-72,72,'#605e60');
    for (let i=0; i<(end-start)*5; i++) {
      const p = point(start+noise(i*11+4)*(end-start),noise(i*11+5)*138-69);
      rect(ctx,p.x,p.y,i%8===0 ? 3 : 1,1,i%3===0 ? '#686566' : '#59585a');
    }
    for (const [first,last] of [[works.start+25,654],[774,913]]) {
      sectionBand(first,last,-69,69,'#55585a');
      for (let s=first+9; s<last-4; s+=17) {
        band([s,s+1],-68,69,'#646466');
      }
      for (let s=first+2; s<last-3; s+=7) {
        for (const side of [-1,1]) band([s,s+2],side*74,side*79,'#dba65f');
      }
    }
    for (const offset of [-73,71]) {
      band(samples,offset,offset+2,'#efdfb8');
      for(let s=start; s<end; s+=22) {
        band([s,s+5,s+11],offset,offset+2,'#ce8869');
      }
    }
    for (let s=start; s<end; s+=28) {
      for (const offset of [-24,24]) {
        band([s,s+5,s+10],offset-1,offset+1,'#cfc4ad');
      }
    }
    for (let s=bridge.start+26;s<town.start-40;s+=62) {
      band([s,s+1.25],-74,74,'#454d50');
      band([s+1.25,s+2],-74,74,'#87867c');
    }
    for (const s of [town.start+87, town.start+345, town.start+563]) {
      // Cross streets, cut kerbs and offset stop lines define the city blocks.
      for (const side of [-1,1]) {
        sectionBand(s+7,s+26,74*side,221*side,'#686567');
        for (const edge of [s+7,s+25]) band([edge,edge+.9],78*side,168*side,'#d5c7a4');
      }
      for(let x=-66;x<66;x+=13) band([s,s+6],x,x+6,'#dbd8bf');
      band([s-5,s-3.5],-68,68,'#d1cbb5');
    }

    for(const station of [-6,length]) {
      place(station,0,()=>{
        for(let col=0; col<36; col++) for(let row=0; row<2; row++) {
          rect(ctx,-72+col*4,-4+row*4,4,4,(row+col)%2===0 ? '#f2dcb4' : '#444449');
        }
      },true);
    }

    // A distant ground pixel covers many source texels. Pre-filter four levels
    // so lane dashes, curb stripes and water glints don't sparkle at the horizon.
    const levels = [];
    let image = tile;
    for (let level = 0; level < 5; level++) {
      if (level > 0) {
        const smaller = document.createElement('canvas');
        smaller.width = Math.ceil(image.width / 2);
        smaller.height = Math.ceil(image.height / 2);
        const smallerCtx = smaller.getContext('2d', {alpha: false});
        smallerCtx.drawImage(image, 0, 0, image.width / 2, image.height / 2);
        image = smaller;
      }
      const rgba = image.getContext('2d').getImageData(0, 0, image.width, image.height);
      levels.push({ pixels: new Uint32Array(rgba.data.buffer), width: image.width,
        height: image.height, texelsPerPixel: 1 / (2 ** level) });
    }
    tile.width = tile.height = 1;
    return { levels, left, top, length };
  }

  function polygon(ctx, points, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (let i=1; i<points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
    ctx.closePath();
    ctx.fill();
  }

  const panoramaWidth = 1360;
  const panoramaHeight = 100;
  let panorama;
  const groundBuffers=new WeakMap();

  function skyPanorama() {
    const image = document.createElement('canvas');
    image.width = panoramaWidth;
    image.height = panoramaHeight;
    const ctx = image.getContext('2d');
    const bands = ['#72b5c4','#81bdc8','#92c7cb','#a5cecd','#b6d4cd','#cadacc','#dfdfc8','#f4e3c3'];
    for (let i=0; i<bands.length; i++) rect(ctx,0,i*13,image.width,14,bands[i]);

    // One panorama wraps through a complete turn; landmarks retain their bearing.
    for (let i=0; i<17; i++) {
      const x = 36 + i*77;
      const y = 10 + Math.round(noise(i+33)*43);
      const size = 0.46 + noise(i+136)*0.7;
      ctx.save();
      ctx.translate(x,y);
      ctx.scale(size,size);
      polygon(ctx,[[-21,5],[-17,2],[-11,2],[-8,-2],[-5,-2],[-1,-7],[5,-7],[9,-4],[13,-4],[18,0],[24,1],[28,4],[31,5]],'#fff4d6');
      polygon(ctx,[[-21,5],[-12,4],[-7,4],[-4,2],[2,2],[5,3],[11,2],[17,4],[24,4],[31,5],[22,7],[-12,7]],'#e1dfc9');
      ctx.restore();
    }
    for (let y=-11; y<=11; y++) {
      const width = Math.round(Math.sqrt(125-y*y));
      if (y<6 || y%3!==0) rect(ctx,100-width,46+y,width*2+1,1,'#fff0b9');
    }

    function ridge(x,phase) {
      const angle = (x+phase)*Math.PI*2/panoramaWidth;
      return 5 + Math.max(0,Math.sin(angle*3-.45))*17 + Math.max(0,Math.sin(angle*6+1))*7
        + Math.sin(angle*17)*2 + Math.cos(angle*23)*2;
    }
    for (let pass=0; pass<2; pass++) {
      const phase = pass === 0 ? 62 : 0;
      const scale = pass === 0 ? 1.06 : .72;
      const points = [];
      for (let x=0; x<=panoramaWidth; x+=8)
        points.push([x,Math.round(97-ridge(x,phase)*scale)]);
      polygon(ctx,[[0,100],...points,[panoramaWidth,100]],pass===0?'#a0b6ad':'#70958e');
      if (pass===1) {
        for(let i=2;i<points.length-4;i++) {
          if(points[i][1]<=points[i-1][1] && points[i][1]<points[i+1][1]) {
            const [x,y] = points[i];
            polygon(ctx,[[x,y],[x+8,points[i+1][1]],[x+21,97],[x+9,94],[x+5,90]],'#789e93');
          }
        }
      }
    }
    rect(ctx,0,98,panoramaWidth,2,'#9ab6aa');
    return image;
  }

  function drawSky(ctx,camera) {
    if (!panorama) panorama = skyPanorama();
    const scale=camera.focal/216, period=Math.round(panoramaWidth*scale);
    const center=camera.heading*period/(2*Math.PI)-(ctx.canvas.width/2-160*scale);
    const start=-((Math.round(center)%period+period)%period);
    const h=Math.max(Math.ceil(camera.horizon),Math.round(panoramaHeight*scale));
    for(let x=start;x<ctx.canvas.width;x+=period)
      ctx.drawImage(panorama,x,Math.ceil(camera.horizon)-h,period,h+1);
  }

  function draw(ctx,state,camera) {
    if (!terrain || terrain.length!==state.length) terrain = paintTerrain(state.length);
    ctx.imageSmoothingEnabled = false;
    drawSky(ctx,camera);
    const width = ctx.canvas.width;
    const topRow = Math.ceil(camera.horizon);
    const rows = ctx.canvas.height-topRow;
    let ground=groundBuffers.get(ctx);
    if (!ground || ground.image.width!==width || ground.image.height!==rows) {
      const image=ctx.createImageData(width,rows);
      ground={image,pixels:new Uint32Array(image.data.buffer)};
      groundBuffers.set(ctx,ground);
    }
    const groundPixels=ground.pixels;
    const {levels, left, top} = terrain;
    let index = 0;
    // Every row intersects the flat ground at one depth. Walking a world-space
    // scanline matches the projection used for car tyres and roadside billboards.
    for (let row=0; row<rows; row++) {
      const depth = camera.height*camera.focal/(topRow+row+.5-camera.horizon);
      const span = depth/camera.focal;
      const level = Math.min(levels.length-1, Math.max(0, Math.floor(Math.log2(span*1.5))));
      const {pixels, width:mapWidth, height:mapHeight, texelsPerPixel} = levels[level];
      const dx = camera.cosine*span*texelsPerPixel, dy = camera.sine*span*texelsPerPixel;
      let x = (camera.x + camera.sine*depth - left)*texelsPerPixel - (width/2-.5)*dx;
      let y = (camera.y - camera.cosine*depth - top)*texelsPerPixel - (width/2-.5)*dy;
      for (let col=0; col<width; col++,x+=dx,y+=dy) {
        const u = Math.max(0,Math.min(mapWidth-1,Math.floor(x)));
        const v = Math.max(0,Math.min(mapHeight-1,Math.floor(y)));
        groundPixels[index++] = pixels[v*mapWidth+u];
      }
    }
    ctx.putImageData(ground.image,0,topRow);
    // Sea haze makes the last rows of the distant coast recede into the sky.
    const hazeRows=Math.max(2,Math.round(ctx.canvas.height*.04));
    for(let row=0; row<hazeRows; row++) {
      ctx.fillStyle='rgba(192,208,183,'+((1-row/hazeRows)*.756)+')';
      ctx.fillRect(0,topRow+row,width,1);
    }
  }

  function palmSprite(ctx,flipped) {
    ctx.save();
    if (flipped) ctx.scale(-1,1);
    polygon(ctx,[[-4,0],[3,0],[3,-16],[6,-39],[9,-55],[6,-56],[2,-42],[-2,-20]],'#725b48');
    polygon(ctx,[[-3,0],[-1,-20],[4,-43],[7,-55],[7,-52],[4,-34],[1,-10],[0,-1]],'#b29264');
    for (let z=4;z<48;z+=6) rect(ctx,-2+z*.15,-z,4,1,'#8c7053');
    const crown=[7,-54];
    function frond(endX,endY,arch,color,underside) {
      const points=[];
      for (let i=0;i<=14;i++) {
        const t=i/14;
        points.push([crown[0]+(endX-crown[0])*t,crown[1]+(endY-crown[1])*t-4*arch*t*(1-t)]);
      }
      const edge=[];
      for (let i=13;i>0;i--) {
        const t=i/14, n=points[i];
        const drop=Math.sin(Math.PI*t)*(i%2? 4.7 : 2.0);
        edge.push([n[0]+(endX<crown[0]?-1:1)*drop*.45,n[1]+drop]);
      }
      polygon(ctx,[...points,...edge],color);
      polygon(ctx,[points[0],points[5],points[10],[points[5][0],points[5][1]+1.2]],underside);
    }
    frond(-16,-65,4,'#447d70','#62967a'); frond(26,-66,4,'#598a73','#9aa778');
    frond(-25,-47,11,'#417965','#779b6b'); frond(32,-48,10,'#407665','#74a26d');
    frond(-10,-35,10,'#376956','#709263'); frond(22,-34,10,'#3c745e','#628f61');
    frond(-19,-56,9,'#649564','#a8b77a'); frond(27,-57,7,'#759a65','#aec180');
    rect(ctx,5,-54,4,3,'#8d8253');
    ctx.restore();
  }

  function cabinSprite(ctx,blue) {
    const roof = blue?'#587f79':'#aa5d49';
    const sun = blue?'#84a49b':'#df9671';
    polygon(ctx,[[-24,-27],[-16,-36],[19,-36],[29,-25],[18,-21],[-24,-22]],roof);
    polygon(ctx,[[-24,-27],[-15,-37],[18,-37],[10,-27]],sun);
    rect(ctx,-24,-25,41,24,'#efc599');
    polygon(ctx,[[17,-26],[29,-24],[29,-2],[17,-1]],'#bf9b76');
    rect(ctx,-26,-27,44,3,'#725a4a');
    rect(ctx,-20,-21,10,9,'#638b8a'); rect(ctx,-9,-20,1,8,'#9cb7a5');
    rect(ctx,-2,-21,9,20,'#4d766e'); rect(ctx,0,-19,5,9,'#72948a');
    rect(ctx,20,-19,5,7,'#69857c');
    for(let x=-22;x<17;x+=5) rect(ctx,x,-13,5,3,(x+22)%10===0?'#ece1b9':roof);
    rect(ctx,-22,-10,37,1,'#a9886d'); rect(ctx,-24,-1,43,2,'#96836b');
  }

  function makeSprite(kind) {
    const landmark = RaceLandmarks.makeSprite(kind);
    if (landmark) return landmark;
    const bitmap = document.createElement('canvas');
    bitmap.width=76;
    bitmap.height=76;
    const ctx=bitmap.getContext('2d');
    ctx.translate(38,74);
    if (kind==='palm' || kind==='palmLeft') palmSprite(ctx,kind==='palmLeft');
    else if(kind==='hut' || kind==='blueHut') cabinSprite(ctx,kind==='blueHut');
    else if (kind==='post') {
      rect(ctx,-1,-10,3,10,'#e8dbc0'); rect(ctx,-1,-8,3,3,'#ad634f'); rect(ctx,1,-10,1,10,'#a79b82');
    } else {
      rect(ctx,-1,-16,3,16,'#7b8074');
      rect(ctx,-9,-23,18,12,'#575c50'); rect(ctx,-8,-22,16,10,'#edc981');
      const dir=kind==='right'?1:-1;
      for(let y=0;y<7;y++) {
        const x=dir*(3-Math.abs(y-3));
        rect(ctx,x-5,-21+y,3,1,'#515c50'); rect(ctx,x+1,-21+y,3,1,'#515c50');
      }
    }
    return bitmap;
  }

  const sprites=new Map();
  let details;
  let bridges;
  let blocks;

  function bridgeStructure(first, last) {
    const groups = [];
    function vertex(s,lane,z) { return { ...RaceTrack.point(s,lane), z }; }
    function assembly(s, build) {
      const beams = [];
      function beam(a,b,thickness,color) {
        beams.push({a:vertex(...a), b:vertex(...b), thickness, color});
      }
      build(beam);
      groups.push({ s, point:RaceTrack.point(s), beams });
    }
    const iron = '#a45c47', lit = '#d78760', deep = '#714f44';
    for (let s=first; s<last; s+=16) {
      const end=Math.min(last,s+16);
      assembly((s+end)/2, beam => {
        for (const side of [-1,1]) {
          const lane=side*1.96;
          beam([s,lane,1],[s,lane,12],2.5,'#647578');
          beam([s,lane,6],[end,lane,6],1.5,'#73868a');
          beam([s,lane,12],[end,lane,12],2.1,'#c2c4b4');
        }
      });
    }
    for (const tower of [first+100,last-104]) {
      assembly(tower,beam => {
        for (const side of [-1,1]) {
          const foot=side*2.04, top=side*1.84;
          beam([tower,foot,0],[tower,top,126],10.8,deep);
          beam([tower-.75,foot,1],[tower-.75,top,126],8.3,iron);
          beam([tower-1,foot-.042,3],[tower-1,top-.042,126],2,lit);
          beam([tower,top-.02,126],[tower,top+.02,126],11.5,lit);
        }
        beam([tower,-1.87,96],[tower,1.87,96],4.8,deep);
        beam([tower,-1.86,108],[tower,1.86,108],4.8,iron);
        beam([tower,-1.86,110],[tower,1.86,110],1.6,lit);
        for (let i=0;i<8;i++) {
          const x=-1.86+i*.465;
          beam([tower,x,i%2?97:107],[tower,x+.465,i%2?107:97],2,iron);
        }
      });
      for (const side of [-1,1]) for (const direction of [-1,1]) {
        for (let i=0;i<4;i++) {
          const anchor=tower+direction*(28+i*23);
          assembly((anchor+tower)/2,beam=>{
            beam([tower,side*1.85,100+i*6],[anchor,side*1.98,8],1.35,'#8e8071');
          });
        }
      }
    }
    return groups;
  }

  // Screen-space width still comes from the beam's world-space thickness.
  // Clip its near endpoint before projecting, e.g. when driving under a tower.
  function drawBeam(ctx,camera,beam) {
    let a=camera.project(beam.a,beam.a.z), b=camera.project(beam.b,beam.b.z);
    if (a.depth<camera.near && b.depth<camera.near) return;
    if (a.depth<camera.near || b.depth<camera.near) {
      const t=(camera.near-a.depth)/(b.depth-a.depth);
      const near=camera.project({x:beam.a.x+t*(beam.b.x-beam.a.x),y:beam.a.y+t*(beam.b.y-beam.a.y)},
        beam.a.z+t*(beam.b.z-beam.a.z));
      if(a.depth<camera.near) a=near; else b=near;
    }
    const dx=b.x-a.x, dy=b.y-a.y, length=Math.hypot(dx,dy);
    if (length<.08) return;
    const ra=Math.max(.35,a.scale*beam.thickness*.5), rb=Math.max(.35,b.scale*beam.thickness*.5);
    const ux=-dy/length, uy=dx/length;
    polygon(ctx,[[a.x+ux*ra,a.y+uy*ra],[b.x+ux*rb,b.y+uy*rb],
      [b.x-ux*rb,b.y-uy*rb],[a.x-ux*ra,a.y-uy*ra]],beam.color);
  }

  function townBlocks(first,last) {
    const objects=[];
    const crossings=[first+87,first+345,first+563];
    for (const side of [-1,1]) {
      let index=0;
      for(let s=first+5+(side<0?12:0);s<last-15;s+=43+Math.round(noise(index+76)*13)) {
        index++;
        if(crossings.some(cross=>s>cross-16 && s<cross+39)) continue;
        const style=(index+(side<0?0:2))%4;
        const centre=RaceTrack.point(s,side*(2.23+noise(index+23)*.23));
        const sn=Math.sin(centre.heading), cs=Math.cos(centre.heading);
        const width=51+noise(index+32)*22, depth=35+noise(index+49)*20;
        const height=[53,72,59,83][style];
        function corner(along,out) {
          return { x:centre.x+along*sn+out*side*cs, y:centre.y-along*cs+out*side*sn };
        }
        const corners=[corner(-width/2,0),corner(width/2,0),corner(width/2,depth),corner(-width/2,depth)];
        objects.push({s,centre:corner(0,depth/2),height,corners,style,side});
      }
    }
    return objects;
  }

  const facades=new Map();
  function drawBlock(ctx,camera,block,width) {
    const points=block.corners.map(p=>camera.project(p));
    if(points.every(p=>p.depth<camera.near)) return;
    const top=points.map(p=>[p.x,p.y-block.height*p.scale]);
    if(camera.height>block.height && points.every(p=>p.depth>camera.near)) polygon(ctx,top,'#a29c8b');
    for(let wall=0;wall<4;wall++) {
      const next=(wall+1)%4, a=block.corners[wall], b=block.corners[next];
      // Only the two camera-facing walls of a block can be seen at once.
      if (((b.x-a.x)*(camera.y-a.y)-(b.y-a.y)*(camera.x-a.x))*block.side>=0) continue;
      let p=points[wall], q=points[next], u=0, v=1;
      if(p.depth<camera.near && q.depth<camera.near) continue;
      if(p.depth<camera.near || q.depth<camera.near) {
        const t=(camera.near-p.depth)/(q.depth-p.depth);
        const near=camera.project({x:a.x+t*(b.x-a.x),y:a.y+t*(b.y-a.y)});
        if(p.depth<camera.near) { p=near; u=t; } else { q=near; v=t; }
      }
      if(p.x>q.x) { [p,q]=[q,p]; [u,v]=[v,u]; }
      if(q.x<0 || p.x>width || q.x-p.x<.28) continue;
      const key=block.style*2+(wall===0?0:1);
      if(!facades.has(key)) facades.set(key,RaceLandmarks.facade(block.style,wall===0));
      const image=facades.get(key);
      const span=q.x-p.x;
      const first=Math.max(0,Math.floor(p.x)), end=Math.min(width,Math.ceil(q.x));
      // Vertical walls project to vertical columns. Interpolate inverse depth
      // to keep shop windows and awnings attached as the driver passes them.
      for(let x=first;x<end;x+=2) {
        const strip=Math.min(2,end-x);
        const t=clamp01((x+strip*.5-p.x)/span);
        const scale=p.scale+(q.scale-p.scale)*t;
        const texel=((1-t)*u*p.scale+t*v*q.scale)/scale;
        const sx=Math.min(image.width-1,Math.max(0,Math.floor(texel*image.width)));
        const y=camera.horizon+(camera.height-block.height)*scale;
        ctx.drawImage(image,sx,0,1,image.height,x,Math.floor(y),strip,
          Math.max(1,Math.ceil(camera.horizon+camera.height*scale)-Math.floor(y)));
      }
    }
  }

  function clamp01(x) { return Math.max(0,Math.min(1,x)); }

  function roadside(length) {
    const objects=[];
    function add(s,lane,kind,size=1) {
      objects.push({s, point:RaceTrack.point(s,lane),kind,size});
    }
    for (const [s,lane,kind,size] of [
      [-30,2.65,'palm',.77], [43,3.45,'hut',1.06], [100,-3.6,'trawler',1.02],
      [163,-2.8,'crane',.99], [190,-2.27,'crates',.92], [234,3.02,'blueHut',1.06],
      [259,2.48,'palmLeft',.74], [323,2.88,'crane',.81], [347,2.49,'crates',1.14],
      [367,3.65,'hut',1.16], [436,-3.55,'trawler',.85], [455,2.5,'palm',.8],
      [508,-2.16,'workBoard',.97], [558,-2.82,'rocks',.83], [598,-2.98,'excavator',1.07],
      [666,-2.36,'workBoard',.83], [720,2.2,'workBoard',.95], [801,2.97,'excavator',.99],
      [832,2.54,'rocks',.74], [898,2.23,'workBoard',.82], [977,-2.8,'rocks',.97],
      [1033,-2.95,'rocks',1.14], [1285,-5.75,'trawler',.84], [1470,6.50,'trawler',.72],
      [1669,-3.85,'clockTower',1.05], [1973,3.95,'clockTower',1.16], [2296,-3.75,'palmLeft',.88],
      [2365,-2.95,'rocks',1.14], [2402,2.65,'palm',.89], [2454,-3.28,'rocks',1.36],
      [2491,3.1,'blueHut',.78], [2552,-2.75,'rocks',1.15], [2640,-3.62,'trawler',.91],
      [2698,2.7,'palmLeft',.96], [2755,-3.48,'lighthouse',1.30], [2761,-2.58,'rocks',1.24],
      [2783,-3.26,'blueHut',.74], [2836,2.9,'palm',.8], [2885,-2.47,'rocks',.91],
      [2963,-3.18,'rocks',1.27], [3016,2.64,'palmLeft',.87], [3055,-2.62,'rocks',1.18],
      [length-104,2.34,'finishFlag',.76], [length-75,-2.38,'finishFlag',.80],
      [length-42,2.24,'finishFlag',.9], [length,-2.26,'finishFlag',1], [length,2.3,'finishFlag',1],
      [length+120,-3.3,'rocks',1.15], [length+144,3.1,'palm',.85]
    ]) add(s,lane,kind,size);
    const [, , bridge, town, cape] = RaceTrack.sectors;
    for(let s=town.start+12;s<cape.start;s+=60) {
      add(s,1.94,'streetLamp',.92);
      add(s+22,-1.94,'streetLampLeft',.92);
    }
    for (let s=-210,i=0;s<length+195;s+=25,i++) {
      if(s>=bridge.start && s<cape.start) continue;
      const change=RaceTrack.heading(s+20)-RaceTrack.heading(s-20);
      for(const side of [-1,1]) {
        const onCurve=Math.abs(change)>.14 && side===-Math.sign(change) && i%2===0;
        add(s,side*1.68,onCurve ? (change>0?'right':'left') : 'post');
      }
    }
    return objects;
  }

  function scenery(state,camera) {
    if (!details) {
      const [, , bridge, town, cape] = RaceTrack.sectors;
      details=roadside(state.length);
      bridges=bridgeStructure(bridge.start+8,town.start-38);
      blocks=townBlocks(town.start,cape.start);
    }
    const result=[];
    const width=camera.width||400, height=camera.heightPixels||300;
    for(const group of bridges) {
      if(Math.abs(group.s-state.s)>690) continue;
      const depth=camera.project(group.point).depth;
      if(depth<-150 || depth>1040) continue;
      result.push({depth,draw(ctx){for(const beam of group.beams) drawBeam(ctx,camera,beam);}});
    }
    for(const block of blocks) {
      if(Math.abs(block.s-state.s)>650) continue;
      const p=camera.project(block.centre);
      if(p.depth<-70 || p.depth>940) continue;
      if(p.depth>90 && (p.x < -75*p.scale || p.x>width+75*p.scale)) continue;
      result.push({depth:p.depth,draw(ctx){drawBlock(ctx,camera,block,width);}});
    }
    for(const object of details) {
      if(Math.abs(object.s-state.s)>620) continue;
      const p=camera.project(object.point,0);
      if(p.depth<camera.near || p.depth>820) continue;
      const scale=p.scale*object.size;
      if(!sprites.has(object.kind)) sprites.set(object.kind,makeSprite(object.kind));
      const sprite=sprites.get(object.kind);
      const w=sprite.width*scale, h=sprite.height*scale;
      if(p.x+w/2<0 || p.x-w/2>width || p.y-h>height || p.y<0) continue;
      result.push({depth:p.depth,draw(ctx){
        ctx.imageSmoothingEnabled=false;
        ctx.drawImage(sprite,Math.round(p.x-w/2),Math.round(p.y-(sprite.height-2)*scale),
          Math.max(1,Math.round(w)),Math.max(1,Math.round(h)));
      }});
    }
    return result;
  }

  window.RaceScene=Object.freeze({draw,scenery});
})();
