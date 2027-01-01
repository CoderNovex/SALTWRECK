# SALTWRECK

*The ocean is gone. The giants remain.*

## Current milestone: Walking, survival and World Editor

A lightweight, mobile-first 3D browser prototype built with Three.js.

### Controls

**Mobile**
- Left virtual joystick: move
- Drag the right side: look around
- Hold RUN: sprint while stamina is available
- JUMP: jump
- Top-right button: switch first-person / third-person

**PC**
- WASD or arrow keys: move
- Click the game view, then move the mouse: look around
- Hold Shift: sprint while stamina is available
- Space: jump
- Top-right button: switch camera perspective
- Press Escape to release mouse capture

### World Editor

Choose **EDITOR MODE** from the title screen to open the spectator builder.

- Spectator camera: WASD / arrow keys to move, Q/E to descend or rise; drag the scene to look around.
- Mobile: use the on-screen direction and UP/DOWN controls.
- Choose land plates, rocks, cactus, scrub, mesas, wrecks or a river from the asset list.
- Place objects in front of the camera; tap placed objects to select them, then tap open ground to move them.
- Rotate, resize, duplicate and delete the selected object.
- River tool: add several points by tapping the ground, then choose FINISH RIVER.
- SAVE MAP and LOAD MAP store the editor layout in this browser on this device.

Editor layouts are currently stored locally in the browser and are not yet exported or synchronized between devices.

### Survival HUD

- Health: slowly recovers when hunger and water are healthy; falls when either reaches zero.
- Stamina: drains while sprinting and regenerates after a short recovery delay.
- Hunger: gradually decreases over time.
- Water: gradually decreases over time.

The four status bars update during gameplay. Resource consumption and health damage are prototype tuning values and will be balanced during testing. Food and drink interactions are planned for a later milestone.

### Project structure

- `index.html` — page and HUD
- `style.css` — responsive HUD and touch controls
- `src/input-manager.js` — shared keyboard, mouse and touch input
- `src/player-controller.js` — movement, acceleration, jumping and simple obstacle collision
- `src/camera-controller.js` — first-person / third-person camera
- `src/survival-system.js` — health, stamina, hunger, water and HUD updates
- `src/main.js` — scene setup and game loop

### Run

The prototype uses JavaScript modules and loads Three.js from a CDN, so run it from a local web server or host it on GitHub Pages; opening the HTML directly as a `file://` URL may block module loading.

### Performance target

Designed as a low-poly test scene with capped pixel ratio and no real-time shadows. Actual performance depends on the phone or PC and browser.

This is an early movement and survival foundation, not the finished game.