/* Go Ride — core.js : État de l'appli (S), valeurs par défaut (DEF), stockage local, petites fonctions utilitaires (esc, toast, dates…). */
/* Go Ride V2 — interface (tourne dans la WebView Android, ou dans un navigateur pour les tests) */
var N = window.Native || null;
var KEY = 'gomoto-v2';
var ACCENTS = [
  ['Or sable', '#F2C46D'],
  ['Orange brûlé', '#E2742B'],
  ['Kaki', '#6F7D55'],
  ['Terracotta', '#C4562E'],
  ['Ocre', '#D9A441'],
  ['Orange', '#FF7A1A'],
  ['Vert', '#6BAF5B'],
  ['Bleu', '#3D9BFF'],
  ['Violet', '#A77BFF'],
  ['Rose', '#FF5FA2'],
  ['Jaune', '#FFC21A'],
  ['Rouge', '#FF4D4D'],
  ['Turquoise', '#22D3C5'],
  ['Pêche', '#FFC9A8'],
  ['Menthe', '#A8F0C8'],
  ['Ciel', '#A9D4FF'],
  ['Lavande', '#D2C2FF'],
  ['Rose pâle', '#FFC2DA'],
  ['Citron', '#FFF1A1'],
  ['Sable', '#E9D8B8'],
  ['Blanc', '#F4F4F2']
];
var BIKE_COLORS = ['#FF7A1A', '#D93636', '#1F5FBF', '#2E8B57', '#F2F2EA', '#151515', '#FFC21A', '#7D828A', '#6C3FB5'];
var THEMES = [
  ['sable', 'Sable', '🏜️'],
  ['clair', 'Clair', '☀️'],
  ['sombre', 'Sombre', '🌙'],
  ['auto', 'Auto', '📱']
];
var TYPES = [
  ['roadster', 'Roadster'],
  ['sportive', 'Sportive'],
  ['trail', 'Trail'],
  ['custom', 'Custom'],
  ['scooter', 'Scooter']
];
var PERMIS2 = [
  ['AM', 'AM', 'Cyclo, voiturette'],
  ['A1', 'A1', 'Moto 125'],
  ['A2', 'A2', 'Moto 35 kW'],
  ['A', 'A', 'Moto toutes cylindrées'],
  ['B', 'B', 'Voiture, van'],
  ['B96', 'B96', 'Remorque (B + 7 h)'],
  ['BE', 'BE', 'Remorque lourde'],
  ['C1', 'C1', 'Camion léger'],
  ['C', 'C', 'Poids lourd'],
  ['D', 'D', 'Bus']
];
function licCard() {
  var PL = licList();
  return (
    '<div class="card"><h2>Mes permis</h2><div class="muted">Coche tes permis et mets la date d\u2019obtention de chacun.</div>' +
    PERMIS2.map(function (p) {
      var on = p[0] in PL;
      return (
        '<div class="permrow' +
        (on ? ' on' : '') +
        '"><button type="button" class="permck" data-perm="' +
        p[0] +
        '"><i>' +
        (on ? '✓' : '') +
        '</i><b>' +
        p[1] +
        '</b><span>' +
        p[2] +
        '</span></button>' +
        (on
          ? '<span class="permst"><button type="button" class="chip' +
            (PL[p[0]] === 'encours' ? ' on' : '') +
            '" data-permst="' +
            p[0] +
            '">En cours</button>' +
            (PL[p[0]] === 'encours'
              ? ''
              : '<button type="button" class="btn ghost permdt" data-dwheel="rider.permisList.' +
                p[0] +
                '">' +
                (PL[p[0]]
                  ? new Date(PL[p[0]] + 'T12:00').toLocaleDateString('fr-FR', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric'
                    })
                  : 'Obtenu le…') +
                '</button>') +
            '</span>'
          : '') +
        '</div>'
      );
    }).join('') +
    '<div class="muted" id="jp">' +
    jeunePermis() +
    ' ' +
    permSum() +
    '</div></div>'
  );
}
function licList() {
  var r = S.rider;
  if (!r.permisList || typeof r.permisList !== 'object') {
    r.permisList = {};
    var m = { A: 'A', A2: 'A2', A1: 'A1', AM: 'AM', 'B + 125': 'B' }[r.permis];
    if (m && (r.permisDate || r.permis)) r.permisList[m] = r.permisDate || '';
  }
  return r.permisList;
}
function licSync() {
  var L = licList(),
    r = S.rider,
    moto = ['A', 'A2', 'A1', 'AM'].filter(function (k) {
      return k in L && L[k] !== 'encours';
    })[0];
  if (moto) {
    r.permis = moto;
    r.permisDate = L[moto] || '';
  } else if ('B' in L && L.B !== 'encours') {
    r.permis = 'B + 125';
    r.permisDate = L.B || '';
  } else {
    r.permis = '';
    r.permisDate = '';
  }
}
function yrsSince(d) {
  if (!d || d === 'encours') return null;
  var y = (Date.now() - new Date(d)) / 31557600000;
  return y < 0 ? null : Math.floor(y);
}
function permSum() {
  var L = licList(),
    k = Object.keys(L);
  if (!k.length) return '';
  var moto = ['A', 'A2', 'A1'].filter(function (x) {
      return x in L;
    })[0],
    ym = moto ? yrsSince(L[moto]) : null,
    yb = 'B' in L ? yrsSince(L.B) : null;
  return (
    'Permis ' +
    k
      .map(function (x) {
        return L[x] === 'encours' ? x + ' (en cours)' : x;
      })
      .join(', ') +
    (ym != null ? ' · ' + ym + ' an' + (ym > 1 ? 's' : '') + ' de moto' : '') +
    (yb != null ? ' · ' + yb + ' an' + (yb > 1 ? 's' : '') + ' de voiture' : '')
  );
}

var DEF = {
  account: null,
  mode: null,
  accent: '#F2C46D',
  theme: 'sable',
  da: 3,
  onboarded: false,
  rider: { prenom: '', nom: '', naissance: '', tel: '', permis: '', permisDate: '', experience: '' },
  addr: {
    home: { label: '', lat: null, lon: null },
    work: { label: '', lat: null, lon: null },
    other: { label: '', lat: null, lon: null }
  },
  recents: [],
  medical: { sang: '', allergies: '', traitement: '', urgenceNom: '', urgenceTel: '' },
  contacts: [],
  alix: { name: '', phone: '' },
  playlist: '',
  alertMin: 30,
  bike: {
    marque: '',
    modele: '',
    annee: '',
    cylindree: '',
    type: 'roadster',
    couleur: '#FF7A1A',
    km: 0,
    plaque: '',
    achat: '',
    reservoir: 15,
    autonomie: 250
  },
  maint: { chaine: { every: 600, last: 0 }, vidange: { every: 6000, last: 0 }, pneus: { every: 10000, last: 0 } },
  entretien: [],
  checks: { pression: '', plein: 0 },
  dates: { assurance: '', ct: '' },
  costs: [],
  trips: [],
  current: null,
  rides: [],
  parking: null,
  rdv: { lieu: '', heure: '' }
};

function clone(o) {
  return JSON.parse(JSON.stringify(o));
}
function merge(a, b) {
  for (var k in b) {
    if (
      b[k] &&
      typeof b[k] === 'object' &&
      !Array.isArray(b[k]) &&
      a[k] &&
      typeof a[k] === 'object' &&
      !Array.isArray(a[k])
    )
      merge(a[k], b[k]);
    else a[k] = b[k];
  }
  return a;
}
function load() {
  var raw = null;
  try {
    raw = N && N.load ? N.load() : localStorage.getItem(KEY);
  } catch (e) {}
  var s = clone(DEF);
  try {
    if (raw) merge(s, JSON.parse(raw));
  } catch (e) {}
  return s;
}
__mark('app.js');
var S = load();
__mark(
  'données chargées (' +
    (function () {
      try {
        return Math.round(JSON.stringify(S).length / 1024);
      } catch (e) {
        return '?';
      }
    })() +
    ' Ko)'
);
function save() {
  var j = JSON.stringify(S);
  try {
    if (N && N.save) N.save(j);
    else localStorage.setItem(KEY, j);
  } catch (e) {
    toast('Sauvegarde impossible');
  }
}

var view = 'auth',
  step = 0,
  W = null,
  NP = null,
  viewer = null,
  npTimer = null,
  authErr = '';
var $ = function (s) {
  return document.querySelector(s);
};
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
function toast(t, ms) {
  var d = $('#toast');
  d.textContent = t;
  d.style.display = 'block';
  clearTimeout(toast.t);
  if (ms !== 0)
    toast.t = setTimeout(function () {
      d.style.display = 'none';
    }, ms || 2600);
}
function isNight() {
  try {
    if (N && N.isNight) return !!N.isNight();
  } catch (e) {}
  return !!(window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
}
function curTheme() {
  var t = S.theme;
  if (t === 'noir' || t === 'gris') t = 'sombre';
  if (t === 'beige') t = 'clair';
  if (t !== 'clair' && t !== 'sombre' && t !== 'sable') t = isNight() ? 'sombre' : 'clair';
  return t;
}
function setAccent() {
  if (S.da !== 3) {
    S.da = 3;
    S.accent = '#F2C46D';
    S.theme = 'sable';
    try {
      save();
    } catch (e) {}
  }
  if (S.bike && !S.bike.vid) S.bike.vid = 'v' + Date.now();
  var t = curTheme();
  document.documentElement.style.setProperty('--acc', S.accent);
  var hx = String(S.accent || '').replace('#', ''),
    lum =
      hx.length === 6
        ? 0.299 * parseInt(hx.slice(0, 2), 16) +
          0.587 * parseInt(hx.slice(2, 4), 16) +
          0.114 * parseInt(hx.slice(4, 6), 16)
        : 0;
  document.documentElement.style.setProperty('--onacc', lum > 165 ? '#2a1d05' : '#fff');
  document.documentElement.dataset.theme = t;
  if (N && N.setAccent) N.setAccent(S.accent);
  if (N && N.setTheme) N.setTheme(t);
}
function logoSvg(size) {
  return (
    '<svg class="logo-svg" width="' +
    size +
    '" height="' +
    size +
    '" viewBox="0 0 108 108" aria-hidden="true"><rect width="108" height="108" rx="26" fill="#4E5B3C"/><path d="M24 72 L44 45 L55 59 L64 48 L84 72Z" fill="#F1E8D6"/><path d="M40 51 L44 45 L48 50 L45 53Z" fill="#4E5B3C"/><circle cx="72" cy="36" r="8" fill="#E2742B"/><path d="M42 88 C50 82 57 79 59 72 L63 72 C63 80 57 85 53 88Z" fill="#E2742B"/></svg>'
  );
}
function wordmark(sz) {
  return '<span class="wm" style="font-size:' + (sz || 26) + 'px">Go <b>Ride</b></span>';
}
function themePicker() {
  return (
    '<div class="themes">' +
    THEMES.map(function (t) {
      return (
        '<button class="theme' +
        ((S.theme || 'auto') === t[0] ? ' on' : '') +
        '" data-chip="theme" data-v="' +
        t[0] +
        '"><i>' +
        t[2] +
        '</i>' +
        t[1] +
        '</button>'
      );
    }).join('') +
    '</div>'
  );
}
function fmtT(d) {
  return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}
function fmtD(s) {
  return s ? new Date(s).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
}
function age(d) {
  if (!d) return null;
  var b = new Date(d),
    n = new Date(),
    a = n.getFullYear() - b.getFullYear();
  if (n < new Date(n.getFullYear(), b.getMonth(), b.getDate())) a--;
  return a;
}
function hav(a, b, c, d) {
  var R = 6371,
    r = Math.PI / 180,
    x = (c - a) * r,
    y = (d - b) * r,
    h = Math.pow(Math.sin(x / 2), 2) + Math.cos(a * r) * Math.cos(c * r) * Math.pow(Math.sin(y / 2), 2);
  return 2 * R * Math.asin(Math.sqrt(h));
}
function mapLink(lat, lon) {
  return 'https://maps.google.com/?q=' + lat.toFixed(5) + ',' + lon.toFixed(5);
}
function phones(list) {
  return list
    .map(function (c) {
      return (c.phone || '').replace(/[^\d+]/g, '');
    })
    .filter(Boolean)
    .join(',');
}
function E(m, f) {
  return S.rider && S.rider.genre === 'f' ? f : m;
}
function isUser() {
  return S.mode === 'user';
}
