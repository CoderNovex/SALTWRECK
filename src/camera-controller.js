import * as THREE from "three";

export class CameraController {
  constructor(camera, player) {
    this.camera = camera;
    this.player = player;
    this.mode = "third";
    this.yaw = 0;
    this.pitch = -0.12;
    this.minPitch = -1.15;
    this.maxPitch = 0.85;
    this.firstOffset = new THREE.Vector3(0, 1.58, 0);
    this.thirdOffset = new THREE.Vector3(0, 2.15, 5.2);
    this.lookTarget = new THREE.Vector3();
    this.desiredPosition = new THREE.Vector3();
  }

  toggle() {
    this.mode = this.mode === "third" ? "first" : "third";
    return this.mode;
  }

  update(dt, lookDelta) {
    this.yaw -= lookDelta.x;
    this.pitch = THREE.MathUtils.clamp(this.pitch - lookDelta.y, this.minPitch, this.maxPitch);

    const playerPos = this.player.root.position;
    const cosPitch = Math.cos(this.pitch);
    const lookDirection = new THREE.Vector3(
      -Math.sin(this.yaw) * cosPitch,
      Math.sin(this.pitch),
      -Math.cos(this.yaw) * cosPitch
    );

    if (this.mode === "first") {
      this.desiredPosition.set(playerPos.x, playerPos.y, playerPos.z).add(this.firstOffset);
    } else {
      const offset = this.thirdOffset.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw);
      this.desiredPosition.set(playerPos.x, playerPos.y, playerPos.z).add(offset);
    }

    const smoothing = this.mode === "first" ? 24 : 10;
    this.camera.position.lerp(this.desiredPosition, 1 - Math.exp(-smoothing * dt));
    this.lookTarget.copy(this.camera.position).add(lookDirection.multiplyScalar(10));
    this.camera.lookAt(this.lookTarget);
  }
}