(() => {
  const svg = document.getElementById('orbits');
  const curves = Array.from(svg.querySelectorAll('ellipse'), path => ({
    path, length: path.getTotalLength(),
    cx: path.cx.baseVal.value, cy: path.cy.baseVal.value,
    rx: path.rx.baseVal.value, ry: path.ry.baseVal.value
  }));
  // Match each Illustrator marker to its ellipse and nearest arc-length offset.
  // All markers advance by the same fraction of a lap, preserving every gap.
  const dots = Array.from(svg.querySelectorAll('circle'), dot => {
    const x = dot.cx.baseVal.value, y = dot.cy.baseVal.value;
    const error = c => Math.abs(Math.hypot((x-c.cx)/c.rx, (y-c.cy)/c.ry) - 1);
    const curve = curves.reduce((a,b) => error(a) < error(b) ? a : b);
    const { path, length } = curve;
    const distance = s => {
      const p = path.getPointAtLength((s + length) % length);
      return Math.hypot(x - p.x, y - p.y);
    };
    let start = 0;
    for (let i = 1; i < 64; i++) {
      const s = length * i / 64;
      if (distance(s) < distance(start)) start = s;
    }
    for (let step = length / 128; step > .02; step /= 2) {
      if (distance(start - step) < distance(start)) start -= step;
      else if (distance(start + step) < distance(start)) start += step;
    }
    const inward = Math.sign(946.02 - curve.cx) / curve.rx;
    return { dot, path, length, cx: curve.cx, inward, start: (start + length) % length };
  });

  let aspect = 1, seconds = 0, previous = null, frame = 0;
  function paint() {
    const phase = seconds * Math.PI * 2 / 165;
    const lap = (phase + .06 * Math.sin(phase * 2)) / (Math.PI * 2);
    for (const { dot, path, length, cx, inward, start } of dots) {
      const p = path.getPointAtLength((start + length * lap) % length);
      // Measure from each ellipse's vertical axis toward the shared tangent.
      const depth = Math.max(0, Math.min(1, (p.x - cx) * inward));
      const visibility = 1 - depth * (.55 + .45 * depth);
      const d = Math.hypot(p.x - 946.02, p.y - 550);
      const u = Math.max(0, Math.min(1, (d - 190) / 75));
      const fade = visibility * u * u * (3 - 2 * u);
      const size = .12 + .88 * fade;
      dot.setAttribute('transform', 'translate(' + p.x + ' ' + p.y + ') scale(' +
        size * Math.min(1, 1/aspect) + ' ' + size * Math.min(1, aspect) +
        ') translate(' + -dot.cx.baseVal.value + ' ' + -dot.cy.baseVal.value + ')');
      dot.style.opacity = .81 * fade;
    }
  }
  function tick(now) {
    if (previous !== null) seconds += Math.min(100, now - previous) / 1000;
    previous = now;
    paint();
    frame = requestAnimationFrame(tick);
  }
  new ResizeObserver(() => {
    aspect = svg.clientWidth / Math.max(1, svg.clientHeight) * 1080 / 1920;
    paint();
  }).observe(svg);
  new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(frame);
    previous = null;
    if (entry.isIntersecting) frame = requestAnimationFrame(tick);
  }).observe(svg);
})();
