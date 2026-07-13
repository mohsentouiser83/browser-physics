# AAA Physics Sandbox Shooter Master Plan

## Product Direction

This project should pivot from a score-attack stunt game into a premium 2D physics sandbox built around weapon feel, ragdoll response, and open-ended experimentation.

The target experience is:

- no rounds
- no mission pressure
- no enemy threat
- no survival loop
- no forced progression
- strong physical interactivity
- memorable weapon feedback
- readable cinematic violence without visual clutter

The player should enter the sandbox, spawn stickmen, spawn weapons, arrange scenarios, and keep shooting because the interaction loop feels excellent.

## Current Build Assessment

The existing foundation is useful, but the shipped direction does not match the brief yet.

### What is already valuable

- React + Vite + Zustand + Matter.js is a viable browser stack for this target.
- `src/physics/hooks/useSandboxPhysics.ts` already centralizes simulation and interaction.
- `src/store/scene-store.ts` already supports scene objects, constraints, gravity, reset behavior, and sandbox-style mutations.
- `src/physics/components/PhysicsViewport.tsx` already has a polished presentation shell.
- Tooling for environmental sandbox effects already exists and can remain secondary systems.

### What currently conflicts with the brief

- `src/physics/components/PhysicsViewport.tsx` is built around level flow, timers, retries, and “level clear” states.
- `src/store/game-store.ts` is structured around timed matches and leaderboard progression instead of a persistent sandbox session.
- `src/game/weapons.ts` defines novelty weapons instead of grounded firearm archetypes.
- The UI messaging explicitly avoids realistic injury feedback, which is opposite the requested tone.
- The current product framing is “stunt showdown,” not “physics sandbox shooter.”

## Required Vision Shift

The game should be reorganized around four pillars:

1. Weapon feel
2. Character physics
3. Sandbox freedom
4. Performance and clarity

If a feature does not strengthen one of those pillars, it should not be in the critical path.

## Target Gameplay Loop

The player loop should be:

1. Spawn stickmen
2. Spawn or pick a weapon
3. Position targets and props
4. Shoot
5. Watch physical reaction, damage, blood, and aftermath
6. Reset or escalate the scenario
7. Repeat immediately

There should be no friction between deciding to experiment and being able to experiment.

## MVP Definition

The first publishable MVP for CrazyGames should include only the systems needed to make the sandbox compelling:

- one sandbox map
- fixed 2D side-view camera
- 3 high-quality firearms
- stickman ragdolls with readable anatomy
- per-limb damage
- limb detachment for justified heavy hits
- visible projectiles
- blood spray, drops, pooling splatter, and tapering bleed
- drag, throw, and spawn interactions
- weapon spawn and pickup
- reset world and clear world
- minimal polished HUD
- score readout for hit satisfaction only
- stable desktop performance

Everything else is secondary.

## Recommended Weapon Set

Start with three weapons, not five.

### Phase 1 weapons

- `colt_1911`
- `pump_shotgun`
- `sniper_rifle`

### Why these three

- pistol establishes baseline handling, cadence, and precision
- shotgun proves high-impact physics, spread, and gore response
- sniper proves cinematic headshots, camera effects, and heavy impulse

### Phase 2 weapons

- `smg_9mm`
- `ak_pattern_rifle`

## Core System Breakdown

### 1. Sandbox Session Layer

Replace level progression with a persistent sandbox session model.

Responsibilities:

- active sandbox state
- selected weapon
- selected spawn item
- score tally
- pause/settings state
- reset and clear flows

Current impact:

- `src/store/game-store.ts` should be replaced or heavily simplified.
- `src/game/levels.ts` should be removed from the main experience path.
- `src/physics/components/PhysicsViewport.tsx` should become a sandbox HUD instead of a challenge screen.

### 2. Weapon Framework

Weapons need a more physical data model than the current arcade definitions.

Recommended weapon data:

- display name
- firearm class
- fire mode
- rounds per minute
- muzzle velocity
- base damage
- impulse force
- spread profile
- recoil profile
- range falloff
- shell ejection behavior
- muzzle flash style
- smoke style
- audio layers
- reload timing
- carried mass

Each shot should produce:

- muzzle flash
- projectile
- recoil animation
- shell ejection
- smoke
- shot sound
- camera impulse
- hit reaction if collision occurs

Current impact:

- `src/game/weapons.ts` should be rewritten.
- `src/game/game-types.ts` should be expanded to support a grounded weapon schema.
- `src/audio/audio-manager.ts` will need firearm-oriented sound events.

### 3. Projectile and Hit Model

The brief calls for visible projectiles with no penetration and no ricochet.

MVP behavior:

- projectile spawned from muzzle
- projectile travels visibly
- first valid collision resolves hit
- projectile dies on body entry
- impact force applied at contact point
- hit data tagged by body part

Implementation note:

The current trace-based shot handling should move toward fast projectile simulation with short-lived rendered bullet entities. Full ballistic simulation is unnecessary for MVP, but visual travel is mandatory.

### 4. Stickman and Ragdoll Architecture

This is the highest-risk, highest-value system in the game.

Stickmen should be built from named rigid bodies:

- head
- torso
- pelvis
- upper arm L/R
- forearm L/R
- thigh L/R
- shin L/R

Constraints should define:

- shoulder joints
- elbow joints
- hip joints
- knee joints
- neck joint
- spine or torso linkage

Each part needs:

- local hp
- mass
- damage multiplier
- detach threshold
- blood emit rules

Current impact:

- `src/physics/hooks/useSandboxPhysics.ts` should become the owner of a dedicated humanoid rig builder instead of a generic dummy abstraction.
- `src/store/scene-store.ts` should keep scene persistence, but body-part runtime state should be separated from static object descriptors where possible.

### 5. Damage and Dismemberment

Detachment should be deterministic enough to feel earned.

Recommended rules:

- head detaches only from high damage or sniper headshots
- forearms detach more easily than upper arms
- legs detach from shotgun close hits or heavy rifle damage
- multiple weak hits should injure before detaching

Damage should combine:

- weapon base damage
- body-part multiplier
- impact impulse contribution
- distance modifier where appropriate

### 6. Blood and Aftermath

Blood should be satisfying, directional, and readable.

MVP blood systems:

- impact burst
- directional spray
- drip emitter from injured limb
- floor splatter decals
- bleed decay over time

Rules:

- shotgun creates wider spread
- sniper headshots create strongest burst
- bleeding slows naturally
- effects cap is required for performance

### 7. Cinematic Headshot Feedback

This is a signature moment and should be handcrafted.

Trigger on validated headshot:

- 120ms hit pause
- temporary slow motion for roughly 500ms
- camera zoom-in pulse
- harder screen shake
- stronger blood burst
- distinctive audio accent

This should be rare, consistent, and highly legible.

### 8. Sandbox Tools

Only keep tools that support the core fantasy.

Primary tools:

- grab
- spawn stickman
- spawn weapon
- gun fire
- reset world
- clear world

Secondary tools for later:

- pin
- rope
- explosive prop

Deprioritize from the critical path:

- tornado
- black hole
- meteor
- novelty sandbox powers

They dilute the firearm-focused identity.

### 9. User Interface

The HUD should feel professional and quiet.

Must-have UI:

- weapon strip
- spawn panel
- stickman spawn
- weapon spawn
- reset world
- clear world
- pause
- settings
- score
- FPS debug toggle

UI should stop advertising levels, retries, combos, and arcade objectives.

### 10. Environment

The map should stay minimal:

- flat ground
- side boundaries
- subtle backdrop
- one clean lighting direction

The scene should frame impact clearly and never compete with blood, muzzle flashes, or ragdoll silhouettes.

## Architecture Recommendation

Split the game into explicit feature layers.

### Recommended module structure

- `src/game/`
  - session state
  - weapon definitions
  - scoring
  - sandbox rules
- `src/physics/`
  - world setup
  - humanoid rigs
  - projectile simulation
  - hit resolution
  - detachment logic
- `src/effects/`
  - blood
  - muzzle flash
  - shell ejection
  - smoke
  - cinematic feedback
- `src/features/sandbox/`
  - page shell
  - HUD
  - spawn panels
  - settings

## Production Roadmap

### Milestone 1: Sandbox Reframe

Goal: remove the current level-game framing and establish the correct play loop.

Tasks:

- replace timed match flow with sandbox session flow
- remove challenge overlays and level progression from the main screen
- redesign the HUD around sandbox controls
- rename current novelty copy and labels to grounded shooter language

Exit criteria:

- player can enter the sandbox and interact indefinitely
- no timer or win/fail screen interrupts play

### Milestone 2: Weapon Feel Vertical Slice

Goal: ship one excellent pistol.

Tasks:

- rewrite weapon schema
- implement muzzle flash, recoil, smoke, shell ejection, visible bullet
- add firearm audio layering
- tune hit impulses and cadence

Exit criteria:

- pistol alone feels strong enough to support repeated play

### Milestone 3: Ragdoll and Limb Damage

Goal: make shooting bodies satisfying.

Tasks:

- build humanoid rig generator
- implement per-limb damage
- tune impact reactions by body part
- add deterministic detachment thresholds

Exit criteria:

- torso, arm, leg, and head hits all feel meaningfully different

### Milestone 4: Blood and Cinematics

Goal: create the memorable payoff layer.

Tasks:

- add blood bursts, spray, drips, and floor splatter
- add headshot slow motion and camera zoom
- tune screen shake, hit pause, and audio accents

Exit criteria:

- headshots feel special and instantly readable

### Milestone 5: Content Expansion and Optimization

Goal: broaden the sandbox without losing quality.

Tasks:

- add shotgun and sniper
- add spawn menu categories
- add optimization caps for particles, decals, and sleeping bodies
- tune desktop performance for long sessions

Exit criteria:

- sustained sandbox sessions remain stable and responsive

## CrazyGames Readiness Criteria

Before publishing, the game should meet this bar:

- loads quickly on desktop browser
- readable in one glance
- compelling within first 15 seconds
- no confusing objective friction
- stable frame pacing during chaos
- strong audio and impact identity
- visually distinct from generic stickman prototypes

## Immediate Implementation Priorities

The next coding pass should focus only on these items:

1. Convert the app from level mode to sandbox mode.
2. Replace novelty weapon definitions with grounded firearms.
3. Simplify the HUD to weapon, spawn, reset, clear, score, and settings.
4. Remove messaging that blocks realistic hit feedback direction.
5. Preserve the current physics shell, then rebuild weapon feel on top of it.

## Recommended File Targets For The Next Pass

- `src/physics/components/PhysicsViewport.tsx`
- `src/store/game-store.ts`
- `src/game/weapons.ts`
- `src/game/game-types.ts`
- `src/features/toolbar/components/Toolbar.tsx`
- `src/app/styles.css`

After that, the next highest-value file is:

- `src/physics/hooks/useSandboxPhysics.ts`

That file likely becomes the main implementation surface for projectile, ragdoll, damage, and cinematic hit work.
