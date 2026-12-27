/* Outils communs aux tests : ouvre l'appli dans Chromium, sans réseau, avec un faux Firebase si besoin. */
const path = require('path');
const assert = require('assert');

const APP = 'file://' + path.resolve(__dirname, '../app/src/main/assets/www/index.html');

/* Faux Firebase : DATA = contenu de la base, OPS = écritures faites par l'appli */
function fakeFirebase(data) {
  return `(function(){
    var DATA = ${JSON.stringify(data || {})};
    window.__ops = [];
    function snap(p){ return { val: function(){ return DATA[p] === undefined ? null : JSON.parse(JSON.stringify(DATA[p])); } }; }
    function ref(p){ var r = {
      on: function(e, cb){ setTimeout(function(){ cb(snap(p)); }, 10); }, off: function(){},
      once: function(){ return Promise.resolve(snap(p)); },
      set: function(v){ __ops.push(['set', p, v]); if (p.indexOf('data/') === 0) DATA[p] = v; return Promise.resolve(); },
      update: function(){ __ops.push(['update', p]); return Promise.resolve(); },
      remove: function(){ __ops.push(['remove', p]); return Promise.resolve(); },
      transaction: function(){ return Promise.resolve({ committed: true }); },
      orderByChild: function(){ return r; }, startAt: function(){ return r; } }; return r; }
    var user = { uid: 'me1', getIdToken: function(){ return Promise.resolve('t'); }, refreshToken: 'r',
      reauthenticateWithCredential: function(c){ __ops.push(['reauth']); return c.pw === 'bon' ? Promise.resolve() : Promise.reject({ code: 'auth/wrong-password' }); },
      delete: function(){ __ops.push(['deleteUser']); return Promise.resolve(); } };
    var A = { currentUser: user, onAuthStateChanged: function(cb){ setTimeout(function(){ cb(user); }, 50); }, signOut: function(){} };
    var fa = function(){ return A; }; fa.EmailAuthProvider = { credential: function(e, pw){ return { e: e, pw: pw }; } };
    window.firebase = { initializeApp: function(){ return {}; }, auth: fa, database: function(){ return { ref: ref }; } };
  })();`;
}

/* Ouvre l'appli. opts.routes : { 'morceau-d-url': corpsJSON } pour simuler des services web. */
async function openApp(browser, opts = {}) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route(/^(?!file:)/, (r) => {
    const u = r.request().url();
    for (const k of Object.keys(opts.routes || {}))
      if (u.includes(k)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify(opts.routes[k]) });
    return r.abort();
  });
  if (opts.firebase) await page.addInitScript(fakeFirebase(opts.firebase));
  await page.goto(APP);
  await page.waitForTimeout(1200);
  return { page, errors };
}

/* Utilisateur connecté type, avec une moto */
async function setUser(page, extra) {
  await page.evaluate((extra) => {
    window.N = null;
    window.geo = () => Promise.resolve({ lat: 43.4, lon: 5.2 });
    S.mode = 'user';
    S.account = { email: 'a@b.c' };
    S.onboarded = true;
    S.introDone = true;
    S.rider.prenom = 'Renan';
    S.smsDefault = false;
    S.bike = { kind: 'moto', vid: 'v1', marque: 'Kawasaki', modele: 'ER-5', km: 18000 };
    Object.assign(S, extra || {});
    save();
  }, extra);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

module.exports = { APP, openApp, setUser, assert, sleep };
