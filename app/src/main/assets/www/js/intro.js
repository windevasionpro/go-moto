/* Go Ride — intro.js : Questions plein écran du premier lancement. */
/* ---------- premières questions, en plein écran (premier lancement) ---------- */
function introFlow(done) {
  if (document.getElementById('intro')) return;
  var A = {
      prenom: S.rider.prenom || '',
      genre: S.rider.genre || '',
      kinds: [],
      carro: '',
      nav: S.navApp || '',
      music: S.musicApp || '',
      ic: ''
    },
    i = 0;
  var Q = [
    {
      k: 'prenom',
      t: 'Comment tu t\u2019appelles ?',
      s: 'C\u2019est ce que verront tes proches dans les SMS.',
      input: true
    },
    {
      k: 'genre',
      t: 'Tu es…',
      s: 'Pour écrire « arrivé » ou « arrivée ».',
      opts: [
        ['h', '🙋‍♂️', 'Un homme'],
        ['f', '🙋‍♀️', 'Une femme']
      ]
    },
    {
      k: 'kinds',
      t: 'Tu roules avec quoi ?',
      s: 'Coche tout ce que tu as, tu choisiras au départ de chaque trajet.',
      multi: true,
      opts: [
        ['moto', '🏍️', 'Moto'],
        ['auto', '🚗', 'Voiture']
      ]
    },
    {
      k: 'carro',
      t: 'Quel type de voiture ?',
      s: 'Tu pourras en ajouter d\u2019autres ensuite dans ton garage.',
      when: function () {
        return A.kinds.indexOf('auto') >= 0;
      },
      opts: CARROS.map(function (c) {
        return [c[0], c[1], c[2]];
      })
    },
    {
      k: 'nav',
      t: 'Ton GPS préféré ?',
      s: 'Go Ride l\u2019ouvre au départ avec ta destination.',
      opts: [
        ['waze', '🧭', 'Waze'],
        ['maps', '🗺️', 'Google Maps']
      ]
    },
    {
      k: 'music',
      t: 'Ta musique ?',
      s: 'Le bouton musique de l\u2019accueil ouvrira celle-ci.',
      opts: MUSICS.map(function (m) {
        return [m[0], { ytm: '▶️', spotify: '🟢', deezer: '🎧', local: '📱', other: '🎵' }[m[0]], m[1]];
      })
    },
    {
      k: 'ic',
      t: 'Un intercom sur ton casque ?',
      s: 'Go Ride vérifiera qu\u2019il est connecté quand tu pars en moto.',
      when: function () {
        return A.kinds.indexOf('moto') >= 0;
      },
      opts: IC_BRANDS.filter(function (b) {
        return b !== 'Autre';
      })
        .map(function (b) {
          return [b, '🎧', b];
        })
        .concat([
          ['Autre', '🎧', 'Autre marque'],
          ['non', '🚫', 'Pas d\u2019intercom']
        ])
    }
  ];
  var ov = document.createElement('div');
  ov.id = 'intro';
  ov.className = 'intro';
  document.body.appendChild(ov);
  var ok = function (q) {
    var v = A[q.k];
    return q.multi ? v.length > 0 : !!String(v || '').trim();
  };
  var draw = function () {
    while (Q[i] && Q[i].when && !Q[i].when()) i++;
    var q = Q[i];
    if (!q) return finish();
    var tot = Q.filter(function (x) {
        return !x.when || x.when();
      }).length,
      pos = Q.slice(0, i + 1).filter(function (x) {
        return !x.when || x.when();
      }).length;
    ov.innerHTML =
      '<div class="intro-in"><div class="intro-top"><div class="intro-bar"><i style="width:' +
      Math.round((pos / tot) * 100) +
      '%"></i></div><span>' +
      pos +
      '/' +
      tot +
      '</span></div>' +
      (i === 0 ? '<div class="intro-logo">' + logoSvg(64) + wordmark(28) + '</div>' : '') +
      '<h1 class="intro-q">' +
      q.t +
      '</h1><div class="muted intro-s">' +
      q.s +
      '</div>' +
      (q.input
        ? '<input class="intro-input" id="introIn" value="' +
          esc(A[q.k]) +
          '" placeholder="Ton prénom" autocapitalize="words" autocomplete="given-name">'
        : '<div class="intro-opts">' +
          q.opts
            .map(function (o) {
              var on = q.multi ? A[q.k].indexOf(o[0]) >= 0 : A[q.k] === o[0];
              return (
                '<button class="intro-opt' +
                (on ? ' on' : '') +
                '" data-io="' +
                esc(o[0]) +
                '"><span>' +
                o[1] +
                '</span><b>' +
                esc(o[2]) +
                '</b>' +
                (q.multi ? '<i>' + (on ? '✓' : '') + '</i>' : '') +
                '</button>'
              );
            })
            .join('') +
          '</div>') +
      '<div class="intro-nav">' +
      (i ? '<button class="btn ghost" data-ib>Retour</button>' : '<span></span>') +
      '<button class="btn a" data-in' +
      (ok(q) ? '' : ' disabled') +
      '>' +
      (pos === tot ? 'C\u2019est parti' : 'Suivant') +
      '</button></div></div>';
    var inp = ov.querySelector('#introIn');
    if (inp) {
      setTimeout(function () {
        inp.focus();
      }, 50);
      inp.oninput = function () {
        A.prenom = inp.value;
        ov.querySelector('[data-in]').disabled = !inp.value.trim();
      };
      inp.onkeydown = function (e) {
        if (e.key === 'Enter' && inp.value.trim()) {
          i++;
          draw();
        }
      };
    }
  };
  ov.addEventListener('click', function (e) {
    var q = Q[i];
    var o = e.target.closest('[data-io]');
    if (o) {
      var v = o.dataset.io;
      if (q.multi) {
        var k = A[q.k].indexOf(v);
        if (k >= 0) A[q.k].splice(k, 1);
        else A[q.k].push(v);
        draw();
      } else {
        A[q.k] = v;
        draw();
      }
      return;
    }
    if (e.target.closest('[data-ib]')) {
      do {
        i--;
      } while (i > 0 && Q[i].when && !Q[i].when());
      draw();
      return;
    }
    if (e.target.closest('[data-in]') && ok(q)) {
      i++;
      draw();
    }
  });
  function finish() {
    S.rider.prenom = A.prenom.trim();
    S.rider.genre = A.genre;
    S.navApp = A.nav;
    S.musicApp = A.music;
    var kinds = A.kinds.length ? A.kinds : ['moto'];
    var mk = function (k) {
      var car = k === 'auto',
        van = car && A.carro === 'van';
      return { kind: van ? 'van' : k, carro: car ? A.carro : undefined, energie: van ? 'Diesel' : '' };
    };
    var first = mk(kinds[0]);
    S.bike.kind = first.kind;
    if (first.carro) S.bike.carro = first.carro;
    if (first.energie && !S.bike.energie) S.bike.energie = first.energie;
    if (!S.bike.vid) S.bike.vid = 'v' + Date.now();
    kinds.slice(1).forEach(function (k, j) {
      var m = mk(k);
      (S.garage = S.garage || []).push({
        bike: {
          kind: m.kind,
          carro: m.carro,
          vid: 'v' + (Date.now() + j + 1),
          km: 0,
          couleur: '#9AA0A6',
          marque: '',
          modele: '',
          energie: m.energie
        },
        entretien: [],
        factures: [],
        dates: {}
      });
    });
    if (A.ic && kinds.indexOf('moto') >= 0) {
      var q2 = equip();
      if (A.ic === 'non') q2.intercom = 'non';
      else {
        q2.intercom = 'oui';
        q2.marque = A.ic;
      }
    }
    S.introDone = true;
    save();
    ov.classList.add('out');
    setTimeout(function () {
      ov.remove();
    }, 300);
    if (done) done();
    else render();
  }
  draw();
}
function favCardHtml() {
  S.addr.newfav = S.addr.newfav || { label: '', lat: null, lon: null };
  return (
    (window._favNew
      ? addrBlock('newfav', 'Nouvelle adresse favorite').replace(
          /<\/div>$/,
          '<label>Nom<input id="favnm" placeholder="Ex. Chez Papa, Salle de sport"></label><label class="row" style="justify-content:flex-start;gap:8px"><input type="checkbox" id="favps" style="width:auto"> C\u2019est chez quelqu\u2019un</label><div class="grid2"><button class="btn ghost" data-a="favnewx">Annuler</button><button class="btn a" data-a="favnewok">Ajouter</button></div></div>'
        )
      : '') +
    '<div class="card"><div class="row"><h2>⭐ Adresses favorites</h2><button class="btn sm a" data-a="favadd">＋ Ajouter</button></div>' +
    ((S.favs || []).length
      ? S.favs
          .map(function (f, i) {
            return (
              '<div class="row sep favrow"><span style="min-width:0"><b>' +
              (f.person ? '👤 ' : '⭐ ') +
              esc(f.name || f.label.split(',')[0]) +
              '</b><div class="muted ell">' +
              esc(f.label) +
              '</div></span><span class="row" style="gap:6px;flex:none"><button class="btn sm" data-favren="' +
              i +
              '" aria-label="Renommer">✏️</button><button class="btn sm" data-favdel="' +
              i +
              '" aria-label="Supprimer">✕</button></span></div>'
            );
          })
          .join('')
      : '<div class="muted">Aucune pour l\u2019instant : chez Papa, la salle de sport, ta balade préférée…</div>') +
    '</div>'
  );
}
function letsGo() {
  var ov = document.createElement('div');
  ov.className = 'intro letsgo';
  ov.innerHTML =
    '<div class="intro-in" style="justify-content:center;align-items:center;text-align:center"><div style="font-size:84px">🚀</div><h1 class="intro-q" style="margin-top:6px!important">C\u2019est parti' +
    (S.rider.prenom ? ', ' + esc(S.rider.prenom) : '') +
    ' !</h1><div class="muted intro-s">Tout est prêt. Bonne route ' +
    vIco() +
    '</div><button class="btn a" style="min-height:56px;width:100%;max-width:340px;justify-content:center;font-size:18px;margin-top:24px">Go ! 👌</button></div>';
  document.body.appendChild(ov);
  ov.querySelector('button').onclick = function () {
    ov.classList.add('out');
    setTimeout(function () {
      ov.remove();
    }, 300);
  };
}
function delV() {
  var g = S.garage || [];
  if (!g.length) return toast('C\u2019est ton seul véhicule');
  var nf = 0;
  if (
    !confirm(
      'Supprimer « ' +
        vName() +
        ' » du garage ?\n\nSon entretien' +
        (nf ? ', ses ' + nf + ' facture' + (nf > 1 ? 's' : '') : '') +
        ' et ses réglages partent avec.\nTu pourras le restaurer pendant 7 jours depuis le Garage.'
    )
  )
    return;
  S.vtrash = (S.vtrash || []).filter(function (x) {
    return Date.now() - x.t < 7 * 864e5;
  });
  S.vtrash.push({ t: Date.now(), pack: packCur() });
  var next = g.shift();
  S.bike = next.bike;
  S.entretien = next.entretien || [];
  S.factures = next.factures || [];
  S.dates = next.dates || {};
  S.garage = g;
  save();
  go('garage');
  toast('🗑️ Véhicule supprimé · restaurable 7 jours');
}
