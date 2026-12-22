(() => {
  'use strict';

  const stage = document.querySelector('#stage');
  const labelLayer = document.querySelector('#labels');
  const T = THREE;
  const scene = new T.Scene();
  scene.background = new T.Color('#e9eee7');
  let renderer;
  try {
    renderer = new T.WebGLRenderer({antialias:true});
  } catch {
    labelLayer.remove();
    stage.textContent = 'Este navegador precisa de WebGL para girar a maquete. As imagens do estudo também estão disponíveis.';
    stage.classList.add('error');
    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.outputColorSpace = T.SRGBColorSpace;
  stage.prepend(renderer.domElement);
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, .1, 130);
  scene.add(new T.HemisphereLight('#f7fcff', '#a3a395', 2.25));
  const sun = new T.DirectionalLight('#fff2d5', 2.05);
  sun.position.set(-18, 35, -10);
  sun.target.position.set(8.5, 0, 14);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, {left:-30, right:30, top:31, bottom:-31, near:1, far:88});
  sun.shadow.bias = -.00018;
  sun.shadow.normalBias = .035;
  scene.add(sun, sun.target);

  function material(color, props = {}) {
    return new T.MeshStandardMaterial({color, roughness:.85, ...props});
  }

  function pavement(colors, repeatX, repeatY, grout) {
    const art = document.createElement('canvas');
    art.width = art.height = 256;
    const ctx = art.getContext('2d');
    const tiles = 4;
    const size = art.width / tiles;
    ctx.fillStyle = grout;
    ctx.fillRect(0, 0, art.width, art.height);
    for (let row = 0; row < tiles; row++) {
      for (let col = 0; col < tiles; col++) {
        ctx.fillStyle = colors[(row * 11 + col * 7 + row * col) % colors.length];
        ctx.fillRect(col * size + 1, row * size + 1, size - 2, size - 2);
      }
    }
    const texture = new T.CanvasTexture(art);
    texture.colorSpace = T.SRGBColorSpace;
    texture.wrapS = texture.wrapT = T.RepeatWrapping;
    texture.repeat.set(repeatX, repeatY);
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return material('#ffffff', {map:texture});
  }

  const colors = {
    grass:material('#92a47a'), base:material('#737d67'), yard:material('#a8b584'),
    cement:material('#b7b6aa'), street:material('#4e5655'), white:material('#f2eee3'),
    perimeter:material('#b1aea1'), cap:material('#d4d0c0'), brick:material('#986044'),
    cream:material('#e1d5be'), stone:material('#9e9d8b'), line:material('#fcf0c8'),
    gate:material('#f0eee6'), metal:material('#475456'), glass:material('#a5cfd0'),
    roof:material('#8a9290'), plastic:material('#b9cbc1', {transparent:true, opacity:.67}),
    sofa:material('#657d6f'), fabric:material('#e9dfcc'), wood:material('#98734f'),
    door:material('#996a48'), teal:material('#577f79'), tank:material('#537583'),
    shrubs:material('#668052'), gravel:material('#c5be9f'),
    slate:pavement(['#577164','#61786a','#697d6c','#4e6b61','#657b70'], 3, 8, '#43594c'),
    ceramic:pavement(['#d2cbb9','#dcd5c3','#d7d1be'], 2, 3, '#b7b09e'),
    bedroom:pavement(['#b69a73','#c0a581','#bb9e78'], 2, 2, '#ab8c67'),
    wet:pavement(['#a9bcb7','#b3c4bd','#a3b6b0'], 2, 2, '#91a49e'),
    deck:pavement(['#ba946b','#c3a077','#bf996e','#b68e65'], 3, 1, '#a37b55'),
  };
  function group(parent) {
    const result = new T.Group();
    parent.add(result);
    return result;
  }

  const groundFloor = .165;
  const elements = new Map();

  function editable(id, name, parent, x, y, z, mode) {
    const pivot = new T.Vector3(x, y, z);
    const anchor = group(parent);
    anchor.position.copy(pivot);
    anchor.userData.elementId = id;
    const content = group(anchor);
    content.position.copy(pivot).negate();
    elements.set(id, {name, pivot, anchor, content, mode});
    return content;
  }

  const common = group(scene);
  const highBoundaries = group(common);
  const house = editable('casa', 'Casa e varandas', scene, 13.3, groundFloor, 12.2);
  const lower = group(house);
  const full = group(house);
  const houseRoof = group(house);
  const garage = editable('garagem', 'Garagem, rampa e carro', scene, 2.25, groundFloor, 4.3);
  const garageRoof = group(garage);
  const kennel = editable('canis', 'Canis e cobertura', scene, 2.23, .04, 9.94);
  const kennelRoof = group(kennel);
  const patio = editable('patio', 'Pátio de ardósia e banco', scene, 7.58, .04, 12.86);
  const passage = editable('corredor', 'Corredor lateral', scene, 4.45, .02, 16.55);
  const upperOption = group(house);
  const yardOption = editable('hidroFundos', 'Hidro e deck nos fundos', scene, 13.36, .125, 26.45, 'yard');
  const upperSpa = editable('hidroSuperior', 'Hidro no 2º andar', upperOption, 13.87, 3.02, 8.1, 'upper');
  const upperStairs = editable('escadaSuperior', 'Escada para o 2º andar', upperOption, 8.49, .11, 13, 'upper');
  const tanks = editable('caixas', 'Caixas-d’água', upperOption, 13.24, 2.91, 17.67, 'upper');

  function mesh(group, geometry, color, x, y, z, shadow = true) {
    const item = new T.Mesh(geometry, color);
    item.position.set(x, y, z);
    item.castShadow = shadow;
    item.receiveShadow = true;
    group.add(item);
    return item;
  }

  const unitBox = new T.BoxGeometry(1, 1, 1);
  function box(group, x, y, z, w, h, d, color, shadow = true) {
    const item = mesh(group, unitBox, color, x, y, z, shadow);
    item.scale.set(w, h, d);
    return item;
  }

  function slab(group, x1, z1, x2, z2, y, color, depth = .12) {
    return box(group, (x1+x2)/2, y-depth/2, (z1+z2)/2, x2-x1, depth, z2-z1, color, false);
  }

  function wall(group, x1, z1, x2, z2, base, height, color, width = .16) {
    const length = Math.hypot(x2-x1, z2-z1);
    const item = box(group, (x1+x2)/2, base+height/2, (z1+z2)/2, length, height, width, color);
    item.rotation.y = -Math.atan2(z2-z1, x2-x1);
    return item;
  }

  function cylinder(group, x, y, z, radius, height, color) {
    return mesh(group, new T.CylinderGeometry(radius, radius, height, 40), color, x, y, z);
  }

  function slope(group, x1, x2, z1, z2, y1, y2, color) {
    const length = Math.hypot(z2-z1, y2-y1);
    const item = box(group,(x1+x2)/2,(y1+y2)/2-.1,(z1+z2)/2,x2-x1,.20,length,color,false);
    item.rotation.x = -Math.atan2(y2-y1,z2-z1);
  }

  function stairs(group, x1, x2, z1, z2, bottom, top, count, color) {
    for (let i=0; i<count; i++) {
      const y = top+(bottom-top)*i/count;
      const start = z1+(z2-z1)*i/count;
      const end = z1+(z2-z1)*(i+1)/count;
      slab(group, x1, start, x2, end+.002, y, color, Math.max(.16,y-bottom+.15));
    }
  }

  function roof(group, x1, z1, x2, z2, y, color, drop = .18) {
    const width = x2-x1;
    const depth = z2-z1;
    const panel = box(group,(x1+x2)/2,y,(z1+z2)/2,width,.12,depth,color);
    panel.rotation.z = -Math.atan2(drop,width);
    for (let x=x1+.13; x<x2; x+=.25) {
      const rib = cylinder(group,x,y+.062+drop*(.5-(x-x1)/width),(z1+z2)/2,.038,depth,color);
      rib.rotation.x = Math.PI/2;
    }
  }

  function gate(group, x1, x2, y, z, height, color, solid = 0) {
    const center = (x1+x2)/2;
    if (solid) box(group, center, y+solid/2, z, x2-x1, solid, .07, color);
    for (let x=x1; x<=x2+.001; x+=(x2-x1)/16) {
      box(group, x, y+(height+solid)/2, z, .039, height-solid, .05, color);
    }
    for (const edge of [x1,x2]) box(group, edge, y+height/2, z, .085, height, .09, color);
    box(group, center, y+height, z, x2-x1, .085, .085, color);
    box(group, center, y+.07, z, x2-x1, .07, .085, color);
  }

  // Lote, nível da rua e acessos.
  slab(common,-.30,-.12,17.75,31.20,-.12,colors.base,.64);
  slab(common,.06,.04,17.52,30.98,-.065,colors.grass);
  slab(common,-2,-3.9,19.25,-.85,.89,colors.street,.32);
  slab(common,-2,-.86,19.25,.30,1.05,colors.cement,.28);
  for(let x=-1.7; x<18.6; x+=2) {
    box(common,x,.898,-2.62,.95,.012,.055,colors.line,false);
  }

  slab(garage,.30,.26,4.20,.85,1.05,colors.cement);
  slope(garage,.30,4.20,.85,5.1,1.05,groundFloor,colors.cement);
  slab(garage,.30,5.1,4.20,8.55,groundFloor,colors.cement);
  slab(common,4.35,.28,5.52,.95,1.05,colors.stone);
  stairs(common,4.35,5.52,.95,5.35,.02,1.05,10,colors.stone);
  slope(common,5.50,5.71,.94,5.32,1.80,.77,colors.brick);
  slab(common,5.49,.86,5.72,1.07,1.81,colors.cap,.07);
  wall(common,5.60,3.28,5.60,5.33,.02,.65,colors.brick,.2);
  slab(common,4.34,5.33,5.63,8.55,.025,colors.stone);
  gate(common,4.34,5.60,.025,5.4,1.66,colors.metal,.2);

  wall(common,.10,.29,.27,.29,1.05,1.70,colors.perimeter,.27);
  wall(common,5.64,.29,17.53,.29,1.05,1.70,colors.perimeter,.27);
  wall(common,5.64,.29,17.53,.29,2.75,.08,colors.cap,.34);
  gate(common,.29,5.60,1.05,.28,1.67,colors.gate,1.26);
  wall(common,.09,.40,.09,31.0,-.12,.75,colors.perimeter,.25);
  wall(common,17.54,.40,17.54,31.0,-.12,.85,colors.perimeter,.25);
  wall(common,.05,31.0,17.61,31.0,-.12,.88,colors.perimeter,.25);
  for (const [x1,z1,x2,z2] of [[.09,.40,.09,31],[17.54,.4,17.54,31],[.05,31,17.61,31]]) {
    wall(highBoundaries,x1,z1,x2,z2,.58,1.08,colors.perimeter,.25);
    wall(highBoundaries,x1,z1,x2,z2,1.66,.065,colors.cap,.31);
  }

  for(const x of [.38,4.07]) {
    for(const z of [1.08,4.42,8.37]) box(garage,x,1.30,z,.13,2.62,.13,colors.metal);
    wall(garage,x,.78,x,8.62,2.57,.12,colors.metal,.14);
  }
  roof(garageRoof,.17,.58,4.27,8.75,2.78,colors.roof);

  function car() {
    const paint=material('#527477');
    const tire=material('#29312f');
    box(garage,2.23,groundFloor+.44,5.83,1.66,.40,4.32,paint).rotation.x=-.07;
    box(garage,2.23,groundFloor+.76,5.98,1.53,.38,2.32,colors.glass).rotation.x=-.09;
    box(garage,2.23,groundFloor+.98,5.98,1.47,.09,1.82,paint).rotation.x=-.09;
    for (const x of [1.40,3.05]) {
      for (const z of [4.49,7.20]) {
        const wheel = cylinder(garage,x,groundFloor+.31+(z<5?.10:0),z,.31,.20,tire);
        wheel.rotation.z=Math.PI/2;
      }
    }
    for (const x of [1.71,2.73]) {
      box(garage,x,groundFloor+.48,3.66,.33,.09,.025,colors.white);
      box(garage,x,groundFloor+.36,8,.37,.09,.025,colors.brick);
    }
  }
  car();

  slab(kennel,.31,8.62,4.16,11.25,.04,colors.ceramic);
  for (const x of [.32,2.21,4.16]) wall(kennel,x,8.65,x,11.24,.04,.95,colors.brick,.12);
  wall(kennel,.32,11.23,4.16,11.23,.04,.95,colors.brick,.12);
  gate(kennel,.40,2.17,.04,8.67,1.25,colors.metal);
  gate(kennel,2.26,4.10,.04,8.67,1.25,colors.metal);
  for (const x of [.36,4.12]) {
    for (const z of [8.7,11.17]) box(kennel,x,.84,z,.095,1.68,.095,colors.metal);
  }
  roof(kennelRoof,.22,8.62,4.28,11.36,1.77,colors.plastic);
  kennelRoof.visible = false;

  // Pátio, varandas, passagem lateral e quintal.
  slab(patio,5.60,5.36,9.56,20.36,.045,colors.slate);
  wall(patio,5.65,8.75,5.65,19.95,.03,.48,colors.brick,.37);
  slab(patio,5.40,8.76,5.94,19.95,.55,colors.slate,.075);
  slab(passage,3.50,13.71,5.48,21.77,.03,colors.ceramic);
  wall(passage,3.40,13.73,3.40,21.70,.01,.72,colors.perimeter,.16);
  const passageWallTop = group(passage);
  wall(passageWallTop,3.40,13.73,3.40,21.70,.73,.68,colors.perimeter,.16);
  slab(passage,3.5,11.31,5.48,13.71,.025,colors.ceramic);
  slab(common,5.49,20.40,17.38,30.82,.012,colors.yard);
  slab(common,12.26,21.75,14.12,24.65,.045,colors.ceramic);
  slab(house,7.90,5.65,9.43,9.66,.17,colors.ceramic);
  slab(house,12.18,20.19,17.18,21.72,.17,colors.ceramic);
  for (const z of [5.73,9.57]) box(house,7.98,1.34,z,.10,2.35,.10,colors.wood);
  for (const x of [12.25,17.08]) box(house,x,1.34,21.61,.10,2.35,.10,colors.wood);
  roof(houseRoof,7.84,5.59,9.49,9.74,2.55,colors.roof);
  roof(houseRoof,12.07,20.12,17.28,21.80,2.53,colors.roof);
  box(house,16.68,.63,21.11,.70,.92,.68,colors.white);
  const washerDoor=cylinder(house,16.68,.64,21.46,.234,.045,colors.glass);
  washerDoor.rotation.x=Math.PI/2;
  box(house,16.68,1.00,21.46,.56,.10,.02,colors.metal);

  for (const [x,z] of [[6.3,27.1],[6.25,29.55],[16.55,29.85],[16.78,28.63],[6.38,22.85]]) {
    cylinder(common,x,.13,z,.27,.24,colors.brick);
    mesh(common,new T.IcosahedronGeometry(.42,1),colors.shrubs,x,.45,z).scale.set(1,.78,1);
  }

  // Piso e paredes com vãos. A vista aberta corta as paredes acima de 1,03 m.
  function room(x1,z1,x2,z2,color) {
    slab(house,x1,z1,x2,z2,groundFloor,color,.27);
  }

  room(9.36,4.16,17.29,9.70,colors.ceramic);
  room(9.36,9.70,11.36,12.97,colors.ceramic);
  room(11.36,9.70,12.75,16.48,colors.ceramic);
  room(12.75,9.70,17.29,12.98,colors.bedroom);
  room(12.75,12.98,17.29,16.48,colors.bedroom);
  room(9.36,12.98,11.36,16.48,colors.wet);
  room(9.36,16.48,17.29,20.24,colors.ceramic);

  function part(x1,z1,x2,z2) {
    wall(lower,x1,z1,x2,z2,groundFloor,1.03,colors.white);
    wall(full,x1,z1,x2,z2,1.195,1.58,colors.white);
  }

  function externalWindow(x,z,w,angle) {
    const window = box(full,x,1.72,z,w,.77,.21,colors.glass,false);
    window.rotation.y=angle;
    const trim = box(full,x,1.31,z,w+.12,.10,.27,colors.stone,false);
    trim.rotation.y=angle;
  }

  function horizontal(z,points) {
    for (let i=0;i<points.length;i+=2) part(points[i],z,points[i+1],z);
  }

  function vertical(x,points) {
    for (let i=0;i<points.length;i+=2) part(x,points[i],x,points[i+1]);
  }

  horizontal(4.20,[9.44,17.20]);
  vertical(9.42,[4.20,7.15,8.39,20.19]);
  vertical(17.20,[4.20,20.19]);
  horizontal(20.19,[9.42,14.09,15.12,17.20]);
  horizontal(9.70,[9.42,11.33,12.53,17.20]);
  vertical(12.75,[9.70,10.37,11.30,13.44,14.38,16.48]);
  horizontal(12.98,[9.42,11.38,12.75,17.20]);
  vertical(11.36,[12.98,13.65,14.53,16.48]);
  horizontal(16.48,[9.42,11.36,12.75,17.20]);
  externalWindow(14.6,4.12,2.18,0);
  externalWindow(9.35,6.03,1.65,Math.PI/2);
  externalWindow(17.27,10.89,1.39,Math.PI/2);
  externalWindow(17.27,14.59,1.41,Math.PI/2);
  externalWindow(17.27,18.43,1.61,Math.PI/2);
  externalWindow(10.38,20.27,1.32,0);

  function openDoor(x,z,angle) {
    const panel=box(lower,x,.69,z,.82,1.05,.057,colors.door);
    panel.rotation.y=angle;
    const upperPanel=box(full,x,1.72,z,.82,1.01,.057,colors.door);
    upperPanel.rotation.y=angle;
  }

  openDoor(9.67,7.22,-.32);
  openDoor(14.16,19.91,1.16);
  openDoor(12.94,10.48,-.38);
  openDoor(12.94,13.53,-.38);
  openDoor(11.13,13.76,.38);

  roof(houseRoof,9.12,3.95,17.49,20.45,3.04,colors.roof,.46);

  // Mobiliário de referência para leitura do interior.
  function bed(x,z,color) {
    box(house,x,.34,z,1.70,.29,2.16,colors.wood);
    box(house,x,.53,z,1.58,.20,2.03,colors.fabric);
    box(house,x,.64,z+.28,1.61,.09,1.42,color);
    for (const dx of [-.38,.38]) box(house,x+dx,.68,z-.64,.62,.10,.39,colors.white);
    box(house,x,.58,z-1.04,1.77,.73,.11,colors.wood);
    box(house,x+1.21,.35,z-.72,.50,.37,.51,colors.wood);
  }

  bed(15.34,11.44,colors.teal);
  bed(15.36,14.72,colors.sofa);
  box(house,16.20,.44,6.87,1.0,.55,2.42,colors.sofa);
  box(house,16.65,.75,6.87,.24,.56,2.47,colors.sofa);
  for (const z of [5.74,7.99]) box(house,16.19,.64,z,.9,.27,.24,colors.sofa);
  box(house,14.88,.34,6.84,.71,.37,1.34,colors.wood);
  box(house,13.69,.41,6.81,.45,.47,1.93,colors.wood);
  box(house,13.73,.76,6.81,.10,.30,1.39,colors.metal);
  box(house,12.21,.63,5.61,1.31,.11,.86,colors.wood);
  for(const z of [5.04,6.21]) {
    box(house,11.91,.37,z,.33,.41,.35,colors.sofa);
    box(house,12.52,.37,z,.33,.41,.35,colors.sofa);
  }

  box(house,10.00,.52,14.91,.70,.72,.49,colors.white);
  cylinder(house,10.05,.58,14.03,.23,.11,colors.white);
  box(house,9.85,.42,14.03,.28,.50,.36,colors.white);
  box(house,10.24,.23,15.87,1.42,.13,.83,colors.glass);
  box(house,10.24,.84,15.46,1.42,1.26,.046,colors.glass,false);
  box(house,16.78,.60,18.73,.64,.87,2.38,colors.cream);
  box(house,16.78,1.07,18.73,.70,.07,2.44,colors.stone);
  box(house,16.78,1.11,19.03,.44,.035,.57,colors.metal);
  box(house,16.75,.93,16.98,.71,1.53,.62,colors.white);
  box(house,13.95,.63,18.23,1.13,.12,.81,colors.wood);
  for(const z of [17.59,18.86]) box(house,13.97,.36,z,.40,.38,.41,colors.sofa);

  // Alternativas da hidro e localização ilustrativa da nova escada.
  function roundShape(w,d,r) {
    const x=-w/2, y=-d/2;
    const s = new T.Shape();
    s.moveTo(x+r,y);
    s.lineTo(x+w-r,y); s.quadraticCurveTo(x+w,y,x+w,y+r);
    s.lineTo(x+w,y+d-r); s.quadraticCurveTo(x+w,y+d,x+w-r,y+d);
    s.lineTo(x+r,y+d); s.quadraticCurveTo(x,y+d,x,y+d-r);
    s.lineTo(x,y+r); s.quadraticCurveTo(x,y,x+r,y);
    return s;
  }

  function extrude(group,shape,x,height,z,depth,color) {
    const geometry = new T.ExtrudeGeometry(shape,{depth,steps:1,bevelEnabled:false,curveSegments:12});
    const item=mesh(group,geometry,color,x,height,z);
    item.rotation.x=-Math.PI/2;
    return item;
  }

  function spa(group,x,z,y) {
    const shell = roundShape(2.35,2.35,.28);
    const inner = roundShape(1.96,1.96,.35);
    for (const [a,b,c] of [[0,.33,colors.wood],[.33,.27,colors.teal]]) {
      extrude(group,shell,x,y+a,z,b,c);
    }
    const rim=roundShape(2.37,2.37,.30);
    rim.holes.push(new T.Path(inner.getPoints(24).reverse()));
    extrude(group,rim,x,y+.60,z,.15,colors.white);
    const waterMat = material('#46a9ae',{roughness:.28,metalness:.15});
    extrude(group,inner,x,y+.607,z,.035,waterMat);
    for (const [dx,dz,r] of [[-.29,-.35,.23],[.40,.32,.16],[.35,-.14,.10]]) {
      const ripple=mesh(group,new T.TorusGeometry(r,.012,8,40),material('#92d3cc'),x+dx,y+.654,z+dz,false);
      ripple.rotation.x=-Math.PI/2;
    }
    slab(group,x-.48,z+1.17,x+.48,z+1.62,y+.20,colors.wood,.20);
    slab(group,x-.48,z+1.17,x+.48,z+1.40,y+.37,colors.wood,.19);
  }

  slab(yardOption,10.65,24.25,15.87,28.95,.125,colors.deck,.15);
  spa(yardOption,13.36,26.45,.125);
  slab(upperOption,9.24,4.07,17.35,20.33,2.91,colors.cement,.20);
  slab(upperOption,9.31,4.16,17.27,12.72,3.02,colors.deck,.11);
  spa(upperSpa,13.87,8.10,3.02);
  for (const [x1,z1,x2,z2] of [[9.32,4.17,17.28,4.17],[17.28,4.17,17.28,20.22],[17.28,20.22,9.32,20.22],[9.32,20.22,9.32,11.38],[9.32,10.12,9.32,4.17]]) {
    wall(upperOption,x1,z1,x2,z2,2.93,.89,colors.white,.115);
    wall(upperOption,x1,z1,x2,z2,3.82,.07,colors.metal,.14);
  }
  for (const x of [11.10,13.24,15.38]) {
    cylinder(tanks,x,3.39,17.67,.685,.96,colors.tank);
    cylinder(tanks,x,3.90,17.67,.707,.115,colors.tank);
    cylinder(tanks,x,4.00,17.67,.23,.10,colors.teal);
  }
  stairs(upperStairs,7.68,9.30,10.10,15.86,.11,2.94,17,colors.cement);
  slope(upperStairs,7.65,7.73,10.1,15.84,3.78,.96,colors.metal);
  for (const [z,y] of [[10.15,2.91],[11.93,2.01],[13.72,1.17],[15.62,.20]]) {
    box(upperStairs,7.69,y+.40,z,.065,.82,.065,colors.metal);
  }

  const labels=[];
  function label(text,x,y,z,modes,kind='',priority=1,parent=common) {
    const element=document.createElement('span');
    element.className='label';
    element.textContent=text;
    element.dataset.kind=kind;
    labelLayer.append(element);
    labels.push({element, point:new T.Vector3(x,y,z), modes, priority, parent});
  }

  const groundModes=['ground','yard'];
  const everyMode=['ground','yard','upper'];
  label('Rua',8.0,1.0,-2.4,everyMode,'street',4);
  label('Portão branco',2.3,2.78,.30,everyMode,'',4);
  label('Garagem e rampa',2.23,1.35,5.4,groundModes,'',4,garage);
  label('Escada e portão dos cães',4.94,1.91,5.45,groundModes,'',3);
  label('Dois canis',2.20,1.83,10.10,groundModes,'',4,kennel);
  label('Pátio de ardósia',6.72,.74,11.3,groundModes,'',3,patio);
  label('Varanda de entrada',8.67,.28,7.60,groundModes,'',2,house);
  label('Sala',13.93,.45,7.95,groundModes,'',4,house);
  label('Quarto 1',14.82,.65,11.65,groundModes,'',4,house);
  label('Quarto 2',15.04,.65,15.02,groundModes,'',4,house);
  label('Banheiro',10.23,.55,14.89,groundModes,'',3,house);
  label('Corredor interno',12.08,.32,12.58,groundModes,'',1,house);
  label('Cozinha',14.47,.46,18.61,groundModes,'',4,house);
  label('Varanda de serviço',15.39,.61,21.61,groundModes,'',3,house);
  label('Corredor lateral',4.51,.48,17.28,groundModes,'',2,passage);
  label('Quintal dos fundos',10.56,.35,27.64,['ground','upper'],'',4);
  label('Hidro nos fundos',13.36,.94,26.43,['yard'],'hydro',5,yardOption);
  label('Hidro no 2º andar',13.87,3.93,8.08,['upper'],'hydro',5,upperSpa);
  label('Nova escada',8.21,2.37,12.64,['upper'],'',4,upperStairs);
  label('Três caixas-d’água',13.24,4.25,17.66,['upper'],'roof',4,tanks);

  const buttons=Object.fromEntries(['ground','yard','upper','roof','top','reset'].map(id=>[id,document.getElementById(id)]));
  const target=new T.Vector3(8.8,.62,13.1);
  const orbit={azimuth:-1.04,elevation:.64,zoom:1};
  const poses={
    ground:{x:8.0,y:.70,z:13.1,azimuth:-.55,elevation:.77},
    yard:{x:8.0,y:.70,z:13.4,azimuth:-.90,elevation:.78},
    upper:{x:8.2,y:1.10,z:13.4,azimuth:-.75,elevation:.72},
  };
  let mode='ground';
  let covers=false;
  let topView=false;
  let previousElevation=.77;
  let width=1, height=1;
  let framePending=false;
  const projected=new T.Vector3();
  const editor=document.querySelector('#editor');
  const editButton=document.querySelector('#edit');
  const partSelect=document.querySelector('#part-select');
  const fields=[...editor.querySelectorAll('[data-field]')];
  const message=document.querySelector('#project-status');
  const projectFile=document.querySelector('#project-file');
  const storageKey='teste1.maquete-3d.projeto.v1';
  const initialValues={x:0,z:0,angle:0,width:100,length:100};
  const selectionBounds=new T.Box3();
  const meshBounds=new T.Box3();
  const highlight=new T.Box3Helper(selectionBounds, '#c56024');
  scene.add(highlight);
  let selected='casa';
  let project=emptyProject();
  let editing=false;

  function emptyProject() {
    return Object.fromEntries([...elements.keys()].map(id=>[id,{...initialValues}]));
  }

  function applyElement(id) {
    const {pivot,anchor}=elements.get(id);
    const {x,z,angle,width,length}=project[id];
    anchor.position.set(pivot.x+x,pivot.y,pivot.z+z);
    anchor.rotation.y=T.MathUtils.degToRad(angle);
    anchor.scale.set(width/100,1,length/100);
  }

  function refreshFields() {
    partSelect.value=selected;
    for (const field of fields) field.value=project[selected][field.dataset.field];
  }

  function chooseElement(id) {
    const {mode:requiredMode}=elements.get(id);
    if (requiredMode && mode!==requiredMode) {
      mode=requiredMode;
      covers=false;
      goHome();
      synchronize();
    }
    selected=id;
    refreshFields();
    redraw();
  }

  function projectText() {
    return JSON.stringify({version:1,elements:project},null,2);
  }

  function readProject(raw) {
    const data=JSON.parse(raw);
    if (data?.version!==1 || !data.elements || Array.isArray(data.elements) || typeof data.elements!=='object') {
      throw new Error('Invalid project');
    }
    const restored=emptyProject();
    for (const [id,values] of Object.entries(data.elements)) {
      if (!elements.has(id) || !values || typeof values!=='object') throw new Error('Invalid element');
      for (const field of fields) {
        const key=field.dataset.field;
        if (!Object.hasOwn(values,key)) continue;
        const value=values[key];
        if (!Number.isFinite(value) || value<Number(field.min) || value>Number(field.max)) {
          throw new Error('Invalid value');
        }
        restored[id][key]=value;
      }
    }
    project=restored;
    for (const id of elements.keys()) applyElement(id);
    refreshFields();
    redraw();
  }

  function updateHighlight() {
    highlight.visible=false;
    if (!editing) return;
    const {anchor,mode:requiredMode}=elements.get(selected);
    if (requiredMode && mode!==requiredMode) return;
    scene.updateMatrixWorld(true);
    selectionBounds.makeEmpty();
    anchor.traverseVisible(object=>{
      if (!object.isMesh) return;
      if (!object.geometry.boundingBox) object.geometry.computeBoundingBox();
      meshBounds.copy(object.geometry.boundingBox).applyMatrix4(object.matrixWorld);
      selectionBounds.union(meshBounds);
    });
    highlight.visible=!selectionBounds.isEmpty();
  }

  function updateLabels() {
    const occupied=[];
    const sorted=labels.slice().sort((a,b)=>b.priority-a.priority);
    for (const label of sorted) {
      const {element,point,modes}=label;
      const isRoom=['Sala','Quarto 1','Quarto 2','Banheiro','Corredor interno','Cozinha'].includes(element.textContent);
      if (!modes.includes(mode) || (covers && isRoom)) {
        element.hidden=true;
        continue;
      }
      projected.copy(point).applyMatrix4(label.parent.matrixWorld).project(camera);
      const x=(projected.x*.5+.5)*width;
      const y=(-projected.y*.5+.5)*height-5;
      element.hidden=false;
      const w=element.offsetWidth;
      const h=element.offsetHeight;
      const bounds=[x-w/2,y-h,x+w/2,y];
      if(bounds[0]<4 || bounds[1]<4 || bounds[2]>width-4 || bounds[3]>height-4 ||
        occupied.some(b=>bounds[0]<b[2]+5 && bounds[2]>b[0]-5 && bounds[1]<b[3]+4 && bounds[3]>b[1]-4)) {
        element.hidden=true;
        continue;
      }
      occupied.push(bounds);
      element.style.left=x+'px';
      element.style.top=y+'px';
    }
  }

  function paint() {
    framePending=false;
    const ratio=width/height;
    const frustum=Math.max(38,34/ratio)/orbit.zoom;
    camera.left=-frustum*ratio/2;
    camera.right=frustum*ratio/2;
    camera.top=frustum/2;
    camera.bottom=-frustum/2;
    camera.updateProjectionMatrix();
    const radius=51;
    camera.position.set(target.x+radius*Math.cos(orbit.elevation)*Math.sin(orbit.azimuth),
      target.y+radius*Math.sin(orbit.elevation),
      target.z-radius*Math.cos(orbit.elevation)*Math.cos(orbit.azimuth));
    camera.lookAt(target);
    updateHighlight();
    renderer.render(scene,camera);
    updateLabels();
    stage.dataset.ready='true';
  }

  function redraw() {
    if (framePending) return;
    framePending=true;
    requestAnimationFrame(paint);
  }

  function resize() {
    width=stage.clientWidth;
    height=stage.clientHeight;
    renderer.setSize(width,height,false);
    redraw();
  }

  function goHome() {
    const pose=poses[mode];
    target.set(pose.x,pose.y,pose.z);
    orbit.azimuth=pose.azimuth;
    orbit.elevation=pose.elevation;
    orbit.zoom=1;
    topView=false;
    buttons.top.setAttribute('aria-pressed','false');
    redraw();
  }

  function synchronize() {
    yardOption.visible=mode==='yard';
    upperOption.visible=mode==='upper';
    garageRoof.visible=covers;
    houseRoof.visible=covers && mode!=='upper';
    kennelRoof.visible=covers;
    full.visible=covers || mode==='upper';
    highBoundaries.visible=full.visible;
    passageWallTop.visible=full.visible;
    for (const option of ['ground','yard','upper']) {
      buttons[option].setAttribute('aria-pressed',String(mode===option));
    }
    buttons.roof.setAttribute('aria-pressed',String(covers));
    stage.dataset.mode=mode;
    stage.dataset.covers=String(covers);
    redraw();
  }

  for (const key of ['ground','yard','upper']) {
    buttons[key].addEventListener('click',()=>{
      mode=key;
      covers=false;
      const requiredMode=elements.get(selected).mode;
      if (requiredMode && requiredMode!==mode) {
        selected='casa';
        refreshFields();
      }
      goHome();
      synchronize();
    });
  }

  buttons.roof.addEventListener('click',()=>{
    covers=!covers;
    synchronize();
  });

  buttons.top.addEventListener('click',()=>{
    topView=!topView;
    if (topView) {
      previousElevation=orbit.elevation;
      orbit.elevation=Math.PI/2-.001;
      orbit.azimuth=0;
    } else {
      orbit.elevation=previousElevation;
      orbit.azimuth=poses[mode].azimuth;
    }
    buttons.top.setAttribute('aria-pressed',String(topView));
    redraw();
  });

  buttons.reset.addEventListener('click',goHome);

  for (const [id,element] of elements) {
    partSelect.add(new Option(element.name,id));
  }

  editButton.addEventListener('click',()=>{
    editing=!editing;
    editor.hidden=!editing;
    editButton.setAttribute('aria-expanded',String(editing));
    document.querySelector('#workspace').classList.toggle('editing',editing);
    if (editing) refreshFields();
    redraw();
  });

  partSelect.addEventListener('change',()=>chooseElement(partSelect.value));
  for (const field of fields) {
    field.addEventListener('input',()=>{
      if (!field.value || !field.validity.valid) return;
      project[selected][field.dataset.field]=field.valueAsNumber;
      applyElement(selected);
      message.textContent='Alterações ainda não salvas.';
      redraw();
    });
    field.addEventListener('change',()=>{
      if (!field.value || !field.validity.valid) field.value=project[selected][field.dataset.field];
    });
  }

  document.querySelector('#reset-part').addEventListener('click',()=>{
    project[selected]={...initialValues};
    applyElement(selected);
    refreshFields();
    message.textContent='Elemento restaurado. Salve o projeto para guardar a alteração.';
    redraw();
  });

  document.querySelector('#save-project').addEventListener('click',()=>{
    try {
      localStorage.setItem(storageKey,projectText());
      message.textContent='Projeto salvo neste navegador.';
    } catch {
      message.textContent='O navegador não conseguiu salvar. Baixe o arquivo do projeto para guardar as alterações.';
    }
  });

  document.querySelector('#export-project').addEventListener('click',()=>{
    const url=URL.createObjectURL(new Blob([projectText()],{type:'application/json'}));
    const link=document.createElement('a');
    link.href=url;
    link.download='maquete-projeto.json';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  });

  document.querySelector('#import-project').addEventListener('click',()=>projectFile.click());
  projectFile.addEventListener('change',async ()=>{
    const file=projectFile.files[0];
    projectFile.value='';
    if (!file) return;
    try {
      if (file.size>128000) throw new Error('File too large');
      readProject(await file.text());
      message.textContent='Projeto aberto. Salve se quiser guardá-lo neste navegador.';
    } catch {
      message.textContent='Não foi possível abrir esse arquivo de projeto.';
    }
  });

  try {
    const saved=localStorage.getItem(storageKey);
    if (saved) {
      readProject(saved);
      message.textContent='Projeto salvo carregado.';
    }
  } catch {
    // The original model still opens when browser storage is unavailable.
  }

  const points=new Map();
  const canvas=renderer.domElement;
  function zoom(factor) {
    orbit.zoom=T.MathUtils.clamp(orbit.zoom*factor,.66,3.3);
  }

  canvas.addEventListener('pointerdown',event=>{
    canvas.setPointerCapture(event.pointerId);
    points.set(event.pointerId,{x:event.clientX,y:event.clientY,startX:event.clientX,startY:event.clientY});
  });

  canvas.addEventListener('pointermove',event=>{
    const before=points.get(event.pointerId);
    if(!before) return;
    const now={...before,x:event.clientX,y:event.clientY};
    if (points.size===2) {
      const other=[...points].find(([id])=>id!==event.pointerId)[1];
      const oldDistance=Math.hypot(before.x-other.x,before.y-other.y);
      const newDistance=Math.hypot(now.x-other.x,now.y-other.y);
      if(oldDistance>0) zoom(newDistance/oldDistance);
    } else {
      const dx=now.x-before.x, dy=now.y-before.y;
      orbit.azimuth-=dx*.008;
      orbit.elevation=T.MathUtils.clamp(orbit.elevation+dy*.006,.16,1.55);
      topView=false;
      buttons.top.setAttribute('aria-pressed','false');
    }
    points.set(event.pointerId,now);
    redraw();
  });
  const raycaster=new T.Raycaster();
  function elementId(object) {
    for (let current=object; current; current=current.parent) {
      if (current.userData.elementId) return current.userData.elementId;
    }
    return null;
  }

  canvas.addEventListener('pointerup',event=>{
    const before=points.get(event.pointerId);
    if (!editing || !before || points.size!==1 ||
      Math.hypot(event.clientX-before.startX,event.clientY-before.startY)>4) return;
    const rect=canvas.getBoundingClientRect();
    raycaster.setFromCamera(new T.Vector2(
      (event.clientX-rect.left)/rect.width*2-1,
      -(event.clientY-rect.top)/rect.height*2+1,
    ),camera);
    const meshes=[];
    scene.traverseVisible(object=>{
      if (object.isMesh) meshes.push(object);
    });
    const hit=raycaster.intersectObjects(meshes,false)[0];
    const id=hit && elementId(hit.object);
    if (id) chooseElement(id);
  });

  for (const type of ['pointerup','pointercancel','lostpointercapture']) {
    canvas.addEventListener(type,event=>points.delete(event.pointerId));
  }

  canvas.addEventListener('wheel',event=>{
    event.preventDefault();
    zoom(Math.exp(-event.deltaY*.0011));
    redraw();
  },{passive:false});

  new ResizeObserver(resize).observe(stage);
  goHome();
  synchronize();
})();
