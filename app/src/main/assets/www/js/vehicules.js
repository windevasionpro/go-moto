/* Go Ride — vehicules.js : Véhicule courant (moto, voiture et sous-types), état de l'entretien, prêt aux amis côté propriétaire. */
/* ---------- état moto ---------- */
var ENT_DEF = [
  ['pneuAr', 'Usure pneu arrière', 'km', 12000, 'tires'],
  ['pneuAv', 'Usure pneu avant', 'km', 15000, 'tires'],
  ['graissage', 'Graissage de la chaîne', 'km', 600, 'chain'],
  ['tension', 'Tension de la chaîne', 'km', 1000, 'chain'],
  ['pression', 'Pression des pneus', 'jours', 30, 'tires'],
  ['vidange', 'Vidange', 'km', 6000, 'oil'],
  ['freins', 'Contrôle plaquettes et disques', 'km', 5000, 'brakes'],
  ['purgeFrein', 'Purge du liquide de frein', 'jours', 730, 'brakes'],
  ['purgeRefroid', 'Purge du liquide de refroidissement', 'jours', 730, 'oil']
];
function addDays(n) {
  var d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}
function todayISO() {
  return new Date().toISOString().slice(0, 10);
}
function addMonths(iso, m) {
  var d = new Date(iso || todayISO());
  d.setMonth(d.getMonth() + m);
  return d.toISOString().slice(0, 10);
}
function normEnt(e) {
  var km = +S.bike.km || 0;
  if (!e.mode) {
    if (e.kind === 'km') {
      e.mode = 'km';
      e.everyKm = e.every || 5000;
      e.lastKm = e.due != null ? +e.due - e.everyKm : km;
    } else {
      e.mode = 'duree';
      var ev = e.every || 365;
      e.everyMonths = Math.max(1, Math.round(ev / 30.4));
      var dt = daysTo(e.due);
      e.lastDate = dt == null ? todayISO() : addDays(dt - ev);
    }
    delete e.kind;
    delete e.every;
    delete e.due;
  }
  if (e.mode !== 'duree') {
    if (!e.everyKm) e.everyKm = 5000;
    if (e.lastKm == null) e.lastKm = km;
  }
  if (e.mode !== 'km') {
    if (!e.everyMonths) e.everyMonths = 12;
    if (!e.lastDate) e.lastDate = todayISO();
  }
  return e;
}
/* ---------- véhicules (moto ou voiture) ---------- */
var CARROS = [
  ['citadine', '🚗', 'Citadine'],
  ['berline', '🚘', 'Berline'],
  ['break', '🚙', 'Break'],
  ['coupe', '🏎️', 'Coupé / cabriolet'],
  ['suv', '🚙', 'SUV / 4x4'],
  ['monospace', '🚐', 'Monospace'],
  ['van', '🚐', 'Van aménagé'],
  ['utilitaire', '🚚', 'Utilitaire'],
  ['pickup', '🛻', 'Pick-up']
];
function carro(b) {
  b = b || S.bike || {};
  return b.kind === 'van' ? 'van' : b.carro || '';
}
function vKind(b) {
  var k = (b || S.bike || {}).kind;
  return k === 'auto' || k === 'van' ? k : 'moto';
}
function isCar(b) {
  return vKind(b) !== 'moto';
}
function vIco(b) {
  var k = vKind(b);
  if (k === 'moto') return '🏍️';
  var c = CARROS.filter(function (x) {
    return x[0] === carro(b);
  })[0];
  return c ? c[1] : k === 'van' ? '🚐' : '🚗';
}
function vMine(b) {
  return vKind(b) === 'moto' ? 'Ma moto' : vKind(b) === 'van' ? 'Mon van' : 'Ma voiture';
}
function vName(b) {
  b = b || S.bike || {};
  return b.surnom || [b.marque, b.modele].filter(Boolean).join(' ') || vMine(b);
}
/* un véhicule est-il enregistré ? (sinon on part « sans véhicule ») */
function hasVehicle() {
  var b = S.bike || {};
  return !!(b.marque || b.modele || b.surnom);
}
/* véhicule du prochain trajet : 'moto', 'auto', 'van', ou 'none' si on part sans véhicule */
function tripKind() {
  if (S.tripLoan) return S.tripLoan.kind === 'auto' || S.tripLoan.kind === 'van' ? S.tripLoan.kind : 'moto';
  if (S.tripNoVeh || !hasVehicle()) return 'none';
  return vKind();
}
function tripWord() {
  var k = tripKind();
  if (k === 'none') return '';
  return k === 'moto' ? 'moto 🏍️' : 'voiture ' + (S.tripLoan ? (k === 'van' ? '🚐' : '🚗') : vIco());
}
function tripIco() {
  return { moto: '🏍️', auto: '🚗', van: '🚐', none: '📍' }[tripKind()];
}
/* texte du gros bouton : « Départ en moto 🏍️ », « Départ » sans véhicule */
function departLabel(free) {
  var w = tripWord();
  return (free ? 'Lancer la balade' : 'Départ') + (w ? ' en ' + w : '');
}
function vType(b) {
  if (vKind(b) === 'moto') return 'Moto';
  var c = CARROS.filter(function (x) {
    return x[0] === carro(b);
  })[0];
  return 'Voiture' + (c ? ' · ' + c[2] : '');
}
var ENT_DEF_AUTO = [
  ['vidange', 'Vidange + filtre à huile', 'km', 15000, 'oil'],
  ['pneusAv', 'Pneus avant', 'km', 40000, 'tires'],
  ['pneusAr', 'Pneus arrière', 'km', 50000, 'tires'],
  ['pression', 'Pression des pneus', 'jours', 30, 'tires'],
  ['plaquettes', 'Plaquettes de frein', 'km', 30000, 'brakes'],
  ['disques', 'Disques de frein', 'km', 60000, 'brakes'],
  ['liqFrein', 'Liquide de frein', 'jours', 730, 'brakes'],
  ['filtreAir', 'Filtre à air', 'km', 30000, 'oil'],
  ['filtreHab', 'Filtre d\u2019habitacle', 'jours', 365, 'other'],
  ['courroie', 'Courroie de distribution', 'km', 120000, 'other'],
  ['refroid', 'Liquide de refroidissement', 'jours', 1460, 'oil'],
  ['clim', 'Recharge clim', 'jours', 730, 'other']
];
function vehicles() {
  return [{ cur: true, bike: S.bike }].concat(
    (S.garage || []).map(function (g) {
      return { bike: g.bike };
    })
  );
}
/* ordre choisi dans le Garage (appui long puis glisser) */
function garageDrag() {
  var box = document.getElementById('vlist');
  if (!box || box._dg) return;
  box._dg = 1;
  var timer = 0,
    drag = null,
    y0 = 0,
    moved = false;
  box.addEventListener('pointerdown', function (e) {
    var c = e.target.closest('.vbig');
    if (!c) return;
    y0 = e.clientY;
    moved = false;
    timer = setTimeout(function () {
      drag = c;
      c.classList.add('drag');
      try {
        navigator.vibrate && navigator.vibrate(20);
      } catch (_) {}
      c.setPointerCapture && c.setPointerCapture(e.pointerId);
    }, 380);
  });
  box.addEventListener(
    'pointermove',
    function (e) {
      if (!drag) {
        if (Math.abs(e.clientY - y0) > 8) clearTimeout(timer);
        return;
      }
      e.preventDefault();
      moved = true;
      var dy = e.clientY - y0;
      drag.style.transform = 'translateY(' + dy + 'px)';
      var sib = [].slice.call(box.children).filter(function (x) {
        return x !== drag;
      });
      for (var i = 0; i < sib.length; i++) {
        var r = sib[i].getBoundingClientRect();
        if (e.clientY < r.top + r.height / 2) {
          if (sib[i] !== drag.nextSibling) {
            box.insertBefore(drag, sib[i]);
            y0 = e.clientY;
            drag.style.transform = '';
          }
          return;
        }
      }
      if (box.lastChild !== drag) {
        box.appendChild(drag);
        y0 = e.clientY;
        drag.style.transform = '';
      }
    },
    { passive: false }
  );
  var end = function () {
    clearTimeout(timer);
    if (!drag) return;
    drag.classList.remove('drag');
    drag.style.transform = '';
    S.vorder = [].slice.call(box.querySelectorAll('.vbig')).map(function (x) {
      return x.dataset.gv;
    });
    save();
    var was = moved;
    drag = null;
    if (was) {
      window._noClick = Date.now();
      toast('✅ Ordre enregistré');
    }
  };
  box.addEventListener('pointerup', end);
  box.addEventListener('pointercancel', end);
  box.addEventListener('contextmenu', function (e) {
    e.preventDefault();
  });
}
/* ---------- prêt entre amis (côté propriétaire) ---------- */
function shareTxt(b) {
  var sh = b.share || {},
    n = Object.keys(sh.to || {}).filter(function (u) {
      return sh.to[u];
    }).length;
  return sh.on && n ? 'Partagé avec ' + n + ' ami' + (n > 1 ? 's' : '') : 'Pas partagé';
}
function shareCard(list) {
  return (
    '<div class="card"><div class="row"><h2>🔑 Prêt entre amis</h2></div><div class="muted" style="margin-bottom:6px">Tes amis choisis pourront prendre ce véhicule au départ d\u2019un trajet. Tu es prévenu dès qu\u2019ils partent avec.</div>' +
    list
      .map(function (b) {
        var on = b.share && b.share.on;
        return (
          '<div class="row sep"><span>' +
          vIco(b) +
          ' <b>' +
          esc(vName(b)) +
          '</b><div class="muted">' +
          (on ? '🔑 ' : '') +
          shareTxt(b) +
          '</div></span><button class="btn sm' +
          (on ? ' a' : '') +
          '" data-share="' +
          esc(b.vid || '') +
          '">' +
          (on ? 'Gérer' : 'Partager') +
          '</button></div>'
        );
      })
      .join('') +
    '</div>'
  );
}
function shareSheet(vid) {
  var vb = vehicles().filter(function (v) {
    return (v.bike.vid || '') === vid;
  })[0];
  if (!vb) return;
  var b = vb.bike;
  if (!window.Loans || !Loans.online()) return toast('Connecte-toi à ton compte pour partager');
  var FR = Loans.friends();
  var sh = JSON.parse(JSON.stringify(b.share || { on: false, to: {} }));
  sh.to = sh.to || {};
  var ov = document.createElement('div');
  ov.className = 'sheet';
  var draw = function () {
    ov.innerHTML =
      '<div class="sheet-in"><div class="row"><h2>' +
      vIco(b) +
      ' ' +
      esc(vName(b)) +
      '</h2><button class="xbtn" data-x aria-label="Fermer">✕</button></div>' +
      '<button class="smsrow" data-tg><span>🔑 Véhicule partagé</span><span class="tgl' +
      (sh.on ? ' on' : '') +
      '"><i></i></span></button>' +
      (sh.on
        ? FR.length
          ? '<div class="sh2" style="margin:10px 0 6px">AVEC QUI ?</div>' +
            FR.map(function (f) {
              var on = !!sh.to[f.uid];
              return (
                '<div class="permrow' +
                (on ? ' on' : '') +
                '"><button class="permck" data-u="' +
                f.uid +
                '"><i>' +
                (on ? '✓' : '') +
                '</i><b>' +
                esc(f.name) +
                '</b></button></div>'
              );
            }).join('')
          : '<div class="muted" style="margin:10px 0">Ajoute d\u2019abord des amis dans l\u2019onglet Amis.</div>'
        : '<div class="muted" style="margin:10px 0">Décoché : plus personne ne peut le prendre.</div>') +
      '<button class="btn a" style="width:100%;justify-content:center;margin-top:12px" data-ok>Enregistrer</button></div>';
  };
  draw();
  document.body.appendChild(ov);
  ov.addEventListener('click', function (e) {
    if (e.target === ov || e.target.closest('[data-x]')) return ov.remove();
    if (e.target.closest('[data-tg]')) {
      sh.on = !sh.on;
      return draw();
    }
    var u = e.target.closest('[data-u]');
    if (u) {
      sh.to[u.dataset.u] = !sh.to[u.dataset.u];
      return draw();
    }
    if (e.target.closest('[data-ok]')) {
      b.share = sh;
      save();
      if (window.Loans) Loans.push();
      ov.remove();
      render();
      toast(sh.on ? '🔑 ' + shareTxt(b) : 'Partage désactivé');
    }
  });
}
/* carburants : plusieurs si c'est logique (essences entre elles, GPL ou hybride avec essence), jamais diesel + essence ; un seul pour la moto */
function fuelList() {
  return String(S.bike.energie || '')
    .split(' + ')
    .filter(Boolean);
}
function fuelToggle(f) {
  var L = fuelList(),
    on = L.indexOf(f) >= 0;
  if (!isCar()) L = on ? [] : [f];
  else if (on) L.splice(L.indexOf(f), 1);
  else if (f === 'Diesel' || f === 'Électrique') {
    if (
      L.length &&
      L.some(function (x) {
        return x !== f;
      })
    )
      toast(f === 'Diesel' ? 'Le diesel ne se mélange pas avec l\u2019essence' : 'Électrique seul');
    L = [f];
  } else {
    var drop = L.filter(function (x) {
      return x === 'Diesel' || x === 'Électrique';
    });
    if (drop.length) toast(drop[0] + ' retiré : pas compatible');
    L = L.filter(function (x) {
      return x !== 'Diesel' && x !== 'Électrique';
    });
    L.push(f);
  }
  S.bike.energie = L.join(' + ');
  save();
  var y = window.scrollY;
  render();
  window.scrollTo(0, y);
}
/* plaque : choix du format puis saisie guidée */
var PLATE_FMT = {
  siv: ['Depuis 2009', 'AA-123-AA', /^[A-HJ-NP-TV-Z]{2}-\d{3}-[A-HJ-NP-TV-Z]{2}$/],
  fni: ['Avant 2009', '123 ABC 13', /^\d{1,4} [A-Z]{1,3} (\d{2}|2A|2B|97\d)$/],
  autre: ['Étrangère ou autre', 'Libre', /.+/]
};
function plateFmt(v, f) {
  var c = String(v || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  if (f === 'siv') {
    if (!/^[A-Z]{2}/.test(c)) return c.replace(/[^A-Z]/g, '').slice(0, 2);
    var a = c.slice(0, 2),
      n = c.slice(a.length).replace(/^[^0-9]*/, ''),
      d = (n.match(/^\d{0,3}/) || [''])[0],
      b = n
        .slice(d.length)
        .replace(/[^A-Z]/g, '')
        .slice(0, 2);
    return a + (c.length > 2 ? '-' + d : '') + (d.length === 3 && b ? '-' + b : '');
  }
  if (f === 'fni') {
    var m = c.match(/^(\d{0,4})([A-Z]{0,3})(\d{0,3}|2A|2B)?/) || [];
    return [m[1], m[2], m[3]].filter(Boolean).join(' ');
  }
  return String(v || '')
    .toUpperCase()
    .slice(0, 14);
}
function plaqueSheet() {
  var cur = S.bike.plaque || '',
    f =
      S.bike.plaqueFmt ||
      (cur ? (PLATE_FMT.siv[2].test(cur) ? 'siv' : PLATE_FMT.fni[2].test(cur) ? 'fni' : 'autre') : '');
  var ov = document.createElement('div');
  ov.className = 'sheet';
  var draw = function () {
    ov.innerHTML =
      '<div class="sheet-in"><div class="row"><h2>🪪 Plaque d\u2019immatriculation</h2><button class="xbtn" data-x aria-label="Fermer">✕</button></div>' +
      '<div class="sh2" style="margin:8px 0">QUEL FORMAT ?</div><div class="vpick">' +
      Object.keys(PLATE_FMT)
        .map(function (k) {
          var P = PLATE_FMT[k];
          return (
            '<button class="vpk' +
            (f === k ? ' on' : '') +
            '" data-f="' +
            k +
            '"><span class="t2"><b>' +
            P[0] +
            '</b><span>' +
            P[1] +
            '</span></span><i class="rd"></i></button>'
          );
        })
        .join('') +
      '</div>' +
      (f
        ? '<label style="margin-top:10px">Ta plaque<input id="plq" value="' +
          esc(cur) +
          '" placeholder="' +
          PLATE_FMT[f][1] +
          '" autocapitalize="characters" autocomplete="off" style="font-size:22px;letter-spacing:.08em;text-align:center;font-weight:800"></label><div class="muted" id="plqst"></div>' +
          '<div class="grid2" style="margin-top:10px"><button class="btn ghost" data-clr>Effacer</button><button class="btn a" data-ok>Valider</button></div>'
        : '') +
      '</div>';
    var inp = ov.querySelector('#plq');
    if (inp) {
      inp.oninput = function () {
        var v = plateFmt(inp.value, f);
        inp.value = v;
        cur = v;
        var ok = PLATE_FMT[f][2].test(v);
        ov.querySelector('#plqst').innerHTML = v
          ? ok
            ? '<span class="ok">Format correct ✓</span>'
            : 'Format attendu : ' + PLATE_FMT[f][1]
          : '';
      };
      inp.oninput();
      setTimeout(function () {
        inp.focus();
      }, 50);
    }
  };
  draw();
  document.body.appendChild(ov);
  ov.addEventListener('click', function (e) {
    if (e.target === ov || e.target.closest('[data-x]')) return ov.remove();
    var b = e.target.closest('[data-f]');
    if (b) {
      if (f !== b.dataset.f) {
        f = b.dataset.f;
        cur = plateFmt(cur, f);
      }
      return draw();
    }
    if (e.target.closest('[data-clr]')) {
      S.bike.plaque = '';
      delete S.bike.plaqueFmt;
      save();
      ov.remove();
      render();
      return;
    }
    if (e.target.closest('[data-ok]')) {
      if (cur && !PLATE_FMT[f][2].test(cur)) return toast('Format attendu : ' + PLATE_FMT[f][1]);
      S.bike.plaque = cur;
      S.bike.plaqueFmt = f;
      save();
      ov.remove();
      render();
    }
  });
}
function vOrdered() {
  var O = S.vorder || [],
    V = vehicles();
  return V.slice().sort(function (a, b) {
    var ia = O.indexOf(a.bike.vid),
      ib = O.indexOf(b.bike.vid);
    return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
  });
}
function packCur() {
  return { bike: S.bike, entretien: S.entretien, factures: S.factures || [], dates: S.dates || {} };
}
function switchV(vid) {
  var g = S.garage || [],
    i = g
      .map(function (x) {
        return x.bike.vid;
      })
      .indexOf(vid);
  if (i < 0) return;
  if (!S.bike.vid) S.bike.vid = 'v' + Date.now();
  var next = g[i];
  g[i] = packCur();
  S.bike = next.bike;
  S.entretien = next.entretien || [];
  S.factures = next.factures || [];
  S.dates = next.dates || {};
  S.garage = g;
  if (window.MapState) MapState.route = null;
  save();
}
function addV(kind) {
  if (!S.bike.vid) S.bike.vid = 'v' + Date.now();
  S.garage = (S.garage || []).concat([packCur()]);
  S.bike = {
    kind: kind,
    vid: 'v' + (Date.now() + 1),
    km: 0,
    couleur: kind === 'moto' ? '#E2742B' : kind === 'van' ? '#F2F2EA' : '#9AA0A6',
    marque: '',
    modele: '',
    energie: kind === 'van' ? 'Diesel' : ''
  };
  S.entretien = [];
  S.factures = [];
  S.dates = {};
  save();
  step = STEPS.indexOf('Ta moto');
  editName = 'Ta moto';
  editFrom = 'moto';
  go('onb');
}
