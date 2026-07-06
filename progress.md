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
