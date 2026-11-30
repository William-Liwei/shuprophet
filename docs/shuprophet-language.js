'use strict';

// Static Chinese HTML remains the progressively enhanced fallback.
const ShuLocale = (() => {
  const english =
    {
      "deck-start":"Get started",
      "deck-terminal":"View quick-start commands",
      "deck-footer-info":"Project information",
      "deck-footer-project":"Project home",
      "deck-nudges":"Presentation navigation",
      "deck-prev-screen":"Previous screen",
      "deck-next-screen":"Next screen",
      "deck-extras":"Lab tools: alarm, point inspector and downloads",
      "deck-v2-title":"Find the shape of time",
      "deck-v2-lede":"Find rare conditions, generate candidates, and validate them on a real-data holdout.",
      "deck-v2-context":"A time-series data studio for energy and industry.",
      "deck-v2-cta":"Run the demo",
      "deck-cue-aria":"Explore the interactive demo",
      "deck-cue-scroll":"Scroll to explore",
      "deck-cue-swipe":"Swipe to explore",
      "deck-v2-caption":"Time-series structure illustration",
      "deck-hero-kicker":"Time-series data studio for energy and industry",
      "deck-hero-line1":"The signal",
      "deck-hero-line2":"is in the timing.",
      "deck-hero-description":"Find rare operating conditions, generate candidates, and use a holdout to see which data is worth adding.",
      "deck-watch":"See how a signal trips an alarm",
      "deck-trace-a":"Isolated crossings",
      "deck-trace-b":"Consecutive crossings",
      "deck-signal-note":"Illustration: both signals cross six times. The rule fires at the third consecutive crossing.",
      "deck-replay":"Replay",
      "deck-nav-label":"Presentation chapters",
      "deck-opening":"Opening",
      "deck-demo":"Interactive demo",
      "deck-product":"Workflow",
      "deck-research":"Research",
      "deck-prev":"Previous",
      "deck-next":"Next",
      "deck-engine-name":"ShuProphet Engine · Basic",
      "deck-engine-note":"Explore a sample from the Basic engine. The papers and their research code are linked above.",

      "skip": "Skip to main content",
      "nav-product": "Product",
      "nav-demo": "Demo",
      "nav-research": "Research",
      "hero-label": "Time-series experiment workbench",
      "hero-first": "See the gaps",
      "hero-second": "Test the value",
      "hero-stop": ".",
      "hero-lede": "Critical operating conditions can be rare. ShuProphet helps you find gaps, generate candidate samples, and test them against held-out data before deciding whether to use them.",
      "hero-try": "Explore the interactive demo",
      "hero-local": "Run locally",
      "visual-note": "Concept illustration, not experimental data",
      "journey-kicker": "FIELD GUIDE",
      "journey-title": "Start with a job to do.",
      "journey-intro": "Choose a goal and jump to the right example or local step. Each route tells you what evidence to look for and what it cannot prove.",
      "journey-shortcut": "Pick a starting point \u2193",
      "journey-coverage-title": "Check a rare operating condition",
      "journey-coverage-short": "Start with structure discovery",
      "journey-coverage-fit": "Use this if you have equipment time series and want to find a representative window and check group support.",
      "journey-coverage-limit": "A group is not an automatic fault label, and its proportion is not a fault rate.",
      "journey-coverage-step1": "Open structure discovery for the equipment vibration example. The plotted curve represents one low-start window; group totals come from all training windows.",
      "journey-coverage-step2": "On your data, check time order and sampling intervals first. In the local Discover view, retain the source fingerprint, window length, and stride.",
      "journey-coverage-step3": "Record the condition you care about, the training group count, and whether independent holdout support exists. Keep the status unknown if support is insufficient.",
      "journey-coverage-link": "See equipment vibration discovery",
      "journey-csv-title": "Try your own CSV",
      "journey-csv-short": "Start with the local preflight",
      "journey-csv-fit": "Use this if you have a small numeric time-series file and want to run it locally without sending the source file to this project page.",
      "journey-csv-limit": "Preflight checks format and estimates windows; it does not import the file or verify data quality.",
      "journey-csv-step1": "Select a CSV or the synthetic practice file on this page. Inspect time order, numeric fields, and the train/holdout window estimate.",
      "journey-csv-step2": "In the local Basic workbench open Datasets and explicitly import the same file. Confirm the column names, row count, and source fingerprint.",
      "journey-csv-step3": "Run Discover with a recipe that leaves a valid holdout. If training or holdout support is insufficient, adjust the windows before generation.",
      "journey-csv-link": "Open CSV preflight and local startup",
      "journey-audit-title": "Hand results to a reviewer",
      "journey-audit-short": "Start with held-out evidence",
      "journey-audit-fit": "Use this if someone needs a traceable source, recipe, held-out evidence, and a portable archive, not just an image.",
      "journey-audit-limit": "Similar curves do not establish downstream gains. Synthetic data is not automatically anonymous; review its contents before sharing.",
      "journey-audit-step1": "Open the energy-load holdout recipe. Distinguish the single displayed comparison from the batch statistic across both signals and all windows.",
      "journey-audit-step2": "In local Evaluate, verify independent holdout support, source, and random seed. Download the complete bundle from that same run.",
      "journey-audit-step3": "Unzip and read report.html. Check the source, experiment settings, and content checksums against manifest.json, then record caveats and sharing permission.",
      "journey-audit-link": "See the energy-load holdout recipe",
      "journey-download": "Download blank review checklist",
      "journey-printed": "Open the local address printed in your terminal. The first build downloads dependencies.",
      "journey-prebuilt": "Already have a frontend build? Skip reinstallation",
      "journey-prebuilt-note": "Run this from the unpacked project directory. If it has no build, use the first-run command above.",
      "product-kicker": "Product workflow",
      "product-first": "From missing data",
      "product-second": "to an auditable experiment.",
      "product-description": "Find the patterns that may be missing before choosing how to fill the gap. Keep the source and configuration at each stage so the team can work from the same evidence.",
      "discover-title": "Discover structure",
      "discover-description": "Review representative curves and group proportions by window to spot underrepresented conditions.",
      "generate-title": "Generate candidates",
      "generate-description": "Generate independent samples from the overall distribution or a selected pattern. Keep the settings and random seed.",
      "evaluate-title": "Compare holdout",
      "evaluate-description": "Use held-out data excluded from generation to examine distribution differences and pattern coverage before planning downstream tests.",
      "handoff-title": "Package evidence",
      "handoff-description": "Bundle synthetic CSV, HTML and JSON reports, and a checksum manifest for independent review.",
      "lab-kicker": "Interactive demo",
      "lab-first": "Follow a signal",
      "lab-second": "through each stage.",
      "lab-description": "Choose either signal in the energy or equipment example. Compare discovery, generation, and holdout windows on the same vertical scale for each variable.",
      "phase-discover": "Discover",
      "phase-generate": "Generate",
      "input-dataset": "Dataset",
      "input-variable": "Variable",
      "point-download": "Download visible points CSV",
      "print-export": "Download print-ready example",
      "print-explainer": "The print view is an offline HTML evidence file. Open it to print or save as PDF from your browser.",
      "provenance": "Built-in synthetic data · precomputed Basic output",
      "share-summary": "Share or reopen this view",
      "proof-summary": "View exact points and experiment recipe",
      "value-hint": "Focus the table region and use the up/down arrows to scroll. The CSV only includes the points currently shown.",
      "recipe": "Experiment recipe",
      "recipe-source": "Source signal",
      "recipe-split": "Train / holdout",
      "recipe-window": "Window / stride",
      "recipe-generation": "Generation settings",
      "recipe-hash": "Basic source matrix SHA-256 (not the CSV hash)",
      "recipe-code": "View Basic engine source",
      "no-js": "Enable JavaScript for the curves and alarm sandbox. Example: an alarm fires at the third consecutive reading meeting a threshold. The two windows are not synchronized and cannot establish real-world accuracy.",
      "alarm-title": "Test an alarm rule on these windows",
      "alarm-intro": "Run the same rule on the first held-out and first generated window for this signal, and see which threshold runs trigger an alarm.",
      "alarm-direction": "Trigger direction",
      "alarm-above": "At or above",
      "alarm-below": "At or below",
      "alarm-threshold": "Threshold",
      "alarm-duration": "Consecutive samples",
      "alarm-meaning": "Each run lists the first and last qualifying step and the first trigger step. These windows come from different segments, not synchronized times; this is not accuracy, a false-alarm rate, or advice for a field threshold.",
      "alarm-export": "Download rule and triggers",
      "research-kicker": "Research context",
      "research-first": "Research questions",
      "research-second": "worth testing yourself.",
      "research-description": "Two research projects ask how to recognize structure and how to generate time series. The workbench helps you turn those questions into experiments you can inspect.",
      "apcl-description": "Learn representations that distinguish operating conditions without knowing the number of clusters in advance.",
      "sdflow-description": "Generate time series non-autoregressively with similarity-driven flow matching.",
      "research-paper": "Read the paper",
      "research-code": "Research code",
      "boundary-title": "The demo is not a reproduction of the papers.",
      "boundary-note": "These examples use the publicly runnable Basic engine, which resamples and perturbs data and does not include APCL, SDFlow, or the private engine. Similar curves do not imply better real-world forecasts.",
      "start-kicker": "Get started locally",
      "start-first": "Bring a time series.",
      "start-second": "Leave with evidence.",
      "start-description": "You need Python 3.11 and Node.js 22. Use a built-in sample or import your own CSV on your machine.",
      "start-repo": "Open the repository",
      "start-docs": "Read the experiment docs",
      "quickstart": "Quick start",
      "quick-copy": "Copy commands",
      "quick-open": "After startup, open",
      "csv-title": "Preflight CSV format in the browser",
      "choose-csv": "Choose a local CSV",
      "csv-private": "This page reads your file locally. It does not upload, store, or display raw values. The check does not import into the workbench or run a model.",
      "csv-clear": "Clear selected file",
      "csv-limits": "Use UTF-8, up to 2 MiB, 24–20,000 data rows, 1–16 numeric variables, and optionally one time column. The running Basic engine is the final authority.",
      "csv-practice": "No file? Download a synthetic practice CSV",
      "csv-result": "Preflight result",
      "csv-idle": "No file selected.",
      "csv-rows": "Data rows",
      "csv-numeric": "Numeric variables",
      "csv-time": "Time check",
      "csv-estimate": "Estimate usable windows",
      "csv-width": "Window length",
      "csv-step": "Stride",
      "csv-adopt": "Use suggested settings",
      "footer-brand": "ShuProphet",
      "footer-label": "/ Project site",
      "footer-contribute": "Issues and contributions",
      "brand-home": "ShuProphet, back to the top",
      "main-nav": "Project navigation",
      "phase-group": "Example experiment stage",
      "dataset-name": "Choose the example dataset",
      "variable-name": "Choose the example variable",
      "evidence-table": "Exact point values, scrollable"
    }    ;
  const localeKey = 'shuprophetLandingLocale';
  const supported = value => value === 'zh' || value === 'en';
  const exactlyOnce = (params,key) => params.getAll(key).length === 1 ? params.get(key) : null;
  function fragmentLanguage() {
    const { hash } = window.location;
    return hash.startsWith('#workflow?') && hash.length <= 320
      ? exactlyOnce(new URLSearchParams(hash.slice('#workflow?'.length)), 'lang') : null;
  }
  function requestedLanguage() {
    const fragment = fragmentLanguage();
    const query = exactlyOnce(new URLSearchParams(window.location.search),'lang');
    if (supported(window.history.state?.shuprophetLocale)) return window.history.state.shuprophetLocale;
    if (supported(fragment)) return fragment;
    if (supported(query)) return query;
    try { const saved = sessionStorage.getItem(localeKey); if (supported(saved)) return saved; } catch {}
    return 'zh';
  }
  let language = requestedLanguage();
  const translations = [];
  for (const el of document.querySelectorAll('[data-copy]')) {
    translations.push({el,attr:null,zh:el.textContent,en:english[el.dataset.copy]});
  }
  for (const el of document.querySelectorAll('[data-copy-aria]')) {
    translations.push({el,attr:'aria-label',zh:el.getAttribute('aria-label'),en:english[el.dataset.copyAria]});
  }
  const toggle = document.getElementById('site-language');
  const t = (zh,en) => language === 'en' ? en : zh;
  const listeners = new Set();
  function render() {
    document.documentElement.lang = t('zh-CN','en');
    document.title = t('鼠先知 ShuProphet | 看见时序的盲区','ShuProphet | See the gaps, test the value');
    const desc = document.querySelector('meta[name="description"]');
    desc.content = t('鼠先知 ShuProphet：从时间序列发现结构，生成候选样本，用独立留出验证，并交付可复核的实验。',
      'ShuProphet helps you discover time-series patterns, generate candidates, evaluate a holdout, and package the evidence.');
    for (const item of translations) {
      const text = t(item.zh,item.en ?? item.zh);
      if (item.attr) item.el.setAttribute(item.attr,text);
      else item.el.textContent = text;
    }
    toggle.textContent = t('EN','中文');
    toggle.lang = t('en','zh-CN');
    toggle.setAttribute('aria-label',t('Switch to English','切换到中文'));
    for (const notify of listeners) notify();
  }
  window.addEventListener('hashchange', () => {
    const requested = fragmentLanguage();
    if (supported(requested) && requested !== language) { language = requested; render(); }
  });
  toggle.addEventListener('click', () => {
    language = t('en','zh');
    try { sessionStorage.setItem(localeKey,language); } catch {}
    try { history.replaceState({...history.state,shuprophetLocale:language},''); } catch {}
    render();
  });
  toggle.hidden = false;
  render();
  return { t, current:()=>language, onChange: notify => listeners.add(notify) };
})();
