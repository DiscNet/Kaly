(() => {
  const dialog=document.getElementById('section-menu');
  const toggle=document.getElementById('menu-toggle');
  const close=document.getElementById('menu-close');
  const label=document.getElementById('current-section');
  const main=document.getElementById('main-content');
  const views=[...document.querySelectorAll('[data-view]')];
  const links=[...document.querySelectorAll('[data-section-link]')];
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let current='';
  function showMenu(){
    if(dialog.open)return;
    dialog.showModal();
    toggle.setAttribute('aria-expanded','true');
    document.documentElement.classList.add('menu-open');
  }
  function closeMenu(){if(dialog.open)dialog.close();}
  toggle.addEventListener('click',showMenu);
  close.addEventListener('click',closeMenu);
  dialog.addEventListener('click',event=>{if(event.target===dialog)closeMenu();});
  dialog.addEventListener('close',()=>{toggle.setAttribute('aria-expanded','false');document.documentElement.classList.remove('menu-open');toggle.focus({preventScroll:true});});
  function route(){
    const hash=location.hash;
    const next=hash==='#gemini'?'gemini':hash==='#tiktok'?'tiktok':'downloads';
    const changed=current!==next;
    current=next;
    for(const view of views){
      const active=view.dataset.view===next;
      view.hidden=!active;
      if(active&&changed&&!reduced.matches&&typeof view.animate==='function'){
        view.animate([{opacity:0,transform:'translateY(14px)'},{opacity:1,transform:'translateY(0)'}],{duration:380,easing:'cubic-bezier(.2,.8,.2,1)'});
      }
    }
    for(const link of links){
      const active=link.dataset.sectionLink===next;
      link.classList.toggle('is-active',active);
      if(active)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
    }
    label.textContent={gemini:'Gemini',tiktok:'TikTok',downloads:'Downloads'}[next];
    document.title=label.textContent+' — Kaly';
    document.body.dataset.section=next;
    if(hash==='#help'){
      requestAnimationFrame(()=>document.getElementById('help').scrollIntoView({behavior:reduced.matches?'instant':'smooth',block:'start'}));
    }else if(changed){window.scrollTo({top:0,behavior:'instant'});}
  }
  for(const link of dialog.querySelectorAll('a[href^="#"]'))link.addEventListener('click',closeMenu);
  window.addEventListener('hashchange',route);
  route();
  const bar=document.getElementById('scroll-progress');
  let scheduled=false;
  function progress(){
    scheduled=false;
    const max=document.documentElement.scrollHeight-window.innerHeight;
    bar.style.transform='scaleX('+(max>0?Math.max(0,Math.min(1,window.scrollY/max)):0)+')';
  }
  function queue(){if(!scheduled){scheduled=true;requestAnimationFrame(progress);}}
  window.addEventListener('scroll',queue,{passive:true});
  window.addEventListener('resize',queue);
  if('ResizeObserver' in window)new ResizeObserver(queue).observe(main);
  queue();
})();