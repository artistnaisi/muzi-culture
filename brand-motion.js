(() => {
  const box = document.querySelector('.muzi-name');
  const image = box.querySelector('img');
  const canvas = document.createElement('canvas');
  const W = canvas.width = 452, H = canvas.height = 163;
  const ctx = canvas.getContext('2d');
  const pixels = ctx.createImageData(W, H);
  const clamp = x => Math.min(1, Math.max(0, x));
  const bell = x => Math.exp(-x*x);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  // Signed distances to the four original glyphs. Padding prevents adjacent
  // strokes entering the blur when the letter widths change.
  const N = 144;
  function field(left, width) {
    ctx.clearRect(0, 0, N, N);
    ctx.drawImage(image, left, 0, width, 99, 22, 22, width, 99);
    const data = ctx.getImageData(0, 0, N, N).data;
    const inside = new Float32Array(N*N), outside = new Float32Array(N*N);
    for (let i = 0; i < inside.length; i++) {
      const a = data[4*i+3]/255;
      inside[i] = a === 0 ? 999 : Math.max(0, .5-a);
      outside[i] = a === 1 ? 999 : Math.max(0, a-.5);
    }
    for (const f of [inside, outside]) {
      for (const dir of [1,-1]) {
        for (let y = 1; y < N-1; y++) for (let x = 1; x < N-1; x++) {
          const i = dir > 0 ? y*N+x : N*N-1-y*N-x;
          f[i] = Math.min(f[i], f[i-dir]+1, f[i-N*dir]+1,
            f[i-(N+1)*dir]+1.414, f[i-(N-1)*dir]+1.414);
        }
      }
    }
    for (let i = 0; i < inside.length; i++) inside[i] = outside[i] - inside[i];
    return inside;
  }
  function sample(f,x,y) {
    if (x < 1 || x > N-2 || y < 1 || y > N-2) return -50;
    const i = (y|0)*N + (x|0), u=x%1, v=y%1;
    return (f[i]*(1-u)+f[i+1]*u)*(1-v)+(f[i+N]*(1-u)+f[i+N+1]*u)*v;
  }
  function coverage(d) {
    const a = clamp(.5 + d);
    return a*a*(3-2*a);
  }

  let glyphs, active = false, power = 0, focus = 0, goal = 0;
  let last = 0, frame = 0, direction = 1, moved = 0;
  const trail = [0,0,0,0];
  function paint(now) {
    const dt = Math.min(.05, (now-last)/1000);
    last = now;
    power += (Number(active)-power)*(1-Math.exp(-dt*(active?15:9)));
    focus += (goal-focus)*(1-Math.exp(-dt*24));
    const data = pixels.data;
    data.fill(0);
    const weights = glyphs.map((_,i) => bell((i-focus)/.87));
    const widths = weights.map(w => 1 + power*(1.02*w-.3));
    const total = widths.reduce((a,b) => a+b);
    let edge = 24;
    for (let i=0; i<4; i++) {
      const span = 404*widths[i]/total, center = edge + span/2;
      const amount = weights[i]*power;
      const sx = (span-4-6*amount)/98;
      const sy = 1+.115*amount;
      const shift = power*(5.9*weights[i]-2.05);
      const split = trail[i]*power;
      const blur = 1.65 + 12*amount*amount;
      const rgb = direction*split*12;
      const x0 = Math.max(0,Math.floor(edge-18)), x1 = Math.min(W, Math.ceil(edge+span+18));
      for (let y=5; y<H-5; y++) {
        const fy = 71 + (y-81)/sy;
        for (let x=x0; x<x1; x++) {
          const fx = 71 + (x+.5-center)/sx;
          const g = coverage((sample(glyphs[i],fx,fy)+shift)/blur);
          const r = split < .01 ? g : coverage((sample(glyphs[i],fx+rgb/sx,fy)+shift)/blur);
          const b = split < .01 ? g : coverage((sample(glyphs[i],fx-rgb/sx,fy)+shift)/blur);
          const alpha = Math.max(r,g,b);
          if (!alpha) continue;
          const k = (y*W+x)*4;
          if (data[k+3] > alpha*255) continue;
          data[k]=255*r/alpha; data[k+1]=255*g/alpha; data[k+2]=255*b/alpha;
          data[k+3]=255*alpha;
        }
      }
      edge += span;
      trail[i] *= Math.exp(-dt*7.5);
    }
    ctx.putImageData(pixels,0,0);
    box.classList.add('is-live');
    frame = 0;
    if (!active && power < .006) {
      box.classList.remove('is-live');
      ctx.clearRect(0,0,W,H);
      power = 0;
    } else if (Math.abs(Number(active)-power)>.001 || Math.abs(goal-focus)>.001 || Math.max(...trail)>.005) {
      frame = requestAnimationFrame(paint);
    }
  }
  function wake() {
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(paint);
  }
  function move(e) {
    if (e.pointerType === 'touch' || reduced.matches) return;
    const rect = box.getBoundingClientRect();
    const next = Math.max(0,Math.min(3,4*(e.clientX-rect.left)/rect.width-.5));
    const now = performance.now();
    if (!active) focus = next;
    else if (next !== goal) {
      const delta = next-goal;
      direction = Math.sign(delta);
      const speed = clamp(Math.abs(delta)*120/Math.max(5,Math.min(45,now-moved)));
      for (let i=0;i<4;i++) {
        const dist = Math.max(0, Math.min(next,goal)-i, i-Math.max(next,goal));
        trail[i] = Math.max(trail[i],speed*bell(dist/.88));
      }
    }
    goal = next;
    moved = now;
    active = true;
    wake();
  }
  function leave() { if (active) { active=false; wake(); } }
  image.decode().then(() => {
    glyphs = [field(0,99),field(103,97),field(204,99),field(306,98)];
    ctx.clearRect(0,0,W,H);
    canvas.setAttribute('aria-hidden','true');
    box.append(canvas);
    box.addEventListener('pointerenter',move);
    box.addEventListener('pointermove',move);
    box.addEventListener('pointerleave',leave);
    window.addEventListener('blur',leave);
  });
})();
