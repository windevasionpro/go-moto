/* Go Ride — trajet.js : Statut « en route », récapitulatif de balade et tracé du trajet. */
/* ---------- statut « en route » ---------- */
function trk() {
  try {
    return N && N.trackStatus ? JSON.parse(N.trackStatus()) : {};
  } catch (e) {
    return {};
  }
}
function rideCard(c) {
  var t = trk(),
    mins = Math.max(0, Math.round((Date.now() - c.start) / 60000));
  return (
    '<div class="card ride"><div class="row"><span class="live"><i></i>EN ROUTE</span><span class="row" style="gap:10px"><span class="muted" id="rtime">' +
    (mins < 60 ? mins + ' min' : Math.floor(mins / 60) + ' h ' + ('0' + (mins % 60)).slice(-2)) +
    '</span><button class="xbtn" data-a="canceltrip" aria-label="Annuler le trajet">✕</button></span></div>' +
    '<div class="muted">' +
    (c.dest === 'free'
      ? 'Balade libre'
      : 'Vers ' +
        (c.dest === 'work' ? 'le travail' : c.dest === 'home' ? 'la maison' : esc(c.label || 'destination'))) +
    (c.eta ? ' · arrivée vers ' + fmtT(new Date(c.eta)) : '') +
    '</div>' +
    '<div class="rstats"><div><b id="rkm">' +
    (t.km != null ? (+t.km).toFixed(1) : '–') +
    '</b><span>km</span></div><div><b id="rspd">' +
    Math.round(t.spd || 0) +
    '</b><span>km/h</span></div><div><b id="rmax">' +
    Math.round(t.max || 0) +
    '</b><span>max</span></div></div>' +
    '<div class="rchecks">' +
    (c.live ? '<span class="pub">📡 Trajet publié</span>' : '') +
    '<span>✅ SMS envoyé</span><span>' +
    (t.on ? '✅' : '➖') +
    ' Trace GPS</span></div>' +
    (window.nextStopHtml ? nextStopHtml() : '') +
    (c.dest === 'free'
      ? '<button class="btn a" style="width:100%;justify-content:center" data-a="arrivee">' +
        ic('check', 'currentColor', 20) +
        ' Terminer la balade</button></div>'
      : '<div class="grid2"><button class="btn" data-a="waze">' +
        ic('nav', 'currentColor', 20) +
        ' ' +
        (navApp() === 'maps' ? 'Maps' : 'Waze') +
        '</button><button class="btn a" data-a="arrivee">' +
        ic('check', 'currentColor', 20) +
        ' Bien ' +
        E('arrivé', 'arrivée') +
        '</button></div></div>')
  );
}
var rideTimer = 0;
function tickRide() {
  var t = trk(),
    c = S.current;
  if (!c) return;
  var mins = Math.max(0, Math.round((Date.now() - c.start) / 60000)),
    set = function (id, v) {
      var el = document.getElementById(id);
      if (el) el.textContent = v;
    };
  set('rtime', mins < 60 ? mins + ' min' : Math.floor(mins / 60) + ' h ' + ('0' + (mins % 60)).slice(-2));
  if (t.km != null) set('rkm', (+t.km).toFixed(1).replace('.', ','));
  set('rspd', Math.round(t.spd || 0));
  set('rmax', Math.round(t.max || 0));
}
/* ---------- récap de balade ---------- */
function wxIco(c) {
  c = +c;
  return c === 0
    ? '☀️'
    : c <= 2
      ? '🌤️'
      : c === 3
        ? '☁️'
        : c <= 48
          ? '🌫️'
          : c <= 67 || (c >= 80 && c <= 82)
            ? '🌧️'
            : c <= 77 || c === 85 || c === 86
              ? '🌨️'
              : c >= 95
                ? '⛈️'
                : '🌥️';
}
function showRecap(i) {
  var t = S.trips[i];
  if (!t) return;
  var old = document.getElementById('recap');
  if (old) old.remove();
  var dur = t.min || 0,
    durTxt =
      dur < 60
        ? '<b>' + dur + '</b><small>min</small>'
        : '<b>' + Math.floor(dur / 60) + 'h' + ('0' + (dur % 60)).slice(-2) + '</b>';
  var avg = t.mov ? (t.km / t.mov) * 60 : t.min ? (t.km / t.min) * 60 : 0;
  var d0 = t.t0 ? new Date(t.t0) : new Date(t.date),
    d1 = t.t1 ? new Date(t.t1) : new Date(d0.getTime() + (t.min || 0) * 60000);
  var day = d0.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'short' });
  day = day.charAt(0).toUpperCase() + day.slice(1);
  var who = isUser() && S.rider.prenom ? ', ' + esc(S.rider.prenom) : '';
  var title = (!t.free && t.ico && t.ico !== '🏍️' ? 'Bien ' + E('arrivé', 'arrivée') : 'Belle balade') + who + ' ! 🏁';
  var st = function (lab, val) {
    return '<div class="rcst"><span>' + lab + '</span>' + val + '</div>';
  };
  var km = (+t.km || 0).toFixed(1).replace('.', ',');
  var ov = document.createElement('div');
  ov.id = 'recap';
  ov.className = 'recap';
  ov.innerHTML =
    '<div class="rcmap" id="rcmap">' +
    (t.pts && t.pts.length > 1
      ? ''
      : '<div class="rcnomap">' + (t.ico || '🏍️') + '<div>Pas de tracé GPS pour ce trajet</div></div>') +
    '</div>' +
    '<div class="rctop"><div class="rcpill">' +
    (t.ico || vIco()) +
    ' ' +
    esc(t.veh || vName()) +
    ' · ' +
    d0.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) +
    '</div><button class="rcx" data-rc="close" aria-label="Fermer">✕</button></div>' +
    '<div class="rcsheet"><h1>' +
    title +
    '</h1><div class="muted rcsub">' +
    day +
    ' · ' +
    fmtT(d0) +
    ' → ' +
    fmtT(d1) +
    '</div>' +
    '<div class="rcroute"><i style="background:#3DDC84"></i>' +
    esc(t.fromName || t.from || 'Départ') +
    '<span class="rcln"></span><i style="background:var(--acc)"></i><b>' +
    esc(t.toName || (t.to || 'Destination').split(',')[0]) +
    '</b></div>' +
    '<div class="rcgrid"><div class="rcst rcbig"><div><span>Distance</span><b>' +
    km +
    '</b><small>km</small></div><div class="rcemo">🛣️</div></div>' +
    st('Durée', durTxt) +
    st('Moyenne', '<b>' + Math.round(avg) + '</b><small>km/h</small>') +
    st('Vitesse max', t.max ? '<b>' + Math.round(t.max) + '</b><small>km/h</small>' : '<b>–</b>') +
    st('En roulant', t.mov ? '<b>' + t.mov + '</b><small>min</small>' : '<b>–</b>') +
    '</div>' +
    '<div class="rcbadges"><div id="rcwx"' +
    (t.temp == null ? ' style="display:none"' : '') +
    '>' +
    (t.temp != null ? wxIco(t.wc) + ' ' + t.temp + '°' : '') +
    '</div>' +
    (t.conso && t.km ? '<div>⛽ ≈ ' + ((t.km * t.conso) / 100).toFixed(1).replace('.', ',') + ' L</div>' : '') +
    (t.sms ? '<div>📲 SMS envoyé</div>' : '') +
    (t.gps === false ? '<div>📏 Distance estimée</div>' : '') +
    '</div>' +
    '<div class="rcbtns"><button class="btn" data-rc="share">📤 Partager</button><button class="btn a" data-rc="close">Fermer</button></div></div>';
  document.body.appendChild(ov);
  ov.addEventListener('click', function (e) {
    var b = e.target.closest('[data-rc]');
    if (!b) return;
    if (b.dataset.rc === 'close') {
      ov.classList.add('out');
      setTimeout(function () {
        ov.remove();
      }, 250);
      return;
    }
    var txt =
      (t.ico && t.ico !== '🏍️' ? 'Trajet en ' + (t.ico === '🚐' ? 'van 🚐' : 'voiture 🚗') : 'Balade à moto 🏍️') +
      '\n' +
      (t.fromName || 'Départ') +
      ' → ' +
      (t.toName || t.to || '') +
      '\n🛣️ ' +
      km +
      ' km · ⏱️ ' +
      (dur < 60 ? dur + ' min' : Math.floor(dur / 60) + 'h' + ('0' + (dur % 60)).slice(-2)) +
      '\n⚡ Moyenne ' +
      Math.round(avg) +
      ' km/h' +
      (t.max ? ' · max ' + Math.round(t.max) + ' km/h' : '') +
      '\n— Go Ride';
    if (N && N.shareText) N.shareText(txt, 'Go Ride');
    else if (navigator.share) navigator.share({ text: txt });
    else toast('Copié');
  });
  if (t.pts && t.pts.length > 1 && window.L)
    setTimeout(function () {
      var m = L.map('rcmap', { zoomControl: false, attributionControl: true, dragging: true });
      m.attributionControl.setPrefix(false);
      L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
        maxZoom: 19,
        attribution: '&copy; OSM &copy; CARTO'
      }).addTo(m);
      var ll = t.pts.map(function (p) {
          return [p[0], p[1]];
        }),
        n = ll.length;
      L.polyline(ll, { color: '#000', weight: 9, opacity: 0.45 }).addTo(m);
      var cols = ['#6BAF5B', '#A3B04A', '#D9A441', '#E28A35', '#E2742B'],
        seg = Math.ceil(n / cols.length);
      cols.forEach(function (col, k) {
        var part = ll.slice(k * seg, Math.min(n, (k + 1) * seg + 1));
        if (part.length > 1) L.polyline(part, { color: col, weight: 6, lineCap: 'round' }).addTo(m);
      });
      L.circleMarker(ll[0], { radius: 8, color: '#111', weight: 3, fillColor: '#3DDC84', fillOpacity: 1 }).addTo(m);
      L.marker(ll[n - 1], {
        icon: L.divIcon({
          className: '',
          iconSize: [30, 30],
          iconAnchor: [15, 28],
          html: '<div class="rcflag"><svg viewBox="0 0 24 24" width="18" height="18"><path d="M7 4v17M7 5h10l-2 4 2 4H7" stroke="#FF7A1A" stroke-width="2.4" fill="none" stroke-linejoin="round" stroke-linecap="round"/></svg></div>'
        })
      }).addTo(m);
      m.fitBounds(L.latLngBounds(ll), { paddingTopLeft: [30, 80], paddingBottomRight: [30, 50] });
    }, 60);
}
/* ---------- trace d'un trajet ---------- */
function showTrace(i) {
  return showRecap(i);
}
