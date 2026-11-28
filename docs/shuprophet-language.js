'use strict';

// Static Chinese HTML remains the progressively enhanced fallback.
const ShuLocale = (() => {
  const english =
    {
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
      "no-js": "Enable JavaScript to explore the example curves.",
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
