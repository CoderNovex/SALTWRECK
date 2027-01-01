import * as THREE from "three";

export class WeatherSystem {
  constructor(scene) {
    this.scene = scene;
    this.wind = new THREE.Vector3(1, 0, 0);
    this.windAngle = Math.random() * Math.PI * 2;
    this.windClock = 0;
    this.nextWeather = 35 + Math.random() * 65;
    this.mode = "clear";
    this.modeTime = 0;
    this.tornadoCooldown = 90 + Math.random() * 100;
    this.tornado = null;
    this.damageCooldown = 0;
    this.tornadoMode = false;
    this.hardMode = false;
    this.gustClock = 0;
    this.windLines = new THREE.LineSegments(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color: 0xe8dfc6, transparent: true, opacity: 0.42 })
    );
    const linePositions = new Float32Array(36 * 2 * 3);
    this.windLines.geometry.setAttribute("position", new THREE.BufferAttribute(linePositions, 3));
    scene.add(this.windLines);

    this.dustCount = 260;
    this.dustPositions = new Float32Array(this.dustCount * 3);
    for (let i = 0; i < this.dustCount; i++) {
      this.dustPositions[i * 3] = (Math.random() - 0.5) * 38;
      this.dustPositions[i * 3 + 1] = Math.random() * 7;
      this.dustPositions[i * 3 + 2] = (Math.random() - 0.5) * 38;
    }
    this.dustGeometry = new THREE.BufferGeometry();
    this.dustGeometry.setAttribute("position", new THREE.BufferAttribute(this.dustPositions, 3));
    this.dust = new THREE.Points(this.dustGeometry, new THREE.PointsMaterial({
      color: 0xc8b58c, size: 0.09, transparent: true, opacity: 0.0, depthWrite: false
    }));
    scene.add(this.dust);
    this.tornadoGroup = new THREE.Group();
    scene.add(this.tornadoGroup);
    // Smooth, tapered, wavy dust funnel made from three translucent tube layers.
    this.tornadoFunnelLayers = [];
    for (let layer = 0; layer < 3; layer++) {
      const segments = 48;
      const rings = 18;
      const vertices = [];
      const indices = [];
      for (let ring = 0; ring <= rings; ring++) {
        const t = ring / rings;
        for (let segment = 0; segment <= segments; segment++) {
          const a = segment / segments * Math.PI * 2;
          const baseRadius = 0.42 + t * 2.05;
          const wave = Math.sin(a * 2 + t * 7 + layer * 1.7) * (0.10 + t * 0.12);
          const radius = baseRadius + wave;
          vertices.push(Math.cos(a) * radius, t * 8.2, Math.sin(a) * radius);
          if (ring < rings && segment < segments) {
            const v = ring * (segments + 1) + segment;
            indices.push(v, v + segments + 1, v + 1, v + 1, v + segments + 1, v + segments + 2);
          }
        }
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
      geometry.setIndex(indices);
      geometry.computeVertexNormals();
      const material = new THREE.MeshBasicMaterial({
        color: layer === 0 ? 0xb7a27d : layer === 1 ? 0xd2c09a : 0x8c8068,
        transparent: true,
        opacity: layer === 0 ? 0.32 : 0.16,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const funnel = new THREE.Mesh(geometry, material);
      this.tornadoGroup.add(funnel);
      this.tornadoFunnelLayers.push(funnel);
    }
    this.tornadoDust = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({
      color: 0xc5b18a, size: 0.12, transparent: true, opacity: 0.55, depthWrite: false
    }));
    this.tornadoGroup.add(this.tornadoDust);
    this.tornadoRockMaterial = new THREE.MeshStandardMaterial({ color: 0x68675f, roughness: 1 });
    this.tornadoRocks = [];
    for (let i = 0; i < 5; i++) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22 + Math.random() * 0.16, 0), this.tornadoRockMaterial);
      this.tornadoGroup.add(rock);
      this.tornadoRocks.push(rock);
    }
    this.tornadoGroup.visible = false;
  }

  setDifficulty(level) {
    this.hardMode = level === "hard" || level === "tornado";
    this.setTornadoMode(level === "tornado");
    if (this.hardMode) this.nextWeather = Math.min(this.nextWeather, 18);
  }

  setTornadoMode(enabled) {
    this.tornadoMode = Boolean(enabled);
    if (this.tornadoMode) {
      this.nextWeather = Math.min(this.nextWeather, 8 + Math.random() * 10);
      this.tornadoCooldown = Math.min(this.tornadoCooldown, 12);
    } else {
      this.nextWeather = Math.max(this.nextWeather, 35 + Math.random() * 65);
    }
  }

  triggerTornado() {
    this.startStorm();
    this.startTornado();
    this.tornadoCooldown = this.tornadoMode ? 45 + Math.random() * 55 : 110 + Math.random() * 150;
  }

  startStorm() {
    this.mode = "storm";
    this.modeTime = 18 + Math.random() * 22;
    this.scene.fog.color.set(0x9b8b70);
    this.scene.fog.near = 8;
    this.scene.fog.far = 34;
    this.scene.background.set(0x9b8b70);
    this.dust.material.opacity = 0.72;
  }

  startTornado() {
    this.tornado = {
      x: (Math.random() - 0.5) * 24,
      z: -8 - Math.random() * 24,
      time: 16 + Math.random() * 10,
      phase: Math.random() * Math.PI * 2
    };
    this.tornadoGroup.visible = true;
    const count = 150;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const t = i / count;
      const angle = t * Math.PI * 22;
      const radius = 0.45 + t * 1.95 + Math.sin(angle * 0.4) * 0.12;
      positions[i * 3] = Math.cos(angle) * radius;
      positions[i * 3 + 1] = t * 8.1;
      positions[i * 3 + 2] = Math.sin(angle) * radius;
    }
    this.tornadoDust.geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  }

  update(dt, player, rocks, survival) {
    this.windClock += dt;
    this.windAngle += (Math.sin(this.windClock * 0.17) * 0.05) * dt;
    this.wind.set(Math.cos(this.windAngle), 0, Math.sin(this.windAngle));
    this.nextWeather -= dt;
    this.tornadoCooldown -= dt;
    this.damageCooldown = Math.max(0, this.damageCooldown - dt);

    if (this.mode === "clear" && this.nextWeather <= 0) {
      this.startStorm();
      this.nextWeather = this.tornadoMode ? 20 + Math.random() * 28 : this.hardMode ? 30 + Math.random() * 45 : 55 + Math.random() * 100;
      if (this.tornadoCooldown <= 0 && Math.random() < (this.tornadoMode ? 0.88 : this.hardMode ? 0.68 : 0.42)) {
        this.startTornado();
        this.tornadoCooldown = this.tornadoMode ? 55 + Math.random() * 75 : 110 + Math.random() * 150;
      }
    }
    if (this.mode === "storm") {
      this.modeTime -= dt;
      if (this.modeTime <= 0) {
        this.mode = "clear";
        this.scene.fog.color.set(0xb9b29b);
        this.scene.fog.near = 24;
        this.scene.fog.far = 72;
        this.scene.background.set(0xb9b29b);
        this.dust.material.opacity = 0;
      }
    }

    const positions = this.windLines.geometry.attributes.position.array;
    for (let i = 0; i < 36; i++) {
      const x = ((i * 7.13 + this.windClock * 2.5) % 32) - 16;
      const z = ((i * 11.7 + this.windClock * 3.1) % 32) - 16;
      const y = 0.45 + (i % 5) * 0.28;
      const length = this.mode === "storm" ? 2.5 : 1.1;
      const k = i * 6;
      positions[k] = x; positions[k + 1] = y; positions[k + 2] = z;
      positions[k + 3] = x + this.wind.x * length; positions[k + 4] = y; positions[k + 5] = z + this.wind.z * length;
    }
    this.windLines.geometry.attributes.position.needsUpdate = true;
    this.windLines.material.opacity = this.mode === "storm" ? 0.85 : 0.35;

    const dust = this.dustGeometry.attributes.position.array;
    const dustSpeed = this.mode === "storm" ? 8 : 1.1;
    for (let i = 0; i < this.dustCount; i++) {
      const k = i * 3;
      dust[k] += this.wind.x * dustSpeed * dt;
      dust[k + 2] += this.wind.z * dustSpeed * dt;
      dust[k + 1] = 0.15 + (i % 13) * 0.13 + Math.sin(this.windClock * 2 + i) * 0.08;
      if (Math.abs(dust[k]) > 20) dust[k] = -Math.sign(dust[k]) * 20;
      if (Math.abs(dust[k + 2]) > 20) dust[k + 2] = -Math.sign(dust[k + 2]) * 20;
    }
    this.dustGeometry.attributes.position.needsUpdate = true;

    if (this.mode === "storm" && this.hardMode && !this.tornado) {
      this.gustClock += dt;
      const gust = Math.max(0, Math.sin(this.gustClock * 2.1)) ** 5;
      const dx = player.root.position.x;
      const dz = player.root.position.z;
      if (gust > 0.72 && Math.hypot(dx, dz) < 18) {
        if (player.root.position.y < 4.5) {
          player.verticalVelocity = Math.min(5.8, Math.max(player.verticalVelocity, 4.2 + gust * 1.2));
        } else {
          player.root.position.y = 4.5;
          player.verticalVelocity = Math.min(0, player.verticalVelocity);
        }
        player.root.position.x += this.wind.x * gust * 3.4 * dt;
        player.root.position.z += this.wind.z * gust * 3.4 * dt;
        player.grounded = false;
      }
    }

    if (this.tornado) {
      this.tornado.time -= dt;
      this.tornado.phase += dt * 1.7;
      this.tornadoGroup.position.set(this.tornado.x + Math.sin(this.tornado.phase) * 1.8, 0, this.tornado.z + Math.cos(this.tornado.phase * 0.7) * 1.8);
      this.tornadoDust.rotation.y += dt * 1.4;
      this.tornadoFunnelLayers.forEach((funnel, i) => {
        funnel.rotation.y += dt * (i % 2 === 0 ? 0.42 : -0.28);
        funnel.rotation.z = Math.sin(this.tornado.phase * 0.7 + i) * 0.035;
      });
      this.tornadoRocks.forEach((rock, i) => {
        const a = this.tornado.phase * 2 + i * Math.PI * 2 / this.tornadoRocks.length;
        const r = 1.2 + (i % 2) * 0.7;
        rock.position.set(Math.cos(a) * r, 0.8 + (i % 3) * 0.9, Math.sin(a) * r);
        rock.rotation.x += dt * 2; rock.rotation.z += dt * 1.4;
      });
      const dx = player.root.position.x - this.tornadoGroup.position.x;
      const dz = player.root.position.z - this.tornadoGroup.position.z;
      const distance = Math.hypot(dx, dz);
      if (distance < 5.5) {
        const pull = (1 - distance / 5.5);
        player.root.position.x += -dx * pull * 0.55 * dt + this.wind.x * pull * 1.5 * dt;
        player.root.position.z += -dz * pull * 0.55 * dt + this.wind.z * pull * 1.5 * dt;
        const liftCap = this.hardMode ? 7.5 : 5.5;
        const currentHeight = player.root.position.y;
        if (currentHeight < liftCap) {
          player.verticalVelocity = Math.min(liftCap === 7.5 ? 7.2 : 5.2,
            Math.max(player.verticalVelocity, pull * (this.hardMode ? 8.2 : 5.8)));
        } else {
          player.root.position.y = liftCap;
          player.verticalVelocity = Math.min(0, player.verticalVelocity);
        }
        if (this.hardMode) {
          const orbit = this.tornado.phase * 1.8;
          player.root.position.x += Math.cos(orbit) * pull * 2.8 * dt;
          player.root.position.z += Math.sin(orbit) * pull * 2.8 * dt;
        }
        player.grounded = false;
      }
      if (distance < 2.7 && this.damageCooldown <= 0) {
        survival.takeDamage(12);
        survival.notify("A flying rock struck you!");
        this.damageCooldown = 1.8;
      }
      for (const rock of rocks) {
        const rx = rock.mesh.position.x - this.tornadoGroup.position.x;
        const rz = rock.mesh.position.z - this.tornadoGroup.position.z;
        const radiusFromCore = Math.hypot(rx, rz);
        if (radiusFromCore < 6.5) {
          rock.lifted = true;
          const swirl = 4.2 * (1 - radiusFromCore / 8);
          rock.velocity.x += (-rz / Math.max(radiusFromCore, 0.5)) * swirl * dt;
          rock.velocity.z += (rx / Math.max(radiusFromCore, 0.5)) * swirl * dt;
          rock.velocity.y = Math.min(7.5, rock.velocity.y + (5.5 + (6.5 - radiusFromCore)) * dt);
          rock.angularVelocity.x += 2.8 * dt;
          rock.angularVelocity.y += 3.6 * dt;
          rock.angularVelocity.z += 2.2 * dt;
        }
      }
      if (this.tornado.time <= 0) {
        this.tornado = null;
        this.tornadoGroup.visible = false;
      }
    }
    // Lightweight rigid-body debris: gravity, air drag, ground bounce and spin.
    for (const rock of rocks) {
      const floorY = rock.radius * 0.62;
      if (!rock.lifted && rock.mesh.position.y <= floorY + 0.015) {
        rock.mesh.position.y = floorY;
        rock.velocity.multiplyScalar(Math.pow(0.08, dt));
        rock.angularVelocity.multiplyScalar(Math.pow(0.12, dt));
      } else {
        rock.velocity.y -= 9.8 * dt;
        rock.velocity.multiplyScalar(Math.pow(0.985, dt * 60));
        rock.mesh.position.addScaledVector(rock.velocity, dt);
        if (rock.mesh.position.y <= floorY) {
          rock.mesh.position.y = floorY;
          if (rock.velocity.y < -1.1) rock.velocity.y *= -0.28;
          else rock.velocity.y = 0;
          rock.velocity.x *= 0.58;
          rock.velocity.z *= 0.58;
          if (Math.abs(rock.velocity.y) < 0.35 && Math.hypot(rock.velocity.x, rock.velocity.z) < 0.45) {
            rock.velocity.set(0, 0, 0);
            rock.lifted = false;
          }
        }
      }
      rock.mesh.rotation.x += rock.angularVelocity.x * dt;
      rock.mesh.rotation.y += rock.angularVelocity.y * dt;
      rock.mesh.rotation.z += rock.angularVelocity.z * dt;
      rock.angularVelocity.multiplyScalar(Math.pow(0.985, dt * 60));
      if (rock.obstacle) {
        rock.obstacle.x = rock.mesh.position.x;
        rock.obstacle.z = rock.mesh.position.z;
        rock.obstacle.lifted = false;
      }

      // A tumbling rock can strike the player while it overlaps their height.
      const dx = player.root.position.x - rock.mesh.position.x;
      const dz = player.root.position.z - rock.mesh.position.z;
      const horizontal = Math.hypot(dx, dz);
      const verticalOverlap = rock.mesh.position.y < player.root.position.y + 1.55 &&
        rock.mesh.position.y + rock.radius > player.root.position.y + 0.08;
      if (horizontal < rock.radius + player.radius && verticalOverlap && this.damageCooldown <= 0) {
        survival.takeDamage(10);
        survival.notify("A tumbling rock struck you!");
        const nx = dx / Math.max(horizontal, 0.01);
        const nz = dz / Math.max(horizontal, 0.01);
        player.velocity.x += nx * 3.2;
        player.velocity.z += nz * 3.2;
        player.verticalVelocity = Math.max(player.verticalVelocity, 2.2);
        player.grounded = false;
        rock.velocity.x -= nx * 1.8;
        rock.velocity.z -= nz * 1.8;
        this.damageCooldown = 1.25;
      }
    }
    return { wind: this.wind, storm: this.mode === "storm", tornado: Boolean(this.tornado) };
  }
}
