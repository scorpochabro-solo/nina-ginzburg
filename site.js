'use strict';

const $ = (selector) => document.querySelector(selector);
const header = $('.masthead');
const hero = $('.hero');
const contents = $('.contents');
const author = $('.author');
const menu = $('.menu');
const nav = [...document.querySelectorAll('nav a')];
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (value) => Math.max(0, Math.min(1, value));

function setMenu(open) {
  header.classList.toggle('menu-open', open);
  menu.setAttribute('aria-expanded', String(open));
  menu.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
}

menu.addEventListener('click', (event) => {
  const opening = !header.classList.contains('menu-open');
  setMenu(opening);
  if (opening && event.detail === 0) nav[0].focus();
});
document.addEventListener('click', (event) => {
  if (!menu.contains(event.target) && header.classList.contains('menu-open')) setMenu(false);
});
document.addEventListener('keydown', (event) => {
  if (!header.classList.contains('menu-open')) return;
  if (event.key === 'Escape') {
    setMenu(false);
    menu.focus();
  }
});
header.addEventListener('focusout', (event) => {
  if (!header.contains(event.relatedTarget) && event.relatedTarget) setMenu(false);
});

const intro = $('.intro');
const portrait = $('.portrait');
const chapters = $('.chapters');
let frame;
let activeSection;
let folded = false;

function invalidate() {
  if (!frame) frame = requestAnimationFrame(paint);
}

function paint() {
  frame = 0;
  const scroll = Math.max(0, scrollY);
  const height = innerHeight;
  const region = hero.getBoundingClientRect();
  const start = contents.getBoundingClientRect().top;
  const end = author.getBoundingClientRect().top;
  // Разные пороги в двух направлениях исключают дрожание у границы перехода.
  folded = scroll > (folded ? 18 : 56);
  header.classList.toggle('scrolled', folded);
  hero.classList.toggle('departed', folded);
  const current = end <= height * .32 ? 2 : start <= height * .32 ? 1 : 0;
  if (current !== activeSection) {
    activeSection = current;
    nav.forEach((link, index) => {
      if (current === index) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  }
  const progress = clamp(scroll / region.height);
  hero.classList.toggle('past-cover', !motion.matches && progress >= .57);
  if (motion.matches) return;
  if (region.bottom >= 0) {
    hero.style.setProperty('--scroll', progress.toFixed(4));
    hero.style.setProperty('--lift', (scroll * .91).toFixed(1) + 'px');
  }
  for (const layer of [intro, chapters, portrait]) {
    const box = layer.getBoundingClientRect();
    if (box.top > height || box.bottom < 0) continue;
    const drift = (height - box.top) / (height + box.height) - .5;
    layer.style.setProperty('--drift', drift.toFixed(4));
  }
}
addEventListener('scroll', invalidate, { passive: true });
addEventListener('resize', invalidate);
motion.addEventListener('change', () => {
  for (const layer of [hero, intro, chapters, portrait]) layer.removeAttribute('style');
  invalidate();
});
new ResizeObserver(invalidate).observe(document.body);
paint();

// Кадр возвращается на противоположную сторону только за краем ленты.
function mountReel(reel) {
  const cells = [...reel.children];
  const labels = ['Печатная машинка', 'Нина со стилусом', 'Птицы в небе', 'Нина за ноутбуком',
    'Листы бумаги', 'Вишня', 'Нина с телефоном'];
  const status = $('.reel-status');
  const count = cells.length;
  const wrap = value => ((value % count) + count) % count;
  let offset = motion.matches ? 0 : .95;
  let target = 0;
  let drag = null;
  let tick;
  let lastTime;

  function update(time) {
    tick = 0;
    const diff = target - offset;
    const elapsed = lastTime ? Math.min(time - lastTime, 50) : 16;
    lastTime = time;
    offset += motion.matches || drag || Math.abs(diff) < .001 ? diff : diff * (1 - Math.exp(-elapsed / 140));
    cells.forEach((cell, index) => {
      const d = wrap(index - 2 + offset + count / 2) - count / 2;
      cell.style.transform = 'translate3d(' + (d * 106) + '%, ' + (-d * d * 1.65) + '%, 0) rotate(' + (-d * 2.1) + 'deg)';
    });
    if (target !== offset) requestUpdate();
    else lastTime = 0;
  }
  function requestUpdate() {
    if (!tick) tick = requestAnimationFrame(update);
  }
  function settle(next) {
    target = Math.round(next);
    status.textContent = labels[wrap(2 - target)];
    requestUpdate();
  }
  reel.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    settle(target + (event.key === 'ArrowLeft' ? 1 : -1));
  });
  reel.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !event.isPrimary) return;
    const step = cells[0].offsetWidth * 1.06;
    drag = { id: event.pointerId, x: event.clientX, origin: offset, step };
    reel.setPointerCapture(event.pointerId);
    target = offset;
  });
  reel.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    target = drag.origin + (event.clientX - drag.x) / drag.step;
    requestUpdate();
  });
  reel.addEventListener('pointerup', event => {
    if (drag?.id !== event.pointerId || Math.abs(drag.x - event.clientX) > 5) return;
    const box = reel.getBoundingClientRect();
    target = Math.round(drag.origin) - Math.round((event.clientX - box.left - box.width / 2) / drag.step);
  });
  reel.addEventListener('lostpointercapture', event => {
    if (drag?.id !== event.pointerId) return;
    drag = null;
    settle(target);
  });
  motion.addEventListener('change', requestUpdate);
  update(performance.now());
}
mountReel($('.reel'));

// При отключённом JavaScript ссылки открывают те же страницы в полном PDF.
const modal = $('dialog');
const sample = $('.sample');
const caption = $('.toolbar span');
const sources = [...$('#samples').content.children];
let index = 0;

function showPage(next) {
  index = (next + sources.length) % sources.length;
  const image = sources[index].cloneNode();
  image.addEventListener('error', () => {
    if (image.parentNode !== sample) return;
    const link = $('.inline-pdf').cloneNode(true);
    link.prepend('Не удалось загрузить страницу. ');
    sample.replaceChildren(link);
  }, { once: true });
  sample.replaceChildren(image);
  caption.textContent = image.alt + '  ·  Стр. ' + image.dataset.number;
}

for (const link of document.querySelectorAll('[data-preview]')) {
  link.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || !modal.showModal) return;
    const next = sources.findIndex(image => image.dataset.number === link.dataset.preview);
    if (next < 0) return;
    event.preventDefault();
    showPage(next);
    modal.showModal();
  });
}
$('.exit').addEventListener('click', () => modal.close());
$('.prev').addEventListener('click', () => showPage(index - 1));
$('.next').addEventListener('click', () => showPage(index + 1));
modal.addEventListener('click', (event) => {
  if (event.target.matches('.viewer, .reader, dialog')) modal.close();
});
modal.addEventListener('keydown', (event) => {
  if (event.key === 'ArrowLeft') showPage(index - 1);
  if (event.key === 'ArrowRight') showPage(index + 1);
});
let start;
sample.addEventListener(
  'touchstart',
  (event) => {
    start = event.touches.length === 1 ? event.touches[0] : null;
  },
  { passive: true },
);
sample.addEventListener('touchend', (event) => {
  if (!start) return;
  const dx = event.changedTouches[0].clientX - start.clientX;
  const dy = event.changedTouches[0].clientY - start.clientY;
  if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.45) showPage(index - Math.sign(dx));
  start = null;
});
