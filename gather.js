(() => {
  const title = document.querySelector('.statement');
  const stage = title.parentElement;
  const layer = document.querySelector('#gather');
  const ctx = layer.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = x => Math.max(0, Math.min(1, x));
  const smooth = x => x*x*(3-2*x);
  const stars = [];
  let seed = 2027;
  const random = () => (seed = seed*16807 % 2147483647)/2147483647;

  // Sample only ink from the same artboard image used for the final lettering.
  function sample() {
    const mask = document.createElement('canvas');
    mask.width = 1320;
    mask.height = 103;
    const m = mask.getContext('2d');
    m.drawImage(title,0,0,1320,103);
    const pixels = m.getImageData(0,0,1320,103).data;
    for (let y=0; y<103; y+=3) {
      for (let x=0; x<1320; x+=3) {
        const u = x+random()*3, v = y+random()*3;
        if (pixels[4*(Math.floor(v)*1320+Math.floor(u))+3] > 100) {
          stars.push({u:u/1320,v:v/103,x:random(),y:random(),phase:random()*6.28,
            size:.55+random()**3*1.55,delay:random()*.22});
        }
      }
    }
  }
  const glow = document.createElement('canvas');
  glow.width = glow.height = 48;
  const g = glow.getContext('2d');
  const gradient = g.createRadialGradient(24,24,0,24,24,24);
  gradient.addColorStop(0,'white');
  gradient.addColorStop(.105,'#e8faff');
  gradient.addColorStop(.21,'#89ceff78');
  gradient.addColorStop(.48,'#439eff29');
  gradient.addColorStop(1,'#438bff00');
  g.fillStyle = gradient;
  g.fillRect(0,0,48,48);

  let start = null, done = false, frame = 0;
  function request() {
    if (!frame) frame = requestAnimationFrame(draw);
  }
  function draw(now) {
    frame = 0;
    const box = stage.getBoundingClientRect();
    const w = box.width, h = box.height;
    const approach = clamp(1-box.top/(.77*h));
    // Re-arm only after returning well into the cover.
    if (!approach) { start = null; done = false; }
    // Scroll drives the whole approach. Finish even if the wheel stops just short.
    const travel = clamp((approach * .77) / .73);
    const settleAt = .74;
    if (travel < settleAt) start = null;
    else if (start === null) start = now;
    const finish = start === null ? 0 :
      settleAt + (1-settleAt)*clamp((now-start)/520);
    const progress = Math.max(travel, finish);
    if (progress >= 1) done = true;
    if (done || reduce.matches || !approach) {
      layer.hidden = true;
      title.style.opacity = done || reduce.matches ? '1' : '0';
      return;
    }
    const rect = title.getBoundingClientRect();
    const reveal = smooth(clamp((progress-.84)/.16));
    title.style.opacity = reveal;
    layer.hidden = false;
    const dpr = Math.min(2,devicePixelRatio);
    const width = Math.round(w*dpr), height = Math.round(h*dpr);
    if (layer.width !== width || layer.height !== height) {
      layer.width = width;
      layer.height = height;
    }
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.clearRect(0,0,w,h);
    ctx.globalCompositeOperation = 'lighter';
    for (const s of stars) {
      const brightness = smooth(clamp((approach-s.delay*2)/.56));
      if (!brightness) continue;
      const p = smooth(clamp((progress-s.delay*.65)/.80));
      const wave = s.phase + now*.0012;
      const x = (s.x*w+Math.cos(wave)*5)*(1-p)+(rect.left+s.u*rect.width)*p;
      const y = (s.y*h+Math.sin(wave)*6)*(1-p)+(rect.top+s.v*rect.height)*p;
      const radius = (s.size*(1-p)+.86*p)*5*Math.min(1.4,w/1200);
      ctx.globalAlpha = brightness*(1-reveal)*(.48+.28*Math.sin(wave*2)+.23*p);
      ctx.drawImage(glow,x-radius,y-radius,radius*2,radius*2);
    }
    request();
  }
  title.decode().then(() => {
    sample();
    if (!stars.length) return;
    addEventListener('scroll', request, {passive:true});
    addEventListener('resize', request);
    reduce.addEventListener('change',request);
    request();
  }).catch(() => { title.style.opacity = '1'; });
})();
