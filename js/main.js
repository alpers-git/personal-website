/* Shared behaviour for every page: nav, smooth scrolling and hover previews. */

document.addEventListener('DOMContentLoaded', function () {
  const burger = document.querySelector('.nav-burger');

  function setBurgerState(open) {
    if (burger) {
      burger.classList.toggle('is-active', open);
      burger.setAttribute('aria-expanded', open ? 'true' : 'false');
    }
  }

  // Drawer opens from the right so it lines up with the button, which sits at
  // the right end of the bar and stays above the panel once it is open.
  const sidenavs = M.Sidenav.init(document.querySelectorAll('.sidenav'), {
    edge: 'right',
    inDuration: 320,
    outDuration: 240,
    onOpenStart: function (el) {
      el.classList.add('is-open');
      setBurgerState(true);
    },
    onCloseStart: function () {
      setBurgerState(false);
    },
    onCloseEnd: function (el) {
      // Removed only once the panel is gone, so the entries stay visible
      // while it slides out instead of blinking away first.
      el.classList.remove('is-open');
    }
  });

  // Materialize's own trigger handler only ever opens. Intercept in the
  // capture phase so a second tap on the X closes instead of doing nothing.
  if (burger && sidenavs.length > 0) {
    burger.addEventListener('click', function (event) {
      if (sidenavs[0].isOpen) {
        event.preventDefault();
        event.stopPropagation();
        sidenavs[0].close();
      }
    }, true);
  }

  M.Parallax.init(document.querySelectorAll('.parallax'), {});
  document.querySelectorAll('.parallax[data-focus]').forEach(frameParallax);

  document.body.classList.add('page_loaded');
});

/* --------------------------------------------------------------------------
   Parallax framing (data-focus).

   Materialize slides a banner's picture through it as the page scrolls: the
   bottom of the picture shows while the banner comes in at the foot of the
   window, the top while it leaves at the head. A banner already on screen
   when the page opens - the About banner - starts part-way along, so what it
   shows at first depends on the window's shape: on a wide window the picture
   is far taller than the banner, and that first strip stopped above the
   teapots.

   data-focus="x y" names a point in the picture, as fractions of its width
   and height. The picture is moved up by a fixed amount so that the point
   sits in the middle of the banner's visible part (below the nav) while the
   page is at the top, and across it is centred as far as the crop allows.
   The move goes in the CSS translate property, which adds to the transform
   Materialize animates instead of replacing it, so the parallax slides
   exactly as far as before. It is capped so that the picture still covers
   the banner for the rest of the scroll.
   -------------------------------------------------------------------------- */

function frameParallax(wrapper) {
  const img = wrapper.querySelector('img');
  const banner = wrapper.parentNode;
  const focus = wrapper.getAttribute('data-focus').split(/\s+/).map(Number);
  // From the width/height attributes, so it is known before the image loads.
  const ratio = img.getAttribute('width') / img.getAttribute('height');

  function update() {
    const bannerH = banner.offsetHeight;
    const boxW = img.offsetWidth;
    const boxH = img.offsetHeight;
    // The picture as object-fit: cover draws it, centred in the box.
    const drawnW = Math.max(boxW, boxH * ratio);
    const drawnH = drawnW / ratio;
    const across = Math.min(0, Math.max(boxW - drawnW, boxW / 2 - focus[0] * drawnW));
    const pointY = (boxH - drawnH) / 2 + focus[1] * drawnH;

    // Materialize pins the box to the banner's foot and moves it down by
    // progress x travel, progress running from 0 (banner entering at the
    // bottom of the window) to 1 (leaving at the top). Where it stands with
    // the page scrolled to the top:
    const travel = boxH - bannerH;
    const top = banner.getBoundingClientRect().top + window.scrollY;
    const progress = (window.innerHeight - top) / (bannerH + window.innerHeight);
    // The banner's top padding is the strip the fixed nav covers.
    const target = (parseFloat(getComputedStyle(banner).paddingTop) + bannerH) / 2;
    const shift = bannerH - boxH + progress * travel + pointY - target;
    // Never down, or the banner's head would open a gap at the end of the
    // scroll; never further up than the progress already made keeps covered.
    const up = Math.min(Math.max(shift, 0), Math.max(progress, 0) * travel);

    img.style.objectPosition = across + 'px 50%';
    img.style.translate = '0 ' + (-up) + 'px';
  }

  update();
  window.addEventListener('resize', update);
  // The banner is as tall as its text, which reflows when the web fonts land.
  if ('ResizeObserver' in window) {
    new ResizeObserver(update).observe(banner);
  }
}

/* --------------------------------------------------------------------------
   Tap feedback for the amber nav controls.

   These sit at their accent colour at rest and must return to it afterwards, so
   a press cannot be expressed with :active (gone the moment you lift) or with a
   sticky state class (never returns). Instead the press adds .is-pressed and a
   timer removes it, giving a brief flash that always settles back to amber.
   -------------------------------------------------------------------------- */

(function () {
  const FLASH_MS = 320;
  const SELECTOR = '.nav-burger, .cornerName, .nav-social, .nav-fx-icon, .nav-social-toggle';

  document.querySelectorAll(SELECTOR).forEach(function (el) {
    let timer = null;

    // pointerdown so touch and mouse both flash immediately on contact.
    el.addEventListener('pointerdown', function () {
      el.classList.add('is-pressed');
      window.clearTimeout(timer);
      timer = window.setTimeout(function () {
        el.classList.remove('is-pressed');
      }, FLASH_MS);
    });
  });
})();

/* --------------------------------------------------------------------------
   Social strip reveal (mobile widths only; above 992px CSS keeps it open).
   -------------------------------------------------------------------------- */

(function () {
  const toggle = document.querySelector('.nav-social-toggle');
  const strip = document.getElementById('nav-socials');

  if (!toggle || !strip) {
    return;
  }

  function setOpen(open) {
    strip.classList.toggle('is-open', open);
    toggle.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    toggle.setAttribute('aria-label', open ? 'Hide social links' : 'Show social links');
  }

  toggle.addEventListener('click', function (event) {
    event.preventDefault();
    setOpen(!strip.classList.contains('is-open'));
  });

  // Collapse again when attention moves elsewhere.
  document.addEventListener('click', function (event) {
    if (!strip.contains(event.target) && !toggle.contains(event.target)) {
      setOpen(false);
    }
  });

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') {
      setOpen(false);
    }
  });
})();

/* --------------------------------------------------------------------------
   Smooth scrolling for in-page anchors.
   `#` and `#!` are placeholders (menu trigger, dead links) and must be skipped
   or querySelector throws on the invalid selector.
   -------------------------------------------------------------------------- */

document.addEventListener('click', function (event) {
  const link = event.target.closest('a[href^="#"]');

  if (!link) {
    return;
  }

  const href = link.getAttribute('href');

  if (href === '#' || href === '#!' || href.length < 2) {
    return;
  }

  const target = document.getElementById(href.slice(1));

  if (!target) {
    return;
  }

  event.preventDefault();
  target.scrollIntoView({ behavior: 'smooth' });
});

/* --------------------------------------------------------------------------
   Highlight the nav entry for whichever section is on screen.
   -------------------------------------------------------------------------- */

(function () {
  const sections = Array.prototype.slice.call(document.querySelectorAll('.anchor[id]'));

  if (sections.length === 0) {
    return;
  }

  const tabs = {
    about: document.getElementById('about-tab'),
    research: document.getElementById('research-tab'),
    'contact-footer': document.getElementById('contact-tab')
  };

  let activeId = null;
  let queued = false;

  function activate(id) {
    if (id === activeId) {
      return;
    }

    activeId = id;

    Object.keys(tabs).forEach(function (key) {
      if (tabs[key]) {
        tabs[key].classList.toggle('active', key === id);
      }
    });

    if (window.history.replaceState) {
      window.history.replaceState(null, '', '#' + id);
    }
  }

  function documentTop(element) {
    return element.getBoundingClientRect().top + window.scrollY;
  }

  function update() {
    queued = false;

    // The last section is the footer, which is too short to ever reach the
    // middle of the viewport — so bottom-of-page always means "contact".
    const atBottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;

    if (atBottom) {
      activate(sections[sections.length - 1].id);
      return;
    }

    const line = window.scrollY + window.innerHeight * 0.4;
    let current = sections[0];

    sections.forEach(function (section) {
      if (documentTop(section) <= line) {
        current = section;
      }
    });

    activate(current.id);
  }

  function requestUpdate() {
    if (!queued) {
      queued = true;
      window.requestAnimationFrame(update);
    }
  }

  window.addEventListener('scroll', requestUpdate, { passive: true });
  window.addEventListener('resize', requestUpdate);
  window.addEventListener('load', requestUpdate);
  update();
})();

/* --------------------------------------------------------------------------
   Hover/focus image preview for project titles and inline terms.

   data-image names the original figure; the panel shows the web-sized copy
   that tools/optimize-images.py writes for it, and falls back to the original
   for a preview added since the script last ran.
   -------------------------------------------------------------------------- */

(function () {
  const triggers = document.querySelectorAll('[data-image]');

  if (triggers.length === 0) {
    return;
  }

  const panel = document.createElement('div');
  const image = document.createElement('img');
  const OFFSET = 18;
  const MARGIN = 12;

  panel.id = 'project-panel';
  panel.appendChild(image);
  document.body.appendChild(panel);

  /* images/teasers/curli.png -> images/thumbs/teasers/curli.webp, the same
     mapping as thumbFor in js/publications.js. */
  function thumbFor(src) {
    return 'images/thumbs/' + src.replace(/^images\//, '').replace(/\.[^./]+$/, '.webp');
  }

  /* data-full is the convention js/publications.js uses for its cards: it is
     cleared before the retry, so an original that is also missing cannot loop.
     On a page that loads publications.js its document-level listener may do
     this first, in which case this one finds data-full gone and stands down. */
  image.addEventListener('error', function () {
    const full = image.dataset.full;

    if (full) {
      delete image.dataset.full;
      image.setAttribute('src', full);
    }
  });

  function position(pageX, pageY) {
    const viewportWidth = document.documentElement.clientWidth;
    const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
    const minLeft = window.scrollX + MARGIN;
    const minTop = window.scrollY + MARGIN;
    const maxLeft = window.scrollX + viewportWidth - panel.offsetWidth - MARGIN;
    const maxTop = window.scrollY + viewportHeight - panel.offsetHeight - MARGIN;

    panel.style.left = Math.max(minLeft, Math.min(pageX + OFFSET, maxLeft)) + 'px';
    panel.style.top = Math.max(minTop, Math.min(pageY + OFFSET, maxTop)) + 'px';
  }

  function show(trigger, pageX, pageY) {
    const full = trigger.getAttribute('data-image');

    image.dataset.full = full;
    image.setAttribute('src', thumbFor(full));
    image.setAttribute('alt', trigger.textContent.trim());
    panel.style.setProperty('--preview-width', (trigger.getAttribute('data-preview-width') || '200') + 'px');
    panel.style.display = 'block';
    position(pageX, pageY);
  }

  function hide() {
    panel.style.display = 'none';
    image.removeAttribute('src');
  }

  triggers.forEach(function (trigger) {
    trigger.addEventListener('mouseenter', function (event) {
      show(trigger, event.pageX, event.pageY);
    });

    trigger.addEventListener('mousemove', function (event) {
      position(event.pageX, event.pageY);
    });

    trigger.addEventListener('mouseleave', hide);

    trigger.addEventListener('focus', function () {
      const rect = trigger.getBoundingClientRect();
      show(trigger, window.scrollX + rect.right, window.scrollY + rect.bottom);
    });

    trigger.addEventListener('blur', hide);
  });
})();

/* --------------------------------------------------------------------------
   Drifting mesh: loads js/mesh-motion.js where it costs nothing.

   Every visitor first gets the static triangle mesh (body.mesh-bg, a CSS
   background). On a desktop the vertices may then start to drift, but the
   script that moves them is fetched only after the page has loaded and the
   browser is idle, and only on a device with a mouse, at least four cores and
   (where the browser says) 4 GB of memory, on a connection better than 2G with
   no data saver, for a visitor who has not asked for reduced motion or more
   contrast. Phones and tablets never download it. If it gave up earlier in
   this visit because frames ran slow, it is not tried again until the next.

   Adding ?mesh=animate to the address skips the device and connection checks,
   to preview it on a phone. Reduced motion and more contrast still win: they
   are the visitor's own settings.
   -------------------------------------------------------------------------- */

(function () {
  if (!document.body.classList.contains('mesh-bg')) {
    return;
  }

  function matches(query) {
    return window.matchMedia(query).matches;
  }

  if (matches('(prefers-reduced-motion: reduce)') || matches('(prefers-contrast: more)')) {
    return;
  }

  const forced = new URLSearchParams(window.location.search).get('mesh') === 'animate';
  const connection = navigator.connection || {};
  let gaveUp = false;
  try {
    gaveUp = window.sessionStorage.getItem('mesh-motion') === 'off';
  } catch (e) { /* storage blocked */ }

  if (!forced && (gaveUp ||
      !matches('(hover: hover) and (pointer: fine)') ||
      connection.saveData ||
      /2g/.test(connection.effectiveType || '') ||
      (navigator.hardwareConcurrency || 4) < 4 ||
      (navigator.deviceMemory || 4) < 4)) {
    return;
  }

  function load() {
    const script = document.createElement('script');
    script.src = 'js/mesh-motion.js';
    script.async = true;
    document.head.appendChild(script);
  }

  function whenIdle() {
    if ('requestIdleCallback' in window) {
      window.requestIdleCallback(load, { timeout: 4000 });
    } else {
      window.setTimeout(load, 1500);
    }
  }

  if (document.readyState === 'complete') {
    whenIdle();
  } else {
    window.addEventListener('load', whenIdle, { once: true });
  }
})();
