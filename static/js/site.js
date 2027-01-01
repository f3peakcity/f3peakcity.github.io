// Main site behavior: nav menus, photo carousel, phone-friendly tables.
// Everything still works without it; this only adds polish.
(function () {
  // Nav: close an open menu on outside click, Escape, or following a link.
  const menus = [...document.querySelectorAll('.menu')];
  const closeAll = except => menus.forEach(m => { if (m !== except) m.open = false; });
  menus.forEach(m => m.addEventListener('toggle', () => { if (m.open) closeAll(m); }));
  document.addEventListener('click', e => {
    if (e.target.closest('.menu-panel a') || !e.target.closest('.menu')) closeAll();
  });
  document.addEventListener('keydown', e => {
    const open = menus.find(m => m.open);
    if (e.key === 'Escape' && open) { open.open = false; open.querySelector('summary').focus(); }
  });

  // Tables: label each cell with its column so CSS can stack rows on phones.
  document.querySelectorAll('.prose table').forEach(table => {
    const heads = [...table.querySelectorAll('thead th')].map(th => th.textContent.trim());
    table.querySelectorAll('tbody tr').forEach(tr =>
      [...tr.cells].forEach((td, i) => { td.dataset.label = heads[i] || ''; }));
    table.classList.add('is-labeled');
    // Schedule tables lead with the workout (or event) name on phones.
    const name = heads.findIndex(h => h === 'WORKOUT' || h === 'WHAT');
    if (heads[0] === 'DAY' && name > 0) {
      table.classList.add('is-schedule');
      table.querySelectorAll('tbody tr').forEach(tr => tr.cells[name].classList.add('is-name'));
    }
  });

  // Photos: crossfade every 6s from a random start; off for reduced motion.
  document.querySelectorAll('[data-carousel]').forEach(root => {
    const photos = [...root.querySelectorAll('.photo')];
    const caption = root.querySelector('.photos-caption');
    const toggle = root.querySelector('[data-toggle]');
    let at = 0, timer = null;

    const load = img => {
      if (!img.dataset.src) return;
      if (img.dataset.srcset) img.srcset = img.dataset.srcset;
      img.src = img.dataset.src;
      delete img.dataset.src;
    };
    const show = async i => {
      const next = (i + photos.length) % photos.length;
      at = next;
      load(photos[next]);
      try { await photos[next].decode(); } catch (e) { /* show it anyway */ }
      if (at !== next) return; // a newer click won
      photos.forEach((p, j) => {
        p.classList.toggle('is-on', j === next);
        if (j === next) p.removeAttribute('aria-hidden'); else p.setAttribute('aria-hidden', 'true');
      });
      caption.textContent = photos[next].dataset.caption;
      load(photos[(next + 1) % photos.length]);
    };
    const play = on => {
      clearInterval(timer);
      timer = on ? setInterval(() => show(at + 1), 6000) : null;
      toggle.textContent = on ? 'Pause' : 'Play';
      toggle.setAttribute('aria-label', on ? 'Pause slideshow' : 'Play slideshow');
    };

    root.querySelector('.photos-controls').hidden = false;
    root.querySelector('[data-prev]').addEventListener('click', () => { play(false); show(at - 1); });
    root.querySelector('[data-next]').addEventListener('click', () => { play(false); show(at + 1); });
    toggle.addEventListener('click', () => play(!timer));

    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    play(!still);
    if (!still) show(Math.floor(Math.random() * photos.length));
  });
})();
