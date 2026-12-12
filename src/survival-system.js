export class SurvivalSystem {
  constructor() {
    this.health = 100;
    this.stamina = 100;
    this.hunger = 100;
    this.water = 100;
    this.temperature = 38;
    this.food = 2;
    this.drinks = 2;
    this.medkits = 1;
    this.regenWait = 0;
    this.uiTimer = 0;
    this.difficulty = "normal";
    this.effects = [];
    this.elements = {
      health: this.getBar("health"),
      stamina: this.getBar("stamina"),
      hunger: this.getBar("hunger"),
      water: this.getBar("water"),
      temperature: document.querySelector("#temperature-value"),
      food: document.querySelector("#food-count"),
      drinks: document.querySelector("#drink-count"),
      medkits: document.querySelector("#medkit-count"),
      message: document.querySelector("#survival-message"),
      effects: document.querySelector("#status-effects"),
      difficulty: document.querySelector("#difficulty-select")
    };
    if (this.elements.difficulty) {
      this.elements.difficulty.value = this.difficulty;
      this.elements.difficulty.addEventListener("change", () => this.setDifficulty(this.elements.difficulty.value));
    }
    this.render();
  }

  getBar(name) {
    return {
      fill: document.querySelector("#" + name + "-fill"),
      value: document.querySelector("#" + name + "-value")
    };
  }

  setDifficulty(level) {
    if (!["easy", "normal", "hard", "tornado"].includes(level)) return;
    this.difficulty = level;
    this.notify(level === "tornado" ? "TORNADO & DUSTY MODE ACTIVATED" : "Survival difficulty: " + level.toUpperCase());
    this.render();
  }

  update(dt, input) {
    const moving = Math.hypot(input.x, input.y) > 0.08;
    const sprinting = Boolean(input.sprint && moving && this.stamina > 0.5 && !input.crouch);
    const rates = {
      easy: { hunger: 0.015, water: 0.027, damage: 0.55 },
      normal: { hunger: 0.025, water: 0.045, damage: 1 },
      hard: { hunger: 0.04, water: 0.065, damage: 1.5 },
      tornado: { hunger: 0.04, water: 0.065, damage: 1.5 }
    }[this.difficulty];

    this.hunger = Math.max(0, this.hunger - rates.hunger * dt);
    this.water = Math.max(0, this.water - rates.water * dt);

    if (sprinting) {
      this.stamina = Math.max(0, this.stamina - 30 * dt);
      this.regenWait = 0.8;
    } else {
      this.regenWait = Math.max(0, this.regenWait - dt);
      if (this.regenWait === 0) {
        const heatPenalty = this.temperature >= 35 ? 0.65 : 1;
        this.stamina = Math.min(100, this.stamina + 22 * heatPenalty * dt);
      }
    }

    if (this.temperature >= 43 && this.water < 35) this.health = Math.max(0, this.health - 0.35 * rates.damage * dt);
    if (this.temperature <= 0) this.health = Math.max(0, this.health - 0.2 * rates.damage * dt);
    if (this.water <= 0) this.health = Math.max(0, this.health - 2.2 * rates.damage * dt);
    if (this.hunger <= 0) this.health = Math.max(0, this.health - 1.1 * rates.damage * dt);
    if (this.hunger > 25 && this.water > 25 && this.temperature < 43 && this.temperature > 0 && !sprinting) {
      this.health = Math.min(100, this.health + 0.12 * dt);
    }

    this.updateEffects();
    this.uiTimer += dt;
    if (this.uiTimer >= 0.15) {
      this.uiTimer = 0;
      this.render();
    }
    return { ...input, sprint: sprinting };
  }

  updateEffects() {
    const effects = [];
    if (this.hunger < 30) effects.push("STARVING");
    if (this.water < 30) effects.push("DEHYDRATED");
    if (this.temperature >= 43) effects.push("OVERHEATING");
    if (this.temperature <= 0) effects.push("FREEZING");
    if (this.stamina < 15) effects.push("EXHAUSTED");
    this.effects = effects;
  }

  setTemperature(value) {
    this.temperature = Math.round(value);
  }

  takeDamage(amount) {
    this.health = Math.max(0, this.health - Math.max(0, amount));
    this.render();
  }

  notify(message) {
    if (this.elements.message) {
      this.elements.message.textContent = message;
      this.elements.message.classList.add("visible");
      clearTimeout(this.messageTimer);
      this.messageTimer = setTimeout(() => this.elements.message.classList.remove("visible"), 1800);
    }
  }

  addItem(type, amount = 1) {
    if (type === "food") this.food += amount;
    if (type === "water") this.drinks += amount;
    if (type === "medkit") this.medkits += amount;
    this.render();
    this.notify(type === "food" ? "Food collected" : type === "water" ? "Clean water collected" : "Medkit collected");
  }

  consume(type) {
    if (type === "food") {
      if (this.food < 1) return this.notify("No food in your pack");
      if (this.hunger >= 98) return this.notify("You're not hungry");
      this.food--;
      this.hunger = Math.min(100, this.hunger + 38);
      this.notify("Food consumed");
    } else if (type === "water") {
      if (this.drinks < 1) return this.notify("No water in your pack");
      if (this.water >= 98) return this.notify("You're not thirsty");
      this.drinks--;
      this.water = Math.min(100, this.water + 42);
      this.notify("Water consumed");
    } else if (type === "medkit") {
      if (this.medkits < 1) return this.notify("No medkit in your pack");
      if (this.health >= 98) return this.notify("Health is already full");
      this.medkits--;
      this.health = Math.min(100, this.health + 45);
      this.notify("Medkit used");
    }
    this.render();
  }

  render() {
    for (const [name, value] of Object.entries({
      health: this.health, stamina: this.stamina, hunger: this.hunger, water: this.water
    })) {
      const rounded = Math.round(value);
      const element = this.elements[name];
      if (element?.fill) element.fill.style.width = rounded + "%";
      if (element?.value) element.value.textContent = String(rounded);
    }
    if (this.elements.temperature) this.elements.temperature.textContent = this.temperature + "°C";
    if (this.elements.food) this.elements.food.textContent = String(this.food);
    if (this.elements.drinks) this.elements.drinks.textContent = String(this.drinks);
    if (this.elements.medkits) this.elements.medkits.textContent = String(this.medkits);
    if (this.elements.effects) {
      this.elements.effects.textContent = this.effects.length ? this.effects.join(" · ") : "STATUS: STABLE";
      this.elements.effects.classList.toggle("danger", this.effects.length > 0);
    }
  }
}
