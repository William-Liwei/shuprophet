'use strict';
(() => {
  const { t, current } = ShuLocale;
  const get = id => document.getElementById(id);
  const cards = [...document.querySelectorAll('.journey-card')];
  function focusTarget(target) {
    if (!target) return;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'start', behavior: 'instant' });
  }
  const viewHref = link => '#workflow?' + link.dataset.journeyView + (current() === 'en' ? '&lang=en' : '');
  function jump(event) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.currentTarget, panel = link.dataset.journeyPanel ? get(link.dataset.journeyPanel) : null;
    if (panel?.hidden) return;
    if (!link.dataset.journeyView) {
      // Keep the real #start location and hash. The summary is the next keyboard stop.
      if (panel) requestAnimationFrame(() => { panel.open = true; focusTarget(panel.querySelector('summary')); });
      return;
    }
    if (typeof DEMOS === 'undefined' || !get('lab-title')) return;
    event.preventDefault();
    const wanted = viewHref(link);
    const finish = () => {
      if (panel) panel.open = true;
      focusTarget(panel?.querySelector('summary') || get('lab-title'));
    };
    if (location.hash === wanted) finish();
    else {
      window.addEventListener('hashchange', finish, { once: true });
      location.hash = wanted;
    }
  }
  function exportChecklist(card) {
    const name = card.querySelector('summary strong').textContent.trim();
    const list = [...card.querySelectorAll('.journey-steps li')].map(li => '- [ ] ' + li.textContent.trim());
    const instructions = t('此模板不含个人数据、实验结果或认证；请在同一份实验上手工核对。',
      'This template contains no personal data, experiment result, or certification. Manually verify each item on the same run.');
    const body = [
      '# ShuProphet · ' + name, '', instructions, '',
      card.querySelector('.journey-fit').textContent.trim(),
      card.querySelector('.journey-limit').textContent.trim(), '',
      '## ' + t('验收步骤','Review checklist'), '', ...list, '',
      '## ' + t('留给复核者','Reviewer notes'), '',
      '- ' + t('实验 ID / 来源指纹：','Run ID / source fingerprint:'),
      '- ' + t('缺失的证据：','Missing evidence:'),
      '- ' + t('允许分享的文件：','Files cleared for sharing:'), '',
    ].join('\n');
    const uri = URL.createObjectURL(new Blob([body], { type: 'text/markdown;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = uri;
    anchor.download = 'shuprophet-review-' + card.dataset.journey + '-' + current() + '.md';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(uri), 2000);
  }
  for (const card of cards) {
    const link = card.querySelector('.journey-link');
    if (link.dataset.journeyView && typeof DEMOS !== 'undefined') {
      const localize = () => link.setAttribute('href', viewHref(link));
      localize(); ShuLocale.onChange(localize);
    }
    link.addEventListener('click', jump);
    const button = card.querySelector('.journey-export');
    button.hidden = false;
    button.addEventListener('click', () => exportChecklist(card));
  }
})();
