export class InputManager {
  constructor({ canvas, moveZone, stick, lookZone, jumpButton, sprintButton }) {
    this.canvas = canvas;
    this.moveZone = moveZone;
    this.stick = stick;
    this.lookZone = lookZone;
    this.keys = new Set();
    this.move = { x: 0, y: 0 };
    this.look = { x: 0, y: 0 };
    this.jumpPressed = false;
    this.sprinting = false;
    this.lookPointer = null;
    this.lastLook = null;
    this.joystickPointer = null;
    this.sensitivity = 0.0025;
    this.bindKeyboard();
    this.bindMouse();
    this.bindTouch();
    jumpButton?.addEventListener("pointerdown", e => { e.preventDefault(); this.jumpPressed = true; });
    jumpButton?.addEventListener("pointerup", () => { this.jumpPressed = false; });
    jumpButton?.addEventListener("pointercancel", () => { this.jumpPressed = false; });
    sprintButton?.addEventListener("pointerdown", e => { e.preventDefault(); this.sprinting = true; });
    for (const type of ["pointerup", "pointercancel", "pointerleave"]) {
      sprintButton?.addEventListener(type, () => { this.sprinting = false; });
    }
  }

  bindKeyboard() {
    window.addEventListener("keydown", e => {
      if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) e.preventDefault();
      this.keys.add(e.code);
      if (e.code === "Space") this.jumpPressed = true;
      if (e.code === "ShiftLeft" || e.code === "ShiftRight") this.sprinting = true;
    });
    window.addEventListener("keyup", e => {
      this.keys.delete(e.code);
      if (e.code === "Space") this.jumpPressed = false;
      if (e.code === "ShiftLeft" || e.code === "ShiftRight") this.sprinting = false;
    });
    window.addEventListener("blur", () => {
      this.keys.clear(); this.jumpPressed = false; this.sprinting = false;
    });
  }

  bindMouse() {
    this.canvas.addEventListener("click", () => {
      if (window.matchMedia("(pointer:fine)").matches && document.pointerLockElement !== this.canvas) {
        this.canvas.requestPointerLock?.();
      }
    });
    window.addEventListener("mousemove", e => {
      if (document.pointerLockElement === this.canvas) {
        this.look.x += e.movementX * this.sensitivity;
        this.look.y += e.movementY * this.sensitivity;
      }
    });
    document.addEventListener("pointerlockchange", () => {
      if (document.pointerLockElement !== this.canvas) this.lookPointer = null;
    });
  }

  bindTouch() {
    this.moveZone?.addEventListener("pointerdown", e => {
      e.preventDefault(); this.joystickPointer = e.pointerId;
      this.moveZone.setPointerCapture(e.pointerId); this.updateStick(e);
    });
    this.moveZone?.addEventListener("pointermove", e => {
      if (e.pointerId === this.joystickPointer) this.updateStick(e);
    });
    const releaseStick = e => {
      if (e.pointerId !== this.joystickPointer) return;
      this.joystickPointer = null; this.move.x = 0; this.move.y = 0;
      this.stick.style.transform = "translate(0px, 0px)";
    };
    this.moveZone?.addEventListener("pointerup", releaseStick);
    this.moveZone?.addEventListener("pointercancel", releaseStick);

    this.lookZone?.addEventListener("pointerdown", e => {
      if (e.pointerType === "mouse") return;
      e.preventDefault(); this.lookPointer = e.pointerId;
      this.lastLook = { x: e.clientX, y: e.clientY };
      this.lookZone.setPointerCapture(e.pointerId);
    });
    this.lookZone?.addEventListener("pointermove", e => {
      if (e.pointerId !== this.lookPointer || !this.lastLook) return;
      const dx = e.clientX - this.lastLook.x;
      const dy = e.clientY - this.lastLook.y;
      this.look.x += dx * 0.006;
      this.look.y += dy * 0.006;
      this.lastLook = { x: e.clientX, y: e.clientY };
    });
    const releaseLook = e => {
      if (e.pointerId === this.lookPointer) { this.lookPointer = null; this.lastLook = null; }
    };
    this.lookZone?.addEventListener("pointerup", releaseLook);
    this.lookZone?.addEventListener("pointercancel", releaseLook);
  }

  updateStick(e) {
    const rect = this.moveZone.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const max = rect.width * 0.34;
    let dx = e.clientX - cx, dy = e.clientY - cy;
    const length = Math.hypot(dx, dy);
    if (length > max) { dx = dx / length * max; dy = dy / length * max; }
    this.move.x = dx / max;
    this.move.y = -dy / max;
    this.stick.style.transform = `translate(${dx}px, ${dy}px)`;
  }

  consumeLook() {
    const result = { ...this.look };
    this.look.x = 0; this.look.y = 0;
    return result;
  }

  getState() {
    let x = this.move.x, y = this.move.y;
    if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) x -= 1;
    if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) x += 1;
    if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) y += 1;
    if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) y -= 1;
    const length = Math.hypot(x, y);
    if (length > 1) { x /= length; y /= length; }
    return { x, y, jump: this.jumpPressed, sprint: this.sprinting };
  }
}