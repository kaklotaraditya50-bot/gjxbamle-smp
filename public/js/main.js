/* ==========================================================================
   GJ SMP — main.js
   Navigation, mobile sheet, scroll reveals, copy-to-clipboard, spotlight and
   tilt interactions. All motion is opt-out aware and pointer-capability gated.
   ========================================================================== */

(function () {
  'use strict';

  var doc = document;
  var root = doc.documentElement;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');

  root.classList.add('js-ready');

  /* ------------------------------------------------------------------------
     Header behaviour
     ------------------------------------------------------------------------ */

  var header = doc.getElementById('siteHeader');
  var lastY = window.scrollY || 0;
  var ticking = false;

  function onScrollFrame() {
    ticking = false;
    if (!header) return;

    var y = window.scrollY || 0;
    header.classList.toggle('is-scrolled', y > 18);

    if (doc.body.classList.contains('menu-open')) {
      header.classList.remove('is-hidden');
      lastY = y;
      return;
    }

    if (y > 420 && y > lastY + 8) {
      header.classList.add('is-hidden');
    } else if (y < lastY - 8 || y < 120) {
      header.classList.remove('is-hidden');
    }

    lastY = y;
  }

  window.addEventListener('scroll', function () {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(onScrollFrame);
  }, { passive: true });

  onScrollFrame();

  /* ------------------------------------------------------------------------
     Mobile sheet
     ------------------------------------------------------------------------ */

  var toggle = doc.getElementById('menuToggle');
  var sheet = doc.getElementById('mobileSheet');
  var sheetOpen = false;

  function setSheet(open) {
    if (!toggle || !sheet) return;
    sheetOpen = open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    sheet.setAttribute('aria-hidden', String(!open));
    sheet.classList.toggle('is-open', open);
    doc.body.classList.toggle('menu-open', open);
    if (header) header.classList.remove('is-hidden');

    if (open) {
      var first = sheet.querySelector('a, button');
      if (first) window.setTimeout(function () { first.focus(); }, 260);
    }
  }

  if (toggle && sheet) {
    toggle.addEventListener('click', function () {
      setSheet(!sheetOpen);
    });

    sheet.addEventListener('click', function (event) {
      var target = event.target.closest('a');
      if (target && !event.target.closest('.js-copy-ip')) setSheet(false);
    });

    doc.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && sheetOpen) {
        setSheet(false);
        toggle.focus();
      }

      if (event.key !== 'Tab' || !sheetOpen) return;
      var focusables = sheet.querySelectorAll('a[href], button:not([disabled])');
      if (!focusables.length) return;
      var first = focusables[0];
      var last = focusables[focusables.length - 1];

      if (event.shiftKey && doc.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && doc.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });

    window.addEventListener('resize', function () {
      if (window.innerWidth >= 880 && sheetOpen) setSheet(false);
    }, { passive: true });

    var sheetClose = sheet.querySelector('[data-sheet-close]');
    if (sheetClose) {
      sheetClose.addEventListener('click', function () {
        setSheet(false);
        toggle.focus();
      });
    }
  }

  /* ------------------------------------------------------------------------
     Minigames dropdown (keyboard + click; CSS handles hover)
     ------------------------------------------------------------------------ */

  var dropdown = doc.getElementById('navGames');
  if (dropdown) {
    var trigger = dropdown.querySelector('.nav-link-btn');

    function setDropdown(open) {
      dropdown.classList.toggle('is-open', open);
      if (trigger) trigger.setAttribute('aria-expanded', String(open));
    }

    if (trigger) {
      trigger.addEventListener('click', function (event) {
        event.stopPropagation();
        setDropdown(!dropdown.classList.contains('is-open'));
      });
    }

    doc.addEventListener('click', function (event) {
      if (!dropdown.contains(event.target)) setDropdown(false);
    });

    doc.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') {
        if (dropdown.classList.contains('is-open')) {
          setDropdown(false);
          if (trigger) trigger.focus();
        }
      }
    });

    dropdown.addEventListener('focusout', function (event) {
      if (!dropdown.contains(event.relatedTarget)) setDropdown(false);
    });
  }

  /* ------------------------------------------------------------------------
     Home hero carousel
     ------------------------------------------------------------------------ */

  var heroTrack = doc.getElementById('heroTrack');

  if (heroTrack && heroTrack.children.length > 1) {
    var heroSlides = Array.prototype.slice.call(heroTrack.children);
    var heroDots = Array.prototype.slice.call(doc.querySelectorAll('.play-hero__dot'));
    var heroIndex = 0;
    var heroTimer = 0;
    var heroPaused = false;
    var heroTick = 0;

    function slideLeft(i) {
      return heroSlides[i].getBoundingClientRect().left - heroTrack.getBoundingClientRect().left + heroTrack.scrollLeft;
    }

    function setHeroDot(i) {
      heroIndex = i;
      heroDots.forEach(function (dot, j) {
        dot.classList.toggle('is-active', j === i);
        dot.setAttribute('aria-selected', String(j === i));
      });
    }

    function goToSlide(i) {
      var next = (i + heroSlides.length) % heroSlides.length;
      heroTrack.scrollTo({ left: slideLeft(next), behavior: reduceMotion.matches ? 'auto' : 'smooth' });
      setHeroDot(next);
    }

    heroTrack.addEventListener('scroll', function () {
      if (heroTick) return;
      heroTick = window.requestAnimationFrame(function () {
        heroTick = 0;
        var mid = heroTrack.scrollLeft + heroTrack.clientWidth / 2;
        var best = 0;
        var bestDist = Infinity;
        heroSlides.forEach(function (slide, i) {
          var center = slideLeft(i) + slide.offsetWidth / 2;
          var dist = Math.abs(center - mid);
          if (dist < bestDist) {
            bestDist = dist;
            best = i;
          }
        });
        if (best !== heroIndex) setHeroDot(best);
      });
    }, { passive: true });

    heroDots.forEach(function (dot, i) {
      dot.addEventListener('click', function () {
        goToSlide(i);
        restartHeroTimer();
      });
    });

    function restartHeroTimer() {
      window.clearInterval(heroTimer);
      if (reduceMotion.matches) return;
      heroTimer = window.setInterval(function () {
        if (heroPaused || doc.hidden) return;
        goToSlide(heroIndex + 1);
      }, 7000);
    }

    heroTrack.addEventListener('pointerenter', function () { heroPaused = true; });
    heroTrack.addEventListener('pointerleave', function () { heroPaused = false; });
    heroTrack.addEventListener('focusin', function () { heroPaused = true; });
    heroTrack.addEventListener('focusout', function () { heroPaused = false; });
    restartHeroTimer();
  }

  /* ------------------------------------------------------------------------
     Search shortcut
     ------------------------------------------------------------------------ */

  var searchInput = doc.querySelector('.search-pill input');

  if (searchInput) {
    doc.addEventListener('keydown', function (event) {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
      var tag = event.target && event.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || (event.target && event.target.isContentEditable)) return;
      event.preventDefault();
      searchInput.focus();
    });
  }

  /* ------------------------------------------------------------------------
     Reveal on scroll
     ------------------------------------------------------------------------ */

  var reveals = doc.querySelectorAll('.reveal');

  if (reduceMotion.matches || !('IntersectionObserver' in window)) {
    reveals.forEach(function (el) { el.classList.add('is-visible'); });
  } else {
    var revealObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        revealObserver.unobserve(entry.target);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -36px 0px' });

    reveals.forEach(function (el) { revealObserver.observe(el); });
  }

  /* ------------------------------------------------------------------------
     Count-up numbers
     ------------------------------------------------------------------------ */

  var counters = doc.querySelectorAll('[data-count]');

  function animateCount(el) {
    if (el.dataset.counted === 'true') return;
    var raw = el.getAttribute('data-count');
    if (!raw) return;
    var target = Number(raw);
    if (!Number.isFinite(target)) return;

    el.dataset.counted = 'true';
    if (reduceMotion.matches) {
      el.textContent = target % 1 === 0 ? String(target) : target.toFixed(1);
      return;
    }

    var decimals = target % 1 === 0 ? 0 : 1;
    var duration = 900;
    var start = 0;

    function frame(now) {
      if (!start) start = now;
      var progress = Math.min(1, (now - start) / duration);
      var eased = 1 - Math.pow(1 - progress, 3);
      var value = target * eased;
      el.textContent = value.toFixed(decimals);
      if (progress < 1) window.requestAnimationFrame(frame);
    }

    window.requestAnimationFrame(frame);
  }

  if ('IntersectionObserver' in window && counters.length) {
    var counterObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        animateCount(entry.target);
        counterObserver.unobserve(entry.target);
      });
    }, { threshold: 0.5 });
    counters.forEach(function (el) { counterObserver.observe(el); });
  } else {
    counters.forEach(animateCount);
  }

  /* ------------------------------------------------------------------------
     Clipboard + toast
     ------------------------------------------------------------------------ */

  var toast = null;
  var toastTimer = 0;

  function showToast(message) {
    if (!toast) {
      toast = doc.createElement('div');
      toast.className = 'copy-toast';
      toast.setAttribute('role', 'status');
      toast.setAttribute('aria-live', 'polite');
      doc.body.appendChild(toast);
    }

    toast.textContent = message;
    window.clearTimeout(toastTimer);
    window.requestAnimationFrame(function () {
      toast.classList.add('is-visible');
    });
    toastTimer = window.setTimeout(function () {
      toast.classList.remove('is-visible');
    }, 2400);
  }

  function fallbackCopy(text) {
    return new Promise(function (resolve, reject) {
      var area = doc.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.cssText = 'position:fixed;top:-999px;left:-999px;opacity:0';
      doc.body.appendChild(area);
      area.select();
      try {
        doc.execCommand('copy') ? resolve() : reject(new Error('copy failed'));
      } catch (error) {
        reject(error);
      } finally {
        doc.body.removeChild(area);
      }
    });
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).catch(function () {
        return fallbackCopy(text);
      });
    }

    return fallbackCopy(text);
  }

  doc.querySelectorAll('.js-copy-ip').forEach(function (button) {
    button.addEventListener('click', function () {
      var ip = button.getAttribute('data-copy') || 'gjsmp.mcsh.gg';
      copyText(ip).then(function () {
        button.classList.add('is-copied');
        showToast('Copied ' + ip + ' — see you in-game');
        window.setTimeout(function () { button.classList.remove('is-copied'); }, 2000);
      }).catch(function () {
        showToast('Could not copy — the IP is ' + ip);
      });
    });
  });

  doc.querySelectorAll('[data-copy-target]').forEach(function (button) {
    button.addEventListener('click', function () {
      var target = doc.querySelector(button.getAttribute('data-copy-target'));
      if (!target) return;
      copyText(target.textContent.trim()).then(function () {
        var original = button.innerHTML;
        button.textContent = 'Copied';
        showToast('Code copied to clipboard');
        window.setTimeout(function () { button.innerHTML = original; }, 1800);
      }).catch(function () {
        showToast('Could not copy the code');
      });
    });
  });

  /* ------------------------------------------------------------------------
     Spotlight cards (desktop only)
     ------------------------------------------------------------------------ */

  var spotlights = Array.prototype.slice.call(doc.querySelectorAll('.spotlight-card, [data-lg]'));

  if (finePointer.matches && !reduceMotion.matches && spotlights.length) {
    spotlights.forEach(function (card) {
      var frame = 0;
      var x = 50;
      var y = 0;

      card.addEventListener('pointermove', function (event) {
        var rect = card.getBoundingClientRect();
        x = ((event.clientX - rect.left) / rect.width) * 100;
        y = ((event.clientY - rect.top) / rect.height) * 100;

        if (frame) return;
        frame = window.requestAnimationFrame(function () {
          frame = 0;
          card.style.setProperty('--mx', x + '%');
          card.style.setProperty('--my', y + '%');
        });
      }, { passive: true });

      card.addEventListener('pointerleave', function () {
        card.style.setProperty('--mx', '50%');
        card.style.setProperty('--my', '0%');
      });
    });
  }

  /* ------------------------------------------------------------------------
     Hero tilt (desktop only, very small)
     ------------------------------------------------------------------------ */

  var tilt = doc.querySelector('[data-tilt]');

  if (tilt && finePointer.matches && !reduceMotion.matches) {
    var tiltFrame = 0;
    var rotateX = 0;
    var rotateY = 0;

    tilt.addEventListener('pointermove', function (event) {
      var rect = tilt.getBoundingClientRect();
      var px = (event.clientX - rect.left) / rect.width - 0.5;
      var py = (event.clientY - rect.top) / rect.height - 0.5;
      rotateX = (-py * 3.4).toFixed(2);
      rotateY = (px * 4.6).toFixed(2);

      if (tiltFrame) return;
      tiltFrame = window.requestAnimationFrame(function () {
        tiltFrame = 0;
        tilt.style.transform = 'perspective(1200px) rotateX(' + rotateX + 'deg) rotateY(' + rotateY + 'deg) translateZ(0)';
      });
    }, { passive: true });

    tilt.addEventListener('pointerleave', function () {
      if (tiltFrame) window.cancelAnimationFrame(tiltFrame);
      tiltFrame = 0;
      tilt.style.transform = 'perspective(1200px) rotateX(0deg) rotateY(0deg)';
    });
  }

  /* ------------------------------------------------------------------------
     Vote placeholders
     ------------------------------------------------------------------------ */

  var voteToast = doc.getElementById('voteToast');

  if (voteToast) {
    doc.querySelectorAll('.vote-btn').forEach(function (button) {
      button.addEventListener('click', function () {
        var text = voteToast.querySelector('span');
        if (text) {
          text.textContent = 'Voting for ' + (button.getAttribute('data-vote') || 'GJ SMP') + ' opens soon — thanks for being early!';
        }
        voteToast.classList.add('is-visible');
        window.clearTimeout(voteToast._timer);
        voteToast._timer = window.setTimeout(function () {
          voteToast.classList.remove('is-visible');
        }, 2800);
      });
    });
  }

  /* ------------------------------------------------------------------------
     Keep pinned media working after resize / orientation change
     ------------------------------------------------------------------------ */

  window.addEventListener('orientationchange', function () {
    if (header) header.classList.remove('is-hidden');
  }, { passive: true });
})();
