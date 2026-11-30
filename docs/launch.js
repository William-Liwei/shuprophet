'use strict';
(() => {
  const get=id=>document.getElementById(id);
  const root=document.documentElement, main=get('main');
  const names=['top','workflow','product','evidence','start'];
  const chapters=names.map(get);
  if(!main||chapters.some(p=>!p))return;
  const title=chapter=>chapter.querySelector('h1,h2');
  const anchors=[...document.querySelectorAll('header .brand,.nav nav a')];
  const status=get('deck-status'), reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const nudges=get('chapter-nudges'), up=get('chapter-up'), down=get('chapter-down');
  const extras=get('lab-extras'), terminal=get('terminal-details');
  if(terminal)terminal.open=matchMedia('(min-width:741px)').matches;
  chapters.forEach(p=>{p.classList.add('deck-chapter');title(p)?.setAttribute('tabindex','-1');});
  if(extras && typeof DEMOS!=='undefined') extras.hidden=false;
  let current=-1, pending=false;
  function target(hash){
    const fragment=hash.slice(1).split('?')[0];
    if(!fragment||fragment==='main')return {index:0,child:null};
    const el=get(fragment), index=chapters.findIndex(c=>el&&(el===c||c.contains(el)));
    return index>=0?{index,child:el===chapters[index]?null:el}:null;
  }
  function announce(){
    if(current<0)return;
    status.textContent=(title(chapters[current])?.textContent.trim()||'')+' '+(current+1)+' / '+chapters.length;
  }
  function syncIndicator(){
    pending=false;
    // For a tall chapter, its heading may be off-screen while it remains current.
    const h=main.getBoundingClientRect();
    const offsets=chapters.map(c=>c.getBoundingClientRect().top-h.top);
    let index=0;
    for(let i=0;i<offsets.length;i++)if(offsets[i]<=8)index=i;
    if(index===current)return;
    current=index;
    for(const a of anchors){
      if(a.hash==='#'+names[index])a.setAttribute('aria-current','step');
      else a.removeAttribute('aria-current');
    }
    root.dataset.chapter=names[index];
    if(nudges && up && down){
      up.hidden=index===0; down.hidden=index===chapters.length-1;
      if(!up.hidden)up.hash='#'+names[index-1];
      if(!down.hidden)down.hash='#'+names[index+1];
      nudges.hidden=false;
    }
    announce();
  }
  function onScroll(){if(!pending){pending=true;requestAnimationFrame(syncIndicator);}}
  function openExtrasFor(el){if(extras&&el&&extras.contains(el))extras.open=true;}
  function go({index,child}, {focus=false,instant=false}={}){
    if(!chapters[index])return;
    openExtrasFor(child);
    if(focus)(child?.querySelector('h2,h3')||title(chapters[index]))?.focus({preventScroll:true});
    (child||chapters[index]).scrollIntoView({block:'start',behavior:(instant||reduce.matches)?'instant':'smooth'});
    onScroll();
  }
  function sync(){
    const t=target(location.hash);
    if(t)go(t,{instant:true});
  }
  document.addEventListener('click',e=>{
    if(e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
    const a=e.target.closest('a[href^="#"]');
    if(!a)return;
    // Journey handlers open their inner panel. Its enclosing disclosure must
    // also be open to make scrollIntoView and focus work.
    if(a.dataset.journeyPanel)openExtrasFor(get(a.dataset.journeyPanel));
    if(e.defaultPrevented||a.dataset.journeyView!==undefined||a.dataset.journeyPanel!==undefined)return;
    const t=target(a.hash);
    if(!t)return;
    e.preventDefault();
    if(location.hash!==a.hash)history.pushState(history.state,'',a.hash);
    go(t,{focus:true});
  });
  main.addEventListener('scroll',onScroll,{passive:true});
  addEventListener('resize',onScroll,{passive:true});
  addEventListener('popstate',sync);
  addEventListener('hashchange',sync);
  addEventListener('keydown',e=>{
    // Vertical scrolling stays native for wheels, touch, and ArrowUp/Down.
    // Horizontal arrows give keyboard users the slide-style shortcut.
    if(e.defaultPrevented||e.metaKey||e.ctrlKey||e.altKey||e.shiftKey||
       e.target.closest?.('input,select,textarea,button,a,summary,[contenteditable],[tabindex="0"]:not(main)'))return;
    if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;
    const index=current+(e.key==='ArrowRight'?1:-1);
    if(!chapters[index])return;
    e.preventDefault();
    history.pushState(history.state,'','#'+names[index]);
    go({index,child:null},{focus:true});
  });
  // Turn short chapters on intent, not on the browser's wheel distance
  // threshold. Long content always remains in the one native scroller.
  let lastWheel=-Infinity, wheelSum=0, wheelDone=false, touch=null;
  function liveIndex(){
    const top=main.getBoundingClientRect().top+2;
    return Math.max(0,chapters.findIndex(p=>p.getBoundingClientRect().bottom>top));
  }
  function hasVerticalRoom(panel,dir){
    const p=panel.getBoundingClientRect(), sc=main.getBoundingClientRect();
    return dir>0?p.bottom>sc.bottom+4:p.top<sc.top-4;
  }
  function innerScroller(el,dir){
    for(let node=el;node instanceof HTMLElement&&node!==main;node=node.parentElement){
      if(!/(auto|scroll)/.test(getComputedStyle(node).overflowY)||node.scrollHeight<=node.clientHeight+2)continue;
      if(dir>0?node.scrollTop+node.clientHeight<node.scrollHeight-2:node.scrollTop>2)return true;
    }
    return false;
  }
  function turnPage(index,dir){
    if(!chapters[index+dir])return false;
    const next=names[index+dir], nextHash='#'+next;
    if(location.hash!==nextHash)history.pushState(history.state,'',nextHash);
    go({index:index+dir,child:null},{instant:true});
    return true;
  }
  main.addEventListener('wheel',e=>{
    if(e.ctrlKey||e.metaKey||Math.abs(e.deltaX)>Math.abs(e.deltaY)||e.target.closest?.('input[type="number"],select,textarea,[contenteditable]'))return;
    const now=performance.now(), delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?80:1);
    if(now-lastWheel>170){wheelSum=0;wheelDone=false;}
    lastWheel=now;
    if(wheelDone){e.preventDefault();return;}
    if(!delta)return;
    const dir=Math.sign(delta), i=liveIndex();
    if(hasVerticalRoom(chapters[i],dir)||innerScroller(e.target,dir))return;
    wheelSum+=delta;
    if(Math.abs(wheelSum)>=24 && turnPage(i,Math.sign(wheelSum))){e.preventDefault();wheelDone=true;}
  },{passive:false});
  const measureChapters=()=>{for(const panel of chapters)panel.classList.toggle('fits-screen',panel.offsetHeight<=main.clientHeight+3);};
  const observer=new ResizeObserver(measureChapters);
  for(const c of [main,...chapters])observer.observe(c);
  function protectedTouch(el){
    return el.closest?.('input,select,textarea,[contenteditable],.value-scroll');
  }
  // On short chapters a vertical swipe is a discrete page gesture. The
  // browser handles touches inside expanded/tall chapters, tables and inputs.
  main.addEventListener('touchstart',e=>{
    const i=liveIndex();
    if(e.touches.length!==1||!chapters[i].classList.contains('fits-screen')||protectedTouch(e.target)){touch=null;return;}
    const {clientX:x,clientY:y}=e.touches[0];
    touch={i,x,y};
  },{passive:true});
  main.addEventListener('touchend',e=>{
    if(!touch||!e.changedTouches.length)return;
    const {i,x,y}=touch; touch=null;
    const p=e.changedTouches[0], dy=y-p.clientY, dx=x-p.clientX;
    if(i!==liveIndex()||Math.abs(dy)<42||Math.abs(dy)<1.35*Math.abs(dx))return;
    if(turnPage(i,Math.sign(dy)))e.preventDefault();
  },{passive:false});
  main.addEventListener('touchcancel',()=>{touch=null;},{passive:true});
  if(typeof ShuLocale!=='undefined')ShuLocale.onChange(announce);
  root.classList.add('deck-ready','native-deck');
  sync();
  onScroll();
})();
