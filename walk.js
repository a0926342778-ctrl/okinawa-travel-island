"use strict";

const walkNodes = {
  dock: [2.72, .35, 6.8],
  landing: [2.61, .76, 5.24],
  promenade: [1.43, .77, 4.63],
  street: [.02, .84, 3.48],
  west: [-1.48, .77, 2.9],
  plaza: [-3.3, .77, 1.41],
  village: [-5.42, .83, 3.18],
  grove: [-2.76, .77, -.8],
  aquariumTurn: [-3.27, .77, -2.12],
  aquarium: [-5.35, .84, -2.42],
  coastTurn: [-1.77, .77, -2.79],
  cape: [-2.17, .77, -5.16],
  east: [3.17, .77, 1.96],
  castle: [5.26, .77, 1.79],
  bayPath: [3.86, .77, -.35],
  bridgehead: [5.63, .58, -2.66],
  bridge: [6.9, .54, -3.5],
  kouri: [8.22, .52, -4.36],
};

const walkEdges = [
  ["dock", "landing"], ["landing", "promenade"], ["promenade", "street"], ["street", "west"],
  ["west", "plaza"], ["plaza", "village"], ["plaza", "grove"], ["grove", "aquariumTurn"],
  ["aquariumTurn", "aquarium"], ["grove", "coastTurn"], ["coastTurn", "cape"],
  ["grove", "bayPath"], ["street", "east"], ["east", "castle"], ["east", "bayPath"],
  ["bayPath", "bridgehead"], ["bridgehead", "bridge"], ["bridge", "kouri"],
];

const walkDirections = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

function createWalk({ T, scene, add, block, orb, cylinder, coast, outerIslet }) {
  const positions = new Map(Object.entries(walkNodes).map(([id, xyz]) => [id, new T.Vector3(...xyz)]));
  const neighbors = new Map([...positions.keys()].map(id => [id, []]));
  const pathMaterial = new T.MeshStandardMaterial({ color: 0xe9cb91, roughness: .92 });

  for (const [a, b] of walkEdges) {
    neighbors.get(a).push(b);
    neighbors.get(b).push(a);
    if (a === "dock" || a === "bridgehead" || a === "bridge") continue;
    const x = positions.get(a).clone();
    const y = positions.get(b).clone();
    x.y -= .063;
    y.y -= .063;
    const walkSurface = new T.Mesh(new T.TubeGeometry(new T.LineCurve3(x, y), 1, .105, 7, false), pathMaterial);
    walkSurface.receiveShadow = true;
    scene.add(walkSurface);
  }
  const rampOrigin = positions.get("dock");
  const rampEnd = positions.get("landing");
  const rampPoint = new T.Vector3();
  for (let i = 0; i <= 12; i++) {
    rampPoint.copy(rampOrigin).lerp(rampEnd, i / 12);
    block(scene, rampPoint.x, rampPoint.y - .036, rampPoint.z, .83, .073, .147, i % 2 ? 0xc79c70 : 0xe1bc86);
  }

  function modelPerson({ shirt, skin, pants, hair, pack, size = 1 }) {
    const root = new T.Group();
    const body = new T.Group();
    root.add(body);
    root.scale.setScalar(size);
    scene.add(root);
    add(body, orb, shirt, 0, .47, 0, .13, .168, .10);
    add(body, orb, skin, 0, .697, .013, .099, .106, .09);
    add(body, orb, hair, 0, .739, -.026, .101, .075, .096);
    for (const side of [-1, 1]) {
      add(body, orb, skin, side * .09, .69, .012, .018, .023, .02);
      add(body, orb, 0x22283a, side * .034, .713, .093, .01, .012, .01, false);
    }
    if (pack) {
      const backpack = add(body, orb, pack, 0, .469, -.105, .109, .141, .07);
      backpack.rotation.x = .04;
      add(body, orb, 0x41626d, 0, .535, -.153, .069, .034, .019);
    }
    const limbs = [];
    for (const side of [-1, 1]) {
      const arm = new T.Group();
      arm.position.set(side * .129, .545, 0);
      arm.rotation.z = side * .16;
      body.add(arm);
      add(arm, orb, shirt, 0, -.055, 0, .042, .091, .039);
      add(arm, orb, skin, side * .01, -.175, 0, .039, .075, .037);
      const leg = new T.Group();
      leg.position.set(side * .059, .332, 0);
      body.add(leg);
      add(leg, orb, pants, 0, -.125, 0, .054, .155, .048);
      add(leg, orb, 0xf4e6d7, 0, -.277, .027, .056, .035, .071);
      limbs.push({ arm, leg, side });
    }
    return {
      root,
      pose(phase, inMotion) {
        const sweep = inMotion ? Math.sin(phase) * .65 : 0;
        for (const { arm, leg, side } of limbs) {
          arm.rotation.x = -side * sweep * .74;
          leg.rotation.x = side * sweep;
        }
        body.position.y = inMotion ? .027 * Math.abs(Math.sin(phase)) : 0;
      },
    };
  }

  const player = modelPerson({ shirt: 0xfb6245, skin: 0xf0bd91, pants: 0x1a4161, hair: 0x382b30, pack: 0xffd579 });
  const baseMarker = new T.Mesh(new T.RingGeometry(.17, .235, 28), new T.MeshBasicMaterial({ color: 0xffdd63, side: T.DoubleSide }));
  baseMarker.rotation.x = -Math.PI / 2;
  baseMarker.position.y = .028;
  player.root.add(baseMarker);
  player.root.position.copy(positions.get("dock"));
  const position = player.root.position;

  const visitors = [
    { trail: ["plaza", "west", "street"], shirt: 0x70c8ea, skin: 0xa56547, pants: 0xf3d9b0, hair: 0x27232c, pack: 0x43829c, speed: .46, offset: 1.4 },
    { trail: ["east", "castle"], shirt: 0xf8b0d2, skin: 0xf7cbab, pants: 0x6c5571, hair: 0x664236, speed: .39, offset: .65 },
    { trail: ["aquarium", "aquariumTurn", "grove"], shirt: 0x78d39c, skin: 0xdca873, pants: 0x263b5b, hair: 0x513334, pack: 0xefd99a, speed: .43, offset: 1.9 },
    { trail: ["bayPath", "bridgehead", "bridge", "kouri"], shirt: 0xf9ce76, skin: 0xcd906f, pants: 0x326563, hair: 0x242534, speed: .53, offset: 3.2 },
  ].map(visitor => {
    const model = modelPerson({ ...visitor, size: .86 });
    const line = new T.CurvePath();
    for (let i = 1; i < visitor.trail.length; i++) {
      line.add(new T.LineCurve3(positions.get(visitor.trail[i - 1]), positions.get(visitor.trail[i])));
    }
    return { model, line, length: line.getLength(), speed: visitor.speed, offset: visitor.offset };
  });

  const trolley = new T.Group();
  scene.add(trolley);
  block(trolley, 0, .16, 0, .55, .17, .27, 0xee8751);
  block(trolley, -.045, .278, 0, .31, .13, .23, 0xf7d196);
  for (const x of [-.17, .18]) for (const z of [-.139, .139]) {
    add(trolley, cylinder, 0x283447, x, .092, z, .077, .048, .077).rotation.x = Math.PI / 2;
  }
  for (const [x, z] of [[-.82, 3.82], [4.74, 1.94], [-5.47, -1.97]]) {
    block(scene, x, .89, z, .42, .064, .19, 0xa36b48);
    block(scene, x, .98, z - .085, .42, .11, .045, 0xb77c55);
    for (const dx of [-.146, .146]) block(scene, x + dx, .81, z, .047, .13, .08, 0x564d43);
  }
  const sign = new T.Group();
  sign.position.set(2.96, .75, 5.05);
  scene.add(sign);
  block(sign, 0, .23, 0, .067, .46, .067, 0x875f47);
  block(sign, 0, .45, 0, .42, .14, .056, 0x367c72);
  block(sign, 0, .457, .032, .24, .022, .012, 0xf7d693);

  const routeLayer = new T.Group();
  scene.add(routeLayer);
  const routeGeometry = new T.SphereGeometry(.052, 7, 5);
  const routeMaterial = new T.MeshBasicMaterial({ color: 0xffe47c });
  const routeDots = new T.InstancedMesh(routeGeometry, routeMaterial, 160);
  routeDots.frustumCulled = false;
  routeDots.count = 0;
  routeLayer.add(routeDots);
  const dotMatrix = new T.Matrix4();
  const mapCanvas = document.getElementById("trail-map");
  const mapContext = mapCanvas.getContext("2d");
  const routePosition = document.getElementById("trail-position");
  const routeStatus = document.getElementById("trail-status");
  const routeStop = document.getElementById("stop-trail");
  const atLabel = { dock: "碼頭", village: "美國村", aquarium: "美麗海水族館", cape: "萬座毛", street: "國際通", castle: "首里城公園", kouri: "古宇利島" };
  let at = "dock";
  let onEdge = null;
  let destination = null;
  let route = [];
  let planned = [];
  let preview = [];
  let travelName = "";
  let phase = 0;
  const activeDirections = new Set();
  const visitorTangent = new T.Vector3();

  function shortest(start, goal) {
    const costs = new Map([[start, 0]]);
    const links = new Map();
    const open = new Set(positions.keys());
    while (open.size) {
      let current;
      for (const id of open) {
        if (costs.has(id) && (current === undefined || costs.get(id) < costs.get(current))) current = id;
      }
      if (current === undefined || current === goal) break;
      open.delete(current);
      for (const next of neighbors.get(current)) {
        const cost = costs.get(current) + positions.get(current).distanceTo(positions.get(next));
        if (cost >= (costs.get(next) ?? Infinity)) continue;
        costs.set(next, cost);
        links.set(next, current);
      }
    }
    if (!costs.has(goal)) return { cost: Infinity, steps: [] };
    const steps = [goal];
    while (steps[0] !== start) steps.unshift(links.get(steps[0]));
    return { cost: costs.get(goal), steps };
  }

  function plan(goal) {
    const ends = onEdge ?? [at];
    let best = { cost: Infinity, steps: [] };
    for (const node of ends) {
      const startGap = position.distanceTo(positions.get(node));
      const { cost, steps } = shortest(node, goal);
      if (cost + startGap < best.cost) best = { cost: cost + startGap, steps: startGap < .025 ? steps.slice(1) : steps };
    }
    return best.steps;
  }

  function paintMiniMap() {
    if (!mapContext) return;
    const ctx = mapContext;
    const w = mapCanvas.width;
    const h = mapCanvas.height;
    const scale = Math.min((w - 16) / 23, (h - 10) / 15.4);
    const mx = x => w * .49 + x * scale;
    const mz = z => h * .49 + z * scale;
    function polygon(points, color) {
      ctx.beginPath();
      points.forEach(([x,z], i) => i ? ctx.lineTo(mx(x), mz(z)) : ctx.moveTo(mx(x), mz(z)));
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
    }
    ctx.fillStyle = "#164b5d";
    ctx.fillRect(0, 0, w, h);
    polygon(coast.map(([x,z]) => [x * 1.12, z * 1.12]), "#3f9c9b");
    polygon(coast, "#438b68");
    polygon(outerIslet.map(([x,z]) => [x + 8.9, z - 4.7]), "#489e73");
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 3.4;
    ctx.strokeStyle = "#bddac6";
    for (const [a,b] of walkEdges) {
      const x = positions.get(a);
      const y = positions.get(b);
      ctx.beginPath();
      ctx.moveTo(mx(x.x), mz(x.z));
      ctx.lineTo(mx(y.x), mz(y.z));
      ctx.stroke();
    }
    const steps = route.length ? route : preview;
    if (steps.length) {
      ctx.strokeStyle = "#ffdf64";
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      ctx.moveTo(mx(position.x), mz(position.z));
      for (const id of steps) {
        const v = positions.get(id);
        ctx.lineTo(mx(v.x), mz(v.z));
      }
      ctx.stroke();
    }
    ctx.fillStyle = "#b0f3df";
    for (const id of Object.keys(atLabel)) {
      const v = positions.get(id);
      ctx.beginPath();
      ctx.arc(mx(v.x), mz(v.z), 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#ff7959";
    ctx.strokeStyle = "#fff1c5";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(mx(position.x), mz(position.z), 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  function showDottedRoute(steps) {
    let count = 0;
    let from = position;
    for (const id of steps) {
      const to = positions.get(id);
      const pieces = Math.max(1, Math.ceil(from.distanceTo(to) / .235));
      for (let i = 1; i <= pieces && count < 160; i++) {
        const p = i / pieces;
        dotMatrix.makeTranslation(
          T.MathUtils.lerp(from.x, to.x, p), T.MathUtils.lerp(from.y, to.y, p) + .052, T.MathUtils.lerp(from.z, to.z, p),
        );
        routeDots.setMatrixAt(count++, dotMatrix);
      }
      from = to;
    }
    routeDots.count = count;
    routeDots.instanceMatrix.needsUpdate = true;
    paintMiniMap();
  }

  function setStatus(text) {
    routeStatus.textContent = text;
    routeStop.hidden = route.length === 0;
    routePosition.textContent = onEdge ? "旅人位於步道" : `旅人位於${atLabel[at] ?? "步道交會處"}`;
  }

  function previewTo(id, name = atLabel[id]) {
    if (!positions.has(id) || route.length || activeDirections.size) return;
    preview = plan(id);
    showDottedRoute(preview);
    setStatus(preview.length ? `已規劃前往${name}的路線。` : `你已在${name}。`);
  }

  function clearPreview() {
    preview = [];
    if (route.length) return;
    showDottedRoute([]);
    setStatus("選景點規劃路線，或直接沿步道散步。");
  }

  function goTo(id, name = atLabel[id] || "指定步道") {
    if (!positions.has(id)) return;
    activeDirections.clear();
    destination = id;
    travelName = name;
    route = plan(id);
    planned = [...route];
    preview = [];
    showDottedRoute(planned);
    setStatus(route.length ? `正在前往${name}…` : `你已在${name}。`);
  }

  function stop() {
    route = [];
    planned = [];
    preview = [];
    destination = null;
    activeDirections.clear();
    player.pose(0, false);
    showDottedRoute([]);
    setStatus("旅人已停下，可以繼續散步。");
  }

  function returnToDock() {
    at = "dock";
    onEdge = null;
    position.copy(positions.get(at));
    stop();
    setStatus("選景點規劃路線，或直接沿步道散步。");
  }

  function bestNodeForDirection(heading) {
    const direction = new T.Vector2();
    for (const key of activeDirections) {
      const [x, y] = walkDirections[key];
      direction.x += x;
      direction.y += y;
    }
    if (!direction.lengthSq()) return;
    direction.normalize();
    const worldX = Math.cos(heading) * direction.x + Math.sin(heading) * direction.y;
    const worldZ = -Math.sin(heading) * direction.x + Math.cos(heading) * direction.y;
    let dot = .22;
    let pick;
    for (const id of onEdge ?? neighbors.get(at)) {
      const p = positions.get(id);
      const x = p.x - position.x;
      const z = p.z - position.z;
      const length = Math.hypot(x, z);
      if (length < .015) continue;
      const candidate = (x * worldX + z * worldZ) / length;
      if (candidate > dot) {
        dot = candidate;
        pick = id;
      }
    }
    return pick;
  }

  function directionOn(key) {
    if (!(key in walkDirections) || activeDirections.has(key)) return;
    if (route.length || preview.length) stop();
    activeDirections.add(key);
  }

  function directionOff(key) {
    activeDirections.delete(key);
  }

  function step(key, heading) {
    directionOn(key);
    const target = bestNodeForDirection(heading);
    directionOff(key);
    if (target) goTo(target);
  }

  function tap(x, z) {
    let best = 1.15;
    let end;
    for (const [a,b] of walkEdges) {
      const va = positions.get(a);
      const vb = positions.get(b);
      const dx = vb.x - va.x;
      const dz = vb.z - va.z;
      const amount = Math.max(0, Math.min(1, ((x - va.x) * dx + (z - va.z) * dz) / (dx * dx + dz * dz)));
      const distance = Math.hypot(x - (va.x + amount * dx), z - (va.z + amount * dz));
      if (distance < best) {
        best = distance;
        end = amount < .5 ? a : b;
      }
    }
    if (end) goTo(end);
  }

  function travel(dt, heading, animate, t) {
    const manual = activeDirections.size > 0;
    const next = manual ? bestNodeForDirection(heading) : route[0];
    let changed = false;
    if (next) {
      const p = positions.get(next);
      const distance = position.distanceTo(p);
      if (!onEdge && next !== at) onEdge = [at, next];
      if (distance > .002) {
        const angle = Math.atan2(p.x - position.x, p.z - position.z);
        const turn = angle - player.root.rotation.y;
        player.root.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 19);
      }
      const stride = 2.02 * dt;
      phase += 13 * dt;
      if (distance <= stride) {
        position.copy(p);
        at = next;
        onEdge = null;
        if (!manual) route.shift();
        if (!route.length && destination === at) {
          planned = [];
          showDottedRoute([]);
          setStatus(`已抵達${travelName}。`);
          destination = null;
        } else {
          routePosition.textContent = `旅人位於${atLabel[at] ?? "步道交會處"}`;
        }
      } else {
        position.lerp(p, stride / distance);
        if (routePosition.textContent !== "旅人位於步道") routePosition.textContent = "旅人位於步道";
      }
      paintMiniMap();
      changed = true;
    }
    player.pose(phase, Boolean(next) && animate);
    if (animate) {
      for (const { model, line, speed, length, offset } of visitors) {
        const cycle = ((t * speed + offset) % (length * 2)) / length;
        const forward = cycle < 1;
        const part = forward ? cycle : 2 - cycle;
        model.root.position.copy(line.getPoint(part));
        line.getTangent(part, visitorTangent);
        model.root.rotation.y = Math.atan2(visitorTangent.x, visitorTangent.z) + (forward ? 0 : Math.PI);
        model.pose(t * 5.6 + offset, true);
      }
      const car = (t * .27) % 2;
      trolley.position.set(-.52 + (car <= 1 ? car : 2 - car) * 1.6, .82, 3.95);
      trolley.rotation.y = car <= 1 ? 0 : Math.PI;
    }
    return changed;
  }

  travel(0, 0, true, 0);
  paintMiniMap();
  return {
    position, travel, goTo, previewTo, clearPreview, directionOn, directionOff, step, tap, stop, returnToDock,
    showTraveler(value) { player.root.visible = value; },
  };
}
