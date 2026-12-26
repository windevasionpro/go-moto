/* Go Ride — mises-a-jour.js : Vérification des nouvelles versions sur GitHub et installation depuis l'appli. */
/* ---------- mises à jour ---------- */
var UPD = null,
  updChecked = false,
  updState = '';
function checkUpdate(force) {
  if (!N || !N.getVersionCode || (updChecked && !force && Date.now() - updChecked < 15 * 60000)) return;
  updChecked = Date.now();
  fetch('https://api.github.com/repos/windevasionpro/go-moto/releases/latest', {
    headers: { Accept: 'application/vnd.github+json' }
  })
    .then(function (r) {
      return r.json();
    })
    .then(function (j) {
      var n = parseInt(String(j.tag_name || '').replace(/\D/g, ''), 10),
        a = (j.assets || []).filter(function (x) {
          return /\.apk$/i.test(x.name);
        })[0];
      if (n && a && n > N.getVersionCode()) {
        UPD = { n: n, url: a.browser_download_url };
        if (force) toast('Nouvelle version trouvée');
        render();
      } else if (force) toast('Tu as déjà la dernière version');
    })
    .catch(function () {
      if (force) toast('Vérification impossible (connexion ?)');
    });
}
var updT = 0;
window.onUpdateProgress = function (p, why) {
  clearTimeout(updT);
  updState =
    p === -2
      ? 'Autorise Go Ride à installer des applis, reviens et réappuie'
      : p === -1
        ? 'Échec du téléchargement, réessaie'
        : p === -3
          ? 'Installation refusée par Android' + (why ? ' (' + why + ')' : '') + '. Utilise le lien de téléchargement.'
          : p === -4
            ? 'Android n\u2019a pas ouvert la confirmation. Utilise le lien de téléchargement.'
            : p >= 100
              ? 'Confirme l\u2019installation dans la fenêtre Android…'
              : 'Téléchargement ' + p + ' %';
  if (p >= 100)
    updT = setTimeout(function () {
      updState = 'Rien ne s\u2019ouvre ? Télécharge-la avec le lien ci-dessous.';
      window._updLink = true;
      render();
    }, 12000);
  if (p <= -3) {
    window._updLink = true;
    render();
  }
  var el = document.getElementById('updp');
  if (el) el.textContent = updState;
};
function updCard() {
  if (!UPD) return '';
  return (
    '<div class="card" style="border-color:var(--acc)"><div class="row"><h2>Nouvelle version disponible</h2><span class="muted">n° ' +
    UPD.n +
    '</span></div><div class="muted" id="updp">' +
    esc(updState || 'Installe-la en un appui, sans rien perdre.') +
    '</div><button class="btn a" data-a="update">Mettre à jour</button>' +
    (window._updLink
      ? '<button class="btn" style="margin-top:8px" data-a="updlink">⬇️ Télécharger avec le lien</button>'
      : '') +
    '</div>'
  );
}
