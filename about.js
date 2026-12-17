(() => {
  const old = document.querySelector('.culture');
  const next = document.querySelector('.about-title');
  const stage = document.querySelector('.third .stage');
  const fourth = document.querySelector('.fourth .stage');
  const partner = document.querySelector('.partner-title');
  const partnerBounds = [139,269,403,508,597,734,849,960];
  const fifth = document.querySelector('.fifth .stage');
  const products = document.querySelector('.products-title');
  const productBounds = [139,278,391,516,656,794,912,1016,1114];
  const canvas = document.querySelector('#scramble');
  const ctx = canvas.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  // Glyph boundaries in Illustrator coordinates. Keep the space after About.
  const source = [100,217,351,402,506,640,752,870];
  const target = [106,250,383,510,644,748,796,934,1032];
  const slots = [0,1,2,3,4,6,7];
  // Rasterize the complete viewBox once. The SVG has no intrinsic pixel size.
  const atlas = document.createElement('canvas');
  atlas.width = 770*3;
  atlas.height = 169*3;
  const buffer = canvas.cloneNode(false);
  const pen = buffer.getContext('2d');
  let timer;
  function update() {
    clearTimeout(timer);
    const box = stage.getBoundingClientRect();
    // Hold the finished heading for the last 15% of the approach.
    const incoming = fourth.getBoundingClientRect();
    const toPartner = incoming.top < incoming.height;
    const page = fifth.getBoundingClientRect();
    const toProducts = page.top < page.height;
    const progress = toProducts ? (.85-page.top/page.height)/.70 :
      toPartner ? (.85-incoming.top/incoming.height)/.70 : (1-box.top/box.height)/.85;
    const p = Math.max(0,Math.min(1,progress));
    const changing = p>0 && p<1 && !reduce.matches;
    if (!changing) {
      old.style.display = !toPartner && p<1 ? '' : 'none';
      next.style.display = !toProducts && (toPartner ? p<1 : p===1) ? 'block' : 'none';
      partner.style.display = (toProducts ? p<1 : toPartner && p===1) ? 'block' : 'none';
      products.style.display = toProducts && p===1 ? 'block' : 'none';
      canvas.hidden = true;
      return;
    }
    pen.setTransform(2,0,0,2,0,0);
    pen.clearRect(0,0,1014,180);
    const blend = p*p*(3-2*p);
    const mix = (a,b) => a+(b-a)*blend;
    const now = performance.now();
    if (toProducts) {
      // The new eighth slot grows out of the right edge as the scramble starts.
      for(let i=0;i<8;i++){
        const settled = p >= .55 + i*.45/7;
        const changingLetter = p > Math.max(0,6-i)*.075 && !settled;
        const tick = Math.floor((now+i*47)/155);
        const useProduct = settled || i===7 || (changingLetter && (tick+i)%2);
        const bounds = useProduct ? productBounds : partnerBounds;
        const j = changingLetter ? (i+1+tick*5)%(bounds.length-1) : i;
        const x = mix(partnerBounds[i],productBounds[i]);
        const end = mix(partnerBounds[i+1] ?? 960,productBounds[i+1]);
        const h = useProduct ? 174 : 165;
        if(end-x>.1) pen.drawImage(useProduct ? products : partner,
          (bounds[j]-139)*3,0,(bounds[j+1]-bounds[j])*3,h*3,
          x-100,useProduct ? 1 : 6,end-x,h);
      }
    } else slots.forEach((slot,i) => {
      const fixed = p >= .55 + i*.075;
      const random = p > (6-i)*.075 && !fixed;
      const tick = Math.floor((now+i*47)/155);
      const index = random ? (i+1+(tick*5)%6)%7 : i;
      const useNew = fixed || (random && (tick+i)%2);
      const other = toPartner ? partnerBounds : source;
      const about = toPartner ? !useNew : useNew;
      const bounds = about ? target : other;
      const image = about ? next : toPartner ? partner : atlas;
      const j = about ? slots[index] : index;
      const position = (a,b) => toPartner ? mix(b,a) : mix(a,b);
      const x = position(other[i],target[slot])-100;
      const width = position(other[i+1]-other[i],target[slot+1]-target[slot]);
      const height = about ? 173 : toPartner ? 165 : 169;
      pen.drawImage(image,(bounds[j]-bounds[0])*3,0,(bounds[j+1]-bounds[j])*3,height*3,
        x,about ? 0 : 6,width,height);
    });
    ctx.globalCompositeOperation = 'copy';
    ctx.drawImage(buffer,0,0);
    canvas.hidden = false;
    old.style.display = next.style.display = partner.style.display = products.style.display = 'none';
    timer = setTimeout(update,50);
  }
  Promise.all([old.decode(),next.decode(),partner.decode(),products.decode()]).then(() => {
    atlas.getContext('2d').drawImage(old,0,0,atlas.width,atlas.height);
    addEventListener('scroll',update,{passive:true});
    addEventListener('resize',update);
    reduce.addEventListener('change',update);
    update();
  });
})();
