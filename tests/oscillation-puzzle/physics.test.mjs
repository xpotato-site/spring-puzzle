import test from 'node:test';
import assert from 'node:assert/strict';
import {
  challenges, check, choose, compatible, design, equal, formatLength, formatPeriod,
  magnitude, matchTargets, startTrial,
} from '../../src/oscillation-puzzle/physics.mjs';

const catalogue = [
  { masses: [100], springs: [5, 10, 20], mm: 100, solutions: ['100/10'] },
  { masses: [100, 150, 200], springs: [10, 15, 20], mm: 100, solutions: ['100/10', '150/15', '200/20'] },
  { masses: [100, 150, 200], springs: [10, 15, 20], mm: 50, solutions: [] },
];

// Independent SI oracle: infer the zero and slope of the acceleration field
// from the forces at two specified displacements from natural length.
function fromForces(grams, stiffness, gravity = 10) {
  const kg = grams / 1000;
  function accelerationAt(metres) {
    return (kg * gravity - stiffness * metres) / kg;
  }
  const slope = (accelerationAt(0.25) - accelerationAt(0)) / 0.25;
  return {
    extensionMm: -1000 * accelerationAt(0) / slope,
    seconds: 2 * Math.PI / Math.sqrt(-slope),
  };
}

for (const [index, fixture] of catalogue.entries()) {
  test('全候補の力学と判定、第' + (index + 1) + '問', () => {
    const level = challenges[index];
    assert.deepEqual(level.masses, fixture.masses);
    assert.deepEqual(level.springs, fixture.springs);
    assert.deepEqual(level.target.mm, { n: BigInt(fixture.mm), d: 1n });
    assert.deepEqual(level.target.q, { n: 1n, d: 100n });
    const solutions = [];
    for (const grams of fixture.masses) {
      for (const stiffness of fixture.springs) {
        const oracle = fromForces(grams, stiffness);
        const planned = design(grams, stiffness);
        assert.ok(Math.abs(oracle.extensionMm - magnitude(planned.mm)) < 1e-10);
        assert.ok(Math.abs((oracle.seconds / (2 * Math.PI)) ** 2 - magnitude(planned.q)) < 1e-12);
        assert.equal(formatPeriod(planned.q), oracle.seconds.toFixed(3));
        const trial = choose(choose(startTrial(index), 'grams', grams), 'stiffness', stiffness);
        const { result } = check(trial);
        const length = Math.abs(oracle.extensionMm - fixture.mm) < 1e-10;
        const period = Math.abs(oracle.seconds - Math.PI / 5) < 1e-10;
        assert.deepEqual(result.matches, { length, period });
        assert.equal(result.passed, length && period);
        assert.equal(result.count, fixture.solutions.length);
        assert.equal(check(trial, 'impossible').result.passed, index === 2);
        if (result.passed) solutions.push(grams + '/' + stiffness);
      }
    }
    assert.deepEqual(solutions, fixture.solutions);
  });
}

test('有理数の等値は約分の仕方や表示桁数に依存しない', () => {
  assert.ok(equal({ n: 150n, d: 15000n }, { n: 1n, d: 100n }));
  const n = 2n ** 60n;
  assert.equal(Number(n), Number(n + 1n));
  assert.equal(equal({ n: n + 1n, d: n }, { n: n, d: n }), false);
  const target = challenges[0].target;
  const near = { mm: { n: 1000001n, d: 10000n }, q: { n: 100001n, d: 10000000n } };
  assert.equal(formatPeriod(near.q), formatPeriod(target.q));
  assert.deepEqual(matchTargets(near, target), { length: false, period: false });
  assert.equal(formatLength(design(100, 15).mm), '約 66.7');
});

test('教材の候補に、周期表示だけが目標と重なる誤答がない', () => {
  for (const { masses, springs, target } of challenges) {
    for (const grams of masses) {
      for (const k of springs) {
        const { q } = design(grams, k);
        assert.equal(formatPeriod(q) === formatPeriod(target.q), equal(q, target.q));
      }
    }
  }
});

test('静止条件が要求する比は動的条件と矛盾する', () => {
  assert.equal(compatible(challenges[0].target), true);
  assert.equal(compatible(challenges[2].target), false);
  // 0.05 m / (10 m/s²) = 0.005 s², including for continuous-valued parts.
  assert.equal(compatible({ mm: { n: 50n, d: 1n }, q: { n: 1n, d: 200n } }), true);
  assert.equal(formatPeriod({ n: 1n, d: 200n }), '0.444');
  assert.equal(formatPeriod(challenges[2].target.q), '0.628');
  const staticOnly = check(choose(startTrial(2), 'stiffness', 20)).result;
  const periodOnly = check(startTrial(2)).result;
  assert.deepEqual(staticOnly.matches, { length: true, period: false });
  assert.deepEqual(periodOnly.matches, { length: false, period: true });
});

test('重力を変えたとき、加速度の傾きと周期は同じ', () => {
  const weaker = fromForces(100, 10, 5);
  const standard = fromForces(100, 10);
  assert.equal(weaker.extensionMm, standard.extensionMm / 2);
  assert.equal(weaker.seconds, standard.seconds);
});

test('誤答後の再選択・再判定・リセット', () => {
  const initial = startTrial(0);
  assert.equal(initial.result, null);
  const wrong = check(initial);
  assert.equal(wrong.result.passed, false);
  const retry = choose(wrong, 'stiffness', 10);
  assert.equal(retry.result, null);
  const solved = check(retry);
  assert.equal(solved.result.passed, true);
  assert.deepEqual(check(solved), solved);
  assert.equal(choose(solved, 'stiffness', 20).result, null);
  assert.deepEqual(startTrial(solved.index), initial);
  assert.throws(() => choose(solved, 'grams', 150), RangeError);
  assert.throws(() => check({ ...solved, grams: 150, stiffness: 15 }), RangeError);
});
