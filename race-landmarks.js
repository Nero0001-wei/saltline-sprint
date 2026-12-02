(() => {
  'use strict';

  // Stamps share the road scene's units. Their local origin meets the ground.
  const width = 128, height = 128;

  function box(ctx, x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }

  function face(ctx, points, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i]);
    ctx.closePath();
    ctx.fill();
  }

  function line(ctx, x, y, endX, endY, color, thickness = 1) {
    const steps = Math.max(Math.abs(endX - x), Math.abs(endY - y), 1);
    ctx.fillStyle = color;
    for (let i = 0; i <= steps; i++) {
      ctx.fillRect(Math.round(x + (endX - x) * i / steps),
        Math.round(y + (endY - y) * i / steps), thickness, thickness);
    }
  }

  function trawler(ctx) {
    const rig = '#455753', cable = '#677772';
    box(ctx, -43, -1, 81, 2, '#599497');
    box(ctx, -37, 1, 56, 1, '#92bdb0');
    line(ctx, -4, -61, -4, -13, rig, 2);
    line(ctx, -4, -60, 17, -18, cable);
    line(ctx, -4, -57, -38, -20, cable);
    line(ctx, -7, -47, 20, -44, rig, 2);
    line(ctx, 19, -43, 26, -20, cable);
    face(ctx, [[-2,-60],[12,-57],[4,-54],[-2,-55]], '#c9664e');
    // The orange net hangs below the gantry. Open mesh keeps the rigging light.
    for (let i = 0; i < 5; i++) {
      line(ctx, 5+i*3, -42, 11+i*2, -25, '#ae8761');
      line(ctx, 6, -39+i*2, 19, -38+i*3, '#a17b5c');
    }
    box(ctx,-23,-36,5,12,rig); box(ctx,-24,-37,7,3,'#b87654');
    face(ctx,[[-31,-22],[-27,-32],[-8,-32],[-3,-23]],'#eee2c4');
    box(ctx,-30,-33,24,3,'#42605f');
    box(ctx,-25,-29,7,6,'#4b7377'); box(ctx,-16,-29,6,6,'#6b9794');
    box(ctx,-32,-22,29,5,'#d5bd93');
    for (const x of [-34,-4,11,27]) box(ctx,x,-21,1,6,rig);
    line(ctx,-35,-21,28,-21,rig);
    face(ctx,[[-46,-19],[-32,-17],[24,-17],[45,-24],[36,-9],[23,-3],[-33,-3],[-42,-9]],'#354f55');
    face(ctx,[[-43,-17],[-31,-14],[24,-14],[42,-21],[39,-15],[24,-10],[-33,-10]],'#b8634c');
    line(ctx,-37,-8,23,-8,'#ece1bf'); line(ctx,23,-8,37,-13,'#e0d5b6');
    for (const x of [-24, 12]) {
      box(ctx,x,-17,6,8,'#263f43'); box(ctx,x+2,-16,2,3,'#a78d76');
    }
  }

  function crane(ctx) {
    const steel = '#446366', shade = '#304d52', sun = '#7fa59b';
    box(ctx,-26,-3,40,3,'#827864');
    for (const x of [-19, 5]) {
      box(ctx,x,-39,5,36,shade); box(ctx,x,-39,2,33,steel);
      box(ctx,x-3,-6,10,4,'#a99b7f');
    }
    line(ctx,-17,-9,6,-31,steel,2); line(ctx,-17,-32,6,-9,steel,2);
    box(ctx,-24,-38,41,6,shade); box(ctx,-24,-39,41,2,sun);
    box(ctx,-20,-57,22,18,steel); box(ctx,-22,-59,26,3,shade);
    box(ctx,-17,-54,6,7,'#b5c9b9'); box(ctx,-9,-54,7,7,'#87aca8');
    box(ctx,-19,-44,20,2,sun);
    line(ctx,-10,-60,-5,-72,shade,3);
    line(ctx,-5,-72,43,-86,steel,3); line(ctx,-8,-59,43,-84,shade,3);
    for (let i=0; i<5; i++) {
      const x = -3+i*8, y = -71-i*2;
      line(ctx,x,y,x+6,y+5-i,sun,2);
    }
    line(ctx,-6,-72,42,-86,sun);
    box(ctx,42,-87,5,5,shade);
    line(ctx,44,-82,44,-36,'#566560'); box(ctx,41,-37,7,2,shade);
    line(ctx,42,-35,35,-28,steel); line(ctx,47,-35,53,-28,steel);
    box(ctx,32,-28,25,12,'#aa6b4f'); box(ctx,32,-28,25,3,'#db9d6e');
    for (let x=35; x<56; x+=4) box(ctx,x,-24,1,7,'#875a49');
  }

  function crates(ctx) {
    for (const [x,y] of [[-20,-12],[1,-12],[-10,-24]]) {
      box(ctx,x,y,19,12,'#8d624e'); box(ctx,x+1,y,17,2,'#d69a66');
      box(ctx,x+2,y+2,2,9,'#bc875e'); box(ctx,x+15,y+2,2,9,'#bc875e');
      line(ctx,x+4,y+9,x+13,y+3,'#ba885f');
    }
  }

  function excavator(ctx) {
    const deep = '#414b48', body = '#e3a04e', sun = '#f4c770', shadow = '#b67943';
    face(ctx,[[-45,-2],[-12,-6],[36,-5],[52,-2],[44,0],[-34,0]],'#93826b');
    face(ctx,[[-35,-13],[-4,-13],[1,-9],[0,-4],[-5,-2],[-35,-2],[-40,-5],[-40,-9]],deep);
    box(ctx,-35,-10,29,5,'#63655b');
    for (let x=-33; x<-5; x+=7) box(ctx,x,-10,4,4,'#353f3e');
    box(ctx,-37,-4,34,1,'#888274');
    face(ctx,[[-42,-26],[-27,-29],[-10,-25],[-3,-22],[0,-16],[-6,-12],[-39,-13]],body);
    box(ctx,-39,-23,12,3,shadow); box(ctx,-39,-18,12,2,shadow);
    face(ctx,[[-22,-26],[-19,-42],[-7,-43],[-1,-40],[3,-24],[-4,-20]],deep);
    face(ctx,[[-17,-39],[-14,-40],[-8,-40],[-8,-27],[-19,-27]],'#99bcba');
    face(ctx,[[-6,-39],[-3,-37],[0,-27],[-6,-27]],'#618a8a');
    box(ctx,-19,-43,16,2,sun);
    face(ctx,[[-4,-23],[1,-29],[20,-62],[26,-64],[29,-59],[24,-51],[5,-19]],shadow);
    face(ctx,[[-2,-26],[19,-62],[24,-64],[26,-61],[23,-55],[3,-23]],body);
    line(ctx,0,-33,14,-55,deep,3); line(ctx,2,-34,16,-56,'#b6c1ad');
    face(ctx,[[24,-63],[29,-62],[45,-31],[46,-24],[41,-22],[39,-30],[22,-57]],body);
    line(ctx,30,-56,42,-34,shadow,3);
    line(ctx,28,-56,39,-33,deep,2); line(ctx,39,-33,42,-25,'#c2c7b1');
    box(ctx,23,-61,4,4,deep); box(ctx,-2,-27,4,4,deep);
    face(ctx,[[41,-25],[46,-25],[49,-18],[47,-11],[40,-7],[31,-8],[26,-12],[36,-12],[41,-17]],deep);
    line(ctx,31,-9,40,-8,'#788271');
  }

  function workBoard(ctx) {
    box(ctx,-9,-19,3,19,'#655e51'); box(ctx,7,-19,3,19,'#655e51');
    box(ctx,-15,-24,32,12,'#5c5449'); box(ctx,-14,-23,30,9,'#edbd67');
    for (const x of [-10,0,10]) {
      face(ctx,[[x,-22],[x+4,-22],[x-1,-15],[x-5,-15]],'#986044');
    }
    for (const x of [-12,10]) {
      box(ctx,x,-27,4,4,'#a4663e'); box(ctx,x+1,-28,2,3,'#f5cd74');
    }
  }

  function rocks(ctx) {
    face(ctx,[[-28,0],[-26,-6],[-18,-12],[-5,-11],[0,-9],[3,-18],[13,-24],[24,-21],[29,-9],[36,-6],[38,0]],'#777c73');
    face(ctx,[[-26,-6],[-18,-12],[-5,-11],[-12,-6]],'#afa995');
    face(ctx,[[1,-9],[3,-18],[13,-24],[22,-21],[11,-17],[7,-9]],'#b6ad96');
    face(ctx,[[24,-21],[29,-9],[36,-6],[19,-6],[15,-11]],'#909486');
    line(ctx,-21,-2,-8,-2,'#8c9383'); line(ctx,13,-4,24,-5,'#676e68');
  }

  function lighthouse(ctx) {
    const warm = '#eee2c4', whiteShade = '#bbbaaa', red = '#bd5847', darkRed = '#904b41';
    rocks(ctx);
    face(ctx,[[-12,-10],[-8,-87],[8,-87],[13,-10]],warm);
    face(ctx,[[4,-87],[8,-87],[13,-10],[5,-10]],whiteShade);
    for (const [top,left,right] of [[-69,-9,9],[-39,-10,11]]) {
      face(ctx,[[left,top],[right,top],[right+1,top+13],[left-1,top+13]],red);
      face(ctx,[[5,top],[right,top],[right+1,top+13],[5,top+13]],darkRed);
    }
    for (const y of [-78,-50,-22]) { box(ctx,-3,y,3,6,'#596767'); box(ctx,-3,y,1,2,'#8fa9a1'); }
    box(ctx,-4,-20,7,10,'#805d4a');
    box(ctx,-12,-90,25,4,'#49595b');
    for (let x=-13;x<=13;x+=5) box(ctx,x,-95,1,6,'#506265');
    box(ctx,-14,-95,29,1,'#506265');
    box(ctx,-8,-106,17,15,'#405556'); box(ctx,-6,-104,13,11,'#f4d281');
    box(ctx,-2,-104,4,10,'#fff0ad'); box(ctx,4,-104,1,12,'#657875');
    face(ctx,[[-12,-106],[-7,-110],[-1,-113],[2,-113],[12,-106]],red);
    box(ctx,-12,-106,25,2,darkRed); box(ctx,0,-117,2,5,'#5d6059');
    box(ctx,-14,-12,29,3,'#9f9d8d');
  }

  function finishFlag(ctx) {
    box(ctx,-2,-47,3,47,'#555f59'); box(ctx,-1,-47,1,47,'#a7ab92');
    for (let col=0; col<6; col++) for (let row=0; row<4; row++) {
      const fold = col>3 ? 2 : col>1 ? 1 : 0;
      box(ctx,1+col*4,-46+row*4+fold,4,4,(col+row)%2 ? '#475953' : '#f6e6bf');
    }
    box(ctx,-2,-49,3,3,'#deac62');
  }

  function streetLamp(ctx,mirror) {
    ctx.save();
    ctx.scale(mirror?-1:1,1);
    box(ctx,-2,-58,3,58,'#455c5c');
    box(ctx,-1,-57,1,56,'#7c9085');
    box(ctx,-4,-6,7,6,'#6e776d');
    line(ctx,-1,-55,-6,-63,'#455c5c',2);
    box(ctx,-15,-63,10,2,'#455c5c');
    face(ctx,[[-19,-62],[-10,-62],[-8,-59],[-20,-59]],'#4e6464');
    box(ctx,-18,-59,9,2,'#f4ce83');
    ctx.restore();
  }

  function clockTower(ctx) {
    const brick='#b96c51', shadow='#925f4f', cream='#f0d6a4';
    box(ctx,-17,-83,32,83,brick); box(ctx,7,-83,9,83,shadow);
    for(let y=-48;y<-8;y+=13) {
      box(ctx,-12,y,4,8,'#664f48'); box(ctx,-4,y,4,8,'#664f48');
    }
    box(ctx,-20,-84,39,4,cream); box(ctx,-19,-54,37,3,cream);
    box(ctx,-15,-79,19,19,'#795f4d'); box(ctx,-13,-77,15,15,cream);
    line(ctx,-6,-70,-6,-75,'#435453'); line(ctx,-6,-70,-1,-68,'#435453');
    box(ctx,-15,-93,29,9,'#b98f67'); box(ctx,-19,-94,36,3,cream);
    face(ctx,[[-17,-94],[-4,-112],[1,-118],[6,-105],[17,-94]],'#598b80');
    face(ctx,[[1,-118],[6,-105],[17,-94],[6,-94]],'#426e69');
    box(ctx,0,-123,2,7,'#6f705f');
  }

  const painters = {trawler, crane, crates, excavator, workBoard, rocks, lighthouse, finishFlag, clockTower,
    streetLamp: ctx=>streetLamp(ctx,false), streetLampLeft: ctx=>streetLamp(ctx,true)};

  // The street renderer maps these small original pixel textures onto the
  // actual faces of each block. The seaward facade carries the storefront.
  function facade(style,front) {
    const image=document.createElement('canvas');
    image.width=front?80:48;
    image.height=82;
    const ctx=image.getContext('2d'), w=image.width;
    const palettes=[
      ['#cf9874','#ad7c60','#e2ac87','#527c73','#f2dbae'],
      ['#b7c3b0','#94a79b','#e2d9b8','#986148','#f0d2a2'],
      ['#debd8f','#b19b79','#ebce9e','#648785','#ecd8b2'],
      ['#aebbbb','#829a9a','#c9cbc0','#a66855','#e6d5ab']
    ];
    const [sun,shade,trim,awning,cloth]=palettes[style];
    box(ctx,0,0,w,82,front?sun:shade);
    box(ctx,0,0,w,3,trim); box(ctx,0,4,w,2,'#77796e');
    box(ctx,0,7,w,2,front?trim:sun);
    const start=style===3?10:9, spacing=front?15:16;
    for(let row=0;row<3;row++) {
      const y=12+row*14;
      for(let x=start-4;x<w-7;x+=spacing) {
        box(ctx,x-1,y-1,10,11,front?trim:sun);
        box(ctx,x,y,8,9,front?'#556d71':'#526669');
        box(ctx,x+1,y+1,4,4,'#81a3a1');
        box(ctx,x+4,y,1,9,shade);
        if((x+row+style)%4===0) box(ctx,x,y,8,3,cloth);
        box(ctx,x-2,y+9,12,2,front?shade:'#78877f');
        if(style===1 && front) {
          box(ctx,x-2,y+7,12,1,'#658075');
          for(let k=0;k<3;k++) box(ctx,x-1+k*4,y+7,1,3,'#758778');
        }
      }
    }
    box(ctx,0,53,w,3,trim);
    if(front) {
      box(ctx,2,56,w-4,21,'#566860');
      for(let x=4;x<w-5;x+=17) {
        box(ctx,x,62,14,11,'#52797c');
        box(ctx,x+1,63,11,2,'#87aca7');
        box(ctx,x,74,14,3,awning);
      }
      box(ctx,0,58,w,7,awning);
      for(let x=1;x<w;x+=10) box(ctx,x,58,4,6,cloth);
      for(let x=0;x<w;x+=10) box(ctx,x,64,6,2,awning);
      box(ctx,w-20,64,11,17,'#435f61'); box(ctx,w-18,65,7,9,'#799b97');
    } else {
      box(ctx,w-21,61,13,18,'#566a67'); box(ctx,w-19,64,9,8,'#82978d');
      box(ctx,3,9,2,67,'#82877c');
    }
    box(ctx,0,79,w,3,'#898578');
    return image;
  }

  function makeSprite(kind) {
    if (!Object.hasOwn(painters, kind)) return null;
    const sprite = document.createElement('canvas');
    sprite.width = width;
    sprite.height = height;
    const ctx = sprite.getContext('2d');
    ctx.translate(width / 2, height - 2);
    painters[kind](ctx);
    return sprite;
  }

  window.RaceLandmarks = Object.freeze({makeSprite,facade});
})();
