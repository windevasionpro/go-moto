/* Go Ride — actions.js : Actions déclenchées par les boutons (objet ACT, attribut data-a) et gestion des clics / saisies. */
/* ---------- actions ---------- */
/* durée estimée (minutes) de p à a, en passant par les étapes via */
function routeMin(p, a, via) {
  var pts = [p].concat(via || [], [a]),
    d = 0;
  for (var i = 1; i < pts.length; i++) d += hav(pts[i - 1].lat, pts[i - 1].lon, pts[i].lat, pts[i].lon);
  var est = Math.round(((d * 1.3) / 50) * 60 + 3 + (pts.length - 2) * 5);
  var ctl = window.AbortController ? new AbortController() : null;
  if (ctl)
    setTimeout(function () {
      ctl.abort();
    }, 5000);
  return fetch(
    'https://router.project-osrm.org/route/v1/driving/' +
      pts
        .map(function (q) {
          return q.lon + ',' + q.lat;
        })
        .join(';') +
      '?overview=false',
    ctl ? { signal: ctl.signal } : {}
  )
    .then(function (r) {
      return r.json();
    })
    .then(function (j) {
      var d = j.routes && j.routes[0] && j.routes[0].duration;
      return d ? Math.max(1, Math.round(d / 60)) : est;
    })
    .catch(function () {
      return est;
    });
}
var FAMILY =
  /^(papa|maman|mamie|mamy|papi|papy|pépé|mémé|tonton|tata|tatie|parrain|marraine|frérot|soeurette|sœurette)$/i;
function isPerson(name, lab) {
  var f = (S.favs || []).filter(function (x) {
    return x.name === name && (!lab || x.label === lab);
  })[0];
  if (f && f.person != null) return f.person;
  if (FAMILY.test(name)) return true;
  var low = name.toLowerCase();
  if (
    (S.contacts || []).some(function (k) {
      return (k.name || '').toLowerCase().split(' ')[0] === low;
    })
  )
    return true;
  if (
    window.Social &&
    Social.friendNames &&
    Social.friendNames().some(function (n) {
      return n.toLowerCase().split(' ')[0] === low;
    })
  )
    return true;
  return false;
}
function arrivalPlace(c) {
  if (c.dest === 'free') return 'Fin de la balade';
  if (c.dest === 'home') return 'À la maison';
  if (c.dest === 'work') return 'Au travail';
  var n = c.name || (c.label || 'destination').split(',')[0].trim();
  return (isPerson(n, c.label) ? 'Chez ' : 'À ') + n;
}
function destLabel(dest) {
  if (dest === 'free') return 'Balade libre';
  if (dest === 'home') return 'Maison';
  if (dest === 'work') return 'Travail';
  var a = S.addr[dest] || {},
    lab = a.label || '';
  if (a.name) return a.name;
  var f = (S.favs || []).filter(function (x) {
    return x.label === lab || (x.lat === a.lat && x.lon === a.lon);
  })[0];
  if (f && f.name) return f.name;
  return lab.split(',')[0].trim() || 'Destination';
}
function startTrip(dest, checked, smsOverride) {
  var smsOn = smsOverride != null ? smsOverride : S.smsDefault !== false;
  if (!checked && N && N.locationState)
    return permSheet('trip', function () {
      startTrip(dest, true, smsOverride);
    });
  syncGenre();
  if (smsOn && !S.contacts.length) {
    toast('Ajoute d’abord tes contacts');
    step = 4;
    return go('onb');
  }
  if (dest === 'other' && (!S.addr.other || S.addr.other.lat == null))
    return toast('Choisis l\u2019adresse dans la liste');
  if (dest === 'other') {
    var o = S.addr.other;
    S.recents = [{ label: o.label, name: o.name, lat: o.lat, lon: o.lon }]
      .concat(
        (S.recents || []).filter(function (r) {
          return r.label !== o.label;
        })
      )
      .slice(0, 5);
    save();
  }
  /* dest = 'home', 'work', 'other' (adresse choisie) ou 'free' (balade libre : trace sans destination) */
  var free = dest === 'free';
  var via = free ? [] : (S.stops || []).slice();
  toast('Je récupère ta position…', 0);
  geo()
    .then(function (p) {
      var a = free ? {} : S.addr[dest] || {};
      return (p && a.lat != null ? routeMin(p, a, via) : Promise.resolve(null)).then(function (mins) {
        return [p, a, mins];
      });
    })
    .then(function (r) {
      var p = r[0],
        a = r[1],
        mins = r[2],
        eta = null,
        txt = tripWord() ? 'Départ en ' + tripWord() : 'Je pars 📍';
      txt += free ? '\nBalade libre, sans destination' : '\nDestination : ' + destLabel(dest);
      if (via.length)
        txt +=
          '\nÉtapes : ' +
          via
            .map(function (x) {
              return x.label.split(',')[0];
            })
            .join(', ');
      if (mins != null) {
        eta = Date.now() + mins * 60000;
        txt +=
          '\nTemps de trajet : ' +
          (mins < 60 ? mins + ' min' : Math.floor(mins / 60) + ' h ' + ('0' + (mins % 60)).slice(-2));
      }
      S.current = {
        start: Date.now(),
        dest: dest,
        name: destLabel(dest),
        label: a.label || '',
        lat: p ? p.lat : null,
        lon: p ? p.lon : null,
        lat2: a.lat,
        lon2: a.lon,
        eta: eta,
        sms: smsOn,
        stops: via.map(function (x) {
          return { label: x.label, lat: x.lat, lon: x.lon, done: false };
        })
      };
      S.stops = [];
      window._destFresh = false;
      save();
      toast('C\u2019est parti ' + tripIco());
      view = 'carte';
      if (N && N.startTrack)
        N.startTrack(
          (free
            ? 'Balade libre'
            : 'Vers ' +
              (dest === 'work' ? 'le travail' : dest === 'home' ? 'la maison' : (a.label || '').split(',')[0])) +
            (eta ? ' · arrivée vers ' + fmtT(new Date(eta)) : '')
        );
      var liveP = window.Social ? Social.startLive(dest, eta, p) : Promise.resolve(null);
      liveP.then(function (link) {
        if (link) {
          txt += '\nPour me suivre : ' + link;
          S.current.live = true;
          save();
        }
        window._smsOpened = false;
        if (smsOn) sendSms(phones(S.contacts), txt);
        if (N && N.setBatteryAlert) N.setBatteryAlert(smsOn ? phones(S.contacts) : '', S.rider.prenom || '');
        if (smsOn && N && N.startTripAlarm && eta)
          N.startTripAlarm(eta + S.alertMin * 60000, phones(S.contacts), S.rider.prenom || '');
        render();
        if (free) window._smsOpened = false;
        else if (window._smsOpened) {
          window._wazeAfterSms = dest;
          window._smsOpened = false;
        } else
          setTimeout(function () {
            openWaze(dest);
          }, 800);
      });
    });
}
function endTrip(silent) {
  var c = S.current;
  if (N && N.cancelTripAlarm) N.cancelTripAlarm();
  if (N && N.setBatteryAlert) N.setBatteryAlert('', '');
  if (window.Social) Social.stopLive();
  if (!c) return;
  var tr = null;
  try {
    tr = N && N.stopTrack ? JSON.parse(N.stopTrack()) : null;
  } catch (e) {
    tr = null;
  }
  geo().then(function (p) {
    var est = p && c.lat != null ? Math.round(hav(c.lat, c.lon, p.lat, p.lon) * 13) / 10 : 0;
    var real = tr && tr.km > 0.2 ? Math.round(tr.km * 10) / 10 : 0,
      km = real || est;
    var min = Math.max(1, Math.round((Date.now() - c.start) / 60000));
    var trip = {
      date: new Date(c.start).toISOString().slice(0, 16),
      from: '',
      to:
        c.dest === 'free'
          ? 'Balade'
          : c.dest === 'work'
            ? 'Travail'
            : c.dest === 'home'
              ? 'Maison'
              : c.label || 'Destination',
      km: km,
      min: min,
      gps: !!real
    };
    if (tr && tr.max) trip.max = Math.round(tr.max);
    if (tr && tr.pts && tr.pts.length > 1)
      trip.pts = tr.pts.map(function (q) {
        return [Math.round(q[0] * 1e5) / 1e5, Math.round(q[1] * 1e5) / 1e5];
      });
    trip.t0 = c.start;
    trip.t1 = Date.now();
    trip.toName = c.name || trip.to;
    trip.sms = c.sms !== false;
    var noVeh = tripKind() === 'none';
    if (c.dest === 'free') trip.free = true;
    if (c.stops && c.stops.length)
      trip.stops = c.stops.map(function (x) {
        return x.label.split(',')[0];
      });
    trip.veh = S.tripLoan ? S.tripLoan.name + ' (prêt de ' + S.tripLoan.ownerName + ')' : noVeh ? '' : vName();
    trip.ico = tripIco();
    if (!noVeh) trip.vid = S.bike.vid;
    if (+S.bike.conso && !S.tripLoan && !noVeh) trip.conso = +S.bike.conso;
    var near = function (a, la, lo) {
      return a && a.lat != null && la != null && hav(a.lat, a.lon, la, lo) < 0.4;
    };
    var sp0 = trip.pts ? trip.pts[0] : c.lat != null ? [c.lat, c.lon] : null;
    trip.fromName =
      sp0 && near(S.addr.home, sp0[0], sp0[1])
        ? 'Maison'
        : sp0 && near(S.addr.work, sp0[0], sp0[1])
          ? 'Travail'
          : 'Départ';
    if (tr && tr.pts && tr.pts.length > 1) {
      var mv = 0;
      for (var k = 1; k < tr.pts.length; k++) {
        var dt = (tr.pts[k][2] - tr.pts[k - 1][2]) / 1000;
        if (
          dt > 0 &&
          dt < 120 &&
          (tr.pts[k][3] > 6 || (hav(tr.pts[k - 1][0], tr.pts[k - 1][1], tr.pts[k][0], tr.pts[k][1]) / dt) * 3600 > 6)
        )
          mv += dt;
      }
      if (mv > 30) trip.mov = Math.max(1, Math.round(mv / 60));
    }
    S.trips.unshift(trip);
    if (S.tripLoan) trip.loan = { owner: S.tripLoan.owner, name: S.tripLoan.name };
    else if (!noVeh) {
      S.bike.km = (+S.bike.km || 0) + km;
      S.checks.plein = (+S.checks.plein || 0) + km;
    }
    S.tripLoan = null;
    S.tripNoVeh = false;
    S.current = null;
    save();
    if (!silent && c.sms !== false)
      sendSms(
        phones(S.contacts),
        c.dest === 'free'
          ? 'Fin de ma balade, ' + E('bien rentré', 'bien rentrée') + ' 🏁'
          : E('Arrivé', 'Arrivée') + ' à destination 🏁\n' + arrivalPlace(c)
      );
    render();
    if (!silent) {
      setTimeout(
        function () {
          showRecap(0);
        },
        window._wazeAfterSms ? 0 : 300
      );
      if (p)
        fetch(
          'https://api.open-meteo.com/v1/forecast?latitude=' +
            p.lat +
            '&longitude=' +
            p.lon +
            '&current=temperature_2m,weather_code&timezone=auto'
        )
          .then(function (r) {
            return r.json();
          })
          .then(function (j) {
            if (j && j.current && S.trips[0] === trip) {
              trip.temp = Math.round(j.current.temperature_2m);
              trip.wc = j.current.weather_code;
              save();
              var b = document.getElementById('rcwx');
              if (b) {
                b.textContent = wxIco(trip.wc) + ' ' + trip.temp + '°';
                b.style.display = '';
              }
            }
          })
          .catch(function () {});
    }
  });
}
var ACT = {
  login: function () {
    if (!S.account) {
      authErr = 'Aucun compte sur ce téléphone : crée-en un';
      return render();
    }
    var em = $('#em').value.trim().toLowerCase(),
      pw = $('#pw').value;
    hash(pw, S.account.salt).then(function (h) {
      if (em === S.account.email && h === S.account.hash) {
        authErr = '';
        S.mode = 'user';
        save();
        if (N && N.commitAutofill) N.commitAutofill();
        go(S.onboarded ? 'home' : 'onb');
      } else {
        authErr = 'Email ou mot de passe incorrect';
        render();
      }
    });
  },
  signup: function () {
    var em = $('#em').value.trim().toLowerCase(),
      pw = $('#pw').value,
      pw2 = $('#pw2').value || pw;
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) {
      authErr = 'Adresse email invalide';
      return render();
    }
    if (pw.length < 6) {
      authErr = 'Mot de passe : 6 caractères minimum';
      return render();
    }
    if (pw !== pw2) {
      authErr = 'Les mots de passe ne correspondent pas';
      return render();
    }
    var salt = Math.random().toString(36).slice(2) + Date.now().toString(36);
    hash(pw, salt).then(function (h) {
      S.account = { email: em, salt: salt, hash: h };
      S.mode = 'user';
      authErr = '';
      step = 0;
      save();
      if (N && N.commitAutofill) N.commitAutofill();
      go('onb');
    });
  },
  guest: function () {
    S.mode = 'guest';
    save();
    go('home');
  },
  tosignup: function () {
    S.mode = null;
    save();
    authMode = S.account ? 'login' : 'signup';
    go('auth');
  },
  logout: function () {
    S.mode = null;
    save();
    authMode = 'choice';
    go('auth');
  },
  restart: function () {
    if (
      !confirm(
        'Repartir de zéro ?\n\nTon compte (email et mot de passe) est gardé. Tout le reste est effacé : véhicules, entretiens, trajets, adresses, réglages.\nTu revivras le premier lancement.'
      )
    )
      return;
    if (!confirm('Sûr ? Ça ne peut pas être annulé.')) return;
    var acc = S.account,
      mode = S.mode;
    try {
      indexedDB.deleteDatabase('gomoto');
    } catch (e) {}
    S = clone(DEF);
    S.account = acc;
    S.mode = mode;
    S.onboarded = false;
    S.introDone = false;
    if (window.Social && Social.resetCloud) Social.resetCloud();
    save();
    setAccent();
    step = 0;
    editFrom = null;
    view = 'onb';
    render();
    window.scrollTo(0, 0);
  },
  wipe: function () {
    go('delacc');
  },
  wipego: function () {
    var localWipe = function () {
      if (N && N.cancelTripAlarm) N.cancelTripAlarm();
      if (N && N.stopTrack) {
        try {
          N.stopTrack();
        } catch (e) {}
      }
      try {
        indexedDB.deleteDatabase('gomoto');
      } catch (e) {}
      S = clone(DEF);
      save();
      setAccent();
      authMode = 'choice';
      go('auth');
      toast('Compte et données supprimés');
    };
    if (!(window.Social && S.mode === 'user' && S.account)) return localWipe();
    var pw = (document.getElementById('delpw') || {}).value || '';
    if (!pw) return toast('Entre ton mot de passe pour confirmer');
    toast('Suppression en cours…', 0);
    Social.deleteAccount(pw)
      .then(localWipe)
      .catch(function (e) {
        var c = (e && e.code) || '';
        toast(
          /wrong-password|invalid-credential|invalid-login/.test(c)
            ? 'Mot de passe incorrect'
            : c === 'auth/too-many-requests'
              ? 'Trop d’essais, réessaie plus tard'
              : 'Suppression impossible : vérifie ta connexion'
        );
      });
  },
  healthsync: function () {
    S.syncHealth = !S.syncHealth;
    save();
    render();
  },
  urgclear: function () {
    if (!confirm('Retirer le contact d\u2019urgence ?')) return;
    S.medical.urgenceNom = '';
    S.medical.urgenceTel = '';
    save();
    render();
  },
  worktgl: function () {
    S.addr.work.off = !S.addr.work.off;
    save();
    render();
  },
  editcancel: function () {
    var v = editFrom || 'home';
    editFrom = null;
    editName = null;
    go(v);
  },
  editsave: function () {
    save();
    var v = editFrom || 'home';
    editFrom = null;
    editName = null;
    go(v);
    toast('Enregistré');
  },
  next: function () {
    if (step < STEPS.length - 1) {
      step++;
      render();
      window.scrollTo(0, 0);
    } else {
      S.onboarded = true;
      save();
      go('home');
      letsGo();
    }
  },
  prev: function () {
    if (step > 0) {
      step--;
      render();
    }
  },
  pars: function (el) {
    startTrip(el.dataset.dest || 'home');
  },
  arrivee: function () {
    endTrip(false);
  },
  canceltrip: function () {
    if (!S.current || !confirm('Annuler le trajet ? Aucun SMS ne sera envoyé.')) return;
    if (N && N.cancelTripAlarm) N.cancelTripAlarm();
    if (N && N.setBatteryAlert) N.setBatteryAlert('', '');
    if (N && N.stopTrack) {
      try {
        N.stopTrack();
      } catch (e) {}
    }
    if (window.Social) Social.stopLive(true);
    S.current = null;
    save();
    render();
    toast('Trajet annulé');
  },
  alerte: function () {
    var c = S.current;
    var t =
      'ALERTE Go Ride : ' +
      (S.rider.prenom
        ? S.rider.prenom +
          ' n\u2019est pas ' +
          E('arrivé alors qu\u2019il', 'arrivée alors qu\u2019elle') +
          ' devrait. '
        : 'je ne suis pas ' + E('arrivé', 'arrivée') + ' alors que je devrais. ');
    geo().then(function (p) {
      if (p) t += 'Position : ' + mapLink(p.lat, p.lon);
      else if (c && c.lat != null) t += 'Position au départ : ' + mapLink(c.lat, c.lon);
      sendSms(phones(S.contacts), t);
    });
  },
  waze: function () {
    if (S.current && S.current.dest === 'free' && !tripStops().length) return;
    openWaze(S.current ? S.current.dest : 'home');
  },
  updlink: function () {
    open('https://github.com/windevasionpro/go-moto/releases/latest/download/GITHUB-GoMoto.apk');
  },
  update: function () {
    if (UPD && N && N.installUpdate) {
      updState = 'Téléchargement…';
      N.installUpdate(UPD.url);
      onUpdateProgress(0);
    }
  },
  checkupd: function () {
    checkUpdate(true);
  },
  fav: function () {
    var o = S.addr.other;
    var n = prompt('Nom de l\u2019adresse (ex. Papa, Garage, La Pista Padel) :', o.label.split(',')[0]);
    if (n === null) return;
    var nm = n.trim().replace(/^chez\s+/i, '') || o.label.split(',')[0],
      pers =
        /^chez\s+/i.test(n.trim()) ||
        confirm(
          '« ' +
            nm +
            ' », c\u2019est chez quelqu\u2019un ?\n\nOK = oui (SMS : « Chez ' +
            nm +
            ' »)\nAnnuler = non (SMS : « À ' +
            nm +
            ' »)'
        );
    S.favs = (S.favs || []).concat([{ name: nm, person: pers, label: o.label, lat: o.lat, lon: o.lon }]);
    S.addr.other.name = nm;
    save();
    render();
    toast('⭐ Adresse enregistrée');
  },
  unfav: function () {
    var o = S.addr.other;
    S.favs = (S.favs || []).filter(function (f) {
      return f.label !== o.label;
    });
    save();
    render();
  },
  vadd: function () {
    var ov = document.createElement('div');
    ov.className = 'sheet';
    ov.innerHTML =
      '<div class="sheet-in"><h2>Ajouter un véhicule</h2><div class="grid2" style="margin-top:12px"><button class="qbtn" data-k="moto"><span>🏍️</span><b>Moto</b></button><button class="qbtn" data-k="auto"><span>🚗</span><b>Voiture</b></button></div><div class="muted" style="margin-top:8px">Van, SUV, berline… : tu choisis le type de voiture juste après.</div><button class="btn ghost" style="width:100%;justify-content:center;margin-top:10px" data-k="">Annuler</button></div>';
    document.body.appendChild(ov);
    ov.addEventListener('click', function (e) {
      var b = e.target.closest('[data-k]');
      if (!b && e.target !== ov) return;
      ov.remove();
      if (b && b.dataset.k) addV(b.dataset.k);
    });
  },
  vdel: function () {
    delV();
  },
  histall: function () {
    var ov = document.createElement('div');
    ov.className = 'sheet';
    ov.innerHTML =
      '<div class="sheet-in" style="max-height:88vh;overflow:auto"><div class="row"><h2>📜 Historique · ' +
      esc(vName()) +
      '</h2><button class="xbtn" aria-label="Fermer">✕</button></div>' +
      histHtml(0) +
      '</div>';
    document.body.appendChild(ov);
    ov.querySelector('.xbtn').onclick = function () {
      ov.remove();
    };
    ov.onclick = function (e) {
      if (e.target === ov) ov.remove();
    };
  },
  favnewx: function () {
    window._favNew = false;
    S.addr.newfav = { label: '', lat: null, lon: null };
    render();
  },
  favnewok: function () {
    var a = S.addr.newfav || {};
    if (a.lat == null) return toast('Choisis l\u2019adresse dans la liste');
    var nm = (document.getElementById('favnm') || {}).value || a.label.split(',')[0];
    (S.favs = S.favs || []).push({
      name: nm.trim(),
      label: a.label,
      lat: a.lat,
      lon: a.lon,
      person: !!(document.getElementById('favps') || {}).checked
    });
    window._favNew = false;
    S.addr.newfav = { label: '', lat: null, lon: null };
    save();
    render();
    toast('⭐ Favori ajouté');
  },
  favadd: function () {
    window._favNew = true;
    render();
    var el = document.querySelector('[data-addr="newfav"]');
    if (el) {
      el.scrollIntoView({ block: 'center' });
      el.focus();
    }
  },
  quickaddr: function () {
    var sl = savedList();
    var ov = document.createElement('div');
    ov.className = 'sheet';
    ov.id = 'qsheet';
    ov.innerHTML =
      '<div class="sheet-in"><div class="row"><h2>⭐ Adresses rapides</h2><button class="btn sm" id="qx">Fermer</button></div>' +
      (sl.length
        ? sl
            .map(function (o) {
              return (
                '<button class="saved" data-qk="' +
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
            .join('')
        : '<div class="muted" style="margin:10px 0">Pas encore d\u2019adresse. Cherche une adresse sur la carte, puis touche ☆ pour l\u2019enregistrer.</div>') +
      '</div>';
    document.body.appendChild(ov);
    ov.querySelector('#qx').onclick = function () {
      ov.remove();
    };
    ov.addEventListener('click', function (e) {
      var b = e.target.closest('[data-qk]');
      if (!b) {
        if (e.target === ov) ov.remove();
        return;
      }
      var so = savedList().filter(function (o) {
        return o.k === b.dataset.qk;
      })[0];
      ov.remove();
      if (!so) return;
      S.addr.other = { label: so.a.label, name: so.t, lat: so.a.lat, lon: so.a.lon };
      window._destFresh = true;
      if (window.MapState) {
        MapState.route = null;
        MapState.st = null;
      }
      save();
      go('carte');
    });
  },
  cleardest: function () {
    S.addr.other = { label: '', lat: null, lon: null };
    S.stops = [];
    window._destFresh = false;
    if (window.MapState) {
      MapState.route = null;
      MapState.results = null;
    }
    save();
    render();
  },
  model3doff: function () {
    delete S.bike.model3d;
    save();
    render();
  },
  ytm: function () {
    if (N && N.openMusic) N.openMusic(musicApp());
    else
      open(
        musicApp() === 'spotify'
          ? 'https://open.spotify.com/'
          : musicApp() === 'deezer'
            ? 'https://www.deezer.com/'
            : 'https://music.youtube.com/'
      );
  },
  gemini: function () {
    if (N && N.launchAssistant) N.launchAssistant();
    else open('https://gemini.google.com/app');
  },
  meteo: function () {
    W = null;
    render();
  },
  notifaccess: function () {
    N && N.requestNotifAccess && N.requestNotifAccess();
  },
  perms: function () {
    N && N.requestPermissions && N.requestPermissions();
  },
  smssetup: function () {
    var ov = document.createElement('div');
    ov.className = 'sheet';
    ov.id = 'smssheet';
    ov.innerHTML =
      '<div class="sheet-in"><div style="font-size:40px;text-align:center">✉️</div><h2 style="text-align:center">Envoi automatique des SMS</h2>' +
      '<div class="muted" style="margin:6px 0 12px">Android bloque les SMS pour les applis installées hors Play Store. Pour débloquer, une seule fois :</div>' +
      '<ol class="steps"><li>Appuie sur <b>Ouvrir les infos de l\u2019appli</b></li><li>En haut à droite, appuie sur <b>⋮</b> puis <b>Autoriser les paramètres restreints</b> (confirme avec ton code)</li><li>Reviens ici et appuie sur <b>Autoriser les SMS</b></li></ol>' +
      '<button class="btn" style="width:100%;justify-content:center" id="sm1">1 · Ouvrir les infos de l\u2019appli</button><button class="btn a" style="width:100%;justify-content:center;margin-top:8px" id="sm2">3 · Autoriser les SMS</button><button class="btn ghost" style="width:100%;justify-content:center;margin-top:8px" id="sm3">Fermer</button></div>';
    document.body.appendChild(ov);
    ov.querySelector('#sm1').onclick = function () {
      N.openAppSettings();
    };
    ov.querySelector('#sm2').onclick = function () {
      if (N.requestSmsPermission) N.requestSmsPermission();
      setTimeout(function () {
        if (N.hasSmsPermission()) {
          ov.remove();
          toast('✅ SMS automatiques activés');
          render();
        }
      }, 2500);
    };
    ov.querySelector('#sm3').onclick = function () {
      ov.remove();
    };
  },
  permrecap: function () {
    permSheet('recap');
  },
  btperm: function () {
    if (N && N.requestBt) N.requestBt();
  },
  btsettings: function () {
    if (N && N.openBtSettings) N.openBtSettings();
  },
  locsettings: function () {
    if (N && N.enableGps) return N.enableGps();
    if (N && N.openLocationSettings) N.openLocationSettings();
  },
  addride: function () {
    var n = $('#rn').value.trim(),
      d = $('#rd').value.trim();
    if (!n || !d) return toast('Nom et destination');
    S.rides.push({ name: n, dest: d });
    save();
    render();
  },
  park: function () {
    geo().then(function (p) {
      if (!p) return toast('Position indisponible');
      S.parking = merge(S.parking || {}, { lat: p.lat, lon: p.lon, time: new Date().toISOString() });
      save();
      render();
      toast('Place enregistrée');
    });
  },
  goPark: function () {
    open(mapLink(S.parking.lat, S.parking.lon));
  },
  unpark: function () {
    S.parking = null;
    save();
    render();
  },
  addent: function () {
    var n = prompt('Nom de l\u2019entretien ?');
    if (!n) return;
    ensureEnt();
    S.entretien.push(
      normEnt({ id: 'c' + Date.now(), name: capWords(n.trim()), mode: 'km', everyKm: 5000, zone: 'oil' })
    );
    save();
    step = 6;
    editFrom = view;
    go('onb');
    toast('Choisis km, durée ou les deux');
  },
  addcost: function () {
    var a = parseFloat(($('#camt').value || '').replace(',', '.'));
    if (!a) return toast('Montant ?');
    S.costs.push({ date: new Date().toISOString().slice(0, 10), cat: $('#ccat').value, amount: a });
    save();
    render();
  },
  export: function () {
    var j = JSON.stringify(S);
    if (N && N.shareText) N.shareText(j, 'go-moto-sauvegarde.json');
    else {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([j], { type: 'application/json' }));
      a.download = 'go-moto-sauvegarde.json';
      a.click();
    }
  }
};
var FIX = {
  fuel: function () {
    S.checks.plein = 0;
  },
  tires: function () {
    S.checks.pression = new Date().toISOString().slice(0, 10);
  },
  chain: function () {
    S.maint.chaine.last = S.bike.km;
  },
  oil: function () {
    S.maint.vidange.last = S.bike.km;
  }
};

document.addEventListener('click', function (e) {
  var t = e.target.closest(
    '[data-carro],[data-fuel],[data-plaque],[data-permst],[data-ftab],[data-share],[data-vrest],[data-adedit],[data-favren],[data-favdel],[data-perm],[data-conso],[data-gv],[data-vkind],[data-vsw],[data-goent],[data-facit],[data-fac],[data-eq],[data-saved],[data-recent],[data-trace],[data-entmode],[data-entmonths],[data-ccw],[data-expw],[data-dwheel],[data-done],[data-delent],[data-sel],[data-year],[data-pickc],[data-none],[data-pick],[data-auth],[data-go],[data-a],[data-del],[data-chip],[data-edit],[data-fix],[data-media],[data-geo],[data-here],[data-call],[data-ride]'
  );
  if (!t) return;
  var d = t.dataset;
  if (d.dwheel) {
    datePicker(d.dwheel);
    return;
  }
  if (d.ccw) {
    var CC = [
      50, 80, 125, 250, 300, 350, 390, 400, 450, 500, 550, 600, 650, 690, 700, 750, 800, 850, 890, 900, 950, 1000, 1100,
      1200, 1250, 1300, 1400, 1600, 1800, 2000, 2300
    ];
    var ci = CC.indexOf(+S.bike.cylindree);
    listPicker(
      'Cylindrée',
      CC.map(function (c) {
        return c + ' cm³';
      }),
      ci >= 0 ? ci : 9,
      function (i) {
        S.bike.cylindree = CC[i];
        save();
        render();
      }
    );
    return;
  }
  if (d.carro) {
    var wasVan = S.bike.kind === 'van';
    S.bike.carro = d.carro;
    S.bike.kind = d.carro === 'van' ? 'van' : 'auto';
    if (d.carro === 'van' && !S.bike.energie) S.bike.energie = 'Diesel';
    if (wasVan !== (S.bike.kind === 'van')) {
      S.bike.marque = S.bike.marque || '';
    }
    save();
    var yc = window.scrollY;
    render();
    window.scrollTo(0, yc);
    return;
  }
  if (d.fuel) {
    fuelToggle(d.fuel);
    return;
  }
  if (d.plaque) {
    plaqueSheet();
    return;
  }
  if (d.permst) {
    var LP = licList();
    LP[d.permst] = LP[d.permst] === 'encours' ? '' : 'encours';
    licSync();
    save();
    var yp = window.scrollY;
    render();
    window.scrollTo(0, yp);
    return;
  }
  if (d.ftab) {
    S.ficheTab = d.ftab;
    save();
    var y = window.scrollY;
    render();
    window.scrollTo(0, y);
    return;
  }
  if (d.share !== undefined) {
    shareSheet(d.share);
    return;
  }
  if (d.vrest) {
    var vi = (S.vtrash || [])
      .map(function (x) {
        return String(x.t);
      })
      .indexOf(d.vrest);
    if (vi < 0) return;
    var pk = S.vtrash.splice(vi, 1)[0].pack;
    (S.garage = S.garage || []).push(pk);
    save();
    render();
    toast('✅ ' + vName(pk.bike) + ' est de retour');
    return;
  }
  if (d.adedit) {
    window._addrEdit = window._addrEdit === d.adedit ? '' : d.adedit;
    render();
    return;
  }
  if (d.favren) {
    var fv = S.favs[+d.favren];
    if (!fv) return;
    var nn = prompt('Nom de ce favori', fv.name || fv.label.split(',')[0]);
    if (nn == null) return;
    fv.name = nn.trim() || fv.name;
    fv.person = confirm('C\u2019est chez quelqu\u2019un ? (le SMS d\u2019arrivée dira « Chez ' + fv.name + ' »)');
    save();
    render();
    return;
  }
  if (d.favdel) {
    var fd = S.favs[+d.favdel];
    if (!fd || !confirm('Supprimer « ' + (fd.name || fd.label) + ' » des favoris ?')) return;
    S.favs.splice(+d.favdel, 1);
    save();
    render();
    return;
  }
  if (d.perm) {
    var LL = licList();
    if (d.perm in LL) delete LL[d.perm];
    else LL[d.perm] = '';
    licSync();
    save();
    render();
    return;
  }
  if (d.conso) {
    var CV = [];
    for (var cx = 20; cx <= 250; cx++) CV.push(cx / 10);
    var cur = CV.indexOf(Math.round((+S.bike.conso || 5) * 10) / 10);
    listPicker(
      'Consommation (L/100 km)',
      CV.map(function (v) {
        return String(v.toFixed(1)).replace('.', ',') + ' L';
      }),
      cur >= 0 ? cur : 30,
      function (i) {
        S.bike.conso = CV[i];
        save();
        render();
      }
    );
    return;
  }
  if (d.expw) {
    var labs = ['Moins d\u2019un an'];
    for (var yi = 1; yi <= 50; yi++) labs.push(yi + ' an' + (yi > 1 ? 's' : ''));
    listPicker('Années de moto', labs, S.rider.experience === '' ? 2 : +S.rider.experience, function (i) {
      S.rider.experience = i;
      save();
      render();
    });
    return;
  }
  if (d.gv !== undefined && window._noClick && Date.now() - window._noClick < 600) return;
  if (d.gv !== undefined && d.goent === undefined) {
    var vb = vehicles().filter(function (v) {
      return (v.bike.vid || '') === d.gv;
    })[0];
    if (vb) useV(vb.bike);
    go('moto');
    return;
  }
  if (d.gv !== undefined && d.goent !== undefined) {
    var vb2 = vehicles().filter(function (v) {
      return (v.bike.vid || '') === d.gv;
    })[0];
    if (vb2) useV(vb2.bike);
  }
  if (d.vkind !== undefined) {
    if (d.vkind === 'auto' && isCar()) return;
    if ((S.bike.kind || 'moto') !== d.vkind) {
      S.bike.kind = d.vkind;
      var untouched = (S.entretien || []).every(function (e) {
        return e.lastDate == null || e.lastDate === todayISO();
      });
      if (!S.entretien || !S.entretien.length || untouched) S.entretien = [];
      ensureEnt();
      save();
      render();
    }
    return;
  }
  if (d.vsw !== undefined) {
    switchV(d.vsw);
    render();
    toast(vIco() + ' ' + vName());
    return;
  }
  if (d.goent !== undefined) {
    var gid = d.goent;
    go('moto');
    setTimeout(function () {
      var el = document.getElementById('ent-' + gid);
      if (!el) {
        el =
          gid === 'dates'
            ? [].slice
                .call(document.querySelectorAll('.card h2'))
                .filter(function (h) {
                  return /Échéances/.test(h.textContent);
                })
                .map(function (h) {
                  return h.parentNode;
                })[0]
            : null;
      }
      if (el) {
        var det = el.closest('details');
        if (det) det.open = true;
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.classList.add('flash');
        setTimeout(function () {
          el.classList.remove('flash');
        }, 1800);
      }
    }, 350);
    return;
  }
  if (d.eq !== undefined) {
    equip()[d.eq] = d.v;
    save();
    if (d.eq === 'marque' || d.eq === 'intercom') {
      if (N && N.btState) N.btState();
    }
    render();
    if (d.eq === 'intercom' && d.v === 'oui' && N && N.btState && !btInfo().perm) N.requestBt();
    return;
  }
  if (d.saved !== undefined) {
    var so = savedList().filter(function (o) {
      return o.k === d.saved;
    })[0];
    if (so) {
      S.addr.other = { label: so.a.label, name: so.t, lat: so.a.lat, lon: so.a.lon };
      window._destFresh = true;
      save();
      render();
    }
    return;
  }
  if (d.recent !== undefined) {
    var rc = S.recents[+d.recent];
    S.addr.other = { label: rc.label, lat: rc.lat, lon: rc.lon };
    window._destFresh = true;
    save();
    render();
    return;
  }
  if (d.trace !== undefined) {
    showTrace(+d.trace);
    return;
  }
  if (d.entmode !== undefined) {
    var em = S.entretien[+d.entmode];
    em.mode = d.v;
    normEnt(em);
    save();
    render();
    return;
  }
  if (d.entmonths !== undefined) {
    var en2 = S.entretien[+d.entmonths],
      ml = [];
    for (var mi = 1; mi <= 60; mi++) ml.push(mi + ' mois');
    listPicker('Tous les combien ?', ml, en2.everyMonths - 1, function (i) {
      en2.everyMonths = i + 1;
      save();
      render();
    });
    return;
  }
  if (d.done !== undefined) {
    var en = S.entretien[+d.done];
    if (en) {
      normEnt(en);
      en.lastKm = +S.bike.km || 0;
      en.lastDate = todayISO();
      entLog(en, en.lastKm, en.lastDate);
      save();
      render();
      toast(en.name + ' : noté');
    }
    return;
  }
  if (d.delent !== undefined) {
    S.entretien.splice(+d.delent, 1);
    save();
    render();
    return;
  }
  if (d.year) {
    yearPicker(d.year);
    return;
  }
  if (d.sel) {
    if (d.sel === 'brand') {
      if (norm(S.bike.marque) !== norm(d.v)) S.bike.modele = '';
      S.bike.marque = d.v;
      loadModelsOnline();
    } else S.bike.modele = d.v;
    save();
    render();
    return;
  }
  if (d.none) {
    setp(d.none, get(d.none) === d.txt ? '' : d.txt);
    save();
    render();
    return;
  }
  if (d.pickc) {
    var who = d.pickc;
    pickContact().then(function (c) {
      if (!c) return;
      if (who === 'urgence') {
        S.medical.urgenceNom = c.name;
        S.medical.urgenceTel = c.phone;
      } else if (who === 'alix') {
        S.alix.name = c.name;
        S.alix.phone = c.phone;
      } else {
        if (
          S.contacts.some(function (x) {
            return x.phone.replace(/\D/g, '') === c.phone.replace(/\D/g, '');
          })
        )
          return toast('Déjà dans la liste');
        S.contacts.push({ name: c.name || c.phone, phone: c.phone });
      }
      save();
      render();
      toast(c.name ? c.name + ' ajouté(e)' : 'Contact ajouté');
    });
    return;
  }
  if (d.pick === 'other') {
    window._destFresh = true;
    if (window.MapState) {
      MapState.results = null;
      MapState.route = null;
    }
  }
  if (d.pick) {
    var x = (SUG[d.pick] || [])[+d.i];
    if (x) {
      var ad = S.addr[d.pick];
      delete ad.name;
      ad.label = x.label;
      ad.lat = x.lat;
      ad.lon = x.lon;
      save();
      render();
      toast('Adresse validée');
    }
    return;
  }
  if (d.auth) {
    authMode = d.auth;
    authErr = '';
    fadeNext = true;
    render();
    window.scrollTo(0, 0);
    return;
  }
  if (d.go) {
    if (!isUser() && d.go !== 'home' && d.go !== 'profil') {
      view = d.go;
      render();
    } else go(d.go);
  } else if (d.a) {
    if (ACT[d.a]) ACT[d.a](t);
  } else if (d.del) {
    S[d.del].splice(+d.i, 1);
    save();
    render();
  } else if (d.chip) {
    var v = d.v;
    setp(d.chip, v);
    save();
    if (d.chip === 'accent' || d.chip === 'theme') setAccent();
    if (d.chip === 'bike.couleur' && viewer) {
      viewer.setColor(v);
      document.querySelectorAll('[data-chip="bike.couleur"]').forEach(function (b) {
        b.classList.toggle('on', b.dataset.v === v);
      });
      return;
    }
    render();
  } else if (d.edit) {
    var nm = isNaN(+d.edit) ? d.edit : STEPS[+d.edit];
    editName = nm;
    step = Math.max(0, STEPS.indexOf(nm));
    editFrom = S.onboarded ? view : null;
    go('onb');
  } else if (d.fix) {
    FIX[d.fix]();
    save();
    render();
    toast('C’est noté');
  } else if (d.media) {
    if (N && N.mediaControl) N.mediaControl(d.media);
    setTimeout(render, 500);
  } else if (d.geo) {
    var a = S.addr[d.geo];
    if (!a.label) return toast('Écris l’adresse d’abord');
    toast('Recherche…');
    geocode(a.label).then(function (p) {
      if (!p) return toast('Adresse introuvable');
      a.lat = p.lat;
      a.lon = p.lon;
      save();
      render();
      toast('Adresse trouvée');
    });
  } else if (d.here) {
    geo().then(function (p) {
      if (!p) return toast('Position indisponible');
      var a = S.addr[d.here];
      a.lat = p.lat;
      a.lon = p.lon;
      save();
      render();
      toast('Position enregistrée');
    });
  } else if (d.call !== undefined) {
    if (!d.call) return toast('Numéro à remplir dans ton profil');
    open('tel:' + d.call);
  } else if (d.ride) {
    var r = S.rides[+d.ride];
    navGo(null, null, r.dest);
  }
});
document.addEventListener(
  'input',
  function (e) {
    var t = e.target,
      d = t.dataset;
    if ((d.f && NAME_FIELDS.indexOf(d.f) >= 0) || t.id === 'cn') {
      var pos = t.selectionStart,
        nv = capWords(t.value);
      if (nv !== t.value) {
        t.value = nv;
        try {
          t.setSelectionRange(pos, pos);
        } catch (_) {}
      }
    }
    if (t.type === 'tel') {
      var before = t.value.slice(0, t.selectionStart).replace(/\D/g, '').length,
        f = fmtTel(t.value);
      if (f !== t.value) {
        t.value = f;
        var i = 0,
          n = 0;
        while (i < f.length && n < before) {
          if (/\d/.test(f[i])) n++;
          i++;
        }
        try {
          t.setSelectionRange(i, i);
        } catch (_) {}
      }
    }
    if (d.sugg) {
      if (d.sugg === 'model') loadModelsOnline();
      showSugg(d.sugg, t.value);
    }
    if (d.addr === 'other') {
      S.addr.other.lat = null;
      S.addr.other.lon = null;
      delete S.addr.other.name;
    }
    if (d.addr) {
      var st = document.getElementById('addrst-' + d.addr);
      if (st) st.innerHTML = '<span class="mid">Choisis ton adresse dans la liste</span>';
      searchAddr(d.addr, t.value);
    }
    if (t.id === 'pw') {
      var p2 = document.getElementById('pw2');
      if (p2 && !p2.dataset.touched) p2.value = t.value;
    }
    if (t.id === 'pw2') t.dataset.touched = '1';
  },
  true
);
document.addEventListener('focusin', function (e) {
  var t = e.target;
  if (t.dataset && t.dataset.sugg) {
    if (t.dataset.sugg === 'model') loadModelsOnline();
    showSugg(t.dataset.sugg, t.value);
  }
});
document.addEventListener('submit', function (e) {
  if (e.target && e.target.id === 'authf') {
    e.preventDefault();
    ACT[authMode === 'login' ? 'login' : 'signup']();
  }
});
document.addEventListener('change', function (e) {
  var t = e.target,
    d = t.dataset;
  if (t.id === 'pw') {
    var p2b = document.getElementById('pw2');
    if (p2b && !p2b.dataset.touched) p2b.value = t.value;
  }
  if (d.entkm !== undefined) {
    S.entretien[+d.entkm].everyKm = Math.max(1, +t.value || 1);
    save();
    return;
  }
  if (d.f && NAME_FIELDS.indexOf(d.f) >= 0) t.value = capWords(t.value.trim());
  if (d.f) {
    var v = t.type === 'number' ? (t.value === '' ? 0 : +t.value) : t.value;
    setp(d.f, v);
    if (/^addr\.\w+\.label$/.test(d.f)) {
      var k = d.f.split('.')[1];
      S.addr[k].lat = null;
      S.addr[k].lon = null;
    }
    save();
    if (d.f === 'rider.permisDate' && $('#jp')) $('#jp').textContent = jeunePermis();
    if (d.f === 'bike.km' && view === 'moto') render();
    return;
  }
  if (t.id === 'pphoto' && t.files[0]) return photo(t.files[0]);
});
