'use strict';
// Inclusive thresholds; start/end and the first eligible trigger are one-based sample steps.
function shuAlarmRuns(values, direction, threshold, minimum) {
  const qualifies = direction === 'above' ? v => v >= threshold : v => v <= threshold;
  const runs = [];
  let start = -1;
  for (let i = 0; i <= values.length; i++) {
    if (i < values.length && qualifies(values[i])) {
      if (start < 0) start = i;
      continue;
    }
    if (start >= 0 && i - start >= minimum) {
      runs.push({ start: start + 1, end: i, trigger: start + minimum, samples: i - start });
    }
    start = -1;
  }
  return runs;
}
if (typeof module === 'object') module.exports = { shuAlarmRuns };
const ShuAlarm = typeof document === 'undefined' ? null : (() => {
  const get = id => document.getElementById(id);
  const { t } = ShuLocale;
  const box = get('alarm-lab'), context = get('alarm-context'), cards = get('alarm-cards'),
    threshold = get('alarm-threshold'), duration = get('alarm-duration'), direction = get('alarm-direction'),
    track = get('alarm-track'), error = get('alarm-error'), results = get('alarm-results'), notice = get('alarm-update');
  const rules = new Map();
  let source = null, evidence = null, previous = '';
  const node = (tag, message) => Object.assign(document.createElement(tag), { textContent: message });
  const paint = () => {
    track.setAttribute('visibility', source && evidence && box.open ? 'visible' : 'hidden');
    if (!source || !evidence) return;
    const line = track.firstElementChild, y = source.projectY(evidence.rule.threshold);
    line.setAttribute('y1', String(y));
    line.setAttribute('y2', String(y));
  };
  function refresh() {
    evidence = null;
    if (!source) { paint(); return; }
    const thresholdValue = threshold.valueAsNumber, minimum = duration.valueAsNumber;
    const validThreshold = Number.isFinite(thresholdValue) && thresholdValue >= source.bottom && thresholdValue <= source.top;
    const validDuration = Number.isInteger(minimum) && minimum >= 1 && minimum <= source.first.length;
    const valid = validThreshold && validDuration;
    threshold.setAttribute('aria-invalid', String(!validThreshold));
    duration.setAttribute('aria-invalid', String(!validDuration));
    results.hidden = !valid;
    error.hidden = valid;
    error.textContent = valid ? '' : [
      !validThreshold && t('阈值请输入图示范围内的数字。','Enter a numeric threshold within the chart range.'),
      !validDuration && t('连续采样数请输入 1–48 的整数。','Enter a whole number from 1 to 48.')
    ].filter(Boolean).join(' ');
    if (!valid) { cards.replaceChildren(); notice.textContent = ''; paint(); return; }
    const rule = { direction: direction.value, inclusive: true, threshold: thresholdValue, minimum_consecutive_samples: minimum };
    const windows = [
      { window: 'first_holdout', sample_count: source.first.length, runs: shuAlarmRuns(source.first, rule.direction, thresholdValue, minimum) },
      { window: 'first_generated', sample_count: source.second.length, runs: shuAlarmRuns(source.second, rule.direction, thresholdValue, minimum) }
    ];
    const blocks = windows.map((item, index) => {
      const section = document.createElement('section');
      const covered = item.runs.reduce((sum, run) => sum + run.samples, 0);
      const headline = t(`${item.runs.length} 次触发 · ${covered}/${item.sample_count} 步属于触发片段`,
        `${item.runs.length} triggers · ${covered}/${item.sample_count} steps in qualifying runs`);
      section.append(node('h3', source.labels[index]), node('p', headline));
      if (item.runs.length) {
        const list = document.createElement('ul');
        for (const run of item.runs) list.append(node('li', t(`第 ${run.start}–${run.end} 步 · 第 ${run.trigger} 步触发`,
          `Steps ${run.start}–${run.end} · triggers at step ${run.trigger}`)));
        section.append(list);
      } else section.append(node('p', t('这段窗口没有触发。', 'No alarm in this window.')));
      return section;
    });
    cards.replaceChildren(...blocks);
    notice.textContent = windows.map((item, i) => source.labels[i] + t(` ${item.runs.length} 次触发`, `: ${item.runs.length} triggers`)).join(t('；', '; '));
    evidence = { schema: 'shuprophet-demo-alarm-v1', source: 'built_in_synthetic_demo', dataset: source.demo, signal: source.signal,
      unit: source.unit, source_matrix_sha256: source.sourceDigest, windows_are_synchronized: false, rule, windows };
    paint();
  }
  function remember() {
    if (!source) return;
    rules.set(previous, [threshold.value, duration.value, direction.value]);
    refresh();
  }
  for (const control of [threshold, duration, direction]) control.addEventListener('input', remember);
  box.addEventListener('toggle', paint);
  get('alarm-export').addEventListener('click', () => {
    if (!evidence) return;
    const uri = URL.createObjectURL(new Blob([JSON.stringify(evidence, null, 2) + '\n'], { type: 'application/json' }));
    const anchor = document.createElement('a');
    anchor.href = uri;
    anchor.download = `shuprophet-${source.demo}-${source.signal}-alarm.json`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(uri), 2000);
  });
  return { update(next) {
    source = next;
    box.hidden = !next;
    if (!next) { previous = ''; refresh(); return; }
    const key = next.demo + ':' + next.signal;
    if (key !== previous) {
      const saved = rules.get(key);
      const midpoint = next.ticks[Math.floor(next.ticks.length / 2)];
      [threshold.value, duration.value, direction.value] = saved || [String(midpoint), '3', 'above'];
      threshold.min = String(next.bottom); threshold.max = String(next.top);
      previous = key;
    }
    get('alarm-unit').textContent = '(' + next.unit + ')';
    context.textContent = t(`${next.signalName} · 图示范围 ${next.bottom}–${next.top} ${next.unit} · 虚线标记阈值。`,
      `${next.signalName} · chart range ${next.bottom}–${next.top} ${next.unit} · dashed line marks the threshold.`);
    refresh();
  } };
})();
