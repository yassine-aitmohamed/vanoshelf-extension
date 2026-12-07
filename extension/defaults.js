const VS_KEY = 'vanoshelf';

const VS_PALETTE = ['#a8670f', '#16736f', '#3a58a8', '#7b4a9c', '#a8434f', '#5b7a16', '#8a6a2e', '#2f6f8f'];

const VS_THEMES = ['day', 'sepia', 'night'];

const VS_THEME_NAMES = { day: 'Day', sepia: 'Sepia', night: 'Night' };

const VS_WARM_LEVELS = [0, 0.07, 0.12, 0.17];

function vsDefaults() {
  return {
    cats: [
      { id: 'res', name: 'Research', color: '#16736f' },
      { id: 'thesis', name: 'Thesis', color: '#3a58a8' },
      { id: 'teach', name: 'Teaching', color: '#a8670f' },
      { id: 'talks', name: 'Talks', color: '#7b4a9c' },
      { id: 'admin', name: 'Admin', color: '#a8434f' }
    ],
    assign: {},
    hidden: [],
    seen: [],
    titles: {},
    discreet: false,
    theme: 'night',
    dark: true,
    warm: false,
    warmLevel: 2,
    showHidden: false,
    view: 'list',
    collapsed: false,
    groupsClosed: {}
  };
}

const VS_NIGHT_MAP = {
  '#a8670f': '#d9a25a',
  '#16736f': '#5fb8b0',
  '#3a58a8': '#93a8de',
  '#7b4a9c': '#bea0d6',
  '#a8434f': '#df8f97',
  '#5b7a16': '#a9c26e',
  '#8a6a2e': '#c8b48e',
  '#2f6f8f': '#7fb3cc'
};

const VS_SEPIA_MAP = {
  '#a8670f': '#9a5d12',
  '#16736f': '#1f6b64',
  '#3a58a8': '#3f5596',
  '#7b4a9c': '#73478d',
  '#a8434f': '#9c4046',
  '#5b7a16': '#55701c',
  '#8a6a2e': '#7d6130',
  '#2f6f8f': '#30667f'
};

function vsTheme(t) {
  if (t === true) return 'night';
  if (t === false) return 'day';
  return VS_THEMES.includes(t) ? t : 'night';
}

function vsColor(color, theme) {
  const t = vsTheme(theme);
  const k = String(color).toLowerCase();
  if (t === 'night') return VS_NIGHT_MAP[k] || color;
  if (t === 'sepia') return VS_SEPIA_MAP[k] || color;
  return color;
}

function vsNorm(title) {
  return String(title).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

const VS_KNOWN = {};

function vsLoad(stored) {
  const s = Object.assign(vsDefaults(), stored || {});
  if (!Array.isArray(s.cats)) s.cats = vsDefaults().cats;
  if (!Array.isArray(s.hidden)) s.hidden = [];
  if (!Array.isArray(s.seen)) s.seen = [];
  if (!s.assign || typeof s.assign !== 'object') s.assign = {};
  if (!s.titles || typeof s.titles !== 'object') s.titles = {};
  if (!s.groupsClosed || typeof s.groupsClosed !== 'object') s.groupsClosed = {};
  if (stored && !VS_THEMES.includes(stored.theme)) s.theme = stored.dark === false ? 'day' : 'night';
  s.theme = vsTheme(s.theme);
  s.dark = s.theme === 'night';
  s.warm = !!s.warm;
  s.warmLevel = Math.min(3, Math.max(1, Math.round(Number(s.warmLevel) || 2)));
  return s;
}
