/* Go Ride — connexion.js : Écran de connexion / création de compte (le compte en ligne est géré dans social.js). */
/* ---------- connexion ---------- */
var authMode = 'choice';
function authV() {
  if (authMode === 'choice') {
    return (
      '<div class="hero">' +
      logoSvg(132) +
      '<h1>' +
      wordmark(36) +
      '</h1><div class="muted" style="font-size:15px">Moto, voiture, van : ta route, tes proches rassurés.</div></div>' +
      '<div class="stack"><button class="btn a big2" data-auth="login">Se connecter</button><button class="btn big2" data-auth="signup">Créer un compte</button></div>' +
      '<button class="link" style="text-align:center" data-a="guest">Continuer sans compte</button>' +
      '<div class="muted" style="text-align:center">Sans compte : Waze, musique et Gemini seulement.</div>'
    );
  }
  var login = authMode === 'login';
  return (
    '<button class="link" data-auth="choice">‹ Retour</button><div class="hero" style="margin:8px 0">' +
    logoSvg(84) +
    '<h1>' +
    (login ? 'Connexion' : 'Créer ton compte') +
    '</h1></div>' +
    (login && !S.account
      ? '<div class="card warn">Aucun compte sur ce téléphone pour l’instant. Crée-en un.</div>'
      : '') +
    (!login && S.account
      ? '<div class="card warn">Un compte existe déjà sur ce téléphone. En créer un nouveau effacera l’ancien.</div>'
      : '') +
    '<form id="authf" class="card" autocomplete="on" method="post" action="#">' +
    '<label>Adresse email<input id="em" name="email" type="email" inputmode="email" autocomplete="username" required value="' +
    esc(login && S.account ? S.account.email : '') +
    '"></label>' +
    '<label>Mot de passe<input id="pw" name="password" type="password" autocomplete="' +
    (login ? 'current-password' : 'new-password') +
    '" required minlength="6"></label>' +
    (login
      ? ''
      : '<label>Confirme le mot de passe<input id="pw2" name="password2" type="password" autocomplete="new-password" required minlength="6"></label><div class="muted">Touche le champ mot de passe : Google peut te proposer un mot de passe sécurisé et l\u2019enregistrer dans ton gestionnaire.</div>') +
    (authErr ? '<div class="bad" style="font-size:14px">' + esc(authErr) + '</div>' : '') +
    '<button type="submit" class="btn a big2">' +
    (login ? 'Se connecter' : 'Créer mon compte') +
    '</button></form>' +
    (login
      ? '<button class="link" style="text-align:center" data-a="forgot">Mot de passe oublié ?</button><button class="link" style="text-align:center" data-auth="signup">Pas encore de compte ? Crée-le</button>'
      : '') +
    '<div class="muted" style="text-align:center">Ton compte et tes infos restent sur ce téléphone.</div>'
  );
}
