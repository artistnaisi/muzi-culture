(() => {
  const ball = document.querySelector('#brand-ball');
  const sheet = document.querySelector('#brand-sheet');
  const ctx = ball.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  // Optical size by sheet cell, independent of the perspective scale.
  const sizes = [
    .92,1.22,.83,1.12,1.06,.76, 1.15,.91,1.04,.74,1.18,.84,
    .96,.77,1.11,.87,.75,1.18, .91,1.24,.93,.82,1.2,.99
  ];
  // in77, 印象城, 国太发展, 大有境, 天猫, 圆融广场
  const padding = {2:.76,4:.78,6:.79,8:.78,18:.79,21:.80};
  const atlas = document.createElement('canvas');
  const accents = [
    [1.14,'#f6fffc',.26,'#c6ffea',.74,'#51efae','#92ffdc'],
    [.81,'#b7faff',.32,'#fffaff',.72,'#e893ff','#92eaff'],
    [1.23,'#d284ff',.40,'#c353ef',.76,'#ff340f','#ff8b16'],
    [.92,'#fff',.19,'#fcf9ff',.70,'#beb9b1','#877959'],
    [.77,'#e1ffba',.24,'#8bffc9',.68,'#00db8b','#008666'],
    [1.35,'#fff',.36,'#edbbff',.69,'#cc8af8','#8cecff'],
    [.82,'#a2fbff',.38,'#85e8ff',.84,'#d1fffc','#83eada'],
    [1.05,'#705e27',.32,'#997022',.63,'#e3a345','#fff0b0'],
    [.72,'#fbecff',.22,'#ed8fff',.68,'#d95cce','#ff8320'],
    [1.32,'#fff',.22,'#d9fcff',.80,'#81dff7','#c3f4ff'],
    [.89,'#ffc062',.16,'#ffe4a3',.36,'#ffaf44','#ffdb91'],
    [1.05,'#9cefff',.30,'#e9ffff',.67,'#d69aff','#aabfff']
  ];
  // Equal-area sites. Interleave small accents among the 24 marks.
  const points = Array.from({length:36},(_,i)=>{
    const y = (i+.5)/18-1, r = Math.sqrt(1-y*y), a = i*2.399963+1.2;
    return {x:r*Math.cos(a),y,z:r*Math.sin(a),i,
      logo:i%3===1 ? -1 : Math.floor(i/3)*2+Number(i%3===2)};
  });
  function rotate(yaw,pitch) {
    const c=Math.cos(yaw),s=Math.sin(yaw),u=Math.cos(pitch),v=Math.sin(pitch);
    for(const p of points) {
      const z=p.z*c-p.x*s;
      p.x=p.x*c+p.z*s;
      p.z=z*u-p.y*v;
      p.y=p.y*u+z*v;
    }
  }
  let dx=0,dy=0,tx=0,ty=0,vx=0,vy=0,drag=null;
  let visible=false, frame=0, last=0;
  function wake(){
    if(visible && !frame) frame=requestAnimationFrame(draw);
  }
  function draw(now){
    frame=0;
    const dt=Math.min(.05,(now-last)/1000);
    last=now;
    if(!drag && !reduce.matches){
      const friction=Math.exp(-dt/2.35);
      vx*=friction; vy*=friction;
      rotate((.115+vx)*dt,(.019+vy)*dt);
    }
    dx+=(tx-dx)*(1-Math.exp(-dt*7));
    dy+=(ty-dy)*(1-Math.exp(-dt*7));
    const size=ball.width;
    ctx.setTransform(size/1000,0,0,size/1000,0,0);
    ctx.clearRect(0,0,1000,1000);
    points.sort((a,b)=>a.z-b.z);
    for(const p of points){
      const depth=(1+p.z)/2;
      const scale=1/(1-.18*p.z);
      const x=500+dx+p.x*332*scale, y=500+dy+p.y*332*scale;
      const accent=accents[Math.floor(p.i/3)];
      const r=p.logo<0 ? (19+depth*28)*accent[0] : (31+depth*46)*sizes[p.logo];
      ctx.globalAlpha=.54+.46*depth;
      ctx.beginPath();
      ctx.arc(x,y,r,0,2*Math.PI);
      if(p.logo<0){
        const [,core,a,inner,b,outer,rim]=accent;
        const grad=ctx.createRadialGradient(x-r*.04,y-r*.06,0,x,y,r);
        grad.addColorStop(0,core);
        grad.addColorStop(a,inner);
        grad.addColorStop(b,outer);
        grad.addColorStop(1,rim);
        ctx.fillStyle=grad;
        ctx.fill();
      }else{
        ctx.save();
        ctx.clip();
        ctx.drawImage(atlas,p.logo%6*256,Math.floor(p.logo/6)*256,256,256,x-r,y-r,2*r,2*r);
        ctx.restore();
      }
    }
    if(!reduce.matches) wake();
  }
  function hover(e){
    if(e.pointerType==='touch'||reduce.matches) return;
    const rect=ball.getBoundingClientRect();
    tx=(.5-(e.clientX-rect.left)/rect.width)*118;
    ty=(.5-(e.clientY-rect.top)/rect.height)*118;
  }
  ball.addEventListener('pointerdown',e=>{
    if(drag || e.button!==0) return;
    ball.setPointerCapture(e.pointerId);
    drag=e;
    vx=vy=tx=ty=0;
  });
  ball.addEventListener('pointermove',e=>{
    if(!drag) return hover(e);
    if(e.pointerId!==drag.pointerId) return;
    const k=2.65/ball.clientWidth;
    const x=(e.clientX-drag.clientX)*k,y=(e.clientY-drag.clientY)*k;
    rotate(x,y);
    const dt=Math.max(.006,(e.timeStamp-drag.timeStamp)/1000);
    const gain=1-Math.exp(-dt*22);
    const speed=Math.max(dt,Math.hypot(x,y)/3.2);
    vx+=(x/speed-vx)*gain;
    vy+=(y/speed-vy)*gain;
    drag=e;
    wake();
  });
  function release(e){
    if(!drag || e.pointerId!==drag.pointerId) return;
    const coast=e.type==='pointerup' ? Math.exp(-Math.max(0,e.timeStamp-drag.timeStamp-45)/85) : 0;
    vx*=coast; vy*=coast;
    drag=null;
  }
  for(const event of ['pointerup','pointercancel','lostpointercapture']) ball.addEventListener(event,release);
  ball.addEventListener('pointerleave',()=>{tx=ty=0});
  reduce.addEventListener('change',wake);
  sheet.decode().then(()=>{
    // Flatten the white margins before applying depth opacity once per disk.
    atlas.width=sheet.naturalWidth;
    atlas.height=sheet.naturalHeight;
    const tiles=atlas.getContext('2d',{alpha:false});
    tiles.fillStyle='#fff';
    tiles.fillRect(0,0,atlas.width,atlas.height);
    tiles.imageSmoothingQuality='high';
    for(let i=0;i<24;i++){
      const x=i%6*256,y=Math.floor(i/6)*256;
      const inset=Math.round(128*(1-(padding[i] || 1)));
      tiles.drawImage(sheet,x,y,256,256,x+inset,y+inset,256-2*inset,256-2*inset);
    }
    new ResizeObserver(()=>{
      const size=Math.min(2048,Math.round(ball.clientWidth*devicePixelRatio));
      if(ball.width!==size) ball.width=ball.height=size;
      wake();
    }).observe(ball);
    new IntersectionObserver(([entry])=>{
      visible=entry.isIntersecting;
      if(visible){last=performance.now();wake();}
      else {cancelAnimationFrame(frame);frame=0;}
    }).observe(ball);
  });
})();
