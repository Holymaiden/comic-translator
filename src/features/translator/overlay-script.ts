import { testOrigin } from './test-origin';

/**
 * Runs inside the web page. It finds comic-sized images and draws translated text boxes on top of
 * them. The page's own images are never modified, so "show original" is just hiding the layer.
 * Kept as plain ES2017 in a string: it executes in the WebView, not in the app's JS engine.
 */
const script = String.raw`
(function () {
  if (window.__ct) return;
  var items = new Map(), ids = new WeakMap(), count = 0, layer = null, observer = null, queued = false;
  var visible = true, scale = 1;
  /* Ids differ per document, so a late answer for the previous page cannot land on this one. */
  var run = 'i' + Math.random().toString(36).slice(2, 8) + '-';

  /* A canvas has no address: a tiny copy of its pixels tells one page from the next. */
  function signature(canvas) {
    try {
      var small = document.createElement('canvas');
      small.width = small.height = 16;
      var context = small.getContext('2d');
      context.drawImage(canvas, 0, 0, 16, 16);
      var data = context.getImageData(0, 0, 16, 16).data, hash = 0, varied = false;
      for (var i = 0; i < data.length; i++) {
        hash = (hash * 31 + data[i]) | 0;
        if (data[i] !== data[i % 4]) varied = true;
      }
      return varied ? 'canvas:' + (hash >>> 0).toString(36) : null;
    } catch (error) {
      /* The site forbids reading this canvas; that is its choice, the reader is told. */
      canvas.__ctLocked = true;
      return null;
    }
  }

  function source(img) {
    if (img.tagName === 'CANVAS') return img.__ctSignature || null;
    var src = img.currentSrc || img.src;
    return src.indexOf('blob:') === 0 || __SCHEMES__.test(src) ? src : null;
  }

  /* Readers reuse one img element for the next page: drop boxes whose picture is gone. */
  function prune() {
    items.forEach(function (item, id) {
      if (item.img.isConnected && source(item.img) === item.url) return;
      item.nodes.forEach(function (n) { n.el.remove(); if (n.paint) n.paint.remove(); });
      items.delete(id);
      ids.delete(item.img);
    });
  }

  /* Some readers keep the previous page in the DOM, faded out or underneath the new one. */
  function onScreen(img, r) {
    if (img.checkVisibility && !img.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
    var top = Math.max(r.top, 0), bottom = Math.min(r.top + r.height, window.innerHeight);
    if (bottom <= top || !document.elementFromPoint) return true;
    var above = document.elementFromPoint(r.left + r.width / 2, (top + bottom) / 2);
    return !above || above === img || (above.tagName !== 'IMG' && above.tagName !== 'CANVAS');
  }

  var told = false;
  function scanCanvases() {
    document.querySelectorAll('canvas').forEach(function (canvas) {
      if (canvas.width < 400 || canvas.height < 400 || canvas.getBoundingClientRect().width < 200) return;
      canvas.__ctSignature = signature(canvas);
      if (canvas.__ctLocked && !told) {
        told = true;
        window.ReactNativeWebView.postMessage(JSON.stringify(
          { type: 'ct:images', userAgent: navigator.userAgent, images: [], locked: true }));
      }
    });
    prune();
    document.querySelectorAll('canvas').forEach(function (canvas) {
      var url = canvas.__ctSignature;
      if (!url || ids.has(canvas)) return;
      var data = pixels(canvas);
      if (!data) return;
      var id = run + (++count);
      ids.set(canvas, id);
      items.set(id, { img: canvas, url: url, nodes: [] });
      post([{ id: id, url: url, data: data }]);
    });
  }

  function scan() {
    scanCanvases();
    var found = [];
    document.querySelectorAll('img').forEach(function (img) {
      var url = source(img);
      if (!url || !img.complete || img.naturalWidth < 400 || img.naturalHeight < 400) return;
      if (img.getBoundingClientRect().width < 200) return;
      if (ids.has(img)) return;
      var id = run + (++count);
      ids.set(img, id);
      items.set(id, { img: img, url: url, nodes: [] });
      if (url.indexOf('blob:') === 0) {
        /* Only this page can read a blob: address, so the pixels go along. One per message. */
        var data = pixels(img);
        if (data) post([{ id: id, url: url, data: data }]);
      } else found.push({ id: id, url: url });
    });
    for (var i = 0; i < found.length; i += 100) post(found.slice(i, i + 100));
  }

  function post(images, prefetch) {
    window.ReactNativeWebView.postMessage(JSON.stringify(
      { type: 'ct:images', userAgent: navigator.userAgent, images: images, prefetch: prefetch }));
  }

  /** The image as JPEG base64, shrunk to fit a canvas. Null if the browser refuses to read it. */
  function pixels(img) {
    var width = img.naturalWidth || img.width, height = img.naturalHeight || img.height;
    var scale = Math.min(1, 1600 / width, 16000 / height);
    var canvas = document.createElement('canvas');
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    try {
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', 0.9).split(',')[1] || null;
    } catch (error) {
      return null;
    }
  }

  function fit(box, text, max) {
    var low = 7, high = max, best = 7;
    while (low <= high) {
      var mid = (low + high) >> 1;
      box.style.fontSize = mid + 'px';
      if (text.offsetHeight <= box.clientHeight && text.scrollWidth <= text.clientWidth) {
        best = mid; low = mid + 1;
      } else high = mid - 1;
    }
    box.style.fontSize = best + 'px';
  }

  function place() {
    queued = false;
    if (!layer) return;
    prune();
    var base = layer.getBoundingClientRect();
    items.forEach(function (item) {
      var r = item.img.getBoundingClientRect();
      var seen = onScreen(item.img, r);
      item.nodes.forEach(function (node) {
        var b = node.rect, w = b.w * r.width, h = b.h * r.height, x = b.x * r.width;
        /* Vertical source text gives tall, narrow boxes that horizontal text cannot use.
           ponytail: fixed widening ratio, replace with bubble detection if it covers artwork. */
        /* The floor keeps a single long word from being cut off. */
        var wide = Math.max(h > w * 1.6 ? Math.min(h * 0.75, r.width) : w, r.width * 0.16);
        var origin = x;
        x = Math.max(0, Math.min(r.width - wide, x - (wide - w) / 2));
        var y = b.y * r.height;
        if (node.paint) {
          /* The whole balloon is painted, and the text gets the roomy middle of it. */
          var a = node.balloon, p = node.paint.style;
          p.left = (r.left - base.left + a.x * r.width) + 'px';
          p.top = (r.top - base.top + a.y * r.height) + 'px';
          p.width = (a.w * r.width) + 'px';
          p.height = (a.h * r.height) + 'px';
          p.display = seen && r.width && r.height ? 'block' : 'none';
          wide = Math.max(a.w * r.width * 0.74, w);
          h = Math.max(a.h * r.height * 0.7, h);
          x = (a.x + a.w / 2) * r.width - wide / 2;
          y = (a.y + a.h / 2) * r.height - h / 2;
        }
        var s = node.el.style;
        /* The model boxes the characters tightly; a small margin hides their edges. */
        var pad = node.paint ? 0 : Math.max(2, r.width * 0.008);
        s.left = (r.left - base.left + x - pad) + 'px';
        s.top = (r.top - base.top + y - pad) + 'px';
        var size = Math.round(wide) + 'x' + Math.round(h);
        s.width = (wide + pad * 2) + 'px';
        s.height = (h + pad * 2) + 'px';
        /* Paint only over the original characters; the wider text area stays see-through. */
        s.backgroundSize = (w + pad * 2) + 'px 100%';
        s.backgroundPosition = (origin - x) + 'px 0';
        s.display = seen && r.width && r.height ? 'flex' : 'none';
        if (node.size !== size && r.width) { node.size = size; /* Largest size follows the page width, so lettering looks alike on any screen. */
          fit(node.el, node.el.firstChild, Math.max(9, Math.round(r.width * 0.025 * scale))); }
      });
    });
  }

  function schedule() {
    if (!queued) { queued = true; requestAnimationFrame(place); }
  }

  function onChange(event) {
    if (event && event.target && event.target.tagName === 'IMG') scan();
    schedule();
  }

  var fetched = new Set();

  /** How to find the comic picture again in another page of the same reader. */
  function selectorFor(img) {
    if (img.id) return '#' + CSS.escape(img.id);
    for (var el = img.parentElement; el && el !== document.body; el = el.parentElement) {
      if (el.id) return '#' + CSS.escape(el.id) + ' img';
      if (el.classList.length) return '.' + CSS.escape(el.classList[0]) + ' img';
    }
    return null;
  }

  /* For numbered readers (/1/, /2/, ...): read the following pages and send their pictures ahead. */
  function prefetchPages(count) {
    var match = location.pathname.match(/^(.*\/)(\d+)(\/?)$/);
    var main = null;
    items.forEach(function (item) { if (!main && __SCHEMES__.test(item.url)) main = item.img; });
    var selector = main && selectorFor(main);
    if (!match || !selector) return;
    for (var step = 1; step <= count; step++) {
      (function (address) {
        if (fetched.has(address)) return;
        fetched.add(address);
        fetch(address, { credentials: 'include' })
          .then(function (response) { return response.ok ? response.text() : ''; })
          .then(function (html) {
            var img = new DOMParser().parseFromString(html, 'text/html').querySelector(selector);
            var raw = img && (img.getAttribute('data-src') || img.getAttribute('src'));
            if (!raw) return;
            var url = new URL(raw, address).href;
            if (__SCHEMES__.test(url)) post([{ id: run + 'p' + (++count_), url: url }], true);
          })
          .catch(function () { fetched.delete(address); });
      })(location.origin + match[1] + (Number(match[2]) + step) + match[3]);
    }
  }
  var count_ = 0;

  var timer = null;
  function onMutation(records) {
    if (!layer || records.every(function (r) { return layer.contains(r.target); })) return;
    prune();
    clearTimeout(timer);
    timer = setTimeout(function () { scan(); schedule(); }, 300);
  }

  window.__ct = {
    start: function () {
      if (!document.body) return;
      if (!layer) {
        layer = document.createElement('div');
        layer.setAttribute('translate', 'no');
        layer.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;z-index:2147483646;pointer-events:none';
        document.body.appendChild(layer);
      }
      if (observer) observer.disconnect();
      observer = new MutationObserver(onMutation);
      observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'srcset', 'style', 'class'] });
      document.addEventListener('load', onChange, true);
      document.addEventListener('scroll', schedule, true);
      window.addEventListener('resize', schedule);
      scan();
    },
    stop: function () {
      clearTimeout(timer);
      if (observer) observer.disconnect();
      document.removeEventListener('load', onChange, true);
      document.removeEventListener('scroll', schedule, true);
      window.removeEventListener('resize', schedule);
      if (layer) layer.remove();
      layer = null;
      items.clear();
      ids = new WeakMap();
      told = false;
    },
    render: function (id, blocks) {
      prune();
      var item = items.get(id);
      if (!item || !layer) return;
      blocks.forEach(function (block) {
        var box = document.createElement('div'), text = document.createElement('span');
        box.style.cssText = 'position:absolute;box-sizing:border-box;align-items:center;justify-content:center;' +
          'overflow:hidden;background-repeat:no-repeat;padding:2px;text-align:center;line-height:1.15;' +
          'font-family:"Comic Neue","Comic Sans MS",sans-serif;font-weight:700';
        var paint = null;
        if (block.bubble) {
          paint = document.createElement('div');
          paint.style.cssText = 'position:absolute;background:' + block.background + ';clip-path:polygon(' +
            block.bubble.outline.map(function (point) { return Number(point[0]) + '% ' + Number(point[1]) + '%'; }).join(',') + ')';
          paint.style.visibility = visible ? 'visible' : 'hidden';
          layer.appendChild(paint);
        } else box.style.backgroundImage = 'linear-gradient(' + block.background + ',' + block.background + ')';
        /* Halo keeps letters readable where they spill over artwork. */
        var halo = '0 0 2px ' + block.background;
        box.style.textShadow = [halo, halo, halo, halo].join(',');
        box.style.color = block.color;
        box.style.visibility = visible ? 'visible' : 'hidden';
        text.textContent = block.text;
        text.style.cssText = 'display:block;max-width:100%';
        box.appendChild(text);
        layer.appendChild(box);
        var node = { el: box, rect: block.rect, size: '', paint: paint, balloon: block.bubble && block.bubble.rect };
        if (block.original) {
          /* Tap to compare with the original; the tap must not turn the page. */
          box.style.pointerEvents = 'auto';
          box.addEventListener('click', function (event) {
            event.preventDefault();
            event.stopPropagation();
            text.textContent = text.textContent === block.text ? block.original : block.text;
            node.size = '';
            schedule();
          });
        }
        item.nodes.push(node);
      });
      schedule();
    },
    setScale: function (value) {
      if (value === scale) return;
      scale = value;
      items.forEach(function (item) { item.nodes.forEach(function (node) { node.size = ''; }); });
      schedule();
    },
    prefetch: function () { if (layer) prefetchPages(3); },
    setVisible: function (value) {
      visible = value;
      items.forEach(function (item) {
        item.nodes.forEach(function (node) {
          node.el.style.visibility = value ? 'visible' : 'hidden';
          if (node.paint) node.paint.style.visibility = value ? 'visible' : 'hidden';
        });
      });
    }
  };
})();
true;
`;

export const OVERLAY_SCRIPT = script.replaceAll('__SCHEMES__', testOrigin ? '/^https?:/i' : '/^https:/i');
