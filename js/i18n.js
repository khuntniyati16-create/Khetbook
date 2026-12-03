/* KhetBook language switcher — English / ગુજરાતી / हिन्दी
 * Works on every client page and every admin page.
 * - One choice is remembered (localStorage) and shared between the website and the admin panel.
 * - Translates static text, text created later by JavaScript (tables, toasts, charts), placeholders,
 *   tooltips, confirm()/alert() messages and the browser tab title.
 * - Words live in js/i18n-dict.js  →  "English": ["ગુજરાતી", "हिन्दी"]
 */
(function () {
  'use strict';

  var KEY = 'khetbook_lang';
  var CHOSEN_KEY = 'khetbook_lang_chosen';
  var NAMES = { gu: 'ગુજરાતી', hi: 'हिन्दी', en: 'English' };
  var IDX = { gu: 0, hi: 1 };
  var D = window.KB_DICT || {};
  var P = window.KB_PATTERNS || [];
  var U = window.KB_UNITS || {};
  var IS_ADMIN = /\/admin\//.test(location.pathname);

  var LC = {};
  Object.keys(D).forEach(function (k) { LC[k.toLowerCase()] = D[k]; });

  var lang = 'en';
  try { lang = localStorage.getItem(KEY) || 'en'; } catch (e) {}
  if (!NAMES[lang]) lang = 'en';

  /* ───────── translation core ───────── */
  function norm(s) { return String(s).replace(/\s+/g, ' ').trim(); }

  function lookup(n, i) {
    var v = D[n] || LC[n.toLowerCase()];
    return v ? v[i] : null;
  }

  // Translate a captured piece (name / unit / date / comma list) inside a pattern
  function part(s, i) {
    if (s == null) return '';
    var n = norm(s);
    if (!n || !/[A-Za-z]/.test(n)) return s;
    var t = lookup(n, i);
    if (t) return t;
    var u = U[n.toLowerCase()];
    if (u) return u[i];
    if (n.indexOf(', ') > -1) {
      return n.split(', ').map(function (x) { return part(x, i); }).join(', ');
    }
    var c = core(n, i, 1);
    return c || s;
  }

  function core(n, i, depth) {
    var r = lookup(n, i);
    if (r) return r;

    // "quoted text"
    var q = n.match(/^(["“])([\s\S]*)(["”])$/);
    if (q) { var inner = core(q[2], i, depth); if (inner) return q[1] + inner + q[3]; }

    // sentences with numbers / names
    for (var k = 0; k < P.length; k++) {
      var m = n.match(P[k][0]);
      if (m) {
        return P[k][1 + i].replace(/\$(\d)/g, function (_, d) { return part(m[d], i); })
          .replace(/\s{2,}/g, ' ').trim();
      }
    }

    // "A · B", "A — B", "A | B"  → translate each piece
    if (depth < 2) {
      var seps = [' · ', ' — ', ' | ', ' – '];
      for (var s = 0; s < seps.length; s++) {
        if (n.indexOf(seps[s]) > -1) {
          var any = false;
          var out = n.split(seps[s]).map(function (p) {
            var t = core(p.trim(), i, depth + 1);
            if (t) { any = true; return t; }
            return p;
          });
          if (any) return out.join(seps[s]);
        }
      }
    }

    // trailing ":" or "*" or arrows → translate the label
    var tail = n.match(/^(.*?)\s*([:：*]+)$/);
    if (tail && tail[1]) { var base = core(tail[1], i, depth + 1); if (base) return base + tail[2]; }

    // units next to numbers ("50 kg", "3 bags")
    if (/\d/.test(n)) {
      var changed = false;
      var r2 = n.replace(/[A-Za-z]+/g, function (w) {
        var u = U[w.toLowerCase()];
        if (u) { changed = true; return u[i]; }
        return w;
      });
      if (changed) return r2;
    }
    return null;
  }

  var cache = { gu: {}, hi: {} };
  function tr(s, l) {
    if (l === 'en' || s == null) return s;
    s = String(s);
    var n = norm(s);
    if (!n || !/[A-Za-z]/.test(n)) return s;
    var c = cache[l];
    if (Object.prototype.hasOwnProperty.call(c, n)) {
      return c[n] === null ? s : s.match(/^\s*/)[0] + c[n] + s.match(/\s*$/)[0];
    }
    var r = core(n, IDX[l], 0);
    c[n] = r;
    return r === null ? s : s.match(/^\s*/)[0] + r + s.match(/\s*$/)[0];
  }
  window.kbTranslate = function (s) { return tr(s, lang); };

  /* ───────── applying to the page ───────── */
  var SKIP = 'script,style,textarea,noscript,[data-no-i18n],.notranslate,.kb-lang,.kb-lang-pop';
  var ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];

  function skipNode(node) {
    var el = node.nodeType === 3 ? node.parentNode : node;
    return !el || !el.closest || !!el.closest(SKIP);
  }

  function procText(node) {
    if (skipNode(node)) return;
    var cur = node.nodeValue;
    if (node.__kbT === undefined || cur !== node.__kbT) node.__kbO = cur;
    var out = lang === 'en' ? node.__kbO : tr(node.__kbO, lang);
    if (out !== cur) node.nodeValue = out;
    node.__kbT = out;
  }

  function procAttr(el, a) {
    if (!el.hasAttribute(a)) return;
    var st = el.__kbA || (el.__kbA = {});
    var cur = el.getAttribute(a);
    var rec = st[a];
    if (!rec || rec.t !== cur) rec = st[a] = { o: cur, t: cur };
    var out = lang === 'en' ? rec.o : tr(rec.o, lang);
    if (out !== cur) el.setAttribute(a, out);
    rec.t = out;
  }

  function procEl(el) {
    if (!el.closest || el.closest(SKIP)) return;
    for (var i = 0; i < ATTRS.length; i++) procAttr(el, ATTRS[i]);
    if (el.tagName === 'INPUT' && /^(submit|button|reset)$/i.test(el.type)) procAttr(el, 'value');
  }

  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) { procText(root); return; }
    if (root.nodeType !== 1 && root.nodeType !== 9) return;
    var base = root.nodeType === 9 ? root.documentElement : root;
    if (base.nodeType === 1) procEl(base);
    var w = document.createTreeWalker(base, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, null);
    var n;
    while ((n = w.nextNode())) {
      if (n.nodeType === 3) procText(n); else procEl(n);
    }
  }

  /* ───────── watching for new text (tables, toasts, charts…) ───────── */
  var obs = null, queue = [], scheduled = false;
  var OBS_CFG = { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS.concat(['value']) };

  function flush() {
    scheduled = false;
    var items = queue; queue = [];
    if (obs) obs.disconnect();
    try { items.forEach(walk); } finally { if (obs && lang !== 'en') obs.observe(document.documentElement, OBS_CFG); }
  }
  function enqueue(n) {
    queue.push(n);
    if (!scheduled) { scheduled = true; Promise.resolve().then(flush); }
  }
  function startObserver() {
    if (obs) return;
    obs = new MutationObserver(function (muts) {
      muts.forEach(function (m) {
        if (m.type === 'childList') { for (var i = 0; i < m.addedNodes.length; i++) enqueue(m.addedNodes[i]); }
        else enqueue(m.target);
      });
    });
    obs.observe(document.documentElement, OBS_CFG);
  }
  function stopObserver() { if (obs) { obs.disconnect(); obs = null; } }

  /* ───────── fonts / page language ───────── */
  var fontLoaded = {};
  function loadFont(l) {
    if (l === 'en' || fontLoaded[l]) return;
    fontLoaded[l] = true;
    var fam = l === 'gu' ? 'Noto+Sans+Gujarati' : 'Noto+Sans+Devanagari';
    var link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = 'https://fonts.googleapis.com/css2?family=' + fam + ':wght@400;500;600;700&display=swap';
    document.head.appendChild(link);
  }

  function injectCSS() {
    if (document.getElementById('kb-i18n-css')) return;
    var st = document.createElement('style');
    st.id = 'kb-i18n-css';
    st.textContent =
      /* Indic fonts: avoid Latin-only display fonts and letter-spacing, which break Gujarati/Hindi shaping */
      'html[lang="gu"] body, html[lang="gu"] body *:not(i):not(.fa):not([class*="fa-"]){font-family:"Noto Sans Gujarati","Shruti","Inter","Source Sans Pro",sans-serif !important;letter-spacing:normal !important}' +
      'html[lang="hi"] body, html[lang="hi"] body *:not(i):not(.fa):not([class*="fa-"]){font-family:"Noto Sans Devanagari","Mangal","Inter","Source Sans Pro",sans-serif !important;letter-spacing:normal !important}' +
      'html[lang="gu"] body, html[lang="hi"] body{line-height:1.6}' +
      /* switcher */
      '.kb-lang{display:inline-flex;align-items:center;border:1.5px solid #5A8A3C;border-radius:999px;overflow:hidden;background:#fff;line-height:1;vertical-align:middle;box-shadow:0 1px 3px rgba(0,0,0,.12)}' +
      '.kb-lang button{border:0;background:transparent;padding:8px 13px;font-size:.84rem;font-weight:600;cursor:pointer;color:#2D5016;white-space:nowrap;font-family:"Noto Sans Gujarati","Noto Sans Devanagari","Inter",system-ui,sans-serif !important;letter-spacing:normal !important;margin:0;border-radius:0}' +
      '.kb-lang button.on{background:#2D5016;color:#fff}' +
      '.kb-lang button:not(.on):hover{background:rgba(90,138,60,.15)}' +
      '.kb-lang-block{display:flex;justify-content:center;margin:0 0 14px}' +
      '.kb-lang-side{padding:0 20px 12px;display:flex;justify-content:center}' +
      '.kb-lang-li{display:flex;align-items:center;margin-right:10px}' +
      '.kb-lang-float{position:fixed;right:14px;bottom:14px;z-index:99998}' +
      '@media(max-width:600px){.kb-lang button{padding:7px 9px;font-size:.78rem}.topbar-right{gap:8px !important;flex-wrap:wrap;justify-content:flex-end}}' +
      '@media(min-width:901px){.kb-lang-side{display:none}}' +
      /* first-visit chooser */
      '.kb-lang-pop{position:fixed;inset:0;background:rgba(20,40,15,.72);z-index:99999;display:flex;align-items:center;justify-content:center;padding:18px}' +
      '.kb-lang-pop .box{background:#fff;border-radius:18px;max-width:420px;width:100%;padding:26px 22px;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.35);font-family:"Noto Sans Gujarati","Noto Sans Devanagari","Inter",system-ui,sans-serif}' +
      '.kb-lang-pop h2{margin:0 0 4px;font-size:1.25rem;color:#2D5016}' +
      '.kb-lang-pop p{margin:0 0 16px;color:#555;font-size:.95rem}' +
      '.kb-lang-pop .opt{display:block;width:100%;margin:10px 0 0;padding:16px;font-size:1.25rem;font-weight:700;border-radius:14px;border:2px solid #5A8A3C;background:#f4f9ef;color:#2D5016;cursor:pointer;font-family:inherit}' +
      '.kb-lang-pop .opt:hover,.kb-lang-pop .opt:focus{background:#2D5016;color:#fff;outline:none}';
    document.head.appendChild(st);
  }

  /* ───────── switcher buttons ───────── */
  var switchers = [];
  function makeSwitcher(extraClass) {
    var wrap = document.createElement('div');
    wrap.className = 'kb-lang ' + (extraClass || '');
    wrap.setAttribute('data-no-i18n', '');
    wrap.setAttribute('role', 'group');
    wrap.setAttribute('aria-label', 'Language');
    ['gu', 'hi', 'en'].forEach(function (code) {
      var b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('data-lang', code);
      b.textContent = NAMES[code];
      b.addEventListener('click', function (ev) { ev.preventDefault(); ev.stopPropagation(); setLang(code); });
      wrap.appendChild(b);
    });
    switchers.push(wrap);
    return wrap;
  }
  function refreshSwitchers() {
    switchers.forEach(function (w) {
      [].forEach.call(w.querySelectorAll('button'), function (b) {
        b.classList.toggle('on', b.getAttribute('data-lang') === lang);
        b.setAttribute('aria-pressed', b.getAttribute('data-lang') === lang ? 'true' : 'false');
      });
    });
  }

  /* Where the buttons appear (only where that part exists on the page) */
  function placeSwitchers() {
    var placed = 0;
    var q = function (s) { return document.querySelector(s); };

    // CLIENT — landing / contact top bar
    var navCta = q('.navbar-cta');
    if (navCta) { navCta.insertBefore(makeSwitcher(), navCta.firstChild); navCta.style.alignItems = 'center'; placed++; }

    // CLIENT — right above the Log In / Register box (the place a new farmer looks first)
    var auth = q('.auth-card');
    if (auth) {
      var blk = document.createElement('div'); blk.className = 'kb-lang-block'; blk.setAttribute('data-no-i18n', '');
      blk.appendChild(makeSwitcher()); auth.insertBefore(blk, auth.firstChild); placed++;
    }

    // CLIENT — dashboard / inner pages top bar
    var topRight = q('.topbar-right');
    if (topRight) { topRight.insertBefore(makeSwitcher(), topRight.firstChild); placed++; }

    // CLIENT — bottom of the side menu (always reachable on phones)
    var sideFoot = q('.sidebar-footer');
    if (sideFoot) {
      var holder = document.createElement('div'); holder.className = 'kb-lang-side'; holder.style.padding = '0 0 12px';
      holder.appendChild(makeSwitcher()); sideFoot.insertBefore(holder, sideFoot.firstChild); placed++;
    }

    // ADMIN — top navigation bar
    var adminNav = q('.main-header .navbar-nav.ml-auto');
    if (adminNav) {
      var li = document.createElement('li'); li.className = 'nav-item kb-lang-li';
      li.appendChild(makeSwitcher()); adminNav.insertBefore(li, adminNav.firstChild); placed++;
    }

    // ADMIN — login page
    var loginBox = q('.login-box');
    if (loginBox) {
      var b2 = document.createElement('div'); b2.className = 'kb-lang-block';
      b2.appendChild(makeSwitcher()); loginBox.insertBefore(b2, loginBox.firstChild); placed++;
    }

    // Nothing matched → small floating switcher so the page still has one
    if (!placed) {
      var f = makeSwitcher('kb-lang-float'); document.body.appendChild(f);
    }
    refreshSwitchers();
  }

  /* First visit on the farmer website: big "choose your language" screen */
  function maybeChooser() {
    if (IS_ADMIN) return;
    var chosen = null;
    try { chosen = localStorage.getItem(CHOSEN_KEY); } catch (e) {}
    if (chosen) return;
    var pop = document.createElement('div');
    pop.className = 'kb-lang-pop';
    pop.setAttribute('data-no-i18n', '');
    pop.innerHTML = '<div class="box"><div style="font-size:2rem">🌾</div>' +
      '<h2>ભાષા પસંદ કરો · भाषा चुनें</h2><p>Choose your language</p>' +
      '<button class="opt" data-lang="gu">ગુજરાતી</button>' +
      '<button class="opt" data-lang="hi">हिन्दी</button>' +
      '<button class="opt" data-lang="en">English</button></div>';
    pop.addEventListener('click', function (ev) {
      var b = ev.target.closest && ev.target.closest('[data-lang]');
      if (!b) return;
      try { localStorage.setItem(CHOSEN_KEY, '1'); } catch (e) {}
      setLang(b.getAttribute('data-lang'));
      pop.remove();
    });
    document.body.appendChild(pop);
  }

  /* ───────── switching ───────── */
  function setLang(l) {
    if (!NAMES[l]) return;
    lang = l;
    try { localStorage.setItem(KEY, l); localStorage.setItem(CHOSEN_KEY, '1'); } catch (e) {}
    apply();
  }

  function apply() {
    document.documentElement.setAttribute('lang', lang);
    loadFont(lang);
    if (obs) obs.disconnect();
    walk(document);
    if (lang === 'en') stopObserver(); else { stopObserver(); startObserver(); }
    refreshSwitchers();
    try { document.dispatchEvent(new CustomEvent('kb-lang-change', { detail: { lang: lang } })); } catch (e) {}
  }

  /* confirm() / alert() pop-ups */
  var _confirm = window.confirm, _alert = window.alert;
  window.confirm = function (m) { return _confirm.call(window, tr(m, lang)); };
  window.alert = function (m) { return _alert.call(window, tr(m, lang)); };

  window.KhetBookLang = { set: setLang, get: function () { return lang; } };

  function init() {
    injectCSS();
    placeSwitchers();
    if (lang !== 'en') { document.documentElement.setAttribute('lang', lang); loadFont(lang); walk(document); startObserver(); }
    refreshSwitchers();
    maybeChooser();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
