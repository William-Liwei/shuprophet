'use strict';
(() => {
  const get=id=>document.getElementById(id);
  const root=document.documentElement, main=get('main');
  const names=['top','workflow','product','evidence','start'];
  const chapters=names.map(get);
  if (!main || chapters.some(x=>!x)) return;
  const title=chapter=>chapter.querySelector('h1,h2');
  const anchors=[...document.querySelectorAll('header .brand,.nav nav a')];
  const status=get('deck-status');
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const footer=document.querySelector('body>footer');
  if (footer) chapters[4].append(footer);
  chapters.forEach(c=>{ c.classList.add('deck-chapter'); title(c)?.setAttribute('tabindex','-1'); });
  let current=-1,enterTimer,lastWheel=-Infinity,wheelStart=0,wheelSum=0,gestureUsed=false,touch=null;
  function target(hash) {
    const fragment=hash.slice(1).split('?')[0];
    if (!fragment || fragment==='main') return {index:0,child:null};
    const el=get(fragment);
    const index=chapters.findIndex(c=>el && (el===c || c.contains(el)));
    return index>=0 ? {index,child:el===chapters[index]?null:el}:null;
  }
  function announce() {
    const chapter=title(chapters[current]);
    status.textContent=(chapter?.textContent.trim()||'')+' '+(current+1)+' / '+chapters.length;
  }
  function display(index, {focus=false,child=null}={}) {
    if (index<0 || index>=chapters.length) return false;
    const changed=index!==current;
    if(changed){
      const old=chapters[current], panel=chapters[index];
      // Focus never remains in a chapter that is about to be hidden.
      chapters.forEach((c,i)=>{c.hidden=i!==index;c.classList.remove('is-entering');});
      panel.scrollTop=0; current=index;
      clearTimeout(enterTimer);
      if(!reduce.matches){
        panel.classList.add('is-entering');
        enterTimer=setTimeout(()=>panel.classList.remove('is-entering'),450);
      }
      anchors.forEach(a=>{
        if(a.hash==='#'+names[index]) a.setAttribute('aria-current','step');
        else a.removeAttribute('aria-current');
      });
      announce();
      if(focus || old?.contains(document.activeElement)) (child?.querySelector('h2,h3')||title(panel))?.focus({preventScroll:true});
    }
    if(child) requestAnimationFrame(()=>child.scrollIntoView({block:'start',behavior:'instant'}));
    return true;
  }
  function move(index,{focus=false}={}) {
    if(index<0 || index>=chapters.length || index===current) return false;
    history.pushState(history.state,'','#'+names[index]);
    return display(index,{focus});
  }
  function sync(){
    const t=target(location.hash);
    if(t) display(t.index,{child:t.child});
  }
  document.addEventListener('click',event=>{
    if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey) return;
    const a=event.target.closest('a[href^="#"]');
    if(!a) return;
    const t=target(a.hash);
    if(!t) return;
    if(a.dataset.journeyView!==undefined)return; // Existing demo deep links own their state.
    if(a.dataset.journeyPanel!==undefined){
      // Existing journey links open/focus their own details; show the correct chapter first.
      display(t.index);return;
    }
    event.preventDefault();
    if(location.hash!==a.hash) history.pushState(history.state,'',a.hash);
    display(t.index,{focus:true,child:t.child});
    if(a.hasAttribute('data-open-alarm')){
      const alarm=get('alarm-lab');
      if(alarm && !alarm.hidden) alarm.open=true;
    }
  });
  addEventListener('popstate',sync);addEventListener('hashchange',sync);
  const protectedInput='input,select,textarea,button,a,summary,[contenteditable],.console,.terminal,.csv-preflight,[tabindex="0"]';
  const isCue=e=>e instanceof Element && Boolean(e.closest(".keynote-scroll-cue"));
  const interactive=e=>e instanceof Element && Boolean(e.closest(protectedInput));
  function room(panel,dir) {
    return dir>0 ? panel.scrollTop+panel.clientHeight < panel.scrollHeight-3 : panel.scrollTop>3;
  }
  const directions={ArrowDown:1,ArrowRight:1,PageDown:1,ArrowUp:-1,ArrowLeft:-1,PageUp:-1};
  addEventListener('keydown',e=>{
    if(e.defaultPrevented||e.metaKey||e.ctrlKey||e.altKey||e.shiftKey||interactive(e.target)) return;
    const dir=directions[e.key];
    if(!dir) return;
    if((e.key==='PageDown'||e.key==='PageUp'||e.key==='ArrowUp'||e.key==='ArrowDown')&&room(chapters[current],dir)) return;
    if(move(current+dir,{focus:true})) e.preventDefault();
  });
  main.addEventListener('wheel',e=>{
    if(e.ctrlKey||e.metaKey||(interactive(e.target)&&!isCue(e.target))||Math.abs(e.deltaX)>Math.abs(e.deltaY)) return;
    let delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?100:1);
    if(!delta)return;
    let time=performance.now();
    if(time-lastWheel>180){wheelSum=0;wheelStart=time;gestureUsed=false;}
    lastWheel=time;
    if(gestureUsed===true) {e.preventDefault();return;}
    if(gestureUsed==='scroll') return;
    if(room(chapters[current],Math.sign(delta))) {gestureUsed='scroll';return;}
    wheelSum+=delta;
    if(Math.abs(wheelSum)<20||time-wheelStart>220)return;
    if(move(current+Math.sign(wheelSum))) {e.preventDefault();gestureUsed=true;}
  },{passive:false});
  main.addEventListener('touchstart',e=>{
    if(e.touches.length!==1||(interactive(e.target)&&!isCue(e.target))){touch=null;return;}
    const p=e.touches[0], panel=chapters[current];
    touch={x:p.clientX,y:p.clientY,i:current,canUp:room(panel,-1),canDown:room(panel,1)};
  },{passive:true});
  main.addEventListener('touchend',e=>{
    if(!touch || !e.changedTouches.length) return;
    const was=touch;touch=null;
    const p=e.changedTouches[0],dy=was.y-p.clientY,dx=was.x-p.clientX;
    if(was.i!==current||Math.abs(dy)<49||Math.abs(dy)<1.35*Math.abs(dx)) return;
    if(dy>0?!was.canDown:!was.canUp) move(current+Math.sign(dy));
  },{passive:true});
  main.addEventListener('touchcancel',()=>{touch=null;},{passive:true});
  if(typeof ShuLocale!=='undefined') ShuLocale.onChange(announce);
  root.classList.add('deck-ready');
  display(target(location.hash)?.index??0,{child:target(location.hash)?.child});
})();
