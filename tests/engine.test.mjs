import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

async function loadTs(path) {
  const source = await readFile(new URL(path, import.meta.url), 'utf8');
  const output = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 }
  }).outputText;
  return import(`data:text/javascript;base64,${Buffer.from(output).toString('base64')}`);
}

const collision = await loadTs('../src/engine/collision.ts');
const poolModule = await loadTs('../src/engine/BulletPool.ts');
const clockModule = await loadTs('../src/engine/GameClock.ts');

test('circleHit includes tangency and rejects separated circles', () => {
  assert.equal(collision.circleHit({x:0,y:0}, 2, {x:3,y:0}, 1), true);
  assert.equal(collision.circleHit({x:0,y:0}, 2, {x:3.01,y:0}, 1), false);
  assert.equal(collision.circleHit({x:0,y:0}, 0, {x:0,y:0}, 0), true);
});

test('clamp bounds values and rejects inverted bounds', () => {
  assert.equal(collision.clamp(-4, 0, 10), 0);
  assert.equal(collision.clamp(12, 0, 10), 10);
  assert.equal(collision.clamp(4, 0, 10), 4);
  assert.throws(() => collision.clamp(4, 10, 0), RangeError);
});

test('BulletPool enforces capacity and ignores foreign or duplicate release', () => {
  const pool = new poolModule.BulletPool(1);
  const bullet = pool.spawn(1, 2, 3, 4);
  assert.ok(bullet);
  assert.equal(pool.count, 1);
  assert.equal(pool.spawn(0, 0, 0, 0), null);
  pool.release({x:0,y:0,vx:0,vy:0,radius:1,color:0,active:true});
  assert.equal(pool.count, 1);
  pool.release(bullet);
  pool.release(bullet);
  assert.equal(pool.count, 0);
  assert.ok(pool.spawn(5, 6, 7, 8));
  assert.equal(pool.count, 1);
});

test('BulletPool clear resets active objects and allows reuse', () => {
  const pool = new poolModule.BulletPool(2);
  const a = pool.spawn(0, 0, 0, 0);
  const b = pool.spawn(1, 1, 1, 1);
  assert.ok(a && b);
  pool.clear();
  assert.equal(pool.count, 0);
  assert.equal(a.active, false);
  assert.equal(b.active, false);
  assert.ok(pool.spawn(2, 2, 2, 2));
  assert.equal(pool.count, 1);
});

test('GameClock ticks fixed steps, stops, and limits catch-up work', () => {
  const clock = new clockModule.GameClock();
  let updates = 0;
  clock.addSystem(() => updates++);
  clock.start(0);
  clock.tick(17);
  assert.equal(updates, 1);
  assert.ok(clock.elapsedSeconds > 0);
  clock.stop();
  clock.tick(1000);
  assert.equal(updates, 1);
  clock.start(1000);
  clock.tick(1100);
  assert.equal(updates, 4, 'one tick is limited to three catch-up steps');
});


test('GameClock safely ignores backward timestamps and unregisters systems', () => {
  const clock = new clockModule.GameClock();
  let updates = 0;
  const remove = clock.addSystem(() => updates++);
  clock.start(100);
  clock.tick(90);
  assert.equal(updates, 0, 'negative time deltas must not advance the simulation');
  clock.tick(117);
  assert.equal(updates, 1);
  remove();
  clock.tick(134);
  assert.equal(updates, 1, 'removed systems must not run on later steps');
});


test('live game checks boss defeat after both shot and bomb damage', async () => {
  const game = await readFile(new URL('../src/game.js', import.meta.url), 'utf8');
  const bomb = game.match(/function useBomb\(\)\{([\s\S]*?)\nfunction update\(/)?.[1];
  const update = game.match(/function update\(dt\)\{([\s\S]*?)\nfunction drawBoss\(/)?.[1];
  assert.ok(bomb, 'useBomb implementation must be present');
  assert.ok(update, 'update implementation must be present');
  assert.match(bomb, /bossHp=Math\.max\(0,bossHp-\.22\)[\s\S]*?resolveBossDefeat\(\)/,
    'bomb damage must immediately run the shared defeat resolver');
  assert.match(update, /bossHp-=\.013[\s\S]*?resolveBossDefeat\(\)/,
    'ordinary shot damage must also run the shared defeat resolver');
});


test('boss defeat resolver preserves phase, stage-clear, and final-clear branches', async () => {
  const game = await readFile(new URL('../src/game.js', import.meta.url), 'utf8');
  const resolver = game.match(/function resolveBossDefeat\(\)\{([\s\S]*?)\nfunction pauseGame\(/)?.[1];
  assert.ok(resolver, 'shared boss defeat resolver must be present');
  assert.match(resolver, /if\(bossHp>0\)return false/,
    'positive HP must not advance progression');
  assert.match(resolver, /if\(phase<2\)\{phase\+\+;patternTimer=0;bossHp=phase===1\?\.66:\.33/,
    'the first two defeats must advance phase and restore the intended phase HP');
  assert.match(resolver, /else if\(stage<6\)\{mode='intermission';stage\+\+;phase=0;bossHp=1/,
    'non-final stage defeat must enter intermission and initialize the next stage');
  assert.match(resolver, /bombs=Math\.min\(3,bombs\+1\)/,
    'stage clear must retain the capped bomb refill');
  assert.match(resolver, /else\{finish\(true\);return true\}/,
    'the final stage must finish the run instead of entering another stage');
});

test('live aimed boss pattern stays valid across all difficulties and stage extremes', async () => {
  const game = await readFile(new URL('../src/game.js', import.meta.url), 'utf8');
  const start = game.indexOf('function aimed(n,spread,speed,color){');
  const end = game.indexOf('function activateShield(', start);
  const match = start >= 0 && end > start ? [game.slice(start, end)] : null;
  assert.ok(match, 'aimed boss pattern implementation must be present');

  for (const difficulty of [0, 1, 2]) {
    for (const stage of [1, 6]) {
      const enemyBullets = [];
      const aimed = new Function(
        'difficulty', 'stage', 'player', 'boss', 'enemyBullets',
        `${match[0]}; return aimed;`
      )(difficulty, stage, {x:100,y:300}, {x:100,y:100}, enemyBullets);

      aimed(8, 0.1, 2.5, '#7ee8ff');
      const countScale = difficulty === 2 ? 1.3 : difficulty === 0 ? 0.85 : 1;
      const expectedCount = Math.max(3, Math.round((8 + (difficulty === 2 ? stage : 0)) * countScale));
      const speedScale = difficulty === 2 ? 1.2 : difficulty === 0 ? 0.9 : 1;

      assert.equal(enemyBullets.length, expectedCount, `difficulty ${difficulty}, stage ${stage}`);
      assert.ok(enemyBullets.every(bullet =>
        bullet.x === 100 && bullet.y === 100 &&
        Number.isFinite(bullet.vx) && Number.isFinite(bullet.vy) &&
        Math.abs(Math.hypot(bullet.vx, bullet.vy) - 2.5 * speedScale) < 1e-10 &&
        bullet.color === '#7ee8ff'
      ), 'all projectiles must have finite, correctly scaled velocities');
      assert.ok(enemyBullets.some(bullet => bullet.vx !== 0),
        'spread shots should fan out around the player direction');
    }
  }
});
