import * as THREE from "three";

export class PlayerController {
  constructor(scene) {
    this.root = new THREE.Group();
    this.root.position.set(0, 0, 5);
    scene.add(this.root);
    this.velocity = new THREE.Vector3();
    this.radius = 0.42;
    this.walkSpeed = 3.2;
    this.runSpeed = 5.4;
    this.crouchSpeed = 1.65;
    this.acceleration = 14;
    this.deceleration = 19;
    this.gravity = 18;
    this.verticalVelocity = 0;
    this.grounded = true;
    this.flightMode = false;
    this.flightSpeed = 7.5;
    this.maxFlightHeight = 24;
    this.isCrouching = false;
    this.obstacles = [];
    this.walkClock = 0;
    this.action = null;
    this.actionTime = 0;
    this.mesh = this.createPlaceholder();
    this.root.add(this.mesh);
  }

  createPlaceholder() {
    const group = new THREE.Group();
    const cloth = new THREE.MeshStandardMaterial({ color: 0x9b8764, roughness: 1 });
    const darkCloth = new THREE.MeshStandardMaterial({ color: 0x344447, roughness: 1 });
    const skin = new THREE.MeshStandardMaterial({ color: 0xb58d6c, roughness: 1 });

    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.27, 0.48, 3, 6), cloth);
    torso.position.y = 0.98;
    torso.castShadow = true;
    group.add(torso);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 8, 6), skin);
    head.position.y = 1.43;
    head.castShadow = true;
    group.add(head);
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.48, 0.2), darkCloth);
    pack.position.set(0, 1.0, 0.29);
    group.add(pack);

    const makeLimb = (material, radius, length) => {
      const pivot = new THREE.Group();
      const limb = new THREE.Mesh(new THREE.CapsuleGeometry(radius, length, 3, 5), material);
      limb.position.y = -length * 0.48;
      limb.castShadow = true;
      pivot.add(limb);
      group.add(pivot);
      return pivot;
    };
    this.leftArm = makeLimb(cloth, 0.085, 0.48);
    this.rightArm = makeLimb(cloth, 0.085, 0.48);
    this.leftArm.position.set(-0.34, 1.22, 0);
    this.rightArm.position.set(0.34, 1.22, 0);
    this.leftLeg = makeLimb(darkCloth, 0.105, 0.53);
    this.rightLeg = makeLimb(darkCloth, 0.105, 0.53);
    this.leftLeg.position.set(-0.14, 0.65, 0);
    this.rightLeg.position.set(0.14, 0.65, 0);
    this.torso = torso;
    this.head = head;
    return group;
  }

  setObstacles(obstacles) { this.obstacles = obstacles; }

  setFlightMode(enabled) {
    this.flightMode = Boolean(enabled);
    if (!this.flightMode && this.root.position.y > 0) {
      this.verticalVelocity = 0;
    }
  }

  playAction(name) {
    this.action = name;
    this.actionTime = name === "pickup" ? 0.65 : 0.9;
  }

  updateAnimation(dt) {
    const horizontalSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    const moving = horizontalSpeed > 0.18;
    const running = horizontalSpeed > this.walkSpeed + 0.35;
    if (moving && this.grounded) this.walkClock += dt * (running ? 12.4 : 7.5);
    const swing = moving && this.grounded ? Math.sin(this.walkClock) * (running ? 0.62 : 0.42) : 0;
    const crouch = this.isCrouching ? 1 : 0;
    const airborne = !this.grounded;
    const blend = 1 - Math.exp(-14 * dt);
    const approach = (object, key, target) => { object.rotation[key] += (target - object.rotation[key]) * blend; };

    approach(this.leftLeg, "x", airborne ? -0.55 : swing * (1 - crouch * 0.7));
    approach(this.rightLeg, "x", airborne ? -0.55 : -swing * (1 - crouch * 0.7));
    approach(this.leftArm, "x", airborne ? 0.35 : -swing * 0.72);
    approach(this.rightArm, "x", airborne ? 0.35 : swing * 0.72);
    approach(this.torso, "x", airborne ? -0.12 : (running && moving ? -0.08 : 0));
    approach(this.head, "x", airborne ? 0.08 : 0);

    if (this.action && this.actionTime > 0) {
      this.actionTime = Math.max(0, this.actionTime - dt);
      const duration = this.action === "pickup" ? 0.65 : 0.9;
      const pulse = Math.sin((1 - this.actionTime / duration) * Math.PI);
      if (this.action === "pickup") {
        approach(this.rightArm, "x", -1.15 * pulse);
        approach(this.torso, "x", 0.42 * pulse);
      } else {
        approach(this.rightArm, "x", -1.75 * pulse);
        approach(this.leftArm, "x", -0.75 * pulse);
      }
      if (this.actionTime === 0) this.action = null;
    }
  }

  update(dt, input, cameraYaw) {
    const forward = new THREE.Vector3(-Math.sin(cameraYaw), 0, -Math.cos(cameraYaw));
    const right = new THREE.Vector3(Math.cos(cameraYaw), 0, -Math.sin(cameraYaw));
    const desired = new THREE.Vector3().addScaledVector(right, input.x).addScaledVector(forward, input.y);
    if (desired.lengthSq() > 1) desired.normalize();

    this.isCrouching = this.flightMode ? false : Boolean(input.crouch);
    const targetHeight = this.isCrouching ? 0.68 : 1;
    this.mesh.scale.y = THREE.MathUtils.damp(this.mesh.scale.y, targetHeight, 12, dt);
    const speed = this.isCrouching ? this.crouchSpeed : (input.sprint && desired.lengthSq() > 0.01 ? this.runSpeed : this.walkSpeed);
    const targetX = desired.x * speed, targetZ = desired.z * speed;
    const hasInput = desired.lengthSq() > 0.001;
    const response = hasInput ? this.acceleration : this.deceleration;
    this.velocity.x = THREE.MathUtils.damp(this.velocity.x, targetX, response, dt);
    this.velocity.z = THREE.MathUtils.damp(this.velocity.z, targetZ, response, dt);

    const nextX = this.root.position.x + this.velocity.x * dt;
    const nextZ = this.root.position.z + this.velocity.z * dt;
    if (!this.collides(nextX, this.root.position.z)) this.root.position.x = nextX;
    else this.velocity.x = 0;
    if (!this.collides(this.root.position.x, nextZ)) this.root.position.z = nextZ;
    else this.velocity.z = 0;

    if (hasInput) {
      const targetRotation = Math.atan2(-desired.x, -desired.z);
      const angleDelta = Math.atan2(Math.sin(targetRotation - this.root.rotation.y), Math.cos(targetRotation - this.root.rotation.y));
      this.root.rotation.y += angleDelta * (1 - Math.exp(-12 * dt));
    }

    if (this.flightMode) {
      // In flight mode, hold jump to rise and crouch to descend.
      const verticalInput = (input.jump ? 1 : 0) - (input.crouch ? 1 : 0);
      this.verticalVelocity = verticalInput * this.flightSpeed;
      this.root.position.y = THREE.MathUtils.clamp(
        this.root.position.y + this.verticalVelocity * dt,
        0,
        this.maxFlightHeight
      );
      if (this.root.position.y === 0 && verticalInput <= 0) {
        this.verticalVelocity = 0;
        this.grounded = true;
      } else {
        this.grounded = false;
      }
    } else {
      if (input.jump && this.grounded && !this.isCrouching) {
        this.verticalVelocity = 6.2;
        this.grounded = false;
      }
      this.verticalVelocity -= this.gravity * dt;
      this.root.position.y += this.verticalVelocity * dt;
      if (this.root.position.y <= 0) {
        this.root.position.y = 0; this.verticalVelocity = 0; this.grounded = true;
      }
    }
    this.updateAnimation(dt);
  }

  collides(x, z) {
    for (const obstacle of this.obstacles) {
      const dx = x - obstacle.x, dz = z - obstacle.z;
      const min = this.radius + obstacle.radius;
      if (dx * dx + dz * dz < min * min) return true;
    }
    return Math.abs(x) > 45 || Math.abs(z) > 45;
  }
}
