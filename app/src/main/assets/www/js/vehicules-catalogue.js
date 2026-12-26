/* Go Ride — vehicules-catalogue.js : Marques et modèles proposés à la saisie (listes locales + recherche en ligne NHTSA), format des plaques. */
/* ---------- marques / modèles ---------- */
function brandDB() {
  var k = vKind();
  return (k === 'van' ? window.VANS : k === 'auto' ? window.CARS : window.BIKES) || {};
}
function brandsFor() {
  return Object.keys(brandDB()).sort(function (a, b) {
    return a.localeCompare(b, 'fr');
  });
}
var MODELS_ONLINE = {};
function norm(x) {
  return String(x || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\s\-]/g, '');
}
function filterList(list, q) {
  var n = norm(q),
    a = [],
    b = [];
  list.forEach(function (x) {
    var v = norm(x);
    if (!n || v.indexOf(n) === 0) a.push(x);
    else if (v.indexOf(n) > 0) b.push(x);
  });
  return a.concat(b).slice(0, n ? 12 : 60);
}
function modelList() {
  var DB = brandDB(),
    br =
      Object.keys(DB).filter(function (x) {
        return norm(x) === norm(S.bike.marque);
      })[0] || S.bike.marque,
    base = (DB[br] || []).slice();
  if (isCar()) return base;
  (MODELS_ONLINE[norm(br)] || []).forEach(function (m) {
    if (
      !base.some(function (x) {
        return norm(x) === norm(m);
      })
    )
      base.push(m);
  });
  return base;
}
function loadModelsOnline() {
  var br = S.bike.marque;
  if (!br || isCar() || MODELS_ONLINE[norm(br)]) return;
  MODELS_ONLINE[norm(br)] = [];
  fetch(
    'https://vpic.nhtsa.dot.gov/api/vehicles/GetModelsForMakeYear/make/' +
      encodeURIComponent(br) +
      '/vehicletype/motorcycle?format=json'
  )
    .then(function (r) {
      return r.json();
    })
    .then(function (j) {
      MODELS_ONLINE[norm(br)] = (j.Results || [])
        .map(function (x) {
          return String(x.Model_Name || '').trim();
        })
        .filter(Boolean);
    })
    .catch(function () {});
}
function showSugg(kind, q) {
  var box = document.getElementById('sugg-' + kind);
  if (!box) return;
  var list = kind === 'brand' ? filterList(brandsFor(), q) : filterList(modelList(), q);
  if (!list.length || (kind === 'model' && !S.bike.marque)) {
    box.hidden = true;
    return;
  }
  box.innerHTML = list
    .map(function (x) {
      return '<button type="button" data-sel="' + kind + '" data-v="' + esc(x) + '">' + esc(x) + '</button>';
    })
    .join('');
  box.hidden = false;
}
var MOIS = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre'
];
function datePicker(path) {
  var now = new Date(),
    y0 = now.getFullYear(),
    range =
      path === 'rider.naissance'
        ? [y0 - 90, y0 - 14]
        : path === 'rider.permisDate' || path.indexOf('rider.permisList.') === 0
          ? [y0 - 70, y0]
          : path === 'bike.achat'
            ? [y0 - 40, y0]
            : [y0 - 2, y0 + 5];
  var cur = get(path) ? new Date(get(path)) : path === 'rider.naissance' ? new Date(y0 - 30, 0, 1) : now;
  var years = [];
  for (var y = range[0]; y <= range[1]; y++) years.push(y);
  var days = [];
  for (var d = 1; d <= 31; d++) days.push(d);
  var cols = [
    ['d', days.map(String), cur.getDate() - 1],
    ['m', MOIS, cur.getMonth()],
    ['y', years.map(String), Math.max(0, years.indexOf(cur.getFullYear()))]
  ];
  var ov = document.createElement('div');
  ov.className = 'wheel-ov';
  ov.innerHTML =
    '<div class="wheel-box"><h2>Choisis la date</h2><div class="wheel-wrap"><div class="wheel-hl"></div><div style="display:grid;grid-template-columns:1fr 1.6fr 1.2fr;gap:4px;position:relative;z-index:1">' +
    cols
      .map(function (c) {
        return (
          '<div class="wheel" data-col="' +
          c[0] +
          '"><div class="wpad"></div>' +
          c[1]
            .map(function (v) {
              return '<div class="wi">' + v + '</div>';
            })
            .join('') +
          '<div class="wpad"></div></div>'
        );
      })
      .join('') +
    '</div></div><div class="grid2"><button class="btn ghost" id="wcancel">Annuler</button><button class="btn a" id="wok">Valider</button></div></div>';
  document.body.appendChild(ov);
  var H = 44,
    wh = {};
  cols.forEach(function (c) {
    var w = ov.querySelector('[data-col="' + c[0] + '"]');
    wh[c[0]] = w;
    w.scrollTop = c[2] * H;
    var mark = function () {
      var i = Math.round(w.scrollTop / H);
      w.querySelectorAll('.wi').forEach(function (el, k) {
        el.classList.toggle('on', k === i);
      });
    };
    w.addEventListener('scroll', mark);
    mark();
  });
  function idx(k, n) {
    return Math.min(n - 1, Math.max(0, Math.round(wh[k].scrollTop / H)));
  }
  ov.querySelector('#wcancel').onclick = function () {
    ov.remove();
  };
  ov.addEventListener('click', function (e) {
    if (e.target === ov) ov.remove();
  });
  ov.querySelector('#wok').onclick = function () {
    var yy = years[idx('y', years.length)],
      mm = idx('m', 12),
      dd = idx('d', 31) + 1,
      max = new Date(yy, mm + 1, 0).getDate();
    if (dd > max) dd = max;
    var past =
      path === 'rider.naissance' ||
      path === 'rider.permisDate' ||
      path === 'bike.achat' ||
      path.indexOf('rider.permisList.') === 0;
    if (past && new Date(yy, mm, dd) > new Date()) {
      var tn = new Date();
      yy = tn.getFullYear();
      mm = tn.getMonth();
      dd = tn.getDate();
      toast('Pas de date dans le futur : mise à aujourd\u2019hui');
    }
    setp(path, yy + '-' + String(mm + 1).padStart(2, '0') + '-' + String(dd).padStart(2, '0'));
    save();
    ov.remove();
    render();
    if (path.indexOf('rider.permisList.') === 0) {
      licSync();
      save();
    }
    if (path === 'rider.permisDate' && document.getElementById('jp'))
      document.getElementById('jp').textContent = jeunePermis();
  };
}
function listPicker(title, labels, curIdx, onPick) {
  var ov = document.createElement('div');
  ov.className = 'wheel-ov';
  ov.innerHTML =
    '<div class="wheel-box"><h2>' +
    title +
    '</h2><div class="wheel-wrap"><div class="wheel-hl"></div><div class="wheel" id="wheel"><div class="wpad"></div>' +
    labels
      .map(function (l) {
        return '<div class="wi">' + l + '</div>';
      })
      .join('') +
    '<div class="wpad"></div></div></div><div class="grid2"><button class="btn ghost" id="wcancel">Annuler</button><button class="btn a" id="wok">Valider</button></div></div>';
  document.body.appendChild(ov);
  var w = ov.querySelector('#wheel'),
    H = 44;
  w.scrollTop = Math.max(0, curIdx) * H;
  function mark() {
    var i = Math.round(w.scrollTop / H);
    w.querySelectorAll('.wi').forEach(function (el, k) {
      el.classList.toggle('on', k === i);
    });
  }
  w.addEventListener('scroll', mark);
  mark();
  ov.querySelector('#wcancel').onclick = function () {
    ov.remove();
  };
  ov.addEventListener('click', function (e) {
    if (e.target === ov) ov.remove();
  });
  ov.querySelector('#wok').onclick = function () {
    var i = Math.min(labels.length - 1, Math.max(0, Math.round(w.scrollTop / H)));
    ov.remove();
    onPick(i);
  };
}
function yearPicker(path) {
  var now = new Date().getFullYear(),
    years = [],
    cur = +get(path) || now - 5;
  for (var y = now + 1; y >= 1970; y--) years.push(y);
  var ov = document.createElement('div');
  ov.className = 'wheel-ov';
  ov.innerHTML =
    '<div class="wheel-box"><h2>Année de la moto</h2><div class="wheel-wrap"><div class="wheel-hl"></div><div class="wheel" id="wheel"><div class="wpad"></div>' +
    years
      .map(function (y) {
        return '<div class="wi">' + y + '</div>';
      })
      .join('') +
    '<div class="wpad"></div></div></div><div class="grid2"><button class="btn ghost" id="wcancel">Annuler</button><button class="btn a" id="wok">Valider</button></div></div>';
  document.body.appendChild(ov);
  var w = ov.querySelector('#wheel'),
    H = 44;
  w.scrollTop = Math.max(0, years.indexOf(cur)) * H;
  function mark() {
    var i = Math.round(w.scrollTop / H);
    w.querySelectorAll('.wi').forEach(function (el, k) {
      el.classList.toggle('on', k === i);
    });
  }
  w.addEventListener('scroll', mark);
  mark();
  ov.querySelector('#wcancel').onclick = function () {
    ov.remove();
  };
  ov.addEventListener('click', function (e) {
    if (e.target === ov) ov.remove();
  });
  ov.querySelector('#wok').onclick = function () {
    var i = Math.min(years.length - 1, Math.max(0, Math.round(w.scrollTop / H)));
    setp(path, String(years[i]));
    save();
    ov.remove();
    render();
  };
}
