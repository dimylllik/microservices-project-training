import * as THREE from 'three';

const services = {
  users: { u: -3.8, v: 2.55, color: 0x81aaff, model: 'users' },
  orders: { u: -.45, v: .1, color: 0x55f5c2, model: 'orders' },
  catalog: { u: 3.85, v: 2.7, color: 0x64dbff, model: 'catalog' },
  broker: { u: -1.6, v: -3.3, color: 0xba8fff, model: 'broker' },
  worker: { u: 3.45, v: -2.9, color: 0xa4a7ff, model: 'worker' },
};

const linkSpecs = [
  { from: 'users', to: 'orders', bends: [[-2.6, 2.55], [-2.6, .65]], color: 0x78a2fb, flow: 'auth' },
  { from: 'orders', to: 'catalog', bends: [[1.5, .1], [1.5, 2.7]], color: 0x60f6cd, flow: 'price' },
  { from: 'orders', to: 'broker', bends: [[-.45, -1.7], [-1.6, -1.7]], color: 0xb099ff, flow: 'paid', delay: 0 },
  { from: 'broker', to: 'worker', bends: [[.7, -3.3], [1.9, -2.9]], color: 0xb099ff, flow: 'paid', delay: .44 },
];

const right = new THREE.Vector3(13, 0, -8).normalize();
const far = new THREE.Vector3(-8, 0, -13).normalize();

function planePoint(u, v, height = 0) {
  return new THREE.Vector3().addScaledVector(right, u).addScaledVector(far, v).setY(height);
}

function block(parent, material, size, position) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.position.set(...position);
  parent.add(mesh);
  return mesh;
}

function linedBlock(parent, material, size, position, color, opacity) {
  const mesh = block(parent, material, size, position);
  const outline = new THREE.LineSegments(
    new THREE.EdgesGeometry(mesh.geometry),
    new THREE.LineBasicMaterial({ color, transparent: true, opacity }),
  );
  mesh.add(outline);
  return mesh;
}

function glowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(48, 48, 0, 48, 48, 48);
  gradient.addColorStop(0, 'rgba(255,255,255,0.95)');
  gradient.addColorStop(.28, 'rgba(255,255,255,0.46)');
  gradient.addColorStop(.6, 'rgba(255,255,255,0.11)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 96, 96);
  return new THREE.CanvasTexture(canvas);
}

function buildService(stage, service, texture) {
  const { u, v, color, model } = service;
  const central = model === 'orders';
  const size = central ? 2.12 : 1.65;
  const group = new THREE.Group();
  group.position.copy(planePoint(u, v));
  stage.add(group);

  const base = new THREE.MeshStandardMaterial({ color: 0x17283e, metalness: .3, roughness: .42 });
  const tinted = new THREE.MeshStandardMaterial({
    color: new THREE.Color(color).multiplyScalar(.43),
    emissive: color,
    emissiveIntensity: .13,
    metalness: .26,
    roughness: .37,
  });
  const bright = new THREE.MeshBasicMaterial({ color });
  const smoke = new THREE.MeshStandardMaterial({ color: 0x182a47, metalness: .32, roughness: .4, emissive: color, emissiveIntensity: .08 });

  const halo = new THREE.Mesh(
    new THREE.PlaneGeometry(size * 2.8, size * 2.8),
    new THREE.MeshBasicMaterial({ color, map: texture, opacity: .24, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = .033;
  group.add(halo);

  linedBlock(group, base, [size + .15, .19, size + .15], [0, .125, 0], color, .36);
  linedBlock(group, tinted, [size, .06, size], [0, .231, 0], color, .72);
  linedBlock(group, smoke, [size - .15, .09, size - .15], [0, .306, 0], color, .43);

  for (const sign of [-1, 1]) {
    block(group, bright, [size * .36, .028, .035], [sign * size * .23, .23, size * .505]);
    block(group, bright, [.035, .028, size * .18], [size * .502, .23, sign * size * .26]);
  }

  const figure = new THREE.Group();
  group.add(figure);
  if (model === 'orders') {
    linedBlock(figure, tinted, [1.07, .86, 1.07], [0, .85, 0], color, .85);
    linedBlock(figure, smoke, [.83, .078, .83], [0, 1.31, 0], color, .8);
    const cap = block(figure, bright, [.34, .028, .34], [0, 1.366, 0]);
    cap.rotation.y = Math.PI / 4;
    for (let n = -1; n <= 1; n++) {
      block(figure, bright, [.48, .026, .02], [-.08, .86 + n * .132, .542]);
      block(figure, bright, [.02, .026, .32], [.545, .86 + n * .132, -.02]);
    }
  } else if (model === 'users') {
    for (const y of [.53, .79, 1.05]) {
      linedBlock(figure, tinted, [1.02, .18, .72], [0, y, 0], color, .67);
      block(figure, bright, [.28, .027, .024], [-.21, y, .37]);
      block(figure, bright, [.044, .04, .024], [.32, y, .37]);
    }
  } else if (model === 'catalog') {
    for (const x of [-.32, 0, .32]) {
      const height = .48 + (1 - Math.abs(x) / .32) * .24;
      linedBlock(figure, tinted, [.25, height, .78], [x, .365 + height / 2, 0], color, .75);
      block(figure, bright, [.1, .023, .027], [x, .46, .405]);
    }
  } else if (model === 'broker') {
    const locations = [[-.35, .73, .24], [.35, .73, .24], [0, 1.01, -.27]];
    const geometry = new THREE.IcosahedronGeometry(.255, 1);
    for (const [x, y, z] of locations) {
      const mesh = new THREE.Mesh(geometry, tinted);
      mesh.position.set(x, y, z);
      mesh.add(new THREE.LineSegments(new THREE.WireframeGeometry(geometry), new THREE.LineBasicMaterial({ color, transparent: true, opacity: .38 })));
      figure.add(mesh);
    }
    for (let n = 0; n < locations.length; n++) {
      const from = new THREE.Vector3(...locations[n]);
      const to = new THREE.Vector3(...locations[(n + 1) % locations.length]);
      figure.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(from, to), 1, .018, 5, false), bright));
    }
  } else {
    linedBlock(figure, tinted, [.86, .4, .8], [0, .56, 0], color, .76);
    linedBlock(figure, smoke, [.6, .24, .58], [0, .87, 0], color, .7);
    for (const x of [-.19, 0, .19]) {
      block(figure, bright, [.075, .04, .023], [x, .6, .413]);
    }
  }
  return {
    group,
    figure,
    halo,
    tinted,
    home: group.position.clone(),
    anchor: planePoint(u, v - (central ? 1.14 : .92), .13),
  };
}

function linkPath(spec) {
  const from = services[spec.from];
  const to = services[spec.to];
  const points = [[from.u, from.v], ...spec.bends, [to.u, to.v]]
    .map(([u, v]) => planePoint(u, v, .08));
  const path = new THREE.CurvePath();
  for (let index = 1; index < points.length - 1; index++) {
    const corner = points[index];
    const before = corner.clone().lerp(points[index - 1], .18);
    const after = corner.clone().lerp(points[index + 1], .18);
    path.add(new THREE.LineCurve3(points[index - 1], before));
    path.add(new THREE.QuadraticBezierCurve3(before, corner, after));
    points[index] = after;
  }
  path.add(new THREE.LineCurve3(points.at(-2), points.at(-1)));
  return path;
}

function buildLink(stage, spec, texture) {
  const path = linkPath(spec);
  const pipe = new THREE.Mesh(
    new THREE.TubeGeometry(path, 72, .021, 6, false),
    new THREE.MeshBasicMaterial({ color: spec.color, opacity: .66, transparent: true }),
  );
  const glow = new THREE.Mesh(
    new THREE.TubeGeometry(path, 72, .072, 6, false),
    new THREE.MeshBasicMaterial({ color: spec.color, opacity: .12, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  stage.add(pipe, glow);

  const packet = new THREE.Mesh(new THREE.SphereGeometry(.081, 14, 10), new THREE.MeshBasicMaterial({ color: spec.color }));
  const packetGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    color: spec.color,
    map: texture,
    opacity: .9,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }));
  packetGlow.scale.setScalar(.85);
  packet.add(packetGlow);
  stage.add(packet);
  return { ...spec, pipe, glow, path, packet };
}

export function mountTopology(viewport, container) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  } catch {
    viewport.classList.add('fallback');
    return () => {};
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 0);
  container.append(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-7, 7, 4, -4, .1, 80);
  const cameraPosition = new THREE.Vector3(8, 9.7, 13);
  const texture = glowTexture();
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const labels = Array.from(viewport.querySelectorAll('[data-node]'));

  scene.add(new THREE.HemisphereLight(0xd9f2ff, 0x273158, 2.15));
  const light = new THREE.DirectionalLight(0xebfaff, 2.25);
  light.position.set(-4, 10, 6);
  scene.add(light);
  const accent = new THREE.DirectionalLight(0x8c84ff, 1.35);
  accent.position.set(8, 4, -3);
  scene.add(accent);

  const grid = new THREE.GridHelper(16.5, 30, 0x39516d, 0x293b56);
  grid.material.transparent = true;
  grid.material.opacity = .52;
  scene.add(grid);
  const wire = new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints([[-6, -4.55], [6, -4.55], [6, 4.55], [-6, 4.55]]
      .map(([u, v]) => planePoint(u, v, .021))),
    new THREE.LineBasicMaterial({ color: 0x536b88, opacity: .47, transparent: true }),
  );
  scene.add(wire);

  const nodes = Object.fromEntries(Object.entries(services).map(([id, service]) => [id, buildService(scene, service, texture)]));
  const nodeEntries = Object.entries(nodes);
  const links = linkSpecs.map((spec) => buildLink(scene, spec, texture));
  const origin = nodes.orders.home;
  const projected = new THREE.Vector3();
  const target = new THREE.Vector2();
  const tilt = new THREE.Vector2();
  const neutralTilt = new THREE.Vector2();
  let labelWidths = [];
  let flow = 'overview';
  let selectedNode;
  let paused = false;
  let startedAt;
  let previouslyAnimating = false;
  let motionTime = 0;
  let previousTime;
  let visible = true;
  let width = 1;
  let height = 1;

  function updateSize() {
    width = viewport.clientWidth;
    height = viewport.clientHeight;
    if (!width || !height) return;
    labelWidths = labels.map((label) => label.offsetWidth / 2 + 5);
    const halfHeight = Math.max(3.45, (width < 460 ? 6.55 : 6.95) / (width / height));
    const halfWidth = halfHeight * width / height;
    Object.assign(camera, { left: -halfWidth, right: halfWidth, top: halfHeight, bottom: -halfHeight });
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  }

  const observer = new ResizeObserver(updateSize);
  observer.observe(viewport);
  updateSize();
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; }, { rootMargin: '60px' }).observe(viewport);
  viewport.addEventListener('pointermove', (event) => {
    const box = viewport.getBoundingClientRect();
    target.set((event.clientX - box.left) / box.width - .5, (event.clientY - box.top) / box.height - .5);
  });
  viewport.addEventListener('pointerleave', () => target.set(0, 0));

  renderer.setAnimationLoop((time) => {
    if (!visible || !width || !height || document.hidden) {
      previousTime = undefined;
      return;
    }
    const seconds = time / 1000;
    startedAt ??= seconds;
    const animate = !reducedMotion.matches && !paused;
    const elapsed = reducedMotion.matches ? 2 : seconds - startedAt;
    const entrance = THREE.MathUtils.smoothstep(elapsed, .3, 1.35);
    if (animate && previouslyAnimating && previousTime !== undefined) {
      motionTime += Math.min(.05, seconds - previousTime);
    }
    previouslyAnimating = animate;
    previousTime = seconds;
    tilt.lerp(animate ? target : neutralTilt, .055);
    camera.position.copy(cameraPosition).addScaledVector(right, tilt.x * .65);
    camera.position.y += tilt.y * .55;
    camera.lookAt(0, .54, 0);
    camera.updateMatrixWorld();

    for (const [index, [id, node]] of nodeEntries.entries()) {
      const delay = id === 'orders' ? 0 : .15 + index * .085;
      node.deploy = THREE.MathUtils.smoothstep(elapsed, delay, delay + .95);
      node.group.position.copy(origin).lerp(node.home, node.deploy);
      node.group.position.y += Math.sin(node.deploy * Math.PI) * .23;
      node.group.scale.setScalar(.43 + .57 * node.deploy);
      const isIncluded = selectedNode
        ? selectedNode === id
        : flow === 'overview' || (flow === 'price' && (id === 'orders' || id === 'catalog'))
          || (flow === 'paid' && ['orders', 'broker', 'worker'].includes(id));
      node.tinted.emissiveIntensity = isIncluded ? .20 : .045;
      node.halo.material.opacity = isIncluded ? .31 : .085;
      node.figure.position.y = !reducedMotion.matches && isIncluded ? Math.sin(motionTime * 1.45 + services[id].u) * .043 : 0;
    }

    for (const link of links) {
      const active = !selectedNode && (flow === 'overview' || flow === link.flow);
      const indexCount = link.pipe.geometry.index.count;
      const visibleIndices = Math.floor(indexCount * entrance / 3) * 3;
      link.pipe.geometry.setDrawRange(0, visibleIndices);
      link.glow.geometry.setDrawRange(0, visibleIndices);
      link.pipe.material.opacity = THREE.MathUtils.lerp(link.pipe.material.opacity, active ? .86 : .28, .12);
      link.glow.material.opacity = THREE.MathUtils.lerp(link.glow.material.opacity, active ? .16 : .025, .12);
      const cycle = motionTime / (link.flow === 'paid' ? 4.1 : 3.15);
      const progress = (cycle + 1 - (link.delay ?? 0)) % 1;
      const movement = link.flow === 'price' ? (progress < .5 ? progress * 2 : (1 - progress) * 2) : progress * 2.05;
      link.packet.visible = !reducedMotion.matches && active && entrance > .96 && movement <= 1;
      if (link.packet.visible) {
        link.packet.position.copy(link.path.getPointAt(movement));
        link.packet.position.y += .115;
      }
    }

    for (const [index, label] of labels.entries()) {
      const node = nodes[label.dataset.node];
      projected.copy(node.anchor).sub(node.home).add(node.group.position).project(camera);
      const x = (projected.x * .5 + .5) * width;
      const halfLabel = labelWidths[index];
      label.style.left = Math.min(width - halfLabel, Math.max(halfLabel, x)) + 'px';
      label.style.top = (.5 - projected.y * .5) * height + 'px';
      label.style.opacity = String(THREE.MathUtils.smoothstep(node.deploy, .48, .94));
    }
    renderer.render(scene, camera);
  });

  return (nextFlow, node, pauseMotion) => {
    flow = nextFlow;
    selectedNode = node;
    paused = pauseMotion;
  };
}
