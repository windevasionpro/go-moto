/* Go Ride — profil-etapes.js : Profil en étapes (STEPS) : identité, permis, adresses, santé, proches, véhicule, entretien, style. */
/* ---------- parcours rideuse ---------- */
var STEPS = ['Toi', 'Permis', 'Maison', 'Travail', 'Favoris', 'Santé', 'Proches', 'Ta moto', 'Entretien', 'Style'],
  editName = null;
function curStep() {
  return editFrom && editName ? editName : STEPS[step];
}
var STEP_ICO = {
  Toi: '👤',
  Permis: '🪪',
  Maison: '🏠',
  Travail: '💼',
  Favoris: '⭐',
  Adresses: '🏠',
  Santé: '🩺',
  Proches: '📱',
  'Ta moto': '🏍️',
  Entretien: '🔧',
  Style: '🎨'
};
function fmtTel(v) {
  var raw = String(v || '').replace(/[^\d+]/g, '');
  if (raw.indexOf('+') === 0) {
    var r = raw.slice(1);
    return (
      '+' +
      r.slice(0, 2) +
      (r.length > 2 ? ' ' + r.slice(2, 3) : '') +
      (r.length > 3 ? ' ' + r.slice(3).replace(/(\d{2})(?=\d)/g, '$1 ') : '')
    ).trim();
  }
  return raw
    .replace(/\+/g, '')
    .slice(0, 10)
    .replace(/(\d{2})(?=\d)/g, '$1 ');
}
var NAME_FIELDS = ['rider.prenom', 'rider.nom', 'medical.urgenceNom', 'alix.name'];
function capWords(v) {
  return String(v || '').replace(/(^|[\s\-'\u2019])(\p{L})/gu, function (m, a, b) {
    return a + b.toLocaleUpperCase('fr-FR');
  });
}
function field(lbl, path, type, ph) {
  if (type === 'date') {
    var dv = get(path);
    return (
      '<label>' +
      lbl +
      '<button type="button" class="btn ghost" style="justify-content:flex-start;text-align:left" data-dwheel="' +
      path +
      '">' +
      (dv ? new Date(dv).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : 'Choisir') +
      '</button></label>'
    );
  }
  var nm = NAME_FIELDS.indexOf(path) >= 0;
  return (
    '<label>' +
    lbl +
    '<input data-f="' +
    path +
    '" type="' +
    (type || 'text') +
    '"' +
    (nm
      ? ' autocapitalize="words" autocomplete="' +
        (path === 'rider.prenom' ? 'given-name' : path === 'rider.nom' ? 'family-name' : 'name') +
        '"'
      : '') +
    ' value="' +
    esc(get(path)) +
    '"' +
    (ph ? ' placeholder="' + esc(ph) + '"' : '') +
    '></label>'
  );
}
function get(path) {
  return path.split('.').reduce(function (o, k) {
    return o == null ? '' : o[k];
  }, S);
}
function setp(path, v) {
  var ks = path.split('.'),
    o = S;
  for (var i = 0; i < ks.length - 1; i++) o = o[ks[i]];
  o[ks[ks.length - 1]] = v;
}
function chips(path, opts) {
  var cur = get(path);
  return (
    '<div class="chips">' +
    opts
      .map(function (o) {
        var v = Array.isArray(o) ? o[0] : o,
          l = Array.isArray(o) ? o[1] : o;
        return (
          '<button class="chip' +
          (cur === v ? ' on' : '') +
          '" data-chip="' +
          path +
          '" data-v="' +
          esc(v) +
          '">' +
          esc(l) +
          '</button>'
        );
      })
      .join('') +
    '</div>'
  );
}
function swatches(path, list) {
  var cur = get(path);
  return (
    '<div class="chips">' +
    list
      .map(function (c) {
        var v = Array.isArray(c) ? c[1] : c,
          n = Array.isArray(c) ? c[0] : c;
        return (
          '<button class="sw' +
          (cur === v ? ' on' : '') +
          '" style="background:' +
          v +
          '" data-chip="' +
          path +
          '" data-v="' +
          v +
          '" aria-label="' +
          esc(n) +
          '"></button>'
        );
      })
      .join('') +
    '</div>'
  );
}
function contactsEditor() {
  return (
    S.contacts
      .map(function (c, i) {
        return (
          '<div class="row sep"><span>' +
          esc(c.name) +
          ' <span class="muted">' +
          esc(c.phone) +
          '</span></span><button class="btn sm" data-del="contacts" data-i="' +
          i +
          '">Retirer</button></div>'
        );
      })
      .join('') + '<button class="btn a" data-pickc="sms">Ajouter depuis mes contacts</button>'
  );
}
function addrBlock(k, title) {
  var a = S.addr[k];
  return (
    '<div class="card"><h2>' +
    title +
    '</h2><label>Adresse<input data-f="addr.' +
    k +
    '.label" data-addr="' +
    k +
    '" value="' +
    esc(a.label) +
    '" placeholder="Commence à taper : n°, rue, ville" autocomplete="off"></label>' +
    '<div class="sug" id="sug-' +
    k +
    '" hidden></div>' +
    '<div class="muted" id="addrst-' +
    k +
    '">' +
    (a.lat != null
      ? '<span class="ok">Adresse validée ✓</span>'
      : a.label
        ? '<span class="mid">Choisis ton adresse dans la liste</span>'
        : 'Tape puis choisis dans la liste') +
    '</div>' +
    '<button class="btn sm" data-here="' +
    k +
    '">Utiliser ma position actuelle</button></div>'
  );
}
var SUG = {},
  sugTimer = null;
function searchAddr(k, q) {
  var box = document.getElementById('sug-' + k);
  if (!box) return;
  if (q.trim().length < 3) {
    box.hidden = true;
    if (k === 'other' && view === 'carte' && window.showMapResults) showMapResults(null);
    return;
  }
  clearTimeout(sugTimer);
  sugTimer = setTimeout(function () {
    var onMap = k === 'other' && view === 'carte' && window.MapState,
      me = onMap && MapState.myPos;
    var bias = me || (S.addr.home && S.addr.home.lat != null ? S.addr.home : null);
    var photon = fetch(
      'https://photon.komoot.io/api/?lang=fr&limit=' +
        (onMap ? 15 : 8) +
        '&q=' +
        encodeURIComponent(q) +
        (bias ? '&lat=' + bias.lat + '&lon=' + bias.lon : '')
    )
      .then(function (r) {
        return r.json();
      })
      .then(function (j) {
        return ((j && j.features) || [])
          .filter(function (x) {
            return x.properties && x.properties.name && x.properties.countrycode === 'FR';
          })
          .map(function (x) {
            var pp = x.properties,
              rue = [pp.housenumber, pp.street].filter(Boolean).join(' '),
              ville = [pp.postcode, pp.city || pp.town || pp.village].filter(Boolean).join(' ');
            return {
              label: pp.name + (rue || ville ? ', ' + [rue, ville].filter(Boolean).join(' ') : ''),
              lon: x.geometry.coordinates[0],
              lat: x.geometry.coordinates[1],
              poi: !!(pp.osm_key && pp.osm_key !== 'place' && pp.osm_key !== 'highway' && pp.osm_key !== 'building')
            };
          });
      })
      .catch(function () {
        return [];
      });
    var ign = fetch('https://data.geopf.fr/geocodage/search?autocomplete=1&limit=10&q=' + encodeURIComponent(q))
      .then(function (r) {
        return r.json();
      })
      .then(function (j) {
        return ((j && j.features) || []).map(function (x) {
          return { label: x.properties.label, lon: x.geometry.coordinates[0], lat: x.geometry.coordinates[1] };
        });
      })
      .catch(function () {
        return null;
      });
    Promise.all([photon, ign])
      .then(function (r) {
        if (r[1] === null && !r[0].length) throw new Error('off');
        var pois = r[0].filter(function (x) {
            return x.poi;
          }),
          seen = {};
        if (onMap) {
          var ref = me || bias,
            all = r[0].concat(r[1] || []).filter(function (x) {
              var key = x.label.toLowerCase();
              if (seen[key]) return false;
              seen[key] = 1;
              return true;
            });
          if (ref)
            all.forEach(function (x) {
              var R = Math.PI / 180,
                a = Math.sin(((x.lat - ref.lat) * R) / 2),
                c = Math.sin(((x.lon - ref.lon) * R) / 2);
              x.dist = 12742 * Math.asin(Math.sqrt(a * a + Math.cos(ref.lat * R) * Math.cos(x.lat * R) * c * c));
            });
          all.sort(function (a, b) {
            return (a.dist == null ? 1e9 : a.dist) - (b.dist == null ? 1e9 : b.dist);
          });
          SUG[k] = all.slice(0, 5);
          box.hidden = true;
          if (window.showMapResults) showMapResults(SUG[k]);
          return;
        }
        SUG[k] = pois
          .slice(0, 5)
          .concat(r[1] || [])
          .concat(
            r[0].filter(function (x) {
              return !x.poi;
            })
          )
          .filter(function (x) {
            var key = x.label.toLowerCase();
            if (seen[key]) return false;
            seen[key] = 1;
            return true;
          })
          .slice(0, 10);
        var b = document.getElementById('sug-' + k);
        if (!b) return;
        b.innerHTML = SUG[k].length
          ? SUG[k]
              .map(function (x, i) {
                return (
                  '<button type="button" data-pick="' +
                  k +
                  '" data-i="' +
                  i +
                  '">' +
                  (x.poi ? '🏪 ' : '📍 ') +
                  esc(x.label) +
                  '</button>'
                );
              })
              .join('')
          : '<div class="muted" style="padding:12px">Aucune adresse trouvée</div>';
        b.hidden = false;
      })
      .catch(function () {
        var b = document.getElementById('sug-' + k);
        if (b) {
          b.innerHTML = '<div class="muted" style="padding:12px">Pas de connexion</div>';
          b.hidden = false;
        }
      });
  }, 280);
}

function stepTitle() {
  var t = curStep();
  return t === 'Ta moto'
    ? isCar()
      ? 'Ta voiture'
      : 'Ta moto'
    : t === 'Maison'
      ? 'Ton domicile'
      : t === 'Travail'
        ? 'Ton travail'
        : t === 'Favoris'
          ? 'Tes adresses favorites'
          : t === 'Permis'
            ? 'Tes permis'
            : t === 'Proches'
              ? 'Tes proches'
              : t === 'Santé'
                ? 'Ta santé'
                : t;
}
function stepBody() {
  switch (curStep()) {
    case 'Toi':
      return (
        '<div class="card">' +
        field('Prénom', 'rider.prenom') +
        field('Nom', 'rider.nom') +
        '<label>Je suis</label>' +
        chips('rider.genre', [
          ['h', 'Un homme'],
          ['f', 'Une femme']
        ]) +
        field('Date de naissance', 'rider.naissance', 'date') +
        field('Téléphone', 'rider.tel', 'tel') +
        '</div>'
      );
    case 'Permis':
      return licCard();
    case 'Maison':
      return addrBlock('home', 'Domicile');
    case 'Travail':
      var Wk2 = S.addr.work || (S.addr.work = {});
      return (
        '<div class="card"><button class="smsrow" data-a="worktgl"><span>💼 J\u2019ai une adresse de travail</span><span class="tgl' +
        (Wk2.off ? '' : ' on') +
        '"><i></i></span></button>' +
        (Wk2.off
          ? '<div class="muted">Pas de bouton Travail. Tu pourras l\u2019activer plus tard dans Mon compte.</div>'
          : '') +
        '</div>' +
        (Wk2.off ? '' : addrBlock('work', 'Adresse du travail'))
      );
    case 'Favoris':
      return favCardHtml();
    case 'Adresses':
      var ae = window._addrEdit || '',
        H = S.addr.home || {},
        Wk = S.addr.work || {};
      var tile = function (k, ic, t, a, off) {
        return (
          '<button class="adtile' +
          (ae === k ? ' on' : '') +
          (off ? ' off' : '') +
          '" data-adedit="' +
          k +
          '"><span class="adic">' +
          ic +
          '</span><b>' +
          t +
          '</b><small>' +
          (off ? 'Désactivé' : a.label ? esc(a.label.split(',').slice(0, 2).join(',')) : 'Touche pour ajouter') +
          '</small><em>' +
          (off ? '' : a.lat != null ? '✏️' : '＋') +
          '</em></button>'
        );
      };
      return (
        '<div class="adtiles">' +
        tile('home', '🏠', 'Domicile', H) +
        tile('work', '💼', 'Travail', Wk, Wk.off) +
        '</div>' +
        (ae === 'home' ? addrBlock('home', 'Domicile') : '') +
        (ae === 'work'
          ? '<div class="card"><div class="row"><h2>Travail</h2><span class="row" style="gap:8px;font-size:14px">Désactiver<button type="button" class="tgl' +
            (Wk.off ? ' on' : '') +
            '" data-a="worktgl" aria-label="Désactiver le travail" aria-pressed="' +
            !!Wk.off +
            '"><i></i></button></span></div>' +
            (Wk.off
              ? '<div class="muted">Le bouton Travail n\u2019apparaîtra pas.</div></div>'
              : '</div>' + addrBlock('work', 'Adresse du travail'))
          : '') +
        favCardHtml()
      );
    case 'Santé':
      return (
        '<div class="card"><h2>🆘 Contact d\u2019urgence</h2><div class="muted" style="margin-bottom:6px">La personne que les secours peuvent appeler.</div>' +
        (S.medical.urgenceTel || S.medical.urgenceNom
          ? '<div class="row urg"><span><b>' +
            esc(S.medical.urgenceNom || 'Sans nom') +
            '</b><div class="muted">' +
            esc(S.medical.urgenceTel || '') +
            '</div></span><button class="xbtn" data-a="urgclear" aria-label="Retirer le contact d\u2019urgence">✕</button></div>'
          : '<div class="muted">Personne pour l\u2019instant</div>') +
        '<button class="btn a" data-pickc="urgence">Choisir dans mes contacts</button>' +
        field('Nom (ou à la main)', 'medical.urgenceNom') +
        field('Téléphone', 'medical.urgenceTel', 'tel') +
        '</div>' +
        '<div class="card"><h2>🩺 Infos médicales</h2><div class="muted">Facultatif. Utile aux secours, reste sur ton téléphone.</div>' +
        '<label>Groupe sanguin</label>' +
        chips('medical.sang', [
          'A+',
          'A\u2212',
          'B+',
          'B\u2212',
          'AB+',
          'AB\u2212',
          'O+',
          'O\u2212',
          'Je ne sais pas'
        ]) +
        noneField('Allergies', 'medical.allergies', 'Aucune') +
        noneField('Traitement', 'medical.traitement', 'Aucun') +
        '<button class="smsrow" data-a="healthsync"><span>☁️ Sauvegarder aussi ces infos dans le cloud</span><span class="tgl' +
        (S.syncHealth ? ' on' : '') +
        '"><i></i></span></button><div class="muted">' +
        (S.syncHealth
          ? 'Activé : retrouvées si tu changes de téléphone. Visibles par toi seul.'
          : 'Désactivé : ces infos restent uniquement sur ce téléphone.') +
        '</div></div>'
      );
    case 'Proches':
      return '<div class="card"><h2>Qui reçoit tes SMS de départ ?</h2>' + contactsEditor() + '</div>';
    case 'Ta moto':
      return (
        '<div class="card"><label>Type de véhicule</label><div class="chips">' +
        [
          ['moto', '🏍️ Moto'],
          ['auto', '🚗 Voiture']
        ]
          .map(function (k) {
            return (
              '<button class="chip' +
              ((k[0] === 'moto') !== isCar() ? ' on' : '') +
              '" data-vkind="' +
              k[0] +
              '">' +
              k[1] +
              '</button>'
            );
          })
          .join('') +
        '</div>' +
        (isCar()
          ? '<label>Type de voiture</label><div class="chips">' +
            CARROS.map(function (c) {
              return (
                '<button class="chip' +
                (carro() === c[0] ? ' on' : '') +
                '" data-carro="' +
                c[0] +
                '">' +
                c[1] +
                ' ' +
                c[2] +
                '</button>'
              );
            }).join('') +
            '</div>'
          : '') +
        '</div><div class="card">' +
        '<label>Marque<input data-f="bike.marque" data-sugg="brand" value="' +
        esc(S.bike.marque) +
        '" placeholder="Touche pour choisir ou tape" autocomplete="off" autocapitalize="words"></label><div class="sug" id="sugg-brand" hidden></div>' +
        '<label>Modèle<input data-f="bike.modele" data-sugg="model" value="' +
        esc(S.bike.modele) +
        '" placeholder="' +
        (S.bike.marque ? 'Touche pour choisir ou tape' : 'Choisis d\u2019abord la marque') +
        '" autocomplete="off"></label><div class="sug" id="sugg-model" hidden></div>' +
        '<label>Carburant' +
        (isCar() ? ' <span class="muted" style="font-weight:400">(plusieurs possibles)</span>' : '') +
        '</label><div class="chips">' +
        (window.FUELS || [])
          .map(function (f) {
            return (
              '<button class="chip' +
              (fuelList().indexOf(f) >= 0 ? ' on' : '') +
              '" data-fuel="' +
              f +
              '">' +
              f +
              '</button>'
            );
          })
          .join('') +
        '</div>' +
        '<div class="grid2"><label>Année<button type="button" class="btn ghost" style="justify-content:flex-start;text-align:left" data-year="bike.annee">' +
        (S.bike.annee ? esc(S.bike.annee) : 'Choisir') +
        '</button></label>' +
        (isCar()
          ? '<label>Conso (L/100 km)<button type="button" class="btn ghost" style="justify-content:flex-start;text-align:left" data-conso="1">' +
            String(+S.bike.conso || 5).replace('.', ',') +
            ' L</button></label>'
          : '<label>Cylindrée<button type="button" class="btn ghost" style="justify-content:flex-start;text-align:left" data-ccw="1">' +
            (S.bike.cylindree ? S.bike.cylindree + ' cm³' : 'Choisir') +
            '</button></label>') +
        '</div>' +
        field('Surnom (facultatif)', 'bike.surnom', 'text', vKind() === 'van' ? 'Ex. Le Van' : 'Ex. La bête') +
        '<div class="grid2">' +
        field('Kilométrage', 'bike.km', 'number') +
        '<label>Plaque<button type="button" class="btn ghost platebtn" data-plaque="1">' +
        (S.bike.plaque ? '<span class="plate"><i>F</i>' + esc(S.bike.plaque) + '</span>' : 'Ajouter') +
        '</button></label>' +
        '</div>' +
        '<div class="grid2">' +
        (isCar()
          ? ''
          : '<label>Conso (L/100 km)<button type="button" class="btn ghost" style="justify-content:flex-start;text-align:left" data-conso="1">' +
            String(+S.bike.conso || 5).replace('.', ',') +
            ' L</button></label>') +
        field('Date d’achat', 'bike.achat', 'date') +
        '</div>' +
        (isCar()
          ? ''
          : '<h2>Type</h2>' + chips('bike.type', TYPES).replace('<div class="chips">', '<div class="chips chips5">')) +
        '<h2>Couleur</h2>' +
        swatches('bike.couleur', BIKE_COLORS) +
        '</div>'
      );
    case 'Entretien':
      ensureEnt();
      return (
        '<div class="card"><div class="muted">Pour chaque entretien : tous les combien de km, de mois, ou les deux (le premier atteint compte).</div>' +
        S.entretien
          .map(function (e, i) {
            var modes = [
              ['km', 'Km'],
              ['duree', 'Durée'],
              ['both', 'Les deux']
            ];
            return (
              '<div class="sep" style="display:flex;flex-direction:column;gap:8px"><div class="row"><b>' +
              esc(e.name) +
              '</b><button class="btn sm" data-delent="' +
              i +
              '">Retirer</button></div>' +
              '<div class="chips">' +
              modes
                .map(function (m) {
                  return (
                    '<button class="chip' +
                    (e.mode === m[0] ? ' on' : '') +
                    '" data-entmode="' +
                    i +
                    '" data-v="' +
                    m[0] +
                    '">' +
                    m[1] +
                    '</button>'
                  );
                })
                .join('') +
              '</div>' +
              '<div class="grid2">' +
              (e.mode !== 'duree'
                ? '<label>Tous les (km)<input type="number" inputmode="numeric" data-entkm="' +
                  i +
                  '" value="' +
                  e.everyKm +
                  '"></label>'
                : '') +
              (e.mode !== 'km'
                ? '<label>Tous les<button type="button" class="btn ghost" style="justify-content:flex-start" data-entmonths="' +
                  i +
                  '">' +
                  e.everyMonths +
                  ' mois</button></label>'
                : '') +
              '</div></div>'
            );
          })
          .join('') +
        '</div><div class="card">' +
        field('Échéance assurance', 'dates.assurance', 'date') +
        field('Contrôle technique', 'dates.ct', 'date') +
        '</div>'
      );
    case 'Style':
      return (
        '<div class="card"><h2>Apparence</h2>' +
        themePicker() +
        '</div><div class="card"><h2>Couleur d’accent</h2>' +
        swatches('accent', ACCENTS) +
        '</div>'
      );
  }
}
function noneField(lbl, path, noneTxt) {
  var v = get(path),
    none = v === noneTxt;
  return (
    '<label><span class="row" style="font-size:13px"><span>' +
    lbl +
    '</span><span class="row" style="gap:8px;font-size:14px;color:var(--txt)">' +
    noneTxt +
    '<button type="button" class="tgl' +
    (none ? ' on' : '') +
    '" data-none="' +
    path +
    '" data-txt="' +
    noneTxt +
    '" aria-label="' +
    noneTxt +
    '" aria-pressed="' +
    none +
    '"><i></i></button></span></span>' +
    '<input data-f="' +
    path +
    '" value="' +
    esc(none ? '' : v) +
    '"' +
    (none ? ' disabled placeholder="' + noneTxt + '"' : '') +
    '></label>'
  );
}
function jeunePermis() {
  var d = S.rider.permisDate;
  if (!d) return '';
  var y = (Date.now() - new Date(d)) / 31557600000;
  return y < 3
    ? 'Jeune permis (moins de 3 ans) : prudence et A2 obligatoire les 2 premières années.'
    : 'Permis depuis ' + Math.floor(y) + ' ans.';
}
var editFrom = null;
function onbV() {
  if (editFrom)
    return (
      '<div class="stephd"><span class="stepic">' +
      (STEP_ICO[curStep()] || '✏️') +
      '</span><h1>' +
      stepTitle() +
      '</h1></div>' +
      stepBody() +
      '<div class="onb-bar"><div class="grid2"><button class="btn ghost" data-a="editcancel">Annuler</button><button class="btn a" data-a="editsave">Enregistrer</button></div></div>'
    );
  return (
    '<div class="steps">' +
    STEPS.map(function (_, i) {
      return '<i class="' + (i <= step ? 'on' : '') + '"></i>';
    }).join('') +
    '</div>' +
    '<div class="stephd"><span class="stepic">' +
    (STEP_ICO[curStep()] || '✏️') +
    '</span><div class="muted">Étape ' +
    (step + 1) +
    ' sur ' +
    STEPS.length +
    '</div><h1>' +
    stepTitle() +
    '</h1></div>' +
    stepBody() +
    '<div class="onb-bar"><div class="grid2">' +
    (step ? '<button class="btn ghost" data-a="prev">Retour</button>' : '<span></span>') +
    '<button class="btn a" data-a="next">' +
    (step === STEPS.length - 1 ? 'Terminer' : 'Suivant') +
    '</button></div>' +
    (S.onboarded
      ? '<button class="link" style="text-align:center" data-go="profil">Quitter sans finir</button>'
      : '<button class="link" style="text-align:center" data-a="next">Passer cette étape</button>') +
    '</div>'
  );
}
