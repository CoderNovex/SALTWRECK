import * as THREE from "three";

export class WorldEditor {
  constructor({ scene, camera, canvas, panel, chunkRenderer, onExit }) {
    this.scene = scene;
    this.camera = camera;
    this.canvas = canvas;
    this.panel = panel;
    this.chunkRenderer = chunkRenderer;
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
    this.dragPlane = new THREE.Plane();
    this.drag = null;
    this.pointerNdc = new THREE.Vector2();
    this.tempBox = new THREE.Box3();
    this.tempCenter = new THREE.Vector3();
    this.temporary = new THREE.Vector3();
    this.undoStack = [];
    this.redoStack = [];
    this.snapEnabled = false;
    this.gizmo = this.createMoveGizmo();
    this.scene.add(this.gizmo);
    this.status = panel.querySelector("#editor-tool-status");
    this.assetSelect = panel.querySelector("#editor-asset");
    this.scaleInputs = ["x","y","z"].map(axis => panel.querySelector("#editor-scale-" + axis));
    this.lockToggle = panel.querySelector("#editor-lock");
    this.dimensionsLabel = panel.querySelector("#editor-dimensions");
    this.snapToggle = panel.querySelector("#editor-snap");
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
    button("#editor-select", () => this.status.textContent = "SELECT OBJECT · DRAG THE RED, GREEN OR BLUE AXIS");
    button("#editor-rotate", () => this.rotateSelected());
    button("#editor-settle", () => this.settleSelected());
    button("#editor-duplicate", () => this.duplicateSelected());
    button("#editor-undo", () => this.undo());
    button("#editor-redo", () => this.redo());
    button("#editor-save-extension", () => this.saveExtension());
    button("#editor-load-extension", () => this.loadExtension());
    this.snapToggle?.addEventListener("change", () => {
      this.snapEnabled = this.snapToggle.checked;
      this.status.textContent = this.snapEnabled ? "GRID SNAP ON · 1 UNIT" : "GRID SNAP OFF";
    });
    this.scaleInputs.forEach((input, index) => input?.addEventListener("input", () => {
      if (!this.selected) return;
      this.pushUndo();
      this.selected.scale.setComponent(index, Number(input.value));
      this.syncGizmo();
    }));
    this.lockToggle?.addEventListener("change", () => {
      if (!this.selected) return;
      this.selected.userData.editorLocked = this.lockToggle.checked;
      this.status.textContent = this.lockToggle.checked ? "OBJECT LOCKED · SETTLE WILL SKIP IT" : "OBJECT UNLOCKED";
    });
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
      const axis = this.pickGizmoAxis(event);
      if (axis && this.beginAxisDrag(axis, event)) {
        this.pointer = { x: event.clientX, y: event.clientY, moved: true, dragging: true };
        this.canvas.setPointerCapture?.(event.pointerId);
        event.preventDefault();
        return;
      }
      this.pointer = { x: event.clientX, y: event.clientY, moved: false, dragging: false };
      this.canvas.setPointerCapture?.(event.pointerId);
    });
    this.canvas.addEventListener("pointermove", event => {
      if (!this.active || !this.pointer) return;
      if (this.drag) {
        this.moveDraggedObject(event);
        this.pointer.x = event.clientX;
        this.pointer.y = event.clientY;
        event.preventDefault();
        return;
      }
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
    const finishPointer = event => {
      if (this.drag) {
        this.drag = null;
        this.pointer = null;
        this.status.textContent = "OBJECT MOVED · DRAG AN AXIS TO KEEP POSITIONING";
        event.preventDefault();
        return;
      }
      if (!this.active || !this.pointer) return;
      if (!this.pointer.moved) this.handleWorldTap(event);
      this.pointer = null;
    };
    this.canvas.addEventListener("pointerup", finishPointer);
    this.canvas.addEventListener("pointercancel", finishPointer);
    this.canvas.addEventListener("contextmenu", event => {
      if (this.active) event.preventDefault();
    });
  }

  createMoveGizmo() {
    const gizmo = new THREE.Group();
    gizmo.name = "SALTWRECK_MOVE_GIZMO";
    gizmo.visible = false;

    const makeMaterial = color => new THREE.MeshBasicMaterial({
      color,
      depthTest: false,
      depthWrite: false,
      toneMapped: false
    });
    const axes = [
      { name: "x", color: 0xff4545, direction: new THREE.Vector3(1, 0, 0) },
      { name: "y", color: 0x55e879, direction: new THREE.Vector3(0, 1, 0) },
      { name: "z", color: 0x4c91ff, direction: new THREE.Vector3(0, 0, 1) }
    ];

    for (const axis of axes) {
      const group = new THREE.Group();
      group.userData.gizmoAxis = axis.name;
      group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.direction);

      // A wide invisible shaft makes the control much easier to grab on touch screens.
      const hitArea = new THREE.Mesh(
        new THREE.CylinderGeometry(0.19, 0.19, 1.65, 8),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
      );
      hitArea.position.y = 0.88;
      hitArea.userData.gizmoAxis = axis.name;
      group.add(hitArea);

      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.045, 0.045, 1.32, 10),
        makeMaterial(axis.color)
      );
      shaft.position.y = 0.82;
      shaft.renderOrder = 1000;
      shaft.userData.gizmoAxis = axis.name;
      group.add(shaft);

      const tip = new THREE.Mesh(
        new THREE.ConeGeometry(0.15, 0.38, 12),
        makeMaterial(axis.color)
      );
      tip.position.y = 1.67;
      tip.renderOrder = 1000;
      tip.userData.gizmoAxis = axis.name;
      group.add(tip);

      gizmo.add(group);
    }

    const center = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 12, 8),
      makeMaterial(0xffe2a1)
    );
    center.renderOrder = 1001;
    gizmo.add(center);
    gizmo.renderOrder = 1000;
    return gizmo;
  }

  setRayFromEvent(event) {
    const rect = this.canvas.getBoundingClientRect();
    this.pointerNdc.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    return this.raycaster.ray;
  }

  pickGizmoAxis(event) {
    if (!this.selected || !this.gizmo.visible) return null;
    this.setRayFromEvent(event);
    const hits = this.raycaster.intersectObjects(this.gizmo.children, true);
    for (const hit of hits) {
      let node = hit.object;
      while (node && !node.userData.gizmoAxis) node = node.parent;
      if (node?.userData.gizmoAxis) return node.userData.gizmoAxis;
    }
    return null;
  }

  beginAxisDrag(axisName, event) {
    if (!this.selected) return false;
    const axis = axisName === "x"
      ? new THREE.Vector3(1, 0, 0)
      : axisName === "y"
        ? new THREE.Vector3(0, 1, 0)
        : new THREE.Vector3(0, 0, 1);

    const view = new THREE.Vector3();
    this.camera.getWorldDirection(view);
    const normal = view.clone().addScaledVector(axis, -view.dot(axis));
    if (normal.lengthSq() < 0.0001) {
      normal.copy(this.camera.up).addScaledVector(axis, -this.camera.up.dot(axis));
    }
    if (normal.lengthSq() < 0.0001) {
      normal.set(1, 0, 0).addScaledVector(axis, -axis.x);
    }
    normal.normalize();
    this.dragPlane.setFromNormalAndCoplanarPoint(normal, this.gizmo.position);

    const point = new THREE.Vector3();
    if (!this.setRayFromEvent(event).intersectPlane(this.dragPlane, point)) return false;
    this.pushUndo();
    this.drag = {
      axis,
      startPoint: point.clone(),
      startPosition: this.selected.position.clone()
    };
    this.status.textContent = "MOVING ON " + axisName.toUpperCase() + " AXIS";
    return true;
  }

  moveDraggedObject(event) {
    if (!this.drag || !this.selected) return;
    const point = new THREE.Vector3();
    if (!this.setRayFromEvent(event).intersectPlane(this.dragPlane, point)) return;
    const distance = point.sub(this.drag.startPoint).dot(this.drag.axis);
    this.selected.position.copy(this.drag.startPosition).addScaledVector(this.drag.axis, distance);
    if (this.snapEnabled) {
      this.selected.position.x = Math.round(this.selected.position.x);
      this.selected.position.y = Math.round(this.selected.position.y);
      this.selected.position.z = Math.round(this.selected.position.z);
    }
    this.syncGizmo();
  }

  syncGizmo() {
    if (!this.selected) {
      this.gizmo.visible = false;
      return;
    }
    this.tempBox.setFromObject(this.selected);
    this.tempBox.getCenter(this.tempCenter);
    this.gizmo.position.copy(this.tempCenter);
    this.gizmo.visible = true;
    if (this.dimensionsLabel) {
      const size = this.tempBox.getSize(new THREE.Vector3());
      this.dimensionsLabel.textContent =
        "W " + size.x.toFixed(1) + " · L " + size.z.toFixed(1) + " · H " + size.y.toFixed(1);
    }
  }

  updateGizmo() {
    if (!this.selected) {
      this.gizmo.visible = false;
      return;
    }
    this.syncGizmo();
    const distance = this.camera.position.distanceTo(this.gizmo.position);
    const scale = THREE.MathUtils.clamp(distance * 0.115, 0.7, 4.5);
    this.gizmo.scale.setScalar(scale);
  }

  enter() {
    this.active = true;
    this.refreshWorldObjects();
    this.panel.hidden = false;
    this.panel.style.display = "block";
    this.panel.style.visibility = "visible";
    this.panel.style.pointerEvents = "none";
    this.camera.position.set(0, 14, 22);
    this.yaw = 0.42;
    this.pitch = -0.28;
    this.updateCameraDirection();
    this.syncGizmo();
    this.status.textContent = "SPECTATOR · FREE CAMERA";
  }

  exit() {
    this.active = false;
    this.panel.hidden = true;
    this.panel.style.display = "none";
    this.keys.clear();
    this.flyButtons.clear();
    this.addingRiver = false;
    this.drag = null;
    this.pointer = null;
    this.gizmo.visible = false;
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
    this.updateGizmo();
  }

  getGroundPoint(event) {
    const hit = new THREE.Vector3();
    return this.setRayFromEvent(event).intersectPlane(this.ground, hit) ? hit : null;
  }

  refreshWorldObjects() {
    const created = this.objects.filter(object => object.userData.editorCreated);
    const world = [];
    if (this.chunkRenderer) {
      for (const chunk of this.chunkRenderer.chunks.values()) {
        for (const object of chunk.group.children) {
          if (!object.userData.noEditorSelect) world.push(object);
        }
      }
    }
    for (const object of this.scene.children) {
      if (object.userData.editorWorldObject) world.push(object);
    }
    this.objects = [...new Set([...world, ...created])];
  }

  findSelectableRoot(hitObject) {
    let node = hitObject;
    while (node && node.parent && node.parent !== this.scene) {
      if (this.objects.includes(node)) return node;
      node = node.parent;
    }
    return this.objects.includes(node) ? node : null;
  }

  handleWorldTap(event) {
    this.setRayFromEvent(event);
    const hits = this.raycaster.intersectObjects(this.objects, true);
    const root = hits.length ? this.findSelectableRoot(hits[0].object) : null;
    if (root) {
      this.select(root);
      return;
    }

    const point = this.getGroundPoint(event);
    if (!point) return;
    if (this.addingRiver) {
      this.riverPoints.push(point.clone());
      this.status.textContent = "RIVER POINTS: " + this.riverPoints.length + " · ADD MORE OR FINISH";
      return;
    }
    this.status.textContent = this.selected
      ? "DRAG THE RED X, GREEN Y OR BLUE Z ARROW TO MOVE"
      : "TAP PLACE TO ADD AN OBJECT, OR SELECT AN EXISTING OBJECT";
  }

  makeAsset(type) {
    const group = new THREE.Group();
    group.userData.editorAsset = type;
    group.userData.editorTerrain = type.startsWith("plate-");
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
    if (this.snapEnabled) {
      object.position.x = Math.round(object.position.x);
      object.position.z = Math.round(object.position.z);
    }
    this.pushUndo();
    this.scene.add(object);
    object.userData.editorCreated = true;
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
    this.pushUndo();
    this.scene.add(river);
    this.objects.push(river);
    this.riverPoints = [];
    this.select(river);
  }

  select(object) {
    this.selected = object || null;
    this.syncGizmo();
    if (object) {
      this.lockToggle.checked = !!object.userData.editorLocked;
      this.scaleInputs.forEach((input, index) => { if (input) input.value = object.scale.getComponent(index).toFixed(2); });
      this.status.textContent = "SELECTED: " + (object.userData.editorAsset || object.name || "WORLD OBJECT").toUpperCase() +
        " · DRAG AXES OR USE SIZE SLIDERS";
    }
  }

  rotateSelected() {
    if (!this.selected) return;
    this.pushUndo();
    this.selected.rotation.y += Math.PI / 4;
    if (this.snapEnabled) this.selected.rotation.y = Math.round(this.selected.rotation.y / (Math.PI / 12)) * (Math.PI / 12);
    this.syncGizmo();
  }
  scaleSelected() {
    if (this.selected) {
      this.selected.scale.multiplyScalar(1.15);
      this.scaleInputs.forEach((input, index) => { if (input) input.value = this.selected.scale.getComponent(index).toFixed(2); });
      this.syncGizmo();
    }
  }

  settleSelected() {
    if (!this.selected) {
      this.status.textContent = "SELECT A TERRAIN PIECE FIRST";
      return;
    }
    if (!this.selected.userData.editorCreated) {
      this.status.textContent = "SETTLE ONLY CHANGES NEW EXTENSION PIECES · ORIGINAL WORLD PROTECTED";
      return;
    }
    if (this.selected.userData.editorLocked) {
      this.status.textContent = "THIS OBJECT IS LOCKED · UNLOCK IT BEFORE SETTLE";
      return;
    }
    const terrain = this.objects.filter(object =>
      object !== this.selected &&
      !object.userData.editorLocked &&
      (object.userData.editorAsset?.startsWith("plate-") || object.userData.editorTerrain)
    );
    if (!terrain.length) {
      this.status.textContent = "NO NEARBY TERRAIN TO MATCH · PLACE A LAND PIECE FIRST";
      return;
    }

    this.pushUndo();
    const box = new THREE.Box3().setFromObject(this.selected);
    const footprint = [
      new THREE.Vector3(box.min.x, box.max.y + 80, box.min.z),
      new THREE.Vector3(box.min.x, box.max.y + 80, box.max.z),
      new THREE.Vector3(box.max.x, box.max.y + 80, box.min.z),
      new THREE.Vector3(box.max.x, box.max.y + 80, box.max.z),
      new THREE.Vector3((box.min.x + box.max.x) * 0.5, box.max.y + 80, (box.min.z + box.max.z) * 0.5)
    ];
    const heights = [];
    for (const sample of footprint) {
      const ray = new THREE.Raycaster(sample, new THREE.Vector3(0,-1,0), 0, 180);
      const hits = ray.intersectObjects(terrain, true);
      if (hits.length) heights.push(hits[0].point.y);
    }
    if (!heights.length) {
      this.status.textContent = "NO TERRAIN SURFACE FOUND UNDER THIS PIECE";
      return;
    }
    const targetY = heights.reduce((sum,value)=>sum+value,0)/heights.length;
    const currentBottom = box.min.y;
    this.selected.position.y += targetY - currentBottom;
    this.syncGizmo();
    this.status.textContent = "SETTLED TO NEARBY TERRAIN · LOCK OBJECTS TO EXCLUDE THEM";
  }

  duplicateSelected() {
    if (!this.selected) return;
    this.pushUndo();
    const clone = this.selected.clone(true);
    clone.position.x += 2.5;
    clone.position.z += 2.5;
    this.scene.add(clone);
    clone.userData.editorCreated = true;
    clone.userData.editorLocked = false;
    this.objects.push(clone);
    this.select(clone);
  }
  deleteSelected() {
    if (!this.selected) return;
    if (!this.selected.userData.editorCreated) {
      this.status.textContent = "ORIGINAL WORLD OBJECT PROTECTED · ONLY NEW EXTENSION OBJECTS CAN BE DELETED";
      return;
    }
    this.pushUndo();
    const index = this.objects.indexOf(this.selected);
    if (index >= 0) this.objects.splice(index, 1);
    this.selected.parent?.remove(this.selected);
    this.selected = null;
    this.drag = null;
    this.syncGizmo();
    this.status.textContent = "OBJECT DELETED";
  }

  extensionData() {
    return this.objects.filter(object => object.userData.editorCreated).map(object => ({
      type: object.userData.editorAsset,
      position: object.position.toArray(),
      rotation: object.rotation.toArray(),
      scale: object.scale.toArray(),
      points: object.userData.editorPoints || null
    }));
  }

  saveExtension() {
    try {
      localStorage.setItem("saltwreck-map-extensions-v1", JSON.stringify(this.extensionData()));
      this.status.textContent = "EXTENSION SAVED ON THIS DEVICE · ORIGINAL MAP PRESERVED";
    } catch {
      this.status.textContent = "EXTENSION SAVE FAILED · DEVICE STORAGE UNAVAILABLE";
    }
  }

  save() { this.saveExtension(); }

  createFromExtension(item) {
    let object;
    if (item.type === "river" && Array.isArray(item.points) && item.points.length >= 2) {
      object = this.makeRiver(item.points.map(point => new THREE.Vector3(point[0], 0, point[1])));
    } else {
      object = this.makeAsset(item.type);
    }
    object.position.fromArray(item.position || [0,0,0]);
    object.rotation.fromArray(item.rotation || [0,0,0,1]);
    object.scale.fromArray(item.scale || [1,1,1]);
    object.userData.editorCreated = true;
    return object;
  }

  loadExtension() {
    let data;
    try { data = JSON.parse(localStorage.getItem("saltwreck-map-extensions-v1") || "[]"); }
    catch { data = []; }
    if (!Array.isArray(data)) {
      this.status.textContent = "EXTENSION DATA INVALID · ORIGINAL WORLD LEFT UNCHANGED";
      return;
    }
    // Remove only extension-owned objects. Never clear original scene/chunk objects.
    for (const object of [...this.objects]) {
      if (!object.userData.editorCreated) continue;
      object.parent?.remove(object);
    }
    this.objects = this.objects.filter(object => !object.userData.editorCreated);
    this.selected = null;
    this.drag = null;
    this.syncGizmo();
    for (const item of data) {
      if (!item || typeof item.type !== "string") continue;
      const object = this.createFromExtension(item);
      this.scene.add(object);
      this.objects.push(object);
    }
    this.undoStack.length = 0;
    this.redoStack.length = 0;
    this.status.textContent = "EXTENSION LOADED · " + data.length + " PIECES · ORIGINAL MAP PRESERVED";
  }

  load() { this.loadExtension(); }

  snapshot() {
    return this.extensionData().map(item => JSON.parse(JSON.stringify(item)));
  }

  pushUndo() {
    this.undoStack.push(this.snapshot());
    if (this.undoStack.length > 40) this.undoStack.shift();
    this.redoStack.length = 0;
  }

  restoreSnapshot(snapshot) {
    for (const object of [...this.objects]) {
      if (object.userData.editorCreated) object.parent?.remove(object);
    }
    this.objects = this.objects.filter(object => !object.userData.editorCreated);
    for (const item of snapshot) {
      const object = this.createFromExtension(item);
      this.scene.add(object);
      this.objects.push(object);
    }
    this.selected = null;
    this.drag = null;
    this.syncGizmo();
  }

  undo() {
    if (!this.undoStack.length) {
      this.status.textContent = "NOTHING TO UNDO";
      return;
    }
    this.redoStack.push(this.snapshot());
    this.restoreSnapshot(this.undoStack.pop());
    this.status.textContent = "UNDO · EXTENSION RESTORED";
  }

  redo() {
    if (!this.redoStack.length) {
      this.status.textContent = "NOTHING TO REDO";
      return;
    }
    this.undoStack.push(this.snapshot());
    this.restoreSnapshot(this.redoStack.pop());
    this.status.textContent = "REDO · EXTENSION RESTORED";
  }
