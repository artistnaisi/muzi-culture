(() => {
  'use strict';
  const hero = document.querySelector('.hero');
  const video = hero.querySelector('video');
  const canvas = document.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const settings = Object.freeze({
    stars: 0.87, parallax: 2.05, floatMotion: 3.3,
    floatSpeed: 1.0, variation: 1.15, inertia: 1.55
  });
  const planes = [
    { density: 275, depth: .008, amp: 18, radius: [.35,.68], alpha: [.12,.32], scroll: .18 },
    { density: 185, depth: .021, amp: 31, radius: [.48,.90], alpha: [.21,.49], scroll: .38 },
    { density: 52, depth: .042, amp: 48, radius: [.65,1.28], alpha: [.35,.76], scroll: .69 }
  ];
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const wrap = (x, size) => ((x + 16) % (size + 32) + size + 32) % (size + 32) - 16;
  const tau = 2 * Math.PI;
  let width, height, scale, time = 0, last = performance.now();
  let scrollDepth = 0, playing = false;
  const pages = new Map();
  const pointer = { x: 0, y: 0, active: false, last: -Infinity };
  const shift = [0, 0], velocity = [0, 0], target = [0, 0];
  let brush = null, idleMix = 1;
  // Paint the soft halo once. Only bright and nearby stars use it.
  const halo = document.createElement('canvas');
  halo.width = halo.height = 64;
  const light = halo.getContext('2d');
  const bloom = light.createRadialGradient(32, 32, 0, 32, 32, 32);
  bloom.addColorStop(0, '#96d6ed');
  bloom.addColorStop(.22, '#5da2cf80');
  bloom.addColorStop(.55, '#336e9d33');
  bloom.addColorStop(1, '#23548200');
  light.fillStyle = bloom;
  light.fillRect(0, 0, 64, 64);

  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    scale = clamp(height / 1080, .45, 1.55);
    const ratio = Math.min(devicePixelRatio || 1, 1.75);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    pages.clear();
    brush = null;
    pointer.active = false;
    updateScroll();
  }

  function updateScroll() {
    scrollDepth = Math.max(0, window.scrollY);
    const visible = scrollDepth < hero.parentElement.offsetHeight;
    hero.hidden = !visible;
    const shouldPlay = visible && !document.hidden;
    if (shouldPlay === playing) return;
    playing = shouldPlay;
    if (playing) video.play().catch(() => { playing = false; });
    else video.pause();
  }

  // The same depth and row regenerate the same sky when revisited.
  function makePage(layer, row) {
    const p = planes[layer];
    let seed = 98217 ^ Math.imul(row, 0x9e3779b1) ^ Math.imul(layer, 0x45d9f3b);
    const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    const range = (a, b) => a + (b - a) * rand();
    const count = Math.round(p.density * Math.min(width * height, 4200000) / 1080 ** 2);
    return Array.from({ length: count }, () => {
      const angle = rand() * tau;
      return {
        x: rand() * width, y: rand() * height,
        r: range(...p.radius), alpha: range(...p.alpha), amp: range(.55, 1.5) * p.amp,
        phase: rand() * tau, phase2: rand() * tau, phase3: rand() * tau,
        omega: range(.09,.23), omega2: range(.10,.28), omega3: range(.05,.15),
        cos: Math.cos(angle), sin: Math.sin(angle),
        depth: range(.65,1.35), cross: range(-.22,.22),
        tw: range(.3,1.1), twPhase: rand() * tau,
        ox: 0, oy: 0, vx: 0, vy: 0, shine: 0
      };
    });
  }

  function onMove(e) {
    if (e.pointerType === 'touch') return;
    const now = performance.now(), x = e.clientX, y = e.clientY;
    if (pointer.active) {
      const dx = x - pointer.x, dy = y - pointer.y;
      if (now - pointer.last > 220) {
        target[0] = shift[0];
        target[1] = shift[1];
      }
      target[0] = clamp(target[0] + 2 * dx / width, -1.45, 1.45);
      target[1] = clamp(target[1] + 2 * dy / height, -1.45, 1.45);
      // Accumulate all events within a frame into a swept segment.
      if (!brush) brush = { x: pointer.x, y: pointer.y };
    }
    Object.assign(pointer, { x, y, active: true, last: now });
  }
  function release() { pointer.active = false; brush = null; }
  function move(dt, now) {
    const idle = (now - pointer.last) / 1000;
    const follow = clamp((.22 - idle) / .185, 0, 1);
    const damping = .95 + 1.35 / (.3 + settings.inertia);
    idleMix += (clamp((idle - .25) / 1.25, 0, 1) - idleMix) * (1 - Math.exp(-dt * 1.2));
    const steps = Math.max(1, Math.ceil(dt * 120)), h = dt / steps;
    for (let j = 0; j < steps; j++) {
      for (let i = 0; i < 2; i++) {
        const a = follow * (48 * (target[i] - shift[i]) - 10 * velocity[i])
                - (1 - follow) * damping * velocity[i];
        velocity[i] += a * h;
        shift[i] = clamp(shift[i] + velocity[i] * h, -1.6, 1.6);
      }
    }
  }

  function sweep(s, x, y, layer, dt) {
    if (brush) {
      const dx = pointer.x - brush.x, dy = pointer.y - brush.y;
      const length2 = dx * dx + dy * dy;
      const f = clamp(((x - brush.x) * dx + (y - brush.y) * dy) / (length2 || 1), 0, 1);
      const rx = x - brush.x - f * dx, ry = y - brush.y - f * dy;
      const distance = Math.hypot(rx, ry);
        // Keep the dense far field quiet while nearby points catch the stroke.
        const radius = clamp(height * .20, 115, 225) * (.76 + .07 * layer);
      if (distance < radius && length2 > 0) {
        const length = Math.sqrt(length2);
        const weight = (1 - distance / radius) ** 2;
        const push = Math.min(length, 86) * weight * (1.65 + layer * 1.15);
        s.vx += push * (.72 * dx / length + .94 * rx / (distance + 5));
        s.vy += push * (.72 * dy / length + .94 * ry / (distance + 5));
          s.shine = Math.min(.86, s.shine + weight * length * .026);
      }
    }
    // Damped spring back to this star's own drifting position.
    const drag = Math.exp(-dt * 7.8 / settings.inertia);
    s.vx = clamp((s.vx - s.ox * 18 * dt) * drag, -270, 270);
    s.vy = clamp((s.vy - s.oy * 18 * dt) * drag, -270, 270);
    s.ox += s.vx * dt;
    s.oy += s.vy * dt;
    s.shine *= Math.exp(-dt * 2.8);
  }

  function draw(dt) {
    ctx.clearRect(0, 0, width, height);
    const t = time * settings.floatSpeed;
    const free = settings.floatMotion * (.65 + .35 * idleMix);
    const v = settings.variation, used = new Set();
    planes.forEach((p, layer) => {
      const depth = scrollDepth * p.scroll;
      const center = Math.floor(depth / height);
      const layerX = Math.sin(t * (.10 + layer * .025) + layer * 2.3) * p.amp * scale * free * .45;
      const layerY = Math.cos(t * (.08 + layer * .023) + layer * 1.7) * p.amp * scale * free * .35;
      const dx = -shift[0] * width * p.depth * 1.55 * settings.parallax;
      const dy = -shift[1] * height * p.depth * 1.55 * settings.parallax;
      for (let row = center - 1; row <= center + 2; row++) {
        const key = layer + '/' + row;
        used.add(key);
        if (!pages.has(key)) pages.set(key, makePage(layer, row));
        const top = row * height - depth;
        for (const s of pages.get(key)) {
          const a = s.amp * scale * free;
          const u = (Math.sin(t*s.omega+s.phase) + .37*Math.sin(t*s.omega3+s.phase3)) * a;
          const w = (Math.cos(t*s.omega2+s.phase2) + .28*Math.sin(t*s.omega3*1.2+s.phase)) * a * .76;
          const gain = 1 + (s.depth - 1) * v;
          const y = top + s.y + layerY + (u*s.sin + w*s.cos)*v + dy*gain - dx*s.cross*v;
          if (y < -100 || y > height + 100) {
            s.ox = s.oy = s.vx = s.vy = s.shine = 0;
            continue;
          }
          const x = wrap(s.x + layerX + (u*s.cos - w*s.sin)*v + dx*gain + dy*s.cross*v, width);
          sweep(s, x, y, layer, dt);
          const px = x + s.ox, py = y + s.oy;
          const tw = .83 + .17 * Math.sin(time*s.tw + s.twPhase);
          // The video has its own distant stars. Ease up the live layer below it.
          const live = .55 + .45 * clamp(((py + scrollDepth) / height - .70) / .24, 0, 1);
          const opacity = clamp(s.alpha * settings.stars * tw * 1.65 * live + .57*s.shine, 0, 1);
          const r = s.r * (1 + .42 * s.shine);
          if (layer === 2 || s.shine > .06) {
            const radius = 7 * r + 5 * s.shine;
            ctx.globalAlpha = opacity * (.32 + .3 * s.shine);
            ctx.drawImage(halo, px - radius, py - radius, radius * 2, radius * 2);
          }
          ctx.globalAlpha = opacity * (.19 + s.shine * .22);
          ctx.fillStyle = '#4b6b66';
          ctx.beginPath(); ctx.arc(px, py, r*2.4, 0, tau); ctx.fill();
          ctx.globalAlpha = opacity;
          ctx.fillStyle = s.shine > .2 ? '#9fccd7' : '#70958f';
          ctx.beginPath(); ctx.arc(px, py, r, 0, tau); ctx.fill();
        }
      }
    });
    for (const key of pages.keys()) if (!used.has(key)) pages.delete(key);
    brush = null;
    ctx.globalAlpha = 1;
  }
  function render(now) {
    const dt = clamp((now - last) / 1000, 0, .05);
    last = now;
    time += dt;
    move(dt, now);
    draw(dt);
    requestAnimationFrame(render);
  }
  addEventListener('scroll', updateScroll, { passive: true });
  addEventListener('keydown', event => {
    if (event.key !== 'Home' || event.defaultPrevented) return;
    event.preventDefault();
    window.scrollTo(0, 0);
    updateScroll();
  });
  document.querySelector('.return-top').addEventListener('click', () => {
    document.querySelector('.space').focus({preventScroll:true});
    window.scrollTo({top:0, behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
  });
  addEventListener('resize', resize);
  addEventListener('pointermove', onMove, { passive: true });
  addEventListener('blur', release);
  document.documentElement.addEventListener('pointerleave', release);
  document.addEventListener('visibilitychange', updateScroll);
  document.addEventListener('pointerdown', updateScroll, { passive: true });
  resize();
  requestAnimationFrame(render);
})();
