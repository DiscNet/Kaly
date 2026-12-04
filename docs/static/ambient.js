(() => {
  const light=document.getElementById('ambient-light');
  const grain=document.getElementById('ambient-particles');
  const toggle=document.getElementById('ambient-toggle');
  if(!light||!grain||!toggle)return;
  const glow=light.getContext('2d'), dots=grain.getContext('2d');
  if(!glow||!dots){toggle.hidden=true;return;}
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let paused=false;
  try{paused=localStorage.getItem('kaly-ambient-paused')==='true';}catch{}
  let w=1,h=1,unit=1,frame=0,last=0,elapsed=0,particles=[];
  let mx=.66,my=.32,tx=mx,ty=my,hasPointer=false;
  const TAU=Math.PI*2;
  const colors=['#f5c329','#e34a28','#f3a51b','#bd3028'];
  const sin=Math.sin,cos=Math.cos;
  let seed=28291;
  function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
  function resize(){
    w=Math.max(1,innerWidth);h=Math.max(1,innerHeight);unit=Math.min(w,h);
    // Low-resolution light canvas is blurred by CSS; particles stay crisp.
    const scale=Math.min(.55,900/Math.max(w,h));
    light.width=Math.max(1,Math.round(w*scale));light.height=Math.max(1,Math.round(h*scale));
    const crisp=Math.min(devicePixelRatio||1,1.5,1600/Math.max(w,h));
    grain.width=Math.max(1,Math.round(w*crisp));grain.height=Math.max(1,Math.round(h*crisp));
    glow.setTransform(light.width/w,0,0,light.height/h,0,0);
    dots.setTransform(grain.width/w,0,0,grain.height/h,0,0);
    const count=Math.min(1800,Math.max(400,Math.round(w*h/720)));
    seed=28291;
    particles=Array.from({length:count},(_,i)=>({
      cloud:i%4,angle:random()*TAU,spread:.70+random()*.66,
      phase:random()*TAU,speed:.16+random()*.28,
      size:.65+random()*1.35,alpha:.18+random()*.50
    }));
    draw(elapsed);
  }
  function cloudShape(i,t){
    // Autonomous paths, changing scale and rotation, plus smooth pointer influence.
    const base=[
      [.22,.24,.43,.27,.30,.22],
      [.76,.28,.39,.25,.34,.27],
      [.36,.82,.40,.24,.27,.21],
      [.88,.77,.30,.26,.32,.29]
    ][i];
    const p=i*1.83, pull=i<2?.25:.14;
    const ax=base[0]+sin(t*base[4]+p)*.17+cos(t*.19+p)*.07;
    const ay=base[1]+cos(t*base[5]+p)*.16+sin(t*.23+p)*.06;
    const cx=(ax+(mx-.5)*pull)*w,cy=(ay+(my-.5)*pull)*h;
    const rx=unit*base[2]*(1+.22*sin(t*.66+p));
    const ry=unit*base[3]*(1+.26*cos(t*.53+p));
    return {cx,cy,rx,ry,rotation:sin(t*.36+p)*.74,phase:p, i};
  }
  function edge(angle,c,t){
    return 1+.18*sin(angle*3+t*.8+c.phase)+.11*cos(angle*5-t*.63+c.phase)+.06*sin(angle*7+t*.42);
  }
  function point(c,angle,r,t){
    const a=edge(angle,c,t)*r;
    const x=cos(angle)*c.rx*a,y=sin(angle)*c.ry*a;
    return [c.cx+x*cos(c.rotation)-y*sin(c.rotation),c.cy+x*sin(c.rotation)+y*cos(c.rotation)];
  }
  function draw(t){
    glow.clearRect(0,0,w,h);dots.clearRect(0,0,w,h);
    const clouds=colors.map((_,i)=>cloudShape(i,t));
    glow.globalCompositeOperation='source-over';
    for(const c of clouds){
      glow.fillStyle=colors[c.i];
      glow.globalAlpha=.66;
      glow.beginPath();
      for(let k=0;k<=64;k++){
        const q=point(c,k/64*TAU,1,t);
        if(!k)glow.moveTo(q[0],q[1]);else glow.lineTo(q[0],q[1]);
      }
      glow.closePath();glow.fill();
    }
    glow.globalAlpha=1;
    // Each grain has its own orbit, evolving opacity and outward/inward flow.
    // The grain layer is redrawn every frame rather than translating a fixed image.
    for(let i=0;i<4;i++){
      dots.fillStyle=colors[i];
      const c=clouds[i];
      for(const p of particles){
        if(p.cloud!==i)continue;
        const angle=p.angle+t*p.speed*(i%2?1:-1);
        const radius=p.spread+.13*sin(t*1.18+p.phase)+.06*cos(t*.61+p.angle*3);
        const q=point(c,angle,radius,t);
        const drift=12*sin(t*.95+p.phase);
        const fade=Math.max(0,1-Math.abs(radius-1)*1.75);
        const pulse=.55+.45*sin(t*1.35+p.phase);
        dots.globalAlpha=p.alpha*fade*pulse;
        dots.fillRect(q[0]+drift,q[1]+drift*.7,p.size,p.size);
      }
    }
    dots.globalAlpha=1;
  }
  function running(){return !paused&&!reduced.matches&&!document.hidden;}
  function tick(now){
    frame=0;
    if(!running())return;
    if(!last)last=now;
    const dt=now-last;
    // Limit canvas work to approximately 30fps, keep the animation time-based.
    if(dt>=30){
      last=now;
      const seconds=Math.min(dt,100)/1000;
      elapsed+=seconds;
      if(!hasPointer){
        tx=.5+.24*sin(elapsed*.24);ty=.44+.2*cos(elapsed*.28);
      }
      const ease=1-Math.exp(-seconds*4.5);
      mx+=(tx-mx)*ease;my+=(ty-my)*ease;
      draw(elapsed);
    }
    frame=requestAnimationFrame(tick);
  }
  function sync(){
    if(frame)cancelAnimationFrame(frame);frame=0;last=0;
    toggle.disabled=reduced.matches;
    toggle.setAttribute('aria-pressed',String(paused||reduced.matches));
    toggle.textContent=reduced.matches?'Movimento reduzido ativo':paused?'Ativar fundo animado':'Pausar fundo animado';
    if(running())frame=requestAnimationFrame(tick);
  }
  toggle.addEventListener('click',()=>{
    paused=!paused;
    try{localStorage.setItem('kaly-ambient-paused',String(paused));}catch{}
    sync();
  });
  window.addEventListener('pointermove',event=>{
    if(event.pointerType==='touch'||!running())return;
    hasPointer=true;
    tx=Math.max(0,Math.min(1,event.clientX/w));
    ty=Math.max(0,Math.min(1,event.clientY/h));
  },{passive:true});
  document.documentElement.addEventListener('pointerleave',()=>{hasPointer=false;});
  window.addEventListener('resize',resize,{passive:true});
  document.addEventListener('visibilitychange',sync);
  if(reduced.addEventListener)reduced.addEventListener('change',sync);else reduced.addListener(sync);
  resize();sync();
})();