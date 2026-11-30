'use strict';
(() => {
  const extras = document.getElementById('lab-extras');
  const terminal = document.getElementById('terminal-details');
  if (terminal) terminal.open = matchMedia('(min-width:741px)').matches;
  if (!extras || typeof DEMOS === 'undefined') return;
  extras.hidden = false;
  // A journey can target a disclosure nested inside the experiment tools.
  // Make the outer disclosure visible before the journey focuses its target.
  for (const link of document.querySelectorAll('[data-journey-panel]')) {
    const target = document.getElementById(link.dataset.journeyPanel);
    if (!extras.contains(target)) continue;
    link.addEventListener('click', event => {
      if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
        extras.open = true;
      }
    }, {capture:true});
  }
})();
