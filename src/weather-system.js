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
    this.tornadoDust = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({
      color: 0xc5b18a, size: 0.22, transparent: true, opacity: 0.9, depthWrite: false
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
    const count = 220;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const t = i / count;
      const angle = t * Math.PI * 18;
      const radius = 0.25 + t * 2.2;
      positions[i * 3] = Math.cos(angle) * radius;
      positions[i * 3 + 1] = t * 8;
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
      this.nextWeather = this.tornadoMode ? 28 + Math.random() * 42 : 55 + Math.random() * 100;
      if (this.tornadoCooldown <= 0 && Math.random() < (this.tornadoMode ? 0.78 : 0.42)) {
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

    if (this.tornado) {
      this.tornado.time -= dt;
      this.tornado.phase += dt * 1.7;
      this.tornadoGroup.position.set(this.tornado.x + Math.sin(this.tornado.phase) * 1.8, 0, this.tornado.z + Math.cos(this.tornado.phase * 0.7) * 1.8);
      this.tornadoDust.rotation.y += dt * 1.4;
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
        player.verticalVelocity = Math.max(player.verticalVelocity, pull * 5.2);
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
        if (Math.hypot(rx, rz) < 6) {
          rock.lifted = true;
          if (rock.obstacle) rock.obstacle.lifted = true;
          rock.mesh.position.y = Math.min(5.5, rock.mesh.position.y + dt * 2.8);
          rock.mesh.position.x += -rz * dt * 0.7;
          rock.mesh.position.z += rx * dt * 0.7;
        }
      }
      if (this.tornado.time <= 0) {
        this.tornado = null;
        this.tornadoGroup.visible = false;
      }
    }
    if (!this.tornado) {
      for (const rock of rocks) {
        if (!rock.lifted) continue;
        rock.mesh.position.y = Math.max(rock.radius * 0.62, rock.mesh.position.y - dt * 3.2);
        if (rock.mesh.position.y <= rock.radius * 0.62 + 0.01) {
          rock.lifted = false;
          if (rock.obstacle) rock.obstacle.lifted = false;
        }
      }
    }
    return { wind: this.wind, storm: this.mode === "storm", tornado: Boolean(this.tornado) };
  }
}
