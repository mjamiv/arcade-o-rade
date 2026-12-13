# Apex Coast

**Three machines. One coastal circuit. Find your drive.**

A mobile-first 3D racer built for phones, tablets, and desktop browsers. **Version 0.1.0 — alpha.**

[Play Apex Coast](https://mjamiv.github.io/arcade-o-rade/games/apex-coast/) · [Design](DESIGN.md) · [Asset register](ASSETS.md) · [Playtest evidence](PLAYTEST.md)

## Play

Choose the Vantage GT (rear-wheel drive), Rally RS (all-wheel drive), or Summit X pickup (four-wheel drive). Pick a paint color, then race three laps against the clock or explore in Free Drive. Best laps save on this browser, separately by car and assist mode. The 1.39 km circuit has 16 ordered gates; recovering invalidates the current lap.

Phones/tablets: hold the left/right steering buttons and GAS together. BRAKE slows the car; keep holding at a stop to reverse. CAM cycles chase, hood, and wide views. The circular-arrow button recovers to the last checkpoint. Both portrait and landscape work; landscape offers a wider view. Settings include assists, volume, graphics, and speed units.

Desktop: WASD/arrows drive; Space handbrakes; C changes camera; R recovers; Escape/P pauses; M mutes; F requests fullscreen. A standard gamepad uses left stick, RT/LT, A handbrake, B recovery, Y camera, and Start pause. Physical controller compatibility is not yet device-verified.

## Simulation, honestly described

The vehicles use cannon-es rigid-body dynamics and four raycast suspension wheels, not scripted position animation. They have different masses, torque/gearing, suspension, steering, drivetrains, braking forces, drag, and grip. Tires interact with road/grass; guardrails and terrain have collision geometry. Driving assists smooth steering and reduce power during excessive lateral slip. An automatic transmission handles gears.

These are fictional, game-tuned vehicles. This is **not** an engineering-validated manufacturer simulator: no Pacejka tire model, thermal simulation, deformable damage, or exact drivetrain compliance. Power figures are fictional design specifications, not measured dyno results. Graphics are original procedural 3D assets with physical materials and lighting, not photogrammetry or licensed real-car scans.

## Develop

From the repository root:

```sh
npm ci
npm run dev --workspace=@arcade-o-rade/apex-coast
npm run check
```

Root build and preview reproduce the real Pages path. `?debug` adds a read-only `window.apexTelemetry()` function for test instrumentation; it does not grant state mutation or cheats.

## Architecture

- `physics.ts` / `vehicles.ts`: fixed-step 120 Hz vehicle simulation and tuning.
- `track.ts` / `terrain.ts` / `world.ts`: track geometry, terrain, scenery, lighting.
- `car-model.ts`: original procedural vehicle models, merged by material to limit draw calls.
- `race.ts`: ordered checkpoint validation, lap timing, and race completion.
- `input.ts`: simultaneous touch, keyboard, and standard gamepad inputs.
- `audio.ts`: synthesized engine and tire sounds; initiated only by a user action.
- `save.ts`: versioned, validated, failure-tolerant browser storage.
- `main.ts`: state transitions, cameras, HUD, garage, settings, and adaptive rendering.

## Release boundaries

No accounts, network gameplay, analytics, purchases, downloaded car models, or runtime CDN dependencies. Saves do not sync between devices. WebGL 2 is required. Mobile emulation is not a substitute for testing the actual phone/tablet; use Low graphics if needed. AI opponents, additional tracks, licensed vehicles, and physical steering-wheel support are future scope, not shipped features.

## iPad quick start

Open the game in Safari, rotate to landscape, then tap **Drive the Coast**. **Auto Go** is on by default: hold or slide across the left arrows to steer. Hold **BRAKE** to slow down (keep holding at a stop to reverse). Hold **DRIFT** while steering for a handbrake turn. Tap **AUTO GO** off if you prefer to hold **GAS** yourself. ↻ returns the car to the road, and Ⅱ pauses. Rotation pauses the drive automatically.

The controls are kart-inspired; there are no item attacks or drift boosts. Device/browser zoom already applied before loading may need resetting once. The game does not require fullscreen or Home Screen installation.

**Night Duel:** Select a challenger in the garage, then beat its fixed pace over one clean lap. The hologram is non-contact; its dot on the map matches its paint. The HUD shows the distance to the rival, with timed splits every four gates. A recovery still lets you finish, but not win. Duel records do not replace Time Trial records.

### Solstice Bay

Choose Open World in the garage. Drive with WASD or arrows, Space to drift, X for nitro, C for camera and R to recover. Press Escape to pause or select MAP. Tap a numbered spot to pin it or a job to begin a pickup. Drive through yellow rings to collect sunstones. Hold a slide to build a drift chain and refill boost. Tap GO next to a discovered place to travel there outside an active delivery. Screens with touch controls also have Auto Go in the map. Browser-local only.
