# First-playable verification

## Test environment

Local Apple M4 Mac; Google Chrome using the Metal graphics backend. Chromium automated tests use desktop and mobile viewport/touch emulation. No physical phone, tablet, gamepad, or steering wheel was available to certify hardware compatibility. No claim of physical-device battery/thermal testing.

## Verified behavior

- Suspension settles on all four wheels for all three vehicles.
- Different vehicle masses/drivetrains produce different acceleration; braking slows each vehicle and deliberate held-brake input selects reverse.
- Countdown/garage braking cannot engage reverse.
- A collision barrier stops the chassis from crossing its geometry.
- Each car completes a valid three-lap circuit using a steering/throttle controller in the actual physics engine (no position teleportation).
- Ordered checkpoint state rejects reverse-driving/shortcut lap credit; recovery invalidates the current lap.
- Save parser tolerates corrupt data and filters invalid best-time values.
- Touch steering and throttle work simultaneously; releasing contacts clears input.
- Pause/resume, camera selection, recovery, vehicle selection, settings, and portrait/landscape layouts exercised in the browser.
- Screenshots actually inspected on desktop and mobile layouts; rendering errors fixed before release.

## Performance observations

On the M4 with Chrome/Metal, mobile-emulated portrait/landscape samples were approximately 55–75 FPS. This is an observation on desktop hardware, **not** a phone benchmark. Balanced mobile rendering caps device pixel ratio at 1 and shadow maps at 1024; sustained low frame rates reduce resolution, then disable shadows. Low graphics is available explicitly.

The physics engine uses a fixed 120 Hz step with bounded catch-up. The visuals are procedural: no large downloaded model or texture pack. Actual built sizes are recorded in the release verification.

## Known limitations / next playtest

- Actual iPhone/iPad/Android browser performance, thermal behavior, screen safe areas, and audio permissions need real-device playtests.
- Safari/Firefox and physical gamepads have not been certified.
- Cars and scenery are original procedural assets, not photoreal scans. Further art polish is expected.
- Tire/engine models are simplified and game-tuned, not engineering-validated.
- No AI opponents; this release is time trial plus Free Drive.
- Best times remain local to a browser, and clearing browser data removes them.

## Complete browser race

A hardware-accelerated Chrome run completed a full three-lap race through the normal input adapter using a virtual standard gamepad (steering and pedals, no position changes or race-state injection). The results screen showed **1:34.108 / 1:32.192 / 1:32.192**, awarded Bronze, and stored `vantage-assisted: 92.1916666666861` in the versioned save. No uncaught browser errors were recorded. Results rendering was screenshot-inspected. This verifies the gamepad input path, not a physical controller device.

## Build and automated suite

The production build is approximately **808 KB on disk** before notices, with its main JavaScript bundle **699 KB minified / 186 KB gzip**, CSS approximately 20 KB / 5 KB gzip, and bundled Latin fonts. This fits the initial 1 MB source-asset delivery budget; browsers fetch their supported font format, not both fallback formats. The large-chunk advisory is expected for the single Three.js + physics runtime, not an unmeasured asset download.

10 unit/integration tests and 12 browser scenarios passed locally. Two platform-specific scenarios intentionally skip the irrelevant project (keyboard case on mobile; multitouch case on desktop). The tests include the root studio deployment fixture and arcade integration.

GitHub's GPU-less runner initially timed out on two concurrent desktop rendering scenarios. CI now serializes browser sessions and uses a 960×540 desktop viewport; mobile touch coverage and all behavioral assertions remain unchanged. A full local run with the same software-rendering CI configuration passed, including all 12 browser scenarios in 46 seconds.

## iPad landscape / kart-inspired touch update — 2026-12-05

- Desktop-host iPad emulation: simultaneous steering + drift, slide-to-change steering direction, braking overriding Auto Go, cancellation/release, manual gas + steering, rapid taps, pinch gestures, orientation pause/resume, camera and recovery, saved preference and existing-best preservation.
- Landscape layout coverage: 1024×660, 1080×690, 1180×720, 1366×900, plus 844×390 short landscape and portrait rotation. Screenshots of the garage and driving view were actually viewed.
- Playwright WebKit 26.6 on macOS with an iPad device profile passed start/Auto Go, manual-gas toggle, pause/resume, portrait/landscape rotation, visible-canvas sizing, and settings with no page errors; its driving screenshot was viewed. Multitouch pinch and sliding-input automation uses Chromium CDP, not WebKit.
- Physical iPad Safari, browser-toolbar animation, OS gestures, safe-area cutouts, battery/thermal performance and the intended player's comfort remain device-playtest gaps. Emulation is not physical-device certification.
- No circuit, physics, record-key or save-version changes. The existing physics suite still exercises valid three-lap runs for all three vehicles.

## After Dark

- Physics tests: all three cars finish valid three-lap runs using steering/pedals; controlled ramp approaches verify airborne suspension and four-wheel landing. Additional checks cover progressive drift and preservation of both record categories.
- Chromium browser suite: 14 passed, six skipped by project/input scope. This includes iPad-landscape emulation, touch drift and brake priority, rotation, recovery, and camera changes. Default graphics visually inspected in Chromium.
- Real iPad Safari performance and a full race through the browser input adapter remain unverified.

## Custom Garage

- Local quality gate passed: 20 unit/integration tests and 18 Playwright scenarios; nine intentional project-scope skips. Desktop and phone Chromium verified per-car builds, reload and isolated reset. Short-landscape iPad emulation checked both the garage and the editor. Desktop keyboard testing collected, held and used the opening Nitro; iPad touch emulation used a Free Drive starter item and verified that recovery cleared it.
- Inspected actual showroom images for all three cars: Balanced desktop and portrait phone emulation, and Low short-landscape iPad emulation. The side view fits the GT without clipping on a portrait phone. Cars remain original stylized procedural models.
- A customized GT completed three valid browser laps using the standard gamepad input path with a virtual controller, an accelerated test clock and no movement or race-state injection. The pilot collected and activated Nitro, jumped and regained all four wheel contacts, reached Results, and saved a new personal best in the Custom Garage category. Results: **1:33.625 / 1:31.858 / 1:31.842**. No uncaught browser errors. The accelerated test is not an FPS benchmark or physical-controller test.
- Physical iPad and Android performance and Safari behavior for this revision are not certified.

### Solstice Bay preview

Desktop Chromium keyboard and emulated phone Auto Go completed Downtown Dash on the initial build, reaching Sol City with three sunstones. All three vehicle physics fixtures reached the destination on straight throttle. Check the map, pause, steering, saved times, and orientation on a physical iPad before shipping. Decorative objects are not all solid. No claim of physical-device performance.
