import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { SSAOPass } from "three/addons/postprocessing/SSAOPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RGBELoader } from "three/addons/loaders/RGBELoader.js";
import { InputManager } from "./input-manager.js";
import { PlayerController } from "./player-controller.js";
import { CameraController } from "./camera-controller.js";
import { SurvivalSystem } from "./survival-system.js";
import { WeatherSystem } from "./weather-system.js";
import { LandYacht } from "./land-yacht.js";
import { WorldChunkRenderer } from "./world-chunk-renderer.js";
import { createDesertEnvironment } from "./desert-environment.js?v=starter-map-2";
import { WorldEditor } from "./world-editor.js?v=map-extension-phase1";

const loading = document.querySelector("#loading");
const errorBox = document.querySelector("#error");

try {
  const scene = new THREE.Scene();
  const clearDesertColor = new THREE.Color(0xb9b29b);
  const stormDesertColor = new THREE.Color(0x8b806c);
  scene.background = clearDesertColor.clone();
  // Exponential distance haze, dynamically tuned for sunlight and dust storms.
  scene.fog = new THREE.FogExp2(clearDesertColor.clone(), 0.0105);

  const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.1, 260);
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.35));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  document.querySelector("#game").prepend(renderer.domElement);
  // Screen-space ambient occlusion adds soft contact shadows around nearby surfaces.
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const ssaoPass = new SSAOPass(scene, camera, innerWidth, innerHeight);
  ssaoPass.kernelRadius = 10;
  ssaoPass.minDistance = 0.005;
  ssaoPass.maxDistance = 0.12;
  composer.addPass(ssaoPass);
  composer.addPass(new OutputPass());

  scene.add(new THREE.HemisphereLight(0xe8e3d2, 0x625d4d, 2.0));
  const sun = new THREE.DirectionalLight(0xffe2b2, 1.7);
  sun.position.set(-13, 18, -70);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -34;
  sun.shadow.camera.right = 34;
  sun.shadow.camera.top = 34;
  sun.shadow.camera.bottom = -34;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 70;
  sun.shadow.bias = -0.00025;
  sun.shadow.normalBias = 0.025;
  sun.shadow.radius = 4;
  const clearSunIntensity = 1.7;
  scene.add(sun);
  scene.add(sun.target);

  // HDR environment lighting: keep the stylized game background, use the HDRI for
  // physically based material reflections and ambient illumination.
  const environmentPMREM = new THREE.PMREMGenerator(renderer);
  environmentPMREM.compileEquirectangularShader();
  const hdriLoader = new RGBELoader();
  hdriLoader.setDataType(THREE.HalfFloatType);
  hdriLoader.load(
    "https://threejs.org/examples/textures/equirectangular/royal_esplanade_1k.hdr",
    (hdrTexture) => {
      const environmentTarget = environmentPMREM.fromEquirectangular(hdrTexture);
      scene.environment = environmentTarget.texture;
      scene.environmentIntensity = 0.55;
      hdrTexture.dispose();
      environmentPMREM.dispose();
    },
    undefined,
    (loadError) => {
      console.warn("SALTWRECK HDR environment unavailable; using standard scene lighting.", loadError);
      environmentPMREM.dispose();
    }
  );

  // Procedural grayscale displacement map: subtle wind-carved salt ripples.
  const displacementSize = 128;
  const displacementData = new Uint8Array(displacementSize * displacementSize * 4);
  for (let y = 0; y < displacementSize; y++) {
    for (let x = 0; x < displacementSize; x++) {
      const wave = Math.sin(x * 0.19 + Math.sin(y * 0.045) * 1.8) * 0.5 +
        Math.sin(x * 0.071 + y * 0.11) * 0.25 +
        Math.sin(y * 0.23) * 0.25;
      const value = Math.max(0, Math.min(255, Math.round(128 + wave * 42)));
      const index = (y * displacementSize + x) * 4;
      displacementData[index] = value;
      displacementData[index + 1] = value;
      displacementData[index + 2] = value;
      displacementData[index + 3] = 255;
    }
  }
  const saltDisplacementMap = new THREE.DataTexture(
    displacementData,
    displacementSize,
    displacementSize,
    THREE.RGBAFormat
  );
  saltDisplacementMap.wrapS = THREE.RepeatWrapping;
  saltDisplacementMap.wrapT = THREE.RepeatWrapping;
  saltDisplacementMap.repeat.set(5, 5);
  saltDisplacementMap.needsUpdate = true;

  // Procedural roughness map: small matte/glossier variations across the salt crust.
  const roughnessData = new Uint8Array(displacementSize * displacementSize * 4);
  for (let y = 0; y < displacementSize; y++) {
    for (let x = 0; x < displacementSize; x++) {
      const grain = Math.sin(x * 0.31 + y * 0.17) * 0.5 +
        Math.sin(x * 0.09 - y * 0.27) * 0.3 +
        Math.sin(y * 0.43) * 0.2;
      const value = Math.max(0, Math.min(255, Math.round(190 + grain * 48)));
      const index = (y * displacementSize + x) * 4;
      roughnessData[index] = value;
      roughnessData[index + 1] = value;
      roughnessData[index + 2] = value;
      roughnessData[index + 3] = 255;
    }
  }
  const saltRoughnessMap = new THREE.DataTexture(
    roughnessData,
    displacementSize,
    displacementSize,
    THREE.RGBAFormat
  );
  saltRoughnessMap.wrapS = THREE.RepeatWrapping;
  saltRoughnessMap.wrapT = THREE.RepeatWrapping;
  saltRoughnessMap.repeat.set(5, 5);
  saltRoughnessMap.needsUpdate = true;

  const groundMaterial = new THREE.MeshStandardMaterial({
    color: 0xc7bea1,
    roughness: 1,
    roughnessMap: saltRoughnessMap,
    displacementMap: saltDisplacementMap,
    displacementScale: 0.9,
    displacementBias: -0.45
  });
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(100, 100, 160, 160),
    groundMaterial
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.04;
  ground.receiveShadow = true;
  scene.add(ground);

  // Lightweight airborne salt/dust particles, reused around the player.
  const dustCount = 180;
  const dustPositions = new Float32Array(dustCount * 3);
  const dustDrift = new Float32Array(dustCount * 2);
  for (let i = 0; i < dustCount; i++) {
    dustPositions[i * 3] = (Math.random() - 0.5) * 44;
    dustPositions[i * 3 + 1] = 0.35 + Math.random() * 5.5;
    dustPositions[i * 3 + 2] = (Math.random() - 0.5) * 44;
    dustDrift[i * 2] = (Math.random() - 0.5) * 0.22;
    dustDrift[i * 2 + 1] = (Math.random() - 0.5) * 0.22;
  }
  const dustGeometry = new THREE.BufferGeometry();
  dustGeometry.setAttribute("position", new THREE.BufferAttribute(dustPositions, 3));
  const dustMaterial = new THREE.PointsMaterial({
    color: 0xd9c9a5, size: 0.085, transparent: true, opacity: 0.24,
    depthWrite: false, sizeAttenuation: true
  });
  const saltDust = new THREE.Points(dustGeometry, dustMaterial);
  saltDust.frustumCulled = false;
  scene.add(saltDust);

  function updateSaltDust(dt, wind, storm) {
    const positions = dustGeometry.attributes.position.array;
    const pushX = (wind?.x || 0) * dt * 0.65;
    const pushZ = (wind?.z || 0) * dt * 0.65;
    const centerX = player.root.position.x;
    const centerZ = player.root.position.z;
    for (let i = 0; i < dustCount; i++) {
      const j = i * 3;
      positions[j] += pushX + dustDrift[i * 2] * dt;
      positions[j + 1] += Math.sin((frame + i) * 0.025) * dt * 0.035;
      positions[j + 2] += pushZ + dustDrift[i * 2 + 1] * dt;
      if (positions[j] - centerX > 24) positions[j] -= 48;
      else if (positions[j] - centerX < -24) positions[j] += 48;
      if (positions[j + 2] - centerZ > 24) positions[j + 2] -= 48;
      else if (positions[j + 2] - centerZ < -24) positions[j + 2] += 48;
      if (positions[j + 1] > 6.2) positions[j + 1] = 0.35;
    }
    dustGeometry.attributes.position.needsUpdate = true;
    dustMaterial.opacity = storm ? 0.48 : 0.24;
  }

  const chunkRenderer = new WorldChunkRenderer(scene, {
    chunkSize: 20,
    nearDistance: 30,
    forwardDistance: 64,
    forwardHalfWidth: 30
  });
  const desertEnvironment = createDesertEnvironment(scene, chunkRenderer);
  groundMaterial.map = desertEnvironment.saltTexture;
  groundMaterial.color.set(0xffffff);
  groundMaterial.needsUpdate = true;
  const obstacles = [];
  const rockBodies = [];
  const rockMaterial = new THREE.MeshStandardMaterial({ color: 0x69695f, roughness: 1 });
  for (let i = 0; i < 24; i++) {
    const x = Math.sin(i * 12.37) * 22;
    const z = -8 - (i * 7 % 35);
    const radius = 0.55 + (i % 3) * 0.22;
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(radius, 0), rockMaterial);
    rock.position.set(x, radius * 0.62, z);
    rock.rotation.set(i * 0.3, i * 0.7, i * 0.2);
    chunkRenderer.register(rock);
    const obstacle = { x, z, radius: radius + 0.2, lifted: false };
    obstacles.push(obstacle);
    rockBodies.push({
      mesh: rock, radius, lifted: false, obstacle,
      velocity: new THREE.Vector3(),
      angularVelocity: new THREE.Vector3(
        (Math.random() - 0.5) * 0.8,
        (Math.random() - 0.5) * 0.8,
        (Math.random() - 0.5) * 0.8
      )
    });
  }


  const player = new PlayerController(scene);
  player.setObstacles(obstacles);
  const cameraRig = new CameraController(camera, player);
  const weather = new WeatherSystem(scene);
  const yacht = new LandYacht(scene);
  let rockHitCooldown = 0;
  const input = new InputManager({
    canvas: renderer.domElement,
    moveZone: document.querySelector("#move-zone"),
    stick: document.querySelector("#stick"),
    lookZone: document.querySelector("#look-zone"),
    jumpButton: document.querySelector("#jump-button"),
    sprintButton: document.querySelector("#sprint-button"),
    crouchButton: document.querySelector("#crouch-button")
  });
  const survival = new SurvivalSystem();
  const difficultySelect = document.querySelector("#difficulty-select");
  const flightHint = document.querySelector("#hint");
  function applyGameMode() {
    const tornadoMode = difficultySelect.value === "tornado";
    weather.setDifficulty(difficultySelect.value);
    player.setFlightMode(tornadoMode);
    flightHint.textContent = tornadoMode
      ? "FLIGHT: HOLD JUMP TO FLY UP · HOLD CROUCH TO FLY DOWN · WASD / JOYSTICK TO EXPLORE"
      : "WASD / joystick · C or Ctrl to crouch · Drag / mouse to look";
  }
  difficultySelect.addEventListener("change", applyGameMode);
  applyGameMode();

  // Simple low-poly supplies: walk close and press E / tap INTERACT.
  const pickups = [];
  const pickupTypes = [
    { type: "food", x: -3, z: -5, color: 0xb87938, shape: new THREE.BoxGeometry(0.42, 0.42, 0.42) },
    { type: "water", x: 3, z: -9, color: 0x398eae, shape: new THREE.CylinderGeometry(0.16, 0.16, 0.48, 7) },
    { type: "medkit", x: -5, z: -14, color: 0xb84b43, shape: new THREE.BoxGeometry(0.48, 0.32, 0.42) },
    { type: "food", x: 7, z: -19, color: 0xb87938, shape: new THREE.BoxGeometry(0.42, 0.42, 0.42) },
    { type: "water", x: -9, z: -23, color: 0x398eae, shape: new THREE.CylinderGeometry(0.16, 0.16, 0.48, 7) }
  ];
  for (const item of pickupTypes) {
    const mesh = new THREE.Mesh(item.shape, new THREE.MeshStandardMaterial({ color: item.color, roughness: 0.75 }));
    mesh.position.set(item.x, 0.35, item.z);
    chunkRenderer.register(mesh);
    pickups.push({ ...item, mesh, collected: false });
  }

  const interactButton = document.querySelector("#interact-button");
  const weatherStatus = document.querySelector("#weather-status");
  let interactPressCount = 0;
  function interact() {
    interactPressCount++;
    if (interactPressCount >= 10) {
      interactPressCount = 0;
      weather.triggerTornado();
      survival.notify("INTERACTION CHAIN: TORNADO SUMMONED!");
    }
    if (yacht.occupied) { yacht.exit(player); survival.notify("You left the land yacht"); return; }
    if (Math.hypot(player.root.position.x - yacht.root.position.x, player.root.position.z - yacht.root.position.z) < 3.6) {
      yacht.enter(player); survival.notify("Land yacht: WASD / joystick to sail"); return;
    }
    tryPickup();
  }
  // Support pointer, touch and click paths, while preventing duplicate activation.
  let lastInteractAt = 0;
  function handleInteractPress(event) {
    event.preventDefault();
    event.stopPropagation();
    const now = Date.now();
    if (now - lastInteractAt < 350) return;
    lastInteractAt = now;
    interactButton?.classList.add("pressed");
    interact();
    window.setTimeout(() => interactButton?.classList.remove("pressed"), 140);
  }
  interactButton?.addEventListener("pointerdown", handleInteractPress);
  interactButton?.addEventListener("touchstart", handleInteractPress, { passive: false });
  interactButton?.addEventListener("click", handleInteractPress);
  const pickupHint = document.querySelector("#pickup-hint");
  function tryPickup() {
    let nearest = null;
    let nearestDistance = 2.5;
    for (const item of pickups) {
      if (item.collected) continue;
      const distance = Math.hypot(player.root.position.x - item.x, player.root.position.z - item.z);
      if (distance < nearestDistance) {
        nearest = item;
        nearestDistance = distance;
      }
    }
    if (!nearest) {
      survival.notify("Nothing nearby to collect");
      return;
    }
    nearest.collected = true;
    nearest.mesh.parent?.remove(nearest.mesh);
    survival.addItem(nearest.type);
    player.playAction("pickup");
    pickupHint.textContent = "";
  }
  function useHotbarItem(type) {
    survival.consume(type);
    player.playAction(type === "food" ? "eat" : type === "water" ? "drink" : "medkit");
    document.querySelectorAll(".hotbar-slot[data-item]").forEach(slot => {
      slot.classList.toggle("selected", slot.dataset.item === type);
    });
  }
  document.querySelectorAll(".hotbar-slot[data-item]").forEach(slot => {
    slot.addEventListener("click", () => useHotbarItem(slot.dataset.item));
  });
  addEventListener("keydown", event => {
    if (event.code === "KeyE" && !event.repeat) interact();
    if (event.code === "KeyV" && !event.repeat) { cameraRig.toggle(); updateModeUI(); }
    if (event.code === "Digit1") useHotbarItem("food");
    if (event.code === "Digit2") useHotbarItem("water");
    if (event.code === "Digit3") useHotbarItem("medkit");
  });

  const modeLabel = document.querySelector("#mode-label");
  function updateModeUI() {
    const first = cameraRig.mode === "first";
    modeLabel.textContent = first ? "FIRST PERSON" : "THIRD PERSON";
    document.querySelector("#crosshair").style.display = first ? "block" : "none";
  }
  updateModeUI();

  const miniMap = document.querySelector("#minimap");
  const miniMapContext = miniMap.getContext("2d");
  const mapWorld = (x, z) => ({
    x: (x + 45) / 90 * miniMap.width,
    y: (z + 45) / 90 * miniMap.height
  });
  function drawMiniMap() {
    const ctx = miniMapContext;
    const w = miniMap.width, h = miniMap.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "rgba(22, 29, 27, 0.9)";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(226, 211, 174, 0.14)";
    ctx.lineWidth = 1;
    for (let i = 1; i < 6; i++) {
      const p = i * w / 6;
      ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(w, p); ctx.stroke();
    }
    ctx.strokeStyle = "rgba(232, 218, 184, 0.55)";
    ctx.strokeRect(1, 1, w - 2, h - 2);
    for (const rock of rockBodies) {
      const p = mapWorld(rock.mesh.position.x, rock.mesh.position.z);
      ctx.fillStyle = "#77796f";
      ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
    }
    // Trace the same winding river used by the 3D world.
    ctx.beginPath();
    for (let i = 0; i <= 90; i++) {
      const z = -45 + i;
      const t = (z + 49) / 98;
      const riverX = Math.sin(t * Math.PI * 2.25 - 0.55) * 6.2 +
        Math.sin(t * Math.PI * 5.1) * 1.4;
      const p = mapWorld(riverX, z);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.strokeStyle = "rgba(181, 151, 111, 0.85)";
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = "#57939a";
    ctx.lineWidth = 2.6;
    ctx.stroke();

    const drawLandmark = (x, z, color, label) => {
      const p = mapWorld(x, z);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(22, 29, 27, 0.9)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = "#f0e5ce";
      ctx.font = "bold 6px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, p.x, p.y + 0.2);
    };

    // Main destinations and the three usable river crossings.
    drawLandmark(-27, 7, "#d5a36c", "R");
    drawLandmark(29, 3, "#a9b0a0", "W");
    drawLandmark(18, 29, "#c78d5f", "S");
    drawLandmark(3, -35, "#c87956", "G");
    for (const z of [-22, 1, 24]) {
      const t = (z + 49) / 98;
      const x = Math.sin(t * Math.PI * 2.25 - 0.55) * 6.2 +
        Math.sin(t * Math.PI * 5.1) * 1.4;
      drawLandmark(x, z, "#d6c6a1", "B");
    }
    for (const item of pickups) {
      if (item.collected) continue;
      const p = mapWorld(item.x, item.z);
      ctx.fillStyle = item.type === "water" ? "#67c6dd" : item.type === "medkit" ? "#df7869" : "#d5b66e";
      ctx.beginPath(); ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2); ctx.fill();
    }
    if (weather.tornado) {
      const p = mapWorld(weather.tornado.x, weather.tornado.z);
      ctx.strokeStyle = "#e5d9bb";
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(p.x, p.y, 6, 0, Math.PI * 2); ctx.stroke();
    }
    const playerPoint = mapWorld(player.root.position.x, player.root.position.z);
    ctx.save();
    ctx.translate(playerPoint.x, playerPoint.y);
    ctx.rotate(-player.root.rotation.y);
    ctx.fillStyle = "#f4d58d";
    ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(4.5, 5); ctx.lineTo(0, 3); ctx.lineTo(-4.5, 5); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  // Enable soft directional shadows on the game meshes after scene assembly.
  scene.traverse(object => {
    if (!object.isMesh || object.userData.noGameShadows) return;
    object.castShadow = true;
    object.receiveShadow = true;
  });

  let editorMode = false;
  let editor = null;
  const clock = new THREE.Clock();
  let frame = 0;
  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.04);
    if (editorMode) {
      editor.update(dt);
      composer.render();
      return;
    }
    // Exposed salt flats are hot; standing close to a wreck gives partial shade.
    let shaded = false;
    for (let i = 0; i < 7; i++) {
      const wx = (i - 3) * 9;
      const wz = -28 - (i % 3) * 4;
      if (Math.hypot(player.root.position.x - wx, player.root.position.z - wz) < 4.5) { shaded = true; break; }
    }
    survival.setTemperature(shaded ? 31 : 38);
    const rawInput = input.getState();
    const movementInput = survival.update(dt, rawInput);
    const weatherState = weather.update(dt, player, rockBodies, survival);
    const environmentLight = desertEnvironment.update(dt, player.root.position, weatherState);
    sun.position.set(
      player.root.position.x + desertEnvironment.sunOffset.x,
      desertEnvironment.sunOffset.y,
      player.root.position.z + desertEnvironment.sunOffset.z
    );
    sun.target.position.set(player.root.position.x, 0, player.root.position.z);
    const hazeTarget = weatherState.tornado ? 0.042 : weatherState.storm ? 0.028 : 0.0105;
    const hazeColor = weatherState.storm || weatherState.tornado ? stormDesertColor : clearDesertColor;
    const hazeBlend = Math.min(1, dt * 1.8);
    scene.fog.density += (hazeTarget - scene.fog.density) * hazeBlend;
    scene.fog.color.lerp(hazeColor, hazeBlend);
    scene.background.lerp(hazeColor, hazeBlend);
    const sunlightTarget = (weatherState.storm || weatherState.tornado ? 0.72 : clearSunIntensity) * environmentLight.sunlightFactor;
    sun.intensity += (sunlightTarget - sun.intensity) * hazeBlend;
    updateSaltDust(dt, weatherState.wind, weatherState.storm || weatherState.tornado);
    if (yacht.occupied) {
      yacht.update(dt, movementInput, weatherState.wind, weatherState.storm);
      player.root.position.copy(yacht.root.position);
      player.root.position.y = 0;
      player.velocity.set(0, 0, 0);
      player.grounded = true;
    } else {
      player.update(dt, movementInput, cameraRig.yaw);
    }
    rockHitCooldown = Math.max(0, rockHitCooldown - dt);
    if (!yacht.occupied && rockHitCooldown <= 0) {
      for (const rock of rockBodies) {
        // Only grounded, visible rubble can hurt the player. Require genuine
        // overlap with the rock's footprint and the player's lower body.
        if (rock.lifted || rock.mesh.position.y > rock.radius * 0.9) continue;
        const dx = player.root.position.x - rock.mesh.position.x;
        const dz = player.root.position.z - rock.mesh.position.z;
        const distance = Math.hypot(dx, dz);
        const contactRadius = Math.max(0.12, rock.radius + player.radius - 0.12);
        const playerBottom = player.root.position.y;
        const playerTop = playerBottom + (player.isCrouching ? 1.05 : 1.75);
        const rockBottom = rock.mesh.position.y - rock.radius * 0.62;
        const rockTop = rock.mesh.position.y + rock.radius;
        const verticalOverlap = rockTop > playerBottom + 0.05 && rockBottom < playerTop;
        if (distance < contactRadius && verticalOverlap) {
          survival.takeDamage(5);
          survival.notify("You were struck by sharp rubble!");
          rockHitCooldown = 1.1;
          break;
        }
      }
    }
    if (weatherStatus) weatherStatus.textContent = weatherState.tornado ? "TORNADO WARNING" : weatherState.storm ? "SANDSTORM · SEEK COVER" : "WIND · " + Math.round(weatherState.wind.x * 100) / 100 + ", " + Math.round(weatherState.wind.z * 100) / 100;
    cameraRig.update(dt, input.consumeLook());
    chunkRenderer.update(player.root.position, cameraRig.yaw, dt);
    drawMiniMap();

    let nearby = false;
    for (const item of pickups) {
      if (!item.collected && Math.hypot(player.root.position.x - item.x, player.root.position.z - item.z) < 2.5) { nearby = true; break; }
    }
    const nearYacht = !yacht.occupied && Math.hypot(player.root.position.x - yacht.root.position.x, player.root.position.z - yacht.root.position.z) < 3.6;
    pickupHint.textContent = yacht.occupied ? "E / INTERACT · EXIT LAND YACHT" : nearYacht ? "E / DRIVE · ENTER LAND YACHT" : nearby ? "SUPPLY NEARBY · INTERACT" : "";
    if (++frame % 6 === 0) survival.render();
    if (frame % 2 === 0) composer.render();
  }
  const titleScreen = document.querySelector("#title-screen");
  const playButton = document.querySelector("#play-button");
  const editorButton = document.querySelector("#editor-button");
  let gameStarted = false;
  const editorPanel = document.querySelector("#editor-panel");
  const setGameHudVisible = visible => {
    ["#hud","#survival-hud","#crosshair","#temperature-panel","#pickup-hint","#status-effects","#weather-status","#minimap","#difficulty-control","#survival-message","#hotbar","#hint","#mobile-controls"].forEach(selector => {
      const element = document.querySelector(selector);
      if (element) element.style.display = visible ? "" : "none";
    });
  };
  editor = new WorldEditor({
    scene, camera, canvas: renderer.domElement, panel: editorPanel, chunkRenderer,
    onExit: () => {
      editor.exit();
      editorMode = false;
      gameStarted = false;
      setGameHudVisible(true);
      titleScreen.classList.remove("leaving");
    }
  });
  playButton.addEventListener("click", () => {
    if (gameStarted) return;
    gameStarted = true;
    editorMode = false;
    setGameHudVisible(true);
    titleScreen.classList.add("leaving");
    loading.remove();
    animate();
  });
  const openEditor = (event) => {
    event?.preventDefault();
    if (editorMode) return;
    gameStarted = true;
    editorMode = true;
    setGameHudVisible(false);
    editor.enter();
    titleScreen.classList.add("leaving");
    if (loading?.isConnected) loading.remove();
    animate();
  };
  editorButton.onclick = openEditor;
  editorButton.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    openEditor(event);
  }, { passive: false });

  addEventListener("resize", () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.35));
    composer.setSize(innerWidth, innerHeight);
    ssaoPass.setSize(innerWidth, innerHeight);
  });
} catch (error) {
  console.error(error);
  loading.hidden = true;
  errorBox.hidden = false;
  errorBox.textContent = "The 3D prototype could not start. Try a browser with WebGL enabled. Details: " + error.message;
}
