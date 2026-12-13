import * as THREE from "three";

export class WorldChunkRenderer {
  constructor(scene, options = {}) {
    this.scene = scene;
    this.chunkSize = options.chunkSize ?? 20;
    this.nearDistance = options.nearDistance ?? 30;
    this.forwardDistance = options.forwardDistance ?? 64;
    this.forwardHalfWidth = options.forwardHalfWidth ?? 30;
    this.chunks = new Map();
    this.updateClock = 0;
    this.updateInterval = 0.2;
  }

  register(object) {
    const cx = Math.floor(object.position.x / this.chunkSize);
    const cz = Math.floor(object.position.z / this.chunkSize);
    const key = cx + "," + cz;
    let chunk = this.chunks.get(key);
    if (!chunk) {
      const group = new THREE.Group();
      group.name = "World chunk " + key;
      this.scene.add(group);
      chunk = {
        group,
        centerX: (cx + 0.5) * this.chunkSize,
        centerZ: (cz + 0.5) * this.chunkSize
      };
      this.chunks.set(key, chunk);
    }
    chunk.group.add(object);
    return object;
  }

  update(playerPosition, yaw, dt) {
    this.updateClock -= dt;
    if (this.updateClock > 0) return;
    this.updateClock = this.updateInterval;

    const forwardX = -Math.sin(yaw);
    const forwardZ = -Math.cos(yaw);
    for (const chunk of this.chunks.values()) {
      const dx = chunk.centerX - playerPosition.x;
      const dz = chunk.centerZ - playerPosition.z;
      const distance = Math.hypot(dx, dz);
      const forward = dx * forwardX + dz * forwardZ;
      const sideways = Math.abs(dx * forwardZ - dz * forwardX);
      const nearPlayer = distance <= this.nearDistance;
      const aheadInView = forward > 0 &&
        forward <= this.forwardDistance &&
        sideways <= this.forwardHalfWidth;
      chunk.group.visible = nearPlayer || aheadInView;
    }
  }
}
