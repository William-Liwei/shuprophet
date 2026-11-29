'use strict';
(() => {
  const { t } = ShuLocale;
  const get = id => document.getElementById(id);
  const dataset = get('dataset');
  const variable = get('variable');
  const buttons = Array.from(document.querySelectorAll('[data-phase]'));
  const phases = {
    discover: { title: '寻找代表工况', first: '低起点组代表曲线', second: '', line: 'train_curve' },
    generate: { title: '从训练窗口生成', first: '生成候选窗口', second: '', line: 'synthetic' },
    evaluate: { title: '留出对照', first: '留出窗口', second: '生成窗口', line: 'real' }
  };
  const phaseEnglish = {
    discover: { title: 'Find an example condition', first: 'Low-start group example', second: '' },
    generate: { title: 'Generate from training windows', first: 'Generated candidate', second: '' },
    evaluate: { title: 'Compare holdout', first: 'Held-out window', second: 'Generated window' }
  };
  const phaseFor = key => t(phases[key], {...phases[key],...phaseEnglish[key]});
  const demoName = key => t(DEMOS[key].name,key === 'energy' ? 'Energy-load example (synthetic)' : 'Equipment-sensor example (synthetic)');
  const variableName = channel => t(channel.name,{
    load: 'Load', air_temperature: 'Air temperature', vibration: 'Vibration', temperature: 'Temperature'
  }[channel.id]);
  const recipe = Object.freeze({
    window: 48,
    stride: 48,
    splitPercent: 80,
    rows: 1728,
    seed: 42,
    strength: 0.08,
    sets: {
      energy: {
        channels: [
          { id: 'load', name: '负载', unit: 'kW', ticks: [20,40,60,80,100], digits: 1 },
          { id: 'air_temperature', name: '气温', unit: '°C', ticks: [10,15,20,25,30], digits: 2 }
        ],
        fingerprint: '63ad3cd85b4aa6a66a7f7fc1a065c1e509ffa1c2b1b71bfafdb3467a888d4d41'
      },
      equipment: {
        channels: [
          { id: 'vibration', name: '振动', unit: 'mm/s', ticks: [0,1,2,3,4,5], digits: 2 },
          { id: 'temperature', name: '温度', unit: '°C', ticks: [10,15,20,25,30], digits: 2 }
        ],
        fingerprint: '3e617e31d3f260aaa1eb9167a26c38414b0f4471ae0b46a93061554d7f20d2ce'
      }
    }
  });
  const seriesKeys = {
    discover: ['training_representative'],
    generate: ['generated_window'],
    evaluate: ['holdout_window','generated_window']
  };
  const phaseMeaning = {
    discover: '曲线是低起点组的首个代表窗口，非均值曲线；各组窗口数由全部训练窗口统计。',
    generate: '曲线只展示第一个候选窗口，不是 64 个候选的汇总。',
    evaluate: '曲线只对照第一个留出窗口和第一个生成窗口。平均标准化分布距离按全部留出及生成窗口、两个变量计算，反映此配方下的整体分布差异，不是两条曲线的逐点误差。'
  };
  const meaningEnglish = {
    discover: 'The curve is the first representative window from the low-start group, not its mean. Group counts are calculated from all training windows.',
    generate: 'The curve shows only the first candidate window, not a summary of all 64 candidates.',
    evaluate: 'The curves compare the first held-out and generated windows. Mean standardized distribution distance uses both variables and all held-out and generated windows. It is a batch-level distribution measure, not pointwise error between the two curves.'
  };
  let phase = 'evaluate';
  const defaultView = Object.freeze({ demo: 'energy', signal: 'load', phase: 'evaluate' });
  const viewPrefix = '#workflow?';
  const owns = (container, key) => typeof key === 'string' && Object.hasOwn(container, key);
  const validView = raw => {
    const demo = owns(recipe.sets, raw?.demo) ? raw.demo : defaultView.demo;
    const channels = recipe.sets[demo].channels;
    return {
      demo,
      signal: channels.find(item => item.id === raw?.signal)?.id || channels[0].id,
      phase: owns(phases, raw?.phase) ? raw.phase : defaultView.phase
    };
  };
  function locationView() {
    const hash = window.location.hash;
    if (!hash.startsWith(viewPrefix) || hash.length > 320) return null;
    const params = new URLSearchParams(hash.slice(viewPrefix.length));
    const only = key => params.getAll(key).length === 1 ? params.get(key) : null;
    return validView({ demo: only('demo'), signal: only('signal'), phase: only('phase') });
  }
  const currentView = () => ({ demo: dataset.value, signal: recipe.sets[dataset.value].channels[Number(variable.value)].id, phase });
  const viewHash = view => viewPrefix + new URLSearchParams(view).toString();
  function applyView(raw) {
    const view = validView(raw);
    dataset.value = view.demo;
    variable.value = String(recipe.sets[view.demo].channels.findIndex(item => item.id === view.signal));
    phase = view.phase;
    updateVariableNames();
    update();
  }
  function writeHistory(push, hash) {
    try {
      const state = { ...window.history.state, shuprophetDemo: currentView() };
      if (push) window.history.pushState(state, '', hash);
      else window.history.replaceState(state, '');
    } catch {
      // Local links still work if the browser prevents history edits.
    }
  }
  function applyHistory(event) {
    const saved = locationView() || event.state?.shuprophetDemo;
    if (!saved) return;
    const next = validView(saved);
    if (viewHash(currentView()) !== viewHash(next)) applyView(next);
  }
  function shareView() {
    const view = currentView(), hash = viewHash(view) + t('','&lang=en');
    const base = new URL(window.location.href);
    const onWeb = base.protocol === 'https:' && !['localhost','127.0.0.1','[::1]'].includes(base.hostname);
    let chosen = hash;
    if (onWeb) {
      base.search = '';
      base.username = '';
      base.password = '';
      base.hash = hash;
      chosen = base.href;
    }
    const signal = recipe.sets[view.demo].channels.find(item => item.id === view.signal);
    get('share-context').textContent = demoName(view.demo) + ' · ' + variableName(signal) + ' (' + signal.unit + ') · ' + phaseFor(view.phase).title;
    get('share-url').value = chosen;
    get('share-status').textContent = '';
    get('share-label').textContent = onWeb ? t('当前样例链接','Current example link') : t('当前样例定位片段','Current example fragment');
    get('copy-sample-link').textContent = onWeb ? t('复制样例链接','Copy example link') : t('复制定位片段','Copy fragment');
    get('share-help').textContent = onWeb
      ? t('对方打开同一版本页面时会回到这组样例。链接只有样例选项，不包含文件或本机数据。','The link reopens this view on the same version of the page. It contains only demo settings, not files or local data.')
      : t('本地打开时只提供定位片段，不带本机路径。把它接在同一版本的 index.html 地址后即可返回这个视图。','Local copies share only the fragment, never a file path. Append it to the address of the same version of index.html.');
  }
  async function copySampleLink() {
    const field = get('share-url');
    const value = field.value;
    if (typeof navigator.clipboard?.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(value);
        if (field.value === value) get('share-status').textContent = t('已复制当前样例位置。','Current example location copied.');
        return;
      } catch {
        // A read-only selectable field works in browsers with clipboard restrictions.
      }
    }
    if (field.value === value) {
      field.focus();
      field.select();
      get('share-status').textContent = t('已选中样例位置，可手动复制。','Location selected. Copy it manually.');
    }
  }
  function describePoints(d, p, channel, first, second) {
    const set = recipe.sets[dataset.value];
    const points = first.map((value, i) => second.length ? [i+1, value, second[i]] : [i+1, value]);
    const series = [p.first, ...(p.second ? [p.second] : [])];
    const headings = [t('步','Step'), ...series.map(name => name + t('（',' (') + channel.unit + t('）',')'))];
    const makeCell = (type, text, scope) => {
      const cell = document.createElement(type);
      cell.textContent = String(text);
      if (scope) cell.scope = scope;
      return cell;
    };
    get('value-caption').textContent = demoName(dataset.value) + ' · ' + variableName(channel) + ' · ' + p.title + ' · ' + points.length + t(' 个采样点',' sample points');
    get('value-head').replaceChildren(...headings.map(name => makeCell('th',name,'col')));
    const rows = document.createDocumentFragment();
    for (const [step,...values] of points) {
      const row = document.createElement('tr');
      row.append(makeCell('th',step,'row'),...values.map(value => makeCell('td',value)));
      rows.append(row);
    }
    get('value-rows').replaceChildren(rows);
    get('value-rows').closest('.value-scroll').scrollTop = 0;
    get('series-scope').textContent = t('当前图：','In the chart: ') + variableName(channel) + t('（',' (') + channel.unit + t('）',')') + ' · ' + series.length + t(' 条曲线 · ',' curves · ') + points.length + t(' 步',' steps');
    get('point-count').textContent = points.length + t(' 步样例','-step example');
    const header = ['demo','source_kind','phase','variable_id','variable','unit','step',...seriesKeys[phase]];
    const csv = [header, ...points.map(point => [dataset.value,'synthetic_demo',phase,channel.id,channel.name,channel.unit,...point])]
      .map(line => line.join(',')).join('\r\n') + '\r\n';
    const csvLink = get('series-download');
    csvLink.download = 'shuprophet-' + dataset.value + '-' + phase + '-' + channel.id + '.csv';
    csvLink.href = 'data:text/csv;charset=utf-8,' + encodeURIComponent('\uFEFF' + csv);
    get('recipe-source').textContent = t('内置合成 · ','Built-in synthetic · ') + recipe.rows.toLocaleString(t('zh-CN','en-US')) + t(' 点 · ',' points · ') + set.channels.map(item => variableName(item) + t('（',' (') + item.unit + t('）',')')).join(' / ');
    get('recipe-split').textContent = t('按原始顺序 ','Original-order ') + recipe.splitPercent + '% / ' + (100 - recipe.splitPercent) + t('% 切分后分别取窗 · ','% split before windowing · ') + d.train + ' / ' + d.hold + t(' 窗',' windows');
    get('recipe-window').textContent = recipe.window + ' / ' + recipe.stride + t(' 步',' steps');
    get('recipe-generation').textContent = t('整体分布 · ','Overall distribution · ') + d.count + t(' 窗 · 种子 ',' windows · seed ') + recipe.seed + t(' · 扰动系数 ',' · perturbation strength ') + recipe.strength;
    get('recipe-meaning').textContent = t(phaseMeaning[phase],meaningEnglish[phase]) + t(' 留出不参与分组或生成；不是现场数据或下游效果验证。',' The holdout is excluded from grouping and generation. This is not field data or a downstream performance result.');
    get('recipe-digest').textContent = set.fingerprint;
  }
  const pointBox = get('point-inspector'), slider = get('point-slider');
  let plotted = null;
  function paintPoint() {
    if (!plotted) return;
    const { first, second, projectY, p, channel } = plotted;
    const step = +slider.value, i = step - 1;
    const x = 36 + i * 540 / Math.max(1, first.length - 1);
    const track = get('point-track');
    track.setAttribute('visibility',pointBox.open ? 'visible' : 'hidden');
    const [line,dotA,dotB] = track.children;
    line.setAttribute('x1',x);line.setAttribute('x2',x);
    for (const [dot,values] of [[dotA,first],[dotB,second]]) {
      dot.setAttribute('visibility',values.length && pointBox.open ? 'visible' : 'hidden');
      if(values.length){dot.setAttribute('cx',x);dot.setAttribute('cy',projectY(values[i]));}
    }
    get('point-summary').textContent = t('检查单个采样点','Inspect an individual sample point');
    get('point-slider-label').textContent = t('采样步','Sample step');
    const label = t('第 ','Step ') + step + t(' 步','') + ' / ' + first.length;
    slider.setAttribute('aria-valuetext',label);
    const val = n => String(n) + ' ' + channel.unit;
    const delta = second.length ? Number((second[i] - first[i]).toFixed(7)) : null;
    get('point-readout').textContent = label + ' · ' + p.first + ' ' + val(first[i]) +
      (second.length ? ' · ' + p.second + ' ' + val(second[i]) + t(' · 差值 ',' · Difference ') + (delta > 0 ? '+' : '') + val(delta) : '');
    get('point-largest').hidden = !second.length;
    get('point-largest').textContent = t('跳到差值最大点','Jump to largest difference');
    get('point-explanation').textContent = second.length
      ? t('差值为生成减留出，仅比较图中这两个不配对的窗口；不能当作预测误差。','Difference is generated minus held-out, for these two unpaired windows only; it is not forecast error.')
      : t('此阶段只有一条曲线，不计算差值。','This stage has one curve, so no difference is calculated.');
  }
  slider.addEventListener('input',paintPoint);
  pointBox.addEventListener('toggle',paintPoint);
  get('point-largest').addEventListener('click',()=>{
    if (!plotted?.second.length) return;
    const { first,second } = plotted;
    let selected = 0;
    for(let i=1;i<first.length;i++)if(Math.abs(second[i]-first[i])>Math.abs(second[selected]-first[selected]))selected=i;
    slider.value=String(selected+1);
    paintPoint();
    slider.focus({ preventScroll:true });
  });
  function update() {
    const d = DEMOS[dataset.value];
    const p = phaseFor(phase);
    const set = recipe.sets[dataset.value];
    const channelIndex = Number(variable.value);
    const channel = set.channels[channelIndex];
    const first = d[p.line].map(values => values[channelIndex]);
    const second = phase === 'evaluate' ? d.synthetic.map(values => values[channelIndex]) : [];
    // Display domains are calibrated to include all three precomputed example
    // curves. A phase change never rescales the selected signal.
    const bottom = channel.ticks[0], top = channel.ticks.at(-1);
    const projectY = v => 12 + (top - v) * 198 / (top - bottom);
    const path = values => values.map((v, i) => {
      const x = 36 + i * 540 / (first.length - 1);
      return (i ? 'L' : 'M') + x.toFixed(1) + ' ' + projectY(v).toFixed(1);
    }).join(' ');
    get('wave').dataset.yMin = bottom;
    get('wave').dataset.yMax = top;
    get('series-a').setAttribute('d', path(first));
    get('series-b').setAttribute('d', path(second));
    get('area').setAttribute('d', path(first) + ' L576 210 L36 210 Z');
    const ticks = get('ticks');
    const gridLine = (y, value) => {
      const axis = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      axis.setAttribute('d', 'M36 ' + y + 'H576');
      axis.setAttribute('stroke', '#283452');
      const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      label.setAttribute('x', '31');
      label.setAttribute('y', String(y));
      label.setAttribute('text-anchor', 'end');
      label.setAttribute('dominant-baseline', 'middle');
      label.textContent = String(value);
      return [axis, label];
    };
    ticks.replaceChildren(...channel.ticks.flatMap(value => gridLine(projectY(value), value)));
    get('chart-heading').textContent = p.title;
    get('chart-variable').textContent = variableName(channel);
    get('chart-unit').textContent = channel.unit;
    get('chart-name').textContent = demoName(dataset.value) + ' · ' + variableName(channel) + ' · ' + p.title;
    const summary = values => Math.min(...values).toFixed(channel.digits) + t(' 至 ',' to ') + Math.max(...values).toFixed(channel.digits) + ' ' + channel.unit;
    const domainText = bottom + t(' 至 ',' to ') + top + ' ' + channel.unit;
    get('chart-desc').textContent = t('内置合成样例，','Built-in synthetic example, ') + first.length + t(' 步，固定纵轴 ',' steps, fixed y-axis ') + domainText + t('。','. ') + p.first + t('范围 ',' range ') + summary(first)
      + (p.second ? t('；','; ') + p.second + t('范围 ',' range ') + summary(second) : '') + t('。','.');
    get('chart-scope').textContent = t('图中：','In the chart: ') + variableName(channel) + (p.second ? t('，各取首个留出与生成窗口',', the first held-out and generated windows') : t('，只展示一个窗口',', one window only'))
      + t('。固定纵轴 ','. Fixed y-axis: ') + domainText + t('，不随阶段变化。',', identical across stages.');
    get('legend-a').textContent = p.first;
    get('legend-b').textContent = p.second;
    get('legend-extra').hidden = !p.second;
    get('metric').textContent = phase === 'discover'
      ? d.train + t(' 个训练窗口 · 三组窗口数量：',' training windows · group counts: ') + d.modes.join(' / ')
      : phase === 'generate'
        ? d.count + t(' 个生成候选 · 整体分布 · 固定种子 ',' generated candidates · overall distribution · fixed seed ') + recipe.seed
        : d.hold + t(' 个独立留出窗口 · ',' held-out windows · ') + d.count + t(' 个生成候选 · 平均标准化分布距离 ',' generated candidates · mean standardized distribution distance ') + d.evaluation.toFixed(3);
    get('metric-scope').textContent = phase === 'evaluate'
      ? t('批次指标：使用两个变量及全部 ','Batch metric: both variables and all ') + d.hold + t(' 个留出和 ',' held-out and ') + d.count + t(' 个生成窗口，不随图中变量切换。',' generated windows; changing the plotted variable does not affect it.')
      : phase === 'discover'
        ? t('批次统计：全部 ','Batch statistic: all ') + d.train + t(' 个训练窗口，按 ',' training windows, grouped by the first ') + variableName(set.channels[0]) + t(' 的起始值分组。',' value.')
        : t('批次设置：生成 ','Batch settings: ') + d.count + t(' 个候选；图中只展示其中第一个窗口。',' generated candidates; the chart shows only the first.');
    plotted = { first, second,projectY,p,channel };
    slider.max = String(first.length);
    paintPoint();
    describePoints(d, p, channel, first, second);
    shareView();
    if (typeof ShuAlarm !== 'undefined') ShuAlarm.update(phase === 'evaluate' ? {
      demo: dataset.value, signal: channel.id, signalName: variableName(channel), unit: channel.unit,
      sourceDigest: set.fingerprint, first, second, bottom, top, ticks: channel.ticks, projectY, labels: [p.first, p.second]
    } : null);
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.phase === phase));
  }
  function updateVariableNames() {
    dataset.options[0].textContent = t('能源负荷','Energy load');
    dataset.options[1].textContent = t('设备传感器','Equipment sensors');
    for (const [i, item] of recipe.sets[dataset.value].channels.entries()) {
      variable.options[i].textContent = variableName(item) + ' · ' + item.unit;
    }
  }
  function updateFromControl() {
    updateVariableNames();
    update();
    const hash = viewHash(currentView());
    if (window.location.hash !== hash) writeHistory(true, hash);
  }
  dataset.addEventListener('change', updateFromControl);
  variable.addEventListener('change', updateFromControl);
  for (const button of buttons) button.addEventListener('click', () => {
    if (phase === button.dataset.phase) return;
    phase = button.dataset.phase;
    updateFromControl();
  });
  window.addEventListener('popstate', applyHistory);
  window.addEventListener('hashchange', applyHistory);
  const initial = locationView();
  applyView(initial || defaultView);
  writeHistory(false);
  if (initial) window.requestAnimationFrame(() => get('workflow').scrollIntoView({ behavior: 'instant' }));
  get('copy-sample-link').addEventListener('click', copySampleLink);
  variable.closest('label').hidden = false;
  pointBox.hidden = false;
  get('proof').hidden = false;
  get('lab-share').hidden = false;
  ShuLocale.onChange(() => {
    const scroll = get('value-rows').closest('.value-scroll');
    const offset = scroll.scrollTop;
    updateVariableNames();
    update();
    scroll.scrollTop = offset;
    get('copy-status').textContent = '';
  });
  const copy = get('copy');
  if (navigator.clipboard) {
    copy.hidden = false;
    copy.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(get('commands').textContent); get('copy-status').textContent = t('已复制。','Copied.'); }
      catch { get('copy-status').textContent = t('未能自动复制，请选中上方命令后复制。','Copy did not run automatically. Select the commands above and copy them manually.'); }
    });
  }
})();
