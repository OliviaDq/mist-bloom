/**
 * Mist Bloom — Site Interactions
 * Navigation chrome, active section tracking, mobile drawer,
 * scroll reveals, offscreen-paused ambient fog video, and accessible lightbox.
 */

import { mistAudio } from './sound.js';

const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)');

/* --------------------------------------------------------------------------
   Header solid-bar transition & active nav link
   -------------------------------------------------------------------------- */
function initHeaderAndNav() {
  const header = document.getElementById('site-header');
  const hero = document.getElementById('hero');
  const navLinks = Array.from(document.querySelectorAll('.site-nav a[data-nav]'));
  const sections = navLinks
    .map((link) => document.getElementById(link.dataset.nav))
    .filter(Boolean);

  if (header && hero) {
    const updateHeader = () => {
      const rect = hero.getBoundingClientRect();
      header.classList.toggle('is-solid', rect.bottom <= 80);
    };
    updateHeader();
    window.addEventListener('scroll', updateHeader, { passive: true });
    window.addEventListener('resize', updateHeader, { passive: true });
  }

  if (sections.length) {
    const setActive = (id) => {
      navLinks.forEach((a) => {
        const active = a.dataset.nav === id;
        a.classList.toggle('is-active', active);
        if (active) a.setAttribute('aria-current', 'location');
        else a.removeAttribute('aria-current');
      });
    };

    const observer = new IntersectionObserver(
      (entries) => {
        // Pick the topmost visible tracked section
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length) {
          setActive(visible[0].target.id);
        }
      },
      { rootMargin: '-22% 0px -62% 0px', threshold: 0 }
    );
    sections.forEach((sec) => observer.observe(sec));

    // Clear active nav highlight when scrolled back into the hero
    if (hero) {
      const heroTopObs = new IntersectionObserver(
        (entries) => {
          if (entries[0]?.isIntersecting && window.scrollY < hero.offsetHeight * 0.6) {
            setActive('');
          }
        },
        { threshold: 0.1 }
      );
      heroTopObs.observe(hero);
    }
  }
}

/* --------------------------------------------------------------------------
   Mobile Flat Menu
   -------------------------------------------------------------------------- */
function initMobileMenu() {
  const toggle = document.getElementById('menu-toggle');
  const menu = document.getElementById('mobile-menu');
  const header = document.getElementById('site-header');
  if (!toggle || !menu) return;

  const label = toggle.querySelector('.menu-toggle-label');
  const links = Array.from(menu.querySelectorAll('a'));

  function setOpen(open) {
    menu.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu');
    if (label) label.textContent = open ? 'Close' : 'Menu';
    if (header) header.classList.toggle('is-solid', open || (document.getElementById('hero')?.getBoundingClientRect().bottom ?? 0) <= 80);
    document.body.style.overflow = open ? 'hidden' : '';

    if (open && links[0]) {
      links[0].focus();
    } else if (!open) {
      toggle.focus();
    }
  }

  toggle.addEventListener('click', () => {
    setOpen(menu.hidden);
  });

  links.forEach((a) => {
    a.addEventListener('click', () => {
      if (!menu.hidden) setOpen(false);
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !menu.hidden) {
      setOpen(false);
    }
  });
}

/* --------------------------------------------------------------------------
   Subtle Scroll Reveals
   -------------------------------------------------------------------------- */
function initReveals() {
  const items = Array.from(document.querySelectorAll('.reveal'));
  if (!items.length) return;

  if (REDUCED_MOTION.matches || !('IntersectionObserver' in window)) {
    items.forEach((el) => el.classList.add('is-visible'));
    return;
  }

  const obs = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          obs.unobserve(entry.target);
        }
      });
    },
    { rootMargin: '0px 0px -6% 0px', threshold: 0.04 }
  );
  items.forEach((el) => obs.observe(el));
}

/* --------------------------------------------------------------------------
   Ambient Fog Loop Video (offscreen-paused, disabled under reduced motion)
   -------------------------------------------------------------------------- */
function initAmbientVideo() {
  const video = document.getElementById('ambient-video');
  const section = document.getElementById('artwork');
  if (!video || !section || REDUCED_MOTION.matches) return;

  const obs = new IntersectionObserver(
    (entries) => {
      const visible = entries[0]?.isIntersecting;
      if (visible) {
        video.play().catch(() => {});
      } else {
        video.pause();
      }
    },
    { threshold: 0.05 }
  );
  obs.observe(section);
}

/* --------------------------------------------------------------------------
   Unified Accessible Lightbox (keyboard + focus trap + touch swipe)
   -------------------------------------------------------------------------- */
function initLightbox() {
  const box = document.getElementById('lightbox');
  const imgEl = document.getElementById('lightbox-img');
  const capEl = document.getElementById('lightbox-caption');
  const countEl = document.getElementById('lightbox-counter');
  const closeBtn = document.getElementById('lightbox-close');
  const prevBtn = document.getElementById('lightbox-prev');
  const nextBtn = document.getElementById('lightbox-next');
  const backdrop = box?.querySelector('[data-lightbox-close]');
  if (!box || !imgEl || !capEl || !countEl || !closeBtn || !prevBtn || !nextBtn) return;

  const triggers = Array.from(document.querySelectorAll('.lightbox-trigger'));
  const groups = new Map();
  triggers.forEach((btn) => {
    const g = btn.dataset.lightboxGroup || 'default';
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(btn);
  });

  let activeGroup = [];
  let activeIndex = 0;
  let lastFocused = null;
  let touchStartX = 0;
  let touchStartY = 0;

  const pad = (n) => String(n).padStart(2, '0');

  function renderCurrent() {
    const btn = activeGroup[activeIndex];
    if (!btn) return;
    const thumb = btn.querySelector('img');
    imgEl.src = btn.dataset.src || thumb?.src || '';
    imgEl.alt = thumb?.alt || '';
    capEl.textContent = btn.dataset.caption || '';
    countEl.textContent = `${pad(activeIndex + 1)} / ${pad(activeGroup.length)}`;
  }

  function open(groupName, index, opener) {
    activeGroup = groups.get(groupName) || [];
    if (!activeGroup.length) return;
    activeIndex = (index + activeGroup.length) % activeGroup.length;
    lastFocused = opener || document.activeElement;
    renderCurrent();
    box.hidden = false;
    box.classList.add('is-open');
    document.body.style.overflow = 'hidden';
    closeBtn.focus();
  }

  function close() {
    if (box.hidden) return;
    box.hidden = true;
    box.classList.remove('is-open');
    document.body.style.overflow = '';
    if (lastFocused && typeof lastFocused.focus === 'function') {
      lastFocused.focus();
    }
  }

  function step(delta) {
    if (!activeGroup.length) return;
    activeIndex = (activeIndex + delta + activeGroup.length) % activeGroup.length;
    renderCurrent();
  }

  triggers.forEach((btn) => {
    btn.addEventListener('click', () => {
      const g = btn.dataset.lightboxGroup || 'default';
      const list = groups.get(g) || [];
      open(g, list.indexOf(btn), btn);
    });
  });

  closeBtn.addEventListener('click', close);
  backdrop?.addEventListener('click', close);
  prevBtn.addEventListener('click', () => step(-1));
  nextBtn.addEventListener('click', () => step(1));

  // Keyboard navigation + focus trap inside modal
  const focusables = [closeBtn, prevBtn, nextBtn];
  document.addEventListener('keydown', (e) => {
    if (box.hidden) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      step(-1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      step(1);
    } else if (e.key === 'Tab') {
      const idx = focusables.indexOf(document.activeElement);
      if (e.shiftKey) {
        if (idx <= 0) {
          e.preventDefault();
          focusables[focusables.length - 1].focus();
        }
      } else if (idx === focusables.length - 1 || idx === -1) {
        e.preventDefault();
        focusables[0].focus();
      }
    }
  });

  // Touch swipe navigation on mobile
  box.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length !== 1) return;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    },
    { passive: true }
  );

  box.addEventListener(
    'touchend',
    (e) => {
      if (!e.changedTouches.length) return;
      const dx = e.changedTouches[0].clientX - touchStartX;
      const dy = e.changedTouches[0].clientY - touchStartY;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        step(dx < 0 ? 1 : -1);
      }
    },
    { passive: true }
  );
}

/* --------------------------------------------------------------------------
   Exhibition Ambient Soundscape Control & Video Auto-Ducking
   -------------------------------------------------------------------------- */
function initSoundPanel() {
  const toggle = document.getElementById('sound-toggle');
  const toggleText = document.getElementById('sound-toggle-text');
  const panel = document.getElementById('sound-panel');
  const closeBtn = document.getElementById('sound-close');
  const ambientBtn = document.getElementById('ambient-toggle');
  const ambientState = document.getElementById('ambient-state');
  const ambientStatus = document.getElementById('ambient-status');
  const mainVideo = document.querySelector('#artwork .video-frame video');
  if (!toggle || !panel || !closeBtn || !ambientBtn) return;

  function syncUI({ active, ducked }) {
    toggle.classList.toggle('is-playing', active && !ducked);
    if (toggleText) toggleText.textContent = active ? 'Sound · On' : 'Sound';
    ambientBtn.setAttribute('aria-pressed', String(active));
    if (ambientState) ambientState.textContent = active ? (ducked ? 'Paused' : 'On') : 'Off';
    if (ambientStatus) {
      ambientStatus.textContent = active
        ? ducked
          ? 'Paused while exhibition film plays'
          : 'Playing — soft mist & harmonic drone'
        : 'Click to resume ambient soundscape';
    }
  }

  mistAudio.onChange(syncUI);

  function setPanelOpen(open) {
    panel.hidden = !open;
    toggle.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
  }

  toggle.addEventListener('click', () => {
    const opening = panel.hidden;
    setPanelOpen(opening);
    // If visitor opens Sound directly before clicking elsewhere, start gently on open
    if (opening && !mistAudio.active && !mistAudio.userMuted) {
      mistAudio.start({ fromUserToggle: true });
    }
  });

  ambientBtn.addEventListener('click', () => {
    mistAudio.toggle();
  });

  closeBtn.addEventListener('click', () => {
    setPanelOpen(false);
    toggle.focus();
  });

  // Close drawer cleanly when clicking outside
  document.addEventListener('click', (e) => {
    if (panel.hidden) return;
    if (!panel.contains(e.target) && !toggle.contains(e.target)) {
      setPanelOpen(false);
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !panel.hidden) {
      setPanelOpen(false);
      toggle.focus();
    }
  });

  // Automatically duck ambient audio whenever the exhibition video plays
  if (mainVideo) {
    mainVideo.addEventListener('play', () => mistAudio.setVideoPlaying(true));
    mainVideo.addEventListener('pause', () => mistAudio.setVideoPlaying(false));
    mainVideo.addEventListener('ended', () => mistAudio.setVideoPlaying(false));
  }
}

initHeaderAndNav();
initMobileMenu();
initSoundPanel();
initReveals();
initAmbientVideo();
initLightbox();
