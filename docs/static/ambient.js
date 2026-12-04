(() => {
  const cursor=document.getElementById('ambient-cursor');
  const canvas=document.getElementById('ambient-grain');
  if(!cursor||!canvas)return;
  const ctx=canvas.getContext('2d');
  // A fixed seeded dither texture: each pixel is either visible or absent.
  // Its density decreases toward the outer edge of each colored cloud.
  if(ctx){
    const w=canvas.width,h=canvas.height;
    const img=ctx.createImageData(w,h);
    let seed=12348;
    const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
    const cloud=(x,y,cx,cy,rx,ry)=>{
      const d=((x-cx)/rx)**2+((y-cy)/ry)**2;
      return Math.pow(Math.max(0,1-d),2);
    };
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const nx=x/w,ny=y/h;
      const a=cloud(nx,ny,.405,.39,.39,.39)*.46;
      const b=cloud(nx,ny,.68,.635,.31,.34)*.43;
      const r=random(),i=(y*w+x)*4;
      if(r<a+b){
        const yellow=r<a;
        img.data[i]=yellow?245:191;
        img.data[i+1]=yellow?195:52;
        img.data[i+2]=yellow?41:42;
        img.data[i+3]=Math.round(70+random()*85);
      }
    }
    ctx.putImageData(img,0,0);
  }
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const fine=matchMedia('(hover: hover) and (pointer: fine)');
  let x=innerWidth*.7,y=innerHeight*.24,tx=x,ty=y,frame=0,last=0;
  function enabled(){return fine.matches&&!reduced.matches&&!document.hidden;}
  function paint(){cursor.style.transform='translate3d('+x.toFixed(2)+'px,'+y.toFixed(2)+'px,0) translate(-50%,-50%)';}
  function animate(now){
    frame=0;
    if(!enabled())return;
    const dt=last?Math.min(50,now-last):16;
    last=now;
    const ease=1-Math.exp(-dt/115);
    x+=(tx-x)*ease;y+=(ty-y)*ease;
    if(Math.abs(tx-x)+Math.abs(ty-y)<.35){x=tx;y=ty;paint();last=0;return;}
    paint();frame=requestAnimationFrame(animate);
  }
  function schedule(){if(!frame&&enabled()){last=0;frame=requestAnimationFrame(animate);}}
  function reset(){
    if(frame)cancelAnimationFrame(frame);frame=0;last=0;
    x=tx=innerWidth*.7;y=ty=innerHeight*.24;
    if(enabled())paint();else cursor.style.removeProperty('transform');
  }
  window.addEventListener('pointermove',event=>{
    if(!enabled()||event.pointerType==='touch')return;
    tx=event.clientX;ty=event.clientY;schedule();
  },{passive:true});
  document.documentElement.addEventListener('pointerleave',()=>{tx=innerWidth*.7;ty=innerHeight*.24;schedule();});
  window.addEventListener('resize',reset,{passive:true});
  document.addEventListener('visibilitychange',reset);
  for(const query of [reduced,fine]){if(query.addEventListener)query.addEventListener('change',reset);else query.addListener(reset);}
  reset();
})();
