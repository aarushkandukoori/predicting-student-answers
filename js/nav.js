// Page chrome: the topbar, contents popover, scrollspy, counters, table tab stops and the
// report link.
import { easeOut, int, onVisible, reducedMotion, tween, watchScroll } from './lib.js';

export function initTopbar() {
  const bar = document.getElementById('topbar');
  const title = document.getElementById('title');
  if (!bar || !title) return;
  new IntersectionObserver(([entry]) => {
    bar.classList.toggle('is-visible', !entry.isIntersecting && entry.boundingClientRect.top < 0);
  }).observe(title);

  // Close the contents popover after a link in it is used.
  const pop = document.getElementById('toc-pop');
  pop?.addEventListener('click', (event) => {
    if (event.target.closest('a') && pop.matches(':popover-open')) pop.hidePopover();
  });
}

// Highlights the section being read, in both contents lists and the topbar. Nothing is
// highlighted until section 1's top passes the middle of the screen (the class "spy-on" on
// <html> turns it on). Every update starts from where the sections are right now, so a jump of
// any size (the Home key, a link back to the top) can't leave an old highlight behind.
export function initScrollspy() {
  const pageLinks = [...document.querySelectorAll('.toc__lists a')];
  const menuLinks = [...document.querySelectorAll('.toc-pop a')];
  const links = [...pageLinks, ...menuLinks];
  const sections = [...document.querySelectorAll('section.chapter')];
  const label = document.getElementById('topbar-section');
  const root = document.documentElement;
  // Only the contents list on the page is a native scroll-target-group (see style.css); the
  // menu copies its answer with the class "target-current".
  const native = CSS.supports('scroll-target-group: auto') && pageLinks.length > 0;

  const headingText = (section) => {
    const heading = section?.querySelector('h2');
    if (!heading) return '';
    const clone = heading.cloneNode(true);
    clone.querySelector('.chapter-num')?.remove();
    return clone.textContent.trim();
  };

  // The section being read: the last one whose top is above the middle of the screen.
  const sectionAtMiddle = () => {
    let found = null;
    for (const section of sections) {
      if (!section.getClientRects().length) continue; // hidden, takes no room
      if (section.getBoundingClientRect().top >= innerHeight / 2) break;
      found = section;
    }
    return found;
  };

  // aria-current mirrors the highlight for assistive technology, and the topbar names the
  // highlighted section.
  const sync = () => {
    const current = sectionAtMiddle();
    let href = '';
    if (current) {
      const nativeLink = native ? pageLinks.find((link) => link.matches(':target-current')) : null;
      href = nativeLink ? nativeLink.getAttribute('href') : `#${current.id}`;
    }
    root.classList.toggle('spy-on', Boolean(href));
    links.forEach((link) => {
      const active = Boolean(href) && link.getAttribute('href') === href;
      if (!native || menuLinks.includes(link)) link.classList.toggle('target-current', active);
      if (active) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    });
    if (label) label.textContent = href ? headingText(document.getElementById(href.slice(1))) : '';
  };

  // :target-current is worked out during the frame after a scroll, so read it two frames later.
  let frame = 0;
  const syncSoon = () => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        frame = 0;
        sync();
      });
    });
  };

  syncSoon();
  addEventListener('scroll', syncSoon, { passive: true });
  document.addEventListener('scrollend', syncSoon);
  addEventListener('resize', syncSoon);
  document.getElementById('toc-pop')?.addEventListener('toggle', syncSoon);
}

// Count the big numbers up once when they scroll into view.
export function initCounters() {
  document.querySelectorAll('[data-count]').forEach((el) => {
    const target = Number(el.getAttribute('value'));
    const final = el.textContent;
    onVisible(el, () => {
      if (reducedMotion()) return;
      el.classList.add('is-counting');
      tween(1400, (t) => {
        el.textContent = t >= 1 ? final : int(target * t);
      }, easeOut).then(() => el.classList.remove('is-counting'));
    }, '0px 0px -10% 0px');
  });
}

// Tables that fit their box lose the tab stop they start with (see watchScroll in lib.js).
export function initScrollRegions() {
  document.querySelectorAll('.table-scroll').forEach(watchScroll);
}

// The report card stays hidden until files/report.pdf is in the site. Set data-ready="true" on
// #report-link in index.html when the file is added. Until then the page never asks for the
// file, so the console stays clean.
export async function initReportLink() {
  const link = document.getElementById('report-link');
  if (!link || link.dataset.ready !== 'true') return;
  try {
    const response = await fetch(link.getAttribute('href'), { method: 'HEAD', cache: 'no-store' });
    // Read the (empty) HEAD body, so the request ends as finished instead of being cancelled.
    await response.arrayBuffer().catch(() => {});
    const type = response.headers.get('content-type') || '';
    if (!response.ok || !type.includes('pdf')) return;
    // Keep the size in the card true to the file the server sends (MB = 1,000,000 bytes, as on
    // the poster card).
    const size = Number(response.headers.get('content-length'));
    const detail = link.querySelector('.download__text span');
    if (size && detail) detail.textContent = detail.textContent.replace(/[\d.]+ MB/, `${(size / 1e6).toFixed(1)} MB`);
    link.hidden = false;
  } catch {
    // The file is missing after all: the card stays hidden.
  }
}
