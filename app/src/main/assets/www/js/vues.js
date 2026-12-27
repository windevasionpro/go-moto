/* Go Ride — vues.js : Écrans principaux (VIEWS) et historique d'entretien. */
/* ---------- vues ---------- */
function lockedV(t) {
  return (
    '<h1>' +
    t +
    '</h1><div class="card" style="align-items:flex-start">' +
    ic('lock', 'var(--acc)') +
    '<h2>Réservé aux comptes</h2><div class="muted">Crée ton compte pour la sécurité, ta moto en 3D, tes trajets et la sortie à deux. Tout reste sur ton téléphone.</div><button class="btn a" data-a="tosignup">Créer mon compte</button></div>'
  );
}
function icChip() {
  if (!isUser() || equip().intercom !== 'oui' || isCar() || !S.current) return '';
  var it = intercomItem()[0];
  if (!it) return '';
  return (
    '<button class="icchip ' +
    (it.ok ? 'on' : 'off') +
    '" data-a="' +
    (it.ok ? 'btsettings' : it.fix) +
    '"><span>🎧</span><span><b>' +
    esc(it.t.replace('🎧 ', '').replace(' connecté', '')) +
    (it.ok ? ' connecté' : ' non connecté') +
    '</b><small>' +
    esc(it.why) +
    '</small></span><span>' +
    (it.ok ? '✅' : '⚠️') +
    '</span></button>'
  );
}
function homeV() {
  var c = S.current,
    name = isUser() && S.rider.prenom ? S.rider.prenom : '';
  var late = c && c.eta && Date.now() > c.eta + S.alertMin * 60000;
  return (
    '<div class="hhead"><span class="hlogo">' +
    logoSvg(34) +
    wordmark(24) +
    '</span><button class="avb" data-go="profil" aria-label="Profil">' +
    esc((S.rider.prenom || '?').charAt(0).toUpperCase()) +
    '</button></div>' +
    '<div><h1 class="hi">' +
    (name ? 'Salut ' + esc(name) + ' 👋' : 'Salut 👋') +
    '</h1><div class="muted">' +
    new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }) +
    '</div></div>' +
    updCard() +
    weatherCard() +
    icChip() +
    (late
      ? '<div class="card alert"><h2>Tu n’as pas confirmé ton arrivée</h2><div class="grid2"><button class="btn r" data-a="alerte">Envoyer l’alerte</button><button class="btn" data-a="arrivee">' +
        E('Je suis arrivé', 'Je suis arrivée') +
        '</button></div></div>'
      : '') +
    (isUser()
      ? c
        ? rideCard(c)
        : goBox() +
          safeHtml(function () {
            return watchList(4);
          })
      : '') +
    npCard() +
    '<div class="grid2"><button class="tile" data-a="waze">' +
    ic('nav', '#6CB6FF') +
    '<span><b>' +
    (navApp() === 'maps' ? 'Maps' : 'Waze') +
    '</b><div class="muted">Ouvrir</div></span></button>' +
    '<button class="tile" data-a="ytm">' +
    ic('music', '#FF6B6B') +
    '<span><b>' +
    esc(musicName()) +
    '</b><div class="muted">Ouvrir</div></span></button>' +
    '<button class="tile" data-a="gemini">' +
    ic('spark', '#C69CFF') +
    '<span><b>Gemini</b><div class="muted">Assistant</div></span></button>' +
    (isUser()
      ? ''
      : '<button class="tile" data-a="tosignup">' +
        ic('user', 'var(--acc)') +
        '<span><b>Créer un compte</b><div class="muted">Tout débloquer</div></span></button>') +
    '</div>'
  );
}
function secuV() {
  if (!isUser()) return lockedV('Sécurité');
  var m = S.medical,
    c = S.current;
  return (
    '<h1>Sécurité</h1><div class="card"><h2>Alerte si pas ' +
    E('arrivé', 'arrivée') +
    '</h2><div class="muted">Après un départ, si tu n’as pas confirmé ' +
    S.alertMin +
    ' min après l’heure prévue, une notification te demande si tout va bien. Sans réponse en 5 min, le SMS d’alerte part avec ta position.</div>' +
    (c
      ? '<div>En route · arrivée prévue ' +
        (c.eta ? fmtT(new Date(c.eta)) : 'inconnue') +
        '</div><button class="btn r" data-a="alerte">Envoyer l’alerte maintenant</button>'
      : '<div class="muted">Aucun trajet en cours.</div>') +
    '</div>' +
    '<div class="grid2"><button class="tile" style="background:#D93636;border:none;color:#fff" data-call="112">' +
    ic('phone', '#fff') +
    '<b style="font-size:26px">112</b></button>' +
    '<button class="tile" data-call="' +
    esc(m.urgenceTel) +
    '">' +
    ic('phone', '#7FE0A0') +
    '<span><b>Urgence</b><div class="muted">' +
    esc(m.urgenceNom || 'À remplir') +
    '</div></span></button></div>' +
    '<div class="card"><h2>Fiche médicale</h2>' +
    [
      ['Groupe sanguin', m.sang],
      ['Allergies', m.allergies],
      ['Traitement', m.traitement]
    ]
      .map(function (x) {
        return (
          '<div class="row sep"><span class="muted">' + x[0] + '</span><span>' + esc(x[1] || '—') + '</span></div>'
        );
      })
      .join('') +
    '<button class="btn sm" data-edit="' +
    STEPS.indexOf('Santé') +
    '">Modifier</button><div class="muted">Pour la voir écran verrouillé : Réglages Android › Sécurité et urgences.</div></div>'
  );
}
function deuxV() {
  if (!isUser()) return lockedV('À deux');
  var p = S.parking;
  return (
    '<h1>Balades et parking</h1>' +
    '<div class="card"><h2>Balades favorites</h2>' +
    (S.rides
      .map(function (r, i) {
        return (
          '<div class="row sep"><span>' +
          esc(r.name) +
          '</span><span><button class="btn sm a" data-ride="' +
          i +
          '">Waze</button> <button class="btn sm" data-del="rides" data-i="' +
          i +
          '">×</button></span></div>'
        );
      })
      .join('') || '<div class="muted">Aucune pour l’instant.</div>') +
    '<div class="grid2"><input id="rn" placeholder="Nom"><input id="rd" placeholder="Destination"></div><button class="btn" data-a="addride">Ajouter</button></div>' +
    '<div class="card"><h2>Où je suis ' +
    E('garé', 'garée') +
    '</h2>' +
    (p
      ? '<div class="muted">Le ' +
        fmtD(p.time) +
        ' à ' +
        fmtT(new Date(p.time)) +
        '</div>' +
        (p.photo ? '<img class="park" src="' + p.photo + '" alt="Photo du stationnement">' : '') +
        '<div class="grid2">' +
        (p.lat != null
          ? '<button class="btn a" data-a="goPark">Y retourner</button>'
          : '<span class="muted">Pas de position</span>') +
        '<button class="btn" data-a="unpark">Effacer</button></div>'
      : '<div class="muted">Rien d’enregistré.</div>') +
    '<div class="grid2"><button class="btn" data-a="park">Enregistrer ma place</button><label class="btn" style="color:var(--txt);font-size:15px;justify-content:center">Photo<input type="file" accept="image/*" capture="environment" id="pphoto" style="display:none"></label></div></div>'
  );
}
/* ---------- historique d'entretien (par véhicule : dans chaque entretien, e.hist) ---------- */
function entLog(e, km, date) {
  e.hist = (e.hist || []).filter(function (h) {
    return !(h.date === date && Math.abs((+h.km || 0) - (+km || 0)) < 5);
  });
  e.hist.push({ km: +km || 0, date: date });
  e.hist.sort(function (a, b) {
    return b.km - a.km || String(b.date).localeCompare(a.date);
  });
  if (e.hist.length > 80) e.hist.length = 80;
}
function histHtml(max) {
  var rows = [];
  (S.entretien || []).forEach(function (e) {
    (e.hist || []).forEach(function (h) {
      rows.push({ km: +h.km || 0, date: h.date, name: e.name, zone: e.zone });
    });
  });
  if (!rows.length)
    return '<div class="muted">Rien pour l\u2019instant : chaque « Fait ✓ » s\u2019ajoute ici, avec le km et la date.</div>';
  var G = {};
  rows.forEach(function (r) {
    (G[r.km] = G[r.km] || []).push(r);
  });
  var ks = Object.keys(G)
      .map(Number)
      .sort(function (a, b) {
        return b - a;
      }),
    ZI = { tires: '🛞', chain: '⛓️', oil: '🛢️', brakes: '🛑' };
  var shown = max ? ks.slice(0, max) : ks;
  return (
    shown
      .map(function (k) {
        return (
          '<div class="hgrp"><div class="hkm">À ' +
          k.toLocaleString('fr-FR') +
          ' km</div>' +
          G[k]
            .map(function (r) {
              return (
                '<div class="hrow"><span>' +
                (ZI[r.zone] || '🔧') +
                ' ' +
                esc(r.name) +
                '</span><span class="muted">' +
                (r.date ? new Date(r.date + 'T12:00').toLocaleDateString('fr-FR') : '') +
                '</span></div>'
              );
            })
            .join('') +
          '</div>'
        );
      })
      .join('') +
    (max && ks.length > max
      ? '<button class="btn sm" style="width:100%;justify-content:center" data-a="histall">Voir tout l\u2019historique (' +
        ks.length +
        ' passages)</button>'
      : '')
  );
}
/* historique de l'ER-5 repris de l'ancienne appli (une seule fois) */
var ER5_HIST = {
  pression: [
    [29919, '2026-07-31'],
    [30397, '2026-08-11'],
    [31515, '2026-08-26'],
    [32000, '2026-09-01'],
    [33120, '2026-10-15'],
    [33774, '2026-10-31'],
    [34139, '2026-11-15']
  ],
  pneuAr: [
    [29919, '2026-07-31'],
    [31515, '2026-08-26'],
    [32571, '2026-09-15'],
    [33120, '2026-10-15']
  ],
  pneuAv: [
    [29919, '2026-07-31'],
    [31515, '2026-08-26'],
    [32571, '2026-09-15'],
    [33120, '2026-10-15']
  ],
  freins: [
    [29919, '2026-07-31'],
    [31515, '2026-08-26'],
    [33120, '2026-10-15'],
    [33774, '2026-10-30']
  ],
  graissage: [
    [28035, '2026-06-14'],
    [29420, '2026-06-14'],
    [30128, '2026-08-05'],
    [31515, '2026-08-26'],
    [32000, '2026-09-01'],
    [33120, '2026-10-15'],
    [33774, '2026-10-30']
  ],
  tension: [
    [28035, '2026-06-14'],
    [29420, '2026-06-14'],
    [31515, '2026-08-26'],
    [32571, '2026-09-15']
  ],
  purgeFrein: [[29360, '2026-05-27']],
  vidange: [
    [29360, '2026-06-02'],
    [32000, '2026-09-01']
  ],
  purgeRefroid: [
    [28035, '2026-06-02'],
    [29360, '2026-06-02']
  ]
};
function seedEr5() {
  var seeded = false;
  vehicles().forEach(function (v) {
    var b = v.bike;
    if (b.er5Seed || vKind(b) !== 'moto' || !/kawa/i.test(b.marque || '') || !/er.?5/i.test(b.modele || '')) return;
    withV(b, function () {
      ensureEnt();
      Object.keys(ER5_HIST).forEach(function (id) {
        var e = S.entretien.filter(function (x) {
          return x.id === id;
        })[0];
        if (!e) return;
        normEnt(e);
        ER5_HIST[id].forEach(function (h) {
          entLog(e, h[0], h[1]);
        });
        var last = ER5_HIST[id].slice().sort(function (a, c) {
          return c[0] - a[0];
        })[0];
        if (!(+e.lastKm > last[0])) {
          e.lastKm = last[0];
          e.lastDate = last[1];
        }
      });
      if (!(+b.km >= 34139)) b.km = 34139;
      b.er5Seed = 1;
      seeded = true;
    });
  });
  if (seeded) save();
}
function entSection() {
  var col = { ok: '#6BAF5B', mid: '#FFC21A', bad: '#FF4D4D' },
    ZI = { tires: '🛞', chain: '⛓️', oil: '🛢️', brakes: '🛑' };
  var items = S.entretien.map(function (e, i) {
    return { e: e, i: i, x: entState(e) };
  });
  var grp = { bad: [], mid: [], ok: [] };
  items.forEach(function (it) {
    grp[it.x.st].push(it);
  });
  Object.keys(grp).forEach(function (k) {
    grp[k].sort(function (p, q) {
      return p.x.pct - q.x.pct;
    });
  });
  var every = function (e) {
    var t = [];
    if (e.mode !== 'duree') t.push((+e.everyKm).toLocaleString('fr-FR') + ' km');
    if (e.mode !== 'km') t.push(e.everyMonths + ' mois');
    return 'Tous les ' + t.join(' ou ');
  };
  var tile = function (it) {
    var c = col[it.x.st];
    return (
      '<div class="etile" id="ent-' +
      it.e.id +
      '" style="border-left-color:' +
      c +
      '"><div class="etop"><span class="eic">' +
      (ZI[it.e.zone] || '🔧') +
      '</span><span class="etx"><b>' +
      esc(it.e.name) +
      '</b><span class="eleft" style="color:' +
      c +
      '">' +
      it.x.txt +
      '</span><span class="muted">' +
      every(it.e) +
      '</span></span><button class="btn sm" data-done="' +
      it.i +
      '">Fait ✓</button></div>' +
      '<div class="bar"><i style="width:' +
      Math.round(Math.max(0.03, it.x.pct) * 100) +
      '%;background:' +
      c +
      '"></i></div></div>'
    );
  };
  var head = function (ic2, t, n) {
    return '<div class="ehead">' + ic2 + ' ' + t + ' <span class="muted">(' + n + ')</span></div>';
  };
  return (
    '<div class="card"><div class="row"><h2>Entretiens</h2><span class="epills">' +
    (grp.bad.length ? '<i style="background:#FF4D4D">' + grp.bad.length + '</i>' : '') +
    (grp.mid.length ? '<i style="background:#FFC21A">' + grp.mid.length + '</i>' : '') +
    '<i style="background:#6BAF5B">' +
    grp.ok.length +
    '</i></span></div>' +
    (grp.bad.length ? head('🔴', 'À faire maintenant', grp.bad.length) + grp.bad.map(tile).join('') : '') +
    (grp.mid.length ? head('🟠', 'Bientôt', grp.mid.length) + grp.mid.map(tile).join('') : '') +
    (grp.ok.length
      ? '<details class="eok"><summary>' +
        head('🟢', 'À jour', grp.ok.length) +
        '</summary>' +
        grp.ok.map(tile).join('') +
        '</details>'
      : '') +
    '<div class="grid2" style="margin-top:6px"><button class="btn sm" data-edit="' +
    STEPS.indexOf('Entretien') +
    '">Modifier</button><button class="btn sm" data-a="addent">+ Ajouter</button></div></div>'
  );
}
function motoV() {
  if (!isUser()) return lockedV(vMine());
  var b = S.bike,
    mon = new Date().toISOString().slice(0, 7),
    mc = S.costs.filter(function (c) {
      return c.date.indexOf(mon) === 0;
    });
  var sum = function (cat) {
    return mc
      .filter(function (c) {
        return !cat || c.cat === cat;
      })
      .reduce(function (a, c) {
        return a + c.amount;
      }, 0);
  };
  var mkm = S.trips
    .filter(function (t) {
      return t.date.indexOf(mon) === 0;
    })
    .reduce(function (a, t) {
      return a + t.km;
    }, 0);
  return (
    '<div class="row"><button class="backb" data-go="garage">‹ Garage</button><button class="btn sm" data-edit="' +
    STEPS.indexOf('Ta moto') +
    '">Modifier</button></div>' +
    '<div class="vbh solo" style="--bc:' +
    esc(b.couleur || '#6F7D55') +
    '"><small>' +
    vType().toUpperCase() +
    (b.energie ? ' · ' + esc(b.energie).toUpperCase() : '') +
    '</small><b>' +
    esc(vName()) +
    '</b><span class="vkm">' +
    (+b.km ? Math.round(b.km).toLocaleString('fr-FR') + ' km' : '') +
    '</span><em>' +
    vIco() +
    '</em></div>' +
    '<div class="muted">' +
    [
      b.annee,
      isCar() ? b.energie || '' : b.cylindree ? b.cylindree + ' cm³' : '',
      isCar()
        ? ''
        : (TYPES.filter(function (t) {
            return t[0] === b.type;
          })[0] || [0, ''])[1],
      b.plaque || ''
    ]
      .filter(Boolean)
      .join(' · ') +
    '</div>' +
    (isCar()
      ? ''
      : b.model3d
        ? '<model-viewer id="mv" camera-controls auto-rotate auto-rotate-delay="1500" rotation-per-second="18deg" shadow-intensity="1" shadow-softness="0.8" exposure="1" environment-image="neutral" tone-mapping="aces" interaction-prompt="none" touch-action="pan-y" alt="Ma moto en 3D"></model-viewer><div class="muted" id="mvinfo" style="text-align:center">Chargement de ton modèle 3D…</div>'
        : '<canvas id="m3d" aria-label="Ta moto en 3D, fais glisser pour la tourner"></canvas><div class="muted" style="text-align:center">Fais glisser pour la tourner</div>') +
    (isCar()
      ? ''
      : '<div class="grid2"><label class="btn sm" style="justify-content:center;color:var(--txt)">' +
        (b.model3d ? 'Changer de modèle 3D' : 'Mettre mon modèle 3D') +
        '<input type="file" accept="*/*" onclick="window.picking=true" onchange="impModel(this)" style="display:none"></label>' +
        (b.model3d ? '<button class="btn sm" data-a="model3doff">Moto de base</button>' : '') +
        '</div>') +
    '<div class="card"><div class="row"><h2>Compteur</h2><span><input data-f="bike.km" type="number" inputmode="numeric" value="' +
    Math.round(b.km) +
    '" style="width:120px;text-align:right"> km</span></div><div class="muted">C’est la base de tous les calculs.</div></div>' +
    entSection() +
    '<div class="card"><div class="row"><h2>📜 Historique</h2></div>' +
    histHtml(6) +
    '</div>' +
    shareCard([b]) +
    ((S.garage || []).length
      ? '<button class="btn ghost" style="width:100%;justify-content:center;color:#D9463B;margin-bottom:12px" data-a="vdel">Supprimer ' +
        esc(vName()) +
        '</button>'
      : '') +
    '<div class="card"><h2>Échéances</h2><div class="row sep"><span class="muted">Assurance</span><span>' +
    fmtD(S.dates.assurance) +
    '</span></div><div class="row sep"><span class="muted">Contrôle technique</span><span>' +
    fmtD(S.dates.ct) +
    '</span></div><button class="btn sm" data-edit="' +
    STEPS.indexOf('Entretien') +
    '">Modifier</button></div>' +
    '<div class="card"><h2>Frais ce mois-ci</h2><div class="grid2">' +
    ['Essence', 'Entretien', 'Assurance', 'Équipement']
      .map(function (k) {
        return '<div><div class="muted">' + k + '</div><b>' + sum(k).toFixed(0) + ' €</b></div>';
      })
      .join('') +
    '<div><div class="muted">Coût au km</div><b style="color:var(--acc)">' +
    (mkm ? (sum() / mkm).toFixed(2) + ' €' : '—') +
    '</b></div></div>' +
    '<div class="grid2 sep"><select id="ccat">' +
    ['Essence', 'Entretien', 'Assurance', 'Équipement']
      .map(function (k) {
        return '<option>' + k + '</option>';
      })
      .join('') +
    '</select><input id="camt" type="number" inputmode="decimal" placeholder="€"></div><button class="btn a" data-a="addcost">Ajouter</button></div>'
  );
}
function trajV() {
  if (!isUser()) return lockedV('Trajets');
  var mon = new Date().toISOString().slice(0, 7),
    mt = S.trips.filter(function (t) {
      return t.date.indexOf(mon) === 0;
    });
  return (
    '<h1>Trajets</h1><div class="grid2"><div class="card"><span class="muted">Ce mois-ci</span><span class="stat">' +
    Math.round(
      mt.reduce(function (a, t) {
        return a + t.km;
      }, 0)
    ) +
    ' km</span></div><div class="card"><span class="muted">Trajets</span><span class="stat">' +
    mt.length +
    '</span></div></div>' +
    '<div class="card"><h2>Historique</h2>' +
    (S.trips
      .map(function (t, i) {
        return (
          '<div class="row sep"><span><div>' +
          esc([t.from, t.to].filter(Boolean).join(' → ') || 'Trajet') +
          '</div><div class="muted">' +
          fmtD(t.date) +
          '</div></span><span class="muted" style="text-align:right">' +
          t.km +
          ' km · ' +
          t.min +
          ' min' +
          (t.km && t.min ? '<br>' + Math.round((t.km / t.min) * 60) + ' km/h' : '') +
          '</span>' +
          (t.pts ? '<button class="btn sm a" data-trace="' + i + '">Voir</button>' : '') +
          '<button class="btn sm" data-del="trips" data-i="' +
          i +
          '">×</button></div>'
        );
      })
      .join('') || '<div class="muted">Aucun trajet.</div>') +
    '</div>' +
    '<div class="muted">Enregistré par Go Ride entre le départ et « Bien ' +
    E('arrivé', 'arrivée') +
    ' » (trace GPS réelle, ou distance estimée si le GPS n\u2019a rien capté).</div>'
  );
}
function profilV() {
  if (!isUser())
    return (
      '<h1>Profil</h1><div class="card"><h2>Mode sans compte</h2><div class="muted">Crée ton compte pour débloquer toute l’appli.</div><button class="btn a" data-a="tosignup">Créer mon compte</button></div><div class="card"><h2>Couleur de l’appli</h2>' +
      swatches('accent', ACCENTS) +
      '</div>' +
      permsCard()
    );
  var r = S.rider,
    a = age(r.naissance),
    ini = ((r.prenom || '?')[0] + ((r.nom || '')[0] || '')).toUpperCase();
  var ID = [
    ['Toi', '👤', 'Nom, prénom, naissance, téléphone'],
    ['Permis', '🪪', 'Tes permis et leurs dates'],
    ['Adresses', '🏠', 'Domicile, travail, favoris'],
    ['Santé', '🩺', 'Fiche médicale pour les secours'],
    ['Proches', '📱', 'Qui reçoit tes SMS']
  ];
  return (
    '<div class="row"><h1>Mon compte</h1><button class="btn sm" data-go="plus">Fermer</button></div>' +
    '<button class="card pcard" data-edit="' +
    STEPS.indexOf('Toi') +
    '"><span class="avatar">' +
    esc(ini) +
    '</span><span style="flex:1;min-width:0"><b style="font-size:20px">' +
    esc((r.prenom + ' ' + r.nom).trim() || 'Mon profil') +
    '</b><div class="muted">' +
    esc(S.account.email) +
    (a != null ? ' · ' + a + ' ans' : '') +
    '</div><div class="muted">' +
    esc(permSum()) +
    '</div></span><span class="chev">✏️</span></button>' +
    '<div class="mlist">' +
    ID.map(function (x) {
      return (
        '<button class="mrow" data-edit="' +
        x[0] +
        '"><span class="mic" style="font-size:22px">' +
        x[1] +
        '</span><span class="mtx"><b>' +
        (x[0] === 'Toi' ? 'Mon identité' : x[0]) +
        '</b><span>' +
        x[2] +
        '</span></span><span class="chev">›</span></button>'
      );
    }).join('') +
    (hasMoto()
      ? '<button class="mrow" data-go="equip"><span class="mic" style="font-size:22px">🪖</span><span class="mtx"><b>Mon équipement moto</b><span>' +
        esc(equipSum()) +
        '</span></span><span class="chev">›</span></button>'
      : '') +
    '</div>' +
    '<div class="card"><h2>🧭 Navigation</h2><div class="chips">' +
    NAVS.map(function (n) {
      return (
        '<button class="chip' +
        (navApp() === n[0] ? ' on' : '') +
        '" data-chip="navApp" data-v="' +
        n[0] +
        '">' +
        n[1] +
        '</button>'
      );
    }).join('') +
    '</div>' +
    '<h2 style="margin-top:12px">🎵 Musique</h2><div class="chips">' +
    MUSICS.map(function (n) {
      return (
        '<button class="chip' +
        (musicApp() === n[0] ? ' on' : '') +
        '" data-chip="musicApp" data-v="' +
        n[0] +
        '">' +
        n[1] +
        '</button>'
      );
    }).join('') +
    '</div></div>' +
    '<button class="btn ghost" data-a="restart">🔄 Repartir de zéro (je garde mon compte)</button>' +
    '<button class="btn ghost" data-a="logout">Se déconnecter</button><button class="btn ghost bad" data-a="wipe">Supprimer mon compte et mes données</button>' +
    '<button class="btn ghost" data-go="confid">🔐 Confidentialité</button>'
  );
}
function hasMoto() {
  return vehicles().some(function (v) {
    return vKind(v.bike) === 'moto';
  });
}
var NAVS = [
  ['waze', 'Waze'],
  ['maps', 'Google Maps']
];
var MUSICS = [
  ['ytm', 'YouTube Music'],
  ['spotify', 'Spotify'],
  ['deezer', 'Deezer'],
  ['local', 'Lecteur du téléphone'],
  ['other', 'Autre appli']
];
function navApp() {
  return S.navApp === 'maps' ? 'maps' : 'waze';
}
function musicApp() {
  return MUSICS.some(function (m) {
    return m[0] === S.musicApp;
  })
    ? S.musicApp
    : 'ytm';
}
function musicName() {
  return MUSICS.filter(function (m) {
    return m[0] === musicApp();
  })[0][1];
}
var IC_BRANDS = ['Cardo', 'Sena', 'Interphone', 'Midland', 'FreedConn', 'Autre'],
  AB_TYPES = ['Gilet', 'Blouson', 'Combinaison'];
function equipSum() {
  var q = equip(),
    t = [];
  t.push(q.intercom === 'oui' ? 'Intercom ' + (q.marque || '') : 'Pas d\u2019intercom');
  t.push(q.airbag === 'oui' ? 'Airbag ' + (q.abtype || '').toLowerCase() : 'Pas d\u2019airbag');
  return q.intercom || q.airbag ? t.join(' · ') : 'Intercom, airbag';
}
function equipV() {
  var q = equip(),
    ch = function (k, v, lbl) {
      return (
        '<button class="chip' +
        (q[k] === v ? ' on' : '') +
        '" data-eq="' +
        k +
        '" data-v="' +
        v +
        '">' +
        lbl +
        '</button>'
      );
    };
  return (
    '<div class="row"><h1>Mon équipement</h1><button class="btn sm" data-go="profil">Fermer</button></div>' +
    '<div class="card"><h2>🎧 Intercom Bluetooth dans le casque</h2><div class="chips">' +
    ch('intercom', 'oui', 'Oui') +
    ch('intercom', 'non', 'Non') +
    '</div>' +
    (q.intercom === 'oui'
      ? '<label style="margin-top:12px">Marque</label><div class="chips">' +
        IC_BRANDS.map(function (b) {
          return ch('marque', b, b);
        }).join('') +
        '</div><label style="margin-top:10px">Modèle (facultatif)<input value="' +
        esc(q.modele || '') +
        '" placeholder="Ex. HJC 4X, Packtalk Edge" oninput="equip().modele=this.value;save()"></label><div class="muted" style="margin-top:8px">C\u2019est ton équipement à toi : Go Ride vérifie qu\u2019il est connecté seulement quand tu pars en moto.</div>'
      : '') +
    '</div>' +
    '<div class="card"><h2>🦺 Airbag</h2><div class="chips">' +
    ch('airbag', 'oui', 'Oui') +
    ch('airbag', 'non', 'Non') +
    '</div>' +
    (q.airbag === 'oui'
      ? '<label style="margin-top:12px">Type</label><div class="chips">' +
        AB_TYPES.map(function (b) {
          return ch('abtype', b, b);
        }).join('') +
        '</div><div class="muted" style="margin-top:8px">Pense à vérifier la cartouche et la batterie avant de partir.</div>'
      : '') +
    '</div>'
  );
}
function reglagesV() {
  if (!isUser()) return profilV();
  return (
    '<div class="row"><h1>Paramètres</h1><button class="btn sm" data-go="plus">Fermer</button></div>' +
    '<div class="card"><h2>Apparence</h2>' +
    themePicker() +
    '</div><div class="card"><h2>Couleur d’accent</h2>' +
    swatches('accent', ACCENTS) +
    '</div>' +
    '<div class="card"><h2>Rappels</h2><label>Alerte « pas ' +
    E('arrivé', 'arrivée') +
    ' » après (min)<input type="number" data-f="alertMin" value="' +
    S.alertMin +
    '"></label><label>Lien de ta playlist YouTube Music<input data-f="playlist" value="' +
    esc(S.playlist) +
    '" placeholder="https://music.youtube.com/playlist?list=…"></label></div>' +
    permsCard() +
    '<div class="card"><h2>Sauvegarde</h2><div class="grid2"><button class="btn" data-a="export">Exporter</button><label class="btn" style="color:var(--txt);font-size:15px;justify-content:center">Importer<input type="file" accept="*/*" id="imp" onclick="window.picking=true" onchange="impFile(this)" style="display:none"></label></div></div>' +
    (N && N.getVersionName
      ? '<div class="card"><div class="row"><h2>Version</h2><span class="muted">' +
        esc(N.getVersionName()) +
        '</span></div>' +
        (UPD
          ? '<div class="muted" id="updp">' +
            esc(updState || 'Version n° ' + UPD.n + ' disponible') +
            '</div><button class="btn a" data-a="update">Mettre à jour</button>'
          : '<button class="btn" data-a="checkupd">Vérifier les mises à jour</button>') +
        '</div>'
      : '') +
    '<div class="muted" style="text-align:center">Les infos de ton compte sont dans Menu › ton nom.</div>'
  );
}
/* le genre sert aussi au SMS d'alerte envoyé par Android (« bien arrivé / arrivée ») */
function syncGenre() {
  if (N && N.setGenre) N.setGenre((S.rider && S.rider.genre) || 'h');
}
function permsCard() {
  if (!N) return '';
  var na = N.hasNotifAccess && N.hasNotifAccess();
  return (
    '<div class="card"><h2>Autorisations Android</h2>' +
    '<div class="row sep"><span>Musique en cours</span>' +
    (na ? '<span class="ok">Activée</span>' : '<button class="btn sm a" data-a="notifaccess">Autoriser</button>') +
    '</div>' +
    '<div class="row sep"><span>SMS automatiques</span>' +
    (N.hasSmsPermission && N.hasSmsPermission()
      ? '<span class="ok">Activés</span>'
      : '<button class="btn sm a" data-a="smssetup">Activer</button>') +
    '</div>' +
    '<button class="btn" style="width:100%;justify-content:center;margin-top:8px" data-a="permrecap">🔐 Voir le récap des autorisations</button></div>'
  );
}

function goBox() {
  return '<button class="gobig" data-go="carte"><span class="gi">🧭</span><span><b>Où on va ?</b><small>Carte · adresses · SMS auto</small></span></button><button class="qline" data-a="quickaddr">⭐ Adresses rapides</button>';
}
function savedList() {
  var out = [];
  if (S.addr.home && S.addr.home.lat != null) out.push({ k: 'home', ic: '🏠', t: 'Maison', a: S.addr.home });
  if (S.addr.work && !S.addr.work.off && S.addr.work.lat != null)
    out.push({ k: 'work', ic: '💼', t: 'Travail', a: S.addr.work });
  (S.favs || []).forEach(function (f, i) {
    out.push({ k: 'fav' + i, ic: '⭐', t: f.name || f.label.split(',')[0], a: f, fav: i });
  });
  (S.recents || []).forEach(function (r, i) {
    if (
      !out.some(function (o) {
        return o.a.label === r.label;
      })
    )
      out.push({ k: 'rec' + i, ic: '🕘', t: r.label.split(',')[0], a: r });
  });
  return out;
}
/* ---------- confidentialité ---------- */
function confidV() {
  var li = function (t) {
    return '<li>' + t + '</li>';
  };
  return (
    '<div class="row"><h1>Confidentialité</h1><button class="btn sm" data-go="plus">Fermer</button></div>' +
    '<div class="card"><h2>📱 Sur ton téléphone</h2><ul class="plain">' +
    li('Ton profil, tes véhicules, l’entretien, tes adresses et ton journal de route.') +
    li(
      'Tes <b>infos santé</b> (groupe sanguin, allergies, traitement, contact d’urgence) restent <b>uniquement ici</b>, sauf si tu actives leur sauvegarde dans l’étape Santé.'
    ) +
    '</ul></div>' +
    '<div class="card"><h2>☁️ Dans le cloud (si tu as un compte)</h2><ul class="plain">' +
    li('Hébergement : Google Firebase, base de données en <b>Belgique</b> (Union européenne).') +
    li('Une copie de tes données pour les retrouver sur un autre téléphone. Toi seul peux la lire.') +
    li('Ton prénom et tes véhicules : visibles <b>seulement par tes amis</b>.') +
    li(
      'Ta position en direct pendant un trajet : visible par tes amis, et par les personnes qui ont le lien de suivi envoyé par SMS. À la fin du trajet, <b>le tracé est effacé</b> du lien.'
    ) +
    '</ul></div>' +
    '<div class="card"><h2>🌍 Services utilisés</h2><div class="muted">Ils reçoivent seulement ce qu’il faut pour répondre (une position ou une adresse), sans ton nom :</div><ul class="plain">' +
    li('Itinéraires : OSRM') +
    li('Adresses : Géoplateforme IGN, Photon (komoot), Nominatim (OpenStreetMap)') +
    li('Carte : OpenStreetMap · stations : prix-carburants (data.gouv), Overpass') +
    li('Météo : Open-Meteo · mises à jour : GitHub') +
    li('SMS (départ, arrivée, batterie faible à 10 %) : envoyés par ton téléphone, à tes contacts uniquement') +
    '</ul></div>' +
    '<div class="card"><h2>✋ Tes droits</h2><div class="muted">Tu peux corriger tes infos à tout moment dans ton profil, et tout effacer définitivement : ton compte et toutes tes données en ligne et sur ce téléphone.</div>' +
    '<button class="btn ghost bad" style="width:100%;justify-content:center;margin-top:10px" data-a="wipe">Supprimer mon compte et mes données</button></div>' +
    '<div class="muted" style="text-align:center">Go Ride est une appli personnelle, sans publicité ni revente de données.</div>'
  );
}
function delaccV() {
  var online = window.Social && S.mode === 'user' && S.account;
  return (
    '<div class="row"><h1>Supprimer mon compte</h1><button class="btn sm" data-go="plus">Annuler</button></div>' +
    '<div class="card"><h2>⚠️ C’est définitif</h2><div class="muted">Seront effacés :</div><ul class="plain">' +
    '<li>tes données sur ce téléphone (profil, véhicules, trajets, santé…)</li>' +
    (online
      ? '<li>ta copie dans le cloud, tes liens d’amitié, tes liens de suivi</li><li>ton compte ' +
        esc(S.account.email || '') +
        '</li>'
      : '') +
    '</ul>' +
    (online
      ? '<label>Ton mot de passe, pour confirmer</label><input id="delpw" type="password" autocomplete="current-password">'
      : '') +
    '<button class="btn" style="width:100%;justify-content:center;margin-top:12px;background:#d93636;color:#fff" data-a="wipego">Tout supprimer définitivement</button></div>'
  );
}
function destV() {
  if (!S.addr.other) S.addr.other = { label: '', lat: null, lon: null };
  var a = S.addr.other,
    ok = window._destFresh && a.lat != null,
    sl = savedList();
  var isFav =
    ok &&
    (S.favs || []).some(function (f) {
      return f.label === a.label;
    });
  return (
    '<div class="row"><h1>Où vas-tu ?</h1><button class="btn sm" data-go="home">Fermer</button></div>' +
    '<div class="mapsearch"><input data-f="addr.other.label" data-addr="other" value="' +
    (ok ? esc(a.label) : '') +
    '" placeholder="🔎 Adresse, magasin, société…" autocomplete="off"><div class="sug" id="sug-other" hidden></div><div id="addrst-other" hidden></div></div>' +
    (ok
      ? ''
      : '<button class="big" data-a="freeride" style="min-height:64px"><span style="font-size:28px">🛣️</span><span><b>Balade libre</b><span>Sans destination, je trace ton parcours</span></span></button>') +
    (ok
      ? '<button class="big" data-a="pars" data-dest="other" style="min-height:76px">' +
        ic('send', 'currentColor', 32) +
        '<span><b>Départ</b><span>' +
        esc(a.label) +
        '</span></span></button>' +
        '<div class="grid2"><button class="btn sm" data-a="' +
        (isFav ? 'unfav' : 'fav') +
        '">' +
        (isFav ? '★ Enregistrée' : '☆ Enregistrer l’adresse') +
        '</button><button class="btn sm" data-a="cleardest">✕ Changer</button></div>'
      : '') +
    (sl.length
      ? '<div class="card"><h2>Adresses enregistrées</h2>' +
        sl
          .map(function (o) {
            return (
              '<button class="saved" data-saved="' +
              o.k +
              '"><span class="si">' +
              o.ic +
              '</span><span><b>' +
              esc(o.t) +
              '</b><small>' +
              esc(o.a.label) +
              '</small></span></button>'
            );
          })
          .join('') +
        '</div>'
      : '<div class="muted">Tes adresses enregistrées et tes dernières destinations apparaîtront ici.</div>')
  );
}
var VIEWS = {
  garage: garageV,
  equip: equipV,
  reglages: reglagesV,
  dest: destV,
  confid: confidV,
  delacc: delaccV,
  home: homeV,
  secu: secuV,
  deux: deuxV,
  moto: motoV,
  trajets: trajV,
  profil: profilV
};
var SUBMENU = ['secu', 'trajets', 'deux', 'profil', 'reglages', 'equip', 'garage', 'moto'],
  SUBGAR = [],
  SUBAMIS = ['amisadd', 'amisride'];
var NAV = [
  ['home', 'home', 'Accueil'],
  ['secu', 'shield', 'Sécurité'],
  ['deux', 'duo', 'À deux'],
  ['moto', 'bike', 'Ma moto'],
  ['trajets', 'chart', 'Trajets']
];
var fadeNext = true;
function render() {
  if (viewer) {
    viewer.destroy();
    viewer = null;
  }
  var app = $('#app'),
    nav = $('#nav'),
    act = document.activeElement,
    focusId = act && act.id;
  if (view === 'onb' && !S.onboarded && !S.introDone && !editFrom)
    setTimeout(function () {
      introFlow();
    }, 0);
  if (view === 'auth' || view === 'onb') {
    app.className = 'noNav';
    nav.innerHTML = '';
    app.innerHTML = view === 'auth' ? authV() : onbV();
  } else {
    app.className = '';
    app.innerHTML = (VIEWS[view] || VIEWS.home)();
    nav.innerHTML = NAV.map(function (n) {
      return (
        '<button class="' +
        (view === n[0] ||
        (n[0] === 'plus' && SUBMENU.indexOf(view) >= 0) ||
        (n[0] === 'amis' && SUBAMIS.indexOf(view) >= 0) ||
        (n[0] === 'garage' && SUBGAR.indexOf(view) >= 0)
          ? 'on'
          : '') +
        (!isUser() && n[0] !== 'home' ? ' lock' : '') +
        '" data-go="' +
        n[0] +
        '">' +
        ic(n[1], 'currentColor', 22) +
        n[2] +
        '</button>'
      );
    }).join('');
    if (view === 'moto' && isUser() && isCar()) {
    } else if (view === 'moto' && isUser() && S.bike.model3d) showModel();
    else if (view === 'moto' && isUser() && window.Moto3D && $('#m3d'))
      viewer = Moto3D.create($('#m3d'), {
        type: S.bike.type,
        color: S.bike.couleur,
        status: bikeStatus(),
        perso: S.bike.perso
      });
  }
  document.body.classList.toggle('mapmode', view === 'carte');
  if (fadeNext) {
    app.classList.remove('fade');
    void app.offsetWidth;
    app.classList.add('fade');
    fadeNext = false;
  } else app.classList.remove('fade');
  if (focusId && document.getElementById(focusId)) document.getElementById(focusId).focus();
  clearInterval(npTimer);
  if (view === 'home') checkUpdate(false);
  if (view === 'garage') garageDrag();
  if (view === 'home' || view === 'carte') setTimeout(checkLoc, 600);
  clearInterval(rideTimer);
  if ((view === 'home' || view === 'carte') && S.current) rideTimer = setInterval(tickRide, 2000);
  if (view === 'home' && N)
    npTimer = setInterval(function () {
      var n = readNP();
      if (JSON.stringify(n) !== JSON.stringify(NP)) render();
    }, 3000);
}
function go(v) {
  view = v;
  fadeNext = true;
  render();
  window.scrollTo(0, 0);
}

/* bouton retour Android : onglet -> accueil -> fermer l'appli */
window.goBack = function () {
  var ov = document.querySelector('.wheel-ov');
  if (ov) {
    ov.remove();
    return true;
  }
  if (view === 'onb' && editFrom) {
    var v0 = editFrom;
    editFrom = null;
    go(v0);
    return true;
  }
  if (view === 'onb') {
    if (step > 0) {
      step--;
      render();
      return true;
    }
    if (S.onboarded) {
      go('profil');
      return true;
    }
    return false;
  }
  if (view === 'auth') {
    if (authMode !== 'choice') {
      authMode = 'choice';
      authErr = '';
      fadeNext = true;
      render();
      return true;
    }
    return false;
  }
  if (view === 'home') return false;
  if (window.invBack && window.invBack()) return true;
  if (view === 'equip') {
    go('profil');
    return true;
  }
  if (VIEWS.plus && SUBMENU.indexOf(view) >= 0) {
    go('plus');
    return true;
  }
  if (SUBAMIS.indexOf(view) >= 0) {
    go('amis');
    return true;
  }
  go('home');
  return true;
};
history.pushState({ g: 1 }, '');
window.addEventListener('popstate', function () {
  if (window.goBack()) history.pushState({ g: 1 }, '');
  else history.back();
});
