(() => {
  const rim = document.querySelector('.glass-rim');
  const photo = rim.querySelector('img');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const size = 480, scale = size / 200;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Centre lines of the two folded edges, in the cropped glass render's coordinates.
  function sampleBevel() {
    const distance = new Float32Array(size * size).fill(6);
    const nx = new Float32Array(distance.length), ny = new Float32Array(distance.length);
    const curve = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    for (const d of [
      'M60 140 V101 L145 188 C164 207 196.5 193 196.5 163 V36 C196.5 7 167 -7 146 13 L100 59',
      'M137.5 61 V103 L54 13 C35 -7 3.5 7 3.5 36 V163 C3.5 193 34 207 54 188 L97 143'
    ]) {
      curve.setAttribute('d', d);
      const length = curve.getTotalLength();
      for (let t = 0; t <= length; t += .25) {
        const p = curve.getPointAtLength(t), q = curve.getPointAtLength(t + .4);
        const dx = q.x - p.x, dy = q.y - p.y, len = Math.hypot(dx, dy) || 1;
        const x = Math.floor(p.x * scale), y = Math.floor(p.y * scale);
        for (let j = Math.max(0,y-13); j <= Math.min(size-1,y+13); j++) {
          for (let i = Math.max(0,x-13); i <= Math.min(size-1,x+13); i++) {
            const u = (i+.5)/scale-p.x, v = (j+.5)/scale-p.y;
            const k = j*size+i, r = Math.sqrt(u*u+v*v);
            if (r >= distance[k]) continue;
            distance[k] = r;
            // Slope changes across the rounded cross-section of the glass.
            const slope = (dx*v-dy*u)/len * .24;
            nx[k] = -dy/len*slope;
            ny[k] = dx/len*slope;
          }
        }
      }
    }
    return {distance,nx,ny};
  }

  function start() {
    if (!ctx || !photo.naturalWidth) return;
    ctx.drawImage(photo,100,133,1027,977,0,0,size,size);
    let original;
    try { original = ctx.getImageData(0,0,size,size).data; }
    catch { return; } // Keep the CSS glass when local image sampling is blocked.
    const {distance,nx,ny} = sampleBevel();
    const frame = ctx.createImageData(size,size), out = frame.data;
    const pixels = [];
    for (let k=0; k<distance.length; k++) {
      const i=k*4;
      const light=(.32*original[i]+.84*original[i+1]+.34*original[i+2])/255-.065;
      if (light <= 0) continue;
      const x=(k%size)/size-.5, y=Math.floor(k/size)/size-.5;
      const edge=Math.max(0,Math.min(1,(5-distance[k])*.7));
      pixels.push({i,light:Math.min(1,light),edge,
        u:nx[k]+x*.84, v:ny[k]+y*.84, x,y});
    }
    let id=0, last=-Infinity, visible=false;
    function paint(now) {
      id=0;
      if (!visible || document.hidden || reduced.matches) return;
      id=requestAnimationFrame(paint);
      if (now-last < 32) return;
      last=now;
      const t=now*.001;
      // Two broad studio reflections from the same slowly tilting environment.
      const a=.68*Math.sin(t*.71)+.24*Math.sin(t*.37), b=.56*Math.cos(t*.54);
      const c=Math.cos(a), s=Math.sin(a);
      for (const p of pixels) {
        const {i,light,edge,u,v,x,y}=p;
        const key=(u*c+v*s-b+.25*y)*5;
        const fill=(v*c-u*s+.55*a-.38*x)*3.6;
        const shine=edge*(1/(1+key*key)+.62/(1+fill*fill));
        const gain=.48+.52*shine;
        out[i]=original[i]*gain+57+95*shine;
        out[i+1]=original[i+1]*gain+91+77*shine;
        out[i+2]=original[i+2]*gain+97+75*shine;
        out[i+3]=255*(light*(.67+.31*shine)+shine*.52);
      }
      ctx.putImageData(frame,0,0);
      rim.classList.add('lit');
    }
    function sync() {
      cancelAnimationFrame(id);
      if (reduced.matches) rim.classList.remove('lit');
      if (visible && !document.hidden && !reduced.matches) id=requestAnimationFrame(paint);
    }
    rim.append(canvas);
    new IntersectionObserver(([entry]) => {
      visible=entry.isIntersecting;
      sync();
    }).observe(rim);
    document.addEventListener('visibilitychange',sync);
    reduced.addEventListener('change',sync);
  }
  if (photo.complete) start();
  else photo.addEventListener('load',start,{once:true});
})();
