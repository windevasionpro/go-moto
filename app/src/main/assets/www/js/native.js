/* Go Ride — native.js : Ponts vers Android (objet Native) avec repli navigateur : position GPS, contacts, SMS, stockage. */
/* ---------- ponts natifs (avec repli navigateur) ---------- */
var geoCbs = {},
  geoId = 0;
window.onNativeLocation = function (id, lat, lon) {
  var cb = geoCbs[id];
  delete geoCbs[id];
  if (cb) cb(lat == null ? null : { lat: lat, lon: lon });
};
function geo() {
  return new Promise(function (res) {
    if (N && N.requestLocation) {
      var id = ++geoId;
      geoCbs[id] = res;
      N.requestLocation(id);
      setTimeout(function () {
        if (geoCbs[id]) {
          delete geoCbs[id];
          res(null);
        }
      }, 15000);
      return;
    }
    if (!navigator.geolocation) return res(null);
    navigator.geolocation.getCurrentPosition(
      function (p) {
        res({ lat: p.coords.latitude, lon: p.coords.longitude });
      },
      function () {
        res(null);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  });
}
function sendSms(to, body) {
  if (!to) {
    toast('Ajoute des contacts dans ton profil');
    return false;
  }
  if (N && N.sendSms) {
    var r = String(N.sendSms(to, body));
    window._smsOpened = r === 'opened';
    toast(
      r === 'sent'
        ? 'SMS envoyé'
        : r === 'opened'
          ? 'Appuie sur Envoyer, puis reviens : Waze s\u2019ouvrira'
          : 'Échec de l’envoi du SMS'
    );
    return r !== 'fail';
  }
  location.href = 'sms:' + to + '?body=' + encodeURIComponent(body);
  return true;
}
function open(url) {
  if (N && N.openUrl) N.openUrl(url);
  else location.href = url;
}
function navGo(lat, lon, label) {
  if (navApp() === 'maps') {
    if (N && N.openMaps) return N.openMaps(lat == null ? '' : String(lat), lon == null ? '' : String(lon), label || '');
    return open(
      'https://www.google.com/maps/dir/?api=1&destination=' +
        (lat != null ? lat + ',' + lon : encodeURIComponent(label || '')) +
        '&travelmode=driving'
    );
  }
  var u =
    lat != null
      ? 'https://waze.com/ul?ll=' + lat + ',' + lon + '&navigate=yes'
      : label
        ? 'https://waze.com/ul?q=' + encodeURIComponent(label) + '&navigate=yes'
        : 'https://waze.com/ul';
  if (N && N.openWaze) N.openWaze(u);
  else open(u);
}
/* étapes pas encore faites : celles du trajet en cours, sinon celles prévues avant le départ */
function tripStops() {
  var c = S.current;
  return ((c ? c.stops : S.stops) || []).filter(function (x) {
    return !x.done;
  });
}
/* lance la navigation vers la destination. Avec des étapes : Google Maps reçoit tout l'itinéraire,
   Waze (une seule destination possible) reçoit la prochaine étape. */
function openWaze(dest) {
  var a = S.addr[dest || 'home'] || {},
    st = S.current ? tripStops() : [];
  if (S.current && S.current.dest === 'other' && S.current.lat2 != null)
    a = { lat: S.current.lat2, lon: S.current.lon2, label: S.current.label };
  if (!st.length) return navGo(a.lat, a.lon, a.label);
  if (navApp() === 'maps' && a.lat != null)
    return open(
      'https://www.google.com/maps/dir/?api=1&destination=' +
        a.lat +
        ',' +
        a.lon +
        '&waypoints=' +
        encodeURIComponent(
          st
            .map(function (x) {
              return x.lat + ',' + x.lon;
            })
            .join('|')
        ) +
        '&travelmode=driving'
    );
  navGo(st[0].lat, st[0].lon, st[0].label);
}
function hash(pw, salt) {
  if (N && N.hash) return Promise.resolve(N.hash(pw, salt));
  if (window.crypto && crypto.subtle) {
    var enc = new TextEncoder();
    return crypto.subtle
      .importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits'])
      .then(function (k) {
        return crypto.subtle.deriveBits(
          { name: 'PBKDF2', salt: enc.encode(salt), iterations: 120000, hash: 'SHA-256' },
          k,
          256
        );
      })
      .then(function (b) {
        return Array.from(new Uint8Array(b))
          .map(function (x) {
            return x.toString(16).padStart(2, '0');
          })
          .join('');
      });
  }
  return Promise.resolve('nohash:' + pw.length);
}
function geocode(q) {
  return fetch(
    'https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=fr&q=' + encodeURIComponent(q),
    { headers: { 'Accept-Language': 'fr' } }
  )
    .then(function (r) {
      return r.json();
    })
    .then(function (j) {
      return j && j[0] ? { lat: +j[0].lat, lon: +j[0].lon } : null;
    })
    .catch(function () {
      return null;
    });
}

var contactCbs = {},
  contactId = 0;
window.onNativeContact = function (id, name, num) {
  var cb = contactCbs[id];
  delete contactCbs[id];
  if (cb) cb(num ? { name: capWords(name || ''), phone: telFR(num) } : null);
};
function telFR(n) {
  var r = String(n || '').replace(/[^\d+]/g, '');
  if (r.indexOf('+33') === 0) r = '0' + r.slice(3);
  else if (r.indexOf('0033') === 0) r = '0' + r.slice(4);
  return fmtTel(r);
}
function pickContact() {
  return new Promise(function (res) {
    if (N && N.pickContact) {
      var id = ++contactId;
      contactCbs[id] = res;
      N.pickContact(id);
      return;
    }
    if (navigator.contacts && navigator.contacts.select) {
      navigator.contacts
        .select(['name', 'tel'], { multiple: false })
        .then(function (l) {
          var c = l && l[0];
          res(c && c.tel && c.tel[0] ? { name: capWords((c.name && c.name[0]) || ''), phone: telFR(c.tel[0]) } : null);
        })
        .catch(function () {
          res(null);
        });
      return;
    }
    toast('Choix dans les contacts indisponible ici');
    res(null);
  });
}
