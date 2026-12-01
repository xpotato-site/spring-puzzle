import { challenges, check, choose, design, formatLength, formatPeriod, magnitude, startTrial } from './physics.mjs';

const byId = id => document.getElementById(id);
const cleared = new Set();
let trial = startTrial(0);

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function readout(node, value, unit, approximate = false) {
  node.replaceChildren();
  if (approximate) node.append(element('small', '約 ', 'approx'));
  node.append(value, element('small', ' ' + unit, 'unit'));
}

function draw(values) {
  const mm = magnitude(values.mm);
  const end = 113 + 0.52 * mm;
  const start = 62;
  const points = [];
  for (let i = 0; i <= 120; i++) {
    const t = i / 120;
    const angle = 12 * Math.PI * t;
    const x = 185 + 27 * Math.sin(angle);
    const y = start + (end - start) * t + 3 * (Math.cos(angle) - 1);
    points.push((i ? 'L' : 'M') + x.toFixed(2) + ' ' + y.toFixed(2));
  }
  const path = points.join(' ');
  byId('coil').setAttribute('d', path);
  byId('coil-shadow').setAttribute('d', path);
  for (const id of ['weight', 'eq-line']) byId(id).setAttribute('transform', 'translate(0 ' + end + ')');
  byId('dimension').setAttribute('d', 'M310 113 V' + end + ' m-4 -5 l4 5 4 -5 M306 118 l4 -5 4 5');
  byId('extension-label').setAttribute('y', String((113 + end) / 2 + 4));
  byId('extension-label').textContent = formatLength(values.mm) + ' mm';
  byId('mass-label').textContent = trial.grams + ' g';
  byId('diagram-desc').textContent = '質量 ' + trial.grams + ' g、ばね定数 ' + trial.stiffness
    + ' N/m。つり合いでの下端は自然長の下端より ' + formatLength(values.mm) + ' mm 下です。';
  readout(byId('actual-mm'), formatLength(values.mm), 'mm');
  readout(byId('actual-period'), formatPeriod(values.q), 's', true);
}

function showOptions(container, part, options, unit) {
  container.replaceChildren();
  if (options.length === 1) {
    const fixed = element('p', options[0] + ' ' + unit, 'fixed');
    fixed.append(element('small', '固定'));
    container.append(fixed);
    return;
  }
  for (const value of options) {
    const label = element('label', undefined, 'option');
    const radio = element('input');
    radio.type = 'radio';
    radio.name = part;
    radio.value = String(value);
    radio.checked = trial[part] === value;
    label.append(radio, element('span', value + ' ' + unit));
    container.append(label);
  }
}

function updateProgress() {
  const count = cleared.size + ' / ' + challenges.length;
  byId('progress-count').textContent = count;
  byId('progress').value = cleared.size;
  byId('progress').textContent = count;
  const buttons = byId('levels').children;
  for (let i = 0; i < buttons.length; i++) {
    if (i === trial.index) buttons[i].setAttribute('aria-current', 'step');
    else buttons[i].removeAttribute('aria-current');
    buttons[i].lastElementChild.hidden = !cleared.has(i);
  }
}

function feedback() {
  const panel = byId('feedback');
  panel.replaceChildren();
  byId('next').hidden = true;
  const result = trial.result;
  if (!result) {
    delete panel.dataset.passed;
    return;
  }
  const { matches, count, consistent, passed, action } = result;
  panel.dataset.passed = String(passed);
  const title = passed
    ? (action === 'impossible' ? '診断クリア。同時には満たせません。' : 'クリア！ 両方の目標に一致しました。')
    : 'もう一度、条件を見てみよう。';
  panel.append(element('h3', title));
  if (action === 'design') {
    panel.append(element('p', '伸びは' + (matches.length ? '一致' : '不一致')
      + '、周期は' + (matches.period ? '一致' : '不一致') + 'です。'));
  }
  if (!consistent) {
    const { mm } = challenges[trial.index].target;
    const implied = { n: mm.n, d: mm.d * 10000n };
    panel.append(element('p', '伸びを ' + formatLength(mm) + ' mm にすると周期は約 '
      + formatPeriod(implied) + ' s に決まります。伸びも周期も同じ比 m/k で決まるので、'
      + '部品の値を連続的に選べても、両方を満たす組み合わせは ' + count + ' 通りです。'));
    if (!passed) panel.append(element('p', '二つの条件が両立するか、診断を選んでみよう。'));
  } else {
    panel.append(element('p', '質量 m を kg で表すと、伸びは mg/k、周期は 2π√(m/k) です。'
      + '同じ比 m/k なら両方とも同じ値になります。今回の候補で両方を満たすのは ' + count + ' 通りです。'));
  }
  if (passed && cleared.size === challenges.length) {
    panel.append(element('p', '全3問クリア。問題を選んで、別の組み合わせも試せます。'));
  }
  byId('next').hidden = !passed || cleared.size === challenges.length;
}

function start(index, focusTitle = false) {
  trial = startTrial(index);
  const level = challenges[index];
  byId('step').textContent = (index === 2 ? '診断問題' : '設計問題') + ' ' + (index + 1) + ' / ' + challenges.length;
  byId('trial-title').textContent = level.prompt;
  readout(byId('goal-mm'), formatLength(level.target.mm), 'mm');
  readout(byId('goal-period'), formatPeriod(level.target.q), 's', true);
  const { n, d } = level.target.q;
  byId('exact-goal').textContent = '周期の厳密な条件　(T/2π)² = ' + n + '/' + d + ' s²';
  showOptions(byId('masses'), 'grams', level.masses, 'g');
  showOptions(byId('springs'), 'stiffness', level.springs, 'N/m');
  byId('impossible').hidden = index !== 2;
  updateProgress();
  draw(design(trial.grams, trial.stiffness));
  feedback();
  if (focusTitle) byId('trial-title').focus();
}

function submit(action) {
  trial = check(trial, action);
  if (trial.result.passed) cleared.add(trial.index);
  updateProgress();
  feedback();
}

challenges.forEach((level, index) => {
  const button = element('button', undefined, 'level');
  button.type = 'button';
  const number = element('span', String(index + 1).padStart(2, '0'), 'level-num');
  const done = element('span', 'クリア済み', 'level-done');
  button.append(number, element('span', level.name), done);
  button.addEventListener('click', () => start(index, true));
  byId('levels').append(button);
});

byId('parts').addEventListener('change', event => {
  const radio = event.target;
  if (radio.type !== 'radio' || !radio.checked) return;
  trial = choose(trial, radio.name, Number(radio.value));
  draw(design(trial.grams, trial.stiffness));
  feedback();
});
byId('parts').addEventListener('submit', event => {
  event.preventDefault();
  submit('design');
});
byId('impossible').addEventListener('click', () => submit('impossible'));
byId('reset').addEventListener('click', () => start(trial.index, true));
byId('next').addEventListener('click', () => {
  const next = challenges.findIndex((_, index) => index > trial.index && !cleared.has(index));
  start(next >= 0 ? next : challenges.findIndex((_, index) => !cleared.has(index)), true);
});
byId('open-guide').addEventListener('click', () => byId('guide').showModal());
byId('close-guide').addEventListener('click', () => byId('guide').close());
start(0);
