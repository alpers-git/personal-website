/**
 * Renders every publication view on the site from js/publications-data.js.
 *
 *   <div data-publications="all">     full list, grouped by year
 *   <div data-publications="recent">  the RECENT_PUBLICATION_COUNT newest
 *
 * A single BibTeX dialog is created once and refilled on demand, so papers
 * no longer need hand-numbered #modalN / #paperN pairs.
 */
(function () {
  'use strict';

  /* Inline SVG, so the icons draw with the page instead of popping in after a
     script has fetched them. All from one set (Material Design Icons, plus the
     Academicons arXiv mark) so they share a baseline and a single size, which
     .pub-action svg in css/style.css sets.

     `pdf` spells out PDF inside a document outline, so it reads as "this is a
     PDF" at 1rem far better than Material's `picture_as_pdf`, whose lettering
     blurs at small sizes. */
  const ICONS = {
    // mdi:arrow-right
    arrow: { viewBox: '0 0 24 24', path: 'M4 11v2h12l-5.5 5.5l1.42 1.42L19.84 12l-7.92-7.92L10.5 5.5L16 11z' },
    // mdi:file-pdf-box
    pdf: { viewBox: '0 0 24 24', path: 'M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2m-9.5 8.5c0 .8-.7 1.5-1.5 1.5H7v2H5.5V9H8c.8 0 1.5.7 1.5 1.5zm5 2c0 .8-.7 1.5-1.5 1.5h-2.5V9H13c.8 0 1.5.7 1.5 1.5zm4-3H17v1h1.5V13H17v2h-1.5V9h3zm-6.5 0h1v3h-1zm-5 0h1v1H7z' },
    // mdi:format-quote-close
    bibtex: { viewBox: '0 0 24 24', path: 'M14 17h3l2-4V7h-6v6h3M6 17h3l2-4V7H5v6h3z' },
    // mdi:github
    code: { viewBox: '0 0 24 24', path: 'M12 2A10 10 0 0 0 2 12c0 4.42 2.87 8.17 6.84 9.5c.5.08.66-.23.66-.5v-1.69c-2.77.6-3.36-1.34-3.36-1.34c-.46-1.16-1.11-1.47-1.11-1.47c-.91-.62.07-.6.07-.6c1 .07 1.53 1.03 1.53 1.03c.87 1.52 2.34 1.07 2.91.83c.09-.65.35-1.09.63-1.34c-2.22-.25-4.55-1.11-4.55-4.92c0-1.11.38-2 1.03-2.71c-.1-.25-.45-1.29.1-2.64c0 0 .84-.27 2.75 1.02c.79-.22 1.65-.33 2.5-.33s1.71.11 2.5.33c1.91-1.29 2.75-1.02 2.75-1.02c.55 1.35.2 2.39.1 2.64c.65.71 1.03 1.6 1.03 2.71c0 3.82-2.34 4.66-4.57 4.91c.36.31.69.92.69 1.85V21c0 .27.16.59.67.5C19.14 20.16 22 16.42 22 12A10 10 0 0 0 12 2' },
    // mdi:file-document-outline
    supplemental: { viewBox: '0 0 24 24', path: 'M6 2a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6zm0 2h7v5h5v11H6zm2 8v2h8v-2zm0 4v2h5v-2z' },
    // mdi:link-variant
    doi: { viewBox: '0 0 24 24', path: 'M10.59 13.41c.41.39.41 1.03 0 1.42c-.39.39-1.03.39-1.42 0a5.003 5.003 0 0 1 0-7.07l3.54-3.54a5.003 5.003 0 0 1 7.07 0a5.003 5.003 0 0 1 0 7.07l-1.49 1.49c.01-.82-.12-1.64-.4-2.42l.47-.48a2.98 2.98 0 0 0 0-4.24a2.98 2.98 0 0 0-4.24 0l-3.53 3.53a2.98 2.98 0 0 0 0 4.24m2.82-4.24c.39-.39 1.03-.39 1.42 0a5.003 5.003 0 0 1 0 7.07l-3.54 3.54a5.003 5.003 0 0 1-7.07 0a5.003 5.003 0 0 1 0-7.07l1.49-1.49c-.01.82.12 1.64.4 2.43l-.47.47a2.98 2.98 0 0 0 0 4.24a2.98 2.98 0 0 0 4.24 0l3.53-3.53a2.98 2.98 0 0 0 0-4.24a.973.973 0 0 1 0-1.42' },
    // academicons:arxiv
    arxiv: { viewBox: '0 0 448 512', path: 'M62.258 8.006a22.22 22.22 0 0 0-20.929 13.448c-3.404 8.169-.96 13.898 6.506 24.59c10.935 16.09 122.178 149.673 122.178 149.673l-24.619 23.038c-20.74 20.735-21.632 48.566-2.34 67.852l28.663 27.3l-79.976 98.235c-6.21 6.614-10.053 18.221-6.585 26.552a22.7 22.7 0 0 0 21.21 14.06a20.23 20.23 0 0 0 15.249-7.536l95.122-88.437L363.33 496.39a27.14 27.14 0 0 0 18.418 7.61a25.3 25.3 0 0 0 7.335-1.108a27.66 27.66 0 0 0 18.4-18.99a25.6 25.6 0 0 0-6.481-23.69L272.219 305.195l23.062-21.443c17.198-15.504 17.29-42.455.197-58.076l-25.257-24.228L357.417 98.46l.115-.133l.103-.14c7.793-10.123 11.52-17.92 7.502-27.806a36.17 36.17 0 0 0-23.647-18.37a24 24 0 0 0-3.166-.212l-.006.018a28.52 28.52 0 0 0-18.252 8.123l-.203.166l-.19.173L218.6 151.925L79.261 18.253S70.995 8.213 62.258 8.006m276.06 51.214q1.115.004 2.22.148a29.3 29.3 0 0 1 17.719 13.81c2.246 5.523 1.554 10.01-6.506 20.484L264.861 196.3l-40.882-39.22l100.68-91.304a21.77 21.77 0 0 1 13.66-6.536zM175.077 201.127L395.19 464.872c4.32 5.408 7.02 10.818 5.18 16.914a20.25 20.25 0 0 1-13.463 14.037a17.6 17.6 0 0 1-5.17.784a19.8 19.8 0 0 1-13.293-5.56l-220.15-209.694c-17.317-17.316-14.698-40.33 2.158-57.186z' },
    // mdi:web
    project: { viewBox: '0 0 24 24', path: 'M16.36 14c.08-.66.14-1.32.14-2s-.06-1.34-.14-2h3.38c.16.64.26 1.31.26 2s-.1 1.36-.26 2m-5.15 5.56c.6-1.11 1.06-2.31 1.38-3.56h2.95a8.03 8.03 0 0 1-4.33 3.56M14.34 14H9.66c-.1-.66-.16-1.32-.16-2s.06-1.35.16-2h4.68c.09.65.16 1.32.16 2s-.07 1.34-.16 2M12 19.96c-.83-1.2-1.5-2.53-1.91-3.96h3.82c-.41 1.43-1.08 2.76-1.91 3.96M8 8H5.08A7.92 7.92 0 0 1 9.4 4.44C8.8 5.55 8.35 6.75 8 8m-2.92 8H8c.35 1.25.8 2.45 1.4 3.56A8 8 0 0 1 5.08 16m-.82-2C4.1 13.36 4 12.69 4 12s.1-1.36.26-2h3.38c-.08.66-.14 1.32-.14 2s.06 1.34.14 2M12 4.03c.83 1.2 1.5 2.54 1.91 3.97h-3.82c.41-1.43 1.08-2.77 1.91-3.97M18.92 8h-2.95a15.7 15.7 0 0 0-1.38-3.56c1.84.63 3.37 1.9 4.33 3.56M12 2C6.47 2 2 6.5 2 12a10 10 0 0 0 10 10a10 10 0 0 0 10-10A10 10 0 0 0 12 2' },
    // mdi:content-copy
    copy: { viewBox: '0 0 24 24', path: 'M19 21H8V7h11m0-2H8a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2m-3-4H4a2 2 0 0 0-2 2v14h2V3h12z' }
  };

  const LABELS = {
    pdf: "Author's version (PDF)",
    supplemental: 'Supplemental material (PDF)',
    doi: 'Publisher page',
    arxiv: 'arXiv page',
    project: 'Project page',
    code: 'Source code'
  };

  const SHORT_LABELS = {
    pdf: 'PDF',
    supplemental: 'Supplemental',
    doi: 'DOI',
    arxiv: 'arXiv',
    project: 'Project',
    code: 'Code'
  };

  /* 1em tall and as wide as the artwork's aspect ratio, as the Iconify markup
     these replaced was; the CSS sizes them in practice. */
  function icon(kind, className) {
    const glyph = ICONS[kind];
    const box = glyph.viewBox.split(' ');
    const width = Math.round(box[2] / box[3] * 100) / 100;

    return '<svg class="' + (className || 'pub-action__icon') + '" width="' + width + 'em" height="1em" viewBox="' +
      glyph.viewBox + '" aria-hidden="true" focusable="false"><path fill="currentColor" d="' + glyph.path + '"/></svg>';
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderAuthors(authors) {
    return authors
      .map(function (name) {
        const safe = escapeHtml(name);
        return name === ME ? '<b>' + safe + '</b>' : safe;
      })
      .join(', ');
  }

  /* images/mdwt/t1.png -> images/thumbs/mdwt/t1.webp
     The publications data names the original figure, which is what the archive
     wants; a card is 11rem tall (9rem compact) and wants the web-sized copy that
     tools/optimize-images.py writes alongside it. Deriving the path here keeps
     the data file free of build artefacts and needs no manifest. */
  function thumbFor(src) {
    return 'images/thumbs/' + src.replace(/^images\//, '').replace(/\.[^./]+$/, '.webp');
  }

  function renderTeasers(pub) {
    if (!pub.teasers || pub.teasers.length === 0) {
      return '';
    }

    const images = pub.teasers
      .map(function (src, index) {
        // The first teaser carries the page's visual weight on narrow screens;
        // the rest are supporting detail and collapse away there.
        const modifier = index === 0 ? '' : ' pub-teaser--secondary';
        // data-full is the fallback for a paper added since the last run of
        // tools/optimize-images.py, which therefore has no thumbnail yet.
        return '<img class="pub-teaser' + modifier + '" loading="lazy" decoding="async" src="' +
          escapeHtml(thumbFor(src)) + '" data-full="' + escapeHtml(src) +
          '" alt="Teaser figure from &quot;' + escapeHtml(pub.title) + '&quot;">';
      })
      .join('');

    // The inner wrapper lets the compact layout take the row out of flow so the
    // images can be measured against the text column — see css/style.css.
    return '<div class="pub-card__media"><div class="pub-card__media-inner">' +
      images + '</div></div>';
  }

  function renderAction(kind, href, pub) {
    return '<a class="pub-action" href="' + escapeHtml(href) + '" target="_blank" rel="noopener noreferrer" ' +
      'title="' + LABELS[kind] + '" aria-label="' + LABELS[kind] + ' for ' + escapeHtml(pub.title) + '">' +
      icon(kind) +
      '<span class="pub-action__label">' + SHORT_LABELS[kind] + '</span></a>';
  }

  function renderActions(pub) {
    const links = pub.links || {};
    const parts = [];

    if (links.pdf) {
      parts.push(renderAction('pdf', links.pdf, pub));
    }

    parts.push(
      '<button type="button" class="pub-action pub-action--bibtex" data-bibtex-for="' + escapeHtml(pub.id) + '" ' +
      'aria-label="Show BibTeX citation for ' + escapeHtml(pub.title) + '">' +
      icon('bibtex') +
      '<span class="pub-action__label">BibTeX</span></button>'
    );

    ['code', 'supplemental', 'arxiv', 'doi', 'project'].forEach(function (kind) {
      if (links[kind]) {
        parts.push(renderAction(kind, links[kind], pub));
      }
    });

    return '<div class="pub-card__actions">' + parts.join('') + '</div>';
  }

  /* The year gets its own slot on the venue line, so a venue that already spells
     it out ("EuroVis 2024", "2023 IEEE Visualization Conference (VIS)") would
     print it twice. Strip it there and let the slot carry it, so every card
     states the year in the same place regardless of how the venue is written. */
  function venueWithoutYear(pub) {
    const year = String(pub.year);

    return pub.venue
      .replace(new RegExp('^' + year + '\\s+'), '')
      .replace(new RegExp('[,\\s]+' + year + '(?![0-9])'), ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  /* IEEE lets authors post the accepted manuscript of a paper it published on
     their own site, provided the posted copy carries IEEE's copyright notice
     and the DOI of the published version. The DOI button covers the second;
     this prints the first, word for word from IEEE's posting policy, under the
     buttons of every card whose data names IEEE as the copyright holder. */
  function renderCopyright(pub) {
    if (!pub.copyright || pub.copyright.holder !== 'IEEE') {
      return '';
    }

    return '<small class="pub-card__notice">\u00A9 ' + escapeHtml(pub.copyright.year) + ' IEEE. ' +
      'Personal use of this material is permitted. Permission from IEEE must be obtained for all other uses, ' +
      'in any current or future media, including reprinting/republishing this material for advertising or ' +
      'promotional purposes, creating new collective works, for resale or redistribution to servers or lists, ' +
      'or reuse of any copyrighted component of this work in other works.</small>';
  }

  function renderCard(pub, variant) {
    const note = pub.note ? ' <span class="pub-card__note">(' + escapeHtml(pub.note) + ')</span>' : '';
    const modifier = variant === 'compact' ? ' pub-card--compact' : '';

    return '<article class="pub-card' + modifier + '" id="pub-' + escapeHtml(pub.id) + '">' +
      renderTeasers(pub) +
      '<div class="pub-card__body">' +
        '<h3 class="pub-card__title">' + escapeHtml(pub.title) + '</h3>' +
        '<p class="pub-card__venue"><em>' + escapeHtml(venueWithoutYear(pub)) + '</em>' + note +
          '<span class="pub-card__year">' + pub.year + '</span></p>' +
        '<p class="pub-card__authors">' + renderAuthors(pub.authors) + '</p>' +
      '</div>' +
      renderActions(pub) +
      renderCopyright(pub) +
    '</article>';
  }

  function byYearDescending(a, b) {
    return b.year - a.year;
  }

  function groupByYear(publications) {
    const years = [];
    const buckets = {};

    publications.forEach(function (pub) {
      if (!buckets[pub.year]) {
        buckets[pub.year] = [];
        years.push(pub.year);
      }
      buckets[pub.year].push(pub);
    });

    return years.sort(function (a, b) { return b - a; }).map(function (year) {
      return { year: year, items: buckets[year] };
    });
  }

  function renderFullList(container, publications) {
    container.innerHTML = groupByYear(publications)
      .map(function (group) {
        return '<section class="pub-year" id="year-' + group.year + '">' +
          '<h2 class="pub-year__heading">' + group.year + '</h2>' +
          group.items.map(function (pub) { return renderCard(pub, 'full'); }).join('') +
        '</section>';
      })
      .join('');
  }

  /* ---- year navigation ------------------------------------------------- */

  /* All years are shown inline as a single rail, on every screen size.

     This replaced a "Go to year" dropdown: hiding six four-character numbers
     behind a hover menu cost a click, gave touch users the wrong affordance, and
     needed open/close/outside-click/Escape handling to work at all. Laid out
     flat the whole set is readable at a glance, the markup is one row of links,
     and the only behaviour left is highlighting whichever year is on screen. */
  function renderYearNav(container, publications) {
    const groups = groupByYear(publications);

    if (groups.length === 0) {
      return;
    }

    container.innerHTML =
      '<div class="year-nav__inner">' +
        '<span class="year-nav__label">Jump to</span>' +
        '<div class="year-nav__list">' +
          groups.map(function (group) {
            return '<a class="year-nav__year" href="#year-' + group.year + '">' + group.year + '</a>';
          }).join('') +
        '</div>' +
      '</div>';

    highlightCurrentYear(container, groups);
  }

  /* Marks the year whose section is currently in view. */
  function highlightCurrentYear(container, groups) {
    const links = {};

    groups.forEach(function (group) {
      links[group.year] = container.querySelector('a[href="#year-' + group.year + '"]');
    });

    const sections = groups
      .map(function (group) {
        return { year: group.year, el: document.getElementById('year-' + group.year) };
      })
      .filter(function (entry) { return entry.el; });

    if (sections.length === 0) {
      return;
    }

    let current = null;
    let queued = false;

    function update() {
      queued = false;

      // The rail is see-through where it sits in the page and solid only once
      // it is stuck under the nav, with the publications scrolling beneath it.
      // Stuck is when its top has come to rest at its sticky offset.
      const stuckAt = parseFloat(getComputedStyle(container).top);
      container.classList.toggle('is-stuck', container.getBoundingClientRect().top <= stuckAt + 0.5);

      const doc = document.documentElement;
      const atBottom = window.scrollY + window.innerHeight >= doc.scrollHeight - 2;
      let match;

      if (atBottom) {
        // The oldest year is the last and shortest section, and on a wide screen
        // the page runs out of scroll before its heading ever reaches the
        // reference line — so it could never be selected by the test below.
        // Reaching the bottom of the document *is* being at the last year.
        match = sections[sections.length - 1];
      } else {
        // Otherwise: the last section whose heading has passed under the rail.
        const line = window.scrollY + container.getBoundingClientRect().height + 96;

        match = sections[0];

        sections.forEach(function (entry) {
          if (entry.el.getBoundingClientRect().top + window.scrollY <= line) {
            match = entry;
          }
        });
      }

      if (match.year === current) {
        return;
      }

      if (current !== null && links[current]) {
        links[current].classList.remove('is-current');
      }

      current = match.year;

      if (links[current]) {
        links[current].classList.add('is-current');
        links[current].setAttribute('aria-current', 'true');
      }

      Object.keys(links).forEach(function (year) {
        if (Number(year) !== current && links[year]) {
          links[year].removeAttribute('aria-current');
        }
      });
    }

    function requestUpdate() {
      if (!queued) {
        queued = true;
        window.requestAnimationFrame(update);
      }
    }

    window.addEventListener('scroll', requestUpdate, { passive: true });
    window.addEventListener('resize', requestUpdate);
    // Teaser images change the page height as they decode, which moves both the
    // section offsets and the bottom-of-document threshold.
    window.addEventListener('load', requestUpdate);
    update();
  }

  /* Outlined counterpart to a publication card, sitting at the head of the recent
     list. It leads the list rather than following it so it is reachable without
     scrolling past three tall cards, and it carries the total so a visitor can
     see at a glance that three is a preview and not the whole record.

     The counts come from the data, so they stay correct as papers are added. */
  /* Material Symbols' outlined "book_5", drawn as inline SVG so the card needs
     no icon font; see .icon in css/style.css. */
  const BOOK_ICON =
    '<svg class="icon" viewBox="0 -960 960 960" aria-hidden="true" focusable="false"><path d="' +
    'M270-80q-45 0-77.5-30.5T160-186v-558q0-38 23.5-68t61.5-38l395-78v640l-379 76q-9 2-15 9.5t-6 16.5q0 11 9 18.5' +
    't21 7.5h450v-640h80v720H270Zm90-233 200-39v-478l-200 39v478Zm-80 16v-478l-15 3q-11 2-18 9.5t-7 18.5v457' +
    'q5-2 10.5-3.5T261-293l19-4Zm-40-472v482-482Z"/></svg>';

  function renderBrowseAll(total, shown) {
    return '<a class="pub-browse-all" href="publications.html">' +
      '<span class="pub-browse-all__icon" aria-hidden="true">' + BOOK_ICON + '</span>' +
      '<span class="pub-browse-all__text">' +
        '<span class="pub-browse-all__title">All ' + total + ' publications</span>' +
        '<span class="pub-browse-all__hint">' + shown + ' most recent shown below</span>' +
      '</span>' +
      icon('arrow', 'pub-browse-all__arrow') +
    '</a>';
  }

  function renderRecentList(container, publications) {
    const count = typeof RECENT_PUBLICATION_COUNT === 'number' ? RECENT_PUBLICATION_COUNT : 3;
    const shown = Math.min(count, publications.length);

    container.innerHTML =
      renderBrowseAll(publications.length, shown) +
      publications
        .slice(0, count)
        .map(function (pub) { return renderCard(pub, 'compact'); })
        .join('');
  }

  /* ---- BibTeX dialog -------------------------------------------------- */

  function createBibtexDialog(publications) {
    const dialog = document.createElement('div');
    dialog.id = 'bibtex-modal';
    dialog.className = 'modal citation-box';
    dialog.innerHTML =
      '<div class="modal-content">' +
        '<h4 class="citation-box__heading">BibTeX citation</h4>' +
        '<pre class="citation-text" id="bibtex-modal-text"></pre>' +
        '<div class="citation-box__actions">' +
          '<button type="button" class="pub-action pub-action--copy" id="bibtex-modal-copy">' +
            icon('copy') +
            '<span class="pub-action__label">Copy</span>' +
          '</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(dialog);

    const textNode = dialog.querySelector('#bibtex-modal-text');
    const copyButton = dialog.querySelector('#bibtex-modal-copy');
    const copyLabel = copyButton.querySelector('.pub-action__label');
    let instance = null;
    let resetTimer = null;

    if (window.M && M.Modal) {
      instance = M.Modal.init(dialog, {
        onCloseEnd: function () {
          resetCopyButton();
        }
      });
    }

    function resetCopyButton() {
      window.clearTimeout(resetTimer);
      copyButton.classList.remove('is-copied');
      copyLabel.textContent = 'Copy';
    }

    function flashCopyResult(message) {
      copyButton.classList.add('is-copied');
      copyLabel.textContent = message;
      window.clearTimeout(resetTimer);
      resetTimer = window.setTimeout(resetCopyButton, 1800);
    }

    function copyText(text) {
      if (navigator.clipboard && window.isSecureContext) {
        return navigator.clipboard.writeText(text);
      }

      // Fallback for file:// and other non-secure contexts.
      return new Promise(function (resolve, reject) {
        const scratch = document.createElement('textarea');
        scratch.value = text;
        scratch.setAttribute('readonly', '');
        scratch.style.position = 'fixed';
        scratch.style.opacity = '0';
        document.body.appendChild(scratch);
        scratch.select();

        try {
          document.execCommand('copy') ? resolve() : reject(new Error('copy rejected'));
        } catch (error) {
          reject(error);
        } finally {
          document.body.removeChild(scratch);
        }
      });
    }

    copyButton.addEventListener('click', function () {
      copyText(textNode.textContent).then(
        function () { flashCopyResult('Copied'); },
        function () { flashCopyResult('Press Ctrl+C'); }
      );
    });

    document.addEventListener('click', function (event) {
      const trigger = event.target.closest('[data-bibtex-for]');
      if (!trigger) {
        return;
      }

      const pub = publications.find(function (candidate) {
        return candidate.id === trigger.getAttribute('data-bibtex-for');
      });

      if (!pub) {
        return;
      }

      resetCopyButton();
      textNode.textContent = pub.bibtex;

      if (instance) {
        instance.open();
      }
    });
  }

  /* ---- thumbnail fallback --------------------------------------------- */

  /* Falls back to the full-size figure when a card's thumbnail is missing —
     the case being a paper added to publications-data.js since the last run of
     tools/optimize-images.py.

     Registered in the capture phase because error events from <img> do not
     bubble, and once per document rather than per image. data-full is cleared
     before the retry so an original that is *also* missing cannot loop. */
  function watchForMissingThumbnails() {
    document.addEventListener('error', function (event) {
      const image = event.target;

      if (!image || image.tagName !== 'IMG' || !image.dataset.full) {
        return;
      }

      const full = image.dataset.full;
      delete image.dataset.full;
      image.src = full;
    }, true);
  }

  /* ---- boot ------------------------------------------------------------ */

  function init() {
    if (typeof PUBLICATIONS === 'undefined') {
      return;
    }

    const publications = PUBLICATIONS.slice().sort(byYearDescending);
    const targets = document.querySelectorAll('[data-publications]');

    if (targets.length === 0) {
      return;
    }

    // Before the cards exist, so the first failing thumbnail is already covered.
    watchForMissingThumbnails();

    targets.forEach(function (container) {
      if (container.getAttribute('data-publications') === 'recent') {
        renderRecentList(container, publications);
      } else {
        renderFullList(container, publications);
      }
    });

    document.querySelectorAll('[data-publication-years]').forEach(function (container) {
      renderYearNav(container, publications);
    });

    createBibtexDialog(publications);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
