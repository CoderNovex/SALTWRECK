export class SurvivalSystem {
  constructor() {
    this.health = 100;
    this.stamina = 100;
    this.hunger = 100;
    this.water = 100;
    this.regenWait = 0;
    this.uiTimer = 0;
    this.elements = {
      health: this.getBar("health"),
      stamina: this.getBar("stamina"),
      hunger: this.getBar("hunger"),
      water: this.getBar("water")
    };
    this.render();
  }

  getBar(name) {
    return {
      fill: document.querySelector("#" + name + "-fill"),
      value: document.querySelector("#" + name + "-value")
    };
  }

  update(dt, input) {
    const moving = Math.hypot(input.x, input.y) > 0.08;
    const sprinting = Boolean(input.sprint && moving && this.stamina > 0.5);

    this.hunger = Math.max(0, this.hunger - 0.025 * dt);
    this.water = Math.max(0, this.water - 0.045 * dt);

    if (sprinting) {
      this.stamina = Math.max(0, this.stamina - 30 * dt);
      this.regenWait = 0.8;
    } else {
      this.regenWait = Math.max(0, this.regenWait - dt);
      if (this.regenWait === 0) {
        this.stamina = Math.min(100, this.stamina + 22 * dt);
      }
    }

    if (this.water <= 0) this.health = Math.max(0, this.health - 2.2 * dt);
    if (this.hunger <= 0) this.health = Math.max(0, this.health - 1.1 * dt);
    if (this.hunger > 25 && this.water > 25 && !sprinting) {
      this.health = Math.min(100, this.health + 0.12 * dt);
    }

    this.uiTimer += dt;
    if (this.uiTimer >= 0.12) {
      this.uiTimer = 0;
      this.render();
    }

    return { ...input, sprint: sprinting };
  }

  render() {
    for (const [name, value] of Object.entries({
      health: this.health,
      stamina: this.stamina,
      hunger: this.hunger,
      water: this.water
    })) {
      const rounded = Math.round(value);
      const element = this.elements[name];
      if (element.fill) element.fill.style.width = rounded + "%";
      if (element.value) element.value.textContent = String(rounded);
    }
  }
}