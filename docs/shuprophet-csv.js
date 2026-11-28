'use strict';

// Deliberately client-only and conservative: no requests, storage, field echo or uploads.
// Basic upload and discovery limits as of the version documented for this landing page.
const BasicCsvPreflight = (() => {
  const limits = Object.freeze({
    fileBytes: 2 * 1024 * 1024, rows: 20000, minRows: 24, columns: 16,
    trainFraction: .8, minTrain: 3, minHoldout: 1, maxWindows: 180
  });
  const timeNames = new Set(['time','timestamp','datetime','date','时间','日期']);
  const number = /^[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?$/;
  const numericTime = /^([+-]?)([0-9]{1,24})(?:\.([0-9]{1,12}))?$/;
  const isoTime = /^([0-9]{4})-([0-9]{2})-([0-9]{2})(?:[T ]([0-9]{2}):([0-9]{2})(?::([0-9]{2})(?:[.,]([0-9]{1,6}))?)?(Z|[+-][0-9]{2}:[0-9]{2})?)?$/;
  class CsvIssue extends Error { constructor(chinese, english) { super(chinese); this.english = english; } }
  function readRows(text, onRow) {
    let fields = [], value = '', mode = 'start', line = 1, recordAt = 1, started = false;
    function field() {
      if (fields.length >= limits.columns + 1) throw new CsvIssue('第 ' + recordAt + ' 行的列数过多。最多 16 个数值列和 1 个时间列。', 'Row ' + recordAt + ' has too many columns. Use up to 16 numeric columns and one time column.');
      fields.push(value); value = ''; mode = 'start';
    }
    function row() {
      if (started) { field(); onRow(fields, recordAt); }
      fields = []; value = ''; mode = 'start'; started = false;
    }
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      const isNewline = ch === '\r' || ch === '\n';
      if (mode === 'quoted') {
        if (ch === '"') {
          if (text[i + 1] === '"') { value += '"'; i++; }
          else mode = 'closed';
        } else {
          value += ch;
          if (isNewline) {
            if (ch === '\r' && text[i + 1] === '\n') value += text[++i];
            line++;
          }
        }
        continue;
      }
      if (isNewline) {
        row();
        if (ch === '\r' && text[i + 1] === '\n') i++;
        recordAt = ++line;
        continue;
      }
      started = true;
      if (ch === ',') { field(); continue; }
      if (mode === 'closed' || (ch === '"' && mode !== 'start')) {
        throw new CsvIssue('第 ' + line + ' 行的引号或分隔符格式不正确。请用逗号分列、成对双引号包裹含逗号的内容。', 'Row ' + line + ' has invalid quoting or delimiters. Use commas between fields and quote fields that contain commas.');
      }
      if (ch === '"') mode = 'quoted';
      else { value += ch; mode = 'plain'; }
    }
    if (mode === 'quoted') throw new CsvIssue('第 ' + recordAt + ' 行起的带引号字段未闭合。', 'A quoted field starting on row ' + recordAt + ' is not closed.');
    row();
  }
  function timeKey(value) {
    const text = value.trim(), numeric = numericTime.exec(text);
    if (numeric) {
      const [ ,sign,whole,decimal=''] = numeric;
      return ['numeric', BigInt(whole + decimal.padEnd(12,'0')) * (sign === '-' ? -1n : 1n)];
    }
    const iso = isoTime.exec(text);
    if (!iso) return null;
    const [,yr,mo,dy,hr='00',mi='00',sc='00',fraction='',zone=''] = iso;
    const y=Number(yr), m=Number(mo), d=Number(dy), h=Number(hr), i=Number(mi), s=Number(sc);
    if (y<1 || m<1 || m>12 || d<1 || d>31 || h>23 || i>59 || s>59) return null;
    const utc = new Date(0);
    utc.setUTCFullYear(y,m-1,d);
    utc.setUTCHours(h,i,s,0);
    if (utc.getUTCDate() !== d) return null;
    let offset = 0;
    if (zone && zone !== 'Z') {
      const hours=Number(zone.slice(1,3)), minutes=Number(zone.slice(4));
      if (hours>23 || minutes>59) return null;
      offset=(hours*60+minutes)*(zone.startsWith('-')?-1:1);
    }
    return [zone ? 'iso-aware' : 'iso-naive', BigInt(utc.valueOf()-offset*60000)*1000n + BigInt(fraction.padEnd(6,'0'))];
  }
  function inspect(bytes) {
    if (!bytes.byteLength) throw new CsvIssue('文件为空。请先保存表头和数据行。', 'The file is empty. Save a header and data rows first.');
    if (bytes.byteLength>limits.fileBytes) throw new CsvIssue('文件超过 2 MiB。请按时间段拆成较小的文件再检查。', 'The file exceeds 2 MiB. Split it into smaller time ranges and check again.');
    let text;
    try { text = new TextDecoder('utf-8',{fatal:true}).decode(bytes); }
    catch { throw new CsvIssue('文件不是有效的 UTF-8。另存为 UTF-8 CSV 后再试。', 'This file is not valid UTF-8. Save it as UTF-8 CSV and try again.'); }
    if (text.includes('\u0000')) throw new CsvIssue('检测到 NUL 字符。请另存为普通 UTF-8 CSV。', 'The file has a NUL character. Save it as plain UTF-8 CSV.');
    let width = 0, timeColumn = -1, rows = 0, timeKind = '', previous, firstGap, uncertain = false, unordered = 0, irregular = false;
    readRows(text,(fields,line) => {
      if (!width) {
        width = fields.length;
        const unique = new Set(fields);
        if (unique.size !== width || fields.some(name=>!name.trim() || [...name].length>80)) {
          throw new CsvIssue('表头不可为空、重复或超过 80 字符。请给每列使用唯一名称。', 'Headers must be nonempty, unique, and at most 80 characters.');
        }
        const times = fields.map((name,i)=>timeNames.has(name.trim().toLowerCase())?i:-1).filter(i=>i>=0);
        if (times.length>1) throw new CsvIssue('只能有一个时间列。请保留用于排序的那一列。', 'Keep only one time column for ordering.');
        timeColumn=times[0] ?? -1;
        if (width-(timeColumn<0?0:1)<1 || width-(timeColumn<0?0:1)>limits.columns) {
          throw new CsvIssue('至少 1 个且最多 16 个数值变量；时间列不算数值变量。', 'Use 1–16 numeric variables. The time column does not count as a numeric variable.');
        }
        return;
      }
      if (++rows>limits.rows) throw new CsvIssue('有效数据超过 20,000 行。请截取所需时间段。', 'There are more than 20,000 data rows. Select a shorter time range.');
      if (fields.length!==width) throw new CsvIssue('第 ' + line + ' 行有 ' + fields.length + ' 列，表头有 ' + width + ' 列。请检查分隔符或漏填字段。', 'Row ' + line + ' has ' + fields.length + ' columns; the header has ' + width + '. Check the delimiters or missing fields.');
      for (const [i,field] of fields.entries()) {
        if (i===timeColumn) {
          if (!uncertain) {
            const key=timeKey(field);
            if (!key || (timeKind&&timeKind!==key[0])) uncertain=true;
            else {
              timeKind=key[0];
              if (previous!==undefined) {
                const gap=key[1]-previous;
                if (gap<=0n && !unordered) unordered=line;
                if (firstGap===undefined) firstGap=gap;
                else if (gap!==firstGap) irregular=true;
              }
              previous=key[1];
            }
          }
          continue;
        }
        const cell=field.trim();
        if (!number.test(cell) || !Number.isFinite(Number(cell)) || Math.abs(Number(cell))>1e15) {
          throw new CsvIssue('第 ' + line + ' 行第 ' + (i+1) + ' 列不是有限的普通数值，或超出 ±10¹⁵ 范围。请处理空值、文本或极端值。', 'Row ' + line + ', column ' + (i+1) + ' needs a finite number within ±10¹⁵. Check for blanks, text, or extreme values.');
        }
      }
    });
    if (!width) throw new CsvIssue('没有读到表头。请保存为含表头的逗号分隔文件。', 'No header was found. Save a comma-separated file with a header.');
    if (rows<limits.minRows) throw new CsvIssue('只有 ' + rows + ' 个有效数据行；基础版至少需要 24 行。', 'The file has only ' + rows + ' data rows. Basic needs at least 24.');
    if (timeColumn>=0 && !uncertain && unordered) {
      throw new CsvIssue('从第 ' + unordered + ' 行发现时间倒序或重复。请按由早到晚排序并处理重复；本页不会改写文件。', 'Time goes backward or repeats at row ' + unordered + '. Sort earliest to latest and address duplicates. This page does not modify the file.');
    }
    return { rows, variables: width-(timeColumn<0?0:1), time: timeColumn<0 ? 'absent' : uncertain ? 'unverified' : irregular ? 'irregular' : 'regular' };
  }
  function estimate(rows, window, stride) {
    const trainRows=Math.floor(rows*limits.trainFraction);
    const holdRows=rows-trainRows;
    const slots=length=>length<window?0:Math.min(limits.maxWindows,Math.floor((length-window)/stride)+1);
    const train=slots(trainRows), holdout=slots(holdRows);
    return { trainRows, holdRows, train, holdout, usable: train>=limits.minTrain && holdout>=limits.minHoldout };
  }
  function suggestion(rows, window, stride) {
    if (estimate(rows,window,stride).usable) return null;
    for (let w=window; w>=8; w--) {
      const s=Math.min(w,stride);
      if (estimate(rows,w,s).usable) return { window:w, stride:s };
    }
    // Stride 1 maximizes valid windows within either side without crossing the split.
    if (estimate(rows,8,1).usable) return { window:8, stride:1 };
    let minimum=rows;
    while (minimum<=limits.rows && !estimate(minimum,window,stride).usable) minimum++;
    return { minimum };
  }
  function fixture() {
    const rows=['timestamp,load_kw,temperature_c'];
    for (let i=0;i<240;i++) rows.push([i,+(12+2*Math.sin(i/7)).toFixed(4),+(21+1.5*Math.cos(i/14)).toFixed(4)].join(','));
    return rows.join('\r\n')+'\r\n';
  }
  return { inspect, estimate, suggestion, fixture, limits, CsvIssue };
})();

if (typeof document !== 'undefined') (() => {
  const { t }=ShuLocale;
  const q=id=>document.getElementById(id);
  const pane=q('csv-preflight');
  if (!pane) return;
  const core=BasicCsvPreflight, picker=q('local-csv'), windowInput=q('csv-window'), strideInput=q('csv-stride');
  let token=0, current=null, fit=null;
  const formatted=n=>n.toLocaleString(t('zh-CN','en-US'));
  let status = ['尚未选择文件。','No file selected.'];
  function showStatus(zh,en) {
    if (zh !== undefined) status=[zh,en];
    q('csv-status').textContent=t(...status);
  }
  function show(model) {
    current=model;
    q('csv-summary').hidden=!model;
    q('csv-estimate').hidden=!model;
    if (!model) { fit=null; return; }
    q('csv-rows').textContent=formatted(model.rows);
    q('csv-variables').textContent=formatted(model.variables);
    q('csv-time').textContent={
      absent:t('无时间列 · 按原始行序','No time column · original row order'),
      unverified:t('时间格式未识别 · 请在本地引擎复核','Time format not recognized · confirm in the local engine'),
      regular:t('严格升序 · 间隔均匀','Strictly increasing · regular intervals'),
      irregular:t('严格升序 · 间隔不均匀，按步数切窗','Strictly increasing · irregular intervals; windows count steps')
    }[model.time];
    renderEstimate();
  }
  function renderEstimate() {
    fit=null;
    q('csv-use-fit').hidden=true;
    if (!current) return;
    const w=windowInput.valueAsNumber,s=strideInput.valueAsNumber;
    if (!Number.isInteger(w) || w<8 || w>256 || !Number.isInteger(s) || s<1 || s>256) {
      q('csv-split').textContent='';
      q('csv-advice').textContent=t('请输入整数。窗口长度 8–256；步长 1–256。','Enter whole numbers. Window: 8–256. Stride: 1–256.');
      return;
    }
    const result=core.estimate(current.rows,w,s);
    q('csv-split').textContent=t('80% / 20% 按行切分：训练 ','80% / 20% split by row: train ') + formatted(result.trainRows) + t(' 行 → ',' rows → ') + result.train
      + t(' 窗；留出 ',' windows; holdout ') + formatted(result.holdRows) + t(' 行 → ',' rows → ') + result.holdout
      + t(' 窗。每侧最多 180 窗。',' windows. Up to 180 windows on each side.');
    if (result.usable) {
      q('csv-advice').textContent=t('满足基础版窗口数量门槛（至少 3 个训练窗、1 个留出窗）。运行时请选择 1–2 个数值变量。','Meets the Basic minimum of 3 train windows and 1 holdout window. Choose 1–2 numeric variables when you run.');
    } else {
      fit=core.suggestion(current.rows,w,s);
      q('csv-advice').textContent=t('窗口不足。','Not enough windows. ') + (fit?.window
        ? t('可试窗口长度 ','Try window length ') + fit.window + t('、步长 ',', stride ') + fit.stride + t('；仍需在本地确认设置。','; confirm the settings in your local engine.')
        : t('保持当前参数需要至少 ','The current settings need at least ') + formatted(fit.minimum) + t(' 个有效行。',' data rows.'));
      q('csv-use-fit').hidden=!fit?.window;
    }
  }
  async function choose(file) {
    const run=++token;
    show(null);
    if (!file) { showStatus('尚未选择文件。','No file selected.'); return; }
    showStatus('正在本地检查…','Checking locally…');
    try {
      if (!/\.csv$/i.test(file.name)) throw new core.CsvIssue('请选择 .csv 文件，而不是表格工作簿。', 'Choose a .csv file, not a spreadsheet workbook.');
      if (file.size>core.limits.fileBytes) throw new core.CsvIssue('文件超过 2 MiB。请按时间段拆成较小的文件再检查。', 'The file exceeds 2 MiB. Split it into smaller time ranges and check again.');
      const bytes=await file.arrayBuffer();
      if (run!==token) return;
      const model=core.inspect(bytes);
      showStatus('基本格式通过。未修改文件，未运行模型。','Basic format checks passed. No files were modified and no model ran.');
      show(model);
    } catch (error) {
      if (run!==token) return;
      if (error instanceof core.CsvIssue) showStatus(error.message,error.english);
      else showStatus('浏览器未能读取所选文件。请重新选取或直接在本地工作台检查。','The browser could not read the file. Select it again or check it directly in your local workbench.');
    }
  }
  picker.addEventListener('change',()=>{
    q('csv-clear').hidden=!picker.files?.length;
    choose(picker.files?.[0]);
  });
  q('csv-clear').addEventListener('click',()=>{
    picker.value='';
    q('csv-clear').hidden=true;
    choose(null);
    picker.focus();
  });
  for (const input of [windowInput,strideInput]) input.addEventListener('input',renderEstimate);
  q('csv-use-fit').addEventListener('click',()=>{
    if (!fit?.window) return;
    windowInput.value=String(fit.window); strideInput.value=String(fit.stride);
    renderEstimate(); windowInput.focus();
  });
  const link=q('csv-fixture');
  link.download='shuprophet-practice-synthetic.csv';
  link.href='data:text/csv;charset=utf-8,'+encodeURIComponent(core.fixture());
  ShuLocale.onChange(() => { showStatus(); show(current); });
  pane.hidden=false;
})();
