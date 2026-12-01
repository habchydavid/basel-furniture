/* Habchi Express – page logic: i18n, asset slots, form, scroll story. */
import { CONFIG, CONTENT } from './content.js';
import { IMAGES, KITCHEN_BEFORE_AFTER, GALLERY_PHOTOS, MODELS } from '../assets/manifest.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const params = new URLSearchParams(location.search);
const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } },
};

/* ------------------------------------------------------------------ i18n */
let lang = CONFIG.defaultLang;
const pick = (obj, path) => path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);
const t = (path) => pick(CONTENT[lang], path) ?? pick(CONTENT[CONFIG.defaultLang], path) ?? '';

const ICONS = {
  home: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 23 24 8l18 15"/><path d="M10 20v20h28V20"/><path d="M20 40V28h8v12"/></svg>',
  swiss: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 38h40"/><path d="M8 38l11-20 6 10 4-6 11 16"/><circle cx="36" cy="12" r="3"/></svg>',
  globe: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="24" cy="24" r="17"/><path d="M7 24h34M24 7c6 5 6 29 0 34M24 7c-6 5-6 29 0 34"/></svg>',
  lift: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M10 42 30 8M18 42 38 8"/><path d="M14 34h8M18 26h8M22 18h8M26 12h6"/><rect x="26" y="20" width="14" height="5" rx="1"/></svg>',
  kitchen: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="26" width="36" height="14" rx="1"/><path d="M6 32h36M16 26v14M32 26v14"/><rect x="10" y="8" width="12" height="10" rx="1"/><rect x="26" y="8" width="12" height="10" rx="1"/><path d="M6 26h36"/></svg>',
};
const SERVICE_ICON = {
  'service-local-moves': 'home', 'service-swiss-moves': 'swiss', 'service-international-moves': 'globe',
  'service-furniture-lift': 'lift', 'service-kitchen-installation': 'kitchen',
};

function waUrl(text) {
  return 'https://wa.me/' + CONFIG.whatsappNumber + (text ? '?text=' + encodeURIComponent(text) : '');
}
function serviceMessage(id) {
  const it = t('services.items.' + id);
  return t('contact.msg.hello') + '\n' + t('contact.msg.service') + ': ' + (it.wa || it.title);
}

function applyLang(next, { persist = true } = {}) {
  if (!CONTENT[next]) next = CONFIG.defaultLang;
  lang = next;
  const c = CONTENT[lang];
  document.documentElement.lang = c.htmlLang;
  document.title = c.meta.title;
  $('meta[name="description"]').setAttribute('content', c.meta.description);
  $$('[data-i18n]').forEach((el) => { const v = t(el.dataset.i18n); if (v) el.textContent = v; });
  $$('[data-i18n-attr]').forEach((el) => el.dataset.i18nAttr.split(';').forEach((pair) => {
    const [attr, key] = pair.split(':'); el.setAttribute(attr.trim(), t(key.trim()));
  }));
  $$('.lang-switch button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
  renderServices(); renderLists(); renderSelect(); renderStills(); renderWaLinks();
  $$('#gallery-photos img').forEach((im, i) => { if (GALLERY_PHOTOS[i]) im.alt = GALLERY_PHOTOS[i].alt || ''; });
  $$('[data-slot] img.slot-img').forEach((im) => { const k = im.closest('[data-slot]')?.dataset.altKey; if (k) im.alt = t(k); });
  if (persist) store.set('hx-lang', lang);
}

function renderWaLinks() {
  $$('[data-wa]').forEach((a) => { a.href = waUrl(t('contact.msg.hello')); a.target = '_blank'; a.rel = 'noopener'; });
  $$('[data-wa-service]').forEach((a) => { a.href = waUrl(serviceMessage(a.dataset.waService)); a.target = '_blank'; a.rel = 'noopener'; });
  const imp = $('#impressum'), ds = $('#datenschutz');
  imp.href = CONFIG.impressumHref; ds.href = CONFIG.datenschutzHref;
  $$('[data-legal]').forEach((a) => { a.href = a.dataset.legal === 'impressum' ? CONFIG.impressumHref : CONFIG.datenschutzHref; });
  const ph = $('#phone-link'); ph.textContent = CONFIG.phoneDisplay; ph.href = 'tel:+' + CONFIG.whatsappNumber;
}

/* ------------------------------------------------------------ asset slots */
function placeholderEl(icon) {
  const d = document.createElement('div'); d.className = 'slot-ph'; d.setAttribute('aria-hidden', 'true'); d.innerHTML = ICONS[icon] || ICONS.home; return d;
}
/* Fill an image slot: placeholder first, real image replaces it only if the file loads. */
function fillSlot(el, src, { icon, altKey, optional = false } = {}) {
  el.dataset.slotSrc = src || '';
  const ph = optional ? null : placeholderEl(icon);
  if (ph) el.replaceChildren(ph);
  if (!src) return Promise.resolve(false);
  return new Promise((resolve) => {
    const img = new Image();
    img.className = 'slot-img'; img.loading = 'lazy'; img.decoding = 'async';
    img.alt = altKey ? t(altKey) : '';
    img.style.cssText = 'position:absolute;inset:0;opacity:0;width:100%;height:100%';
    img.onload = () => { img.removeAttribute('style'); el.replaceChildren(img); el.dataset.slotState = 'image'; resolve(true); };
    img.onerror = () => { img.remove(); el.dataset.slotState = 'placeholder'; resolve(false); };
    el.style.position = el.style.position || 'relative';
    el.appendChild(img); img.src = src;
  });
}

function renderServices() {
  const list = $('#service-list');
  if (!list.children.length) {
    CONFIG.services.forEach((id, i) => {
      const li = document.createElement('li'); li.className = 'service-row'; li.dataset.service = id;
      li.innerHTML = '<span class="service-num"></span><div class="service-body"><h3></h3><p></p></div><div class="service-media" data-slot=""></div><a class="service-ask" target="_blank" rel="noopener"></a>';
      li.querySelector('.service-num').textContent = String(i + 1).padStart(2, '0');
      const m = li.querySelector('.service-media'); m.dataset.slot = id; m.setAttribute('role', 'img');
      fillSlot(m, IMAGES[id], { icon: SERVICE_ICON[id] });
      list.appendChild(li);
    });
  }
  $$('.service-row', list).forEach((li) => {
    const id = li.dataset.service, it = t('services.items.' + id);
    li.querySelector('h3').textContent = it.title; li.querySelector('p').textContent = it.text;
    const a = li.querySelector('.service-ask'); a.textContent = t('services.ask'); a.href = waUrl(serviceMessage(id));
    a.setAttribute('aria-label', t('services.ask') + ': ' + it.title);
    const m = li.querySelector('.service-media'); m.setAttribute('aria-label', it.title);
  });
}
function renderLists() {
  const fill = (sel, arr) => { const ul = $(sel); ul.replaceChildren(...arr.map((s) => { const li = document.createElement('li'); li.textContent = s; return li; })); };
  fill('#lift-points', t('lift.points')); fill('#kitchen-points', t('kitchen.points'));
  const steps = $('#steps');
  steps.replaceChildren(...t('how.steps').map((s) => { const li = document.createElement('li'); li.innerHTML = '<h3></h3><p></p>'; li.firstChild.textContent = s.title; li.lastChild.textContent = s.text; return li; }));
}
function renderSelect() {
  const sel = $('#f-service'), cur = sel.value;
  sel.replaceChildren(new Option(t('contact.form.servicePlaceholder'), ''), ...CONFIG.services.map((id) => new Option(t('services.items.' + id).title, id)));
  sel.value = cur;
}

function initSlots() {
  // logo (text logo until a real file exists)
  if (IMAGES['brand-logo']) {
    const probe = new Image();
    probe.onload = () => $$('[data-slot-logo]').forEach((a) => { const im = new Image(); im.src = IMAGES['brand-logo']; im.alt = CONFIG.brand; a.replaceChildren(im); });
    probe.src = IMAGES['brand-logo'];
  }
  $$('.feature-media[data-slot]').forEach((el) => fillSlot(el, IMAGES[el.dataset.slot], { icon: el.dataset.icon, altKey: el.dataset.altKey }));
  // about photo is optional
  const ap = $('.about-photo');
  fillSlot(ap, IMAGES['about-photo'], { altKey: ap.dataset.altKey, optional: true }).then((ok) => { ap.hidden = !ok; $('#about-grid').classList.toggle('has-photo', ok); });
  // before / after only when BOTH photos exist
  const ba = $('#kitchen-before-after');
  if (KITCHEN_BEFORE_AFTER.before && KITCHEN_BEFORE_AFTER.after) {
    const [b, a] = [new Image(), new Image()]; let n = 0;
    const done = () => { if (++n < 2) return; $('.ba-before', ba).src = KITCHEN_BEFORE_AFTER.before; $('.ba-after', ba).src = KITCHEN_BEFORE_AFTER.after; ba.hidden = false; $('.feature-media[data-slot="kitchen-feature-media"]').hidden = true; };
    b.onload = a.onload = done; b.src = KITCHEN_BEFORE_AFTER.before; a.src = KITCHEN_BEFORE_AFTER.after;
    const range = $('.ba-range', ba);
    const set = () => { ba.style.setProperty('--ba', range.value + '%'); $('.ba-before', ba).style.clipPath = `inset(0 ${100 - range.value}% 0 0)`; };
    range.addEventListener('input', set); set();
  }
  // gallery: only real photos, no empty boxes
  const gal = $('#gallery'), track = $('#gallery-photos');
  if (GALLERY_PHOTOS.length) {
    GALLERY_PHOTOS.forEach((ph) => {
      const fig = document.createElement('figure'); const im = new Image();
      im.loading = 'lazy'; im.decoding = 'async'; im.alt = ph.alt || '';
      im.onerror = () => { fig.remove(); if (!track.children.length) gal.hidden = true; };
      im.src = ph.src; fig.appendChild(im); track.appendChild(fig);
    });
    gal.hidden = false;
  }
}

/* ------------------------------------------------------------------ form */
function initForm() {
  const form = $('#request-form'), err = $('#form-error');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const d = new FormData(form), g = (k) => (d.get(k) || '').toString().trim();
    const name = $('#f-name'), service = $('#f-service');
    const bad = [name, service].filter((el) => !el.value.trim());
    [name, service].forEach((el) => el.setAttribute('aria-invalid', String(bad.includes(el))));
    if (bad.length) { err.textContent = t('contact.form.required'); err.hidden = false; bad[0].focus(); return; }
    err.hidden = true;
    const m = (k) => t('contact.msg.' + k);
    const lines = [m('hello')];
    lines.push(`${m('name')}: ${g('name')}`);
    if (g('phone')) lines.push(`${m('phone')}: ${g('phone')}`);
    lines.push(`${m('service')}: ${t('services.items.' + g('service')).title}`);
    if (g('from')) lines.push(`${m('from')}: ${g('from')}`);
    if (g('to')) lines.push(`${m('to')}: ${g('to')}`);
    if (g('date')) {
      const [y, mo, da] = g('date').split('-').map(Number);
      const loc = lang === 'en' ? 'en-GB' : lang === 'fr' ? 'fr-CH' : 'de-CH';
      lines.push(`${m('date')}: ${new Date(y, mo - 1, da).toLocaleDateString(loc)}`);
    }
    if (g('lift')) lines.push(`${m('lift')}: ${g('lift') === 'yes' ? m('yes') : m('no')}`);
    if (g('message')) lines.push(`${m('message')}: ${g('message')}`);
    const url = waUrl(lines.join('\n'));
    // nothing is sent to a server – we only open WhatsApp
    const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove();
  });
  $$('#f-name, #f-service').forEach((el) => el.addEventListener('input', () => el.setAttribute('aria-invalid', 'false')));
}

/* ------------------------------------------------------------ nav / menu */
function initNav() {
  const toggle = $('.menu-toggle'), nav = $('#main-nav');
  const close = () => { nav.classList.remove('open'); toggle.setAttribute('aria-expanded', 'false'); toggle.setAttribute('aria-label', t('nav.menu')); };
  toggle.addEventListener('click', () => {
    const open = nav.classList.toggle('open'); toggle.setAttribute('aria-expanded', String(open)); toggle.setAttribute('aria-label', open ? t('nav.close') : t('nav.menu'));
  });
  nav.addEventListener('click', (e) => { if (e.target.closest('a')) close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && nav.classList.contains('open')) { close(); toggle.focus(); } });
  matchMedia('(min-width: 941px)').addEventListener('change', close);
  $$('.lang-switch button').forEach((b) => b.addEventListener('click', () => applyLang(b.dataset.lang)));
  $('#year').textContent = new Date().getFullYear();
}

/* ------------------------------------------------------------ the story */
const BEATS = [
  { id: 'pack', a: 0.16, b: 0.345, still: 0.31 },
  { id: 'lift', a: 0.365, b: 0.545, still: 0.48 },
  { id: 'move', a: 0.565, b: 0.69, still: 0.63 },
  { id: 'install', a: 0.715, b: 0.905, still: 0.89 },
  { id: 'final', a: 0.93, b: 1.01, still: 1.0 },
];
const STILL_STATES = [{ id: 'hero', p: 0.0 }, { id: 'pack', p: 0.31 }, { id: 'lift', p: 0.48 }, { id: 'move', p: 0.63 }, { id: 'install', p: 0.89 }];
let stillImages = {};      // id -> data URL
let posterMode = false;

function renderStills() {
  const list = $('#stills-list'); if (!list) return;
  const ids = ['pack', 'lift', 'move', 'install'];
  const states = posterMode ? ids.map((id) => ({ id })) : STILL_STATES;
  list.replaceChildren(...states.map((s) => {
    const li = document.createElement('li');
    const img = stillImages[s.id];
    const cap = s.id === 'hero'
      ? { title: t('hero.title'), text: t('hero.sub') } : { title: t('story.' + s.id + '.title'), text: t('story.' + s.id + '.text') };
    li.innerHTML = (img ? `<img alt="" loading="lazy" decoding="async" src="${img}">` : '') + '<div class="cap"><strong></strong><span></span></div>';
    li.querySelector('strong').textContent = cap.title; li.querySelector('span').textContent = cap.text;
    return li;
  }));
}

function webglAvailable() {
  if (params.get('webgl') === 'off') return false;
  try {
    const cv = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (cv.getContext('webgl2') || cv.getContext('webgl')));
  } catch (e) { return false; }
}

function showStatic({ poster }) {
  document.documentElement.classList.add('static-story');
  posterMode = poster;
  const box = $('#stills'); box.hidden = false;
  if (poster) {
    $('#stills-note').hidden = false;
    const fig = document.createElement('img'); fig.alt = ''; fig.className = 'poster'; fig.style.cssText = 'width:100%;border-radius:20px;margin-top:20px;background:#e8f0fe;aspect-ratio:16/9;object-fit:cover';
    fig.dataset.slot = 'hero-poster'; fig.src = IMAGES['hero-poster']; fig.onerror = () => fig.remove();
    $('#stills-note').after(fig);
  }
  renderStills();
}

async function initStory() {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mobile = innerWidth <= 700;
  if (!webglAvailable()) { showStatic({ poster: true }); return; }

  const canvas = $('#scene');
  let api;
  try {
    const { createScene } = await import('./scene.js');
    api = await createScene({ canvas, models: MODELS, mobile });
  } catch (e) {
    console.warn('3D scene unavailable, using static fallback:', e);
    showStatic({ poster: true }); return;
  }
  window.__hx = { api };

  if (reduced) {
    // five still states instead of the scroll story
    STILL_STATES.forEach((s) => { stillImages[s.id] = api.snapshot(s.p, 1280, 800); });
    api.dispose();
    showStatic({ poster: false });
    return;
  }

  const pin = $('#story-pin'), caps = $$('#captions li'), hero = $('#hero-copy'), cue = $('#scroll-cue'), bar = $('#progress-bar');
  const sizeScene = () => api.resize(pin.clientWidth, pin.clientHeight);
  new ResizeObserver(() => { sizeScene(); api.setProgress(current); }).observe(pin);
  let current = 0;

  const setOpacity = (el, o, y = 0) => {
    el.style.opacity = o.toFixed(3); el.style.transform = `translateY(${y.toFixed(1)}px)`;
    el.style.visibility = o < 0.02 ? 'hidden' : 'visible';
  };
  function paint(p) {
    current = p;
    api.setProgress(p);
    bar.style.width = (p * 100).toFixed(2) + '%';
    const h = 1 - Math.min(1, Math.max(0, (p - 0.085) / 0.07));
    hero.style.opacity = h.toFixed(3); hero.style.visibility = h < 0.02 ? 'hidden' : 'visible';
    hero.style.transform = (mobile ? '' : 'translateY(-50%) ') + `translateY(${((1 - h) * -24).toFixed(1)}px)`;
    cue.style.opacity = Math.max(0, 1 - p / 0.06).toFixed(3);
    BEATS.forEach((b, i) => {
      const f = 0.022;
      let o = Math.min((p - b.a) / f, (b.b - p) / f); o = Math.min(1, Math.max(0, o));
      if (b.id === 'final') o = Math.min(1, Math.max(0, (p - b.a) / f));
      setOpacity(caps[i], o, (1 - o) * 14);
    });
  }

  gsap.registerPlugin(ScrollTrigger);
  const proxy = { p: 0 };
  const len = () => innerHeight * (innerWidth <= 700 ? 5 : 8);
  gsap.timeline({
    scrollTrigger: { trigger: pin, start: 'top top', end: () => '+=' + len(), pin: true, scrub: 0.7, anticipatePin: 1, invalidateOnRefresh: true },
  }).to(proxy, { p: 1, ease: 'none', onUpdate: () => paint(proxy.p) });

  sizeScene(); paint(0);
  canvas.classList.add('ready');
  // only run the idle loop while the story is on screen
  new IntersectionObserver(([en]) => (en.isIntersecting ? api.start() : api.stop())).observe(pin);
  // re-measure once fonts / images have settled so anchors land correctly
  window.addEventListener('load', () => ScrollTrigger.refresh());
}

/* ------------------------------------------------------------------ boot */
function boot() {
  const stored = store.get('hx-lang');
  const initial = params.get('lang') || (CONFIG.languages.includes(stored) ? stored : CONFIG.defaultLang);
  initSlots(); initForm(); initNav();
  applyLang(initial, { persist: !!stored || !!params.get('lang') });
  initStory().then(() => applyLang(lang, { persist: false })).catch((e) => console.error(e));
}
boot();
