# ASTRAL Quality Roadmap

Last reviewed: 2026-11-29

## Run notes (2026-11-28, runtime error follow-up)
- Replaced direct localStorage reads/writes with guarded storage access to avoid storage permission/security exceptions breaking initialization or save operations.
- Reset double-tap timing history on shared input reset so a focus-loss or panel transition cannot leave stale tap timestamps.
- Reworked hold controls (slow/bomb/directional pad) to Pointer Events with a pressed-state guard, preventing touch plus synthetic mouse event duplicate activation. Keyboard equivalents remain handled by the global WASD/arrows, Shift and Space bindings (not the button-specific handlers).
- Pointer cancellation now fully resets the gameplay input state rather than leaving partial multi-touch bookkeeping.
- Boss HP HUD is refreshed only when shot damage changes the HP value, avoiding unnecessary per-frame DOM updates while keeping the health bar accurate.
- P-key/Escape pause toggle ignores key-repeat to avoid accidental pause toggling while held.
- Removed touchstart + synthesized-mousedown dual handling for hold controls: Pointer Events now fire one guarded activation per press, preventing duplicate bomb consumption on touch browsers. Existing keyboard controls are handled globally.
- Latest Vercel production deployment (commit `12395cc`, reviewed 2026-11-29) is READY; actual build logs show `npm install`, TypeScript (`tsc --noEmit`), and Vite build completed. `npm audit` reported 0 vulnerabilities.
- Vercel's latest logs no longer emit the `Unknown env config cache-dir` warning after the `09c0330` environment cleanup.
- The `esbuild` install-script warning is resolved by the current package configuration allowing its install script (`allowScripts.esbuild: true`); latest logs no longer show that warning.
- This run re-audited source but did not change gameplay code. No browser/device runner was available, so gameplay and touch behavior remain unverified.

## Verified source/build items
- [x] Gesture instructions are reachable from title and pause screens (source audit).
- [x] Gesture guide return paths route back to title or pause overlay (source audit).
- [x] Pause-to-home path clears pause overlay, gameplay HUD and touch-play state (source audit).
- [x] Barrier duration and cooldown decrement during gameplay (source audit; previously fixed).
- [x] Pointer movement respects drag movement setting (source audit; previously fixed).
- [x] Pointer cancellation removes cancelled IDs from both pointer collections and clears tap suppression/movement when no pointer remains (source audit; 2026-11-27).
- [x] Window blur and document hidden now call shared `resetInput()` to clear stale pointer IDs, tap history state flags, keyboard keys, directional input and slow mode (source audit; 2026-11-28).
- [x] Latest production deployment `12395cc` passed TypeScript + Vite build and deployed READY (Vercel log; 2026-11-29).

## Not verified without browser/device gameplay
- [ ] Touch: primary drag movement, shield double-tap, secondary-finger double-tap weapon mode while moving, pointercancel recovery on iOS/Android.
- [ ] Keyboard controls, pause/resume, restart, and home navigation in real browser.
- [ ] Complete six-stage clear and all three boss phases; collision and difficulty balance.
- [ ] Small-screen/landscape and desktop responsive behavior, accessibility focus and contrast.
- [ ] Economy: crystal persistence, shop purchase accounting, gacha results, stage/retry reward edge cases.
- [ ] FPS/performance and audio on actual devices.

## Run notes (2026-11-28)\n- Focus-loss input-state leak fixed: blur/visibility loss clears all tracked pointers and gesture state. This addresses a reproducible source-level risk where stale pointer IDs could make the next touch appear multi-touch.\n- No automated test suite exists in package scripts. Build pending on deployment.\n\n## Next priorities
1. Run browser-based interaction tests (including multi-touch) if a browser runner becomes available; otherwise require hands-on mobile check.
2. Add deterministic unit tests for pure game helpers and progression/economy logic if code can be safely modularized.
3. Audit gameplay loop: timing cadence, collisions, progression/retry/economy invariants; avoid broad refactors until automated tests exist.
4. Review keyboard focus, menu transitions and viewport edge cases.

## Validation policy
- A source audit is not runtime verification.
- Typecheck/build success does not prove gameplay, touch gestures, browser rendering or balancing.
- Do not mark release-ready until the critical hands-on tests above are completed or reliable automated coverage is available.


## Run notes (2026-12-01, source-level gameplay audit)
- Retrieved the current recursive Git tree and reviewed the live `src/game.js` gameplay loop plus `src/engine/collision.ts`, `GameClock.ts`, and `BulletPool.ts`.
- The legacy live loop uses dynamically growing `enemyBullets` and `bullets` arrays. Boss phase 3 adds recurring radial/aimed bursts and a triple radial burst; no explicit enemy projectile ceiling is present in the live loop. This is a performance-risk candidate under extended play, but a safe cap/cleanup change needs focused testing because truncating active bullets can alter patterns and hit behavior. No gameplay code changed this run.
- Confirmed the current production deployment is commit `8f370505106f42c4c9633d832d3110767c8c1173`, state READY. Actual build logs show the injected `cache-dir` warning and the `esbuild install-scripts` warning are absent; TypeScript and Vite build completed, `found 0 vulnerabilities`, and deployment completed.
- Automated gameplay/browser tests remain absent. This run was source inspection and build-log verification only, not real device gameplay.

## Updated next priorities (2026-12-01)
1. Add repeatable test coverage for pure engine helpers (`circleHit`, `clamp`, `GameClock`, `BulletPool`) without pulling in browser gameplay dependencies.
2. Investigate projectile lifetime/count limits in the live legacy loop; instrument or reproduce before introducing a conservative cap.
3. Hands-on mobile test gesture behavior, stage transitions, and restart/home/pause routes.


## Run notes (2026-12-02, engine helper review)
- Re-read the current main branch tree, roadmap, package scripts, live `src/game.js`, and the isolated engine helpers (`collision.ts`, `GameClock.ts`, `BulletPool.ts`). Main was at `313bee7` before this note.
- `circleHit` uses squared distance and inclusive contact; `clamp` rejects inverted bounds. These are straightforward and currently have no automated tests.
- `GameClock` caps frame delta at 50 ms and catch-up to 3 fixed steps; when saturated it discards excess accumulated time. This is an anti-spiral tradeoff, but gameplay time can slow during sustained stalls and needs a focused test.
- `BulletPool` returns null at capacity, but the legacy live gameplay loop does not use it. Do not treat pool limits as a live-game projectile cap.
- No gameplay source was changed this run: adding tests safely requires a runner compatible with the repo's current TypeScript setup, and there is no test runner or browser/device harness configured. Avoid introducing a dependency without validating runtime compatibility.
- GitHub source audit only; no local install, typecheck, Vite build, browser test, or device test was run. Production deployment status not rechecked this run.

## Updated next priorities (2026-12-02)
1. Add a minimal repeatable test runner for engine helpers after confirming the supported Node runtime; cover collision boundaries, clamp bounds, clock catch-up/stop-start, and pool capacity/release behavior.
2. Investigate live legacy projectile cleanup/count behavior and measure/reproduce before adding a cap or pooling.
3. Hands-on mobile check gestures, stage transitions, restart/home/pause, responsiveness, FPS and audio.

## Run notes (2026-12-03, BulletPool ownership guard)
- Latest main was `2c191eb` before this run; recent history contained only prior roadmap/audit commits.
- Found a concrete accounting flaw in `src/engine/BulletPool.ts`: `release()` accepted any active `Bullet` object, including one not created by this pool. Releasing a foreign active bullet could decrement this pool's active count without releasing one of its own entries, making `count` inconsistent with the actual active pool objects.
- Added a `WeakSet` of pool-owned bullet objects. `release()` now ignores foreign objects and already-released objects; valid pool releases decrement the count exactly once. Membership checks remain O(1).
- Source commit: `13883db24b13f5767d81194a5c600616610ed34a`.
- Validation this run: source and change reviewed through GitHub. No local dependency install, TypeScript check, unit test, Vite build, browser session, or device session was available, so runtime correctness and production deployment are not claimed.
- Scope note: `BulletPool` remains unused by the legacy live `src/game.js` projectile arrays. This fix protects the helper's accounting but does not cap or pool live gameplay bullets.

## Updated next priorities (2026-12-03)
1. Establish a test strategy compatible with the repository's Node runtime, then cover `BulletPool` ownership, capacity, double release and clear/reuse.
2. Add deterministic tests for `circleHit`, `clamp` and `GameClock` pause/start/catch-up semantics.
3. Investigate live legacy projectile lifetime/count behavior separately; do not imply the helper fix changes gameplay performance.
4. Hands-on mobile validation remains required for gestures, stage flow, responsiveness, FPS and audio.


## Run notes (2026-12-04, live gameplay/input audit)
- Inspected latest main `a996ade`, recent commit diff, `package.json`, `tsconfig.json`, full `src/game.js`, and `src/engine/BulletPool.ts`.
- Confirmed the previous BulletPool ownership guard is present on main, but this helper is not connected to the live gameplay projectile arrays in `src/game.js`.
- Live loop review: player shots are removed when marked dead or when y <= -30; enemy bullets are marked dead beyond a 40px margin on all sides and then filtered each update; particles are capped at 220 by `burst()`. These are existing cleanup protections, not measured performance guarantees.
- Input source review: canvas uses Pointer Events and `touchAction='none'`; pointer capture is attempted; `pointercancel` resets shared input; blur/hidden clears state. Multi-touch gesture timing is implemented but remains unverified in an actual iOS/Android browser.
- A concrete limitation remains: no test script or test dependency in package.json. tsconfig uses strict ES2022/ESNext Bundler resolution and noEmit; adding a TS test runner without checking Node/Vercel runtime could introduce compatibility risk. No dependency or gameplay code changed this run.
- Validation: GitHub source inspection only. No local install, unit tests, typecheck, Vite build, Vercel deployment-log retrieval, browser test, or device test performed. Do not claim any of those.

## Updated next priorities (2026-12-04)
1. Determine the supported Node runtime and use a zero/new-dependency test approach if possible; otherwise add a carefully scoped test tool only after compatibility is verified.
2. Cover `BulletPool` ownership/capacity/double-release/clear-reuse, `circleHit` boundaries, `clamp` bounds, and `GameClock` catch-up/start-stop.
3. Continue live gameplay source audit for progression/economy invariants; do not cap projectile arrays without reproduction and pattern/balance validation.
4. Hands-on mobile test multi-touch gestures, stage transitions, pause/restart/home, viewport behavior, FPS and audio.


## Run notes (2026-12-05, repeatable engine tests)
- Latest main at start of run was `96c030c`; reviewed recent commit history, package scripts, strict TypeScript configuration, `collision.ts`, `GameClock.ts`, `BulletPool.ts`, and live `src/game.js`.
- Added `tests/engine.test.mjs`, using Node's built-in `node:test` and the repository's existing TypeScript dev dependency to transpile/import the real engine helper source at test time. No new dependency or duplicated helper implementation.
- Tests cover circle collision tangency/separation/zero radius; clamp lower/upper/in-range and inverted bounds; BulletPool capacity, foreign release, double release, clear and reuse; GameClock fixed-step tick, stop behavior and three-step catch-up limit.
- Added `npm test` and made `npm run build` execute typecheck, tests, then Vite production build. This makes helper regression tests part of the deployment build gate.
- Commits: `c887b95` (test suite), `bf7a117` (package scripts). This run used GitHub file writes; no local npm install, test execution, typecheck or Vite build was available. Do not claim tests passed until CI/Vercel logs confirm.
- Risk to monitor: dynamic import from transpiled data URLs must work in the configured Node runtime; it only uses built-in APIs and existing TypeScript. First CI/build is the compatibility check. If it fails, revert or adjust narrowly.
- Live gameplay, mobile gestures, full stage progression, shop economy, FPS and audio remain hands-on/browser validation items. BulletPool remains disconnected from live projectile arrays.

## Updated next priorities (2026-12-05)
1. Verify CI/Vercel build for `bf7a117` includes and passes the new Node test suite; fix any runtime compatibility issue based on actual logs.
2. Extend automated coverage only after this baseline is green; next investigate progression/economy pure logic for safe extraction.
3. Hands-on mobile test multi-touch, stage transitions, pause/restart/home, responsiveness, FPS and audio.


## Run notes (2026-12-06, build-gate verification and clock edge test)
- Latest main at start of run was `4f36d3f`. Retrieved recent commit history, package scripts, test source, engine helpers, live `src/game.js`, and the current quality roadmap.
- Retrieved the actual Vercel production deployment for `4f36d3f`: READY. Build logs confirm `npm run typecheck`, `npm test` with 5 tests passed / 0 failed, and Vite production build all completed. npm reported 0 vulnerabilities; the previous cache-dir and esbuild install-script warnings were absent in this log.
- Added one focused regression test to `tests/engine.test.mjs`: GameClock ignores a backward timestamp (negative delta) and a removed system is not called on subsequent ticks. This is based directly on the current `Math.max(0, ...)` delta guard and returned unregister callback.
- New commit: `5ec6fa9bdc7382330a083a08c29f9aa8765db6b2`. The new sixth test has not yet run in CI/Vercel; do not claim it passes until a fresh build log confirms.
- No gameplay logic changed. The existing suite verifies engine helpers only, not live legacy game arrays, stage progression, shop/gacha, touch gestures, or rendering.
- No browser or device gameplay session was available. Hands-on validation remains required for gestures, all six stages, pause/restart/home paths, viewport behavior, FPS, and audio.

## Updated next priorities (2026-12-06)
1. Verify the latest commit's Vercel build executes all 6 engine tests and typecheck/Vite successfully; address failures from logs only.
2. Add deterministic tests for more engine edge cases if the baseline remains green, especially clock system removal/start-stop and pool reuse invariants.
3. Safely extract/test pure progression and reward calculations only if it does not alter live behavior.
4. Investigate live projectile limits and performance without imposing an unmeasured cap or changing pattern balance.
5. Hands-on mobile validation of multi-touch, stage transitions, pause/restart/home, responsive layout, FPS and audio.


## Run notes (2026-12-07, six-test build-gate confirmation)
- Rechecked GitHub main branch head: `a2d9aad8088ab19f001dd8c7ab28948064777df2` (message: Record Vercel test gate result and clock edge regression). No newer commit was present at audit start.
- Retrieved the actual Vercel production deployment for this exact SHA: deployment `dpl_9bD9BcAXfP3tuHe8esc4xpZbJeFC`, state READY, production target.
- Read the deployment build events. They confirm TypeScript `tsc --noEmit`, `node --test`, all 6 tests passed / 0 failed, Vite build completed, and deployment completed. npm install audited 27 packages and found 0 vulnerabilities. The `cache-dir` and esbuild install-script warnings were absent in this log.
- This confirms the sixth GameClock regression test added on 2026-12-06 is compatible with Vercel's build runtime and the combined typecheck/test/Vite build gate is green.
- No gameplay code changed in this run. No browser/device gameplay runner was available; this is build and engine-helper test verification only, not proof of touch gestures, stage progression, rendering, economy, FPS, or audio.

## Updated next priorities (2026-12-07)
1. Expand deterministic coverage to progression/reward/shop calculations only after identifying a clean pure-function seam; avoid behavior-changing extraction without characterization tests.
2. Inspect the live legacy gameplay loop for specific state-reset or progression bugs that can be safely reproduced from source; fix only with focused tests where possible.
3. Investigate enemy projectile cleanup/performance under extended play; measure or reproduce before introducing caps/pooling that could change bullet patterns or difficulty.
4. Hands-on mobile validation remains required for multi-touch gestures, all six stages and boss phases, pause/restart/home, responsive layout, FPS and audio.


## Run notes (2026-12-08, live progression and economy audit)
- Rechecked recent main history: latest head remains `0c2d74282dfac29e564e11c4a6818b6d9eeecba9`; no newer commits were found.
- Confirmed the six engine helper tests and build gate are already documented as passing on the exact production deployment for `a2d9aad`. This does not validate later documentation-only commit deployment or live gameplay.
- Read the current `src/game.js` flow for start, stage intermission, next stage, finish rewards, shop and gacha. Six-stage progression and three boss phases are source-present, but not runtime-playtested.
- Found a concrete product/economy gap: gacha deducts 30 crystals and displays one of four reward names, but there is no inventory/unlock state or gameplay effect tied to the result. It currently behaves as a paid text-only draw. Did not change it because inventing reward mechanics could affect balance and save compatibility; this needs a defined reward contract plus tests before implementation.
- Shop purchases increment temporary run boosts; the gacha result does not. Persistent crystal storage is guarded against storage exceptions, but actual purchase/retry/reward accounting remains untested in browser gameplay.
- No gameplay code changed this run. No local build, browser automation, or device test was available. No new Vercel deployment was triggered.

## Updated next priorities (2026-12-08)
1. Define and implement a minimal gacha reward/inventory contract with deterministic reward selection and save compatibility tests; avoid merely displaying a reward that has no effect.
2. Extract pure progression/reward/shop calculations only where characterization tests can preserve current behavior.
3. Verify stage-clear, retry, game-over and crystal accounting in browser automation if available.
4. Investigate projectile count/performance by measurement before changing patterns or adding a cap.
5. Hands-on mobile validation remains required for multi-touch, all six stages/boss phases, pause/restart/home, viewport behavior, FPS and audio.


## Run notes (2026-12-09, shop boost persistence)
- Latest main before this run was `025e4c3`; recent history and production deployment list inspected.
- Source audit found shop purchases (`lifeBoost`, `bombBoost`, `powerBoost`) were held only in memory, while crystal currency was persisted. A page reload after buying could lose the paid boost; this was a concrete source-level persistence defect.
- Updated `src/game.js` to load/save the three pending next-run boosts in guarded storage, clamp loaded values to 0..99, and save again immediately after consuming them at game start. This avoids losing a purchase on reload and avoids replaying consumed boosts after a later reload.
- Static patch only this run: no local Node test, typecheck, Vite build, browser play, or device play performed. Verify latest Vercel deployment logs before claiming the new code passed CI/build.
- Next: add focused tests for persisted/consumed boost semantics if the shop logic can be extracted without risky game.js refactor; inspect other economy/retry edge cases and verify deployment.


## Run notes (2026-12-10, persisted economy input hardening)
- Rechecked main and recent commits: latest before this change was `4ba9861ffc75e51b9436e1dde83e121f66dd606d`. Vercel production deployment for this exact SHA is READY (deployment `dpl_CQRLqTbnTkPRHok2SanRTdGT4BFQ`). The previous shop boost persistence change is present in deployed source, but no browser reload/purchase test was run.
- Audited the initial save-data parsing in `src/game.js`. The three boost values were clamped to 0..99 but not floored or checked for finiteness; crystal parsing used `Math.max(0, Number(...) || 0)`, which accepts `Infinity` and unsafe/decimal values. Malformed or manually edited localStorage could therefore create infinite/unsafe currency and fractional boosts.
- Added a small `storedInt(key,max)` parser that rejects non-finite values, floors fractional inputs, and clamps boosts to 99 and crystal to `Number.MAX_SAFE_INTEGER`. This is limited to load-time validation and leaves normal gameplay reward/pricing unchanged.
- Commit: `2a88475969316fef16d8a018c2275e4aeb711856`. GitHub source edit confirmed. No local test/typecheck/Vite run, and this commit's Vercel build/deployment has not yet been checked. No browser/device gameplay test.
- No new dependencies. The existing six engine tests do not cover game.js localStorage parsing; add focused tests if this parser can be extracted cleanly without an unsafe game rewrite.

## Updated next priorities (2026-12-10)
1. Verify Vercel build for `2a88475` runs typecheck, all six Node tests, and Vite successfully; inspect actual logs and warnings.
2. Add focused characterization tests for persisted boost/currency parsing and purchase-consume-save semantics, preferably via a small pure helper with no DOM dependency.
3. Investigate gacha's crystal deduction + text-only reward and decide/implement a minimal inventory/effect contract only with explicit balance/save semantics and tests.
4. Audit game-over/retry/finish crystal award paths for repeatable reward exploits; characterize before changing.
5. Hands-on mobile validation remains required for multi-touch gestures, all six stages and boss phases, pause/restart/home, viewport behavior, FPS, and audio.


## Run notes (2026-12-11, bomb-triggered boss defeat transition)
- Rechecked current main and recent production deployment records. Latest prior code commit `2a88475` and roadmap commit `5e77726` both have READY production deployments; the former contains persisted integer sanitization and shop boost persistence. The previously verified 6-test/typecheck/Vite gate was for `a2d9aad`, not these later game-code changes.
- Audited live `src/game.js` damage paths. Boss phase/stage/end transitions were only evaluated after player projectile collisions. `useBomb()` could reduce boss HP to zero, clear bullets and update the HUD, but did not itself invoke the defeat transition. A bomb could therefore leave a defeated boss/phase pending until another player shot collided.
- Added `resolveBossDefeat()` to centralize the existing phase/stage/final-win transition and invoke it after both ordinary projectile damage and bomb damage. Existing phase HP values, stage rewards, bomb refill, UI labels and gameplay balance were preserved.
- Commit: `75a25bd0436cd03e3b026a52bf1c3958871b4f55`. Source edit confirmed on main. No local test/typecheck/Vite build or browser/device play was available during this run; the new commit's Vercel build and production alias still need confirmation. This is a source-level bug fix, not a runtime-verified gameplay result.
- Remaining hands-on items: confirm bomb lethal hits immediately change phase/stage/end screen; test multi-touch gestures, all six stages, pause/restart/home, responsive layout, FPS and audio. Economy persistence and gacha reward behavior also need gameplay tests/specification.

## Updated next priorities (2026-12-11)
1. Verify Vercel build for `75a25bd` runs typecheck, six engine tests and Vite; inspect actual log and production alias before claiming deployment.
2. Add a small testable seam or browser regression test for boss defeat transitions from both normal shots and bombs; preserve phase/stage reward semantics.
3. Add focused tests for persisted boost/currency parsing and purchase-consume-save flow.
4. Define a minimal gacha inventory/effect contract before implementing rewards; currently draw is crystal deduction plus text only.
5. Hands-on mobile validation remains required for multi-touch, six-stage progression, pause/restart/home, viewport, FPS and audio.

## Run notes (2026-12-12, boss-defeat regression guard and production verification)
- Inspected current GitHub main, live src/game.js, tests/engine.test.mjs, package.json, recent Vercel production deployments, and the production hostname.
- Current main before this run was a4b3179a7204ef45942accafdb43a92aa3c65988. Vercel reports that exact commit as READY/production and its deployment aliases include astral-danmaku.vercel.app. The shared boss-defeat resolver change from 75a25bd is therefore present in the latest production deployment source. This verifies deployment state, not actual browser gameplay behavior.
- Added a source-level regression guard in tests/engine.test.mjs to ensure the live useBomb() and ordinary projectile-hit code both invoke resolveBossDefeat() after damage. It guards against the previously identified branch omission without restructuring the legacy IIFE game loop or adding dependencies.
- Test change commit: 06bcbf36cdb41c663e3dd0c94da82418f70253e2. No local test/typecheck/Vite run was available; the new seventh test has not yet been confirmed by CI/Vercel. No browser/device play.
- This is a source-structure regression test, not a behavioral simulation: it cannot prove phase, stage-clear, reward, or end-screen effects at runtime. Follow up with a testable pure progression seam or browser gameplay test.
- Existing unresolved product gap: gacha spends 30 crystals and prints one of four names, but no inventory or reward effect is persisted. Do not invent balance-affecting effects without a defined contract.

## Updated next priorities (2026-12-12)
1. Verify Vercel build for 06bcbf3 executes typecheck, all prior engine tests plus the new boss-defeat source guard, and Vite successfully.
2. Convert boss phase/stage transition behavior into a small deterministic test seam only if it can preserve current behavior and reward semantics.
3. Add behavioral coverage for persisted boost/crystal parsing and shop purchase-consume-save flow; current source hardening is not runtime-tested in a browser.
4. Define a backward-compatible gacha inventory/reward contract before implementing gameplay effects.
5. Hands-on mobile validation remains required for multi-touch gestures, six stages/boss phases, pause/restart/home, viewport, FPS and audio.


## Run notes (2026-12-13, boss progression branch regression guard)
- Inspected current main and recent commits through GitHub; main was at `8f571cb` before this run. Reviewed live `src/game.js`, `tests/engine.test.mjs`, `package.json`, and current production deployment metadata/logs.
- Vercel's current production deployment for commit `8f571cb` is READY and aliases include `astral-danmaku.vercel.app`. Actual build events show npm install (27 packages, 0 vulnerabilities), TypeScript typecheck, test run, Vite build, and successful deployment. The new test added in this run is not part of that already-built deployment.
- Audited the shared `resolveBossDefeat()` code and existing source-level test. Added a second source guard that checks the resolver's positive-HP early return, two phase HP resets, non-final stage intermission/reset, capped bomb refill, and final-stage finish branch.
- Test commit: `fab931fba036ce66bd9d110dd42303c271bf8e4e`. This is structural/source regression coverage, not simulation of actual DOM/gameplay or proof that transitions render correctly.
- No local test/typecheck/Vite build or browser/device session was available. Vercel deployment for `fab931f` and its test result are pending.
- Production deployment status and alias were checked using the Vercel connector; no production code changes were made this run.

## Updated next priorities (2026-12-13)
1. Verify Vercel build for `fab931f` executes all eight tests, TypeScript and Vite; inspect actual events and confirm production alias.
2. Create a deterministic progression seam or browser harness for boss phase/stage transitions if it can be done without broad IIFE refactoring.
3. Test persisted crystal/boost sanitization and shop purchase-consume-save semantics behaviorally, not only by source inspection.
4. Define a backward-compatible gacha inventory/reward contract before adding reward effects.
5. Hands-on device validation remains required for touch gestures, all six stages and boss phases, pause/restart/home, viewport, FPS and audio.


## Run notes (2026-12-15, latest production and test-gate verification)
- Inspected current GitHub main history, `docs/quality-roadmap.md`, `tests/engine.test.mjs`, `package.json`, and live `src/game.js`. Latest main remains `4877cdeaf6e6bcc74f3342059f6f59824dc9a717` (2026-12-12); no newer commit was found.
- Vercel deployment `dpl_CJXVRGPB8Row6fxosfkQJyi22Ltu` is READY for production and metadata points to main commit `4877cde`; its record identifies `astral-danmaku.vercel.app` as the production alias.
- Retrieved actual deployment events: npm install audited 27 packages and reported 0 vulnerabilities; `tsc --noEmit` ran; `node --test` reports 8 tests, 8 pass, 0 fail; Vite 6.4.6 transformed 4 modules and built; deployment reached READY. The cache-dir and esbuild install-script warnings were absent from these logs.
- Source review confirms the game is still a legacy DOM/canvas IIFE, so progression tests in `tests/engine.test.mjs` are source-regex guards rather than executable gameplay simulations. The six engine tests exercise imported helper modules; the two boss tests assert source patterns only.
- Reconfirmed gacha still spends 30 crystals and prints one of four names without persisted inventory or gameplay effect. Avoid inventing balance-affecting mechanics; this remains a product design/implementation gap.
- No code edit or new commit this run: production is already current and READY, and a safe behavioral test seam requires a deliberate small extraction/characterization step rather than more regex assertions. No local install/build or browser/device gameplay was performed; actual Vercel logs are the build/test evidence for this SHA.

## Updated next priorities (2026-12-15)
1. Create a small pure, testable economy helper for stored integer parsing and purchase/consume semantics; characterize existing behavior first and test malformed values, save failures, purchase deductions and one-time boost consumption.
2. Replace/augment source-regex boss progression guards with behavioral tests against a pure transition function while preserving exact current phase/stage/reward semantics.
3. Define backward-compatible gacha inventory and reward semantics before implementing actual effects; current draw is paid text-only.
4. Inspect game-over/retry/finish crystal awards for repeated farming edge cases and test before changing.
5. Hands-on mobile validation remains required for multi-touch gestures, all six stages and boss phases, pause/restart/home, responsive layout, FPS and audio.

## Run notes (2026-12-16, aimed boss projectile crash fix)
- Inspected the current main source, engine tests, package scripts, roadmap, and latest production deployment. The latest production deployment before this fix was READY at commit `b02c466` (2026-12-15).
- Found a critical live gameplay typo in `src/game.js`: `aimed()` appended aimed projectiles to `enemy_bullets`, but the actual live array is named `enemyBullets`. The first aimed attack pattern would therefore throw a ReferenceError when it attempted to spawn bullets, interrupting the gameplay update loop.
- Fixed the destination to `enemyBullets` in commit `348cdcf6672828cc7edaa3e67f5947350928f944`.
- Added a behavioral regression test in `tests/engine.test.mjs` that extracts and executes the actual `aimed()` function with controlled state, verifies the expected projectile count and finite velocity values, and checks that the spread fans out. Test commit: `672d55abeb8753c82ce3336539ed000056041a56`.
- This is a real function-level test rather than a regex-only assertion, but it has not yet run in a local environment or a Vercel build. The new production deployment/build gate must confirm it passes before claiming validated.
- No browser/device gameplay session was available. iPad/Android touch gestures, complete stage progression, rendering, audio, FPS and difficulty balance remain unverified.
- Gacha remains a paid text-only draw without persisted inventory/effects; do not invent reward effects without a backward-compatible design.

## Updated next priorities (2026-12-16)
1. Verify the production build for `672d55a`: TypeScript, all 9 Node tests, Vite build, and final production alias.
2. Audit other live pattern helpers for misspelled state references and runtime-only exceptions; add function-level tests for critical projectile generators.
3. Add behavioral tests for economy persistence/purchase/consume semantics and boss progression if safe seams can be extracted.
4. Review game-over/retry/finish reward farming and save failure behavior.
5. Hands-on device testing remains required for multi-touch, all six stages and boss phases, pause/restart/home, responsive layout, FPS and audio.


## Run notes (2026-12-17, aimed-pattern coverage and deployment verification)
- Rechecked GitHub main, live game source, tests, package scripts, roadmap, and Vercel production deployment history.
- Latest main before this run was `478973d4`. Vercel production deployment `dpl_J5GupmRS7BLV25mhCQTFYxpUVAZb` is READY for that exact commit. Build logs confirm TypeScript check, 9 Node tests (9 pass, 0 fail), Vite production build, deployment completion, and 0 npm audit vulnerabilities. The earlier aimed-projectile fix is included in that deployed source.
- The previous Vercel attempt for test commit `672d55a` was CANCELED, but a subsequent deployment for roadmap commit `478973d` completed READY and included the same game fix and behavioral test.
- Strengthened the live `aimed()` function-level test to execute all three difficulty settings at stage 1 and stage 6. It now asserts expected projectile counts, finite velocity components, exact difficulty-scaled speed, correct spawn position/color, and nonzero spread. This tests the actual extracted function, not just a source regex.
- Test commit: `7a1fc75ddb2d540db6132d99656192b7e607129b`. No local Node test/typecheck/Vite run was available; this new test version still needs the next Vercel build to validate.
- Source audit confirms the main animation loop clamps each frame delta to 40ms and resets input on blur/visibility loss. Pointer gesture behavior, actual rendering, complete progression, audio and performance remain unverified on physical devices.
- No gameplay source code changed this run. Gacha still deducts 30 crystals and displays a reward label without persisted inventory or gameplay effect; retain as a product gap until reward semantics can be designed safely.


## Run notes (2026-12-18, repair failed aimed-pattern test build)
- Inspected latest main and actual Vercel production deployment history. The two deployments for test commit `7a1fc75` and roadmap commit `5df9344` both ended in ERROR; neither replaced the previous READY production deployment at `478973d`.
- Retrieved both deployment build logs. TypeScript completed, but `node --test` failed before running tests because the aimed-pattern test's regex literal was malformed (unterminated group). The failure was in test code, not the game runtime.
- Fixed test extraction to use explicit `indexOf` boundaries for `function aimed(...)` and `function activateShield(...)`, avoiding regex escaping fragility. Commit: `94e6e7974618f65d69bc5f96b2bcb18031ff6b29`.
- This is a test-only correction. The new deployment must still prove the 9 tests pass and Vite build completes before the test gate is considered green. No browser/device gameplay test was run.

## Updated next priorities (2026-12-18)
1. Verify deployment for `94e6e79`: inspect actual build logs, confirm 9 tests pass, Vite build succeeds, and production alias remains on a READY deployment.
2. If the aimed test fails behaviorally, correct its extraction/expectations using the exact failure output; do not weaken assertions merely to pass.
3. Continue audit of other live boss pattern helpers for runtime errors and add focused function-level tests.
4. Add behavioral economy persistence/purchase/consume tests and investigate retry reward farming.
5. Hands-on device validation remains required for multi-touch, all six stages/boss phases, pause/restart/home, responsive layout, FPS and audio.
