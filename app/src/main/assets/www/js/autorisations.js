/* Go Ride — autorisations.js : Récapitulatif des autorisations Android nécessaires (GPS, notifications, SMS, Bluetooth…). */
/* ---------- récap des autorisations ---------- */
function permList(mode) {
  if (!N || !N.locationState) return [];
  var loc = N.locationState();
  return [
    {
      t: '📍 Localisation',
      why: 'Carte, temps de trajet, suivi en direct',
      ok: loc === 'ok',
      fix: loc === 'off' ? 'locsettings' : 'perms',
      must: 1
    },
    {
      t: '🔔 Notifications',
      why: 'Notification de trajet, alerte si pas ' + E('arrivé', 'arrivée'),
      ok: !N.hasNotifPermission || N.hasNotifPermission(),
      fix: 'perms',
      must: 1
    },
    {
      t: '✉️ SMS automatiques',
      why: 'Le SMS de départ part tout seul',
      ok: !!(N.hasSmsPermission && N.hasSmsPermission()),
      fix: 'smssetup'
    }
  ].concat(mode === 'trip' || mode === 'recap' ? intercomItem() : []);
}
function equip() {
  return S.equip || (S.equip = {});
}
function btInfo() {
  try {
    return N && N.btState ? JSON.parse(N.btState()) : null;
  } catch (e) {
    return null;
  }
}
function intercomItem() {
  var q = equip();
  if (q.intercom !== 'oui' || isCar()) return [];
  var b = btInfo();
  if (!b) return [];
  var brand = q.marque || 'Autre',
    RX = {
      Cardo: /cardo|packtalk|freecom|spirit|smartpack|scala|hjc|\b4x\b|edge|nexus|neo\b/i,
      Sena: /sena|\b(5|10|20|30|50|60)s\b|spider|srl|outrush/i,
      Interphone: /interphone|cellularline|u-?com|tour|sport/i,
      Midland: /midland|btx|bt ?(pro|next|mini)/i,
      FreedConn: /freedconn|t-?com|t-?max|fx|kx|r1/i
    };
  var mw = String(q.modele || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(function (w) {
      return w.length >= 2;
    });
  var con =
    b.perm &&
    b.on &&
    !!b.devices &&
    ((RX[brand] ? RX[brand].test(b.devices) : true) ||
      (mw.length &&
        mw.some(function (w) {
          return b.devices.toLowerCase().indexOf(w) >= 0;
        })));
  return [
    {
      t: '🎧 ' + (brand === 'Autre' ? 'Intercom' : brand) + ' connecté',
      why: !b.perm
        ? 'Autorise le Bluetooth pour vérifier'
        : !b.on
          ? 'Le Bluetooth est coupé'
          : con
            ? 'Connecté : ' + b.devices
            : 'Allume ton intercom et connecte-le',
      ok: con,
      fix: !b.perm ? 'btperm' : 'btsettings'
    }
  ];
}
function permSheet(mode, onGo) {
  var L2 = permList(mode);
  if (!L2.length) {
    if (onGo) onGo();
    return;
  }
  var miss = L2.filter(function (x) {
    return !x.ok;
  });
  if (mode === 'trip' && !miss.length) {
    toast('✅ Tout est prêt : position, SMS, notifications' + (equip().intercom === 'oui' ? ', intercom' : ''));
    if (onGo) onGo();
    return;
  }
  if (mode === 'open' && (!miss.length || window._permAsked)) return;
  if (mode === 'open') window._permAsked = true;
  var old = document.getElementById('permsheet');
  if (old) old.remove();
  var ov = document.createElement('div');
  ov.className = 'sheet';
  ov.id = 'permsheet';
  ov._mode = mode;
  ov._go = onGo;
  var draw = function () {
    var L3 = permList(mode),
      m = L3.filter(function (x) {
        return !x.ok;
      }).length;
    ov.innerHTML =
      '<div class="sheet-in"><h2>' +
      (mode === 'trip' ? vIco() + ' Avant de partir' : '🔐 Autorisations') +
      '</h2><div class="muted" style="margin:4px 0 10px">' +
      (m ? m + ' chose' + (m > 1 ? 's' : '') + ' à activer pour que tout marche' : '✅ Tout est activé') +
      '</div>' +
      L3.map(function (x) {
        return (
          '<div class="prow"><span><b>' +
          x.t +
          '</b><small>' +
          x.why +
          '</small></span>' +
          (x.ok ? '<span class="pok">✅</span>' : '<button class="btn sm a" data-a="' + x.fix + '">Activer</button>') +
          '</div>'
        );
      }).join('') +
      (mode === 'trip'
        ? '<button class="btn a" style="width:100%;justify-content:center;margin-top:12px" id="pgo">' +
          (m ? 'Partir quand même' : 'C’est parti') +
          '</button>'
        : '') +
      '<button class="btn ghost" style="width:100%;justify-content:center;margin-top:8px" id="pclose">' +
      (mode === 'trip' ? 'Annuler' : m ? 'Plus tard' : 'Fermer') +
      '</button></div>';
    var g = ov.querySelector('#pgo');
    if (g)
      g.onclick = function () {
        ov.remove();
        if (onGo) onGo();
      };
    ov.querySelector('#pclose').onclick = function () {
      ov.remove();
    };
  };
  ov._draw = draw;
  draw();
  document.body.appendChild(ov);
}
function checkLoc() {
  permSheet('open');
}
