# Apex Coast — first playable

## Confirmed direction

Mike requested an engaging racing game for his son, realistic-looking graphics, real physics, and multiple vehicles that behave differently. Browser delivery through Arcade-o-Rade is already established.

## Implementation assumptions (open to revision)

Working name: **Apex Coast**. Original unbranded vehicles; scenic coastal circuit; time-trial championship (three laps) and unrestricted practice; no combat, purchases, ads, or accounts. Three vehicle classes: lightweight rear-drive GT, all-wheel-drive rally hatch, and heavier four-wheel-drive pickup. Keyboard, gamepad, and multitouch controls. Adjustable assists default on. Mike confirmed phone/tablet as the primary device and later identified Mario Kart as his son’s favorite control reference. Age is unspecified; no age is assumed.

## Core loop

Choose a vehicle and driving mode, learn the circuit in practice or start a three-lap time trial, pass sequential checkpoints, improve lap times, finish, see results and a medal, retry or change vehicles. Best times persist locally per vehicle/assist setting. Resetting to track invalidates the current lap; shortcuts do not award a valid lap.

## Physics and rendering

Three.js rendering and cannon-es rigid-body raycast vehicle simulation. Fixed 120 Hz steps; four independent suspension rays, chassis inertia, normal-load-limited lateral friction, driven wheels, brakes, aerodynamic drag, downforce, and speed-sensitive steering. Different masses, drivetrains, torque curves, wheelbases, suspension, and center of mass. Automatic gearbox. Grass reduces grip and increases rolling resistance. Chassis and guardrails collide.

This is a game-tuned simulation, not an engineering-validated reproduction of manufacturer vehicles, a full deformable tire model, or a commercial racing simulator equivalent. Vehicle names and figures are fictional.

## Visual and audio direction

Coastal afternoon, sunlit mountains, ocean, physically based vehicle materials, detailed original procedural car models, shadows, roadside vegetation and circuit furniture. Garage-style vehicle selection and restrained motorsport HUD. Procedural engine audio responds to RPM/load; tire scrub responds to slip; all sound user-initiated and mutable.

## First-version acceptance criteria

- Three selectable vehicles with demonstrably different acceleration and handling parameters.
- Vehicle motion emerges from rigid-body forces and suspension, not direct position animation.
- Responsive driving, braking/reverse, handbrake, camera switching, pause/resume, restart, and recovery.
- Countdown, ordered checkpoint/lap validation, finish screen, and local best-time persistence.
- Touch controls work with simultaneous steering and pedals; keyboard and standard gamepad supported.
- Live deployment works at its nested Pages URL with no required external runtime assets.
- Automated physics/race-state and browser start/drive/pause tests; manual graphical/input inspection.

## Performance targets and limitations

Primary target: phones and tablets, aiming for 30 FPS with adaptive resolution and low/balanced graphics. Desktop target 60 FPS on the local Apple M4. Actual phones/tablets still need device playtests. Shadows and pixel ratio selectable. Modern WebGL2 required; unsupported devices get a clear message rather than a blank page. Chromium desktop/mobile emulation is the initial tested matrix; Safari, Firefox, and physical controller coverage must be reported honestly.

## Deferred

AI opponents, multiplayer, licensed vehicle brands, damage/deformation, tuning shop, additional tracks, wheel/pedal hardware support, cloud saves, weather, and engineering validation. No claim these exist in this first playable.

## iPad touch update — December 2026

Mike requested stable iPad landscape framing and child-friendly, kart-inspired controls after an accidental zoom displaced the game. Touch play now defaults to Auto Go (toggleable and persisted), with large left/right steering arrows that support sliding the same thumb between directions, a brake/reverse pedal, and a drift/handbrake pedal. Manual gas remains available. Brake and handbrake take priority over throttle. Auto Go never applies to keyboard-only or connected-gamepad play, menus, countdowns, or paused simulation.

This is a control adaptation, not Mario Kart mechanics: no items, drift-charge boost, auto-steering, opponents, or licensed assets. Existing physics, circuit, assist categories and best times are unchanged; no record migration is needed. Rotation pauses driving and clears held touches. Safari visual viewport changes resize the game and UI together, gameplay suppresses touch zoom/pan gestures, and menus retain zoom and scrolling. Fullscreen is not required.

## After Dark

The upgraded circuit keeps the coastal layout and iPad input, but adds an original neon skyline and a physical launch ramp. The ramp and its collision body share dimensions and face geometry. Drift blends in with forward speed and releases quickly. Lap times on this revision are stored separately from the original circuit.

## Stunt garage

The garage now showcases three original, unbranded procedural models: GT Scortcher (low touring GT and rear wing), Baja Blaster (long-travel pickup, rally pods and tread blocks), and Green Twin Mill (low canopy and two exposed longitudinal engine assemblies). This is a real-time art pass using geometry and physically based materials, not scanned assets or licensed replicas. The course keeps the After Dark footprint.

The opening jump is joined by three optional jump lines: the new ramps occupy only one lane, leaving clear asphalt beside them. Wheel raycasts and rendering share the same deck geometry. Airborne pitch/roll damping helps drivers land without changing their direction or teleporting the car. Cyan pads temporarily amplify throttle on the road; lime pads improve tire grip. Both trigger automatically on a forward pass, expire in simulation time, and respawn after 13 seconds. The minimap marks pads and the dashboard identifies the active effect. New handling and pads warrant a separate stunt lap-time category; prior records remain in local storage.

Fixed-step physics stays at 120 Hz. Rendering interpolates between physics poses, throttle eases in but cuts immediately under braking, and the camera smooths its aim. Decorative tree and ridge mesh complexity is lower; contact shadows still avoid a separate scene render pass.

## Custom Garage

Each vehicle keeps its own body color, finish, side graphic, wheels, body kit and underglow. Street and Track parts change the vehicle silhouette, not the simulation; tire and suspension performance still depend on the vehicle. The garage has front, side and rear inspection angles. Reset affects only the selected car. Legacy saves import the old swatch on the previously selected car and keep the existing settings and records.

Cyan diamonds give Nitro, lime cubes give Grip, and amber triangles give Air Assist. A forward pass stores one pickup; it doesn't start the clock until the driver taps Power, presses X, or presses gamepad X / Square. A full slot leaves other pads untouched. A second item can be picked up while an effect runs but cannot activate until that effect ends. Air Assist increases airborne pitch and roll leveling without adding thrust or moving the car. Recovery clears the active and stored powers. Free Drive can start with a chosen item to practice. Time Trial always starts empty, and its bests use a new record category because item timing affects lap comparisons.

## Solstice Bay — open world preview

Garage → Open World loads a continuous island, not a lap mode. The same vehicle, bodywork, assists and suspension run on a separate heightfield. Explore freely or open the map to choose any delivery. The timer starts at pickup and ends inside the destination circle; choose roads or cut across the terrain. Recovery restarts an active contract at its pickup stage. Discovered places allow fast travel outside timed runs. Solstice Bay has its own local passport; no circuit record or vehicle migration. The compass is straight-line guidance, not a prescribed route. Major buildings have collision bodies; small props and vegetation are decorative.
