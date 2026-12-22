/* Narce Dalia · ruleta de servicios y páginas internas
   - La ruleta gira con el scroll (la escena queda fija), con las flechas, los puntos,
     el teclado y arrastrando (vertical en escritorio, horizontal en celular).
   - Cada servicio abre su página dentro del mismo sitio: #nutricion, #faciales, etc. */
(() => {
  'use strict';

  /* ---------- WhatsApp: un mensaje distinto por servicio para saber de dónde llega cada cita ---------- */
  const TEL = '526251158036';
  const waHref = (msg) => `https://wa.me/${TEL}?text=${encodeURIComponent(msg)}`;
  document.querySelectorAll('[data-wa]').forEach((a) => {
    const s = a.dataset.wa;
    const msg = s
      ? `Hola Narce, vi tu página web y me interesa ${s}. ¿Qué horarios tienes para una valoración?`
      : 'Hola Narce, vi tu página web y quiero agendar una valoración.';
    a.href = waHref(msg);
    a.target = '_blank';
    a.rel = 'noopener';
  });

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const canVT = () => typeof document.startViewTransition === 'function' && !reduce.matches;

  /* ---------- Elementos ---------- */
  const home = document.getElementById('inicio');
  const pages = [...document.querySelectorAll('.svc')];
  const topbar = document.querySelector('.topbar');
  const section = document.querySelector('.wheel-scroll');
  const stage = section.querySelector('.stage');
  const blades = [...stage.querySelectorAll('.blade')];
  const N = blades.length;
  const ids = blades.map((b) => b.dataset.id);
  const names = blades.map((b) => b.dataset.name);
  const btnPrev = stage.querySelector('.spin-prev');
  const btnNext = stage.querySelector('.spin-next');
  const dots = [...stage.querySelectorAll('.dots button')];
  const countEl = stage.querySelector('.count b');
  const statusEl = document.getElementById('wheel-status');
  const caption = stage.querySelector('.wheel-caption');
  const meta = stage.querySelector('.wheel-meta');
  const corola = stage.querySelector('.corola');
  const florG = stage.querySelector('.flor-g');
  const roseta = stage.querySelector('.roseta');
  const homeTitle = document.title;

  /* ---------- Estado ---------- */
  let mode = 'desk';
  let base = 0;      // hacia dónde apunta el servicio activo (0 = derecha, 90 = abajo)
  let dir = 1;       // sentido del giro
  let step = 40;     // grados entre servicios
  let geo = { rin: 0, bh: 0 };
  let rot = 0;       // posición actual (0 = primer servicio); puede pasar de N al dar la vuelta
  let target = 0;
  let raf = 0;
  let last = 0;
  let dragging = false;
  let lockUntil = 0;
  let active = -1;
  let sectionTop = 0;
  let range = 1;
  let stepPx = 1;
  let current = null;       // servicio abierto
  let lastService = null;   // último servicio visto, para volver a él
  let clickedBlade = null;
  let suppressClick = false;

  const mod = (a, n) => ((a % n) + n) % n;
  const wrapD = (d) => mod(d + N / 2, N) - N / 2;
  const near = (p, ref) => p + Math.round((ref - p) / N) * N;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /* ---------- Forma del pétalo (la misma del clipPath #petalo), en medidas reales ---------- */
  const CURVA = [[0, 0.5], [0.12, 0.27], [0.34, 0.03], [0.66, 0.02], [0.88, 0.02], [0.98, 0.3], [1, 0.5], [0.98, 0.7], [0.88, 0.98], [0.66, 0.98], [0.34, 0.97], [0.12, 0.73], [0, 0.5]];
  function petalD(r1, L, W) {
    const p = ([x, y]) => `${(r1 + x * L).toFixed(1)},${((y - 0.5) * W).toFixed(1)}`;
    const c = CURVA;
    return `M${p(c[0])} C${p(c[1])} ${p(c[2])} ${p(c[3])} C${p(c[4])} ${p(c[5])} ${p(c[6])} C${p(c[7])} ${p(c[8])} ${p(c[9])} C${p(c[10])} ${p(c[11])} ${p(c[12])}Z`;
  }
  /* ---------- Hoja de dalia: ovalada con punta, orilla con dientes que miran a la punta y venas laterales ----------
     Devuelve la hoja entera, la mitad de abajo (para sombrear el doblez de la vena central) y las venas. */
  function hojaD(r1, L, W, n) {
    const f = (v) => v.toFixed(1);
    const prof = (s) => (W / 2) * Math.pow(Math.sin(Math.PI * Math.pow(s, 0.75)), 0.85);   // medio ancho en s (0 base, 1 punta)
    const P = ([s, h], lado) => `${f(r1 + s * L)},${f(lado * h)}`;
    const d = W * 0.03;                         // hondura de los dientes
    const s0 = 0.12, s1 = 0.94, paso = (s1 - s0) / n;
    const orilla = [[0.04, prof(0.04)], [0.08, prof(0.08)], [s0, prof(s0)]].map((p) => ({ p }));
    for (let k = 0; k < n; k++) {
      const a = s0 + k * paso, sc = a + paso * 0.45, st = a + paso * 0.8, b = a + paso;
      orilla.push({ c: [sc, prof(sc) + d * 0.55], p: [st, prof(st) + d] }, { p: [b, prof(b) * 0.985] });
    }
    orilla.push({ p: [0.975, prof(0.975)] }, { p: [1, 0] });
    let arriba = `M${f(r1)},0`;
    orilla.forEach((g) => { arriba += g.c ? ` Q${P(g.c, -1)} ${P(g.p, -1)}` : ` L${P(g.p, -1)}`; });
    let abajo = '';                             // la misma orilla reflejada, de la punta a la base
    for (let i = orilla.length - 1; i >= 0; i--) {
      const ini = i > 0 ? orilla[i - 1].p : [0, 0];
      abajo += orilla[i].c ? ` Q${P(orilla[i].c, 1)} ${P(ini, 1)}` : ` L${P(ini, 1)}`;
    }
    let venas = `M${P([0.03, 0], 1)} L${P([0.93, 0], 1)}`;
    for (let j = 0; j < 6; j++) {
      const s = 0.16 + j * 0.12, e = Math.min(0.95, s + 0.13);
      for (const lado of [-1, 1]) venas += ` M${P([s, 0], 1)} Q${P([s + 0.05, prof(s + 0.05) * 0.42], lado)} ${P([e, prof(e) * 0.8], lado)}`;
    }
    return { entera: `${arriba}${abajo}Z`, mitad: `M${f(r1)},0 L${f(r1 + L)},0${abajo}Z`, venas };
  }

  /* ---------- Centro: una dalia vista desde arriba ----------
     Los pétalos van en espiral con el ángulo áureo, como en la flor real; se achican y se juntan
     hacia el centro y se pintan de afuera hacia adentro, para que los de en medio queden encima. */
  function buildRoseta() {
    if (!roseta) return;
    const TOTAL = 170, RMAX = 93, AUREO = 137.508;
    const DENSO = 0.66;                         // > 0.5: más pétalos juntos en el centro
    const f = (v) => v.toFixed(1);
    // Pétalo con punta que apunta hacia afuera desde (0,0): angosto en la base, ancho a la mitad
    const petalo = (L, w) => `M0,0 C${f(L * 0.1)},${f(-w * 0.9)} ${f(L * 0.5)},${f(-w * 1.05)} ${f(L * 0.78)},${f(-w * 0.62)} C${f(L * 0.9)},${f(-w * 0.42)} ${f(L * 0.97)},${f(-w * 0.16)} ${f(L)},0 C${f(L * 0.97)},${f(w * 0.16)} ${f(L * 0.9)},${f(w * 0.42)} ${f(L * 0.78)},${f(w * 0.62)} C${f(L * 0.5)},${f(w * 1.05)} ${f(L * 0.1)},${f(w * 0.9)} 0,0Z`;
    // Brillo en una orilla: el pétalo se ve curvo, como una cuchara
    const brillo = (L, w) => `M${f(L * 0.14)},${f(-w * 0.5)} C${f(L * 0.4)},${f(-w * 0.92)} ${f(L * 0.64)},${f(-w * 0.82)} ${f(L * 0.86)},${f(-w * 0.4)}`;
    let html = '';
    for (let i = TOTAL - 1; i >= 0; i--) {
      const r = RMAX * Math.pow((i + 0.6) / TOTAL, DENSO);
      const t = r / RMAX;                       // 0 en el centro, 1 en la orilla
      const L = 5 + 22 * t;                     // largo: chicos en el botón, largos en la orilla
      const w = 2.9 + 4.9 * t;                  // medio ancho
      const metido = L * (0.55 - 0.15 * t);     // la base se mete bajo el pétalo de adentro
      const cls = t < 0.3 ? 'r rc' : 'r';       // el botón, más claro y rosado
      html += `<g transform="rotate(${f((i * AUREO) % 360)}) translate(${f(r - metido)} 0)"><path class="${cls}" d="${petalo(L, w)}"/>${L > 9 ? `<path class="rb" d="${brillo(L, w)}"/>` : ''}</g>`;
    }
    html += '<circle class="semilla" r="2.6"/>';
    roseta.innerHTML = html;
  }

  /* ---------- Flor: dos capas de pétalos verdes detrás de los servicios ---------- */
  function buildFlor() {
    if (!florG) return;
    const { R, rin, bl, bh } = geo;
    const back = hojaD(rin * 0.92, bl * 0.7, bh * 0.6, 11);
    const backS = petalD(rin * 0.92, bl * 0.74, bh * 0.76);
    const mid = hojaD(R * 0.86, bl * 0.4, bh * 0.3, 8);
    const midS = petalD(R * 0.86, bl * 0.43, bh * 0.4);
    const rotT = (a) => `rotate(${a.toFixed(2)})`;
    const backA = [];
    for (let k = -4; k <= 4; k++) backA.push(base + dir * (k + 0.5) * step);
    const midA = [];
    for (let k = -9; k <= 8; k++) midA.push(base + dir * (k * 0.5 + 0.25) * step);
    // Primero todas las sombras de una capa y luego sus pétalos, para que se apilen como en una flor
    let html = '';
    backA.forEach((a) => { html += `<path class="fs" d="${backS}" transform="${rotT(a)}"/>`; });
    const hoja = (h, cls) => `<path class="${cls}" d="${h.entera}"/><path class="fd" d="${h.mitad}"/><path class="fb" d="${h.entera}"/><path class="fv" d="${h.venas}"/>`;
    backA.forEach((a) => { html += `<g transform="${rotT(a)}">${hoja(back, 'f1')}</g>`; });
    midA.forEach((a) => { html += `<path class="fs" d="${midS}" transform="${rotT(a)}"/>`; });
    midA.forEach((a) => { html += `<g transform="${rotT(a)}">${hoja(mid, 'f2')}</g>`; });
    florG.innerHTML = html;
  }

  /* ---------- Corola: dos anillos de pétalos dorados alrededor del centro ---------- */
  function buildCorola(R) {
    const L = Math.max(24, R * 0.14);          // largo del pétalo
    const w = Math.max(6, R * 0.052);          // medio ancho
    const track = R + L + 24;                  // círculo por donde corren las flechas
    const S = track + 34;
    const n = Math.max(24, Math.round((2 * Math.PI * R) / (w * 3.2)));
    const petal = (r1, len, hw) => `M${r1.toFixed(1)},0 C${(r1 + len * 0.32).toFixed(1)},${(-hw).toFixed(1)} ${(r1 + len * 0.74).toFixed(1)},${(-hw * 0.92).toFixed(1)} ${(r1 + len).toFixed(1)},0 C${(r1 + len * 0.74).toFixed(1)},${(hw * 0.92).toFixed(1)} ${(r1 + len * 0.32).toFixed(1)},${hw.toFixed(1)} ${r1.toFixed(1)},0Z`;
    const back = petal(R - 8, L * 0.8, w * 0.9);
    const front = petal(R - 8, L, w);
    let html = `<circle class="pista" r="${track.toFixed(1)}"/>`;
    for (let i = 0; i < n; i++) html += `<path class="p2" d="${back}" transform="rotate(${((i + 0.5) * 360 / n).toFixed(2)})"/>`;
    for (let i = 0; i < n; i++) html += `<path class="p1" d="${front}" transform="rotate(${(i * 360 / n).toFixed(2)})"/>`;
    corola.setAttribute('viewBox', `${-S} ${-S} ${2 * S} ${2 * S}`);
    corola.innerHTML = html;
    return { S, track };
  }

  /* ---------- Franja del servicio activo (celular) ---------- */
  function fillCaption(i) {
    if (!caption) return;
    const b = blades[i];
    caption.querySelector('.cap-kicker').textContent = b.querySelector('.kicker').textContent;
    caption.querySelector('.cap-name').textContent = names[i];
    caption.querySelector('.cap-tag').textContent = b.querySelector('.face-tag').textContent;
    const cta = caption.querySelector('.cap-cta');
    cta.href = b.getAttribute('href');
  }
  // Espacio que ocupan la franja y los puntos al fondo; se mide con el texto más largo para que la flor no brinque
  function bottomReserve() {
    if (!caption) return 70;
    const mb = parseFloat(getComputedStyle(meta).bottom) || 12;
    caption.style.bottom = `${Math.round(mb + meta.offsetHeight + 6)}px`;
    let maxH = 0;
    for (let i = 0; i < N; i++) { fillCaption(i); maxH = Math.max(maxH, caption.offsetHeight); }
    fillCaption(active < 0 ? 0 : active);
    return maxH + meta.offsetHeight + mb + 22;
  }
  if (caption) caption.querySelector('.cap-cta').addEventListener('click', () => { clickedBlade = blades[active] || null; });

  /* ---------- Medidas ---------- */
  function layout() {
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    const desk = w >= 760 && w / h >= 1.05;
    mode = desk ? 'desk' : 'mob';
    stage.classList.toggle('is-desk', desk);
    stage.classList.toggle('is-mob', !desk);

    let R, cx, cy, rin, bl, bh, lx, ly, lw;
    if (desk) {
      R = Math.min(h * 0.36, w * 0.22);
      cx = R * 0.5;
      cy = h * 0.53;
      rin = R * 0.86;
      bl = w - cx - rin - w * 0.03;
      bh = h * 0.64;
      lx = R * 0.2;
      ly = -R * 0.02;
      lw = Math.min(R * 0.66, 250);
      base = 0; dir = 1; step = 40;
    } else {
      const reserve = bottomReserve();
      R = Math.min(w * 0.42, h * 0.2);
      cx = w / 2;
      cy = R * 0.3;
      rin = R * 0.86;
      bl = Math.max(150, h - (cy + rin) - reserve);
      bh = Math.min(w * 0.84, bl * 0.82);
      lx = 0;
      ly = (cy + R) / 2 - cy + R * 0.04;   // al centro de la parte visible del círculo
      lw = Math.min(R * 0.74, 160);
      base = 90; dir = -1; step = 42;
    }
    stage.classList.toggle('hub-small', !desk && R < 150);
    geo = { R, cx, cy, rin, bl, bh };
    const st = stage.style;
    Object.entries({ R, cx, cy, rin, bl, bh, lx, ly, lw }).forEach(([k, v]) => st.setProperty(`--${k}`, `${v}px`));

    // Corola y flechas sobre su pista
    const { S, track } = buildCorola(R);
    st.setProperty('--S', `${S}px`);
    const put = (btn, x, y) => { btn.style.setProperty('--x', `${x}px`); btn.style.setProperty('--y', `${y}px`); };
    if (desk) {
      const a = (56 * Math.PI) / 180;
      put(btnPrev, cx + track * Math.cos(a), cy - track * Math.sin(a));
      put(btnNext, cx + track * Math.cos(a), cy + track * Math.sin(a));
      btnPrev.classList.remove('ccw'); btnNext.classList.add('ccw');
    } else {
      const a = (18 * Math.PI) / 180;
      const y = cy + track * Math.sin(a);
      put(btnPrev, clamp(cx - track * Math.cos(a), 32, w - 32), y);
      put(btnNext, clamp(cx + track * Math.cos(a), 32, w - 32), y);
      btnPrev.classList.add('ccw'); btnNext.classList.remove('ccw');
    }
    buildFlor();
    measure();
    render();
  }

  function measure() {
    sectionTop = section.getBoundingClientRect().top + window.scrollY;
    range = Math.max(1, section.offsetHeight - stage.offsetHeight);
    stepPx = range / (N - 1);
  }

  /* ---------- Dibujo ---------- */
  function render() {
    const { rin } = geo;
    for (let i = 0; i < N; i++) {
      const b = blades[i];
      const d = wrapD(i - rot);
      const ad = Math.abs(d);
      const ang = base + dir * d * step;
      const sc = ad <= 1 ? 1 - 0.4 * ad : Math.max(0.42, 0.6 - 0.18 * (ad - 1));
      const op = ad <= 1.2 ? 1 : Math.max(0, 1 - (ad - 1.2) / 1.0);
      b.style.transform = `rotate(${ang.toFixed(3)}deg) translateX(${rin.toFixed(1)}px) scale(${sc.toFixed(4)})`;
      b.style.opacity = op.toFixed(3);
      b.style.zIndex = String(10 - Math.round(ad * 3));
      b.style.visibility = op < 0.04 ? 'hidden' : 'visible';
      b.style.setProperty('--full', clamp(1 - ad * 2.4, 0, 1).toFixed(3));
      b.style.setProperty('--mini', clamp((ad - 0.3) * 2.5, 0, 1).toFixed(3));
      b.style.setProperty('--dim', Math.min(0.55, ad * 0.45).toFixed(3));
    }
    const spin = rot + rotOffset;
    if (corola) corola.style.transform = `rotate(${(-dir * spin * step * 0.4).toFixed(2)}deg)`;
    if (florG) florG.setAttribute('transform', `translate(${geo.cx.toFixed(1)} ${geo.cy.toFixed(1)}) rotate(${(-dir * rot * step).toFixed(2)})`);
    if (roseta) roseta.style.transform = `rotate(${(dir * spin * step * 0.15).toFixed(2)}deg)`;
    const a = mod(Math.round(rot), N);
    if (a !== active) setActive(a);
  }

  function setActive(a) {
    active = a;
    blades.forEach((b, i) => {
      const on = i === a;
      b.setAttribute('aria-current', on ? 'true' : 'false');
      b.setAttribute('aria-label', on ? `${names[i]}: conoce el servicio` : `Girar a ${names[i]}`);
    });
    dots.forEach((d, i) => d.setAttribute('aria-current', i === a ? 'true' : 'false'));
    if (caption && mode === 'mob') {
      fillCaption(a);
      caption.classList.remove('in');
      void caption.offsetWidth;
      caption.classList.add('in');
    }
    if (countEl) countEl.textContent = String(a + 1).padStart(2, '0');
    if (statusEl) statusEl.textContent = `${names[a]}, ${a + 1} de ${N}`;
  }

  /* ---------- Animación ---------- */
  function kick() {
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
  }
  function tick(t) {
    const dt = Math.min(64, t - last);
    last = t;
    if (!dragging) {
      if (reduce.matches) rot = target;
      else rot += (target - rot) * (1 - Math.exp(-dt / 115));
      if (Math.abs(target - rot) < 0.0008) rot = target;
    }
    render();
    if (dragging || rot !== target) raf = requestAnimationFrame(tick);
    else { raf = 0; tidy(); }
  }
  let rotOffset = 0; // lo que se resta al normalizar, para que la corola y la roseta no salten
  function tidy() {
    if (Math.abs(rot) > N * 3) { const k = Math.round(rot / N) * N; rot -= k; target -= k; rotOffset += k; }
  }

  function goTo(t) {
    target = t;
    stage.classList.add('has-moved');
    kick();
    syncScroll(mod(Math.round(t), N));
  }
  const nextOne = () => goTo(Math.round(target) + 1);
  const prevOne = () => goTo(Math.round(target) - 1);

  // Mueve el scroll a la posición del servicio sin que se note: la escena está fija.
  function syncScroll(idx) {
    if (home.hidden) return;
    const y = window.scrollY;
    if (y < sectionTop - 2 || y > sectionTop + range + 2) return;
    const dest = Math.round(sectionTop + idx * stepPx);
    if (Math.abs(dest - y) < 2) return;
    lockUntil = performance.now() + 260;
    window.scrollTo({ top: dest, behavior: 'instant' });
  }

  /* ---------- Scroll ---------- */
  // Al soltar el scroll dentro de la ruleta, se acomoda en el servicio más cercano
  // (con preferencia hacia donde iba). Fuera de la ruleta no se toca el scroll.
  let lastY = window.scrollY;
  let scrollDir = 0;
  let settleTimer = 0;
  function settle() {
    if (home.hidden || dragging) return;
    const y = window.scrollY;
    if (y <= sectionTop + 1 || y >= sectionTop + range - 1) return;
    const p = (y - sectionTop) / stepPx;
    const f = p - Math.floor(p);
    if (f < 0.01 || f > 0.99) return;
    let idx;
    if (scrollDir > 0) idx = f > 0.18 ? Math.ceil(p) : Math.floor(p);
    else if (scrollDir < 0) idx = f < 0.82 ? Math.floor(p) : Math.ceil(p);
    else idx = Math.round(p);
    window.scrollTo({ top: Math.round(sectionTop + idx * stepPx), behavior: reduce.matches ? 'instant' : 'smooth' });
  }

  function onScroll() {
    headerState();
    const yNow = window.scrollY;
    if (yNow !== lastY) { scrollDir = Math.sign(yNow - lastY); lastY = yNow; }
    clearTimeout(settleTimer);
    if (home.hidden || dragging || performance.now() < lockUntil) return;
    settleTimer = setTimeout(settle, 170);
    const y = yNow;
    if (y > sectionTop + range + stage.offsetHeight) return;
    const p = clamp((y - sectionTop) / range, 0, 1) * (N - 1);
    const t = near(p, rot);
    if (Math.abs(t - target) > 0.001) {
      target = t;
      if (y > sectionTop + 4) stage.classList.add('has-moved');
      kick();
    }
  }

  function headerState() {
    let st = 'page';
    if (!home.hidden) st = window.scrollY < sectionTop + range + stage.offsetHeight * 0.55 ? 'hero' : 'page';
    if (topbar.dataset.state !== st) topbar.dataset.state = st;
    document.body.dataset.top = st;
  }

  /* ---------- Controles ---------- */
  function turnIcon(btn) {
    btn.classList.remove('is-turning');
    void btn.offsetWidth;
    btn.classList.add('is-turning');
  }
  btnNext.addEventListener('click', () => { nextOne(); turnIcon(btnNext); });
  btnPrev.addEventListener('click', () => { prevOne(); turnIcon(btnPrev); });
  [btnNext, btnPrev].forEach((b) => b.addEventListener('animationend', () => b.classList.remove('is-turning')));
  dots.forEach((d, i) => d.addEventListener('click', () => goTo(near(i, rot))));

  stage.addEventListener('keydown', (e) => {
    if (['ArrowDown', 'ArrowRight'].includes(e.key)) { e.preventDefault(); nextOne(); }
    else if (['ArrowUp', 'ArrowLeft'].includes(e.key)) { e.preventDefault(); prevOne(); }
  });

  blades.forEach((b, i) => {
    b.addEventListener('click', (e) => {
      if (suppressClick) { e.preventDefault(); return; }
      if (i !== active) { e.preventDefault(); goTo(near(i, rot)); return; }
      clickedBlade = b;
    });
    b.addEventListener('focus', () => {
      if (i !== active && b.matches(':focus-visible')) goTo(near(i, rot));
    });
  });

  // Al enfocar con Tab, el navegador intenta desplazar la escena para mostrar el servicio: se impide.
  stage.addEventListener('scroll', () => { if (stage.scrollTop || stage.scrollLeft) { stage.scrollTop = 0; stage.scrollLeft = 0; } });
  section.addEventListener('scroll', () => { if (section.scrollTop || section.scrollLeft) { section.scrollTop = 0; section.scrollLeft = 0; } });

  /* ---------- Arrastre: vertical en escritorio, horizontal (touch) en celular ---------- */
  let drag = null;
  stage.addEventListener('dragstart', (e) => e.preventDefault());
  stage.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    if (e.target.closest('.spin, .dots, .wa-mini')) return;
    if (mode === 'desk' && e.pointerType === 'touch') return; // en tableta horizontal manda el scroll
    drag = { x: e.clientX, y: e.clientY, rot, id: e.pointerId, moved: false, hist: [] };
  });
  stage.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    const main = mode === 'desk' ? dy : dx;
    const cross = mode === 'desk' ? dx : dy;
    if (!drag.moved) {
      if (Math.abs(main) < 8) return;
      if (Math.abs(cross) > Math.abs(main)) { drag = null; return; }
      drag.moved = true;
      dragging = true;
      try { stage.setPointerCapture(e.pointerId); } catch (_) { /* nada */ }
      stage.classList.add('is-dragging', 'has-moved');
    }
    const per = geo.bh * (mode === 'desk' ? 0.6 : 0.55);
    rot = drag.rot - main / per;
    target = rot;
    drag.hist.push({ t: performance.now(), v: main });
    if (drag.hist.length > 6) drag.hist.shift();
    kick();
  });
  const endDrag = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (drag.moved) {
      dragging = false;
      stage.classList.remove('is-dragging');
      const h = drag.hist;
      let vel = 0;
      if (h.length > 1) { const a = h[0]; const z = h[h.length - 1]; vel = (z.v - a.v) / Math.max(1, z.t - a.t); }
      const per = geo.bh * (mode === 'desk' ? 0.6 : 0.55);
      const fling = clamp((-vel * 200) / per, -1.4, 1.4);
      suppressClick = true;
      setTimeout(() => { suppressClick = false; }, 320);
      goTo(Math.round(rot + fling));
    }
    drag = null;
  };
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', (e) => {
    if (drag && drag.moved) endDrag(e);
    drag = null;
    dragging = false;
  });

  /* ---------- Páginas internas (#nutricion, #faciales…) ---------- */
  function heroImgOf(page) { return page.querySelector('.svc-hero-img img'); }
  function faceImgOf(i) { return blades[i].querySelector('.face img'); }
  function clearNames() {
    document.querySelectorAll('.svc-hero-img img, .face img').forEach((im) => { im.style.viewTransitionName = ''; });
  }

  function showService(id, animate) {
    const page = document.getElementById(`s-${id}`);
    if (!page) return;
    const from = clickedBlade;
    clickedBlade = null;
    clearNames();
    const fromImg = from ? from.querySelector('.face img') : null;
    if (fromImg) fromImg.style.viewTransitionName = 'svc-hero';
    const swap = () => {
      clearNames();
      if (fromImg) heroImgOf(page).style.viewTransitionName = 'svc-hero';
      home.hidden = true;
      pages.forEach((p) => { p.hidden = p !== page; });
      window.scrollTo({ top: 0, behavior: 'instant' });
      document.title = page.dataset.title || homeTitle;
      current = id;
      lastService = id;
      headerState();
    };
    const done = () => {
      clearNames();
      const h1 = page.querySelector('h1');
      if (h1) h1.focus({ preventScroll: true });
    };
    if (animate && canVT()) document.startViewTransition(swap).finished.then(done, done);
    else { swap(); done(); }
  }

  function showHome(anchor, animate) {
    const fromPage = current ? document.getElementById(`s-${current}`) : null;
    const idx = lastService ? ids.indexOf(lastService) : -1;
    const toWheel = !!fromPage && (anchor === 'servicios' || anchor === '' || anchor === 'inicio');
    clearNames();
    if (fromPage && toWheel && idx >= 0) heroImgOf(fromPage).style.viewTransitionName = 'svc-hero';
    const swap = () => {
      clearNames();
      pages.forEach((p) => { p.hidden = true; });
      const wasHidden = home.hidden;
      home.hidden = false;
      current = null;
      document.title = homeTitle;
      measure();
      if (toWheel && idx >= 0) {
        rot = target = idx;
        render();
        faceImgOf(idx).style.viewTransitionName = 'svc-hero';
        lockUntil = performance.now() + 300;
        window.scrollTo({ top: Math.round(sectionTop + idx * stepPx), behavior: 'instant' });
      } else if (anchor && anchor !== 'inicio') {
        const el = document.getElementById(anchor);
        if (el) {
          const y = el === section ? sectionTop : el.getBoundingClientRect().top + window.scrollY - topbar.offsetHeight;
          window.scrollTo({ top: y, behavior: wasHidden || reduce.matches ? 'instant' : 'smooth' });
        }
      } else if (wasHidden || anchor === 'inicio') {
        window.scrollTo({ top: 0, behavior: wasHidden || reduce.matches ? 'instant' : 'smooth' });
      }
      headerState();
    };
    const done = () => {
      clearNames();
      if (toWheel && idx >= 0) blades[idx].focus({ preventScroll: true });
    };
    if (animate && fromPage && canVT()) document.startViewTransition(swap).finished.then(done, done);
    else { swap(); done(); }
  }

  function route(animate = true) {
    const h = decodeURIComponent(location.hash.replace(/^#/, ''));
    if (h === 'contacto' && current) {
      // El contacto está al final de cada página: no hace falta salir del servicio
      document.getElementById('contacto').scrollIntoView({ behavior: reduce.matches ? 'instant' : 'smooth' });
      return;
    }
    if (h === 'cotizador' && coti) {
      // Vive dentro de Depilación láser; el enlace directo abre esa página y baja hasta él
      if (coti.hidden) { showService('depilacion', animate); return; }
      const yaEstaba = current === 'depilacion';
      if (!yaEstaba) showService('depilacion', false);
      coti.scrollIntoView({ behavior: !yaEstaba || reduce.matches ? 'instant' : 'smooth' });
      document.getElementById('t-cotizador').focus({ preventScroll: true });
      return;
    }
    if (ids.includes(h)) showService(h, animate);
    else showHome(h, animate);
  }

  // Enlaces internos: siempre pasan por el ruteo (también si el hash ya es el mismo)
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const hash = a.getAttribute('href');
    if (hash.length < 2) return;
    e.preventDefault();
    if (hash !== location.hash) history.pushState(null, '', hash);
    route(true);
  });
  window.addEventListener('popstate', () => route(true));

  /* ---------- ¿Por dónde empiezo? ---------- */
  const needs = [...document.querySelectorAll('.need')];
  const pick = document.querySelector('.pick-result');
  if (pick) {
    const title = pick.querySelector('.pick-title');
    const why = pick.querySelector('.pick-why');
    const links = pick.querySelector('.pick-links');
    needs.forEach((btn) => btn.addEventListener('click', () => {
      needs.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      const recs = btn.dataset.recs.split(',').filter((r) => ids.includes(r));
      title.textContent = recs.map((r) => names[ids.indexOf(r)]).join(' + ');
      why.textContent = btn.dataset.why;
      links.replaceChildren(...recs.map((r) => {
        const a = document.createElement('a');
        a.className = 'btn btn-line';
        a.href = `#${r}`;
        a.textContent = `Ver ${names[ids.indexOf(r)]}`;
        return a;
      }));
    }));
  }

  /* ---------- Cotizador de depilación (#cotizador) ----------
     Los precios, descuentos y fotos se cambian en /admin/. Los de respaldo están en index.html (#datos-cotizador). */
  const coti = document.getElementById('cotizador');
  if (coti) {
    const $ = (q) => coti.querySelector(q);
    const pesos = (n) => `$${n.toLocaleString('en-US')}`;
    const el = (tag, cls, text) => {
      const n = document.createElement(tag);
      if (cls) n.className = cls;
      if (text) n.textContent = text;
      return n;
    };
    const poner = (k, t) => { $(`[data-c="${k}"]`).textContent = t; };
    const barra = $('.coti-barra');
    let items = [];
    let pagos = 9;
    let promos = [];

    const cuantos = (n) => `${n} ${n === 1 ? 'pago' : 'pagos'}`;
    const baja = (p) => (p.porcentaje === 50 ? 'baja a la mitad' : p.porcentaje === 100 ? 'es gratis' : `baja ${p.porcentaje}%`);
    const incluye = (p, o) => !p.zonas || p.zonas.includes(o.id);
    const suma = (l, k) => l.reduce((t, o) => t + o[k], 0);

    function montar(d) {
      const elegidas = new Set(items.filter((o) => o.input.checked).map((o) => o.id));
      const visible = d.visible !== false;
      coti.hidden = !visible;
      document.querySelectorAll('.coti-ir').forEach((a) => { a.hidden = !visible; });
      pagos = d.pagos;
      promos = d.promos || (d.descuento && d.descuento.activa ? [d.descuento] : []);
      items = [];
      $('.coti-zonas').replaceChildren(...d.grupos.filter((g) => g.zonas.length).map((g) => {
        const fs = el('fieldset', 'coti-grupo');
        fs.append(el('legend', '', g.titulo));
        g.zonas.forEach((z) => {
          const label = el('label', 'coti-zona');
          const input = el('input');
          input.type = 'checkbox';
          input.checked = elegidas.has(z.id);
          const texto = el('span', 'coti-nombre', z.nombre);
          if (z.sesion) texto.append(el('small', '', `y ${cuantos(pagos)} de ${pesos(z.sesion)}`));
          label.append(input, texto, el('span', 'coti-precio', pesos(z.inicial)));
          fs.append(label);
          const item = { ...z, input };
          items.push(item);
          input.addEventListener('change', () => {
            // Dos zonas del mismo grupo no van juntas: la completa ya incluye la media
            if (input.checked && z.grupo) items.forEach((o) => { if (o !== item && o.grupo === z.grupo) o.input.checked = false; });
            pintar();
          });
        });
        return fs;
      }));

      // Anuncio del descuento vigente
      const p = promos[0];
      $('.coti-promo').hidden = !p;
      if (p) {
        const lista = p.zonas ? items.filter((o) => p.zonas.includes(o.id)).map((o) => o.nombre.toLowerCase()).join(', ') : '';
        const que = p.alcance === 'todo' ? 'todo tu tratamiento' : 'tu pago inicial';
        const cuando = p.minimo > 1 ? `Elige ${p.minimo} zonas o más y ${que} ${baja(p)}.` : `${que[0].toUpperCase()}${que.slice(1)} ${baja(p)}.`;
        poner('promo', `${p.nombre ? `${p.nombre}: ` : ''}${p.nombre ? cuando[0].toLowerCase() + cuando.slice(1) : cuando}`);
        const nota = [];
        if (lista) nota.push(`Aplica en: ${lista}.`);
        if (p.alcance !== 'todo') nota.push(pagos === 1 ? 'El pago siguiente no cambia.' : `Los ${pagos} pagos siguientes no cambian.`);
        if (p.hasta) nota.push(`Hasta el ${new Date(`${p.hasta}T12:00:00`).toLocaleDateString('es-MX', { day: 'numeric', month: 'long' })}.`);
        poner('promo-nota', nota.join(' '));
      }
      pintar();
    }

    // Si hay varias promociones a la vez no se suman: gana la que más ahorra
    function mejorPromo(sel) {
      let mejor = { ini: 0, ses: 0, total: 0 };
      promos.forEach((p) => {
        const van = sel.filter((o) => incluye(p, o));
        if (van.length < p.minimo) return;
        const ini = Math.round(suma(van, 'inicial') * p.porcentaje / 100);
        const ses = p.alcance === 'todo' ? Math.round(suma(van, 'sesion') * p.porcentaje / 100) : 0;
        const total = ini + ses * pagos;
        if (total > mejor.total) mejor = { p, ini, ses, total };
      });
      return mejor;
    }

    function pintar() {
      const sel = items.filter((o) => o.input.checked);
      const lleno = suma(sel, 'inicial');
      const sesLleno = suma(sel, 'sesion');
      const m = mejorPromo(sel);
      const inicial = lleno - m.ini;
      const sesion = sesLleno - m.ses;
      const total = inicial + sesion * pagos;
      const n = `${sel.length} ${sel.length === 1 ? 'zona' : 'zonas'}`;

      $('.coti-vacio').hidden = sel.length > 0;
      $('.coti-reset').hidden = barra.hidden = sel.length === 0;
      $('.coti-lista').replaceChildren(...sel.map((o) => {
        const li = el('li', '', o.nombre);
        li.append(el('span', '', pesos(o.inicial)));
        return li;
      }));
      const antes = $('.coti-inicial s');
      antes.hidden = !m.ini;
      antes.textContent = pesos(lleno);
      const antesSes = $('[data-c="sesion-antes"]');
      antesSes.hidden = !m.ses;
      antesSes.textContent = pesos(sesLleno);
      poner('inicial', pesos(inicial));
      poner('sesion-dt', `Después, ${cuantos(pagos)} de`);
      poner('sesion', pesos(sesion));
      poner('total', pesos(total));

      const ahorro = $('.coti-ahorro');
      let aviso = '';
      if (m.total) aviso = `Ahorras ${pesos(m.total)} en ${m.ses ? 'tu tratamiento' : 'tu pago inicial'}.`;
      else if (sel.length && promos[0]) {
        const p = promos[0];
        const faltan = p.minimo - sel.filter((o) => incluye(p, o)).length;
        const quedan = items.filter((o) => incluye(p, o) && !o.input.checked).length;
        if (faltan > 0 && quedan >= faltan) aviso = `Agrega ${faltan === 1 ? 'otra zona' : `${faltan} zonas más`}${p.zonas ? ' de la promoción' : ''} y ${p.alcance === 'todo' ? 'tu tratamiento' : 'tu pago inicial'} ${baja(p)}.`;
      }
      ahorro.hidden = !aviso;
      ahorro.textContent = aviso;
      poner('barra', `${n} · inicial ${pesos(inicial)}`);
      poner('aviso', sel.length ? `${n}. Pago inicial ${pesos(inicial)}, después ${cuantos(pagos)} de ${pesos(sesion)}.` : 'Sin zonas elegidas.');

      const wa = $('.coti-wa');
      wa.querySelector('span').textContent = sel.length ? 'Enviar mi cotización' : 'Pregunta por WhatsApp';
      const conPromo = m.total ? ` con ${m.p.porcentaje}% de descuento${m.p.nombre ? ` (${m.p.nombre})` : ''}` : '';
      wa.href = waHref(sel.length ? [
        'Hola Narce, hice mi cotización de depilación láser en tu página web:',
        ...sel.map((o) => `- ${o.nombre}: inicial ${pesos(o.inicial)} y ${cuantos(pagos)} de ${pesos(o.sesion)}`),
        '',
        `Pago inicial${conPromo}: ${pesos(inicial)}${m.ini ? ` (antes ${pesos(lleno)})` : ''}`,
        `Después: ${cuantos(pagos)} de ${pesos(sesion)}${m.ses ? ` (antes ${pesos(sesLleno)})` : ''}`,
        `Total del tratamiento: ${pesos(total)}`,
        '',
        '¿Qué horarios tienes para una valoración?',
      ].join('\n') : 'Hola Narce, vi tu página web y me interesa la depilación láser. ¿Qué horarios tienes para una valoración?');
    }
    $('.coti-reset').addEventListener('click', () => {
      items.forEach((o) => { o.input.checked = false; });
      pintar();
      items[0].input.focus({ preventScroll: true });
      $('.coti-zonas').scrollIntoView({ block: 'nearest', behavior: 'instant' });
    });
    barra.addEventListener('click', () => {
      document.getElementById('coti-total').scrollIntoView({ behavior: reduce.matches ? 'instant' : 'smooth' });
    });
    // La barra del celular se quita cuando la cotización ya está a la vista
    if (window.IntersectionObserver) {
      new IntersectionObserver(([e]) => { barra.classList.toggle('fuera', e.isIntersecting); }, { threshold: .15 }).observe(document.getElementById('coti-total'));
    }

    const base = document.getElementById('datos-cotizador');
    montar(JSON.parse(base.textContent));

    // Fotos y precios que no vienen ya puestos por el servidor: la copia de GitHub y la vista previa del panel
    const fotos = [...document.querySelectorAll('img[src^="img/"], img[src^="/media/"]')].map((im) => ({ im, src: im.dataset.base || im.getAttribute('src'), alt: im.alt, pos: im.dataset.pos ?? im.style.objectPosition }));
    const ponerFotos = (f, raiz = '') => fotos.forEach(({ im, src, alt, pos }) => {
      const n = f[src] || {};
      const url = n.url ? raiz + n.url : src;
      if (im.getAttribute('src') !== url) im.src = url;
      im.style.objectPosition = f[src] ? `${n.x}% ${n.y}%` : pos;
      im.alt = alt && n.alt ? n.alt : alt;
    });
    if (location.hostname.endsWith('.github.io')) {
      const raiz = 'https://esteticanarcedalia.com';
      fetch(`${raiz}/api/contenido`).then((r) => r.json()).then((d) => {
        if (d) { montar(d.cotizador); ponerFotos(d.fotos, raiz); }
      }).catch(() => {});
    }
    if (window.parent !== window) {
      window.addEventListener('message', (e) => {
        if (e.origin !== location.origin || e.source !== window.parent || !e.data || e.data.tipo !== 'vista') return;
        montar(e.data.cotizador);
        ponerFotos(e.data.fotos);
      });
      window.parent.postMessage({ tipo: 'vista-lista' }, location.origin);
    }
  }

  /* ---------- Copiar el número ---------- */
  document.querySelectorAll('[data-copy]').forEach((btn) => {
    const label = btn.querySelector('span');
    const original = label.textContent;
    btn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(btn.dataset.copy);
        label.textContent = 'Número copiado';
      } catch (_) {
        const tel = document.getElementById('tel');
        const r = document.createRange();
        r.selectNodeContents(tel);
        const s = window.getSelection();
        s.removeAllRanges();
        s.addRange(r);
        label.textContent = 'Selecciónalo y cópialo';
      }
      setTimeout(() => { label.textContent = original; }, 2200);
    });
  });

  /* ---------- Arranque ---------- */
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  buildRoseta();
  layout();
  route(false);
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });
  let rz = 0;
  const onResize = () => { cancelAnimationFrame(rz); rz = requestAnimationFrame(() => { layout(); onScroll(); }); };
  window.addEventListener('resize', onResize);
  if (window.ResizeObserver) new ResizeObserver(onResize).observe(stage);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(onResize);
})();
