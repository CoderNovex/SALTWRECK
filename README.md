# SALTWRECK

*The ocean is gone. The giants remain.*

## Current milestone: Walking prototype

A lightweight, mobile-first 3D browser prototype built with Three.js.

### Controls

**Mobile**
- Left virtual joystick: move
- Drag the right side: look around
- RUN: sprint
- JUMP: jump
- Top-right button: switch first-person / third-person

**PC**
- WASD or arrow keys: move
- Click the game view, then move the mouse: look around
- Shift: sprint
- Space: jump
- Top-right button: switch camera perspective
- Press Escape to release mouse capture

### Project structure

- `index.html` — page and module entry point
- `style.css` — responsive HUD and touch controls
- `src/input-manager.js` — shared keyboard, mouse and touch input
- `src/player-controller.js` — movement, acceleration, jumping and simple obstacle collision
- `src/camera-controller.js` — first-person / third-person camera
- `src/main.js` — scene setup and game loop

### Run

The prototype uses JavaScript modules and loads Three.js from a CDN, so run it from a local web server or host it on GitHub Pages; opening the HTML directly as a `file://` URL may block module loading.

### Performance target

Designed as a low-poly test scene with capped pixel ratio and no real-time shadows. Actual performance depends on the phone or PC and browser.

This is an early movement foundation, not the finished game.