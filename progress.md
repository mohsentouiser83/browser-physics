Original prompt: change icon of meteor , ballon; change ui of ballon make bigger; the smoke of black hole show infinite never finish; when user change Gravity all shape broken fix that; make more effect for tomado , black hole; if bomb explode object should broken to small pice do it same for black hole

- Inspected toolbar, tool renderers, scene store, and physics loop.
- Fixed the gravity-reset path by keeping the Matter engine alive when the gravity slider changes.
- Added smaller destruction fragments for bomb blasts and black-hole devours.
- Increased balloon size/lift and switched the toolbar to dedicated meteor/balloon icons.
- Extended tornado and black-hole visuals with stronger layered effects and persistent black-hole haze.
- Validation is currently blocked because direct `pnpm` checks trigger dependency repair, and network is disabled in this session. `node_modules/.bin` is unavailable, so I could only do a manual source pass after the edits.
- Centralized shared force-response helpers so wind, lift, explosion, and gravity tools all respond to mass, inertia, drag, and distance with the same rules.
- Replaced random camera jitter with a damped shake response so big impacts feel weighted instead of robotic.
- Added an in-app Realism First panel that states the simulation contract and target behavior for tornado, meteor, black hole, and balloon tools.

2026-07-13 cleanup/stabilization pass:
- Removed old prototype systems from the runtime: bombs, balloons, tornadoes, meteors, black holes, fans, magnets, lasers, hammer/material/freeze/constraint tools, old fragments, old level spawns, and their standalone implementation files.
- Stopped syncing Matter body transforms into the React scene store every animation frame. Physics motion now stays in Matter refs/canvas; React state only changes for structural UI/game events.
- Removed the hard-coded fixed weapon drawing path that created the duplicate static weapon.
- Reworked firearm shooting so projectiles spawn from the selected/nearest physical weapon body's barrel and follow that body's current rotation, with recoil, muzzle flash, smoke, shell ejection, hit force, damage, blood, and scoring.
- Validation completed: `pnpm build`, `pnpm exec tsc --noEmit`, and `pnpm lint` pass.
- Playwright gameplay smoke test is blocked in this environment because the Playwright package has no installed Chromium binary. Attempted to run the required web-game client via the bundled runtime; it failed at browser launch, and the browser install command hung without output.
- Fixed firearm usability: added visible Grab/Fire mode buttons, disabled object dragging while firing, and now each shot aims the physical weapon at the clicked target point before spawning the bullet from the barrel.
- Reworked post-sidebar sandbox controls: no interaction modes remain; drag any body to move it, click a weapon to select it, click the sandbox with a selected weapon to fire, and right-click/Space also fire. The bottom item drawer now closes with X, outside click, Escape, or successful drag/drop spawn.
