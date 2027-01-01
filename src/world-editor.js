import * as THREE from "three";

export class WorldEditor {
  constructor({ scene, camera, canvas, panel, onExit }) {
    this.scene = scene;
    this.camera = camera;
    this.canvas = canvas;
    this.panel = panel;
    this.onExit = onExit;
    this.active = false;
    this.objects = [];
    this.selected = null;
    this.keys = new Set();
    this.flyButtons = new Set();
    this.yaw = 0;
    this.pitch = -0.22;
    this.speed = 12;
    this.riverPoints = [];
    this.addingRiver = false;
    this.pointer = null;
    this.raycaster = new THREE.Raycaster();
    this.ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.temporary = new THREE.Vector3();
    this.status = panel.querySelector("#editor-tool-status");
    this.assetSelect = panel.querySelector("#editor-asset");
    this.bindUI();
  }

  bindUI() {
    const button = (id, fn) => this.panel.querySelector(id)?.addEventListener("click", fn);
    button("#editor-place", () => this.placeSelectedAsset());
    button("#editor-river-point", () => {
      this.addingRiver = true;
      this.riverPoints = [];
      this.status.textContent = "RIVER TOOL · TAP THE WORLD TO ADD POINTS";
    });
    button("#editor-river-finish", () => this.finishRiver());
    button("#editor-select", () => this.status.textContent = "SELECT / MOVE · TAP AN OBJECT");
    button("#editor-rotate", () => this.rotateSelected());
    button("#editor-scale", () => this.scaleSelected());
    button("#editor-duplicate", () => this.duplicateSelected());
    button("#editor-delete", () => this.deleteSelected());
    button("#editor-save", () => this.save());
    button("#editor-load", () => this.load());
    button("#editor-exit", () => this.onExit?.());

    this.panel.querySelectorAll("[data-fly]").forEach(control => {
      const key = control.dataset.fly;
      const start = event => { event.preventDefault(); this.flyButtons.add(key); };
      const stop = event => { event.preventDefault(); this.flyButtons.delete(key); };
      control.addEventListener("pointerdown", start);
      control.addEventListener("pointerup", stop);
      control.addEventListener("pointercancel", stop);
      control.addEventListener("pointerleave", stop);
    });

    window.addEventListener("keydown", event => {
      if (!this.active) return;
      if (["KeyW","KeyA","KeyS","KeyD","KeyQ","KeyE","ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(event.code)) {
        this.keys.add(event.code);
        event.preventDefault();
      }
      if (event.code === "Escape") this.onExit?.();
      if (event.code === "Delete" || event.code === "Backspace") this.deleteSelected();
      if (event.code === "KeyR") this.rotateSelected();
    });
    window.addEventListener("keyup", event => this.keys.delete(event.code));

    this.canvas.addEventListener("pointerdown", event => {
      if (!this.active || event.button === 2) return;
      this.pointer = { x: event.clientX, y: event.clientY, moved: false };
      if (event.pointerType === "mouse") this.canvas.setPointerCapture?.(event.pointerId);
    });
    this.canvas.addEventListener("pointermove", event => {
      if (!this.active || !this.pointer) return;
      const dx = event.clientX - this.pointer.x;
      const dy = event.clientY - this.pointer.y;
      if (Math.abs(dx) + Math.abs(dy) > 3) this.pointer.moved = true;
      if (this.pointer.moved) {
        this.yaw -= dx * 0.004;
        this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.003, -1.35, 1.05);
      }
      this.pointer.x = event.clientX;
      this.pointer.y = event.clientY;
    });
    this.canvas.addEventListener("pointerup", event => {
      if (!this.active || !this.pointer) return;
      if (!this.pointer.moved) this.handleWorldTap(event);
      this.pointer = null;
    });
    this.canvas.addEventListener("contextmenu", event => {
      if (this.active) event.preventDefault();
    });
  }

  enter() {
    this.active = true;
    this.panel.hidden = false;
    this.panel.style.display = "block";
    this.panel.style.visibility = "visible";
    this.panel.style.pointerEvents = "none";
    this.camera.position.set(0, 14, 22);
    this.yaw = 0;
    this.pitch = -0.28;
    this.updateCameraDirection();
    this.status.textContent = "SPECTATOR · FREE CAMERA";
  }

  exit() {
    this.active = false;
    this.panel.hidden = true;
    this.panel.style.display = "none";
    this.keys.clear();
    this.flyButtons.clear();
    this.addingRiver = false;
  }

  updateCameraDirection() {
    const direction = new THREE.Vector3(
      -Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      -Math.cos(this.yaw) * Math.cos(this.pitch)
    );
    this.camera.lookAt(this.camera.position.clone().add(direction));
  }

  update(dt) {
    if (!this.active) return;
    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const movement = new THREE.Vector3();
    if (this.keys.has("KeyW") || this.keys.has("ArrowUp") || this.flyButtons.has("forward")) movement.add(forward);
    if (this.keys.has("KeyS") || this.keys.has("ArrowDown") || this.flyButtons.has("backward")) movement.sub(forward);
    if (this.keys.has("KeyD") || this.keys.has("ArrowRight") || this.flyButtons.has("right")) movement.add(right);
    if (this.keys.has("KeyA") || this.keys.has("ArrowLeft") || this.flyButtons.has("left")) movement.sub(right);
    if (this.keys.has("KeyE") || this.flyButtons.has("up")) movement.y += 1;
    if (this.keys.has("KeyQ") || this.flyButtons.has("down")) movement.y -= 1;
    if (movement.lengthSq() > 0) {
      movement.normalize().multiplyScalar(this.speed * dt);
      this.camera.position.add(movement);
    }
    this.updateCameraDirection();
  }

  getGroundPoint(event) {
    const rect = this.canvas.getBoundingClientRect();
    const pointer = new THREE.Vector2(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(pointer, this.camera);
    const hit = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(this.ground, hit) ? hit : null;
  }

  handleWorldTap(event) {
    const point = this.getGroundPoint(event);
    if (!point) return;
    if (this.addingRiver) {
      this.riverPoints.push(point.clone());
      this.status.textContent = "RIVER POINTS: " + this.riverPoints.length + " · ADD MORE OR FINISH";
      return;
    }
    const rect = this.canvas.getBoundingClientRect();
    const pointer = new THREE.Vector2(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.objects, true);
    const root = hits.length ? this.objects.find(object => object === hits[0].object || object.getObjectById(hits[0].object.id)) : null;
    if (root) this.select(root);
    else if (this.selected) this.selected.position.set(point.x, this.selected.position.y, point.z);
  }

  makeAsset(type) {
    const group = new THREE.Group();
    group.userData.editorAsset = type;
    const material = (color, roughness = 1) => new THREE.MeshStandardMaterial({ color, roughness });
    const sand = material(0xc49a69);
    const stone = material(0x777368);
    const darkStone = material(0x514e46);
    const green = material(0x47734c);
    const rust = material(0x925e42);
    const add = (geometry, mat, position, rotation = null) => {
      const mesh = new THREE.Mesh(geometry, mat);
      mesh.position.set(...position);
      if (rotation) mesh.rotation.set(...rotation);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
      return mesh;
    };

    if (type.startsWith("plate-")) {
      const geometry = new THREE.BoxGeometry(10, type === "plate-raised" ? 1.8 : 0.35, 10, 8, 1, 8);
      if (type === "plate-slope") {
        const p = geometry.attributes.position;
        for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + (p.getX(i) / 10) * 2.2);
        geometry.computeVertexNormals();
      }
      if (type === "plate-dune") {
        const p = geometry.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i), z = p.getZ(i);
          p.setY(i, p.getY(i) + Math.max(0, 1 - Math.abs(z) / 5) * (0.8 + 0.55 * Math.sin(x * 0.45)));
        }
        geometry.computeVertexNormals();
      }
      add(geometry, sand, [0, type === "plate-raised" ? 0.8 : 0, 0]);
    } else if (type === "rock") {
      for (let i = 0; i < 5; i++) {
        const mesh = add(new THREE.DodecahedronGeometry(0.7 + (i % 3) * 0.24, 1), i % 2 ? darkStone : stone,
          [(i - 2) * 1.1, 0.6, Math.sin(i * 2.1) * 1.1]);
        mesh.rotation.set(i * 0.3, i * 0.7, i * 0.2);
      }
    } else if (type === "cactus") {
      add(new THREE.CylinderGeometry(0.34, 0.42, 2.5, 10), green, [0, 1.25, 0]);
      add(new THREE.CylinderGeometry(0.2, 0.24, 1.15, 8), green, [0.55, 1.2, 0], [0, 0, -1.2]);
      add(new THREE.CylinderGeometry(0.18, 0.22, 0.9, 8), green, [-0.48, 1.5, 0], [0, 0, 1.1]);
    } else if (type === "scrub") {
      for (let i = 0; i < 7; i++) {
        const mesh = add(new THREE.ConeGeometry(0.15 + (i % 3) * 0.05, 0.8 + (i % 2) * 0.3, 5),
          material(0x6e7047), [(Math.sin(i * 2.2)) * 0.6, 0.4, Math.cos(i * 1.7) * 0.6]);
        mesh.rotation.z = Math.sin(i) * 0.4;
      }
    } else if (type === "mesa") {
      add(new THREE.CylinderGeometry(2.2, 4.8, 5, 7), stone, [0, 2.5, 0]);
      add(new THREE.CylinderGeometry(1.5, 2.5, 1.2, 7), sand, [0, 5.4, 0]);
    } else if (type === "wreck") {
      add(new THREE.BoxGeometry(5, 0.8, 2), rust, [0, 0.7, 0], [0, 0, -0.08]);
      add(new THREE.BoxGeometry(1.4, 1.2, 1.5), darkStone, [-0.8, 1.6, 0]);
      add(new THREE.CylinderGeometry(0.08, 0.1, 3.8, 6), rust, [1.4, 2.3, 0], [0, 0, 0.35]);
    }
    group.traverse(child => { if (child.isMesh) child.userData.editorChild = true; });
    return group;
  }

  placeSelectedAsset() {
    const type = this.assetSelect.value;
    if (type === "river") {
      this.addingRiver = true;
      this.riverPoints = [];
      this.status.textContent = "RIVER TOOL · TAP THE WORLD TO ADD POINTS";
      return;
    }
    const object = this.makeAsset(type);
    const direction = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    object.position.copy(this.camera.position).addScaledVector(direction, 13);
    object.position.y = 0;
    this.scene.add(object);
    this.objects.push(object);
    this.select(object);
  }

  makeRiver(points) {
    const curve = new THREE.CatmullRomCurve3(points.map(point => new THREE.Vector3(point.x, 0.045, point.z)));
    const samples = curve.getPoints(Math.max(40, points.length * 20));
    const positions = [];
    const uvs = [];
    const indices = [];
    for (let i = 0; i < samples.length; i++) {
      const tangent = curve.getTangent(i / (samples.length - 1));
      const side = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
      const halfWidth = 1.25;
      const center = samples[i];
      positions.push(center.x - side.x * halfWidth, center.y, center.z - side.z * halfWidth);
      positions.push(center.x + side.x * halfWidth, center.y, center.z + side.z * halfWidth);
      uvs.push(0, i / samples.length * 8, 1, i / samples.length * 8);
      if (i < samples.length - 1) {
        const v = i * 2;
        indices.push(v, v + 2, v + 1, v + 1, v + 2, v + 3);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const material = new THREE.MeshStandardMaterial({
      color: 0x4d8990, roughness: 0.42, metalness: 0.01,
      side: THREE.DoubleSide
    });
    const river = new THREE.Mesh(geometry, material);
    river.userData.editorAsset = "river";
    river.userData.editorPoints = points.map(point => [point.x, point.z]);
    river.receiveShadow = true;
    return river;
  }

  finishRiver() {
    this.addingRiver = false;
    if (this.riverPoints.length < 2) {
      this.status.textContent = "ADD AT LEAST TWO RIVER POINTS";
      return;
    }
    const river = this.makeRiver(this.riverPoints);
    this.scene.add(river);
    this.objects.push(river);
    this.riverPoints = [];
    this.select(river);
  }

  select(object) {
    if (this.selected?.userData.editorOutline) this.selected.userData.editorOutline.visible = false;
    this.selected = object;
    if (object) this.status.textContent = "SELECTED: " + (object.userData.editorAsset || "OBJECT").toUpperCase();
  }

  rotateSelected() {
    if (this.selected) this.selected.rotation.y += Math.PI / 4;
  }
  scaleSelected() {
    if (this.selected) this.selected.scale.multiplyScalar(1.15);
  }
  duplicateSelected() {
    if (!this.selected) return;
    const clone = this.selected.clone(true);
    clone.position.x += 2.5;
    clone.position.z += 2.5;
    this.scene.add(clone);
    this.objects.push(clone);
    this.select(clone);
  }
  deleteSelected() {
    if (!this.selected) return;
    const index = this.objects.indexOf(this.selected);
    if (index >= 0) this.objects.splice(index, 1);
    this.scene.remove(this.selected);
    this.selected = null;
    this.status.textContent = "OBJECT DELETED";
  }

  save() {
    const data = this.objects.map(object => ({
      type: object.userData.editorAsset,
      position: object.position.toArray(),
      rotation: object.rotation.toArray(),
      scale: object.scale.toArray(),
      points: object.userData.editorPoints || null
    }));
    try {
      localStorage.setItem("saltwreck-world-editor-v1", JSON.stringify(data));
      this.status.textContent = "MAP SAVED ON THIS DEVICE · " + data.length + " OBJECTS";
    } catch {
      this.status.textContent = "SAVE FAILED · DEVICE STORAGE UNAVAILABLE";
    }
  }

  load() {
    let data;
    try { data = JSON.parse(localStorage.getItem("saltwreck-world-editor-v1") || "[]"); }
    catch { data = []; }
    if (!Array.isArray(data)) data = [];
    for (const object of this.objects) this.scene.remove(object);
    this.objects = [];
    this.selected = null;
    for (const item of data) {
      let object;
      if (item.type === "river" && Array.isArray(item.points) && item.points.length >= 2) {
        object = this.makeRiver(item.points.map(point => new THREE.Vector3(point[0], 0, point[1])));
      } else {
        object = this.makeAsset(item.type);
      }
      object.position.fromArray(item.position || [0,0,0]);
      object.rotation.fromArray(item.rotation || [0,0,0,1]);
      object.scale.fromArray(item.scale || [1,1,1]);
      this.scene.add(object);
      this.objects.push(object);
    }
    this.status.textContent = "MAP LOADED · " + this.objects.length + " OBJECTS";
  }
}
