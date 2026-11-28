'use strict';
(() => {
  const get = id => document.getElementById(id);
  const dataset = get('dataset');
  const buttons = Array.from(document.querySelectorAll('[data-phase]'));
  const phases = {
    discover: { title: '寻找代表工况', first: '低起点组代表曲线', second: '', line: 'train_curve' },
    generate: { title: '从训练窗口生成', first: '生成候选窗口', second: '', line: 'synthetic' },
    evaluate: { title: '留出对照', first: '留出窗口', second: '生成窗口', line: 'real' }
  };
  let phase = 'evaluate';
  function update() {
    const d = DEMOS[dataset.value];
    const p = phases[phase];
    const first = d[p.line].map(values => values[0]);
    const second = phase === 'evaluate' ? d.synthetic.map(values => values[0]) : [];
    const low = Math.min(...first, ...second), high = Math.max(...first, ...second);
    const pad = (high - low || 1) * 0.08;
    const bottom = low - pad, top = high + pad;
    const path = values => values.map((v, i) => {
      const x = 36 + i * 540 / (first.length - 1);
      const y = 12 + (top - v) * 198 / (top - bottom);
      return (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1);
    }).join(' ');
    get('series-a').setAttribute('d', path(first));
    get('series-b').setAttribute('d', path(second));
    get('area').setAttribute('d', path(first) + ' L576 210 L36 210 Z');
    const ticks = get('ticks'); ticks.replaceChildren();
    for (const f of [0.08, 0.5, 0.92]) {
      const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      label.setAttribute('x', '31'); label.setAttribute('y', String(16 + 198*f));
      label.setAttribute('text-anchor', 'end');
      label.textContent = (top - f*(top-bottom)).toFixed(d.unit === 'kW' ? 0 : 1);
      ticks.append(label);
    }
    get('chart-heading').textContent = p.title;
    get('chart-unit').textContent = d.unit;
    get('chart-name').textContent = d.name + ' · ' + p.title;
    get('chart-desc').textContent = p.first + (p.second ? '与' + p.second + '的曲线，均为合成样例实验。' : '，共 48 步。');
    get('legend-a').textContent = p.first;
    get('legend-b').textContent = p.second;
    get('legend-extra').hidden = !p.second;
    get('metric').textContent = phase === 'discover'
      ? d.train + ' 个训练窗口 · 三组占比由 ' + d.modes.join(' / ') + ' 个窗口构成'
      : phase === 'generate'
        ? d.count + ' 个生成候选 · 整体分布 · 固定种子 42'
        : d.hold + ' 个独立留出窗口 · ' + d.count + ' 个生成候选 · 平均标准化分布距离 ' + d.evaluation.toFixed(3);
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.phase === phase));
  }
  dataset.addEventListener('change', update);
  for (const button of buttons) button.addEventListener('click', () => { phase = button.dataset.phase; update(); });
  update();
  const copy = get('copy');
  if (navigator.clipboard) {
    copy.hidden = false;
    copy.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(get('commands').textContent); get('copy-status').textContent = '已复制。'; }
      catch { get('copy-status').textContent = '未能自动复制，请选中上方命令后复制。'; }
    });
  }
})();
