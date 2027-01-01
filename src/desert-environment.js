import * as THREE from "three";

function seededRandom(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function createSaltCrustTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas texture support is unavailable.");
  const image = ctx.createImageData(512, 512);
  const random = seededRandom(74129);
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 512; x++) {
      const broad = Math.sin(x * 0.018 + Math.sin(y * 0.012) * 2.4) * 5;
      const ripple = Math.sin(y * 0.31 + Math.sin(x * 0.035) * 1.8) * 5;
      const fine = (random() - 0.5) * 15;
      const grain = broad + ripple + fine;
      const i = (y * 512 + x) * 4;
      image.data[i] = Math.max(0, Math.min(255, 190 + grain));
      image.data[i + 1] = Math.max(0, Math.min(255, 151 + grain * 0.82));
      image.data[i + 2] = Math.max(0, Math.min(255, 105 + grain * 0.62));
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  // Fine, wind-combed ripple streaks break up the surface without polygon cracks.
  ctx.globalAlpha = 0.13;
  for (let i = 0; i < 150; i++) {
    const y = random() * 512;
    ctx.strokeStyle = random() > 0.5 ? "#fff0d0" : "#73573b";
    ctx.lineWidth = 0.5 + random() * 1.2;
    ctx.beginPath();
    ctx.moveTo(random() * 512, y);
    ctx.bezierCurveTo(150 + random() * 120, y - 8, 300 + random() * 100, y + 8, 512, y - 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 3);
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}
function makeGradientSky(radius, horizonHex, zenithHex) {
  const geometry = new THREE.SphereGeometry(radius, 32, 20);
  const positions = geometry.attributes.position;
  const colors = new Float32Array(positions.count * 3);
  const horizon = new THREE.Color(horizonHex);
  const zenith = new THREE.Color(zenithHex);
  const color = new THREE.Color();
  for (let i = 0; i < positions.count; i++) {
    const height = THREE.MathUtils.clamp((positions.getY(i) / radius + 0.04) / 1.04, 0, 1);
    color.lerpColors(horizon, zenith, Math.pow(height, 0.82));
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  const material = new THREE.MeshBasicMaterial({
    vertexColors: true,
    side: THREE.BackSide,
    fog: false,
    depthWrite: false
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = -1000;
  mesh.userData.noGameShadows = true;
  return mesh;
}

function createSunHaloTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas texture support is unavailable.");
  const gradient = ctx.createRadialGradient(64, 64, 3, 64, 64, 64);
  gradient.addColorStop(0, "rgba(255, 240, 194, 0.9)");
  gradient.addColorStop(0.22, "rgba(255, 221, 157, 0.48)");
  gradient.addColorStop(0.58, "rgba(255, 197, 128, 0.14)");
  gradient.addColorStop(1, "rgba(255, 188, 118, 0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeDune(width, depth, peak, seed, material) {
  const geometry = new THREE.PlaneGeometry(width, depth, 48, 18);
  const positions = geometry.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const along = positions.getX(i);
    const across = positions.getY(i);
    const edgeFade = Math.pow(Math.max(0, 1 - Math.abs(across) / (depth * 0.5)), 1.7);
    const ridge = 0.72 + 0.18 * Math.sin(along * 0.16 + seed) + 0.1 * Math.sin(along * 0.31 - seed);
    const ripples = Math.sin(along * 0.42 + across * 0.16 + seed) * 0.12;
    positions.setZ(i, peak * edgeFade * ridge + ripples * edgeFade);
  }
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = -0.16;
  mesh.receiveShadow = true;
  return mesh;
}

function createMesa(x, z, height, seed, materials) {
  const group = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(2.4, 5.6, height * 0.62, 7, 1),
    materials.base
  );
  base.position.y = height * 0.31;
  base.rotation.y = seed;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  const capHeight = height * 0.24;
  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(1.55, 2.6, capHeight, 7, 1),
    materials.cap
  );
  cap.position.y = height * 0.62 + capHeight * 0.5;
  cap.rotation.y = seed * 0.7;
  cap.castShadow = true;
  cap.receiveShadow = true;
  group.add(cap);

  const ledge = new THREE.Mesh(
    new THREE.CylinderGeometry(1.9, 2.0, 0.42, 7, 1),
    materials.base
  );
  ledge.position.y = height * 0.62 + capHeight + 0.08;
  ledge.rotation.y = seed * 1.3;
  group.add(ledge);

  const random = seededRandom(Math.floor(seed * 10000) + 91);
  for (let i = 0; i < 5; i++) {
    const rock = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.55 + random() * 0.8, 0),
      materials.cap
    );
    const angle = random() * Math.PI * 2;
    const radius = 3.7 + random() * 2.0;
    rock.position.set(Math.cos(angle) * radius, 0.35 + random() * 0.4, Math.sin(angle) * radius);
    rock.rotation.set(random(), random() * Math.PI, random());
    rock.scale.y = 0.55 + random() * 0.5;
    rock.castShadow = true;
    group.add(rock);
  }
  group.position.set(x, 0, z);
  return group;
}

function createWreck(seed, materials) {
  const random = seededRandom(seed * 333 + 19);
  const group = new THREE.Group();

  const hull = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.82, 1.75), materials.hull);
  hull.position.y = 0.55;
  hull.rotation.z = -0.08;
  hull.castShadow = true;
  hull.receiveShadow = true;
  group.add(hull);

  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.34, 1.55), materials.rust);
  deck.position.set(-0.1, 1.08, 0);
  deck.rotation.z = 0.06;
  deck.castShadow = true;
  group.add(deck);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.9, 1.15), materials.rust);
  cabin.position.set(-0.55, 1.55, 0);
  cabin.rotation.y = 0.08;
  cabin.castShadow = true;
  group.add(cabin);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.11, 3.25, 6), materials.hull);
  mast.position.set(1.25, 1.9, -0.12);
  mast.rotation.z = 0.43 + random() * 0.22;
  mast.castShadow = true;
  group.add(mast);

  for (let i = 0; i < 4; i++) {
    const crate = new THREE.Mesh(
      new THREE.BoxGeometry(0.55 + random() * 0.25, 0.45 + random() * 0.2, 0.52),
      materials.crate
    );
    crate.position.set(-1.25 + i * 0.66, 1.35, 0.55 + (i % 2) * 0.12);
    crate.rotation.y = random() * 0.5;
    crate.castShadow = true;
    group.add(crate);
  }

  const brokenBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 2.6, 5), materials.rust);
  brokenBeam.position.set(-1.5, 1.15, -0.85);
  brokenBeam.rotation.set(0.8, 0.1, -0.7);
  brokenBeam.castShadow = true;
  group.add(brokenBeam);

  group.scale.setScalar(0.82 + random() * 0.28);
  return group;
}

function createCloudCluster(seed, geometry, brightMaterial, shadeMaterial) {
  const random = seededRandom(seed * 1709 + 7);
  const group = new THREE.Group();
  const puffs = [
    [-2.7, 0, 0, 2.8, 0.8, 1.35],
    [-0.8, 0.55, 0.15, 3.2, 1.25, 1.6],
    [1.7, 0.2, -0.1, 3.0, 0.95, 1.45],
    [3.8, -0.1, 0.1, 2.0, 0.7, 1.2],
    [0.3, -0.55, 0.6, 2.8, 0.62, 1.25],
    [-1.7, -0.45, -0.6, 2.0, 0.58, 1.15]
  ];
  for (let i = 0; i < puffs.length; i++) {
    const [x, y, z, sx, sy, sz] = puffs[i];
    const puff = new THREE.Mesh(geometry, i % 3 === 0 ? shadeMaterial : brightMaterial);
    puff.position.set(x + (random() - 0.5) * 0.35, y + (random() - 0.5) * 0.18, z);
    puff.scale.set(sx, sy, sz);
    puff.userData.noGameShadows = true;
    group.add(puff);
  }
  group.userData.noGameShadows = true;
  return group;
}


function riverCenterAt(z) {
  const t = (z + 49) / 98;
  return Math.sin(t * Math.PI * 2.25 - 0.55) * 6.2 +
    Math.sin(t * Math.PI * 5.1) * 1.4;
}

function registerLandmark(chunkRenderer, group, name, terrain = false) {
  group.name = name;
  group.userData.editorWorldObject = true;
  group.userData.editorTerrain = terrain;
  chunkRenderer.register(group);
  return group;
}

function createStoneCrossing(z, materials) {
  const group = new THREE.Group();
  const x = riverCenterAt(z);
  const slope = (riverCenterAt(z + 0.5) - riverCenterAt(z - 0.5));
  group.position.set(x, 0, z);
  group.rotation.y = Math.atan(slope);

  const deck = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.28, 2.25), materials.deck);
  deck.position.y = 0.22;
  deck.castShadow = true;
  deck.receiveShadow = true;
  group.add(deck);

  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(7.25, 0.13, 0.13), materials.rail);
    rail.position.set(0, 0.55, side * 1.02);
    rail.castShadow = true;
    group.add(rail);
    for (const xPost of [-3.35, -1.7, 0, 1.7, 3.35]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.58, 0.16), materials.rail);
      post.position.set(xPost, 0.48, side * 1.02);
      post.castShadow = true;
      group.add(post);
    }
  }
  return group;
}

function createRadioOutpost() {
  const group = new THREE.Group();
  const concrete = new THREE.MeshStandardMaterial({ color: 0x777365, roughness: 1 });
  const rust = new THREE.MeshStandardMaterial({ color: 0x855b43, roughness: 0.95 });
  const faded = new THREE.MeshStandardMaterial({ color: 0xb59a70, roughness: 1 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x454943, roughness: 1 });

  const pad = new THREE.Mesh(new THREE.BoxGeometry(9, 0.2, 7), concrete);
  pad.position.y = 0.08;
  pad.receiveShadow = true;
  group.add(pad);

  const hut = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.15, 2.8), faded);
  hut.position.set(-1.4, 1.16, 0.8);
  hut.castShadow = true;
  hut.receiveShadow = true;
  group.add(hut);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.22, 3.2), rust);
  roof.position.set(-1.4, 2.32, 0.8);
  roof.rotation.z = -0.035;
  roof.castShadow = true;
  group.add(roof);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.16, 7.8, 7), dark);
  mast.position.set(3.05, 3.9, -1.6);
  mast.rotation.z = -0.035;
  mast.castShadow = true;
  group.add(mast);
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.4, 6), rust);
  antenna.position.set(3.05, 7.65, -1.6);
  antenna.rotation.z = Math.PI / 2;
  group.add(antenna);
  const dish = new THREE.Mesh(new THREE.SphereGeometry(0.72, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.48), faded);
  dish.position.set(2.25, 5.8, -1.6);
  dish.rotation.z = Math.PI / 2.4;
  group.add(dish);

  for (let i = 0; i < 3; i++) {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.72, 0.8), rust);
    crate.position.set(-3.1 + i * 1.05, 0.55, -2.45);
    crate.rotation.y = i * 0.17;
    crate.castShadow = true;
    group.add(crate);
  }
  group.position.set(-27, 0, 7);
  return group;
}

function createSaltworks() {
  const group = new THREE.Group();
  const timber = new THREE.MeshStandardMaterial({ color: 0x705b43, roughness: 1 });
  const rust = new THREE.MeshStandardMaterial({ color: 0x916044, roughness: 0.95 });
  const pale = new THREE.MeshStandardMaterial({ color: 0xb9a47e, roughness: 1 });

  const platform = new THREE.Mesh(new THREE.BoxGeometry(8, 0.18, 5.6), pale);
  platform.position.y = 0.09;
  platform.receiveShadow = true;
  group.add(platform);

  for (let i = 0; i < 3; i++) {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.82, 1.75, 9), rust);
    tank.position.set(-2.5 + i * 1.65, 1.05, 1.1);
    tank.castShadow = true;
    tank.receiveShadow = true;
    group.add(tank);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.73, 0.73, 0.12, 9), timber);
    lid.position.set(-2.5 + i * 1.65, 1.98, 1.1);
    group.add(lid);
  }

  const conveyor = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.22, 0.72), timber);
  conveyor.position.set(1.35, 1.35, -1.25);
  conveyor.rotation.z = -0.24;
  conveyor.castShadow = true;
  group.add(conveyor);
  for (const x of [-0.1, 2.7]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 1.4, 6), timber);
    leg.position.set(x, 0.72, -1.25);
    leg.castShadow = true;
    group.add(leg);
  }

  const crane = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 4.6, 6), rust);
  crane.position.set(3.1, 2.25, -2.0);
  crane.rotation.z = 0.08;
  crane.castShadow = true;
  group.add(crane);
  const boom = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.13, 0.13), rust);
  boom.position.set(2.1, 4.35, -2.0);
  group.add(boom);

  group.position.set(18, 0, 29);
  group.rotation.y = -0.22;
  return group;
}

function createSaltPillarField(seed, material) {
  const random = seededRandom(seed);
  const group = new THREE.Group();
  const count = 5 + Math.floor(random() * 3);
  for (let i = 0; i < count; i++) {
    const height = 1.2 + random() * 3.0;
    const base = 0.34 + random() * 0.42;
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(base * 0.42, base, height, 5, 1),
      material
    );
    pillar.position.set((random() - 0.5) * 5.2, height * 0.5, (random() - 0.5) * 4.4);
    pillar.rotation.z = (random() - 0.5) * 0.22;
    pillar.rotation.x = (random() - 0.5) * 0.18;
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    group.add(pillar);
  }
  return group;
}

function createWindPump() {
  const group = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0x716b5e, roughness: 0.88, metalness: 0.18 });
  const rust = new THREE.MeshStandardMaterial({ color: 0x956748, roughness: 0.94 });

  const legs = [
    [-0.9, 0, -0.7], [0.9, 0, -0.7], [-0.9, 0, 0.7], [0.9, 0, 0.7]
  ];
  for (const [x, y, z] of legs) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 4.2, 6), metal);
    leg.position.set(x * 0.55, 2.1, z * 0.55);
    leg.rotation.z = -x * 0.22;
    leg.castShadow = true;
    group.add(leg);
  }

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.17, 5.1, 7), rust);
  mast.position.y = 2.55;
  mast.castShadow = true;
  group.add(mast);

  const hub = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), metal);
  hub.position.set(0, 5.1, 0);
  group.add(hub);
  for (let i = 0; i < 8; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.15, 0.09), i % 2 ? rust : metal);
    const angle = i * Math.PI / 4;
    blade.position.set(Math.sin(angle) * 1.25, 5.1 + Math.cos(angle) * 1.25, 0);
    blade.rotation.z = -angle;
    blade.castShadow = true;
    group.add(blade);
  }

  group.position.set(29, 0, 3);
  return group;
}

export function createDesertEnvironment(scene, chunkRenderer) {
  const saltTexture = createSaltCrustTexture();
  const skyRoot = new THREE.Group();
  scene.add(skyRoot);

  const clearSky = makeGradientSky(190, 0xeac18f, 0x6c9eb6);
  const stormSky = makeGradientSky(188, 0x9a866e, 0x50575a);
  stormSky.material.transparent = true;
  stormSky.material.opacity = 0;
  skyRoot.add(clearSky, stormSky);

  const sunGroup = new THREE.Group();
  sunGroup.position.set(-13, 18, -70);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: createSunHaloTexture(),
    color: 0xffe0a5,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    fog: false
  }));
  halo.scale.set(20, 20, 1);
  halo.userData.noGameShadows = true;
  sunGroup.add(halo);

  const sunDisc = new THREE.Mesh(
    new THREE.SphereGeometry(3.1, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0xffedc1, fog: false })
  );
  sunDisc.userData.noGameShadows = true;
  sunGroup.add(sunDisc);
  sunGroup.userData.noGameShadows = true;
  skyRoot.add(sunGroup);

  const cloudGeometry = new THREE.SphereGeometry(1, 12, 8);
  const brightCloud = new THREE.MeshBasicMaterial({
    color: 0xf4ead8,
    transparent: true,
    opacity: 0.86,
    depthWrite: false,
    fog: false
  });
  const shadedCloud = new THREE.MeshBasicMaterial({
    color: 0xbcb8ad,
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
    fog: false
  });
  const cloudSpecs = [
    { x: -15, y: 18, z: -49, speed: 0.24, seed: 2 },
    { x: 11, y: 22, z: -55, speed: 0.18, seed: 4 },
    { x: 31, y: 17, z: -31, speed: 0.28, seed: 6 },
    { x: -36, y: 24, z: -24, speed: 0.16, seed: 8 },
    { x: 25, y: 27, z: 8, speed: 0.13, seed: 10 },
    { x: -5, y: 29, z: 14, speed: 0.11, seed: 12 }
  ];
  const brightClearColor = new THREE.Color(0xf4ead8);
  const brightStormColor = new THREE.Color(0xb2a894);
  const shadedClearColor = new THREE.Color(0xbcb8ad);
  const shadedStormColor = new THREE.Color(0x786f61);
  const clearSunColor = new THREE.Color(0xffedc1);
  const stormSunColor = new THREE.Color(0xd4b58d);
  const clouds = cloudSpecs.map(spec => {
    const group = createCloudCluster(spec.seed, cloudGeometry, brightCloud, shadedCloud);
    group.position.set(spec.x, spec.y, spec.z);
    skyRoot.add(group);
    return { ...spec, group };
  });

  // A single winding desert river with sandy banks; no mirror-plane reflection.
  const riverSegments = 96;
  const riverPositions = [];
  const riverIndices = [];
  const riverUvs = [];
  for (let i = 0; i <= riverSegments; i++) {
    const t = i / riverSegments;
    const z = -49 + t * 98;
    const centerX = Math.sin(t * Math.PI * 2.25 - 0.55) * 6.2 + Math.sin(t * Math.PI * 5.1) * 1.4;
    const width = 1.15 + 0.55 * (0.5 + 0.5 * Math.sin(t * Math.PI * 4.2));
    riverPositions.push(centerX - width, 0.025, z, centerX + width, 0.025, z);
    riverUvs.push(0, t * 12, 1, t * 12);
    if (i < riverSegments) {
      const v = i * 2;
      riverIndices.push(v, v + 2, v + 1, v + 1, v + 2, v + 3);
    }
  }
  const riverGeometry = new THREE.BufferGeometry();
  riverGeometry.setAttribute("position", new THREE.Float32BufferAttribute(riverPositions, 3));
  riverGeometry.setAttribute("uv", new THREE.Float32BufferAttribute(riverUvs, 2));
  riverGeometry.setIndex(riverIndices);
  riverGeometry.computeVertexNormals();
  const riverMaterial = new THREE.MeshStandardMaterial({
    color: 0x4f8790,
    roughness: 0.34,
    metalness: 0.04,
    transparent: true,
    opacity: 0.88,
    side: THREE.DoubleSide
  });
  const river = new THREE.Mesh(riverGeometry, riverMaterial);
  river.receiveShadow = true;
  river.userData.noGameShadows = true;
  river.userData.editorWorldObject = true;
  river.userData.editorTerrain = true;
  river.name = "Main winding river";
  scene.add(river);

  const riverBankMaterial = new THREE.MeshStandardMaterial({ color: 0xb49a70, roughness: 1 });
  for (const side of [-1, 1]) {
    const bankPositions = [];
    const bankIndices = [];
    for (let i = 0; i <= riverSegments; i++) {
      const t = i / riverSegments;
      const z = -49 + t * 98;
      const centerX = Math.sin(t * Math.PI * 2.25 - 0.55) * 6.2 + Math.sin(t * Math.PI * 5.1) * 1.4;
      const width = 1.15 + 0.55 * (0.5 + 0.5 * Math.sin(t * Math.PI * 4.2));
      bankPositions.push(centerX + side * width, 0.012, z);
      bankPositions.push(centerX + side * (width + 0.9), -0.005, z);
      if (i < riverSegments) {
        const v = i * 2;
        bankIndices.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
      }
    }
    const bankGeometry = new THREE.BufferGeometry();
    bankGeometry.setAttribute("position", new THREE.Float32BufferAttribute(bankPositions, 3));
    bankGeometry.setIndex(bankIndices);
    bankGeometry.computeVertexNormals();
    const bank = new THREE.Mesh(bankGeometry, riverBankMaterial);
    bank.material.side = THREE.DoubleSide;
    bank.receiveShadow = true;
    bank.userData.editorWorldObject = true;
    bank.userData.editorTerrain = true;
    bank.name = "River bank";
    scene.add(bank);
  }


  // Curated starter map: three usable river crossings connect the main regions.
  const crossingMaterials = {
    deck: new THREE.MeshStandardMaterial({ color: 0x958a73, roughness: 1 }),
    rail: new THREE.MeshStandardMaterial({ color: 0x645d51, roughness: 1 })
  };
  for (const z of [-22, 1, 24]) {
    registerLandmark(
      chunkRenderer,
      createStoneCrossing(z, crossingMaterials),
      "Old stone river crossing",
      false
    );
  }

  // The west radio station, east wind pump and southern saltworks give the
  // player clear destinations instead of an empty expanse of scattered props.
  registerLandmark(chunkRenderer, createRadioOutpost(), "Abandoned radio outpost");
  registerLandmark(chunkRenderer, createWindPump(), "East wind pump");
  registerLandmark(chunkRenderer, createSaltworks(), "South saltworks");

  const pillarMaterial = new THREE.MeshStandardMaterial({ color: 0xa99b7d, roughness: 1 });
  const pillarFields = [
    { x: -31, z: -20, seed: 21 },
    { x: 30, z: -23, seed: 27 },
    { x: -31, z: 29, seed: 31 },
    { x: 31, z: 31, seed: 37 },
    { x: 9, z: -43, seed: 41 },
    { x: -8, z: 43, seed: 49 }
  ];
  for (const field of pillarFields) {
    const pillars = createSaltPillarField(field.seed, pillarMaterial);
    pillars.position.set(field.x, 0, field.z);
    registerLandmark(chunkRenderer, pillars, "Salt pillar field");
  }

  const duneMaterial = new THREE.MeshStandardMaterial({ color: 0x9f8d6b, roughness: 1 });
  const duneSpecs = [
    { x: -14, z: -36, w: 30, d: 13, h: 2.5, s: 1 },
    { x: 17, z: -39, w: 34, d: 14, h: 2.9, s: 3 },
    { x: -37, z: -5, w: 13, d: 32, h: 2.2, s: 5 },
    { x: 37, z: -4, w: 13, d: 31, h: 2.5, s: 7 },
    { x: -13, z: 38, w: 29, d: 10, h: 2.0, s: 9 },
    { x: 16, z: 39, w: 26, d: 10, h: 2.2, s: 11 }
  ];
  for (const spec of duneSpecs) {
    const dune = makeDune(spec.w, spec.d, spec.h, spec.s, duneMaterial);
    dune.position.x = spec.x;
    dune.position.z = spec.z;
    dune.userData.editorTerrain = true;
    dune.userData.editorWorldObject = true;
    dune.name = "Natural dune";
    chunkRenderer.register(dune);
  }

  const mesaMaterials = {
    base: new THREE.MeshStandardMaterial({ color: 0x716b5e, roughness: 1 }),
    cap: new THREE.MeshStandardMaterial({ color: 0x8c806c, roughness: 1 })
  };
  const mesas = [
    [-37, -34, 8.5, 0.8],
    [36, -38, 10.5, 1.9],
    [-39, 18, 7.2, 2.7],
    [39, 20, 9.0, 3.5]
  ];
  for (const [x, z, height, seed] of mesas) {
    const mesa = createMesa(x, z, height, seed, mesaMaterials);
    mesa.userData.editorTerrain = true;
    mesa.userData.editorWorldObject = true;
    mesa.name = "Natural mesa";
    chunkRenderer.register(mesa);
  }

  const wreckMaterials = {
    hull: new THREE.MeshStandardMaterial({ color: 0x454d4a, roughness: 0.92, metalness: 0.12 }),
    rust: new THREE.MeshStandardMaterial({ color: 0x986346, roughness: 0.95 }),
    crate: new THREE.MeshStandardMaterial({ color: 0x806b4b, roughness: 1 })
  };
  const wreckSpots = [
    [-18, -27, -0.16],
    [-7, -34, 0.12],
    [8, -31, -0.08],
    [22, -36, 0.2],
    [3, -43, -0.12]
  ];
  wreckSpots.forEach(([x, z, rotation], index) => {
    const wreck = createWreck(index + 1, wreckMaterials);
    wreck.position.set(x, 0, z);
    wreck.rotation.y = rotation;
    chunkRenderer.register(wreck);
  });

  const scrubMaterial = new THREE.MeshStandardMaterial({ color: 0x77704d, roughness: 1 });
  const scrubStemMaterial = new THREE.MeshStandardMaterial({ color: 0x625b40, roughness: 1 });
  const random = seededRandom(4042);
  for (let i = 0; i < 14; i++) {
    const plant = new THREE.Group();
    const stems = 3 + Math.floor(random() * 3);
    for (let j = 0; j < stems; j++) {
      const stem = new THREE.Mesh(new THREE.ConeGeometry(0.16 + random() * 0.12, 0.8 + random() * 0.7, 5), scrubMaterial);
      stem.position.set((random() - 0.5) * 0.45, 0.35, (random() - 0.5) * 0.45);
      stem.rotation.z = (random() - 0.5) * 0.48;
      stem.castShadow = true;
      plant.add(stem);
    }
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.45, 5), scrubStemMaterial);
    trunk.position.y = 0.22;
    plant.add(trunk);
    plant.position.set((random() - 0.5) * 78, 0, (random() - 0.5) * 78);
    plant.scale.setScalar(0.65 + random() * 0.65);
    chunkRenderer.register(plant);
  }

  const sunOffset = new THREE.Vector3(-13, 18, -70);
  let sunShade = 0;
  let stormBlend = 0;
  function update(dt, playerPosition, weatherState) {
    skyRoot.position.set(playerPosition.x, 0, playerPosition.z);
    for (const cloud of clouds) {
      cloud.group.position.x += cloud.speed * dt;
      if (cloud.group.position.x > 48) cloud.group.position.x = -48;
      cloud.group.rotation.z = Math.sin(cloud.group.position.x * 0.035 + cloud.seed) * 0.025;
    }

    const storm = weatherState.storm || weatherState.tornado;
    stormBlend = THREE.MathUtils.damp(stormBlend, storm ? 1 : 0, 1.2, dt);
    stormSky.material.opacity = 0.82 * stormBlend;
    brightCloud.opacity = THREE.MathUtils.lerp(0.86, 0.52, stormBlend);
    shadedCloud.opacity = THREE.MathUtils.lerp(0.68, 0.46, stormBlend);
    brightCloud.color.lerpColors(brightClearColor, brightStormColor, stormBlend);
    shadedCloud.color.lerpColors(shadedClearColor, shadedStormColor, stormBlend);
    halo.material.opacity = THREE.MathUtils.lerp(0.88, 0.34, stormBlend);
    sunDisc.material.color.lerpColors(clearSunColor, stormSunColor, stormBlend);

    let nearestCloud = Infinity;
    for (const cloud of clouds) {
      if (cloud.group.position.z < -75 || cloud.group.position.z > -10) continue;
      const dx = cloud.group.position.x - sunOffset.x;
      const dy = cloud.group.position.y - sunOffset.y;
      nearestCloud = Math.min(nearestCloud, Math.hypot(dx, dy));
    }
    const cloudCover = THREE.MathUtils.clamp(1 - nearestCloud / 15, 0, 1);
    sunShade = THREE.MathUtils.damp(sunShade, cloudCover * 0.28, 1.5, dt);
    return { sunlightFactor: 1 - sunShade * (1 - stormBlend * 0.35) };
  }

  return { saltTexture, update, sunOffset };
}
