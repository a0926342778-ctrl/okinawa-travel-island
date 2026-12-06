"use strict";

function createIsland({ sceneElement, mount, attractions, pins }) {
  const T = window.THREE;
  if (!T) throw new Error("Three.js is unavailable");

  const renderer = new T.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7));
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  mount.append(renderer.domElement);

  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-10, 10, 10, -10, .1, 180);
  const eyeCamera = new T.PerspectiveCamera(68, 1, .045, 170);
  const eyeTarget = new T.Vector3();
  const hemi = new T.HemisphereLight(0xdafcff, 0x749269, 2.05);
  const sunlight = new T.DirectionalLight(0xffe7c3, 2.3);
  sunlight.position.set(-12, 21, 16);
  sunlight.castShadow = true;
  const shadow = sunlight.shadow;
  shadow.mapSize.set(1024, 1024);
  Object.assign(shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: .2, far: 52 });
  shadow.normalBias = .03;
  shadow.bias = -.0002;
  scene.add(hemi, sunlight);

  const skyColors = {
    zenith: { value: new T.Color("#58b5e2") },
    horizon: { value: new T.Color("#c3f3ef") },
    cloud: { value: new T.Color("#f6ffef") },
  };
  const sky = new T.Mesh(new T.SphereGeometry(92, 28, 18), new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: skyColors,
    vertexShader: `
      varying vec3 direction;
      void main() {
        direction = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 zenith;
      uniform vec3 horizon;
      uniform vec3 cloud;
      varying vec3 direction;
      void main() {
        vec3 dir = normalize(direction);
        vec3 color = mix(horizon, zenith, smoothstep(-.07, .59, dir.y));
        float texture = sin(dir.x * 12. + dir.y * 28. + sin(dir.z * 19.) * .8)
          + .52 * sin(dir.z * 23. - dir.x * 10. + dir.y * 46.)
          + .37 * sin(dir.x * 43. + dir.z * 34. + dir.y * 65.);
        float band = smoothstep(.12, .20, dir.y) * (1. - smoothstep(.35, .60, dir.y));
        color = mix(color, cloud, smoothstep(.65, 1.39, texture) * band * .63);
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  sky.renderOrder = -100;
  scene.add(sky);

  const cube = new T.BoxGeometry(1, 1, 1);
  const orb = new T.IcosahedronGeometry(1, 1);
  const stone = new T.IcosahedronGeometry(1, 0);
  const cylinder = new T.CylinderGeometry(1, 1, 1, 10);
  const trunkGeometry = new T.CylinderGeometry(.15, .24, 1, 7);
  const materialCache = new Map();
  const tourModels = [];

  function solid(color) {
    if (!materialCache.has(color)) materialCache.set(color, new T.MeshStandardMaterial({ color, roughness: .82 }));
    return materialCache.get(color);
  }

  function add(parent, geometry, color, x, y, z, sx = 1, sy = 1, sz = 1, cast = true) {
    const mesh = new T.Mesh(geometry, solid(color));
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  function block(parent, x, y, z, w, h, d, color, cast = true) {
    return add(parent, cube, color, x, y, z, w, h, d, cast);
  }

  function landmark(id, x, y, z) {
    const group = new T.Group();
    group.position.set(x, y, z);
    group.userData.place = id;
    scene.add(group);
    tourModels.push(group);
    return group;
  }

  const waterUniforms = {
    phase: { value: 0 },
    deep: { value: new T.Color("#1d7695") },
    light: { value: new T.Color("#57d5db") },
  };
  const sea = new T.Mesh(new T.PlaneGeometry(160, 160), new T.ShaderMaterial({
    uniforms: waterUniforms,
    vertexShader: `
      varying vec2 ocean;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        ocean = world.xz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      uniform float phase;
      uniform vec3 deep;
      uniform vec3 light;
      varying vec2 ocean;
      void main() {
        float longWave = sin(ocean.y * 3.2 + sin(ocean.x * .92) * 1.05 + phase * .9);
        float stagger = sin(ocean.x * 1.6 + ocean.y * .82 - phase * .52);
        float ripple = smoothstep(.91, .999, longWave) * (.15 + .35 * smoothstep(-.2,.9,stagger));
        float tint = .18 + .10 * sin(ocean.x * .19 + ocean.y * .17) + ripple;
        gl_FragColor = vec4(mix(deep, light, tint), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -.36;
  scene.add(sea);

  const coast = [
    [-8.4, 2.6], [-8.1, -.7], [-6.7, -3.6], [-4.6, -4.8], [-3.4, -6.45],
    [-1.1, -6.26], [.4, -4.65], [3.0, -5.25], [5.5, -4.9], [7.35, -3.25],
    [7.3, -.7], [8.25, 1.9], [6.7, 4.4], [4.25, 5.3], [2.0, 6.3],
    [.3, 5.6], [-2.5, 5.65], [-5.4, 4.95], [-7.25, 4.2],
  ];
  function contour(parent, points, x, y, z, scale, depth, color) {
    const shape = new T.Shape();
    const first = points[0];
    const last = points.at(-1);
    shape.moveTo((first[0] + last[0]) * scale / 2, -(first[1] + last[1]) * scale / 2);
    for (let i = 0; i < points.length; i++) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      shape.quadraticCurveTo(a[0] * scale, -a[1] * scale, (a[0] + b[0]) * scale / 2, -(a[1] + b[1]) * scale / 2);
    }
    const geometry = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 4 });
    geometry.rotateX(-Math.PI / 2);
    return add(parent, geometry, color, x, y, z, 1, 1, 1, depth > .15);
  }

  const reefOuter = contour(scene, coast, 0, -.34, 0, 1.19, .035, 0x46bcca);
  const reefInner = contour(scene, coast, 0, -.29, 0, 1.105, .035, 0x40d5c8);
  contour(scene, coast, 0, -.24, 0, 1, .69, 0xceb17a);
  contour(scene, coast, 0, .44, 0, .957, .075, 0xf4d795);
  contour(scene, coast, 0, .50, 0, .91, .245, 0x58ae71);

  const outerIslet = [[-1.62, .1], [-1.23, -1.25], [0, -1.57], [1.5, -.9], [1.6, .7], [.45, 1.38], [-.9, 1.04]];
  contour(scene, outerIslet, 8.9, -.33, -4.7, 1.43, .05, 0x43d7ca);
  contour(scene, outerIslet, 8.9, -.26, -4.7, 1.15, .43, 0xf6dc9e);
  contour(scene, outerIslet, 8.9, .16, -4.7, .91, .28, 0x62be77);

  function track(points, radius, color) {
    const curve = new T.CatmullRomCurve3(points.map(([x, y, z]) => new T.Vector3(x, y, z)));
    return add(scene, new T.TubeGeometry(curve, 36, radius, 6), color, 0, 0, 0, 1, .36, 1, false);
  }
  const path = 2.03;
  track([[-5.5, path, 2.35], [-3.3, path, 1.4], [-1.5, path, 2.9], [.5, path, 3.4], [3.18, path, 1.95], [5.15, path, .73]], .34, 0xe7c686);
  track([[-5.5, path, -3.25], [-3.25, path, -2.1], [-2.75, path, -.8], [-3.3, path, 1.4]], .27, 0xe7c686);
  track([[-2.78, path, -.85], [-1.8, path, -2.75], [-2.15, path, -5.15]], .25, 0xe7c686);
  track([[-.5, path, 3.42], [1.43, path, 4.62], [2.6, path, 5.24]], .26, 0xe7c686);

  function palm(parent, x, y, z, size, angle) {
    const group = new T.Group();
    group.position.set(x, y, z);
    group.rotation.y = angle;
    group.scale.setScalar(size);
    parent.add(group);
    add(group, trunkGeometry, 0x8e6b45, .055, .56, 0, .55, 1.14, .55).rotation.z = -.1;
    for (let i = 0; i < 5; i++) {
      const turn = i * Math.PI * 2 / 5;
      const leaf = add(group, orb, i % 2 ? 0x258b61 : 0x2ba86b, .11 + Math.cos(turn) * .28, 1.13, Math.sin(turn) * .28, .46, .095, .15);
      leaf.rotation.y = -turn;
      leaf.rotation.z = -.16;
    }
  }

  function stonePatch(parent, x, y, z, size, index) {
    const rock = add(parent, stone, index % 2 ? 0x938d70 : 0xad9b77, x, y, z, size, size * .7, size * .87);
    rock.rotation.y = index * .81;
  }

  const plants = [
    [-6.9,-.85],[-6.75,-1.7],[-6.2,-.35],[-6.1,.9],[-7.15,1.35],[-4.6,.4],[-4.35,-.8],[-4.1,-2.62],
    [-1.9,-3.85],[-1.3,-3.15],[-.7,-2.5],[-.2,-3.8],[1.8,-3.2],[2.4,-4.06],[2.8,-2.9],[3.5,-3.65],
    [4.7,-2.5],[6.0,-2.45],[6.8,-1.9],[6.8,1.6],[6.05,2.25],[5.65,3.25],[4.5,3.7],[3.8,4.7],
    [1.76,4.85],[-1.5,4.48],[-2.95,4.2],[-4.3,4.1],[-5.5,3.8],[-2.45,1],[-1.3,1.45],[.3,.93],
    [.92,-1.15],[1.7,-.55],[2.55,.4],[3.3,1.1],[8.9,-4.68],[9.5,-5.11],[9.52,-4.13],
  ];
  plants.forEach(([x, z], i) => {
    const islet = x > 8;
    if (i % 3 === 1 || islet) {
      palm(scene, x, islet ? .44 : .75, z, .63 + (i % 5) * .065, i * 1.73);
    } else {
      const y = .75;
      const hue = i % 4 === 0 ? 0x6bad56 : 0x368f60;
      add(scene, cylinder, 0xa4774c, x, y + .19, z, .062, .38, .062);
      add(scene, orb, hue, x, y + .52, z, .36, .43, .34);
      if (i % 4 === 0) add(scene, orb, 0xf08276, x + .24, y + .44, z + .13, .18, .19, .18);
    }
  });

  function roof(parent, x, y, z, w, d, h, color) {
    const vertices = [];
    const indices = [];
    const rings = [[1, 1, 0], [.88, .81, h * .23], [.66, .37, h * .73], [.53, .065, h]];
    for (const [sx, sz, height] of rings) {
      for (const [dx, dz] of [[-1,-1],[1,-1],[1,1],[-1,1]]) vertices.push(dx * w * sx / 2, height, dz * d * sz / 2);
    }
    for (let i = 0; i < rings.length - 1; i++) {
      for (let j = 0; j < 4; j++) {
        const a = i * 4 + j;
        const b = i * 4 + (j + 1) % 4;
        indices.push(a, a + 4, b, b, a + 4, b + 4);
      }
    }
    indices.push(12, 15, 13, 13, 15, 14);
    const geom = new T.BufferGeometry();
    geom.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    add(parent, geom, color, x, y, z);
    block(parent, x, y + h + .025, z, w * .59, .07, .105, 0xee9b54);
  }

  const castle = landmark("castle", 5.27, .75, .1);
  block(castle, 0, .13, 0, 3.42, .26, 2.75, 0xb5a082);
  block(castle, .02, .28, -.22, 2.83, .22, 1.95, 0xedd4a4);
  for (const x of [-1.5, 1.5]) {
    for (let z = -.91; z <= 1.0; z += .32) block(castle, x, .31, z, .29, .38, .36, 0xb7a78d);
  }
  for (const x of [-1.07, -.73, -.39, .39, .73, 1.07]) block(castle, x, .32, 1.16, .35, .39, .26, 0xb7a78d);
  for (let n = 0; n < 4; n++) block(castle, 0, .045 + n * .04, 1.49 - n * .17, .68, .08, .27, 0xc7b390);
  block(castle, 0, .67, -.22, 2.37, .65, 1.42, 0xc83a36);
  for (const x of [-.84, -.45, 0, .45, .84]) {
    block(castle, x, .69, .502, .21, .37, .045, 0x542d3c);
    block(castle, x + .15, .76, .536, .043, .54, .05, 0xf3a15e);
  }
  roof(castle, 0, .99, -.22, 2.68, 1.79, .49, 0xdb453c);
  block(castle, 0, 1.43, -.23, 1.38, .31, .81, 0xc4473d);
  roof(castle, 0, 1.56, -.23, 1.75, 1.13, .39, 0xe05345);
  roof(castle, 0, .81, 1.26, .85, .52, .2, 0xd6533e);
  for (const x of [-.28, .28]) block(castle, x, .55, 1.25, .11, .5, .115, 0xc44037);

  const aquarium = landmark("aquarium", -5.35, .75, -3.36);
  block(aquarium, 0, .08, 0, 3.23, .16, 2.07, 0xf2e5c8);
  block(aquarium, 0, .55, -.16, 2.72, .87, 1.55, 0xe6f5e5);
  block(aquarium, 0, 1.02, -.12, 2.99, .14, 1.66, 0x67b7be);
  block(aquarium, 0, .54, .66, 2.45, .58, .13, 0x237eaa);
  for (const x of [-.84, -.42, 0, .42, .84]) block(aquarium, x, .55, .743, .034, .56, .027, 0x9fdbde);
  const whale = new T.Group();
  whale.position.set(0, .58, .812);
  aquarium.add(whale);
  add(whale, orb, 0x9ae4e1, 0, 0, 0, .54, .13, .06, false);
  add(whale, orb, 0xa7efea, .53, .05, 0, .21, .055, .052, false).rotation.z = .45;
  add(whale, orb, 0x8ad0db, .05, -.12, .018, .22, .055, .045, false).rotation.z = .35;
  aquaCanopy(aquarium);

  function aquaCanopy(group) {
    block(group, -.95, .76, .93, .63, .06, .6, 0xc4ede7);
    for (const x of [-1.2, -.69]) block(group, x, .43, 1.16, .045, .6, .045, 0xdce9d8);
  }

  const cape = landmark("cape", -2.37, .32, -5.84);
  for (let i = 0; i < 6; i++) stonePatch(cape, (-2.3 + i * .77) * .55, .19, -.17 - Math.abs(i - 2) * .08, .53, i);
  const rockArch = new T.Shape();
  rockArch.moveTo(-1.1, .05);
  rockArch.lineTo(-1.05, .93);
  rockArch.lineTo(-.51, 1.2);
  rockArch.lineTo(.35, 1.19);
  rockArch.lineTo(.97, .85);
  rockArch.lineTo(.94, .03);
  rockArch.lineTo(.56, .03);
  rockArch.quadraticCurveTo(.51, .76, .07, .66);
  rockArch.quadraticCurveTo(-.36, .58, -.42, .05);
  rockArch.closePath();
  const cliff = new T.ExtrudeGeometry(rockArch, { depth: .57, bevelEnabled: true, bevelThickness: .07, bevelSize: .07, bevelSegments: 1, curveSegments: 8 });
  const arch = add(cape, cliff, 0xb19c78, 0, 0, -.54);
  arch.rotation.y = .24;
  add(cape, orb, 0x65ad65, -.38, 1.14, -.26, .64, .14, .44);
  add(cape, orb, 0x71bb60, .33, 1.11, -.2, .58, .16, .37);

  const kouri = landmark("kouri", 8.72, .44, -4.65);
  block(kouri, -.05, .055, 0, 1.14, .11, .66, 0xe9ddbb);
  block(kouri, -.18, .27, -.1, .58, .43, .42, 0xf5e1bf);
  roof(kouri, -.18, .48, -.1, .73, .55, .2, 0xcc6745);
  const bridge = new T.Group();
  bridge.position.set(6.9, .39, -3.5);
  bridge.rotation.y = .58;
  kouri.attach(bridge);
  bridge.position.set(-1.82, -.05, 1.15);
  block(bridge, 0, .07, 0, 3.1, .127, .43, 0xeee9d4);
  for (const z of [-.25, .25]) {
    block(bridge, 0, .198, z, 3.11, .067, .037, 0xe6f7f2);
    for (let x = -1.42; x < 1.5; x += .43) block(bridge, x, .136, z, .046, .18, .045, 0xf3efe1);
  }
  for (const x of [-1.1, -.38, .38, 1.1]) block(bridge, x, -.25, 0, .13, .59, .39, 0xb6cbd0);

  function shop(parent, x, z, w, height, depth, color, trim) {
    block(parent, x, height / 2, z, w, height, depth, color);
    block(parent, x, height + .07, z, w * 1.035, .14, depth * 1.035, trim);
    block(parent, x, .19, z + depth / 2 + .025, w * .24, .38, .075, 0x315e68);
    block(parent, x, .48, z + depth / 2 + .11, w * .85, .085, .31, trim);
    for (const side of [-1, 1]) block(parent, x + side * w * .25, height * .71, z + depth / 2 + .015, w * .23, height * .19, .047, 0x467382);
  }

  const village = landmark("village", -6.0, .75, 2.62);
  block(village, -.03, .038, 0, 3.07, .076, 2.13, 0xf2cc95);
  shop(village, -.92, -.27, .72, 1.04, .91, 0xffa188, 0xc95b73);
  shop(village, .02, -.49, .86, 1.25, 1.04, 0xf8d778, 0xf3a152);
  shop(village, .93, -.34, .73, .87, .92, 0x87d4cf, 0x5ba9ba);
  add(village, cylinder, 0xffbe93, .22, .95, -.67, .33, 1.89, .33);
  add(village, new T.ConeGeometry(.43, .49, 8), 0xf18c6e, .22, 2.11, -.67);
  for (const x of [-1.17, -.65, .75, 1.18]) {
    add(village, new T.ConeGeometry(.18, .15, 8), x < 0 ? 0xf2557d : 0xffdc83, x, .37, .66);
  }

  const street = landmark("street", .04, .75, 3.46);
  block(street, 0, .045, 0, 3.03, .09, 2.02, 0xc1b998);
  for (let i = 0; i < 4; i++) {
    const x = -1.1 + i * .73;
    shop(street, x, -.56, .63, .61 + (i % 3) * .15, .61, [0xffc08a,0xf3a884,0x9bd4b5,0xf6d69a][i], [0xcf6752,0xf8c762,0x5eac91,0xe98c58][i]);
    if (i < 3) {
      const stall = new T.Group();
      stall.position.set(x + .14, 0, .58);
      stall.rotation.y = Math.PI;
      street.add(stall);
      shop(stall, 0, 0, .56, .48 + i * .06, .48, [0xdfb0ce,0xffce83,0xa2dfcf][i], [0xce658a,0xe9a35c,0x6caeaa][i]);
    }
  }
  for (const x of [-1.15, -.55, .15, .76, 1.2]) {
    block(street, x, .31, .13, .035, .52, .035, 0x704b4b);
    add(street, orb, 0xff715d, x, .57, .13, .1, .12, .1, false);
  }

  const dock = new T.Group();
  dock.position.set(2.75, .23, 6.25);
  scene.add(dock);
  for (let i = 0; i < 11; i++) block(dock, 0, .06, i * .15, 1.43, .11, .135, i % 2 ? 0xc39566 : 0xe4b581);
  for (const x of [-.6, .6]) for (const z of [.12, .64, 1.21, 1.56]) block(dock, x, .06, z, .11, .63, .11, 0x947758);
  block(dock, -.49, .62, .25, .53, .055, .57, 0x709d99);
  for (const x of [-.7, -.27]) block(dock, x, .33, .25, .055, .53, .055, 0xb68158);

  function ferryModel() {
    const group = new T.Group();
    scene.add(group);
    const boat = new T.Shape();
    boat.moveTo(-.67, -.30);
    boat.lineTo(.44, -.30);
    boat.quadraticCurveTo(.79, -.27, .98, 0);
    boat.quadraticCurveTo(.79, .27, .44, .30);
    boat.lineTo(-.67, .30);
    boat.closePath();
    const hull = new T.ExtrudeGeometry(boat, { depth: .19, bevelEnabled: false });
    hull.rotateX(-Math.PI / 2);
    add(group, hull, 0xf6faf2, 0, 0, 0);
    add(group, hull, 0xdc675f, 0, -.042, 0, 1.02, .32, 1.02);
    block(group, -.11, .287, 0, .8, .25, .43, 0xf0f5e3);
    block(group, -.14, .434, 0, .89, .075, .48, 0x64baba);
    for (const x of [-.35, -.1, .15]) {
      for (const z of [-.221, .221]) block(group, x, .305, z, .14, .102, .026, 0x23658a);
    }
    block(group, -.25, .54, 0, .081, .22, .083, 0xdd8b68);
    return group;
  }
  const ferry = ferryModel();
  const wake = new T.Group();
  ferry.add(wake);
  for (let i = 0; i < 4; i++) {
    for (const side of [-1, 1]) {
      const foam = add(wake, orb, 0xcef8eb, -.86 - i * .27, -.09, side * (.15 + i * .08), .19, .018, .027, false);
      foam.rotation.y = side * .24;
    }
  }

  const sparkleGroup = new T.Group();
  scene.add(sparkleGroup);
  for (let i = 0; i < 32; i++) {
    const angle = i * 2.39996;
    const x = Math.cos(angle) * (10 + (i % 7) * .62);
    const z = Math.sin(angle) * (8.9 + (i % 3) * .82);
    const foam = add(sparkleGroup, orb, 0x9ce9e3, x, -.28, z, .10 + (i % 5) * .12, .009, .038, false);
    foam.rotation.y = -.28;
  }
  const walker = createWalk({ T, scene, add, block, orb, cylinder, coast, outerIslet });
  const playerPin = document.getElementById("player-pin");

  const initial = { yaw: .37, pitch: .73, zoom: 1.02 };
  let yaw = initial.yaw;
  let pitch = initial.pitch;
  let zoom = initial.zoom;
  let wantedYaw = yaw;
  let wantedPitch = pitch;
  let wantedZoom = zoom;
  const target = new T.Vector3(0, .12, 0);
  const wantedTarget = target.clone();
  const projected = new T.Vector3();
  const vectorByPlace = attractions.map(place => ({ pin: pins.get(place.id), position: new T.Vector3(...place.position) }));
  let width = 0;
  let height = 0;
  let isActive = true;
  let isPaused = false;
  let dark = false;
  let view = "home";
  let eyePitch = -.045;
  let wantedEyePitch = eyePitch;
  let eyeFov = 68;
  let bob = 0;
  let stepClock = 0;
  let time = 0;
  let last = 0;
  let frame = 0;
  let ferryProgress = 0;
  let crossing = null;
  const waveLight = new T.Color();
  const waveDeep = new T.Color();
  const context = { heading: 0 };

  function resize() {
    width = sceneElement.clientWidth;
    height = sceneElement.clientHeight;
    if (!width || !height) return;
    const aspect = width / height;
    const span = Math.max(16.1, 22.7 / aspect);
    Object.assign(camera, { left: -span * aspect / 2, right: span * aspect / 2, top: span / 2, bottom: -span / 2 });
    eyeCamera.aspect = aspect;
    renderer.setSize(width, height, false);
    draw();
  }

  function draw() {
    if (!width || !height) return;
    const first = view === "first";
    const activeCamera = first ? eyeCamera : camera;
    const radius = 31;
    if (first) {
      eyeCamera.position.copy(walker.position);
      eyeCamera.position.y += .72 + bob;
      eyeTarget.copy(eyeCamera.position);
      eyeTarget.x -= Math.sin(yaw) * Math.cos(eyePitch);
      eyeTarget.z -= Math.cos(yaw) * Math.cos(eyePitch);
      eyeTarget.y += Math.sin(eyePitch);
      eyeCamera.lookAt(eyeTarget);
      eyeCamera.fov = eyeFov;
    } else {
      camera.position.set(
        target.x + Math.sin(yaw) * Math.cos(pitch) * radius,
        target.y + Math.sin(pitch) * radius,
        target.z + Math.cos(yaw) * Math.cos(pitch) * radius,
      );
      camera.lookAt(target);
      camera.zoom = zoom;
    }
    activeCamera.updateProjectionMatrix();
    renderer.render(scene, activeCamera);
    for (const { pin, position } of vectorByPlace) {
      projected.copy(position).project(activeCamera);
      const nearEye = !first || position.distanceToSquared(eyeCamera.position) < 95;
      const onScreen = nearEye && Math.abs(projected.x) < .91 && Math.abs(projected.y) < .87 && Math.abs(projected.z) < 1;
      pin.hidden = !onScreen;
      if (onScreen) {
        pin.style.left = `${(projected.x * .5 + .5) * width}px`;
        pin.style.top = `${(.5 - projected.y * .5) * height}px`;
      }
    }
    projected.copy(walker.position);
    projected.y += 1.03;
    projected.project(activeCamera);
    playerPin.hidden = first || Math.abs(projected.x) > .94 || Math.abs(projected.y) > .91 || Math.abs(projected.z) > 1;
    if (!playerPin.hidden) {
      playerPin.style.left = `${(projected.x * .5 + .5) * width}px`;
      playerPin.style.top = `${(.5 - projected.y * .5) * height}px`;
    }
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function shortestAngle(from, to) {
    return Math.atan2(Math.sin(to - from), Math.cos(to - from));
  }

  function ferryPosition() {
    const progress = ferryProgress;
    ferry.position.set(8.5 - 4.85 * progress, -.15 + (isPaused ? 0 : .043 * Math.sin(time * 4.7)), 9.6 - 2.36 * progress);
    ferry.rotation.y = context.heading;
    ferry.rotation.z = isPaused ? 0 : .037 * Math.sin(time * 2.4);
    wake.visible = Boolean(crossing) && !isPaused;
  }

  function sail(entering) {
    if (crossing) crossing.finish();
    const start = entering ? 0 : ferryProgress;
    const end = entering ? 1 : 0;
    context.heading = entering ? 2.66 : -.47;
    ferryProgress = start;
    if (isPaused || !isActive) {
      ferryProgress = end;
      ferryPosition();
      draw();
      return Promise.resolve();
    }
    return new Promise(finish => {
      crossing = { start, end, elapsed: 0, duration: entering ? 1.9 : .95, finish };
    });
  }

  function tick(now) {
    frame = 0;
    if (!isActive) return;
    const dt = last ? Math.min((now - last) / 1000, .06) : 1 / 60;
    last = now;
    const pedestrianMoved = walker.travel(dt, yaw, !isPaused, time);
    if (view === "follow") wantedTarget.copy(walker.position).addScaledVector(T.Object3D.DEFAULT_UP, .36);
    if (pedestrianMoved) stepClock += dt * 11;
    const desiredBob = pedestrianMoved && !isPaused ? Math.sin(stepClock) * .019 : 0;
    const bobMoving = Math.abs(bob - desiredBob) > .001;
    bob += (desiredBob - bob) * Math.min(1, dt * 14);
    const easing = isPaused ? 1 : 1 - Math.exp(-dt * 9);
    const moving = Math.abs(shortestAngle(yaw, wantedYaw)) > .0008 ||
      Math.abs(pitch - wantedPitch) > .0008 || Math.abs(zoom - wantedZoom) > .0008 ||
      Math.abs(eyePitch - wantedEyePitch) > .0008 ||
      target.distanceToSquared(wantedTarget) > .00001;
    yaw += shortestAngle(yaw, wantedYaw) * easing;
    pitch += (wantedPitch - pitch) * easing;
    zoom += (wantedZoom - zoom) * easing;
    eyePitch += (wantedEyePitch - eyePitch) * easing;
    target.lerp(wantedTarget, easing);
    if (!isPaused) {
      time += dt;
      waterUniforms.phase.value = time;
      whale.position.x = Math.sin(time * 1.6) * .27;
      sparkleGroup.scale.set(1 + Math.sin(time * .65) * .025, 1, 1);
    }
    const sailing = Boolean(crossing);
    if (crossing) {
      crossing.elapsed += dt;
      const part = isPaused ? 1 : Math.min(1, crossing.elapsed / crossing.duration);
      const eased = part * part * (3 - 2 * part);
      ferryProgress = crossing.start + (crossing.end - crossing.start) * eased;
      if (part === 1) {
        crossing.finish();
        crossing = null;
      }
    }
    if (!isPaused || moving || sailing || pedestrianMoved || bobMoving) {
      ferryPosition();
      draw();
    }
    frame = requestAnimationFrame(tick);
  }

  function setActive(value) {
    isActive = value;
    if (value && !frame) {
      last = 0;
      frame = requestAnimationFrame(tick);
    } else if (!value && frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  }

  function setPause(value) {
    isPaused = value;
  }

  function setNight(value) {
    dark = value;
    hemi.color.set(dark ? 0x7eb8ff : 0xdafcff);
    hemi.groundColor.set(dark ? 0x304667 : 0x749269);
    hemi.intensity = dark ? 1.25 : 2.05;
    sunlight.color.set(dark ? 0x8eafff : 0xffe7c3);
    sunlight.intensity = dark ? .69 : 2.3;
    waterUniforms.deep.value.copy(waveDeep.set(dark ? "#102748" : "#1d7695"));
    waterUniforms.light.value.copy(waveLight.set(dark ? "#306c98" : "#57d5db"));
    skyColors.zenith.value.set(dark ? "#122547" : "#58b5e2");
    skyColors.horizon.value.set(dark ? "#345c79" : "#c3f3ef");
    skyColors.cloud.value.set(dark ? "#42688a" : "#f6ffef");
    reefOuter.material.color.set(dark ? 0x297f93 : 0x46bcca);
    reefInner.material.color.set(dark ? 0x3e9e9e : 0x40d5c8);
    draw();
  }

  function action(command) {
    if (command === "home") {
      view = "home";
      wantedYaw = initial.yaw;
      wantedPitch = initial.pitch;
      wantedZoom = initial.zoom;
      wantedTarget.set(0, .12, 0);
    }
    if (command === "follow") {
      view = "follow";
      wantedPitch = .45;
      wantedZoom = 2.02;
    }
    if (command === "first" && view !== "first") {
      view = "first";
      eyePitch = wantedEyePitch = -.045;
      eyeFov = 68;
      if (walker.position.z > 5.95) yaw = wantedYaw = .075;
    }
    walker.showTraveler(view !== "first");
    if (command === "left") wantedYaw += .32;
    if (command === "right") wantedYaw -= .32;
    if (command === "up") wantedPitch = clamp(wantedPitch + .15, .3, 1.25);
    if (command === "down") wantedPitch = clamp(wantedPitch - .15, .3, 1.25);
    if (command === "closer" || command === "farther") {
      const factor = command === "closer" ? 1.17 : 1 / 1.17;
      if (view === "first") eyeFov = clamp(eyeFov / factor, 48, 84);
      else wantedZoom = clamp(wantedZoom * factor, .72, 2.34);
    }
    draw();
  }

  const pointers = new Map();
  let moved = false;
  let pinch = 0;
  const ray = new T.Raycaster();
  const pointer = new T.Vector2();
  const ground = new T.Plane(new T.Vector3(0, 1, 0), -.75);
  const groundHit = new T.Vector3();
  const keys = { "+": "closer", "=": "closer", "-": "farther" };

  function distanceBetweenTouches() {
    const [a, b] = pointers.values();
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  sceneElement.addEventListener("pointerdown", event => {
    if (event.target.closest("button") || event.button !== 0) return;
    if (!pointers.size) moved = false;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY });
    sceneElement.setPointerCapture(event.pointerId);
    if (pointers.size === 2) {
      pinch = distanceBetweenTouches();
      moved = true;
    }
    sceneElement.classList.add("dragging");
  });

  sceneElement.addEventListener("pointermove", event => {
    const lastPoint = pointers.get(event.pointerId);
    if (!lastPoint) return;
    const dx = event.clientX - lastPoint.x;
    const dy = event.clientY - lastPoint.y;
    lastPoint.x = event.clientX;
    lastPoint.y = event.clientY;
    if (pointers.size === 2) {
      const distance = distanceBetweenTouches();
      if (pinch > 0) {
        if (view === "first") eyeFov = clamp(eyeFov * pinch / distance, 48, 84);
        else wantedZoom = clamp(wantedZoom * distance / pinch, .72, 2.34);
        draw();
      }
      pinch = distance;
      return;
    }
    if (Math.hypot(event.clientX - lastPoint.startX, event.clientY - lastPoint.startY) > 5) moved = true;
    if (!moved) return;
    wantedYaw -= dx * .007;
    if (view === "first") wantedEyePitch = clamp(wantedEyePitch - dy * .005, -.83, .81);
    else wantedPitch = clamp(wantedPitch + dy * .005, .3, 1.25);
  });

  function finishPointer(event) {
    if (!pointers.delete(event.pointerId)) return;
    if (!pointers.size) sceneElement.classList.remove("dragging");
    if (moved || event.type !== "pointerup" || pointers.size) return;
    const rect = sceneElement.getBoundingClientRect();
    pointer.set((event.clientX - rect.left) / width * 2 - 1, 1 - (event.clientY - rect.top) / height * 2);
    ray.setFromCamera(pointer, view === "first" ? eyeCamera : camera);
    const hit = ray.intersectObjects(tourModels, true)[0]?.object;
    let group = hit;
    while (group && !group.userData.place) group = group.parent;
    if (group?.userData.place) {
      pins.get(group.userData.place).click();
    } else if (ray.ray.intersectPlane(ground, groundHit)) {
      walker.tap(groundHit.x, groundHit.z);
    }
  }
  sceneElement.addEventListener("pointerup", finishPointer);
  sceneElement.addEventListener("pointercancel", finishPointer);
  sceneElement.addEventListener("wheel", event => {
    event.preventDefault();
    const factor = Math.exp(-event.deltaY * .0014);
    if (view === "first") {
      eyeFov = clamp(eyeFov / factor, 48, 84);
      draw();
    } else {
      wantedZoom = clamp(wantedZoom * factor, .72, 2.34);
    }
  }, { passive: false });
  sceneElement.addEventListener("keydown", event => {
    const command = keys[event.key];
    if (!command || event.target !== sceneElement) return;
    event.preventDefault();
    action(command);
  });

  new ResizeObserver(resize).observe(sceneElement);
  ferryPosition();
  resize();
  setActive(true);
  return {
    resize, action, sail, setPause, setActive, setNight, walker,
    step(key) { walker.step(key, yaw); },
  };
}
