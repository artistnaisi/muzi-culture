(() => {
  const mark = document.querySelector('.mark');
  const svg = mark.querySelector('svg');
  const view = svg.viewBox.baseVal;
  const path = new Path2D(svg.querySelector(':scope > path').getAttribute('d'));
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = n => Math.min(1, Math.max(0, n));
  let size, field, source, image, frame = 0, previous = 0;
  let x = .5, y = .5, goalX = x, goalY = y, strength = 0, active = false;
  let mask, trailX = 0, trailY = 0;
  canvas.setAttribute('aria-hidden', 'true');
  mark.append(canvas);
  const glass = mark.querySelector('.mark-glass img');
  const showGlass = () => mark.classList.add('has-glass');
  if (glass.complete && glass.naturalWidth) showGlass();
  else glass.addEventListener('load', showGlass, { once:true });

  // Rasterize only the right-hand compound path from source/png/logo.svg.
  // Cache signed distances on resize for the interactive outline.
  function prepare() {
    const side = Math.min(768, Math.max(256, Math.ceil(mark.clientWidth * devicePixelRatio * 2.25)));
    if (side === size) return;
    size = canvas.width = canvas.height = side;
    const k = side / (1.5 * view.width);
    ctx.setTransform(k, 0, 0, k, side / 6 - k * view.x, side / 6 - k * view.y);
    ctx.fillStyle = '#fff';
    ctx.fill(path);
    image = ctx.getImageData(0, 0, side, side);
    ctx.resetTransform();
    ctx.clearRect(0, 0, side, side);
    const n = side * side;
    field = new Float32Array(n);
    source = new Uint8Array(n);
    mask = new Uint8ClampedArray(n);
    for (let i = 0; i < n; i++) {
      const alpha = source[i] = image.data[i * 4 + 3];
      field[i] = alpha === 0 || alpha === 255 ? side : Math.abs(alpha/255 - .5);
      image.data.fill(255, i * 4, i * 4 + 3);
    }
    // Seed sharp horizontal/vertical transitions as well as antialiased pixels.
    for (let i = side; i < n - side; i++) {
      if (Math.abs(source[i] - source[i-1]) === 255) field[i] = field[i-1] = .5;
      if (Math.abs(source[i] - source[i-side]) === 255) field[i] = field[i-side] = .5;
    }
    for (const step of [1, -1]) {
      for (let j = side + 1; j < n - side - 1; j++) {
        const i = step > 0 ? j : n - j - 1;
        field[i] = Math.min(field[i], field[i-step]+1, field[i-step*side]+1,
          field[i-step*(side-1)]+Math.SQRT2, field[i-step*(side+1)]+Math.SQRT2);
      }
    }
    for (let i = 0; i < n; i++) if (source[i] >= 128) field[i] *= -1;
    if (active) wake();
  }

  function paint(now) {
    const dt = Math.min(.05, (now - previous) / 1000);
    previous = now;
    frame = 0;
    const follow = 1 - Math.exp(-dt*19);
    const decay = Math.exp(-dt*7.5);
    trailX = trailX*decay + (goalX-x)*follow;
    trailY = trailY*decay + (goalY-y)*follow;
    x += (goalX - x) * follow;
    y += (goalY - y) * follow;
    strength += (+active - strength) * (1 - Math.exp(-dt*(active ? 14 : 11)));
    if (!active && strength < .004) {
      mark.classList.remove('is-soft');
      ctx.clearRect(0, 0, size, size);
      strength = 0;
      trailX = trailY = 0;
      return;
    }
    const unit = size / 1.5;
    const radius2 = (.57 * unit) ** 2;
    const halfStroke = unit * .014;
    const pixels = image.data;
    pixels.fill(255);
    for (let row = 0, i = 0; row < size; row++) {
      const dy = row + .5 - (y+.25)*unit;
      for (let col = 0; col < size; col++, i++) {
        const dx = col + .5 - (x+.25)*unit;
        const f = 1 - (dx*dx+dy*dy) / radius2;
        const offset = i*4 + 3;
        if (f <= 0 || field[i] > unit*.27) {
          pixels[offset] = source[i];
          continue;
        }
        // A variable disk of confusion widens the stroke near the pointer.
        // Its intensity falls as the same white line spreads over more area.
        const spread = .209 * unit * f*f*f * strength;
        const r = clamp((field[i]+halfStroke)/(halfStroke + spread));
        const gain = Math.min(1, 2.3*halfStroke / (spread + .5*halfStroke));
        // Feather broad halos at the two inner joins without thinning sharp lines.
        const edge = 1 - r*r;
        const feather = clamp(spread / (halfStroke * 4));
        const soft = gain * ((1-feather)*Math.sqrt(edge)*clamp((1-r)*4) + feather*edge*edge);
        const mix = clamp(spread / (halfStroke * .83));
        pixels[offset] = source[i] + mix * (255*soft - source[i]);
      }
    }
    // Separate the softened stroke along the direction of travel.
    const speed = Math.hypot(trailX, trailY);
    if (speed > .002) {
      for (let i=0; i<mask.length; i++) mask[i] = pixels[i*4+3];
      const amount = unit*.075*strength/Math.max(.32,speed);
      const sample = (u,v) => {
        const a = Math.floor(u), b = Math.floor(v), i = a+b*size;
        const fx = u-a, fy = v-b;
        return (mask[i]*(1-fx)+mask[i+1]*fx)*(1-fy)
             + (mask[i+size]*(1-fx)+mask[i+size+1]*fx)*fy;
      };
      for (let row=1; row<size-1; row++) {
        const dy = row-(y+.25)*unit;
        for (let col=1; col<size-1; col++) {
          const dx = col-(x+.25)*unit;
          const f = 1-(dx*dx+dy*dy)/radius2;
          const i = row*size+col;
          if (f<=0 || field[i]>unit*.32) continue;
          const sx = trailX*amount*f*f, sy = trailY*amount*f*f;
          const r = sample(col+sx,row+sy), g = mask[i], b = sample(col-sx,row-sy);
          const alpha = Math.max(r,g,b);
          if (!alpha) continue;
          const k = i*4;
          pixels[k] = 255*r/alpha;
          pixels[k+1] = 255*g/alpha;
          pixels[k+2] = 255*b/alpha;
          pixels[k+3] = alpha;
        }
      }
    }
    ctx.putImageData(image, 0, 0);
    mark.classList.add('is-soft');
    if (!active || speed > .002 || strength < .999 || Math.abs(x-goalX)+Math.abs(y-goalY) > .0005) {
      frame = requestAnimationFrame(paint);
    }
  }
  function wake() {
    if (frame) return;
    previous = performance.now();
    frame = requestAnimationFrame(paint);
  }
  function point(e) {
    if (e.pointerType === 'touch' || reduce.matches) return;
    const rect = mark.getBoundingClientRect();
    goalX = clamp((e.clientX - rect.left) / rect.width);
    goalY = clamp((e.clientY - rect.top) / rect.height);
    if (!active) { x = goalX; y = goalY; }
    active = true;
    mark.classList.add('is-over');
    wake();
  }
  function restore() {
    if (!active) return;
    active = false;
    mark.classList.remove('is-over');
    wake();
  }
  prepare();
  new ResizeObserver(prepare).observe(mark);
  mark.addEventListener('pointerenter', point);
  mark.addEventListener('pointermove', point);
  mark.addEventListener('pointerleave', restore);
  mark.addEventListener('pointercancel', restore);
  window.addEventListener('blur', restore);
  reduce.addEventListener('change', restore);
})();
