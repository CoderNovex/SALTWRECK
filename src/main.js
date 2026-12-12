import * as THREE from "three";
import { InputManager } from "./input-manager.js";
import { PlayerController } from "./player-controller.js";
import { CameraController } from "./camera-controller.js";
import { SurvivalSystem } from "./survival-system.js";

const loading = document.querySelector("#loading");
const errorBox = document.querySelector("#error");

try {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xb9b29b);
  scene.fog = new THREE.Fog(0xb9b29b, 24, 72);

  const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.1, 120);
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.35));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = false;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  document.querySelector("#game").prepend(renderer.domElement);

  scene.add(new THREE.HemisphereLight(0xe8e3d2, 0x625d4d, 2.0));
  const sun = new THREE.DirectionalLight(0xffe2b2, 1.5);
  sun.position.set(-12, 20, 8);
  scene.add(sun);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(100, 100),
    new THREE.MeshStandardMaterial({ color: 0xc7bea1, roughness: 1 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.04;
  scene.add(ground);

  const grid = new THREE.GridHelper(90, 45, 0x8e8978, 0xaaa18b);
  grid.position.y = 0.005;
  grid.material.transparent = true;
  grid.material.opacity = 0.22;
  scene.add(grid);

  const obstacles = [];
  const rockMaterial = new THREE.MeshStandardMaterial({ color: 0x69695f, roughness: 1 });
  for (let i = 0; i < 24; i++) {
    const x = Math.sin(i * 12.37) * 22;
    const z = -8 - (i * 7 % 35);
    const radius = 0.55 + (i % 3) * 0.22;
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(radius, 0), rockMaterial);
    rock.position.set(x, radius * 0.62, z);
    rock.rotation.set(i * 0.3, i * 0.7, i * 0.2);
    scene.add(rock);
    obstacles.push({ x, z, radius: radius + 0.2 });
  }

  const horizonMaterial = new THREE.MeshStandardMaterial({ color: 0x77786f, roughness: 1 });
  for (let i = 0; i < 7; i++) {
    const wreck = new THREE.Mesh(new THREE.BoxGeometry(3 + i % 2, 1.2, 1.5), horizonMaterial);
    wreck.position.set((i - 3) * 9, 0.6, -28 - (i % 3) * 4);
    wreck.rotation.y = (i % 2 ? 1 : -1) * 0.18;
    scene.add(wreck);
  }

  const player = new PlayerController(scene);
  player.setObstacles(obstacles);
  const cameraRig = new CameraController(camera, player);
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
    scene.add(mesh);
    pickups.push({ ...item, mesh, collected: false });
  }

  const interactButton = document.querySelector("#interact-button");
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
    scene.remove(nearest.mesh);
    survival.addItem(nearest.type);
    player.playAction("pickup");
    pickupHint.textContent = "";
  }
  interactButton.addEventListener("click", tryPickup);
  addEventListener("keydown", event => {
    if (event.code === "KeyE" && !event.repeat) tryPickup();
    if (event.code === "Digit1") { survival.consume("food"); player.playAction("eat"); }
    if (event.code === "Digit2") { survival.consume("water"); player.playAction("drink"); }
    if (event.code === "Digit3") { survival.consume("medkit"); player.playAction("medkit"); }
  });
  document.querySelector("#eat-button").addEventListener("click", () => { survival.consume("food"); player.playAction("eat"); });
  document.querySelector("#drink-button").addEventListener("click", () => { survival.consume("water"); player.playAction("drink"); });
  document.querySelector("#medkit-button").addEventListener("click", () => { survival.consume("medkit"); player.playAction("medkit"); });

  const toggleButton = document.querySelector("#camera-toggle");
  const modeLabel = document.querySelector("#mode-label");
  function updateModeUI() {
    const first = cameraRig.mode === "first";
    toggleButton.textContent = first ? "THIRD PERSON" : "FIRST PERSON";
    modeLabel.textContent = first ? "FIRST PERSON" : "THIRD PERSON";
    document.querySelector("#crosshair").style.display = first ? "block" : "none";
  }
  toggleButton.addEventListener("click", () => { cameraRig.toggle(); updateModeUI(); });
  updateModeUI();

  const clock = new THREE.Clock();
  let frame = 0;
  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.04);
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
    player.update(dt, movementInput, cameraRig.yaw);
    cameraRig.update(dt, input.consumeLook());

    let nearby = false;
    for (const item of pickups) {
      if (!item.collected && Math.hypot(player.root.position.x - item.x, player.root.position.z - item.z) < 2.5) { nearby = true; break; }
    }
    pickupHint.textContent = nearby ? "SUPPLY NEARBY · INTERACT" : "";
    if (++frame % 6 === 0) survival.render();
    if (frame % 2 === 0) renderer.render(scene, camera);
  }
  animate();
  loading.remove();

  addEventListener("resize", () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.35));
  });
} catch (error) {
  console.error(error);
  loading.hidden = true;
  errorBox.hidden = false;
  errorBox.textContent = "The 3D prototype could not start. Try a browser with WebGL enabled. Details: " + error.message;
}
