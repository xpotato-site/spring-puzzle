// The period target is q = (T / 2π)² in s². Catalogue masses are in grams.
const qGoal = { n: 1n, d: 100n };
const fullMasses = [100, 150, 200];
const fullSprings = [10, 15, 20];

export const challenges = [
  {
    name: 'ばねを選ぶ', prompt: '100 g のおもりに合うばねを選ぼう。',
    masses: [100], springs: [5, 10, 20],
    target: { mm: { n: 100n, d: 1n }, q: qGoal },
  },
  {
    name: '組み合わせる', prompt: 'おもりとばねを選び、同じ目標を達成しよう。',
    masses: fullMasses, springs: fullSprings,
    target: { mm: { n: 100n, d: 1n }, q: qGoal },
  },
  {
    name: '条件を診断', prompt: 'この伸びと周期は、同時に実現できるだろうか。',
    masses: fullMasses, springs: fullSprings,
    target: { mm: { n: 50n, d: 1n }, q: qGoal },
  },
];

export function equal(a, b) {
  return a.n * b.d === b.n * a.d;
}

export function design(grams, stiffness) {
  const m = BigInt(grams);
  const k = BigInt(stiffness);
  return { mm: { n: 10n * m, d: k }, q: { n: m, d: 1000n * k } };
}

export function magnitude({ n, d }) {
  return Number(n) / Number(d);
}

export function formatPeriod(q) {
  return (2 * Math.PI * Math.sqrt(magnitude(q))).toFixed(3);
}

export function formatLength(mm) {
  return mm.n % mm.d === 0n ? String(mm.n / mm.d) : '約 ' + magnitude(mm).toFixed(1);
}

export function matchTargets(values, target) {
  return { length: equal(values.mm, target.mm), period: equal(values.q, target.q) };
}

// At g = 10 m/s², a single ratio q implies an extension of exactly 10000 q mm.
export function compatible({ mm, q }) {
  return equal(mm, { n: 10000n * q.n, d: q.d });
}

export function startTrial(index) {
  const level = challenges[index];
  return { index, grams: level.masses[0], stiffness: level.springs[0], result: null };
}

export function choose(trial, part, value) {
  const level = challenges[trial.index];
  const options = part === 'grams' ? level.masses : part === 'stiffness' ? level.springs : [];
  if (!options.includes(value)) throw new RangeError('選択肢にない部品です。');
  return { ...trial, [part]: value, result: null };
}

export function check(trial, action = 'design') {
  const { masses, springs, target } = challenges[trial.index];
  if (!masses.includes(trial.grams) || !springs.includes(trial.stiffness)) {
    throw new RangeError('この問題の部品を選んでください。');
  }
  if (action !== 'design' && action !== 'impossible') throw new RangeError('未知の操作です。');
  const matches = matchTargets(design(trial.grams, trial.stiffness), target);
  let count = 0;
  for (const grams of masses) {
    for (const stiffness of springs) {
      const match = matchTargets(design(grams, stiffness), target);
      if (match.length && match.period) count++;
    }
  }
  const consistent = compatible(target);
  const passed = action === 'impossible' ? !consistent : matches.length && matches.period;
  return { ...trial, result: { action, matches, count, consistent, passed } };
}
