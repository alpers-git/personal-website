/* The triangle mesh behind the text, with its vertices drifting.

   js/main.js loads this only on a desktop that can afford it, and only once
   the page has loaded and the browser is idle (see the notes there). Until
   then, and on every other device, the mesh is the static tile
   images/mesh.svg. This reads that same file, draws the same mesh on a canvas
   fixed behind the page, and moves each vertex round a slow loop of a few
   pixels, easing in from the static mesh so the handover doesn't show.

   It does nothing whenever nothing would be seen, and gives up rather than
   cost a visitor anything:
   - it draws at most FPS frames a second, and stops while the page scrolls,
     while no text section is on screen, and whenever the visitor isn't
     looking at the page: another tab, a minimised window, or a window that
     has lost focus to another app. Stopped, it schedules nothing, so the
     canvas just holds its last frame and the GPU has nothing to do;
   - it times its own drawing, and if that averages over BUDGET_MS, or frames
     keep arriving late, it puts the static tile back and stays off for the
     rest of the visit (except under ?mesh=animate, the preview switch in
     js/main.js, which is for seeing it on any device however it runs);
   - it stops if the visitor turns on reduced motion while the page is open;
   - a button in the corner pauses and resumes it, remembered across visits.
     WCAG 2.2.2 asks for one when anything moves alongside text for more than
     five seconds.

   The canvas is fixed to the window, so the mesh holds still while the page
   scrolls over it, where the static tile scrolls with the page. Following the
   scroll would mean redrawing on every scroll frame, the moment the page can
   least spare the time. */

(function () {
  'use strict';

  const FPS = 20;             // the drift is under a pixel a frame even at this rate
  const BUDGET_MS = 4;        // average time a frame may take to draw
  const LATE_MS = 150;        // a frame this overdue means the page is struggling,
  const LATE_LIMIT = 8;       // and this many of them means stop
  const DRIFT = 0.12;         // how far a vertex wanders, as a share of its shortest edge
  const PERIOD = [9, 17];     // seconds per loop, shortest and longest
  const EASE_IN = 4;          // seconds to grow from the static mesh to full drift
  const SCROLL_REST = 200;    // ms of quiet after scrolling before drawing resumes
  const MAX_DPR = 1.5;        // the lines are faint; a sharper canvas isn't worth the memory
  const PAUSED_KEY = 'mesh-motion-paused';
  const PREVIEW = new URLSearchParams(window.location.search).get('mesh') === 'animate';

  const body = document.body;
  const found = /url\(["']?(.*?)["']?\)/.exec(getComputedStyle(body).backgroundImage);

  if (!found) {
    return;
  }

  fetch(found[1])
    .then(function (response) { return response.ok ? response.text() : Promise.reject(); })
    .then(function (svg) {
      const mesh = parse(svg);
      if (mesh) {
        start(mesh);
      }
    })
    .catch(function () { /* the static tile stays */ });

  /* Reads the tile tools/make-mesh.py writes: its size, its stroke colour, and
     one <path> of "Mx yLx y" edges per opacity step. An edge that crosses the
     tile's border is in the file twice, once from each side; here every edge is
     kept once, as two vertices inside the tile plus which neighbouring copy of
     the tile the second one is in, so drawing it once per copy draws it once. */
  function parse(svg) {
    const tile = Number((/width="(\d+)"/.exec(svg) || [])[1]);
    const stroke = (/stroke="(#[0-9a-fA-F]{3,8})"/.exec(svg) || [])[1];

    if (!tile || !stroke) {
      return null;
    }

    const ids = new Map();
    const vx = [];
    const vy = [];
    const seen = new Set();
    const layers = [];
    const pathRe = /<path stroke-opacity="([\d.]+)" d="([^"]+)"/g;
    const edgeRe = /M(-?\d+) (-?\d+)L(-?\d+) (-?\d+)/g;
    let path;
    let edge;

    function vertex(x, y) {
      const cx = ((x % tile) + tile) % tile;
      const cy = ((y % tile) + tile) % tile;
      const key = cx * 65536 + cy;
      let id = ids.get(key);
      if (id === undefined) {
        id = vx.length;
        ids.set(key, id);
        vx.push(cx);
        vy.push(cy);
      }
      return id;
    }

    while ((path = pathRe.exec(svg))) {
      const edges = [];
      edgeRe.lastIndex = 0;
      while ((edge = edgeRe.exec(path[2]))) {
        const x1 = Number(edge[1]), y1 = Number(edge[2]), x2 = Number(edge[3]), y2 = Number(edge[4]);
        let a = vertex(x1, y1);
        let b = vertex(x2, y2);
        let sx = Math.floor(x2 / tile) - Math.floor(x1 / tile);
        let sy = Math.floor(y2 / tile) - Math.floor(y1 / tile);
        if (a > b) {
          const swap = a; a = b; b = swap;
          sx = -sx;
          sy = -sy;
        }
        const key = a + ',' + b + ',' + sx + ',' + sy;
        if (a !== b && !seen.has(key)) {
          seen.add(key);
          edges.push(a, b, sx, sy);
        }
      }
      if (edges.length) {
        layers.push({ alpha: Number(path[1]), edges: edges });
      }
    }

    return layers.length ? { tile: tile, stroke: stroke, vx: vx, vy: vy, layers: layers } : null;
  }

  // A small seeded generator, so the drift is the same on every visit.
  function mulberry32(seed) {
    return function () {
      seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function start(mesh) {
    const T = mesh.tile;
    const n = mesh.vx.length;
    const layers = mesh.layers;
    const vx = mesh.vx;
    const vy = mesh.vy;

    // Each vertex wanders a share of its shortest edge, so small triangles move
    // little, large ones more, and none folds over.
    const shortest = new Float64Array(n).fill(Infinity);
    let reach = 0;
    layers.forEach(function (layer) {
      const e = layer.edges;
      for (let j = 0; j < e.length; j += 4) {
        const len = Math.hypot(e[j + 2] * T + vx[e[j + 1]] - vx[e[j]], e[j + 3] * T + vy[e[j + 1]] - vy[e[j]]);
        shortest[e[j]] = Math.min(shortest[e[j]], len);
        shortest[e[j + 1]] = Math.min(shortest[e[j + 1]], len);
        reach = Math.max(reach, len);
      }
    });

    const random = mulberry32(2026);
    const amp = new Float64Array(n);
    const fx = new Float64Array(n);
    const fy = new Float64Array(n);
    const gx = new Float64Array(n);
    const gy = new Float64Array(n);
    const px = new Float64Array(n);
    const py = new Float64Array(n);
    let widest = 0;
    for (let i = 0; i < n; i++) {
      amp[i] = isFinite(shortest[i]) ? DRIFT * shortest[i] : 0;
      fx[i] = 2 * Math.PI / (PERIOD[0] + random() * (PERIOD[1] - PERIOD[0]));
      fy[i] = 2 * Math.PI / (PERIOD[0] + random() * (PERIOD[1] - PERIOD[0]));
      gx[i] = random() * 2 * Math.PI;
      gy[i] = random() * 2 * Math.PI;
      widest = Math.max(widest, amp[i]);
    }
    // How far past its tile an edge can reach, for choosing which copies to draw.
    reach += 2 * widest;

    let canvas = null;
    let ctx = null;
    let width = 0;
    let height = 0;
    let ox = 0;
    let oy = 0;
    let clock = 0;          // seconds of motion so far; stands still while stopped
    let last = 0;
    let frame = 0;
    let timer = 0;
    let running = false;
    let cost = 0;
    let frames = 0;
    let late = 0;
    let scrolling = false;
    let scrollTimer = 0;
    let inView = false;
    let focused = document.hasFocus();
    let paused = false;
    let observer = null;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

    try {
      paused = localStorage.getItem(PAUSED_KEY) === '1';
    } catch (e) { /* storage blocked: start unpaused */ }

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      // Scaled to the rounded pixel size, not by dpr itself: at an odd window
      // width and dpr 1.5 the canvas is 2138 pixels for 1425 * 1.5 = 2137.5, and
      // scaling by dpr would leave its last column outside everything drawn.
      ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
      ctx.strokeStyle = mesh.stroke;
      ctx.lineWidth = 1;
    }

    function draw() {
      const began = performance.now();
      const t = Math.min(1, clock / EASE_IN);
      const k = t * t * (3 - 2 * t);

      for (let i = 0; i < n; i++) {
        px[i] = vx[i] + k * amp[i] * Math.sin(fx[i] * clock + gx[i]);
        py[i] = vy[i] + k * amp[i] * Math.sin(fy[i] * clock + gy[i]);
      }

      // Cleared in the canvas's own pixels, every one of them. A column the
      // clear misses keeps each frame's lines on top of the last, and the
      // faint mesh builds up there into solid streaks.
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.restore();

      const tx0 = Math.floor((-reach - ox) / T) - 1;
      const tx1 = Math.floor((width + reach - ox) / T);
      const ty0 = Math.floor((-reach - oy) / T) - 1;
      const ty1 = Math.floor((height + reach - oy) / T);

      layers.forEach(function (layer) {
        const e = layer.edges;
        ctx.globalAlpha = layer.alpha;
        ctx.beginPath();
        for (let ty = ty0; ty <= ty1; ty++) {
          for (let tx = tx0; tx <= tx1; tx++) {
            const X = ox + tx * T;
            const Y = oy + ty * T;
            for (let j = 0; j < e.length; j += 4) {
              ctx.moveTo(X + px[e[j]], Y + py[e[j]]);
              ctx.lineTo(X + e[j + 2] * T + px[e[j + 1]], Y + e[j + 3] * T + py[e[j + 1]]);
            }
          }
        }
        ctx.stroke();
      });

      return performance.now() - began;
    }

    // The wait between frames is a timer, and only its end asks for an animation
    // frame: asking on every screen refresh and skipping most of them would
    // still have the browser run a frame each time, three times as often.
    function tick(now) {
      if (!PREVIEW && last && now - last > LATE_MS && ++late >= LATE_LIMIT) {
        giveUp();
        return;
      }

      clock += last ? Math.min(now - last, 100) / 1000 : 0;
      last = now;

      const ms = draw();
      frames += 1;
      cost = frames === 1 ? ms : cost * 0.9 + ms * 0.1;
      if (!PREVIEW && frames > 30 && cost > BUDGET_MS) {
        giveUp();
        return;
      }

      timer = window.setTimeout(function () {
        frame = window.requestAnimationFrame(tick);
      }, 1000 / FPS - 8);
    }

    function setRunning(on) {
      if (on === running) {
        return;
      }
      running = on;
      window.clearTimeout(timer);
      window.cancelAnimationFrame(frame);
      if (on) {
        last = 0;
        frame = window.requestAnimationFrame(tick);
      }
    }

    function update() {
      setRunning(Boolean(canvas) && !paused && !scrolling && !document.hidden && focused && inView && !reduce.matches);
    }

    // Swaps the static tile for the canvas. The first frame is drawn with no
    // drift and lined up with where the tile sits on screen, before the tile is
    // removed, so the swap itself is invisible.
    function goLive() {
      canvas = document.createElement('canvas');
      canvas.className = 'mesh-canvas';
      canvas.setAttribute('aria-hidden', 'true');
      body.insertBefore(canvas, body.firstChild);
      ctx = canvas.getContext('2d');
      resize();
      ox = -window.scrollX;
      oy = -(window.scrollY % T);
      draw();
      body.classList.add('mesh-live');

      // The mesh only shows on the page's own background, which is what the
      // text sections sit on; with none of them on screen there is nothing to draw.
      const visible = new Set();
      observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            visible.add(entry.target);
          } else {
            visible.delete(entry.target);
          }
        });
        inView = visible.size > 0;
        update();
      });
      document.querySelectorAll('.page-section').forEach(function (section) {
        observer.observe(section);
      });
    }

    // Slow frames: back to the static tile, which lines up with the page again,
    // and no further tries until the next visit (js/main.js reads the flag).
    function giveUp() {
      setRunning(false);
      try {
        sessionStorage.setItem('mesh-motion', 'off');
      } catch (e) { /* storage blocked */ }
      if (observer) {
        observer.disconnect();
      }
      if (canvas) {
        canvas.remove();
        canvas = null;
      }
      body.classList.remove('mesh-live');
      button.remove();
    }

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'mesh-toggle';

    function label() {
      const text = paused ? 'Play the background animation' : 'Pause the background animation';
      button.setAttribute('aria-label', text);
      button.title = text;
      button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="' +
        (paused ? 'M8 5.5v13l10.5-6.5z' : 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z') + '" /></svg>';
    }

    button.addEventListener('click', function () {
      paused = !paused;
      try {
        if (paused) {
          localStorage.setItem(PAUSED_KEY, '1');
        } else {
          localStorage.removeItem(PAUSED_KEY);
        }
      } catch (e) { /* storage blocked: the choice lasts this page only */ }
      if (!paused && !canvas) {
        goLive();
      }
      label();
      update();
    });

    label();
    body.appendChild(button);

    window.addEventListener('scroll', function () {
      if (!scrolling) {
        scrolling = true;
        update();
      }
      window.clearTimeout(scrollTimer);
      scrollTimer = window.setTimeout(function () {
        scrolling = false;
        update();
      }, SCROLL_REST);
    }, { passive: true });

    // A resized canvas comes back blank, so it is redrawn once, still. The redraw
    // waits for an animation frame, which browsers don't run in a hidden tab or
    // a minimised window, so it happens when the page is next on screen.
    let resizeQueued = false;
    window.addEventListener('resize', function () {
      if (canvas && !resizeQueued) {
        resizeQueued = true;
        window.requestAnimationFrame(function () {
          resizeQueued = false;
          if (canvas) {
            resize();
            draw();
          }
        });
      }
    });

    // Another tab or a minimised window hides the page; clicking into another
    // app, or anywhere outside the page, takes focus from the window.
    document.addEventListener('visibilitychange', update);
    window.addEventListener('blur', function () {
      focused = false;
      update();
    });
    window.addEventListener('focus', function () {
      focused = true;
      update();
    });
    reduce.addEventListener('change', update);

    // A visitor who paused it last time keeps the static tile until they press play.
    if (!paused) {
      goLive();
    }
  }
})();
