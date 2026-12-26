/* Go Ride — meteo-musique.js : Météo (Open-Meteo) et appli de musique choisie. */
/* ---------- météo ---------- */
function loadW() {
  W = { loading: 1 };
  geo()
    .then(function (p) {
      if (!p && S.addr.home.lat != null) p = S.addr.home;
      if (!p) {
        W = { err: 'Position indisponible' };
        return render();
      }
      return fetch(
        'https://api.open-meteo.com/v1/forecast?latitude=' +
          p.lat +
          '&longitude=' +
          p.lon +
          '&current=temperature_2m,wind_speed_10m&hourly=temperature_2m,precipitation_probability&daily=sunset&timezone=auto&forecast_days=2'
      )
        .then(function (r) {
          return r.json();
        })
        .then(function (j) {
          var now = Date.now(),
            idx = [];
          j.hourly.time.forEach(function (t, i) {
            var ms = new Date(t).getTime();
            if (ms >= now - 3600e3 && ms <= now + 12 * 3600e3) idx.push(i);
          });
          var rain = Math.max.apply(
            null,
            idx
              .slice(0, 4)
              .map(function (i) {
                return j.hourly.precipitation_probability[i] || 0;
              })
              .concat([0])
          );
          var tmin = Math.min.apply(
            null,
            idx.map(function (i) {
              return j.hourly.temperature_2m[i];
            })
          );
          var sun =
            j.daily.sunset
              .map(function (s) {
                return new Date(s);
              })
              .filter(function (d) {
                return d > now;
              })[0] || new Date(j.daily.sunset[0]);
          W = {
            t: Math.round(j.current.temperature_2m),
            wind: Math.round(j.current.wind_speed_10m),
            rain: rain,
            tmin: Math.round(tmin),
            sunset: sun,
            at: now
          };
          render();
        });
    })
    .catch(function () {
      W = { err: 'Météo indisponible' };
      render();
    });
}
function weatherCard() {
  if (!W || (W.at && Date.now() - W.at > 30 * 60000)) loadW();
  if (W.loading) return '<div class="card"><span class="muted">Météo…</span></div>';
  if (W.err)
    return (
      '<div class="card"><div class="row"><span class="muted">' +
      W.err +
      '</span><button class="btn sm" data-a="meteo">Réessayer</button></div></div>'
    );
  var sm = Math.round((W.sunset - Date.now()) / 60000),
    out =
      '<div class="card"><div class="weather"><span class="stat" style="font-size:34px">' +
      W.t +
      '°</span><span style="flex:1"><div>' +
      (W.rain >= 40 ? 'Pluie probable (' + W.rain + ' %)' : 'Sec · pluie ' + W.rain + ' %') +
      '</div><div class="muted">Vent ' +
      W.wind +
      ' km/h · nuit à ' +
      fmtT(W.sunset) +
      '</div></span></div></div>';
  if (W.tmin <= 3)
    out +=
      '<div class="card warn"><b>Froid : ' +
      W.tmin +
      ' °C dans les 12 h</b><span>Risque de verglas, prudence sur les ponts.</span></div>';
  if (sm > 0 && sm <= 45) out += '<div class="card warn"><b>La nuit tombe dans ' + sm + ' min</b></div>';
  return out;
}

/* ---------- musique ---------- */
function readNP() {
  if (!N || !N.getNowPlaying) return null;
  try {
    return JSON.parse(N.getNowPlaying() || 'null');
  } catch (e) {
    return null;
  }
}
function npCard() {
  if (!N) return '';
  if (N.hasNotifAccess && !N.hasNotifAccess())
    return '<div class="card"><div class="row"><span>Voir la musique en cours</span><button class="btn sm a" data-a="notifaccess">Autoriser</button></div><div class="muted">Android demande un accès aux notifications pour lire le titre de YouTube Music.</div></div>';
  NP = readNP();
  if (!NP || !NP.title)
    return (
      '<div class="card np">' +
      ic('music', 'var(--acc)') +
      '<div class="t"><div>Aucune musique en cours</div><div class="muted">Lance ' +
      esc(musicName()) +
      '</div></div></div>'
    );
  return (
    '<div class="card np">' +
    ic('music', 'var(--acc)') +
    '<div class="t"><div><b>' +
    esc(NP.title) +
    '</b></div><div class="muted">' +
    esc(NP.artist || '') +
    '</div></div>' +
    '<div class="row" style="justify-content:center;gap:16px"><button class="btn" style="width:64px;height:64px;border-radius:99px" data-media="prev" aria-label="Titre précédent">' +
    ic('prev', 'currentColor', 26) +
    '</button><button class="btn a" style="width:78px;height:78px;border-radius:99px" data-media="toggle" aria-label="Lecture ou pause">' +
    ic(NP.playing ? 'pause' : 'play', 'currentColor', 32) +
    '</button><button class="btn" style="width:64px;height:64px;border-radius:99px" data-media="next" aria-label="Titre suivant">' +
    ic('next', 'currentColor', 26) +
    '</button></div></div>'
  );
}
