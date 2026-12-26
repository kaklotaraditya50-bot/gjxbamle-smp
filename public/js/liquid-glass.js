/* ==========================================================================
   GJ SMP — liquid-glass.js
   Real refractive glass for Chromium: a rounded-rect bezel generates an
   SVG displacement map that bends the actual backdrop (the same technique
   described in kube.io's "Liquid Glass in the Browser" and Aave's glass
   article). Non-supporting browsers keep the layered CSS fallback.
   ========================================================================== */

(function () {
  'use strict';

  var doc = document;
  var root = doc.documentElement;
  var supports = !!(window.CSS && CSS.supports && CSS.supports('backdrop-filter', 'url(#lg)'));
  if (!supports) {
    root.classList.add('no-lg-refract');
    return;
  }

  /* Refraction filters are GPU-killers on mobile/touch devices — Android
     phones render each displacement map on every composited frame. Skip
     them entirely there and keep the cheap CSS blur fallback. */
  var coarse = window.matchMedia('(pointer: coarse)').matches;
  var isMobileUA = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
  if (coarse || isMobileUA) {
    root.classList.add('no-lg-refract', 'lg-mobile');
    return;
  }
  root.classList.add('lg-refract');

  var mqSmall = window.matchMedia('(max-width: 680px)');
  var lowPower = typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency <= 4;
  var MAX_LENSES = lowPower ? 24 : 56;
  var MAX_LENSES_SMALL = lowPower ? 4 : 10;
  var svgNS = 'http://www.w3.org/2000/svg';
  var defs = null;
  var cache = new Map();
  var uid = 0;
  var active = new Set();

  function ensureDefs() {
    if (defs) return;
    defs = doc.createElementNS(svgNS, 'svg');
    defs.setAttribute('aria-hidden', 'true');
    defs.setAttribute('width', '0');
    defs.setAttribute('height', '0');
    defs.setAttribute('focusable', 'false');
    defs.style.position = 'absolute';
    defs.style.width = '0';
    defs.style.height = '0';
    defs.style.overflow = 'hidden';
    defs.setAttribute('color-interpolation-filters', 'sRGB');
    doc.body.appendChild(defs);
  }

  /* A lens map: R/G store the inward displacement, B stays neutral. */
  function buildMap(w, h, radius, bezel) {
    var mw = Math.max(40, Math.min(300, Math.round(w / 3)));
    var mh = Math.max(28, Math.min(200, Math.round(h / 3)));
    var canvas = doc.createElement('canvas');
    canvas.width = mw;
    canvas.height = mh;
    var ctx = canvas.getContext('2d');
    var image = ctx.createImageData(mw, mh);
    var data = image.data;
    var hw = w / 2;
    var hh = h / 2;
    var r = Math.min(radius, hw, hh);
    var ix = hw - r;
    var iy = hh - r;
    var sx = w / mw;
    var sy = h / mh;

    for (var j = 0; j < mh; j += 1) {
      for (var i = 0; i < mw; i += 1) {
        var px = (i + 0.5) * sx - hw;
        var py = (j + 0.5) * sy - hh;
        var qx = Math.abs(px) - ix;
        var qy = Math.abs(py) - iy;
        var ax = Math.max(qx, 0);
        var ay = Math.max(qy, 0);
        var outside = Math.sqrt(ax * ax + ay * ay) + Math.min(Math.max(qx, qy), 0) - r;
        var inside = -outside;
        var o = (j * mw + i) * 4;
        data[o] = 128;
        data[o + 1] = 128;
        data[o + 2] = 128;
        data[o + 3] = 255;
        if (inside <= 0) continue;

        var t = 1 - inside / bezel;
        if (t >= 1) continue;
        if (t < 0) t = 0;

        var cx = Math.min(Math.max(px, -ix), ix);
        var cy = Math.min(Math.max(py, -iy), iy);
        var nx = px - cx;
        var ny = py - cy;
        var len = Math.sqrt(nx * nx + ny * ny);
        if (len < 0.0001) continue;

        var omt = 1 - t;
        var m = omt * omt; /* smooth convex profile, max at the rim */
        data[o] = Math.round(128 - (nx / len) * m * 127);
        data[o + 1] = Math.round(128 - (ny / len) * m * 127);
      }
    }

    ctx.putImageData(image, 0, 0);
    return canvas.toDataURL('image/png');
  }

  function createLens(w, h, radius, bezel, maxDisp) {
    ensureDefs();
    var id = 'lg-' + (++uid);
    var filter = doc.createElementNS(svgNS, 'filter');
    filter.setAttribute('id', id);
    filter.setAttribute('x', '0');
    filter.setAttribute('y', '0');
    filter.setAttribute('width', String(w));
    filter.setAttribute('height', String(h));
    filter.setAttribute('filterUnits', 'userSpaceOnUse');
    filter.setAttribute('primitiveUnits', 'userSpaceOnUse');
    filter.setAttribute('color-interpolation-filters', 'sRGB');

    function add(tag, attrs) {
      var node = doc.createElementNS(svgNS, tag);
      Object.keys(attrs).forEach(function (key) { node.setAttribute(key, attrs[key]); });
      filter.appendChild(node);
      return node;
    }

    add('feImage', {
      href: buildMap(w, h, radius, bezel),
      x: '0',
      y: '0',
      width: String(w),
      height: String(h),
      preserveAspectRatio: 'none',
      result: 'map',
    });

    /* Three displacements at slightly different scales = real dispersion. */
    var scale = maxDisp * 2;
    [['dRed', scale * 1.12], ['dGreen', scale], ['dBlue', scale * 0.88]].forEach(function (pair) {
      add('feDisplacementMap', {
        in: 'SourceGraphic',
        in2: 'map',
        scale: String(pair[1]),
        xChannelSelector: 'R',
        yChannelSelector: 'G',
        result: pair[0],
      });
    });

    add('feColorMatrix', { in: 'dRed', type: 'matrix', values: '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0', result: 'rOnly' });
    add('feColorMatrix', { in: 'dGreen', type: 'matrix', values: '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0', result: 'gOnly' });
    add('feColorMatrix', { in: 'dBlue', type: 'matrix', values: '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0', result: 'bOnly' });

    add('feBlend', { in: 'rOnly', in2: 'gOnly', mode: 'screen', result: 'rg' });
    add('feBlend', { in: 'rg', in2: 'bOnly', mode: 'screen', result: 'dispersion' });
    add('feGaussianBlur', { in: 'dispersion', stdDeviation: '1', result: 'soft' });
    add('feColorMatrix', { in: 'soft', type: 'saturate', values: '1.45' });

    defs.appendChild(filter);
    return { id: id, node: filter };
  }

  function radiusOf(el) {
    var cs = window.getComputedStyle(el);
    var values = [cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomRightRadius, cs.borderBottomLeftRadius]
      .map(function (v) { return parseFloat(v) || 0; });
    return Math.max.apply(null, values);
  }

  function apply(el) {
    if (active.has(el)) return;
    var style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return;
    var rect = el.getBoundingClientRect();
    var w = Math.round(rect.width);
    var h = Math.round(rect.height);
    if (w < 24 || h < 16) return;
    if (active.size >= (mqSmall.matches ? MAX_LENSES_SMALL : MAX_LENSES)) return;

    var radius = Math.min(radiusOf(el), w / 2, h / 2);
    var strength = parseFloat(el.getAttribute('data-lg')) || 1;
    var bezel = Math.max(12, Math.min(44, Math.min(w, h) * 0.28));
    var maxDisp = Math.max(6, Math.min(32, Math.min(w, h) * 0.11)) * strength;
    var key = [w, h, Math.round(radius), Math.round(bezel), Math.round(maxDisp * 10)].join('|');

    var lens = cache.get(key);
    if (!lens) {
      lens = createLens(w, h, radius, bezel, maxDisp);
      cache.set(key, lens);
    }

    el.style.backdropFilter = 'url(#' + lens.id + ')';
    el.classList.add('lg-on');
    el._lgSize = w + 'x' + h;
    active.add(el);
    if (ro) ro.observe(el);
  }

  function remove(el) {
    el.style.backdropFilter = '';
    el.classList.remove('lg-on');
    active.delete(el);
    if (ro) ro.unobserve(el);
  }

  function removeAll() {
    Array.prototype.slice.call(active).forEach(remove);
  }

  var ro = null;
  if ('ResizeObserver' in window) {
    ro = new ResizeObserver(function (entries) {
      entries.forEach(function (entry) {
        var el = entry.target;
        if (!active.has(el)) return;
        var rect = el.getBoundingClientRect();
        var w = Math.round(rect.width);
        var h = Math.round(rect.height);
        if (w < 24 || h < 16) return;
        var prev = el._lgSize || '';
        var next = w + 'x' + h;
        if (prev === next) return;
        el._lgSize = next;
        remove(el);
        apply(el);
      });
    });
  }

  function scan() {
    var seen = new Set();
    var list = doc.querySelectorAll('.glass, [data-lg]');
    Array.prototype.forEach.call(list, function (el) {
      if (seen.has(el)) return;
      seen.add(el);
      apply(el);
    });
  }

  function onModeChange() {
    removeAll();
    scan();
  }

  if (mqSmall.addEventListener) mqSmall.addEventListener('change', onModeChange);
  else if (mqSmall.addListener) mqSmall.addListener(onModeChange);

  if (doc.readyState === 'loading') {
    doc.addEventListener('DOMContentLoaded', scan, { once: true });
  } else {
    scan();
  }

  window.addEventListener('load', scan);
})();
