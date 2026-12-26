# Ultimate Billiards

Deploy: see DEPLOY.md.

Run: `cd site && python3 -m http.server`, then open http://localhost:8000. Needs internet for three.js (cdn.jsdelivr.net). No build step.

Test: `npm install`, then `node test/sim.mjs` (physics, rules, AI) and `node test/solve.mjs` (trick-shot solvability).

## Layout (site/js)
physics.js, rules.js, ai.js (no rendering dependencies); render.js, textures.js (3D); game.js (turns, modes); ui.js (menus);
online.js (lobby and match sync), backend.js (the only Firebase code);
data.js (cosmetics, rooms, challenges); save.js (progression and the storage adapter to replace for a backend); audio.js; main.js (input, loop).

## Differences from the brief
- Custom fixed-step (1 kHz) billiards solver instead of Rapier, to model slide-to-roll, draw/follow, english and throw directly.
- WebGL 2 only; no WebGPU path.
- All art and sound are generated in code: no GLTF models, photo textures, recorded audio or KTX2 compression. No level-of-detail meshes.
- Balls stay on the bed: no jump shots, masse or balls leaving the table.
- Balls and cue are not physically simulated as 3D bodies; the cue can pass over/through other balls visually.
- 8-ball and straight pool do not require calling shots; 9-ball has no push-out.
- Ball-in-hand on the break is limited to behind the head string.
- Online play is peer-authoritative (not cheat-proof). Cloud saves and the leaderboard live in Firestore; Cloud Storage for files is not used.

## Next milestones
1. Art pass: modelled table and furniture, scanned PBR textures (GLB + KTX2), baked room lighting.
2. Physics: elevated cue, jump/masse, cue-to-ball obstruction, tuning against real-table measurements.
3. Rules: called shots, push-out.
4. Server-side shot validation, email verification, friends and chat.
