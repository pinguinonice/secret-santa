// Little painted things that move: stickers pop in while scrolling and sway with
// the scroll, small ornaments drift by at the edges, and every tap or success
// throws a few stars and holly. Purely decorative: nothing here touches data,
// and all of it is skipped for people who ask for reduced motion.

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const ART = {
  star: 'art/star.webp', holly: 'art/holly.webp', bell: 'art/bell.webp',
  fly: 'art/arara-fly.webp', blue: 'art/arara-blue.webp',
};
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];

function sticker(kind, size) {
  const i = new Image();
  i.src = ART[kind]; i.alt = ''; i.className = 'fx'; i.setAttribute('aria-hidden', 'true');
  i.style.width = size + 'px';
  document.body.append(i);
  return i;
}

// a small burst of stickers from a point on the screen
export function burst(x, y, n = 4, kinds = ['star', 'holly', 'star', 'bell']) {
  if (calm() || !Element.prototype.animate) return;
  for (let k = 0; k < n; k++) {
    const s = sticker(kinds[k % kinds.length], rnd(22, 34));
    const ang = rnd(-Math.PI * .95, -Math.PI * .05), d = rnd(50, 105);
    const dx = Math.cos(ang) * d, dy = Math.sin(ang) * d, r = rnd(-160, 160);
    s.style.left = x + 'px'; s.style.top = y + 'px';
    s.animate([
      { transform: 'translate(-50%,-50%) scale(.3) rotate(0)', opacity: 1 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(1) rotate(${r * .6}deg)`, opacity: 1, offset: .55 },
      { transform: `translate(calc(-50% + ${dx * 1.15}px), calc(-50% + ${dy + 40}px)) scale(.7) rotate(${r}deg)`, opacity: 0 },
    ], { duration: rnd(750, 1050), easing: 'cubic-bezier(.2,.8,.3,1)' }).onfinish = () => s.remove();
  }
}

// burst from the top edge of an element (e.g. a "Salvo ✓" or success message)
export function sparkle(el, n = 4) {
  if (!el || !el.getBoundingClientRect) return;
  const r = el.getBoundingClientRect();
  if (!r.width && !r.height) return;
  burst(r.left + Math.min(r.width, 140) / 2, r.top + r.height / 2, n, ['star', 'star', 'holly']);
}

// an ornament or bird drifting up along the left or right edge
let drifting = 0;
function drift() {
  if (calm() || drifting >= 2 || !Element.prototype.animate) return;
  drifting++;
  const kind = pick(['star', 'holly', 'bell', 'star', 'fly', 'holly']);
  const left = Math.random() < .5, w = innerWidth;
  const size = kind === 'fly' ? rnd(46, 60) : rnd(28, 40);
  const s = sticker(kind, size);
  const x = left ? rnd(2, Math.max(8, w * .06)) : w - size - rnd(2, Math.max(8, w * .06));
  const y = rnd(innerHeight * .45, innerHeight * .9);
  s.style.left = x + 'px'; s.style.top = y + 'px';
  if (kind === 'fly' && left) s.style.scale = '-1 1';
  const dx = (left ? 1 : -1) * rnd(10, 40), dy = -rnd(120, 220);
  s.animate([
    { transform: 'translate(0,20px) rotate(-8deg)', opacity: 0 },
    { transform: `translate(${dx / 2}px,${dy / 2}px) rotate(6deg)`, opacity: .95, offset: .35 },
    { transform: `translate(${dx}px,${dy}px) rotate(-6deg)`, opacity: 0 },
  ], { duration: rnd(2200, 3000), easing: 'ease-out' }).onfinish = () => { s.remove(); drifting--; };
}

function init() {
  if (calm()) return;
  const root = document.documentElement;

  // stickers pop in when they scroll into view; cards rise softly
  const io = 'IntersectionObserver' in window && new IntersectionObserver(es => {
    for (const e of es) if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }, { rootMargin: '0px 0px -8% 0px' });
  if (io) {
    document.querySelectorAll('.bough, .bluebird, .perch, .waitart').forEach(el => { el.classList.add('rv', 'stk'); io.observe(el); });
    document.querySelectorAll('.tag, .panel-card').forEach(el => {
      if (el.getBoundingClientRect().top < innerHeight) return;   // already on screen: leave it be
      el.classList.add('rv'); io.observe(el);
    });
  }

  // stickers sway with the scroll speed; every ~450px something drifts by
  let lastY = scrollY, sway = 0, ticking = false, sinceDrift = 0;
  const tick = () => {
    const y = scrollY, dv = y - lastY; lastY = y;
    sinceDrift += Math.abs(dv);
    if (sinceDrift > 450) { sinceDrift = 0; drift(); }
    sway = sway * .85 + Math.max(-9, Math.min(9, dv * .35)) * .15;
    root.style.setProperty('--sway', sway.toFixed(2) + 'deg');
    if (Math.abs(sway) > .05 || Math.abs(dv) > 0) requestAnimationFrame(tick);
    else { root.style.setProperty('--sway', '0deg'); ticking = false; }
  };
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(tick); } }, { passive: true });

  // every tap on a button throws a few stars/holly from where it was tapped
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('button, a.btn');
    if (!b || b.disabled) return;
    let x = e.clientX, y = e.clientY;
    if (!x && !y) { const r = b.getBoundingClientRect(); x = r.left + r.width / 2; y = r.top + r.height / 2; }
    burst(x, y, 3);
  });

  // success messages sparkle when they appear
  new MutationObserver(ms => {
    for (const m of ms) {
      const el = m.target.nodeType === 1 ? m.target : m.target.parentElement;
      const box = el && el.closest && el.closest('.msg.ok, .saved, .banner.ok');
      if (box && box.classList.contains('saved') && !/✓/.test(box.textContent)) continue;
      if (box && box.textContent.trim() && !box._sp) {
        box._sp = true; setTimeout(() => { box._sp = false; }, 1500);
        sparkle(box, 3);
      }
    }
  }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'hidden'] });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
