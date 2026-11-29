'use strict';

// This exporter reads only the built-in demo console, never the CSV preflight.
(() => {
  const { t }=ShuLocale;
  const get=id=>document.getElementById(id);
  const button=get('print-sample');
  if (!button) return;
  const pageCss = `
    :root{color-scheme:light}
    *{box-sizing:border-box}
    body{font:16px/1.55 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft Yahei","Noto Sans CJK SC",system-ui,sans-serif;margin:0;color:#11182b;background:#f4f5fb}
    main{max-width:900px;margin:24px auto;padding:clamp(18px,4vw,36px);background:white}
    h1,h2,p,figure,dl{margin:0}
    h1{font-size:clamp(23px,4.4vw,38px);line-height:1.16;letter-spacing:-.025em;margin-top:.25rem}
    h2{font-size:1.13rem;line-height:1.25;margin-bottom:.45rem}
    a{color:#1a4888;overflow-wrap:anywhere}
    .kicker{font-size:.79rem;font-weight:700;letter-spacing:.075em;text-transform:uppercase;color:#495476}
    .callout{border-left:3px solid #4857a4;margin:.8rem 0 1.08rem;padding:.45rem .7rem;background:#f0f2fb}
    .screen-instructions{font-size:.86rem;color:#45516f}
    figure{border:1px solid #c6cce0;border-radius:8px;padding:.7rem .55rem;margin:.75rem 0}
    svg{display:block;width:100%;height:auto}
    #grid path,#ticks path,svg>path[stroke]{stroke:#c1c7d6}
    svg text{fill:#273452}
    svg #area{fill:none}
    svg .a,svg .b{fill:none;stroke:#202e76;stroke-width:2.3;stroke-linecap:round;stroke-linejoin:round}
    svg .b{stroke:#147286;stroke-dasharray:8 5}
    figcaption{display:flex;flex-wrap:wrap;gap:.3rem 1rem;padding:.45rem .25rem 0;font-size:.82rem}
    figcaption span{display:inline-flex;gap:.35rem;align-items:center}
    figcaption span::before{content:"";width:1.25rem;border-top:2px solid #202e76}
    figcaption span:nth-child(2)::before{border-top:2px dashed #147286}
    .batch{padding:.5rem .7rem;border:1px solid #c6cce0;border-radius:6px;margin:.85rem 0}
    .batch p+p{color:#3d4963;font-size:.86rem;margin-top:.22rem}
    .chart-note,.recipe-notes,.references{font-size:.86rem}
    dl{display:grid;grid-template-columns:1fr 1fr;gap:.4rem .8rem}
    dl>div{padding-top:.35rem;border-top:1px solid #d2d8e6}
    dt{font-weight:700;font-size:.82rem}
    dd{margin:0;font-size:.9rem}
    .recipe-notes,.references{margin-top:.56rem}
    code{overflow-wrap:anywhere}
    .point-record{margin-top:1.4rem}
    table{border-collapse:collapse;width:100%;font-size:.9rem}
    caption{text-align:left;color:#34415c;font-size:.84rem;margin-bottom:.4rem}
    th,td{border-bottom:1px solid #d5dced;text-align:right;padding:.26rem .44rem;font-variant-numeric:tabular-nums}
    th:first-child,td:first-child{text-align:left}
    thead th{background:#edf0f8}
    @media(max-width:480px){main{margin:0}dl{grid-template-columns:1fr}}
    @page{size:A4;margin:14mm}
    @media print{
      html,body{background:#fff}
      body{font-size:10pt;line-height:1.35}
      main{margin:0;padding:0;max-width:none}
      h1{font-size:24pt}
      .screen-instructions{display:none}
      figure,.batch{break-inside:avoid}
      figure svg{max-height:75mm}
      .point-record{break-before:page;margin:0}
      table{font-size:8.4pt}
      thead{display:table-header-group}
      tr{break-inside:avoid}
      th,td{padding:1.15pt 4pt}
    }
  `;
  function makeReport() {
    const title=t('鼠先知 · 样例证据','ShuProphet · Example evidence');
    const context=get('share-context').textContent;
    const doc=document.implementation.createHTMLDocument(title);
    doc.documentElement.lang=document.documentElement.lang;
    const el=(tag,text,className)=>{
      const node=doc.createElement(tag);
      if (text) node.textContent=text;
      if (className) node.className=className;
      return node;
    };
    const text=id=>get(id).textContent;
    const utf8=el('meta'); utf8.setAttribute('charset','utf-8');
    const viewport=el('meta'); viewport.name='viewport'; viewport.content='width=device-width,initial-scale=1';
    const style=el('style',pageCss);
    doc.head.prepend(utf8); doc.head.append(viewport,style);
    const main=el('main');
    doc.body.append(main);
    main.append(
      el('p',t('鼠先知 · 样例证据','ShuProphet · Example evidence'),'kicker'),
      el('h1',context),
      el('p',t('内置合成数据 · 基础版预计算输出，不是现场数据或下游效果验证。','Built-in synthetic data · precomputed Basic output, not field data or a downstream performance result.'),'callout'),
      el('p',t('此文档可离线打开。使用浏览器的“打印”→“保存为 PDF”即可转交。','This document opens offline. Use your browser’s Print → Save as PDF to share a fixed copy.'),'screen-instructions')
    );
    const figure=el('figure');
    const chart=doc.importNode(get('wave'),true);
    chart.querySelector('#alarm-track')?.remove();
    const legend=el('figcaption');
    legend.append(el('span',text('legend-a')));
    if (!get('legend-extra').hidden) legend.append(el('span',text('legend-b')));
    figure.append(chart,legend);
    main.append(figure,el('p',text('chart-scope'),'chart-note'));
    const batch=el('div',null,'batch');
    batch.append(el('p',text('metric')),el('p',text('metric-scope')));
    main.append(batch);
    const recipe=el('section');
    recipe.append(el('h2',text('recipe-title')),doc.importNode(get('recipe-title').nextElementSibling,true));
    recipe.append(el('p',text('recipe-meaning'),'recipe-notes'));
    const hash=el('p',null,'recipe-notes');
    hash.append(t('基础版源数值矩阵 SHA-256：','Basic source matrix SHA-256: '),el('code',text('recipe-digest')));
    recipe.append(hash);
    const refs=el('p',null,'references');
    const source=el('a',t('固定版本的基础版源码','Pinned Basic engine source'));
    source.href=get('recipe-digest').closest('.recipe').querySelector('a.recipe-source').href;
    const share=get('share-url').value;
    refs.append(source,' · ');
    if (share.startsWith('https://')) {
      const open=el('a',t('返回这个样例','Reopen this example'));
      open.href=share; refs.append(open);
    } else {
      refs.append(t('在同一版 index.html 地址后添加：','Append to the same version of index.html: '),el('code',share));
    }
    recipe.append(refs);
    main.append(recipe);
    const points=el('section',null,'point-record');
    points.append(el('h2',t('附录：逐点数值','Appendix: exact point values')),doc.importNode(get('value-head').closest('table'),true));
    main.append(points);
    return '<!doctype html>\n'+doc.documentElement.outerHTML;
  }
  button.addEventListener('click',()=>{
    const sourceName=get('series-download').download;
    if (!/^shuprophet-[a-z0-9_-]+\.csv$/.test(sourceName)) return;
    const href=URL.createObjectURL(new Blob([makeReport()],{type:'text/html;charset=utf-8'}));
    const link=document.createElement('a');
    link.href=href;
    link.download=sourceName.replace(/\.csv$/,'-report.html');
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(()=>URL.revokeObjectURL(href),5000);
  });
  button.hidden=false;
})();
