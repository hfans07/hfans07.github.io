(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const root = document.documentElement;
  const garden = $('.garden');
  const entrance = $('.entrance');
  const inner = $('.inner');
  const mark = $('.mark');
  const title = document.title;
  const gates = [...document.querySelectorAll('.gate')].map(link => ({
    link,
    slug: link.hash.slice(1),
    name: link.querySelector('.gate-cn').textContent,
    english: link.querySelector('.gate-en').textContent,
    holder: link.querySelector('.art'),
    graphic: link.querySelector('.float')
  }));
  const edge = document.createElement('div');
  edge.className = 'petal-edge';
  $('.surround').append(edge);

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = false;
  let page = 'home';
  let active = null;
  let trip = null;
  let frame = 0;
  let pointerX = 0;
  let pointerY = 0;

  function remember(key, value) {
    try { localStorage.setItem(key, value); } catch {}
  }
  function label(button, alternate, text) {
    button.children[0].hidden = alternate;
    button.children[1].hidden = !alternate;
    button.setAttribute('aria-label', text);
    button.title = text;
  }
  function theme(night) {
    root.dataset.theme = night ? 'night' : 'light';
    label($('.theme'), night, night ? '切换浅色' : '切换深色');
  }
  function motion() {
    let off = reduced.matches;
    try { off ||= localStorage.getItem('garden-motion') === 'off'; } catch {}
    paused = off;
    if (paused) {
      resetPointer();
      if (trip) trip.skipTransition();
    }
    garden.classList.toggle('paused', paused);
    label($('.motion'), paused, paused ? '开启动效' : '暂停动效');
    $('.motion').disabled = reduced.matches;
    if (reduced.matches) $('.motion').title = '已跟随系统减少动态效果';
  }
  theme(root.dataset.theme === 'night');
  motion();
  reduced.addEventListener('change', motion);
  $('.theme').onclick = () => {
    theme(root.dataset.theme !== 'night');
    remember('garden-theme', root.dataset.theme);
  };
  $('.motion').onclick = () => {
    remember('garden-motion', paused ? 'on' : 'off');
    motion();
  };

  // Keep SVG paint servers unique when the same motif appears in the margin.
  function edgeCopy(graphic) {
    const copy = graphic.querySelector('svg').cloneNode(true);
    for (const pattern of copy.querySelectorAll('pattern[id]')) {
      const old = pattern.id;
      pattern.id = 'edge-' + old;
      for (const part of copy.querySelectorAll('[fill="url(#' + old + ')"]')) {
        part.setAttribute('fill', 'url(#' + pattern.id + ')');
      }
    }
    return copy;
  }

  function show(next, gate, initial) {
    resetPointer();
    if (active) active.holder.append(active.graphic);
    edge.replaceChildren();
    const home = next === 'home';
    page = next;
    active = gate;
    garden.classList.toggle('landing', home);
    garden.classList.toggle('inside', !home);
    entrance.hidden = !home;
    inner.hidden = home;
    $('.garden-name').hidden = !home;
    $('.small-brand').hidden = home;
    $('.home-link').hidden = home;
    $('.shuffle').hidden = !home;
    $('.collection').hidden = !gate;
    $('.about-page').hidden = next !== 'about';
    if (next === 'about') $('.about-link').setAttribute('aria-current', 'page');
    else $('.about-link').removeAttribute('aria-current');
    if (gate) {
      mark.append(gate.graphic);
      edge.append(edgeCopy(gate.graphic));
      $('.collection-title h1').textContent = gate.name;
      $('.eyeline').textContent = gate.english;
    }
    document.title = home ? title : (gate ? gate.name : '关于我') + ' · ' + title;
    if (!initial) {
      window.scrollTo(0, 0);
      (home ? entrance : inner).focus({preventScroll: true});
    }
    scrollArt();
  }

  function navigate(initial = false) {
    const slug = location.hash.slice(1);
    const gate = gates.find(item => item.slug === slug);
    const next = gate ? gate.slug : slug === 'about' ? 'about' : 'home';
    if (trip) {
      trip.skipTransition();
      trip = null;
      for (const item of gates) item.graphic.style.removeProperty('view-transition-name');
    }
    const shared = page === 'home' ? gate : next === 'home' ? active : null;
    if (initial || !shared || paused || !document.startViewTransition) {
      show(next, gate, initial);
      return;
    }
    shared.graphic.style.viewTransitionName = 'garden-shape';
    // A background tab may get only one animation frame per second. Navigation
    // must not wait for the browser to take a snapshot or finish compositing it.
    const journey = document.startViewTransition(() => {
      if (trip !== journey) return;
      clearTimeout(startDeadline);
      show(next, gate, false);
    });
    trip = journey;
    const finish = () => {
      clearTimeout(startDeadline);
      clearTimeout(endDeadline);
      if (trip !== journey) return;
      shared.graphic.style.removeProperty('view-transition-name');
      trip = null;
      if (page !== next) show(next, gate, false);
    };
    const skip = () => {
      if (trip !== journey) return;
      journey.skipTransition();
      finish();
    };
    const startDeadline = setTimeout(skip, 140);
    const endDeadline = setTimeout(skip, 630);
    journey.finished.then(finish, finish);
  }

  function resetPointer() {
    cancelAnimationFrame(frame);
    frame = 0;
    root.style.setProperty('--mx', '0');
    root.style.setProperty('--my', '0');
    for (const {link} of gates) {
      for (const name of ['--dx', '--dy', '--tilt']) link.style.removeProperty(name);
    }
  }
  function paintPointer() {
    frame = 0;
    const rects = page === 'home' ? gates.map(g => g.link.getBoundingClientRect()) : [];
    root.style.setProperty('--mx', pointerX / innerWidth - .5);
    root.style.setProperty('--my', pointerY / innerHeight - .5);
    rects.forEach((r, i) => {
      const x = (pointerX - r.left) / r.width - .5;
      const y = (pointerY - r.top) / r.height - .42;
      const strength = Math.max(0, 1 - Math.hypot(x, y) * .9);
      const style = gates[i].link.style;
      style.setProperty('--dx', x * strength * 52 + 'px');
      style.setProperty('--dy', y * strength * 52 + 'px');
      style.setProperty('--tilt', x * strength * 29 + 'deg');
    });
  }
  function move(event) {
    if (paused || trip) return;
    pointerX = event.clientX;
    pointerY = event.clientY;
    if (!frame) frame = requestAnimationFrame(paintPointer);
  }
  function scrollArt() {
    root.style.setProperty('--scroll', paused ? 0 : Math.min(3, scrollY / Math.max(100, innerHeight * .38)));
  }
  function shuffle() {
    garden.dataset.arrangement = (Number(garden.dataset.arrangement) + 1) % 3;
  }
  let lastTurn = -Infinity;
  function rearrange() {
    if (trip || paused || page !== 'home' || root.scrollHeight > innerHeight + 1) return;
    if (performance.now() - lastTurn < 660) return;
    lastTurn = performance.now();
    shuffle();
  }
  $('.shuffle').onclick = shuffle;
  for (const name of ['pointermove', 'pointerdown']) addEventListener(name, move, {passive:true});
  document.addEventListener('pointerleave', resetPointer);
  addEventListener('scroll', scrollArt, {passive:true});
  addEventListener('wheel', e => {
    if (!e.ctrlKey && Math.abs(e.deltaY) > 3) rearrange();
  }, {passive:true});
  let touchY;
  addEventListener('touchstart', e => {
    touchY = e.touches.length === 1 ? e.touches[0].clientY : undefined;
  }, {passive:true});
  addEventListener('touchend', e => {
    if (touchY !== undefined && Math.abs(e.changedTouches[0].clientY - touchY) > 52) rearrange();
    touchY = undefined;
    resetPointer();
  }, {passive:true});
  addEventListener('keydown', e => {
    if (e.key === 'Escape' && page !== 'home') location.hash = 'home';
  });
  addEventListener('hashchange', () => navigate());
  navigate(true);
})();
