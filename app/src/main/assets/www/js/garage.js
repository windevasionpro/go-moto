/* Go Ride — garage.js : Garage : liste des véhicules, réorganisation, corbeille (7 jours), partage. */
/* ---------- garage : plusieurs véhicules ---------- */
function withV(bike, fn) {
  if (bike === S.bike) return fn();
  var g = (S.garage || []).filter(function (x) {
    return x.bike === bike;
  })[0];
  if (!g) return null;
  var sv = [S.bike, S.entretien, S.factures, S.dates];
  S.bike = g.bike;
  S.entretien = g.entretien || [];
  S.factures = g.factures || [];
  S.dates = g.dates || {};
  try {
    return fn();
  } finally {
    g.entretien = S.entretien;
    g.factures = S.factures;
    g.dates = S.dates;
    S.bike = sv[0];
    S.entretien = sv[1];
    S.factures = sv[2];
    S.dates = sv[3];
  }
}
function allAlerts() {
  var out = [];
  vehicles().forEach(function (v) {
    (
      withV(v.bike, function () {
        ensureEnt();
        return alerts();
      }) || []
    ).forEach(function (a) {
      out.push([a[0], a[1], a[2], a[3] || null, v.bike]);
    });
  });
  return out.sort(function (a, b) {
    return (a[2] === 'bad' ? 0 : 1) - (b[2] === 'bad' ? 0 : 1);
  });
}
function vState(b) {
  var al =
      withV(b, function () {
        ensureEnt();
        return alerts();
      }) || [],
    bad = al.filter(function (x) {
      return x[2] === 'bad';
    }),
    mid = al.filter(function (x) {
      return x[2] === 'mid';
    });
  if (bad.length) return { st: 'bad', txt: bad[0][0] + ' à faire' };
  if (mid.length) return { st: 'mid', txt: mid[0][0] + ' bientôt' };
  return { st: 'ok', txt: 'OK' + (+b.km ? ' · ' + Math.round(b.km).toLocaleString('fr-FR') + ' km' : '') };
}
var STC = { ok: '#6BAF5B', mid: '#E2742B', bad: '#D9463B' };
function useV(bike) {
  if (bike !== S.bike && bike.vid) switchV(bike.vid);
}
function safeHtml(fn) {
  try {
    return fn();
  } catch (e) {
    try {
      console.error('bloc ignoré : ' + e.message);
    } catch (_) {}
    return '';
  }
}
function watchList(max) {
  var al = allAlerts();
  if (!al.length) return '';
  var icon = function (n) {
    return /vidange|huile/i.test(n)
      ? '🛢️'
      : /pneu|pression/i.test(n)
        ? '🛞'
        : /cha[iî]ne/i.test(n)
          ? '⛓️'
          : /frein|plaquette|disque/i.test(n)
            ? '🛑'
            : /assurance/i.test(n)
              ? '🛡️'
              : /contr[oô]le/i.test(n)
                ? '📋'
                : '🔧';
  };
  var multi = vehicles().length > 1;
  return (
    '<div class="sech"><b>À surveiller</b></div>' +
    al
      .slice(0, max || 4)
      .map(function (x) {
        return (
          '<button class="wrow" data-goent="' +
          (x[3] || 'dates') +
          '" data-gv="' +
          esc((x[4] && x[4].vid) || '') +
          '"><i class="wic ' +
          x[2] +
          '">' +
          icon(x[0]) +
          '</i><span><b>' +
          esc(x[0]) +
          (multi ? ' · ' + esc(vName(x[4])) : '') +
          '</b><small>' +
          esc(x[1]) +
          '</small></span><i class="sd" style="background:' +
          STC[x[2]] +
          '"></i></button>'
        );
      })
      .join('')
  );
}
function garageV() {
  if (!isUser()) return lockedV('Garage');
  return (
    '<div class="row"><h1>Garage</h1><button class="btn sm a" data-a="vadd">＋ Ajouter</button></div><div class="muted">Touche un véhicule pour sa fiche. Appui long puis glisse pour changer l\u2019ordre.</div><div id="vlist">' +
    vOrdered()
      .map(function (v) {
        var b = v.bike,
          st = vState(b);
        return (
          '<button class="vbig" data-gv="' +
          esc(b.vid || '') +
          '"><span class="vbh" style="--bc:' +
          esc(b.couleur || '#6F7D55') +
          '"><small>' +
          vType(b).toUpperCase() +
          (b.energie ? ' · ' + esc(b.energie).toUpperCase() : '') +
          '</small><b>' +
          esc(vName(b)) +
          '</b><em>' +
          vIco(b) +
          '</em></span><span class="vbf"><span><i class="sd" style="background:' +
          STC[st.st] +
          '"></i>' +
          esc(st.txt) +
          (b.share && b.share.on ? ' · 🔑' : '') +
          '</span><span class="muted">Fiche ›</span></span></button>'
        );
      })
      .join('') +
    shareCard(
      vOrdered().map(function (v) {
        return v.bike;
      })
    ) +
    (function () {
      var T = (S.vtrash || []).filter(function (x) {
        return Date.now() - x.t < 7 * 864e5;
      });
      if (!T.length) return '';
      return (
        '<div class="card"><h2>🗑️ Supprimés récemment</h2>' +
        T.map(function (x) {
          var j = Math.max(0, 7 - Math.floor((Date.now() - x.t) / 864e5));
          return (
            '<div class="row sep"><span>' +
            vIco(x.pack.bike) +
            ' <b>' +
            esc(vName(x.pack.bike)) +
            '</b><div class="muted">Encore ' +
            j +
            ' jour' +
            (j > 1 ? 's' : '') +
            '</div></span><button class="btn sm a" data-vrest="' +
            x.t +
            '">Restaurer</button></div>'
          );
        }).join('') +
        '</div>'
      );
    })()
  );
}
function ensureEnt() {
  if (!S.entretien || !S.entretien.length) {
    S.entretien = (isCar() ? ENT_DEF_AUTO : ENT_DEF).map(function (x) {
      return x[2] === 'km'
        ? { id: x[0], name: x[1], kind: 'km', every: x[3], zone: x[4], due: (+S.bike.km || 0) + x[3] }
        : { id: x[0], name: x[1], kind: 'jours', every: x[3], zone: x[4], due: addDays(x[3]) };
    });
  }
  S.entretien.forEach(normEnt);
}
function entState(e) {
  normEnt(e);
  var parts = [];
  if (e.mode !== 'duree') {
    var left = +e.lastKm + +e.everyKm - (+S.bike.km || 0);
    parts.push({
      left: left,
      pct: left / e.everyKm,
      txt:
        left === 0
          ? 'à faire maintenant'
          : left < 0
            ? 'dépassé de ' + Math.round(-left) + ' km'
            : 'dans ' + Math.round(left) + ' km',
      st: left <= 0 ? 'bad' : left <= Math.max(200, e.everyKm * 0.25) ? 'mid' : 'ok'
    });
  }
  if (e.mode !== 'km') {
    var d = daysTo(addMonths(e.lastDate, e.everyMonths)),
      tot = e.everyMonths * 30.4;
    parts.push({
      left: d,
      pct: d / tot,
      txt:
        d === 0
          ? 'aujourd’hui'
          : d < 0
            ? 'dépassé de ' + -d + ' j'
            : d > 60
              ? 'dans ' + Math.round(d / 30.4) + ' mois'
              : 'dans ' + d + ' jours',
      st: d <= 0 ? 'bad' : d <= Math.max(7, tot * 0.1) ? 'mid' : 'ok'
    });
  }
  parts.sort(function (x, y) {
    return x.pct - y.pct;
  });
  var r = { ok: 0, mid: 1, bad: 2 },
    st = parts.reduce(function (a, p) {
      return r[p.st] > r[a] ? p.st : a;
    }, 'ok');
  var txt = parts
    .map(function (p) {
      return p.txt;
    })
    .join(' ou ');
  return {
    left: parts[0].left,
    pct: Math.max(0, Math.min(1, parts[0].pct)),
    st: st,
    txt: txt.charAt(0).toUpperCase() + txt.slice(1)
  };
}
function daysTo(d) {
  return d ? Math.ceil((new Date(d) - Date.now()) / 864e5) : null;
}
function bikeStatus() {
  ensureEnt();
  var rank = { ok: 0, mid: 1, bad: 2 },
    z = { tires: 'ok', chain: 'ok', oil: 'ok', brakes: 'ok' };
  S.entretien.forEach(function (e) {
    var st = entState(e).st,
      k = e.zone || 'oil';
    if (rank[st] > rank[z[k] || 'ok']) z[k] = st;
  });
  return z;
}
function alerts() {
  var out = [],
    a = daysTo(S.dates.assurance),
    c = daysTo(S.dates.ct);
  S.entretien.forEach(function (e) {
    var x = entState(e);
    if (x.st !== 'ok') out.push([e.name, x.txt, x.st, e.id]);
  });
  if (a != null && a <= 30)
    out.push(['Assurance', a < 0 ? 'Expirée' : 'Échéance dans ' + a + ' j', a < 0 ? 'bad' : 'mid']);
  if (c != null && c <= 30)
    out.push(['Contrôle technique', c < 0 ? 'Dépassé' : 'Dans ' + c + ' j', c < 0 ? 'bad' : 'mid']);
  return out;
}
