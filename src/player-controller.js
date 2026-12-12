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
    this.isCrouching = false;
    this.obstacles = [];
    this.mesh = this.createPlaceholder();
    this.root.add(this.mesh);
  }

  createPlaceholder() {
    const group = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.32, 0.72, 3, 6),
      new THREE.MeshStandardMaterial({ color: 0x9b8764, roughness: 1 })
    );
    body.position.y = 0.9;
    body.castShadow = true;
    group.add(body);
    const pack = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.48, 0.22),
      new THREE.MeshStandardMaterial({ color: 0x344447, roughness: 1 })
    );
    pack.position.set(0, 1.0, 0.28);
    group.add(pack);
    this.bodyMesh = group;
    return group;
  }

  setObstacles(obstacles) { this.obstacles = obstacles; }

  update(dt, input, cameraYaw) {
    const forward = new THREE.Vector3(-Math.sin(cameraYaw), 0, -Math.cos(cameraYaw));
    const right = new THREE.Vector3(Math.cos(cameraYaw), 0, -Math.sin(cameraYaw));
    const desired = new THREE.Vector3().addScaledVector(right, input.x).addScaledVector(forward, input.y);
    if (desired.lengthSq() > 1) desired.normalize();

    this.isCrouching = Boolean(input.crouch);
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

  collides(x, z) {
    for (const obstacle of this.obstacles) {
      const dx = x - obstacle.x, dz = z - obstacle.z;
      const min = this.radius + obstacle.radius;
      if (dx * dx + dz * dz < min * min) return true;
    }
    return Math.abs(x) > 45 || Math.abs(z) > 45;
  }
}
