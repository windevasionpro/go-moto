/* Go Ride — partie en ligne : comptes Firebase, amis, sorties, carte et trajet en direct */
__mark('social.js');
(function () {
  var CFG = {
    apiKey: 'AIzaSyDAVvlpepcWaFaNFKs45fq7s37nZup7TO0',
    authDomain: 'go-moto-f7455.firebaseapp.com',
    databaseURL: 'https://go-moto-f7455-default-rtdb.europe-west1.firebasedatabase.app',
    projectId: 'go-moto-f7455',
    appId: '1:546302759754:web:19e2df6380140c933a27b3'
  };
  var TRACK_URL = 'https://go-ride.pages.dev/suivi?t=';
  var FB = null,
    auth = null,
    db = null,
    me = null,
    userRefs = {};
  var friends = {},
    reqs = {},
    live = {},
    myCode = '',
    liveRefs = {},
    mapObj = null,
    markers = {},
    poiLayer = null,
    poiOn = { fuel: false, shop: false, parking: false };
  /* Firebase (copie locale dans vendor/) est chargé en arrière-plan : l'appli s'affiche sans l'attendre */
  function fbInit() {
    if (FB || !window.firebase || !firebase.auth || !firebase.database) return;
    try {
      FB = firebase.initializeApp(CFG);
      auth = firebase.auth();
      db = firebase.database();
    } catch (e) {
      FB = null;
      auth = null;
      db = null;
      return;
    }
    fbStart();
  }
  (function loadFb() {
    var files = ['app', 'auth', 'database'],
      i = 0;
    var next = function () {
      if (i >= files.length) return fbInit();
      var sc = document.createElement('script');
      sc.src = 'vendor/firebase-' + files[i++] + '-compat.js';
      sc.async = false;
      sc.onload = next;
      document.head.appendChild(sc);
    };
    if (window.firebase && firebase.auth) setTimeout(fbInit, 0);
    else next();
  })();
  function online() {
    return !!(auth && db);
  }
  function rnd(n, abc) {
    abc = abc || 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    var s = '',
      a = new Uint32Array(n);
    (window.crypto || {}).getRandomValues
      ? crypto.getRandomValues(a)
      : a.forEach(function (_, i) {
          a[i] = Math.random() * 1e9;
        });
    for (var i = 0; i < n; i++) s += abc[a[i] % abc.length];
    return s;
  }
  function errFr(e) {
    var c = (e && e.code) || '';
    return (
      {
        'auth/email-already-in-use': 'Cet email a déjà un compte : connecte-toi',
        'auth/invalid-email': 'Adresse email invalide',
        'auth/weak-password': 'Mot de passe trop faible (6 caractères minimum)',
        'auth/user-not-found': 'Aucun compte avec cet email',
        'auth/wrong-password': 'Mot de passe incorrect',
        'auth/invalid-credential':
          'Email ou mot de passe incorrect. Pas encore de compte en ligne ? Touche « Crée-le » plus bas',
        'auth/invalid-login-credentials':
          'Email ou mot de passe incorrect. Pas encore de compte en ligne ? Touche « Crée-le » plus bas',
        'auth/network-request-failed': 'Pas de connexion internet',
        'auth/too-many-requests': 'Trop d’essais, réessaie dans quelques minutes'
      }[c] || 'Erreur : ' + (c || (e && e.message) || 'inconnue')
    );
  }

  /* ---------- comptes ---------- */
  var origSignup = ACT.signup,
    origLogin = ACT.login;
  ACT.signup = function () {
    if (!online()) return origSignup();
    var em = $('#em').value.trim().toLowerCase(),
      pw = $('#pw').value,
      pw2 = $('#pw2').value || pw;
    if (pw !== pw2) {
      authErr = 'Les mots de passe ne correspondent pas';
      return render();
    }
    toast('Création du compte…');
    auth
      .createUserWithEmailAndPassword(em, pw)
      .then(function () {
        origSignup();
      })
      .catch(function (e) {
        authErr = errFr(e);
        render();
      });
  };
  ACT.login = function () {
    if (!online()) return origLogin();
    var em = $('#em').value.trim().toLowerCase(),
      pw = $('#pw').value;
    toast('Connexion…');
    auth
      .signInWithEmailAndPassword(em, pw)
      .then(function () {
        var salt = rnd(16);
        hash(pw, salt).then(function (h) {
          S.account = { email: em, salt: salt, hash: h };
          S.mode = 'user';
          authErr = '';
          save();
          if (N && N.commitAutofill) N.commitAutofill();
          go(S.onboarded ? (S.current ? 'carte' : 'home') : 'onb');
        });
      })
      .catch(function (e) {
        if (
          (e.code === 'auth/user-not-found' ||
            e.code === 'auth/invalid-credential' ||
            e.code === 'auth/invalid-login-credentials') &&
          S.account &&
          S.account.email === em
        ) {
          hash(pw, S.account.salt).then(function (h) {
            if (h !== S.account.hash) {
              authErr = errFr(e);
              return render();
            }
            auth
              .createUserWithEmailAndPassword(em, pw)
              .then(function () {
                origLogin();
              })
              .catch(function (e2) {
                authErr = errFr(e2);
                render();
              });
          });
        } else {
          authErr = errFr(e);
          render();
        }
      });
  };
  ACT.forgot = function () {
    var el = $('#em'),
      em = el ? el.value.trim().toLowerCase() : '';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) {
      authErr = 'Écris d\u2019abord ton adresse email, puis touche « Mot de passe oublié ? »';
      return render();
    }
    if (!online()) return toast('Pas de connexion internet');
    auth.languageCode = 'fr';
    auth
      .sendPasswordResetEmail(em)
      .then(function () {
        authErr = '';
        render();
        toast('Email envoyé à ' + em + ' : clique sur le lien pour choisir un nouveau mot de passe');
      })
      .catch(function (e) {
        authErr = errFr(e);
        render();
      });
  };
  var origLogout = ACT.logout;
  ACT.logout = function () {
    stopLive();
    pushData();
    setTimeout(function () {
      if (auth) auth.signOut();
      var acc = S.account,
        th = S.theme,
        ac = S.accent;
      S = clone(DEF);
      S.account = acc;
      S.theme = th;
      S.accent = ac;
      synced = false;
      origSave();
      origLogout();
    }, 600);
  };

  function ensureProfile() {
    if (!me) return;
    var name = (S.rider.prenom || ((S.account && S.account.email) || '').split('@')[0] || 'Motard').trim();
    db.ref('users/' + me.uid)
      .once('value')
      .then(function (s) {
        var u = s.val() || {};
        if (!u.code) {
          var tryCode = function (k) {
            var c = rnd(6);
            db.ref('codes/' + c)
              .transaction(function (cur) {
                return cur ? undefined : me.uid;
              })
              .then(function (r) {
                if (r.committed) {
                  myCode = c;
                  db.ref('users/' + me.uid).update({
                    name: name,
                    code: c,
                    bike: [S.bike.marque, S.bike.modele].filter(Boolean).join(' ')
                  });
                  render();
                } else if (k < 5) tryCode(k + 1);
              });
          };
          tryCode(0);
        } else {
          myCode = u.code;
          db.ref('users/' + me.uid).update({
            name: name,
            bike: [S.bike.marque, S.bike.modele].filter(Boolean).join(' ')
          });
        }
      });
  }
  /* Les données d'un ami viennent du réseau : on garde seulement les champs attendus, avec le bon type */
  function str(v, max) {
    return typeof v === 'string' ? v.slice(0, max || 80) : '';
  }
  function num(v) {
    var n = Number(v);
    return v != null && v !== '' && isFinite(n) ? n : null;
  }
  function cleanUser(u) {
    u = u && typeof u === 'object' ? u : {};
    var shared = {};
    if (u.shared && typeof u.shared === 'object')
      Object.keys(u.shared)
        .slice(0, 20)
        .forEach(function (vid) {
          var x = u.shared[vid];
          if (!x || typeof x !== 'object') return;
          shared[vid] = {
            name: str(x.name),
            kind: str(x.kind, 10),
            energie: str(x.energie, 30),
            to: x.to && typeof x.to === 'object' ? x.to : {}
          };
        });
    return { name: str(u.name) || '?', bike: str(u.bike), code: str(u.code, 6), g: str(u.g, 1), shared: shared };
  }
  function cleanLive(l) {
    if (!l || typeof l !== 'object') return null;
    return {
      riding: l.riding === true,
      name: str(l.name),
      eta: num(l.eta),
      t: num(l.t),
      start: num(l.start),
      lat: num(l.lat),
      lon: num(l.lon),
      dest: str(l.dest, 20),
      to: str(l.to, 120),
      tlat: num(l.tlat),
      tlon: num(l.tlon),
      veh: str(l.veh),
      vk: str(l.vk, 10),
      speed: num(l.speed),
      token: /^[A-Za-z0-9]{10,40}$/.test(l.token || '') ? l.token : null,
      g: str(l.g, 1),
      loan:
        l.loan && typeof l.loan === 'object'
          ? { owner: str(l.loan.owner, 64), vid: str(l.loan.vid, 64), name: str(l.loan.name) }
          : null
    };
  }
  /* Profil et trajet d'un ami. Ils ne sont lisibles qu'une fois l'amitié enregistrée des deux côtés :
     si la base refuse (amitié pas encore finie d'écrire), on réessaie quelques secondes plus tard. */
  var friendIds = {};
  function watchFriend(fid) {
    var retry = function () {
      if (userRefs[fid]) userRefs[fid].off();
      if (liveRefs[fid]) liveRefs[fid].off();
      delete userRefs[fid];
      delete liveRefs[fid];
      setTimeout(function () {
        if (friendIds[fid] && me) watchFriend(fid);
      }, 5000);
    };
    if (!userRefs[fid]) {
      userRefs[fid] = db.ref('users/' + fid);
      userRefs[fid].on(
        'value',
        function (u) {
          friends[fid] = cleanUser(u.val());
          refresh();
        },
        retry
      );
    }
    if (!liveRefs[fid]) {
      liveRefs[fid] = db.ref('live/' + fid);
      liveRefs[fid].on(
        'value',
        function (l) {
          live[fid] = cleanLive(l.val());
          loanWatch(fid);
          refresh();
          updMarkers();
        },
        retry
      );
    }
  }
  function watchSocial() {
    db.ref('friends/' + me.uid).on('value', function (s) {
      var ids = s.val() || {};
      Object.keys(Object.assign({}, liveRefs, userRefs, friends)).forEach(function (fid) {
        if (!ids[fid]) {
          if (liveRefs[fid]) liveRefs[fid].off();
          delete liveRefs[fid];
          delete live[fid];
          delete friends[fid];
          if (userRefs[fid]) {
            userRefs[fid].off();
            delete userRefs[fid];
          }
        }
      });
      friendIds = ids;
      Object.keys(ids).forEach(watchFriend);
      if (!Object.keys(ids).length) refresh();
    });
    db.ref('requests/' + me.uid).on('value', function (s) {
      var v = s.val() || {};
      reqs = {};
      Object.keys(v).forEach(function (k) {
        reqs[k] = { name: str((v[k] || {}).name) };
      });
      refresh();
    });
  }
  function refresh() {
    if (view === 'amis' || view === 'carte' || view === 'home') {
      if (view === 'carte') updMarkers();
      else render();
    }
  }
  /* ---------- toutes les données sur la base (espace privé) ---------- */
  var synced = false,
    syncTimer = null,
    origSave = save;
  /* copie envoyée dans le cloud : sans le compte local, et sans les infos santé sauf accord explicite */
  function cloudCopy() {
    var copy = JSON.parse(JSON.stringify(S));
    delete copy.account;
    delete copy.mode;
    if (!S.syncHealth) delete copy.medical;
    return copy;
  }
  function pushData() {
    if (!me || !synced || S.mode !== 'user') return;
    var copy = cloudCopy();
    db.ref('data/' + me.uid)
      .set({ json: JSON.stringify(copy), t: Date.now() })
      .catch(function () {});
  }
  save = function () {
    origSave();
    if (me && online() && synced) {
      clearTimeout(syncTimer);
      syncTimer = setTimeout(pushData, 1200);
    }
  };
  function pullData() {
    synced = false;
    return db
      .ref('data/' + me.uid)
      .once('value')
      .then(function (snap) {
        var v = snap.val();
        if (v && v.json) {
          var acc = S.account,
            mode = S.mode,
            med = S.medical;
          try {
            var cloud = JSON.parse(v.json);
            S = merge(clone(DEF), cloud);
            if (!cloud.medical) S.medical = med; /* santé gardée sur le téléphone */
          } catch (e) {}
          S.account = acc;
          S.mode = mode;
          origSave();
          setAccent();
          if (S.onboarded && view === 'onb' && !editFrom) view = S.current ? 'carte' : 'home';
          synced = true;
          render();
        } else {
          synced = true;
          pushData();
        }
      })
      .catch(function () {
        synced = true;
      });
  }
  function fbStart() {
    if (auth)
      auth.onAuthStateChanged(function (u) {
        me = u;
        if (u) {
          pullData().then(function () {
            ensureProfile();
            pushShares();
          });
          watchSocial();
        }
      });
  }

  /* ---------- trajet en direct ---------- */
  function startLive(dest, eta, pos) {
    if (!me || !online()) return Promise.resolve(null);
    var token = rnd(22, 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789');
    var name = S.rider.prenom || 'Ton proche',
      now = Date.now();
    var da = (S.addr && S.addr[dest]) || {};
    var base = {
      uid: me.uid,
      name: name,
      active: true,
      eta: eta || null,
      t: now,
      start: now,
      lat: pos ? pos.lat : null,
      lon: pos ? pos.lon : null,
      dest: dest,
      to: destLabel(dest),
      tlat: da.lat != null ? da.lat : null,
      tlon: da.lon != null ? da.lon : null,
      color: (S.bike && S.bike.couleur) || '#E2742B',
      g: (S.rider && S.rider.genre) || 'h',
      v: vKind()
    };
    if (pos) {
      base.p = {};
      base.p[now] = pos.lat.toFixed(5) + ',' + pos.lon.toFixed(5);
    }
    S.liveToken = token;
    S.myTrackers = (S.myTrackers || []).concat([token]).slice(-50);
    save();
    return Promise.all([
      db.ref('trackers/' + token).set(base),
      db.ref('live/' + me.uid).set({
        riding: true,
        name: name,
        eta: eta || null,
        t: now,
        start: now,
        lat: base.lat,
        lon: base.lon,
        dest: dest,
        to: base.to || null,
        tlat: base.tlat,
        tlon: base.tlon,
        veh: vName() || null,
        vk: vKind(),
        token: token,
        loan: S.tripLoan ? { owner: S.tripLoan.owner, vid: S.tripLoan.vid, name: S.tripLoan.name } : null
      })
    ])
      .then(function () {
        if (N && N.startLive) {
          return me.getIdToken().then(function (idt) {
            N.startLive(
              JSON.stringify({
                db: CFG.databaseURL,
                key: CFG.apiKey,
                uid: me.uid,
                token: token,
                idToken: idt,
                refresh: me.refreshToken
              })
            );
            return TRACK_URL + token;
          });
        }
        return TRACK_URL + token;
      })
      .catch(function () {
        return null;
      });
  }
  function stopLive(cancel) {
    if (N && N.stopLive) N.stopLive();
    if (!me || !online()) return;
    var now = Date.now();
    if (S.liveToken) {
      /* fin de partage : le lien ne garde que « trajet terminé », sans aucune position ni tracé */
      var tok = S.liveToken,
        ended = {
          uid: me.uid,
          name: S.rider.prenom || 'Ton proche',
          g: (S.rider && S.rider.genre) || 'h',
          active: false,
          cancelled: !!cancel,
          t: now
        };
      db.ref('trackers/' + tok).set(ended);
      /* le service Android peut encore envoyer un dernier point : on repasse quelques secondes après */
      setTimeout(function () {
        if (me) db.ref('trackers/' + tok).set(ended);
      }, 8000);
      S.liveToken = null;
      save();
    }
    db.ref('live/' + me.uid).update({ riding: false, t: now });
  }
  function friendLive(nm) {
    nm = String(nm || '').toLowerCase();
    var f = Object.keys(friends).filter(function (k) {
      return (
        String(friends[k].name || '')
          .toLowerCase()
          .indexOf(nm) === 0
      );
    })[0];
    if (!f) return null;
    var l = live[f],
      n = friends[f].name;
    if (!l || !l.riding || !l.t || Date.now() - l.t > 6 * 3600000) return n + ' ne roule pas en ce moment.';
    return (
      n +
      ' est sur la route' +
      (l.speed ? ', à ' + l.speed + ' kilomètres heure' : '') +
      (l.eta ? ', arrivée prévue vers ' + fmtT(new Date(l.eta)).replace(':', ' heures ') : '') +
      '.'
    );
  }
  function resetCloud() {
    if (!me || !online()) return;
    var copy = cloudCopy();
    db.ref('data/' + me.uid)
      .set({ json: JSON.stringify(copy), t: Date.now() })
      .catch(function () {});
    db.ref('users/' + me.uid + '/shared')
      .remove()
      .catch(function () {});
    db.ref('live/' + me.uid)
      .set({ riding: false, t: Date.now() })
      .catch(function () {});
  }
  /* Suppression définitive : toutes les données en ligne, puis le compte lui-même.
     Firebase exige une connexion récente pour supprimer un compte : sinon on redemande le mot de passe. */
  function deleteAccount(password) {
    if (!me || !online()) return Promise.reject(new Error('offline'));
    var uid = me.uid,
      user = auth.currentUser;
    var reauth =
      password && S.account && S.account.email
        ? user.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(S.account.email, password))
        : Promise.resolve();
    var rm = function (path) {
      return db
        .ref(path)
        .remove()
        .catch(function () {});
    };
    return reauth
      .then(function () {
        return Promise.all([db.ref('friends/' + uid).once('value'), db.ref('requests/' + uid).once('value')]);
      })
      .then(function (r) {
        var fr = r[0].val() || {},
          rq = r[1].val() || {},
          jobs = [];
        Object.keys(fr).forEach(function (fid) {
          jobs.push(rm('friends/' + fid + '/' + uid), rm('friends/' + uid + '/' + fid));
        });
        Object.keys(rq).forEach(function (fid) {
          jobs.push(rm('requests/' + uid + '/' + fid));
        });
        (S.myTrackers || []).concat(S.liveToken ? [S.liveToken] : []).forEach(function (t) {
          jobs.push(rm('trackers/' + t));
        });
        if (myCode) jobs.push(rm('codes/' + myCode));
        jobs.push(rm('live/' + uid), rm('data/' + uid), rm('users/' + uid));
        return Promise.all(jobs);
      })
      .then(function () {
        return user.delete();
      })
      .then(function () {
        me = null;
      });
  }
  window.Social = {
    deleteAccount: deleteAccount,
    resetCloud: resetCloud,
    startLive: startLive,
    stopLive: stopLive,
    online: online,
    friendLive: friendLive,
    friendNames: function () {
      return Object.keys(friends).map(function (k) {
        return friends[k].name || '';
      });
    }
  };

  /* ---------- onglet Amis ---------- */
  function ago(t) {
    var m = Math.round((Date.now() - t) / 60000);
    return m < 60 ? m + ' min' : m < 1440 ? Math.round(m / 60) + ' h' : Math.round(m / 1440) + ' j';
  }
  /* vitesse envoyée par un ami : on n'affiche qu'un nombre, jamais du texte brut */
  function spd(v) {
    var n = Math.round(Number(v));
    return isFinite(n) && n > 0 ? n + ' km/h' : '';
  }
  function isRiding(f) {
    var l = live[f];
    return !!(l && l.riding && l.t && Date.now() - l.t < 6 * 3600000);
  }
  function friendCard(f) {
    var fr = friends[f] || {},
      l = live[f] || {},
      on = isRiding(f),
      nm = fr.name || 'Ami',
      ini = nm.slice(0, 2).toUpperCase();
    var status = on ? '<span class="fst on">🟢 Sur la route</span>' : '<span class="fst">🏠 Au garage</span>';
    var info = on
      ? ['depuis ' + ago(l.start || l.t), spd(l.speed), l.eta ? 'arrivée vers ' + fmtT(new Date(l.eta)) : '']
          .filter(Boolean)
          .join(' · ')
      : l.t
        ? 'Dernière sortie il y a ' + ago(l.t)
        : esc(fr.bike || '');
    return (
      '<details class="fcard' +
      (on ? ' riding' : '') +
      '"><summary><span class="favatar">' +
      esc(ini) +
      '</span><span class="ftx"><b>' +
      esc(nm) +
      '</b>' +
      status +
      '<span class="muted">' +
      info +
      '</span></span><span class="chev">⋯</span></summary>' +
      '<div class="fopts">' +
      (on
        ? '<button class="btn sm a" data-frinfo="' +
          esc(f) +
          '">ℹ️ Détails du trajet</button><button class="btn sm" data-seefriend="' +
          esc(f) +
          '">📍 Voir sur la carte</button>'
        : '') +
      (fr.bike ? '<div class="muted">🏍️ ' + esc(fr.bike) + '</div>' : '') +
      '<button class="btn sm" data-unfriend="' +
      esc(f) +
      '">Retirer</button></div></details>'
    );
  }
  function guard(t) {
    if (!isUser()) return lockedV(t);
    if (!online())
      return (
        '<h1>' +
        t +
        '</h1><div class="card warn">Pas de connexion au serveur. Vérifie ta connexion internet, puis rouvre l’appli.</div>'
      );
    if (!me)
      return (
        '<h1>' +
        t +
        '</h1><div class="card"><h2>Connecte-toi à nouveau</h2><div class="muted">Pour retrouver tes amis, ton compte doit être en ligne. Déconnecte-toi puis reconnecte-toi avec ton email et ton mot de passe.</div><button class="btn a" data-a="logout">Se reconnecter</button></div>'
      );
    return null;
  }
  function amisV() {
    var g = guard('Amis');
    if (g) return g;
    var fids = Object.keys(friends).sort(function (a, b) {
      return (isRiding(b) ? 1 : 0) - (isRiding(a) ? 1 : 0) || String(friends[a].name).localeCompare(friends[b].name);
    });
    var rids = Object.keys(reqs),
      nr = fids.filter(isRiding).length;
    return (
      '<div class="row"><h1>Amis</h1><button class="plusbtn" data-go="amisadd" aria-label="Ajouter un ami">+' +
      (rids.length ? '<i>' + rids.length + '</i>' : '') +
      '</button></div>' +
      (rids.length
        ? '<button class="card reqbanner" data-go="amisadd">📩 ' +
          rids.length +
          ' demande' +
          (rids.length > 1 ? 's' : '') +
          ' d’ami en attente ›</button>'
        : '') +
      (fids.length
        ? '<div class="muted" style="margin:0 4px">' +
          fids.length +
          ' ami' +
          (fids.length > 1 ? 's' : '') +
          (nr ? ' · <span class="ok">' + nr + ' sur la route</span>' : '') +
          '</div>' +
          fids.map(friendCard).join('')
        : '<div class="card" style="text-align:center"><div style="font-size:42px">👥</div><h2>Pas encore d’amis</h2><div class="muted">Ajoute tes potes motards pour voir qui roule.</div><button class="btn a" data-go="amisadd">+ Ajouter un ami</button></div>')
    );
  }
  function amisAddV() {
    var g = guard('Ajouter un ami');
    if (g) return g;
    var fids = Object.keys(friends),
      rids = Object.keys(reqs);
    return (
      '<div class="row"><h1>Ajouter un ami</h1><button class="btn sm" data-go="amis">Fermer</button></div>' +
      '<div class="card codecard"><div class="muted">Mon code ami</div><div class="bigcode">' +
      esc(myCode || '…') +
      '</div><div class="grid2"><button class="btn a" data-a="sharecode">Partager</button><button class="btn" data-a="copycode">Copier</button></div></div>' +
      '<div class="card"><h2>Ajouter avec son code</h2><div class="row" style="gap:8px"><input id="fcode" maxlength="6" placeholder="ABC123" autocapitalize="characters" autocomplete="off" style="flex:1;text-transform:uppercase;letter-spacing:.2em;font-weight:700;font-size:18px"><button class="btn a" data-a="addfriend">Envoyer</button></div></div>' +
      (rids.length
        ? '<div class="card" style="border-color:var(--acc)"><h2>Demandes reçues</h2>' +
          rids
            .map(function (r) {
              return (
                '<div class="row sep"><span>' +
                esc(reqs[r].name || 'Quelqu’un') +
                '</span><span><button class="btn sm a" data-accept="' +
                esc(r) +
                '">Accepter</button> <button class="btn sm" data-refuse="' +
                esc(r) +
                '">Refuser</button></span></div>'
              );
            })
            .join('') +
          '</div>'
        : '') +
      '<div class="card"><h2>Mes amis <span class="muted">(' +
      fids.length +
      ')</span></h2>' +
      (fids.length
        ? fids
            .map(function (f) {
              return (
                '<div class="row sep"><span>' +
                esc(friends[f].name) +
                '<div class="muted">' +
                esc(friends[f].bike || '') +
                '</div></span><button class="btn sm" data-unfriend="' +
                esc(f) +
                '">Retirer</button></div>'
              );
            })
            .join('')
        : '<div class="muted">Personne pour l’instant.</div>') +
      '</div>'
    );
  }
  ACT.copycode = function () {
    try {
      navigator.clipboard.writeText(myCode);
      toast('Code copié');
    } catch (e) {
      toast(myCode);
    }
  };
  ACT.sharecode = function () {
    var t = 'Ajoute-moi sur Go Ride ! Mon code ami : ' + myCode + '. Appli : https://windevasionpro.github.io/go-moto/';
    if (N && N.shareText) N.shareText(t, 'Go Ride');
    else if (navigator.share) navigator.share({ text: t });
    else toast(myCode);
  };
  ACT.addfriend = function () {
    var inp = document.getElementById('fcode'),
      c = ((inp ? inp.value : prompt('Code ami de ton pote (6 caractères) :')) || '').trim().toUpperCase();
    if (!c) return;
    if (c === myCode) return toast('C’est ton propre code');
    db.ref('codes/' + c)
      .once('value')
      .then(function (s) {
        var fid = s.val();
        if (!fid) return toast('Code introuvable');
        if (friends[fid]) return toast('Déjà dans tes amis');
        return db
          .ref('requests/' + fid + '/' + me.uid)
          .set({ name: S.rider.prenom || 'Un motard', t: Date.now() })
          .then(function () {
            toast('Demande envoyée');
          });
      })
      .catch(function () {
        toast('Impossible d’envoyer la demande');
      });
  };
  function accept(fid) {
    /* d'abord chez l'ami, puis chez moi : quand ma liste change, l'ami peut déjà être lu */
    db.ref('friends/' + fid + '/' + me.uid)
      .set(true)
      .then(function () {
        return db.ref('friends/' + me.uid + '/' + fid).set(true);
      })
      .then(function () {
        return db.ref('requests/' + me.uid + '/' + fid).remove();
      })
      .then(function () {
        toast('Ami ajouté');
      })
      .catch(function () {
        toast('Erreur, réessaie');
      });
  }

  /* ---------- onglet Carte (cœur de l'appli) ---------- */
  var SVG = {
    home: '<path d="M12 3.2 3 10.3V20a1 1 0 0 0 1 1h5.2v-6h5.6v6H20a1 1 0 0 0 1-1v-9.7z"/>',
    work: '<path d="M9 4h6a2 2 0 0 1 2 2v1h3a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h3V6a2 2 0 0 1 2-2zm0 3h6V6H9z"/>',
    fuel: '<path d="M5 3h9a1 1 0 0 1 1 1v7h1a2 2 0 0 1 2 2v4a1 1 0 0 0 2 0V9.4l-2.7-2.7 1.4-1.4L22 8.6V17a3 3 0 0 1-6 0v-4h-1v8H4V4a1 1 0 0 1 1-1zm1 2v5h7V5z"/>',
    flag: '<path d="M5 2h2v1h11l-2.5 4.5L18 12H7v10H5z"/>',
    arrow: '<path d="M12 2 20 21l-8-4.5L4 21z"/>',
    target:
      '<path d="M11 2h2v3.1A7 7 0 0 1 18.9 11H22v2h-3.1A7 7 0 0 1 13 18.9V22h-2v-3.1A7 7 0 0 1 5.1 13H2v-2h3.1A7 7 0 0 1 11 5.1zm1 5a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm0 3a2 2 0 1 1 0 4 2 2 0 0 1 0-4z"/>',
    search:
      '<path d="M10.5 3a7.5 7.5 0 0 1 6 12l4.3 4.3-1.4 1.4-4.3-4.3A7.5 7.5 0 1 1 10.5 3zm0 2a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11z"/>',
    star: '<path d="m12 2.8 2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9z"/>',
    mic: '<path d="M12 2a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V5a3 3 0 0 1 3-3zm-7 9h2a5 5 0 0 0 10 0h2a7 7 0 0 1-6 6.9V21h-2v-3.1A7 7 0 0 1 5 11z"/>',
    park: '<path d="M6 3h7a5 5 0 0 1 0 10h-4v8H6zm3 3v4h4a2 2 0 0 0 0-4z"/>'
  };
  function sv(k, sz, col) {
    return (
      '<svg viewBox="0 0 24 24" width="' +
      (sz || 20) +
      '" height="' +
      (sz || 20) +
      '" fill="' +
      (col || 'currentColor') +
      '">' +
      SVG[k] +
      '</svg>'
    );
  }
  function acc() {
    return getComputedStyle(document.documentElement).getPropertyValue('--acc').trim() || '#E2742B';
  }
  function pinIcon(k, bg, fg) {
    return L.divIcon({
      className: '',
      html:
        '<div class="pin2" style="--pb:' +
        bg +
        '"><span style="color:' +
        (fg || '#fff') +
        '">' +
        sv(k, 22) +
        '</span></div>',
      iconSize: [42, 48],
      iconAnchor: [21, 48]
    });
  }
  var lastHead = 0;
  function meIcon(riding, head) {
    var c = (S.bike && S.bike.couleur) || acc();
    if (/^#(0|1|2)[0-9a-f]{5}$/i.test(c) || /^#(e|f)[0-9a-f]{5}$/i.test(c)) c = acc();
    if (head != null && !isNaN(head)) lastHead = head;
    return riding
      ? L.divIcon({
          className: '',
          html:
            '<div class="puck" style="--bc:' +
            c +
            '"><svg viewBox="0 0 24 24" width="36" height="36" style="transform:rotate(' +
            lastHead +
            'deg)"><path d="M12 2 20 21l-8-4.5L4 21z" fill="' +
            c +
            '" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg></div>',
          iconSize: [60, 60],
          iconAnchor: [30, 30]
        })
      : L.divIcon({
          className: '',
          html: '<div class="mkdot"><i></i></div>',
          iconSize: [26, 26],
          iconAnchor: [13, 13]
        });
  }
  function priceIcon(price, lvl, sel) {
    return L.divIcon({
      className: '',
      html:
        '<div class="mkprice2 ' +
        lvl +
        (sel ? ' sel' : '') +
        '"><span class="d">' +
        sv('fuel', 14, '#fff') +
        '</span>' +
        price +
        '</div>',
      iconSize: [84, 34],
      iconAnchor: [42, 40]
    });
  }

  var FUELS = [
    ['sp98', 'SP98'],
    ['e10', 'E10'],
    ['sp95', 'SP95'],
    ['gazole', 'Gazole']
  ];
  function fuelType() {
    return S.fuelType || 'sp98';
  }
  function fuelName(f) {
    return (FUELS.filter(function (x) {
      return x[0] === f;
    })[0] || ['', f])[1];
  }
  function cap(t) {
    return String(t)
      .toLowerCase()
      .replace(/(^|[\s'-])([a-zà-ÿ])/g, function (m, a, b) {
        return a + b.toUpperCase();
      });
  }
  function pr(v) {
    return v ? (+v).toFixed(3).replace('.', ',') + ' €' : '–';
  }
  function km(a, b, c, d) {
    var r = Math.PI / 180,
      x = Math.sin(((c - a) * r) / 2),
      y = Math.sin(((d - b) * r) / 2);
    return 12742 * Math.asin(Math.sqrt(x * x + Math.cos(a * r) * Math.cos(c * r) * y * y));
  }
  var MS = { st: null, pt: null, stations: [], route: null, myPos: null, fuelOpen: false };
  var ptMarker = null;

  /* ---------- point choisi en touchant la carte : « Y aller » ---------- */
  function showPoint(lat, lon) {
    MS.st = null;
    MS.results = null;
    MS.free = false;
    MS.pt = { lat: lat, lon: lon, label: null };
    if (ptMarker) ptMarker.remove();
    ptMarker = L.marker([lat, lon], { icon: pinIcon('flag', acc(), 'var(--onacc)') }).addTo(mapObj);
    loadStations.redraw();
    drawSheet();
    var pt = MS.pt;
    reverseGeo(lat, lon, function (label) {
      if (MS.pt !== pt) return;
      pt.label = label;
      drawSheet();
    });
  }
  function clearPoint() {
    MS.pt = null;
    if (ptMarker) ptMarker.remove();
    ptMarker = null;
  }
  /* adresse du point : Géoplateforme (IGN, France), puis Photon (OSM) en secours */
  function reverseGeo(lat, lon, cb) {
    var q = 'lat=' + lat.toFixed(6) + '&lon=' + lon.toFixed(6);
    fetch('https://data.geopf.fr/geocodage/reverse?' + q + '&limit=1')
      .then(function (r) {
        return r.json();
      })
      .then(function (j) {
        var p = j.features && j.features[0] && j.features[0].properties;
        if (!p || !p.label) throw 0;
        cb(String(p.label));
      })
      .catch(function () {
        fetch('https://photon.komoot.io/reverse?' + q + '&lang=fr')
          .then(function (r) {
            return r.json();
          })
          .then(function (j) {
            var p = (j.features && j.features[0] && j.features[0].properties) || {};
            var l = [p.name || [p.housenumber, p.street].filter(Boolean).join(' '), p.city || p.locality]
              .filter(Boolean)
              .join(', ');
            cb(l || 'Point sur la carte');
          })
          .catch(function () {
            cb('Point sur la carte');
          });
      });
  }
  ACT.ptclose = function () {
    clearPoint();
    drawSheet();
  };
  ACT.ptgo = function () {
    var x = MS.pt;
    if (!x) return;
    S.addr.other = { label: x.label || 'Point sur la carte', lat: x.lat, lon: x.lon };
    window._destFresh = true;
    clearPoint();
    MS.route = null;
    save();
    render();
  };
  ACT.ptnav = function () {
    var x = MS.pt;
    if (x) navGo(x.lat, x.lon, x.label || '');
  };
  window.MapState = MS;

  /* stations du gouvernement (prix officiels) */
  function fetchStations(s, w, n, e, ft) {
    var url =
      'https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/prix-des-carburants-en-france-flux-instantane-v2/records?limit=100&select=id,adresse,ville,geom,sp98_prix,e10_prix,sp95_prix,gazole_prix,sp98_maj,e10_maj,sp95_maj,gazole_maj&where=' +
      encodeURIComponent(
        'in_bbox(geom,' + s.toFixed(4) + ',' + w.toFixed(4) + ',' + n.toFixed(4) + ',' + e.toFixed(4) + ')'
      );
    var ctl = new AbortController();
    setTimeout(function () {
      ctl.abort();
    }, 15000);
    return fetch(url, { signal: ctl.signal })
      .then(function (r) {
        return r.json();
      })
      .then(function (j) {
        return (j.results || [])
          .filter(function (st) {
            return st.geom && st.geom.lat != null && st[ft + '_prix'];
          })
          .map(function (st) {
            return {
              id: st.id,
              name: (S.stBrands && S.stBrands[st.id]) || 'Station',
              addr: cap(st.adresse || ''),
              city: cap(st.ville || ''),
              lat: st.geom.lat,
              lon: st.geom.lon,
              price: +st[ft + '_prix'],
              maj: st[ft + '_maj'],
              all: { sp98: st.sp98_prix, e10: st.e10_prix, sp95: st.sp95_prix, gazole: st.gazole_prix }
            };
          });
      })
      .then(function (L) {
        return withBrands(L, s, w, n, e);
      })
      .catch(function () {
        return [];
      });
  }
  /* nom de l'enseigne (Total, Leclerc, Esso…) : pris sur OpenStreetMap et associé à la station la plus proche */
  var osmCache = {};
  function withBrands(L, s, w, n, e) {
    if (!L.length) return L;
    var miss = L.filter(function (x) {
      return !(S.stBrands && S.stBrands[x.id]);
    });
    if (!miss.length) return L;
    var key = [s, w, n, e]
      .map(function (v) {
        return v.toFixed(2);
      })
      .join(',');
    var q =
      osmCache[key] ||
      (osmCache[key] = (function () {
        var ctl = new AbortController();
        setTimeout(function () {
          ctl.abort();
        }, 9000);
        var ql =
          '[out:json][timeout:8];nwr["amenity"="fuel"](' +
          (s - 0.005).toFixed(4) +
          ',' +
          (w - 0.005).toFixed(4) +
          ',' +
          (n + 0.005).toFixed(4) +
          ',' +
          (e + 0.005).toFixed(4) +
          ');out center tags;';
        return fetch('https://overpass-api.de/api/interpreter', {
          method: 'POST',
          body: 'data=' + encodeURIComponent(ql),
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          signal: ctl.signal
        })
          .then(function (r) {
            return r.json();
          })
          .then(function (j) {
            return (j.elements || [])
              .map(function (o) {
                var t = o.tags || {},
                  c = o.center || o;
                return { lat: c.lat, lon: c.lon, b: t.brand || t.name || t.operator || '' };
              })
              .filter(function (o) {
                return o.b && o.lat != null;
              });
          })
          .catch(function () {
            delete osmCache[key];
            return [];
          });
      })());
    return q.then(function (O) {
      if (!O.length) return L;
      S.stBrands = S.stBrands || {};
      var nb = 0;
      L.forEach(function (x) {
        if (S.stBrands[x.id]) return;
        var best = null,
          bd = 0.2;
        O.forEach(function (o) {
          var d = km(x.lat, x.lon, o.lat, o.lon);
          if (d < bd) {
            bd = d;
            best = o;
          }
        });
        if (best) {
          x.name = S.stBrands[x.id] = brandName(best.b);
          nb++;
        }
      });
      var ks = Object.keys(S.stBrands);
      if (ks.length > 800)
        ks.slice(0, ks.length - 800).forEach(function (k) {
          delete S.stBrands[k];
        });
      if (nb) save();
      return L;
    });
  }
  function brandName(b) {
    var m = String(b).trim(),
      l = m.toLowerCase();
    return /total/.test(l)
      ? /access/.test(l)
        ? 'Total Access'
        : 'TotalEnergies'
      : /leclerc/.test(l)
        ? 'E.Leclerc'
        : /intermarch/.test(l)
          ? 'Intermarché'
          : /carrefour/.test(l)
            ? 'Carrefour'
            : /auchan/.test(l)
              ? 'Auchan'
              : /^(super|hyper) ?u\b|syst[eè]me u/.test(l)
                ? 'Super U'
                : /esso/.test(l)
                  ? 'Esso'
                  : /^bp\b/.test(l)
                    ? 'BP'
                    : /shell/.test(l)
                      ? 'Shell'
                      : /avia/.test(l)
                        ? 'Avia'
                        : /casino/.test(l)
                          ? 'Casino'
                          : /dyneff/.test(l)
                            ? 'Dyneff'
                            : /agip|eni\b/.test(l)
                              ? 'Eni'
                              : m.length > 28
                                ? m.slice(0, 28) + '…'
                                : m;
  }
  window.cheapestNear = function (lat, lon, ft) {
    var d = 0.09;
    return fetchStations(lat - d, lon - d * 1.4, lat + d, lon + d * 1.4, ft).then(function (l) {
      l.forEach(function (x) {
        x.dist = km(lat, lon, x.lat, x.lon);
      });
      l = l
        .filter(function (x) {
          return x.dist <= 10;
        })
        .sort(function (a, b) {
          return a.price - b.price || a.dist - b.dist;
        });
      return l[0] || null;
    });
  };
  var stTimer = 0;
  function loadStations() {
    if (!mapObj || !poiOn.fuel) {
      if (poiLayer) poiLayer.clearLayers();
      return;
    }
    if (mapObj.getZoom() < 11) {
      poiLayer.clearLayers();
      MS.stations = [];
      drawSheet();
      return;
    }
    var b = mapObj.getBounds(),
      ft = fuelType();
    fetchStations(b.getSouth(), b.getWest(), b.getNorth(), b.getEast(), ft).then(function (l) {
      if (!mapObj) return;
      MS.stations = l;
      poiLayer.clearLayers();
      var ps = l
          .map(function (x) {
            return x.price;
          })
          .sort(function (a, c) {
            return a - c;
          }),
        lo = ps[0],
        hi = ps[ps.length - 1];
      l.forEach(function (x) {
        var k = hi > lo ? (x.price - lo) / (hi - lo) : 0;
        x.lvl = k < 0.34 ? 'cheap' : k < 0.67 ? 'mid' : 'exp';
        L.marker([x.lat, x.lon], {
          icon: priceIcon(x.price.toFixed(3).replace('.', ','), x.lvl, MS.st && MS.st.id === x.id),
          zIndexOffset: x.lvl === 'cheap' ? 300 : 0
        })
          .on('click', function () {
            clearPoint();
            MS.free = false;
            MS.st = x;
            loadStations.redraw();
            drawSheet();
          })
          .addTo(poiLayer);
      });
      drawSheet();
    });
  }
  loadStations.redraw = function () {
    if (MS.stations.length) {
      var keep = MS.stations;
      poiLayer.clearLayers();
      keep.forEach(function (x) {
        L.marker([x.lat, x.lon], {
          icon: priceIcon(x.price.toFixed(3).replace('.', ','), x.lvl, MS.st && MS.st.id === x.id),
          zIndexOffset: MS.st && MS.st.id === x.id ? 800 : 0
        })
          .on('click', function () {
            clearPoint();
            MS.free = false;
            MS.st = x;
            loadStations.redraw();
            drawSheet();
          })
          .addTo(poiLayer);
      });
    }
  };
  ACT.poisearch = function () {
    loadStations();
  };

  /* itinéraire réel (OSRM) */
  var routeLayer = null;
  /* la carte est-elle encore affichée ? (un nouvel affichage remplace l'élément pendant les requêtes réseau) */
  function mapAlive() {
    return !!(mapObj && document.body.contains(mapObj.getContainer()));
  }
  function drawRoute(from, to, via) {
    if (!mapObj) return;
    var pts = [from].concat(via || [], [to]);
    fetch(
      'https://router.project-osrm.org/route/v1/driving/' +
        pts
          .map(function (q) {
            return q.lon + ',' + q.lat;
          })
          .join(';') +
        '?overview=full&geometries=geojson'
    )
      .then(function (r) {
        return r.json();
      })
      .then(function (j) {
        var rt = j.routes && j.routes[0];
        if (!rt || !mapAlive()) return;
        MS.route = { min: Math.max(1, Math.round(rt.duration / 60)), km: rt.distance / 1000 };
        var ll = rt.geometry.coordinates.map(function (c) {
          return [c[1], c[0]];
        });
        if (routeLayer) mapObj.removeLayer(routeLayer);
        routeLayer = L.layerGroup([
          L.polyline(ll, { color: '#1F1A14', weight: 11, opacity: 0.25 }),
          L.polyline(ll, { color: acc(), weight: 7, opacity: 1 })
        ]).addTo(mapObj);
        mapObj.fitBounds(L.latLngBounds(ll), { paddingTopLeft: [30, 170], paddingBottomRight: [30, 330], maxZoom: 16 });
        drawSheet();
      })
      .catch(function () {
        var d = 0;
        for (var i = 1; i < pts.length; i++) d += km(pts[i - 1].lat, pts[i - 1].lon, pts[i].lat, pts[i].lon);
        MS.route = { min: Math.round(((d * 1.3) / 50) * 60 + 3), km: d * 1.3, est: true };
        drawSheet();
      });
  }

  /* barre du haut */
  function gpsBadge() {
    var st = N && N.locationState ? N.locationState() : 'ok';
    return st === 'ok'
      ? '<button class="gps2 on" data-a="gpsinfo"><i></i>GPS ACTIF</button>'
      : '<button class="gps2 off" data-a="gpson"><i></i>GPS COUPÉ · Activer</button>';
  }
  function topBar() {
    var c = S.current,
      od = S.addr.other || {},
      fresh = window._destFresh && od.lat != null;
    if (c)
      return (
        '<div class="msearch2 ride"><span class="live"><i></i>EN ROUTE</span>' +
        (c.live ? '<span class="pub">📡 PUBLIÉ</span>' : '') +
        '</div>'
      );
    return (
      '<div class="mapsearch"><div class="msearch2"><span class="si">' +
      sv('search', 22, acc()) +
      '</span><input data-f="addr.other.label" data-addr="other" value="' +
      (fresh ? esc(od.label) : '') +
      '" placeholder="Où vas-tu ? Adresse, magasin…" autocomplete="off">' +
      (fresh ? '<button class="sx" data-a="cleardest" aria-label="Effacer">✕</button>' : '') +
      '</div><div class="sug" id="sug-other" hidden></div><div id="addrst-other" hidden></div></div>'
    );
  }
  function carteV() {
    if (!isUser()) return lockedV('Carte');
    return (
      '<div class="mapwrap"><div id="map"></div>' +
      '<div class="mtop">' +
      topBar() +
      '<div class="mrow2">' +
      gpsBadge() +
      (poiOn.fuel
        ? '<span class="fuelwrap"><button class="fuelchip on" data-a="fuelmenu">' +
          fuelName(fuelType()) +
          ' ▾</button>' +
          (MS.fuelOpen
            ? '<span class="fuelmenu">' +
              FUELS.map(function (f) {
                return (
                  '<button class="' +
                  (fuelType() === f[0] ? 'on' : '') +
                  '" data-fuel="' +
                  f[0] +
                  '">' +
                  f[1] +
                  '</button>'
                );
              }).join('') +
              '</span>'
            : '') +
          '</span>'
        : '') +
      '</div></div>' +
      '<div class="mside"><button class="mfab' +
      (poiOn.fuel ? ' on' : '') +
      '" data-a="fueloff" aria-label="Stations-service">' +
      sv('fuel', 24) +
      '</button><button class="mfab" data-a="centerme" aria-label="Me centrer">' +
      sv('target', 22) +
      '</button>' +
      (S.current ? '' : '<button class="mfab" data-a="freeride" aria-label="Balade libre">🛣️</button>') +
      '</div>' +
      '<div class="msheet" id="msheet">' +
      sheetHtml() +
      '</div></div>'
    );
  }

  /* « Avec quoi tu pars ? » : mes véhicules, ceux prêtés par mes amis, ou aucun */
  function vehPickHtml() {
    var LO = loansForMe(),
      none = tripKind() === 'none';
    if (!hasVehicle() && !LO.length) return '';
    var chip = function (on, attrs, ico, title, sub) {
      return (
        '<button class="vpk' +
        (on ? ' on' : '') +
        '" ' +
        attrs +
        '><span class="vpe">' +
        ico +
        '</span><span class="t2"><b>' +
        title +
        '</b><span>' +
        sub +
        '</span></span><i class="rd"></i></button>'
      );
    };
    return (
      '<div class="sh2" style="margin-top:4px">AVEC QUOI TU PARS ?</div><div class="vpick">' +
      (hasVehicle()
        ? vOrdered()
            .map(function (v) {
              var b = v.bike;
              var sub =
                vType(b) +
                (b.kind === 'moto' || !b.kind
                  ? equip().intercom === 'oui'
                    ? ' · intercom ' + esc(equip().marque || '') + ' ✓'
                    : ''
                  : b.energie
                    ? ' · ' + esc(b.energie)
                    : '');
              return chip(
                v.cur && !S.tripLoan && !none,
                'data-a="pickv" data-vid="' + esc(b.vid || '') + '"',
                vIco(b),
                esc(vName(b)),
                sub
              );
            })
            .join('')
        : '') +
      chip(none, 'data-a="picknone"', '📍', 'Sans véhicule', 'à pied, passager…') +
      '</div>' +
      (LO.length
        ? '<div class="sh2" style="margin-top:2px">🔑 PRÊTÉS PAR TES AMIS</div><div class="vpick">' +
          LO.map(function (x, i) {
            var on = S.tripLoan && S.tripLoan.owner === x.owner && S.tripLoan.vid === x.vid;
            return chip(
              on,
              'data-a="pickloan" data-lo="' + i + '"',
              { auto: '🚗', van: '🚐' }[x.kind] || '🏍️',
              esc(x.name),
              'à ' + esc(x.ownerName)
            );
          }).join('') +
          '</div>'
        : '')
    );
  }

  /* ---------- étapes ---------- */
  function nextStopHtml() {
    var st = tripStops();
    if (!st.length) return '';
    return (
      '<div class="stopnext"><span class="stopmk">→</span><span class="t2" style="flex:1"><b>' +
      esc(st[0].label.split(',')[0]) +
      '</b><span>Prochaine étape' +
      (st.length > 1 ? ' · encore ' + (st.length - 1) + ' après' : '') +
      '</span></span><button class="btn2 ok" data-a="stopdone">✓ Faite</button></div>'
    );
  }
  window.nextStopHtml = nextStopHtml;
  function hasDest() {
    var od = S.addr.other || {};
    return !S.current && window._destFresh && od.lat != null;
  }
  function stopsHtml() {
    var st = S.stops || [];
    return (
      '<div class="stops">' +
      st
        .map(function (x, i) {
          return (
            '<div class="stoprow"><span class="stopmk">' +
            (i + 1) +
            '</span><span class="t2" style="flex:1"><b>' +
            esc(x.label.split(',')[0]) +
            '</b></span><button class="xbtn" data-a="stopdel" data-i="' +
            i +
            '" aria-label="Retirer l’étape">✕</button></div>'
          );
        })
        .join('') +
      '<button class="stopadd" data-a="stophelp">＋ Ajouter une étape</button></div>'
    );
  }
  function addStop(x) {
    S.stops = (S.stops || []).concat([{ label: x.label || 'Étape', lat: x.lat, lon: x.lon }]).slice(0, 8);
    MS.route = null;
    save();
    toast('Étape ajoutée');
    render();
  }
  ACT.stophelp = function () {
    toast('Touche la carte ou une station pour l’ajouter en étape');
  };
  ACT.stopdel = function (el) {
    (S.stops || []).splice(+el.dataset.i, 1);
    MS.route = null;
    save();
    render();
  };
  ACT.ptstop = function () {
    var x = MS.pt;
    if (!x) return;
    clearPoint();
    addStop({ label: x.label || 'Point sur la carte', lat: x.lat, lon: x.lon });
  };
  ACT.ststop = function () {
    var x = MS.st;
    if (!x) return;
    MS.st = null;
    addStop({ label: (x.name !== 'Station' ? x.name + ', ' : 'Station, ') + (x.city || ''), lat: x.lat, lon: x.lon });
  };
  /* pendant le trajet : étape atteinte, on passe à la suivante */
  ACT.stopdone = function () {
    var st = tripStops();
    if (!st.length) return;
    st[0].done = true;
    save();
    toast(tripStops().length ? 'Cap sur la prochaine étape' : 'Cap sur la destination');
    render();
    openWaze(S.current.dest);
  };

  /* balade libre : on trace le parcours sans destination ni navigation */
  function freeHtml() {
    var smsOn = S.smsDefault !== false;
    return (
      '<div class="grab"></div><div class="row"><span class="ic2 pt">🛣️</span><span class="t2" style="flex:1"><b>Balade libre</b>' +
      '<span>Pas de destination : je trace ton parcours jusqu’à ce que tu termines.</span></span>' +
      '<button class="xbtn" data-a="freeclose" aria-label="Fermer">✕</button></div>' +
      vehPickHtml() +
      '<button class="smsrow" data-a="smstgl"><span>✉️ Prévenir mes proches par SMS</span><span class="tgl' +
      (smsOn ? ' on' : '') +
      '"><i></i></span></button>' +
      '<button class="big2" data-a="pars" data-dest="free">' +
      sv('arrow', 22) +
      ' ' +
      departLabel(true) +
      '</button>'
    );
  }
  ACT.freeride = function () {
    clearPoint();
    MS.st = null;
    MS.results = null;
    MS.free = true;
    window._destFresh = false;
    if (view !== 'carte') return go('carte');
    drawSheet();
  };
  ACT.freeclose = function () {
    MS.free = false;
    drawSheet();
  };
  ACT.picknone = function () {
    S.tripLoan = null;
    S.tripNoVeh = true;
    save();
    drawSheet();
  };

  /* panneau du bas */
  function sheetHtml() {
    var c = S.current,
      od = S.addr.other || {},
      fresh = window._destFresh && od.lat != null,
      x;
    if (!c && MS.results) return resultsHtml();
    if (c) MS.free = false;
    if (c) {
      var t = trk(),
        mins = Math.max(0, Math.round((Date.now() - c.start) / 60000));
      return (
        '<div class="grab"></div><div class="row"><span class="t2"><b>' +
        (c.dest === 'free'
          ? 'Balade libre'
          : 'Vers ' +
            (c.dest === 'work'
              ? 'le travail'
              : c.dest === 'home'
                ? 'la maison'
                : esc((c.label || 'destination').split(',')[0]))) +
        '</b><span>' +
        (c.eta ? 'Arrivée vers ' + fmtT(new Date(c.eta)) : 'Trajet en cours') +
        '</span></span><button class="xbtn" data-a="canceltrip" aria-label="Annuler le trajet">✕</button></div>' +
        '<div class="eta2"><div><b id="rkm">' +
        (t.km != null ? (+t.km).toFixed(1).replace('.', ',') : '–') +
        '</b><span>km faits</span></div><div><b id="rspd">' +
        Math.round(t.spd || 0) +
        '</b><span>km/h</span></div><div><b id="rtime">' +
        (mins < 60 ? mins + "'" : Math.floor(mins / 60) + 'h' + ('0' + (mins % 60)).slice(-2)) +
        '</b><span>en route</span></div></div>' +
        nextStopHtml() +
        (c.dest === 'free'
          ? '<button class="big2" data-a="arrivee">✓ Terminer la balade</button>'
          : '<div class="grid2"><button class="btn2 wz" data-a="waze">' +
            (navApp() === 'maps' ? 'Maps' : 'Waze') +
            '</button><button class="btn2 ok" data-a="arrivee">✓ Terminer</button></div>')
      );
    }
    if (MS.st) {
      x = MS.st;
      var ft = fuelType(),
        d = MS.myPos ? km(MS.myPos.lat, MS.myPos.lon, x.lat, x.lon) : null,
        mj = x.maj ? new Date(x.maj) : null;
      return (
        '<div class="grab"></div><div class="row"><span class="ic2 ' +
        (x.lvl || 'cheap') +
        '">' +
        sv('fuel', 24, '#fff') +
        '</span><span class="t2" style="flex:1"><b>' +
        esc(x.name) +
        '</b><span>' +
        esc([x.addr, x.city].filter(Boolean).join(', ')) +
        (d != null ? ' · ' + d.toFixed(1).replace('.', ',') + ' km' : '') +
        (mj
          ? ' · prix ' + (Date.now() - mj < 86400000 ? 'à ' + fmtT(mj) : 'du ' + mj.toLocaleDateString('fr-FR'))
          : '') +
        '</span></span><button class="xbtn" data-a="closest" aria-label="Fermer">✕</button></div>' +
        '<div class="pgrid2">' +
        FUELS.map(function (f) {
          return (
            '<div class="' +
            (f[0] === ft ? 'on' : '') +
            '"><small>' +
            f[1] +
            '</small><b>' +
            pr(x.all[f[0]]) +
            '</b></div>'
          );
        }).join('') +
        '</div>' +
        (hasDest()
          ? '<div class="grid2"><button class="btn2 go" data-a="ststop">＋ En étape</button><button class="btn2" data-a="stgo">Nouvelle destination</button></div>'
          : '<div class="grid2"><button class="btn2 go" data-a="stgo">' +
            sv('arrow', 18) +
            ' Départ</button><button class="btn2 wz" data-a="stwaze">' +
            (navApp() === 'maps' ? 'Maps' : 'Waze') +
            '</button></div>')
      );
    }
    if (MS.pt) {
      x = MS.pt;
      var dp = MS.myPos ? km(MS.myPos.lat, MS.myPos.lon, x.lat, x.lon) : null;
      return (
        '<div class="grab"></div><div class="row"><span class="ic2 pt">' +
        sv('flag', 24, 'currentColor') +
        '</span><span class="t2" style="flex:1"><b>' +
        (x.label ? esc(x.label.split(',')[0]) : 'Recherche de l’adresse…') +
        '</b><span>' +
        esc(x.label && x.label.indexOf(',') > 0 ? x.label.slice(x.label.indexOf(',') + 1).trim() : '') +
        (dp != null
          ? (x.label && x.label.indexOf(',') > 0 ? ' · ' : '') + dp.toFixed(1).replace('.', ',') + ' km'
          : '') +
        '</span></span><button class="xbtn" data-a="ptclose" aria-label="Fermer">✕</button></div>' +
        (hasDest()
          ? '<div class="grid2"><button class="btn2 go" data-a="ptstop">＋ En étape</button><button class="btn2" data-a="ptgo">Nouvelle destination</button></div>'
          : '<div class="grid2"><button class="btn2 go" data-a="ptgo">' +
            sv('arrow', 18) +
            ' Y aller</button><button class="btn2 wz" data-a="ptnav">' +
            (navApp() === 'maps' ? 'Maps' : 'Waze') +
            '</button></div>')
      );
    }
    if (MS.free) return freeHtml();
    if (fresh) {
      var r = MS.route,
        parts = od.label.split(','),
        smsOn = S.smsDefault !== false,
        isFav = (S.favs || []).some(function (f) {
          return f.label === od.label;
        });
      return (
        '<div class="grab"></div><div class="row"><span class="ic2 dest">' +
        sv('flag', 24, '#fff') +
        '</span><span class="t2" style="flex:1"><b>' +
        esc(parts[0]) +
        '</b><span>' +
        esc(parts.slice(1).join(',').trim()) +
        '</span></span><button class="xbtn star' +
        (isFav ? ' on' : '') +
        '" data-a="' +
        (isFav ? 'unfav' : 'fav') +
        '" aria-label="Enregistrer">' +
        sv('star', 18) +
        '</button></div>' +
        stopsHtml() +
        '<div class="eta2"><div><b>' +
        (r ? (r.min < 60 ? r.min + ' min' : Math.floor(r.min / 60) + 'h' + ('0' + (r.min % 60)).slice(-2)) : '…') +
        '</b><span>trajet</span></div><div><b>' +
        (r ? Math.round(r.km) + ' km' : '…') +
        '</b><span>distance</span></div><div><b>' +
        (r ? fmtT(new Date(Date.now() + r.min * 60000)) : '…') +
        '</b><span>arrivée</span></div></div>' +
        vehPickHtml() +
        '<button class="smsrow" data-a="smstgl"><span>✉️ Prévenir mes proches par SMS</span><span class="tgl' +
        (smsOn ? ' on' : '') +
        '"><i></i></span></button>' +
        '<button class="big2" data-a="pars" data-dest="other">' +
        sv('arrow', 22) +
        ' ' +
        departLabel() +
        '</button>'
      );
    }
    var cheap = poiOn.fuel
        ? MS.stations.slice().sort(function (a, b) {
            return a.price - b.price;
          })[0]
        : null,
      fl = Object.keys(live).filter(function (f) {
        var l = live[f];
        return l && l.riding && l.lat != null && l.t && Date.now() - l.t < 6 * 3600000;
      });
    if (!poiOn.fuel && !fl.length) return '';
    return (
      '<div class="grab"></div><div class="sh2">AUTOUR DE TOI</div>' +
      (!poiOn.fuel
        ? ''
        : cheap
          ? '<button class="card2" data-a="stcheap"><span class="ic2 cheap">' +
            sv('fuel', 24, '#fff') +
            '</span><span class="t2"><b>Station la moins chère</b><span>' +
            esc(cheap.name) +
            (MS.myPos
              ? ' · ' + km(MS.myPos.lat, MS.myPos.lon, cheap.lat, cheap.lon).toFixed(1).replace('.', ',') + ' km'
              : '') +
            '</span></span><span class="r2"><b>' +
            pr(cheap.price) +
            '</b><span>' +
            fuelName(fuelType()) +
            '</span></span></button>'
          : '<div class="card2"><span class="ic2" style="background:#3A3126">' +
            sv('fuel', 24, '#8d8d89') +
            '</span><span class="t2"><b>' +
            (poiOn.fuel ? 'Recherche des stations…' : 'Stations masquées') +
            '</b><span>' +
            (poiOn.fuel ? 'Zoome sur la carte si rien n’apparaît' : 'Touche le carburant en haut') +
            '</span></span></div>') +
      fl
        .map(function (f) {
          var l = live[f],
            nm = (friends[f] && friends[f].name) || l.name || 'Ami';
          return (
            '<button class="card2" data-a="seefr" data-f2="' +
            esc(f) +
            '"><span class="ic2 fr">' +
            esc(nm.slice(0, 2).toUpperCase()) +
            '</span><span class="t2"><b>' +
            esc(nm) +
            ' roule</b><span>' +
            (spd(l.speed) || 'En route') +
            (l.eta ? ' · arrivée ' + fmtT(new Date(l.eta)) : '') +
            '</span></span><span class="r2"><b class="lv">● LIVE</b></span></button>'
          );
        })
        .join('')
    );
  }
  window.showMapResults = function (list) {
    MS.results = list;
    MS.st = null;
    drawSheet();
  };
  function resultsHtml() {
    var L2 = MS.results;
    return (
      '<div class="grab"></div><div class="sh2">RÉSULTATS' +
      (MS.myPos ? ' · DU PLUS PROCHE AU PLUS LOIN' : '') +
      '</div>' +
      (L2.length
        ? L2.map(function (x, i) {
            var parts = x.label.split(',');
            return (
              '<button class="card2" data-pick="other" data-i="' +
              i +
              '"><span class="ic2" style="background:' +
              (x.poi ? '#3A3126' : '#3A3126') +
              '">' +
              sv(x.poi ? 'flag' : 'target', 22, acc()) +
              '</span><span class="t2" style="flex:1;min-width:0"><b>' +
              esc(parts[0]) +
              '</b><span>' +
              esc(parts.slice(1).join(',').trim()) +
              '</span></span>' +
              (x.dist != null
                ? '<span class="r2"><b style="font-size:15px">' +
                  (x.dist < 1
                    ? Math.round(x.dist * 1000) + ' m'
                    : x.dist < 10
                      ? x.dist.toFixed(1).replace('.', ',') + ' km'
                      : Math.round(x.dist) + ' km') +
                  '</b></span>'
                : '') +
              '</button>'
            );
          }).join('')
        : '<div class="muted" style="padding:6px 2px 10px">Aucun résultat</div>')
    );
  }
  function drawSheet() {
    var el = document.getElementById('msheet');
    if (el) el.innerHTML = sheetHtml();
  }
  window.drawSheet = drawSheet;

  ACT.closest = function () {
    MS.st = null;
    loadStations.redraw();
    drawSheet();
  };
  ACT.stcheap = function () {
    var c = MS.stations.slice().sort(function (a, b) {
      return a.price - b.price;
    })[0];
    if (!c) return;
    MS.st = c;
    loadStations.redraw();
    if (mapObj) mapObj.setView([c.lat, c.lon], 15);
    drawSheet();
  };
  ACT.stgo = function () {
    var x = MS.st;
    if (!x) return;
    S.addr.other = {
      label: (x.name !== 'Station' ? x.name + ', ' : '') + [x.addr, x.city].filter(Boolean).join(', '),
      lat: x.lat,
      lon: x.lon
    };
    window._destFresh = true;
    MS.st = null;
    MS.route = null;
    save();
    render();
  };
  ACT.stwaze = function () {
    var x = MS.st;
    if (!x) return;
    navGo(x.lat, x.lon, x.name || '');
  };
  ACT.pickloan = function (el) {
    var x = loansForMe()[+el.dataset.lo];
    if (!x) return;
    S.tripLoan = x;
    S.tripNoVeh = false;
    save();
    drawSheet();
  };
  ACT.pickv = function (el) {
    S.tripLoan = null;
    S.tripNoVeh = false;
    var vb = vehicles().filter(function (v) {
      return (v.bike.vid || '') === el.dataset.vid;
    })[0];
    if (vb) useV(vb.bike);
    drawSheet();
  };
  ACT.smstgl = function () {
    S.smsDefault = S.smsDefault === false;
    save();
    drawSheet();
  };
  ACT.fuelmenu = function () {
    MS.fuelOpen = !MS.fuelOpen;
    render();
  };
  ACT.fueloff = function () {
    poiOn.fuel = !poiOn.fuel;
    MS.fuelOpen = false;
    MS.st = null;
    if (poiOn.fuel) toast('⛽ Stations en ' + fuelName(fuelType()) + ' : choisis le carburant en haut à droite');
    render();
  };
  ACT.gpson = function () {
    if (!N) return;
    var st = N.locationState();
    if (st === 'noperm') N.requestPermissions();
    else if (N.enableGps) N.enableGps();
    else N.openLocationSettings();
  };
  ACT.gpsinfo = function () {
    toast('📍 GPS actif : ta position est suivie');
  };
  ACT.seefr = function (el) {
    var f = el && el.dataset.f2,
      l = live[f];
    if (l && mapObj) mapObj.setView([l.lat, l.lon], 15);
    frInfo(f);
  };
  /* fiche détaillée d'un ami en route */
  function frInfo(f) {
    var l = live[f] || {},
      fr = friends[f] || {},
      nm = fr.name || l.name || 'Ami',
      on = isRiding(f),
      old = document.getElementById('frsheet');
    if (old) old.remove();
    var rest = l.tlat != null && l.lat != null ? km(l.lat, l.lon, l.tlat, l.tlon) : null,
      mins = l.start ? Math.round((Date.now() - l.start) / 60000) : null;
    var ico = l.vk === 'auto' ? '🚗' : l.vk === 'van' ? '🚐' : '🏍️';
    var cell = function (k, v) {
      return v ? '<div><small>' + k + '</small><b>' + v + '</b></div>' : '';
    };
    var ov = document.createElement('div');
    ov.className = 'sheet';
    ov.id = 'frsheet';
    ov.innerHTML =
      '<div class="sheet-in"><div class="row"><span style="display:flex;gap:12px;align-items:center"><span class="favatar">' +
      esc(nm.slice(0, 2).toUpperCase()) +
      '</span><span><h2>' +
      esc(nm) +
      '</h2><div class="muted">' +
      (on ? '🟢 Sur la route' + (l.t ? ' · vu ' + ago(l.t) : '') : '🏠 Pas en route') +
      '</div></span></span><button class="xbtn" id="frx" aria-label="Fermer">✕</button></div>' +
      (on
        ? '<div class="frgrid">' +
          cell('Destination', esc(l.to || (l.dest === 'home' ? 'Maison' : l.dest === 'work' ? 'Travail' : '—'))) +
          cell('Véhicule', ico + ' ' + esc(l.veh || fr.bike || '')) +
          cell(
            'Parti',
            l.start
              ? fmtT(new Date(l.start)) +
                  (mins != null
                    ? ' · ' +
                      (mins < 60 ? mins + ' min' : Math.floor(mins / 60) + ' h ' + ('0' + (mins % 60)).slice(-2))
                    : '')
              : ''
          ) +
          cell('Arrivée prévue', l.eta ? fmtT(new Date(l.eta)) : '') +
          cell('Vitesse', spd(l.speed)) +
          cell(
            'Reste',
            rest != null
              ? (rest < 10 ? rest.toFixed(1).replace('.', ',') : Math.round(rest)) + ' km à vol d\u2019oiseau'
              : ''
          ) +
          '</div>' +
          (l.loan
            ? '<div class="muted" style="margin-top:8px">🔑 Roule avec un véhicule prêté' +
              (l.loan.owner === (me && me.uid) ? ' : <b>le tien</b>' : '') +
              '</div>'
            : '') +
          '<div class="grid2" style="margin-top:12px"><button class="btn a" id="frmap">📍 Sur la carte</button>' +
          (l.token ? '<button class="btn" id="frtrk">🔗 Suivi détaillé</button>' : '<span></span>') +
          '</div>'
        : '<div class="muted" style="margin:10px 0">' +
          (l.t ? 'Dernière sortie il y a ' + ago(l.t) : 'Pas encore de sortie partagée') +
          '</div>') +
      '</div>';
    document.body.appendChild(ov);
    ov.querySelector('#frx').onclick = function () {
      ov.remove();
    };
    var bm = ov.querySelector('#frmap');
    if (bm)
      bm.onclick = function () {
        ov.remove();
        window._focusFriend = f;
        if (view !== 'carte') go('carte');
        else if (mapObj && l.lat != null) mapObj.setView([l.lat, l.lon], 15);
      };
    var bt = ov.querySelector('#frtrk');
    if (bt)
      bt.onclick = function () {
        open(TRACK_URL + encodeURIComponent(l.token));
      };
  }
  window.frInfo = frInfo;

  /* ---------- prêt de véhicules entre amis ---------- */
  /* ce que je prête : publié dans users/{moi}/shared (lisible par mes amis) */
  function pushShares() {
    if (!me || !online()) return;
    var out = {};
    vehicles().forEach(function (v) {
      var b = v.bike,
        sh = b.share;
      if (!sh || !sh.on || !b.vid) return;
      var to = {};
      Object.keys(sh.to || {}).forEach(function (u) {
        if (sh.to[u]) to[u] = true;
      });
      if (!Object.keys(to).length) return;
      out[b.vid] = { name: vName(b), kind: vKind(b), energie: b.energie || '', to: to };
    });
    db.ref('users/' + me.uid + '/shared')
      .set(Object.keys(out).length ? out : null)
      .catch(function () {});
  }
  /* ce qu'on me prête */
  function loansForMe() {
    if (!me) return [];
    var out = [];
    Object.keys(friends).forEach(function (fid) {
      var sh = (friends[fid] || {}).shared || {};
      Object.keys(sh).forEach(function (vid) {
        var x = sh[vid];
        if (x && x.to && x.to[me.uid])
          out.push({
            owner: fid,
            ownerName: friends[fid].name || 'Ami',
            vid: vid,
            name: x.name || 'Véhicule',
            kind: x.kind || 'moto',
            energie: x.energie || ''
          });
      });
    });
    return out;
  }
  /* le propriétaire est prévenu dès qu'un ami part avec son véhicule */
  function loanWatch(fid) {
    var l = live[fid];
    if (!me || !l || !l.loan || l.loan.owner !== me.uid) return;
    S.loanSeen = S.loanSeen || {};
    var key = fid + ':' + (l.start || 0);
    var nm = (friends[fid] && friends[fid].name) || l.name || 'Un ami';
    if (l.riding && !S.loanSeen[key]) {
      S.loanSeen[key] = 1;
      origSave();
      var msg = nm + ' part avec ' + (l.loan.name || 'ton véhicule') + (l.to ? ' vers ' + l.to : '');
      if (N && N.notify) N.notify('🔑 Ton véhicule est utilisé', msg);
      toast('🔑 ' + msg, 5000);
    } else if (!l.riding && S.loanSeen[key] === 1) {
      S.loanSeen[key] = 2;
      origSave();
      var msg2 =
        nm +
        ' est ' +
        (((friends[fid] || {}).g || l.g) === 'f' ? 'arrivée' : 'arrivé') +
        ' avec ' +
        (l.loan.name || 'ton véhicule');
      if (N && N.notify) N.notify('🔑 Trajet terminé', msg2);
    }
  }
  function friendList() {
    return Object.keys(friends)
      .map(function (k) {
        return { uid: k, name: friends[k].name || 'Ami' };
      })
      .sort(function (a, b) {
        return a.name.localeCompare(b.name, 'fr');
      });
  }
  window.Loans = {
    push: pushShares,
    mine: loansForMe,
    friends: friendList,
    online: function () {
      return !!me && online();
    }
  };
  ACT.centerme = function () {
    window._mapTouched = false;
    geo().then(function (p) {
      if (p && mapObj) mapObj.setView([p.lat, p.lon], 15);
    });
  };

  var meWatch = null;
  function startMeWatch() {
    if (meWatch != null || !navigator.geolocation) return;
    meWatch = navigator.geolocation.watchPosition(
      function (p) {
        MS.myPos = { lat: p.coords.latitude, lon: p.coords.longitude };
        if (!mapObj || !markers) return;
        var ll = [p.coords.latitude, p.coords.longitude];
        if (markers.me) markers.me.setLatLng(ll);
        else markers.me = L.marker(ll, { icon: meIcon(!!S.current), zIndexOffset: 1000 }).addTo(mapObj);
        markers.me.setIcon(meIcon(!!S.current, p.coords.heading));
        if (S.current && !window._mapTouched) mapObj.panTo(ll);
      },
      function () {},
      { enableHighAccuracy: true, maximumAge: 3000 }
    );
  }
  function ensureLeaflet(cb) {
    if (window.L) return cb();
    var l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = 'vendor/leaflet.css';
    document.head.appendChild(l);
    var s = document.createElement('script');
    s.src = 'vendor/leaflet.js';
    s.onload = cb;
    document.head.appendChild(s);
  }
  function initMap() {
    var el = document.getElementById('map');
    if (!el) return;
    ensureLeaflet(function () {
      var el2 = document.getElementById('map');
      /* deux affichages rapprochés peuvent demander la carte deux fois : on ne l'initialise qu'une fois */
      if (!el2 || el2._leaflet_id) return;
      var h = S.addr.home.lat != null ? [S.addr.home.lat, S.addr.home.lon] : [43.4, 5.2];
      mapObj = L.map('map', { zoomControl: false }).setView(h, 13);
      mapObj.attributionControl.setPrefix(false);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OSM'
      }).addTo(mapObj);
      setTimeout(function () {
        var a = document.querySelector('.leaflet-control-attribution');
        if (a) a.classList.add('fadeout');
      }, 5000);
      poiLayer = L.layerGroup().addTo(mapObj);
      markers = {};
      routeLayer = null;
      window._mapTouched = false;
      mapObj.on('dragstart', function () {
        window._mapTouched = true;
      });
      ptMarker = null;
      mapObj.on('click', function (e) {
        if (S.current) return;
        showPoint(e.latlng.lat, e.latlng.lng);
      });
      if (MS.pt)
        ptMarker = L.marker([MS.pt.lat, MS.pt.lon], { icon: pinIcon('flag', acc(), 'var(--onacc)') }).addTo(mapObj);
      mapObj.on('moveend', function () {
        clearTimeout(stTimer);
        stTimer = setTimeout(loadStations, 500);
      });
      if (S.addr.home.lat != null)
        L.marker(h, { icon: pinIcon('home', '#FFC21A', '#3b2a00') })
          .on('click', function () {
            S.addr.other = { label: 'Maison, ' + S.addr.home.label, lat: h[0], lon: h[1] };
            window._destFresh = true;
            MS.route = null;
            render();
          })
          .addTo(mapObj);
      if (S.addr.work.lat != null && !S.addr.work.off)
        L.marker([S.addr.work.lat, S.addr.work.lon], { icon: pinIcon('work', '#FFC21A', '#3b2a00') })
          .on('click', function () {
            S.addr.other = { label: 'Travail, ' + S.addr.work.label, lat: S.addr.work.lat, lon: S.addr.work.lon };
            window._destFresh = true;
            MS.route = null;
            render();
          })
          .addTo(mapObj);
      var c = S.current,
        od = S.addr.other || {};
      var dest = c
        ? c.dest === 'home'
          ? S.addr.home
          : c.dest === 'work'
            ? S.addr.work
            : c.lat2 != null
              ? { lat: c.lat2, lon: c.lon2 }
              : od
        : window._destFresh
          ? od
          : null;
      if (dest && dest.lat != null && (c || window._destFresh)) {
        L.marker([dest.lat, dest.lon], { icon: pinIcon('flag', '#2A231B', acc()), zIndexOffset: 900 }).addTo(mapObj);
        tripStops().forEach(function (x, i) {
          L.marker([x.lat, x.lon], {
            icon: L.divIcon({
              className: '',
              html: '<div class="stopmk">' + (i + 1) + '</div>',
              iconSize: [28, 28],
              iconAnchor: [14, 14]
            }),
            zIndexOffset: 800
          }).addTo(mapObj);
        });
      }
      geo().then(function (p) {
        if (!mapAlive()) return;
        if (p) {
          MS.myPos = p;
          markers.me = L.marker([p.lat, p.lon], { icon: meIcon(!!S.current), zIndexOffset: 1000 }).addTo(mapObj);
        }
        if (dest && dest.lat != null && (c || window._destFresh)) {
          if (p) drawRoute(p, dest, tripStops());
          else mapObj.setView([dest.lat, dest.lon], 15, { animate: false });
        } else if (p) mapObj.setView([p.lat, p.lon], 14, { animate: false });
        loadStations();
      });
      startMeWatch();
      updMarkers();
      if (window._focusFriend && live[window._focusFriend]) {
        var l = live[window._focusFriend];
        mapObj.setView([l.lat, l.lon], 14);
        window._focusFriend = null;
      }
    });
  }
  function updMarkers() {
    if (!mapObj || !window.L) return;
    Object.keys(live).forEach(function (f) {
      var l = live[f],
        k = 'f_' + f;
      if (l && l.riding && l.lat != null) {
        var nm = (friends[f] && friends[f].name) || l.name || 'A';
        if (markers[k]) markers[k].setLatLng([l.lat, l.lon]);
        else
          markers[k] = L.marker([l.lat, l.lon], {
            icon: L.divIcon({
              className: '',
              html:
                '<div class="mkfriend2">' +
                esc(nm.slice(0, 2).toUpperCase()) +
                '<em>' +
                esc(nm) +
                (spd(l.speed) ? ' · ' + spd(l.speed) : '') +
                '</em></div>',
              iconSize: [44, 44],
              iconAnchor: [22, 22]
            })
          })
            .on(
              'click',
              (function (ff) {
                return function () {
                  frInfo(ff);
                };
              })(f)
            )
            .addTo(mapObj);
      } else if (markers[k]) {
        mapObj.removeLayer(markers[k]);
        delete markers[k];
      }
    });
    drawSheet();
  }

  /* ---------- onglet Plus ---------- */
  I.gear =
    '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>';
  I.book = '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h11"/>';
  function plusV() {
    var r = S.rider || {},
      name = ((r.prenom || '') + ' ' + (r.nom || '')).trim() || 'Mon profil';
    var ini = ((r.prenom || '?').charAt(0) + (r.nom || '').charAt(0)).toUpperCase();
    var bad = 0,
      mid = 0;
    try {
      allAlerts().forEach(function (x) {
        if (x[2] === 'bad') bad++;
        else if (x[2] === 'mid') mid++;
      });
    } catch (e) {}
    var stTxt = bad
      ? '<span class="bad">🔴 ' + bad + ' entretien' + (bad > 1 ? 's' : '') + ' à faire</span>'
      : mid
        ? '<span class="mid">🟠 ' + mid + ' à surveiller</span>'
        : '<span class="ok">🟢 Tout est OK</span>';
    var row = function (go, icon, t, sub) {
      return (
        '<button class="mrow" data-go="' +
        go +
        '"><span class="mic">' +
        ic(icon, 'var(--acc)', 24) +
        '</span><span class="mtx"><b>' +
        t +
        '</b><span>' +
        sub +
        '</span></span><span class="chev">›</span></button>'
      );
    };
    var nt = (S.trips || []).length;
    return (
      '<h1>Menu</h1>' +
      '<button class="mcard mprof" data-go="profil"><span class="avatar">' +
      esc(ini) +
      '</span><b>' +
      esc(name) +
      '</b><span class="chev">›</span></button>' +
      '<button class="mcard mfeat" data-go="garage"><span class="mbig">🔧</span><span class="mtx"><b>Mon garage</b><span>' +
      vehicles()
        .map(function (v) {
          return vIco(v.bike);
        })
        .join(' ') +
      ' · ' +
      vehicles().length +
      ' véhicule' +
      (vehicles().length > 1 ? 's' : '') +
      ' · ' +
      stTxt +
      '</span></span><span class="chev">›</span></button>' +
      '<div class="mlist">' +
      row(
        'trajets',
        'book',
        'Journal de route',
        nt ? nt + ' trajet' + (nt > 1 ? 's' : '') + ' · tes traces GPS' : 'Tes trajets et tes traces GPS'
      ) +
      row('secu', 'shield', 'Sécurité', 'Alerte, 112, fiche médicale') +
      row('deux', 'home', 'Balades et parking', 'Balades favorites, ma place') +
      row('reglages', 'gear', 'Paramètres', 'Apparence, alertes, mises à jour…') +
      row('confid', 'lock', 'Confidentialité', 'Tes données, où elles vont, tout supprimer') +
      '</div><div class="mver">GO RIDE · ' +
      esc(N && N.getVersionName ? 'V' + N.getVersionName() : 'WEB') +
      '</div>'
    );
  }

  VIEWS.amis = amisV;
  VIEWS.amisadd = amisAddV;
  VIEWS.carte = carteV;
  VIEWS.plus = plusV;
  I.map = '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>';
  I.more = '<path d="M4 6h16M4 12h16M4 18h16"/>';
  NAV.length = 0;
  [
    ['home', 'home', 'Accueil'],
    ['carte', 'map', 'Carte'],
    ['amis', 'duo', 'Amis'],
    ['plus', 'more', 'Menu']
  ].forEach(function (n) {
    NAV.push(n);
  });

  var origRender = render;
  render = function () {
    if (mapObj) {
      try {
        mapObj.remove();
      } catch (e) {}
      mapObj = null;
    }
    origRender();
    if (view === 'carte' && isUser()) setTimeout(initMap, 30);
  };

  document.addEventListener('click', function (e) {
    var t = e.target.closest(
      '[data-popgo],[data-fuel],[data-accept],[data-refuse],[data-unfriend],[data-seefriend],[data-frinfo],[data-poi]'
    );
    if (t && t.dataset.popgo) {
      var pd = (window._popDest || {})[t.dataset.popgo];
      if (pd) {
        S.addr.other = { label: pd.label, lat: pd.lat, lon: pd.lon };
        window._destFresh = true;
        save();
        render();
      }
      return;
    }
    if (t && t.dataset.fuel) {
      S.fuelType = t.dataset.fuel;
      save();
      MS.fuelOpen = false;
      MS.st = null;
      MS.stations = [];
      render();
      return;
    }
    if (!t || !me) {
      if (t && t.dataset.poi) {
        poiOn[t.dataset.poi] = !poiOn[t.dataset.poi];
        t.classList.toggle('on');
        var fr = document.getElementById('fuelrow');
        if (fr) fr.hidden = !poiOn.fuel;
      }
      return;
    }
    var d = t.dataset;
    if (d.accept) accept(d.accept);
    else if (d.refuse) db.ref('requests/' + me.uid + '/' + d.refuse).remove();
    else if (d.frinfo) frInfo(d.frinfo);
    else if (d.unfriend) {
      if (confirm('Retirer cet ami ?')) {
        db.ref('friends/' + me.uid + '/' + d.unfriend).remove();
        db.ref('friends/' + d.unfriend + '/' + me.uid).remove();
      }
    } else if (d.seefriend) {
      window._focusFriend = d.seefriend;
      go('carte');
    } else if (d.poi) {
      poiOn[d.poi] = !poiOn[d.poi];
      t.classList.toggle('on');
      var fr2 = document.getElementById('fuelrow');
      if (fr2) fr2.hidden = !poiOn.fuel;
    }
  });
  render();
})();
