(() => {
  'use strict';
  if (!/^\/project\/?$/.test(location.pathname)) return;

  const ID_RE = /^\/project\/([0-9a-f]{24})\/?$/;
  const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 5h16M4 12h16M4 19h10"/></svg>';
  const EYE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  const SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  const MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>';
  const BOOK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 6.5C10.2 5 7.6 4.5 4 4.5v13c3.6 0 6.2.5 8 2 1.8-1.5 4.4-2 8-2v-13c-3.6 0-6.2.5-8 2zM12 6.5v13"/></svg>';
  const CHEVRON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15l6-6 6 6"/></svg>';
  const THEME_ICONS = { day: SUN, sepia: BOOK, night: MOON };
  const EYE_OFF ='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6C3.8 8.4 2 12 2 12s3.5 7 10 7c1.9 0 3.6-.6 5-1.4M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';

  let S = vsLoad();
  let ready = false;
  let readyAt = 0;
  let filter = 'all';
  let timer = 0;
  let panel = null;
  let toolbar = null;
  let groupsEl = null;
  let groupsSig = '';
  let panelSig = '';
  let toolbarSig = '';
  let pop = null;
  let editing = false;
  let confirmDel = '';

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const catOf = (id) => S.cats.find((c) => c.id === id);
  const col = (c) => vsColor(c.color, S.theme);
  const isHidden = (id) => S.hidden.includes(id);
  const shown = (id) => !isHidden(id) || (S.showHidden && !S.discreet);
  const catKey = (id) => (S.assign[id] && catOf(S.assign[id]) ? S.assign[id] : 'none');
  const passFilter = (id) => filter === 'all' || catKey(id) === filter;
  const setCls = (el, name, on) => { if (el.classList.contains(name) !== on) el.classList.toggle(name, on); };
  const inUi = (el) => !!(el && el.closest && el.closest('.vs-ui'));

  function save() {
    chrome.storage.local.set({ [VS_KEY]: S });
  }

  chrome.storage.local.get(VS_KEY, (r) => {
    S = vsLoad(r && r[VS_KEY]);
    ready = true;
    readyAt = Date.now();
    schedule();
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes[VS_KEY]) return;
    const next = vsLoad(changes[VS_KEY].newValue);
    if (JSON.stringify(next) === JSON.stringify(S)) return;
    S = next;
    groupsSig = '';
    panelSig = '';
    toolbarSig = '';
    schedule();
  });

  function schedule() {
    if (timer) return;
    timer = setTimeout(run, 60);
  }

  /* ---------- dark page ---------- */

  function parseColor(str) {
    const m = String(str).match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  }

  function toHsl(c) {
    const r = c.r / 255, g = c.g / 255, b = c.b / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const l = (max + min) / 2;
    let h = 0, s = 0;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
    }
    return { h, s, l };
  }

  function withAlpha(hex, a) {
    if (a >= 0.999) return hex;
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a.toFixed(3)})`;
  }

  /*
   * Page tones. Neutral surfaces become warm, low-glare tones and near-black
   * text becomes a softer ink, so contrast stays readable (about 11:1 at night,
   * 10:1 in sepia) without the glare of pure white on black or black on white.
   */
  const TONES = {
    night: {
      bg: ['#232120', '#1c1b19', '#2a2826', '#33302d'],
      fg: ['#e2dbcf', '#b3ab9e', '#979084'],
      coloredBg: (h, s, a) => `hsla(${h},${Math.round(Math.min(s, 0.35) * 100)}%,17%,${a})`,
      coloredFg: (h, s, a) => `hsla(${h},${Math.round(Math.min(s, 0.6) * 100)}%,72%,${a})`
    },
    sepia: {
      bg: ['#f7f0e2', '#f1e7d4', '#e8dcc5', '#dccdb1'],
      fg: ['#3a3024', '#5e5141', '#7f705b'],
      coloredBg: null,
      coloredFg: null
    }
  };

  function toneBg(c, tone) {
    if (!c || c.a < 0.04) return null;
    const { h, s, l } = toHsl(c);
    if (l < 0.55) return null;
    if (s < 0.14 || l > 0.97) {
      let hex = tone.bg[3];
      if (l >= 0.985) hex = tone.bg[0];
      else if (l >= 0.94) hex = tone.bg[1];
      else if (l >= 0.86) hex = tone.bg[2];
      return withAlpha(hex, c.a);
    }
    if (l < 0.82 || !tone.coloredBg) return null;
    return tone.coloredBg(Math.round(h), s, c.a);
  }

  const TONE_FG = {};
  Object.values(TONES).forEach((t) => t.fg.forEach((hex, i) => {
    const n = parseInt(hex.slice(1), 16);
    TONE_FG[`${n >> 16},${(n >> 8) & 255},${n & 255}`] = i;
  }));

  function toneFg(c, tone) {
    if (!c || c.a < 0.04) return null;
    const known = TONE_FG[`${c.r},${c.g},${c.b}`];
    if (known !== undefined) return withAlpha(tone.fg[known], c.a);
    const { h, s, l } = toHsl(c);
    if (l >= 0.6) return null;
    if (s < 0.2 || (l < 0.35 && s < 0.4)) {
      let hex = tone.fg[2];
      if (l < 0.3) hex = tone.fg[0];
      else if (l < 0.45) hex = tone.fg[1];
      return withAlpha(hex, c.a);
    }
    return tone.coloredFg ? tone.coloredFg(Math.round(h), s, c.a) : null;
  }

  function lift(str) {
    if (S.theme !== 'night') return str;
    const c = parseColor(str);
    if (!c) return str;
    const { h, s, l } = toHsl(c);
    if (l >= 0.6 || s < 0.15) return str;
    return `hsl(${Math.round(h)},${Math.round(Math.min(s, 0.7) * 100)}%,70%)`;
  }

  const HOVERABLE = /^(TR|LI|A|BUTTON|LABEL|SUMMARY)$/;
  const DK_ATTRS = ['data-vsdk', 'data-vsdk-bg', 'data-vsdk-fg', 'data-vsdk-bd', 'data-vsdk-t', 'data-vsdk-c'];
  const ORIG = new WeakMap();

  function unmark(root) {
    const list = [root, ...root.querySelectorAll('[data-vsdk]')];
    list.forEach((el) => {
      ORIG.delete(el);
      DK_ATTRS.forEach((a) => el.removeAttribute(a));
      el.style.removeProperty('--vsdk-bg');
      el.style.removeProperty('--vsdk-fg');
    });
  }

  function readOrig(el) {
    const cs = getComputedStyle(el);
    const bgc = parseColor(cs.backgroundColor);
    let bd = false;
    for (const side of ['Top', 'Right', 'Bottom', 'Left']) {
      if (parseFloat(cs['border' + side + 'Width']) > 0) {
        const bc = parseColor(cs['border' + side + 'Color']);
        if (bc && bc.a > 0.04) {
          const t = toHsl(bc);
          if (t.l > 0.7 && t.s < 0.25) { bd = true; break; }
        }
      }
    }
    const clear = !bgc || bgc.a < 0.04;
    return {
      bg: bgc,
      fg: parseColor(cs.color),
      bd,
      tr: clear && (HOVERABLE.test(el.tagName) || /^(row|menuitem|option|button|tab)$/.test(el.getAttribute('role') || '')),
      cell: clear && /^(TD|TH)$/.test(el.tagName)
    };
  }

  function setAttr(el, name, on) {
    if (on) { if (!el.hasAttribute(name)) el.setAttribute(name, ''); } else if (el.hasAttribute(name)) el.removeAttribute(name);
  }

  function tonePass() {
    const tone = TONES[S.theme];
    if (!tone) return;
    const els = [document.body, ...document.body.querySelectorAll(`*:not([data-vsdk="${S.theme}"])`)]
      .filter((el) => el.getAttribute('data-vsdk') !== S.theme && !inUi(el));
    const fresh = els.filter((el) => !ORIG.has(el));
    const read = fresh.map((el) => [el, readOrig(el)]);
    read.forEach(([el, o]) => ORIG.set(el, o));
    els.forEach((el) => {
      const o = ORIG.get(el);
      if (!o) return;
      const bg = toneBg(o.bg, tone);
      const fg = toneFg(o.fg, tone);
      el.setAttribute('data-vsdk', S.theme);
      if (bg) el.style.setProperty('--vsdk-bg', bg); else el.style.removeProperty('--vsdk-bg');
      if (fg) el.style.setProperty('--vsdk-fg', fg); else el.style.removeProperty('--vsdk-fg');
      setAttr(el, 'data-vsdk-bg', !!bg);
      setAttr(el, 'data-vsdk-fg', !!fg);
      setAttr(el, 'data-vsdk-bd', o.bd);
      setAttr(el, 'data-vsdk-t', o.tr);
      setAttr(el, 'data-vsdk-c', o.cell);
    });
  }

  /* ---------- theme switching and warm filter ---------- */

  let appliedTheme = null;
  let fadeTimer = 0;
  let warmEl = null;

  function applyTheme() {
    const root = document.documentElement;
    if (S.theme === appliedTheme) return;
    if (appliedTheme !== null && !inTransition && !reducedMotion()) {
      setCls(root, 'vs-fade', true);
      clearTimeout(fadeTimer);
      fadeTimer = setTimeout(() => root.classList.remove('vs-fade'), 520);
    }
    appliedTheme = S.theme;
    setCls(root, 'vs-themed', S.theme !== 'day');
    VS_THEMES.forEach((t) => setCls(root, 'vs-' + t, S.theme === t));
  }

  function applyWarm() {
    const a = S.warm ? VS_WARM_LEVELS[S.warmLevel] : 0;
    if (!warmEl) {
      if (!a) return;
      warmEl = document.createElement('div');
      warmEl.className = 'vs-ui vs-warm';
      warmEl.setAttribute('aria-hidden', 'true');
    }
    if (!warmEl.isConnected) document.documentElement.appendChild(warmEl);
    const v = String(a);
    if (warmEl.style.getPropertyValue('--vs-warm-a') !== v) warmEl.style.setProperty('--vs-warm-a', v);
    setCls(warmEl, 'vs-warm-on', a > 0);
  }

  function reducedMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  /* ---------- project rows ---------- */

  function scan() {
    const out = [];
    const ids = new Set();
    document.querySelectorAll('a[href*="/project/"]').forEach((a) => {
      if (inUi(a)) return;
      let url;
      try { url = new URL(a.href, location.href); } catch (e) { return; }
      const m = url.pathname.match(ID_RE);
      if (!m || ids.has(m[1])) return;
      const row = a.closest('tr, [role="row"]');
      const title = (a.textContent || '').trim();
      if (!row || !title) return;
      ids.add(m[1]);
      const cell = a.closest('td, [role="cell"], [role="gridcell"]') || a.parentElement;
      out.push({ id: m[1], a, row, cell, title });
    });
    return out;
  }

  const ICON_TEXT = /^(close|clear|cancel|×|✕|x|more_vert|more_horiz|label|sell|check)$/i;

  const ICON_SEL = '[aria-hidden="true"], [class*="material"], [class*="icon"], .sr-only, .visually-hidden';

  function labelText(root) {
    let out = '';
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      const t = n.nodeValue.replace(/\s+/g, ' ').trim();
      if (!t || ICON_TEXT.test(t)) continue;
      const el = n.parentElement;
      if (!el || inUi(el) || el.closest(ICON_SEL)) continue;
      out += (out ? ' ' : '') + t;
    }
    return out;
  }

  function dotColor(branch) {
    const els = [branch, ...branch.querySelectorAll('*')];
    for (const el of els) {
      if (inUi(el)) continue;
      const cs = getComputedStyle(el);
      const tag = el.tagName.toLowerCase();
      if (tag === 'circle' || tag === 'svg' || tag === 'path') {
        const f = parseColor(cs.fill);
        if (f && f.a > 0.2 && toHsl(f).s > 0.15) return cs.fill;
        continue;
      }
      if ((el.textContent || '').trim()) continue;
      const own = el.style && el.style.backgroundColor;
      const raw = own || (el.hasAttribute('data-vsdk-bg') ? '' : cs.backgroundColor);
      const bg = parseColor(raw);
      if (bg && bg.a > 0.2) return raw;
    }
    return '';
  }

  function tagsOf(p) {
    const groups = new Map();
    const walker = document.createTreeWalker(p.cell, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) {
      const txt = n.nodeValue.replace(/\s+/g, ' ').trim();
      if (!txt || ICON_TEXT.test(txt)) continue;
      const el = n.parentElement;
      if (!el || p.a.contains(el) || inUi(el) || el.closest(ICON_SEL)) continue;
      let b = el;
      while (b.parentElement && b.parentElement !== p.cell && !b.parentElement.contains(p.a)
        && labelText(b.parentElement) === labelText(b)) b = b.parentElement;
      if (b.contains(p.a)) continue;
      const g = groups.get(b) || [];
      g.push(txt);
      groups.set(b, g);
    }
    const out = [];
    const seen = new Set();
    groups.forEach((parts, b) => {
      const txt = parts.join(' ').trim();
      if (!txt || seen.has(txt)) return;
      seen.add(txt);
      out.push({ txt, color: dotColor(b) });
    });
    return out;
  }

  function tagsHtml(tags) {
    return tags.map((t) => {
      const c = t.color || '#8b958f';
      return `<span class="vs-tag"><b style="background:${esc(lift(c))}"></b>${esc(t.txt)}</span>`;
    }).join('');
  }

  function cellHtml(id, title, tags) {
    return `<a class="vs-title" href="/project/${id}">${esc(title)}</a>` +
      `<span class="vs-tags">${tagsHtml(tags)}</span>` +
      `<span class="vs-fieldcol">${chipHtml(id)}</span>` +
      eyeHtml(id);
  }

  function metaOf(p) {
    const cells = Array.from(p.row.children).filter((c) => c === p.cell || (c.matches('td, th, [role="cell"], [role="gridcell"]') && getComputedStyle(c).display !== 'none'));
    const i = cells.indexOf(p.cell);
    const texts = (i >= 0 ? cells.slice(i + 1) : [])
      .map((c) => (c.innerText || c.textContent || '').replace(/\s+/g, ' ').trim())
      .filter(Boolean);
    return { owner: texts[0] || '', modified: texts[1] || '' };
  }

  function chipHtml(id) {
    const c = catOf(catKey(id));
    if (c) {
      return `<button type="button" class="vs-chip" data-act="chip" data-id="${id}" style="color:${esc(col(c))}" title="Change field"><span class="vs-sw"></span>${esc(c.name)}</button>`;
    }
    return `<button type="button" class="vs-chip vs-chip-none" data-act="chip" data-id="${id}" title="Choose a field">+ field</button>`;
  }

  function eyeHtml(id) {
    const h = isHidden(id);
    const label = h ? 'Show this project' : 'Hide this project';
    return `<button type="button" class="vs-eye" data-act="eye" data-id="${id}" title="${label}" aria-label="${label}">${h ? EYE_OFF : EYE}</button>`;
  }

  function applyRow(p) {
    setCls(p.row, 'vs-row', true);
    setCls(p.a, 'vs-title', true);
    setCls(p.row, 'vs-is-hidden', isHidden(p.id));
    setCls(p.row, 'vs-gone', !(shown(p.id) && passFilter(p.id)));
    setCls(p.cell, 'vs-cell', true);
    let ctl = p.cell.querySelector(':scope > .vs-ctl');
    if (ctl && ctl.dataset.id !== p.id) { ctl.remove(); ctl = null; }
    if (!ctl) {
      ctl = document.createElement('div');
      ctl.className = 'vs-ui vs-ctl vs-grid';
      ctl.dataset.id = p.id;
      p.cell.appendChild(ctl);
    }
    const tags = tagsOf(p);
    const c = catOf(catKey(p.id));
    const sig = JSON.stringify([p.title, tags, catKey(p.id), c ? c.name + col(c) : '', isHidden(p.id), S.theme]);
    if (ctl.dataset.sig !== sig) {
      ctl.dataset.sig = sig;
      ctl.innerHTML = cellHtml(p.id, p.title, tags);
    }
  }

  /* ---------- sidebar panel ---------- */

  function findMount() {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (/organi[sz]e\s+tags/i.test(n.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP)
    });
    const t = walker.nextNode();
    if (!t || !t.parentElement || inUi(t.parentElement)) return null;
    let sec = t.parentElement;
    for (let i = 0; i < 6 && sec.parentElement && sec.parentElement !== document.body; i++) {
      if (sec.querySelector('ul, ol, [role="list"]') || /uncategori[sz]ed/i.test(sec.textContent)) break;
      sec = sec.parentElement;
    }
    const r = sec.getBoundingClientRect();
    if (r.width > 460 || r.left > window.innerWidth / 2) return null;
    return sec;
  }

  function buildPanel() {
    const el = document.createElement('div');
    el.className = 'vs-ui vs-panel';
    el.innerHTML = `
      <div class="vs-head">
        <strong>${ICON}VanoShelf <span class="vs-ver">v${esc(chrome.runtime.getManifest().version)}</span></strong>
        <span class="vs-hbtns">
          <button type="button" class="vs-min vs-mode" data-act="mode"></button>
          <button type="button" class="vs-min vs-fold" data-act="min" title="Collapse" aria-label="Collapse">${CHEVRON}</button>
        </span>
      </div>
      <div class="vs-body"><div class="vs-inner">
        <div class="vs-lbl"><span>Fields</span><button type="button" class="vs-edit vs-nod" data-act="edit" aria-pressed="false">Edit</button></div>
        <div class="vs-cats"></div>
        <form class="vs-add vs-nod">
          <input type="text" placeholder="New category" maxlength="28" aria-label="New category">
          <button type="submit">Add</button>
        </form>
        <div class="vs-lbl"><span>Display</span></div>
        <div class="vs-themes" role="radiogroup" aria-label="Theme">
          ${VS_THEMES.map((t) => `<button type="button" role="radio" aria-checked="false" data-act="theme" data-t="${t}">${THEME_ICONS[t]}<span>${VS_THEME_NAMES[t]}</span></button>`).join('')}
        </div>
        <button type="button" class="vs-switch" role="switch" aria-checked="false" data-act="toggle" data-k="warm"><span>Warm filter</span><span class="vs-track"></span></button>
        <button type="button" class="vs-switch vs-nod" role="switch" aria-checked="false" data-act="toggle" data-k="showHidden"><span>Show hidden projects</span><span class="vs-track"></span></button>
        <button type="button" class="vs-switch" role="switch" aria-checked="false" data-act="toggle" data-k="discreet"><span>Discreet mode</span><span class="vs-track"></span></button>
        <div class="vs-hint">Sepia and Night soften the whole page for long sessions. Warm filter cuts blue light; set its strength in the toolbar popup. Discreet mode (Alt+Shift+D) removes hidden projects and blurs titles except under your cursor.</div>
      </div></div>`;
    el.querySelector('.vs-add').addEventListener('submit', (e) => {
      e.preventDefault();
      const input = e.currentTarget.querySelector('input');
      const name = input.value.trim();
      if (!name) return;
      S.cats.push({ id: 'c' + Date.now().toString(36), name, color: VS_PALETTE[S.cats.length % VS_PALETTE.length] });
      input.value = '';
      save();
    });
    el.addEventListener('change', (e) => {
      const input = e.target.closest('.vs-ename');
      if (!input) return;
      const c = catOf(input.dataset.c);
      const name = input.value.trim();
      if (!c) return;
      if (!name || name === c.name) { input.value = c.name; return; }
      c.name = name;
      save();
    });
    el.addEventListener('keydown', (e) => {
      e.stopPropagation();
      const input = e.target.closest('.vs-ename');
      if (!input) return;
      if (e.key === 'Enter') { e.preventDefault(); input.blur(); }
      if (e.key === 'Escape') {
        const c = catOf(input.dataset.c);
        if (c) input.value = c.name;
        input.blur();
      }
    });
    el.addEventListener('focusout', () => schedule());
    return el;
  }

  function mountPanel(rows) {
    if (!panel) panel = buildPanel();
    const host = panel.parentElement && panel.parentElement.classList.contains('vs-li') ? panel.parentElement : panel;
    if (!host.isConnected || panel.classList.contains('vs-float')) {
      const sec = findMount();
      if (sec) {
        panel.classList.remove('vs-float');
        if (sec.parentElement && /^(UL|OL)$/.test(sec.parentElement.tagName)) {
          const li = document.createElement('li');
          li.className = 'vs-ui vs-li';
          li.appendChild(panel);
          sec.after(li);
        } else {
          sec.after(panel);
        }
      } else if (!host.isConnected && Date.now() - readyAt > 2500) {
        panel.classList.add('vs-float');
        document.body.appendChild(panel);
      }
    }
    renderPanel(rows);
  }

  function renderPanel(rows) {
    const base = rows.filter((p) => shown(p.id));
    const counts = { all: base.length, none: 0 };
    S.cats.forEach((c) => { counts[c.id] = 0; });
    base.forEach((p) => { counts[catKey(p.id)] = (counts[catKey(p.id)] || 0) + 1; });
    const items = [{ id: 'all', name: 'All projects', color: '' }]
      .concat(S.cats.map((c) => ({ id: c.id, name: c.name, color: col(c) })))
      .concat([{ id: 'none', name: 'Uncategorized', color: 'var(--vs-soft)' }]);
    const sig = JSON.stringify([items, counts, filter, editing, confirmDel]);
    const typing = panel.querySelector('.vs-ename:focus');
    if (sig !== panelSig && !typing) {
      panelSig = sig;
      panel.querySelector('.vs-cats').innerHTML = editing
        ? (S.cats.map((c) => `
          <div class="vs-cat vs-erow">
            <button type="button" class="vs-sw vs-swb" data-act="color" data-c="${esc(c.id)}" style="background:${esc(col(c))}" title="Change colour" aria-label="Change colour of ${esc(c.name)}"></button>
            <input type="text" class="vs-ename" data-c="${esc(c.id)}" value="${esc(c.name)}" maxlength="28" aria-label="Field name">
            <button type="button" class="vs-del${confirmDel === c.id ? ' vs-confirm' : ''}" data-act="del" data-c="${esc(c.id)}" title="Delete field">${confirmDel === c.id ? 'Delete?' : '&times;'}</button>
          </div>`).join('') || '<div class="vs-empty-cats">No fields yet.</div>')
        : items.map((it) => `
        <button type="button" class="vs-cat${filter === it.id ? ' vs-on' : ''}" data-act="filter" data-f="${esc(it.id)}">
          <span class="vs-sw${it.id === 'all' ? ' vs-sw-all' : ''}" style="background:${it.id === 'all' ? 'transparent' : esc(it.color)}"></span>
          <span class="vs-cname">${esc(it.name)}</span><span class="vs-n">${counts[it.id] || 0}</span>
        </button>`).join('');
    }
    const mb = panel.querySelector('.vs-mode');
    const next = nextTheme();
    const ml = `Theme: ${VS_THEME_NAMES[S.theme]}. Switch to ${VS_THEME_NAMES[next]}`;
    if (mb.title !== ml) {
      mb.title = ml;
      mb.setAttribute('aria-label', ml);
      mb.innerHTML = THEME_ICONS[S.theme];
    }
    const tg = panel.querySelector('.vs-themes');
    const ti = String(VS_THEMES.indexOf(S.theme));
    if (tg.style.getPropertyValue('--vs-ti') !== ti) tg.style.setProperty('--vs-ti', ti);
    panel.querySelectorAll('[data-act="theme"]').forEach((b) => {
      const v = String(b.dataset.t === S.theme);
      if (b.getAttribute('aria-checked') !== v) b.setAttribute('aria-checked', v);
    });
    const fb = panel.querySelector('.vs-fold');
    const fl = S.collapsed ? 'Expand' : 'Collapse';
    if (fb.title !== fl) { fb.title = fl; fb.setAttribute('aria-label', fl); fb.setAttribute('aria-expanded', String(!S.collapsed)); }
    const eb = panel.querySelector('.vs-edit');
    eb.textContent = editing ? 'Done' : 'Edit';
    eb.setAttribute('aria-pressed', String(editing));
    setCls(panel, 'vs-editing', editing);
    setCls(panel, 'vs-collapsed', !!S.collapsed);
    panel.querySelectorAll('[data-act="toggle"]').forEach((b) => {
      const v = String(!!S[b.dataset.k]);
      if (b.getAttribute('aria-checked') !== v) b.setAttribute('aria-checked', v);
    });
  }

  /* ---------- toolbar above the list ---------- */

  function mountToolbar(table) {
    if (!toolbar) {
      toolbar = document.createElement('div');
      toolbar.className = 'vs-ui vs-toolbar';
      toolbar.innerHTML = `
        <div class="vs-seg" role="group" aria-label="View">
          <button type="button" data-act="view" data-view="list">List</button>
          <button type="button" data-act="view" data-view="group">By field</button>
        </div>
        <div class="vs-status"></div>
        <div class="vs-banner">Discreet mode on · hover over a title to read it</div>`;
      toolbarSig = '';
    }
    if (!table) { toolbar.remove(); return; }
    const anchor = groupsEl && groupsEl.isConnected ? groupsEl : table;
    if (!toolbar.isConnected || toolbar.nextElementSibling !== anchor) anchor.before(toolbar);
    const nh = S.hidden.length;
    const sig = JSON.stringify([S.view, nh, S.showHidden, S.discreet]);
    if (sig === toolbarSig) return;
    toolbarSig = sig;
    toolbar.querySelectorAll('[data-view]').forEach((b) => setCls(b, 'vs-on', b.dataset.view === S.view));
    toolbar.querySelector('.vs-status').innerHTML = nh && !S.discreet
      ? `<span class="vs-pill">${nh} hidden</span><span>${S.showHidden ? 'shown hatched' : 'removed from this page'}</span>`
      : '';
  }

  /* ---------- grouped view ---------- */

  function itemHtml(p, meta, tags, enter) {
    const anim = enter >= 0 ? ` vs-enter" style="--vs-i:${Math.min(enter, 12)}` : '';
    return `<div class="vs-gitem${isHidden(p.id) ? ' vs-is-hidden' : ''}${anim}">
      <span class="vs-cbx" aria-hidden="true"></span>
      <div class="vs-grid">${cellHtml(p.id, p.title, tags)}</div>
      <div class="vs-gmeta">${esc(meta.owner)}</div>
      <div class="vs-gmeta">${esc(meta.modified)}</div>
    </div>`;
  }

  function tableOf(rows) {
    return rows.length ? (rows[0].row.closest('table') || rows[0].row.parentElement) : null;
  }

  function renderGroups(rows, table) {
    if (S.view !== 'group' || !table) {
      document.querySelectorAll('.vs-table-off').forEach((t) => t.classList.remove('vs-table-off'));
      if (groupsEl) { groupsEl.remove(); groupsEl = null; groupsSig = ''; }
      return;
    }
    document.querySelectorAll('.vs-table-off').forEach((t) => { if (t !== table) t.classList.remove('vs-table-off'); });
    setCls(table, 'vs-table-off', true);
    if (!groupsEl) {
      groupsEl = document.createElement('div');
      groupsEl.className = 'vs-ui vs-groups';
      groupsSig = '';
    }
    if (!groupsEl.isConnected || groupsEl.nextElementSibling !== table) table.before(groupsEl);

    const list = rows.filter((p) => shown(p.id) && passFilter(p.id)).map((p) => ({ p, meta: metaOf(p), tags: tagsOf(p) }));
    const groups = S.cats.map((c) => ({ c: { id: c.id, name: c.name, color: col(c) }, items: list.filter((x) => catKey(x.p.id) === c.id) })).filter((g) => g.items.length);
    const rest = list.filter((x) => catKey(x.p.id) === 'none');
    if (rest.length) groups.push({ c: { id: 'none', name: 'Uncategorized', color: 'var(--vs-soft)' }, items: rest });

    const sig = JSON.stringify([S.theme, S.groupsClosed, S.hidden, groups.map((g) => [g.c, g.items.map((x) => [x.p.id, x.p.title, x.meta, x.tags])])]);
    if (sig === groupsSig) return;
    groupsSig = sig;

    let html = '<div class="vs-ghead-row"><span class="vs-cbx" aria-hidden="true"></span><span>Title</span><span>Owner</span><span>Last modified</span></div>';
    if (!groups.length) html += '<div class="vs-empty">No projects in this view.</div>';
    groups.forEach((g) => {
      const closed = !!S.groupsClosed[g.c.id];
      html += `<button type="button" class="vs-ghead${closed ? ' vs-closed' : ''}" data-act="group" data-g="${esc(g.c.id)}" style="--vs-gc:${esc(g.c.color)}" aria-expanded="${!closed}">
        <span>${esc(g.c.name)}</span><span class="vs-n">${g.items.length}</span><span class="vs-car">▾</span></button>`;
      if (!closed) {
        const enter = justOpened === g.c.id;
        html += g.items.map((x, i) => itemHtml(x.p, x.meta, x.tags, enter ? i : -1)).join('');
      }
    });
    justOpened = '';
    groupsEl.innerHTML = html;
  }

  /* ---------- field picker ---------- */

  function closePop() {
    if (pop) { pop.remove(); pop = null; }
  }

  function openPop(btn, id) {
    closePop();
    pop = document.createElement('div');
    pop.className = 'vs-ui vs-pop';
    pop.innerHTML = S.cats.map((c) => `
      <button type="button" class="vs-cat${catKey(id) === c.id ? ' vs-on' : ''}" data-act="set" data-id="${id}" data-cat="${esc(c.id)}">
        <span class="vs-sw" style="background:${esc(col(c))}"></span><span class="vs-cname">${esc(c.name)}</span></button>`).join('') +
      `<button type="button" class="vs-cat" data-act="set" data-id="${id}" data-cat=""><span class="vs-sw" style="background:var(--vs-soft)"></span><span class="vs-cname">Remove field</span></button>`;
    document.body.appendChild(pop);
    const r = btn.getBoundingClientRect();
    const w = pop.offsetWidth;
    const left = Math.max(8, Math.min(r.left, document.documentElement.clientWidth - w - 8));
    pop.style.left = (left + window.scrollX) + 'px';
    pop.style.top = (r.bottom + window.scrollY + 6) + 'px';
    const first = pop.querySelector('button');
    if (first) first.focus();
  }

  /* ---------- smooth updates ---------- */

  let justOpened = '';
  let inTransition = false;

  const canMorph = () => typeof document.startViewTransition === 'function' && !reducedMotion() && !document.hidden;

  function nextTheme() {
    return VS_THEMES[(VS_THEMES.indexOf(S.theme) + 1) % VS_THEMES.length];
  }

  function flush(update) {
    update();
    clearTimeout(timer);
    inTransition = true;
    try { run(); } finally { inTransition = false; }
  }

  function smooth(update) {
    if (!canMorph()) { flush(update); return; }
    const root = document.documentElement;
    try {
      setCls(root, 'vs-vt', true);
      const t = document.startViewTransition(() => flush(update));
      t.finished.finally(() => root.classList.remove('vs-vt'));
    } catch (err) {
      root.classList.remove('vs-vt');
      flush(update);
    }
  }

  function switchTheme(theme, origin) {
    const update = () => { S.theme = theme; S.dark = theme === 'night'; save(); };
    if (!canMorph()) { flush(update); return; }
    const root = document.documentElement;
    const r = origin.getBoundingClientRect();
    const x = Math.round(r.left + r.width / 2);
    const y = Math.round(r.top + r.height / 2);
    const R = Math.ceil(Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y)));
    try {
      setCls(root, 'vs-vt-theme', true);
      const t = document.startViewTransition(() => flush(update));
      t.ready.then(() => {
        root.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${R}px at ${x}px ${y}px)`] },
          { duration: 560, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', pseudoElement: '::view-transition-new(root)' }
        );
      }).catch(() => {});
      t.finished.finally(() => root.classList.remove('vs-vt-theme'));
    } catch (err) {
      root.classList.remove('vs-vt-theme');
      flush(update);
    }
  }

  document.addEventListener('click', (e) => {
    if (!inUi(e.target)) { closePop(); return; }
    e.stopPropagation();
    const b = e.target.closest('[data-act]');
    const act = b ? b.dataset.act : '';
    if (confirmDel && act !== 'del') { confirmDel = ''; panelSig = ''; schedule(); }
    if (!b) return;
    e.preventDefault();
    if (act === 'edit') { editing = !editing; confirmDel = ''; panelSig = ''; run(); return; }
    if (act === 'color') {
      const c = catOf(b.dataset.c);
      if (!c) return;
      const i = VS_PALETTE.indexOf(c.color);
      c.color = VS_PALETTE[(i + 1) % VS_PALETTE.length];
      save();
      return;
    }
    if (act === 'del') {
      const id = b.dataset.c;
      if (confirmDel !== id) { confirmDel = id; panelSig = ''; run(); return; }
      confirmDel = '';
      S.cats = S.cats.filter((c) => c.id !== id);
      Object.keys(S.assign).forEach((p) => { if (S.assign[p] === id) delete S.assign[p]; });
      delete S.groupsClosed[id];
      if (filter === id) filter = 'all';
      save();
      return;
    }
    if (act === 'filter') {
      if (filter === b.dataset.f) return;
      smooth(() => { filter = b.dataset.f; panelSig = ''; groupsSig = ''; });
      return;
    }
    if (act === 'view') {
      if (S.view === b.dataset.view) return;
      smooth(() => { S.view = b.dataset.view; save(); });
      return;
    }
    if (act === 'mode' || act === 'theme') {
      const t = act === 'mode' ? nextTheme() : b.dataset.t;
      if (t !== S.theme) switchTheme(t, b);
      return;
    }
    if (act === 'min') { S.collapsed = !S.collapsed; save(); run(); return; }
    if (act === 'toggle') { S[b.dataset.k] = !S[b.dataset.k]; save(); run(); return; }
    if (act === 'chip') { openPop(b, b.dataset.id); return; }
    if (act === 'eye') {
      const id = b.dataset.id;
      const hide = !isHidden(id);
      const vanish = hide && !(S.showHidden && !S.discreet);
      const update = () => { S.hidden = hide ? S.hidden.concat(id) : S.hidden.filter((x) => x !== id); save(); };
      if (vanish) smooth(update); else { update(); run(); }
      return;
    }
    if (act === 'set') {
      closePop();
      const update = () => {
        if (b.dataset.cat) S.assign[b.dataset.id] = b.dataset.cat;
        else delete S.assign[b.dataset.id];
        save();
      };
      if (S.view === 'group' || filter !== 'all') smooth(update); else { update(); run(); }
      return;
    }
    if (act === 'group') {
      const g = b.dataset.g;
      if (S.groupsClosed[g]) { delete S.groupsClosed[g]; justOpened = g; } else S.groupsClosed[g] = true;
      save();
      run();
    }
  }, true);

  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePop(); });
  window.addEventListener('resize', closePop);

  /* ---------- column alignment ---------- */

  let alignSig = '';
  function textWidth(el) {
    const r = document.createRange();
    r.selectNodeContents(el);
    return r.getBoundingClientRect().width;
  }

  function align() {
    const grids = [...document.querySelectorAll('.vs-grid')].filter((g) => g.offsetParent);
    if (!grids.length) return;
    let maxT = 0, maxG = 0, maxC = 0, width = Infinity;
    grids.forEach((g) => {
      const t = g.querySelector('.vs-title');
      const tg = g.querySelector('.vs-tags');
      const ch = g.querySelector('.vs-chip');
      if (t) maxT = Math.max(maxT, textWidth(t));
      if (tg && tg.firstElementChild) {
        const a = tg.firstElementChild.getBoundingClientRect();
        const b = tg.lastElementChild.getBoundingClientRect();
        maxG = Math.max(maxG, b.right - a.left);
      }
      if (ch) maxC = Math.max(maxC, textWidth(ch) + 26);
      width = Math.min(width, g.clientWidth);
    });
    const gap = 14;
    const room = width - maxG - maxC - 28 - gap * 3;
    const tw = Math.max(140, Math.min(Math.ceil(maxT) + 2, Math.floor(room)));
    const gw = Math.ceil(maxG);
    const cw = Math.ceil(maxC);
    const sig = tw + '|' + gw + '|' + cw;
    if (sig === alignSig) return;
    alignSig = sig;
    const root = document.documentElement.style;
    root.setProperty('--vs-tw', tw + 'px');
    root.setProperty('--vs-gw', gw + 'px');
    root.setProperty('--vs-cw', cw + 'px');
  }

  window.addEventListener('resize', () => { alignSig = ''; schedule(); });

  /* ---------- main loop ---------- */

  function run() {
    timer = 0;
    if (!ready) return;
    const root = document.documentElement;
    setCls(root, 'vs-discreet', !!S.discreet);
    applyTheme();
    applyWarm();
    if (filter !== 'all' && filter !== 'none' && !catOf(filter)) filter = 'all';
    const rows = scan();
    let dirty = false;
    const seen = new Set(S.seen);
    rows.forEach((p) => {
      if (!seen.has(p.id)) {
        seen.add(p.id);
        S.seen.push(p.id);
        dirty = true;
        if (!S.assign[p.id]) {
          const k = VS_KNOWN[vsNorm(p.title)];
          if (k && catOf(k)) S.assign[p.id] = k;
        }
      }
      if (S.titles[p.id] !== p.title) { S.titles[p.id] = p.title; dirty = true; }
    });
    tonePass();
    rows.forEach(applyRow);
    mountPanel(rows);
    const table = tableOf(rows);
    renderGroups(rows, table);
    mountToolbar(table);
    align();
    if (dirty) save();
  }

  const isOurs = (n) => n.nodeType === 1 && n.classList && n.classList.contains('vs-ui');
  const foreignTokens = (v) => String(v || '').split(/\s+/).filter((t) => t && !t.startsWith('vs-')).sort().join(' ');

  new MutationObserver((muts) => {
    let relevant = false;
    for (const m of muts) {
      if (m.type === 'attributes') {
        const t = m.target;
        if (inUi(t)) continue;
        if (foreignTokens(m.oldValue) === foreignTokens(t.getAttribute('class'))) continue;
        if (t.hasAttribute && (t.hasAttribute('data-vsdk') || t.querySelector('[data-vsdk]'))) unmark(t);
        relevant = true;
        continue;
      }
      if (m.target.nodeType === 1 && inUi(m.target)) continue;
      const nodes = [...m.addedNodes, ...m.removedNodes];
      if (nodes.length && nodes.every(isOurs)) continue;
      relevant = true;
    }
    if (relevant) schedule();
  }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true });

  setTimeout(schedule, 2700);
})();
