import * as THREE from "three";

export class LandYacht {
  constructor(scene) {
    this.root = new THREE.Group();
    this.root.position.set(2.2, 0.15, 3.5);
    scene.add(this.root);
    // Temporary simple chassis only; replace this group with your own model later.
    const chassis = new THREE.Mesh(
      new THREE.BoxGeometry(1.8, 0.28, 2.7),
      new THREE.MeshPhysicalMaterial({
        color: 0x555b56,
        roughness: 0.34,
        metalness: 0.18,
        clearcoat: 0.95,
        clearcoatRoughness: 0.12
      })
    );
    chassis.position.y = 0.42;
    this.root.add(chassis);
    const wheelMaterial = new THREE.MeshStandardMaterial({ color: 0x242725, roughness: 1 });
    for (const x of [-0.72, 0.72]) for (const z of [-0.85, 0.85]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.2, 8), wheelMaterial);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(x, 0.28, z);
      this.root.add(wheel);
    }
    this.speed = 0;
    this.yaw = 0;
    this.maxSpeed = 13;
    this.acceleration = 4.8;
    this.braking = 8;
    this.windPower = 0;
    this.occupied = false;
  }

  enter(player) {
    if (this.occupied) return false;
    this.occupied = true;
    player.mesh.visible = false;
    player.root.position.copy(this.root.position);
    return true;
  }

  exit(player) {
    if (!this.occupied) return;
    this.occupied = false;
    player.mesh.visible = true;
    player.root.position.set(this.root.position.x + 1.8, 0, this.root.position.z);
    player.velocity.set(0, 0, 0);
  }

  update(dt, input, wind, storm) {
    if (!this.occupied) return;
    const throttle = input.y;
    const steer = input.x;
    this.windPower = Math.max(0, wind.dot(new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw))));
    const sailForce = this.windPower * (storm ? 5.5 : 3.2);
    if (throttle > 0) this.speed += (this.acceleration * throttle + sailForce * throttle) * dt;
    else if (throttle < 0) this.speed += this.braking * throttle * dt;
    else this.speed *= Math.pow(0.985, dt * 60);
    this.speed = THREE.MathUtils.clamp(this.speed, -3.2, this.maxSpeed + sailForce);
    this.yaw += steer * (0.9 + Math.abs(this.speed) * 0.045) * dt * Math.sign(this.speed || 1);
    this.root.rotation.y = this.yaw;
    const forwardX = -Math.sin(this.yaw), forwardZ = -Math.cos(this.yaw);
    this.root.position.x += forwardX * this.speed * dt + wind.x * 0.45 * dt;
    this.root.position.z += forwardZ * this.speed * dt + wind.z * 0.45 * dt;
    this.root.position.x = THREE.MathUtils.clamp(this.root.position.x, -43, 43);
    this.root.position.z = THREE.MathUtils.clamp(this.root.position.z, -43, 43);
  }
}
