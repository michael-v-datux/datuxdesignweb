function initHeroMotion() {
  const root=document.querySelector('.hero-art');
  if (!root || root.dataset.motionReady) return;
  const scene=root, hero=root.closest('.hero'), canvas=root.querySelector('canvas'), ctx=canvas?.getContext('2d');
  if (!hero || !ctx) return;
  root.dataset.motionReady='true';
  const controller=new AbortController(), options={signal:controller.signal};
  const labels=root.dataset;
  const core=root.querySelector('.hero-art__core'),field=root.querySelector('.hero-art__field'),pause=root.querySelector('.hero-art__pause');
  const label=root.querySelector('.hero-art__state');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const mix=(a,b,t)=>a+(b-a)*t,clamp=(lo,hi,x)=>Math.max(lo,Math.min(hi,x));
  const smooth=x=>{x=clamp(0,1,x);return x*x*(3-2*x);};
  const anchors=[[-.65,-.61],[.66,-.42],[.46,.69]];
  let w=0,h=0,cx=0,cy=0,r=0,coreRadius=56,dots=[],palette={};
  let value=0,from=0,target=0,transitionAge=1500;
  let idleClock=0,effectClock=0,lastWall=0,lastDraw=0,raf=0,visible=false,paused=false;
  let hover=0,pointer={x:0,y:0,active:false},effects=[],selected=null;
  function colors(){
    for(const key of ['paper','ink','muted','dots','lines','rose','blue','yellow','panel']){
      scene.style.color=`var(--art-${key})`;palette[key]=getComputedStyle(scene).color;
    }
    scene.style.removeProperty('color');
  }
  function resize(){
    w=scene.clientWidth;h=scene.clientHeight;if(!w||!h)return;
    const compact=matchMedia('(max-width: 880px)').matches;
    cx=w*.5;cy=h*(compact?.44:.46);r=Math.min(w*.34,compact?h*.39:250,250);coreRadius=core.offsetWidth/2;
    scene.style.setProperty('--art-field-r',`${r}px`);
    const rect=canvas.getBoundingClientRect();
    scene.style.setProperty('--art-caption-width',`${Math.max(120,Math.min(240,(window.innerWidth-rect.left-cx-14)*2))}px`);
    const dpr=Math.min(devicePixelRatio||1,2);
    canvas.width=w*dpr;canvas.height=h*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);
    dots=[];
    for(let row=-10;row<=10;row++)for(let col=-10;col<=10;col++){
      const i=dots.length,nx=col/10,ny=row/10,angle=Math.atan2(ny,nx),dist=Math.hypot(nx,ny);
      const scale=dist?Math.max(Math.abs(nx),Math.abs(ny))/dist:1,warp=Math.sin(angle*3+dist*4)*.1;
      dots.push({gx:nx*.91,gy:ny*.91,ox:nx*scale*(1+warp)+Math.sin(i*1.7)*.025,oy:ny*scale*(1+warp)+Math.cos(i*2.1)*.025,delay:Math.min(.2,dist*.12),index:i,mx:0,my:0});
    }
    colors();draw(0);run();
  }
  function bezier(a,b,c,d,t){const s=1-t;return {x:s*s*s*a.x+3*s*s*t*b.x+3*s*t*t*c.x+t*t*t*d.x,y:s*s*s*a.y+3*s*s*t*b.y+3*s*t*t*c.y+t*t*t*d.y};}
  function along(points,progress){
    const lengths=points.slice(1).map((p,i)=>Math.hypot(p.x-points[i].x,p.y-points[i].y));
    let remaining=clamp(0,1,progress)*lengths.reduce((a,b)=>a+b,0);
    for(let i=0;i<lengths.length;i++){
      if(remaining<=lengths[i]||i===lengths.length-1){const u=lengths[i]?remaining/lengths[i]:0;return{x:mix(points[i].x,points[i+1].x,u),y:mix(points[i].y,points[i+1].y,u)};}
      remaining-=lengths[i];
    }
    return points[0];
  }
  function route(x,y){const mid=(x+cx)/2;return [{x,y},{x:mid,y},{x:mid,y:cy},{x:cx,y:cy}];}
  function position(p,t,dt){
    const local=smooth((t-p.delay)/(1-p.delay)),organic=1-local,seconds=idleClock*.001;
    const breathe=reduced.matches?1:1+Math.sin(seconds*.68)*.014;
    let x=mix(p.ox*breathe,p.gx,local)*r,y=mix(p.oy*breathe,p.gy,local)*r;
    const phase=p.index*.11;
    if(!reduced.matches){x+=Math.sin(seconds*.47+phase)*3.3*organic;y+=Math.cos(seconds*.39+phase*.8)*3.3*organic;}
    x+=cx;y+=cy;
    const dx=pointer.x-x,dy=pointer.y-y,distance=Math.hypot(dx,dy);
    const influence=pointer.active?Math.max(0,1-distance/95):0;
    const ease=reduced.matches?1:1-Math.pow(.86,dt/16.67);
    p.mx=mix(p.mx,dx*influence*.17*organic,ease);p.my=mix(p.my,dy*influence*.17*organic,ease);
    x+=p.mx;y+=p.my;
    for(const effect of effects){
      if(effect.type!=='wave')continue;
      const age=(effectClock-effect.start)/1900,dist=Math.hypot(x-effect.x,y-effect.y),radius=age*r*2.3;
      const crest=Math.exp(-Math.pow((dist-radius)/19,2))*Math.sin(Math.PI*clamp(0,1,age));
      x+=(x-effect.x)/(dist||1)*crest*9*organic;y+=(y-effect.y)/(dist||1)*crest*9*organic;
    }
    return {x,y,local};
  }
  function drawConnector(a,t,index){
    const clock=idleClock*.001,organic=1-t;
    const sway=reduced.matches?0:Math.sin(clock*.6+index*2)*3*organic;
    const ex=cx+a[0]*r+sway,ey=cy+a[1]*r+(reduced.matches?0:Math.cos(clock*.55+index)*3*organic);
    const angle=Math.atan2(ey-cy,ex-cx),start={x:cx+Math.cos(angle)*(coreRadius+9),y:cy+Math.sin(angle)*(coreRadius+9)},end={x:ex,y:ey};
    const c1={x:start.x-28,y:ey},c2={x:ex+26,y:ey};
    const mid=(start.x+ex)/2,orthogonal=[start,{x:mid,y:start.y},{x:mid,y:ey},end];
    const onPath=u=>{const a=bezier(start,c1,c2,end,u),b=along(orthogonal,u);return {x:mix(a.x,b.x,t),y:mix(a.y,b.y,t)};};
    const tone=palette[index===0?'yellow':index===1?'rose':'blue'];
    const cycle=(idleClock/8700)%1,activeIndex=Math.floor(cycle*3),moduleProgress=cycle*3-activeIndex;
    const active=t*(activeIndex===index?Math.sin(Math.PI*moduleProgress):0);
    ctx.strokeStyle=tone;ctx.lineWidth=1;ctx.beginPath();
    for(let j=0;j<=36;j++){const point=onPath(j/36);if(j)ctx.lineTo(point.x,point.y);else ctx.moveTo(point.x,point.y);}
    ctx.globalAlpha=mix(.32,.43,t);ctx.stroke();
    const phase=t>.7?moduleProgress:(idleClock/5600+index*.31)%1;
    const visiblePacket=t>.7?(activeIndex===index&&phase<.68):phase<.8;
    if(visiblePacket&&!reduced.matches){
      const u=clamp(0,1,phase/(t>.7?.68:.8)),point=onPath(u);
      ctx.globalAlpha=Math.sin(Math.PI*u)*.85;ctx.fillStyle=tone;ctx.beginPath();ctx.arc(point.x,point.y,2.4,0,Math.PI*2);ctx.fill();
    }
    ctx.globalAlpha=1;
    if(t<.99){
      const breathing=reduced.matches?0:Math.sin(clock*1.05+index*2)*.12;
      ctx.fillStyle=tone;ctx.globalAlpha=(1-t)*.85;ctx.beginPath();ctx.arc(ex,ey,5+breathing*3,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle=tone;ctx.globalAlpha=(1-t)*.14;ctx.beginPath();ctx.arc(ex,ey,10+breathing*5,0,Math.PI*2);ctx.stroke();
    }
    if(t>.02){
      const bw=36*t,bh=24*t;
      ctx.globalAlpha=t;ctx.fillStyle=palette.paper;ctx.fillRect(ex-bw/2,ey-bh/2,bw,bh);
      ctx.globalAlpha=t*(.14+active*.35);ctx.fillStyle=tone;ctx.fillRect(ex-bw/2,ey-bh/2,bw,bh);
      ctx.globalAlpha=t*(.48+active*.45);ctx.strokeStyle=tone;ctx.strokeRect(ex-bw/2,ey-bh/2,bw,bh);
      ctx.beginPath();ctx.moveTo(ex-bw/2+6,ey-4*t);ctx.lineTo(ex+bw/2-6,ey-4*t);ctx.moveTo(ex-bw/2+6,ey+4*t);ctx.lineTo(ex+2,ey+4*t);ctx.stroke();
    }
    ctx.globalAlpha=1;
  }
  function draw(dt){
    if(!w)return;ctx.clearRect(0,0,w,h);
    const t=smooth(value),seconds=idleClock*.001,quiet=reduced.matches;
    const organic=1-t,breathing=quiet?0:Math.sin(seconds*.68);
    scene.style.setProperty('--art-float-x',`${quiet?0:Math.sin(seconds*.43)*1.5*organic}px`);
    scene.style.setProperty('--art-float-y',`${quiet?0:Math.sin(seconds*.68)*2.1*organic}px`);
    scene.style.setProperty('--art-turn',`${(-18+(quiet?0:Math.sin(seconds*.36)*4))*organic}deg`);
    scene.style.setProperty('--art-scale',String(1+breathing*.012*organic+hover*.025));
    const colorTravel=coreRadius/92.5;
    scene.style.setProperty('--art-color-angle',`${quiet?0:(Math.sin(seconds*.22)*46+Math.sin(seconds*.39)*10)*organic}deg`);
    scene.style.setProperty('--art-flow-x',`${quiet?0:Math.sin(seconds*.32)*14*colorTravel*organic}px`);
    scene.style.setProperty('--art-flow-y',`${quiet?0:Math.sin(seconds*.27)*12*colorTravel*organic}px`);
    const scanPhase=(idleClock%9500)/9500,scanActive=scanPhase>.22&&scanPhase<.62&&!quiet;
    const scanU=clamp(0,1,(scanPhase-.22)/.4),scanX=cx-r+scanU*r*2;
    scene.style.setProperty('--art-sheen',`${scanActive?-180+scanU*360:-180}px`);
    if(t<.99){
      anchors.forEach((a,i)=>{
        const x=cx+a[0]*r*.75,y=cy+a[1]*r*.75,grad=ctx.createRadialGradient(x,y,0,x,y,r*.67);
        grad.addColorStop(0,palette[i===0?'yellow':i===1?'rose':'blue']);grad.addColorStop(1,palette.paper);
        ctx.globalAlpha=organic*(.055+breathing*.012);ctx.fillStyle=grad;ctx.fillRect(x-r,y-r,2*r,2*r);
      });ctx.globalAlpha=1;
    }
    ctx.strokeStyle=palette.lines;ctx.lineWidth=.7;
    for(let ring=0;ring<2;ring++){
      ctx.beginPath();const radius=r*(.97-ring*.17);
      for(let j=0;j<=120;j++){
        const angle=j/120*Math.PI*2,wave=quiet?0:Math.sin(seconds*.31+angle*2+ring)*.009;
        const round=radius*(1+.035*Math.sin(angle*3+ring)+wave);
        const square=radius*.9/Math.max(Math.abs(Math.cos(angle)),Math.abs(Math.sin(angle)));
        const rad=mix(round,square,t),x=cx+Math.cos(angle)*rad,y=cy+Math.sin(angle)*rad;
        if(j===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
      }
      ctx.globalAlpha=mix(.12,.12+ring*.08,t);ctx.stroke();
    }
    ctx.globalAlpha=1;
    const positions=dots.map(p=>position(p,t,quiet?0:dt));
    if(t>.5){
      ctx.strokeStyle=palette.lines;ctx.lineWidth=.5;ctx.globalAlpha=(t-.5)*.19;
      for(let i=0;i<positions.length;i++){
        if(i%21%4===0&&i+21<positions.length){const a=positions[i],b=positions[i+21];ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();}
        if(Math.floor(i/21)%4===0&&i%21<20){const a=positions[i],b=positions[i+1];ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();}
      }ctx.globalAlpha=1;
    }
    let nearest=null;
    if(pointer.active&&t>.6){
      nearest=positions.reduce((best,p)=>Math.hypot(p.x-pointer.x,p.y-pointer.y)<Math.hypot(best.x-pointer.x,best.y-pointer.y)?p:best,positions[0]);
      if(Math.hypot(nearest.x-pointer.x,nearest.y-pointer.y)>40)nearest=null;
    }
    positions.forEach((p,i)=>{
      if(Math.hypot(p.x-cx,p.y-cy)<coreRadius+14)return;
      const outer=Math.max(Math.abs(dots[i].gx),Math.abs(dots[i].gy));
      const scan=scanActive?Math.exp(-Math.pow((p.x-scanX)/16,2))*t:0;
      const sync=!quiet?(.5+.5*Math.sin(seconds*.64+i*.08))*.08*organic:0;
      ctx.globalAlpha=clamp(0,1,mix(.32,.64,t)*(outer>.8?.55:1)+sync+scan*.38);
      ctx.fillStyle=scan>.1?palette.blue:palette.dots;
      if(i%23===0){ctx.fillStyle=palette[i%3===0?'rose':i%3===1?'blue':'yellow'];ctx.globalAlpha=mix(.62,.8,t);}
      ctx.beginPath();ctx.arc(p.x,p.y,(i%23===0?mix(2.1,1.7,t):mix(1.2,1,t))+scan*.6,0,Math.PI*2);ctx.fill();
    });ctx.globalAlpha=1;
    anchors.forEach((a,i)=>drawConnector(a,t,i));
    if(t>.05){
      ctx.strokeStyle=palette.lines;ctx.lineWidth=.8;ctx.globalAlpha=t*.6;
      for(const size of [r*.9,coreRadius+9])for(const sx of [-1,1])for(const sy of [-1,1]){
        const x=cx+sx*size,y=cy+sy*size;
        ctx.beginPath();ctx.moveTo(x-sx*9,y);ctx.lineTo(x,y);ctx.lineTo(x,y-sy*9);ctx.stroke();
      }ctx.globalAlpha=1;
    }
    if(nearest){
      ctx.strokeStyle=palette.blue;ctx.globalAlpha=.36;ctx.lineWidth=.8;
      ctx.beginPath();ctx.moveTo(cx-r*.91,nearest.y);ctx.lineTo(cx+r*.91,nearest.y);ctx.moveTo(nearest.x,cy-r*.91);ctx.lineTo(nearest.x,cy+r*.91);ctx.stroke();
      ctx.globalAlpha=.85;ctx.strokeRect(nearest.x-4,nearest.y-4,8,8);ctx.globalAlpha=1;
    }
    effects=effects.filter(effect=>effectClock-effect.start<2100);
    for(const effect of effects){
      const age=clamp(0,1,(effectClock-effect.start)/1900);
      if(effect.type==='wave'){
        ctx.strokeStyle=palette.blue;ctx.globalAlpha=Math.sin(Math.PI*age)*.21*(1-t);ctx.lineWidth=1;
        ctx.beginPath();ctx.arc(effect.x,effect.y,age*r*2.3,0,Math.PI*2);ctx.stroke();
      }else{
        const points=route(effect.x,effect.y),point=along(points,smooth(age));
        ctx.globalAlpha=(1-age)*t*.42;ctx.strokeStyle=palette.blue;ctx.lineWidth=1;
        ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.stroke();
        ctx.globalAlpha=Math.sin(Math.PI*age)*t;ctx.fillStyle=palette.blue;ctx.beginPath();ctx.arc(point.x,point.y,3,0,Math.PI*2);ctx.fill();
      }
      ctx.globalAlpha=1;
    }
    if(selected&&quiet){ctx.strokeStyle=palette.blue;ctx.strokeRect(selected.x-4,selected.y-4,8,8);}
  }
  function canAnimate(){return visible&&document.visibilityState!=='hidden'&&root.isConnected&&w>0;}
  function tick(now){
    raf=0;if(!canAnimate()){lastWall=0;return;}
    if(lastDraw&&now-lastDraw<31){raf=requestAnimationFrame(tick);return;}
    const dt=lastWall?Math.min(now-lastWall,65):33.33;lastWall=now;lastDraw=now;
    const isReduced=reduced.matches;
    if(!paused&&!isReduced)idleClock+=dt;
    effectClock+=dt;transitionAge+=dt;
    value=isReduced?target:mix(from,target,smooth(transitionAge/1450));
    hover=mix(hover,pointer.active&&!isReduced?.7:0,isReduced?1:.12);
    draw(isReduced?0:dt);
    const changing=Math.abs(value-target)>.0001||Math.abs(hover-(pointer.active&&!isReduced?.7:0))>.005;
    if((!paused&&!isReduced)||changing||effects.length)raf=requestAnimationFrame(tick);
  }
  function run(){if(!raf&&canAnimate()){lastWall=0;lastDraw=0;raf=requestAnimationFrame(tick);}}
  function stop(){if(raf)cancelAnimationFrame(raf);raf=0;lastWall=0;lastDraw=0;}
  function select(next){
    if(next===target)return;
    from=value;target=next;transitionAge=0;effects=[];selected=null;
    scene.dataset.state=next?'precision':'purpose';core.setAttribute('aria-pressed',String(Boolean(next)));
    core.setAttribute('aria-label',next?labels.switchPurpose:labels.switchPrecision);
    label.textContent=next?labels.precision:labels.purpose;
    if(reduced.matches){value=target;draw(0);}else run();
  }
  function updatePause(){
    pause.disabled=reduced.matches;pause.textContent=reduced.matches?labels.reduced:paused?labels.resume:labels.pause;
    pause.setAttribute('aria-pressed',String(paused));
  }
  core.addEventListener('click',()=>select(target?0:1),options);
  pause.addEventListener('click',()=>{paused=!paused;updatePause();if(paused&&Math.abs(value-target)<.0001&&!effects.length)stop();else run();if(!paused)run();},options);
  function impulse(event){
    const box=scene.getBoundingClientRect();
    let x=event.detail===0?cx-r*.72:clamp(cx-r,cx+r,event.clientX-box.left);
    let y=event.detail===0?cy+r*.35:clamp(cy-r,cy+r,event.clientY-box.top);
    if(target){const step=r*.091;x=cx+Math.round((x-cx)/step)*step;y=cy+Math.round((y-cy)/step)*step;}
    if(reduced.matches){selected={x,y};draw(0);return;}
    effects.push({x,y,type:target?'route':'wave',start:effectClock});effects=effects.slice(-3);run();
  }
  field.addEventListener('click',impulse,options);
  hero.addEventListener('click',event=>{
    if(event.target.closest('a,button,input,textarea,h1,p'))return;
    const box=canvas.getBoundingClientRect(), x=event.clientX-box.left, y=event.clientY-box.top;
    if(Math.abs(x-cx)<=r*1.15&&Math.abs(y-cy)<=r*1.15)impulse(event);
  },options);
  hero.addEventListener('pointermove',event=>{
    if(reduced.matches||event.pointerType==='touch')return;
    const box=scene.getBoundingClientRect();const x=event.clientX-box.left,y=event.clientY-box.top;
    pointer={x,y,active:Math.abs(x-cx)<=r*1.15&&Math.abs(y-cy)<=r*1.15};run();
  },options);
  hero.addEventListener('pointerleave',()=>{pointer.active=false;run();},options);
  const resizeObserver=new ResizeObserver(resize);resizeObserver.observe(scene);
  window.addEventListener('resize',resize,options);
  const intersectionObserver=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;if(visible)run();else stop();});intersectionObserver.observe(scene);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')stop();else run();},options);
  const appearanceObserver=new MutationObserver(()=>{colors();draw(0);});appearanceObserver.observe(document.documentElement,{attributes:true,attributeFilter:['class','style','data-theme']});
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>{colors();draw(0);},options);
  reduced.addEventListener('change',()=>{value=target;from=target;transitionAge=1500;hover=0;effects=[];pointer.active=false;stop();updatePause();draw(0);if(!reduced.matches)run();},options);
  document.addEventListener('astro:before-swap',()=>{stop();controller.abort();resizeObserver.disconnect();intersectionObserver.disconnect();appearanceObserver.disconnect();delete root.dataset.motionReady;},{once:true,signal:controller.signal});
  updatePause();resize();
}

if(document.readyState==='loading'){document.addEventListener('DOMContentLoaded',initHeroMotion,{once:true});}else{initHeroMotion();}
document.addEventListener('astro:page-load',initHeroMotion);
