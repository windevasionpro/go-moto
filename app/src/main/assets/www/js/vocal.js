/* Go Ride — vocal.js : Commandes vocales (micro et haut-parleur du casque). Module conservé mais plus relié à un bouton. */
/* ---------- commandes vocales (micro et haut-parleur du casque) ---------- */
var Voice = (function () {
  var onText = null,
    onSpoken = null;
  window.onNativeVoice = function (t) {
    var f = onText;
    onText = null;
    if (f) f(String(t || '').toLowerCase());
  };
  window.onNativeSpoken = function () {
    var f = onSpoken;
    onSpoken = null;
    if (f) setTimeout(f, 250);
  };
  function say(t, then) {
    if (N && N.speak) {
      onSpoken = then || null;
      N.speak(t);
    } else {
      toast(t);
      if (then) setTimeout(then, 1500);
    }
  }
  function listen(prompt, cb) {
    if (!N || !N.listen) return toast('Commande vocale indisponible ici');
    onText = cb;
    N.listen(prompt);
  }
  function ask(q, cb) {
    say(q, function () {
      listen(q, cb);
    });
  }
  function yes(t) {
    return /\b(oui|ouais|ouai|yes|vas-y|vas y|go|ok|okay|d'accord|carrément|bien sûr|volontiers)\b/.test(t);
  }
  function fuelOf(t) {
    if (/gazole|gasoil|diesel/.test(t)) return 'gazole';
    if (/e ?10|é ?10/.test(t)) return 'e10';
    if (/98/.test(t)) return 'sp98';
    if (/95/.test(t)) return 'sp95';
    return null;
  }
  function euros(p) {
    var e = Math.floor(p),
      c = Math.round((p - e) * 100);
    return e + ' euro ' + (c < 10 ? '0' + c : c);
  }
  function km2(d) {
    return d < 1
      ? Math.round(d * 1000) + ' mètres'
      : (Math.round(d * 10) / 10).toString().replace('.', ',') + ' kilomètres';
  }
  var FN = { sp98: 'SP 98', e10: 'E 10', sp95: 'SP 95', gazole: 'gazole' };
  function goTrip(dest) {
    ask('Je préviens tes proches par SMS ?', function (t) {
      var sms = yes(t);
      say(sms ? 'C’est parti, je préviens tes proches.' : 'C’est parti, sans SMS.', function () {
        startTrip(dest, true, sms);
      });
    });
  }
  function station(fuel) {
    say('Je cherche la station la moins chère en ' + FN[fuel] + '.');
    geo().then(function (p) {
      if (!p || !window.cheapestNear) return say('Je n’ai pas ta position. Active le GPS.');
      cheapestNear(p.lat, p.lon, fuel).then(function (x) {
        if (!x) return say('Je n’ai pas trouvé de station en ' + FN[fuel] + ' à moins de 10 kilomètres.');
        S.fuelType = fuel;
        S.addr.other = { label: x.name + ', ' + x.city, lat: x.lat, lon: x.lon };
        window._destFresh = true;
        if (window.MapState) {
          MapState.route = null;
          MapState.st = null;
        }
        save();
        go('carte');
        ask(
          'Station la moins chère en ' +
            FN[fuel] +
            ' : ' +
            x.name +
            ' à ' +
            x.city +
            ', à ' +
            km2(x.dist) +
            ', ' +
            euros(x.price) +
            '. On y va ?',
          function (t) {
            if (yes(t)) goTrip('other');
            else say('D’accord, je te la laisse sur la carte.');
          }
        );
      });
    });
  }
  function handle(t) {
    if (!t) return say('Je n’ai rien entendu.');
    if (/station|essence|carburant|plein|moins ch/.test(t)) {
      var f = fuelOf(t);
      if (f) return station(f);
      return ask('Quel carburant ? SP 98, E 10, SP 95 ou gazole ?', function (a) {
        var f2 = fuelOf(a);
        if (!f2) return say('Je n’ai pas compris le carburant.');
        station(f2);
      });
    }
    if (/maison|chez moi|rentr|retour/.test(t)) {
      if (!S.addr.home || S.addr.home.lat == null) return say('Ton adresse de maison n’est pas enregistrée.');
      return goTrip('home');
    }
    if (/travail|boulot|bureau/.test(t)) {
      if (!S.addr.work || S.addr.work.lat == null) return say('Ton adresse de travail n’est pas enregistrée.');
      return goTrip('work');
    }
    if (/arriv|termin|fini|stop/.test(t)) {
      if (!S.current) return say('Aucun trajet en cours.');
      endTrip(false);
      return say('Trajet terminé. À bientôt !');
    }
    if (/combien|reste|temps|quelle heure/.test(t)) {
      var c = S.current;
      if (!c || !c.eta) return say('Aucun trajet en cours.');
      var m = Math.max(0, Math.round((c.eta - Date.now()) / 60000));
      return say(
        'Il reste environ ' + m + ' minutes. Arrivée vers ' + fmtT(new Date(c.eta)).replace(':', ' heures ') + '.'
      );
    }
    var mo = t.match(/où (?:est|sont|en est) (\w+)/);
    if (mo && window.Social && Social.friendLive) {
      var r = Social.friendLive(mo[1]);
      return say(r || 'Je ne vois pas ' + mo[1] + ' sur la route.');
    }
    say('Je n’ai pas compris. Tu peux dire : station la moins chère, retour maison, ou j’ai fini.');
  }
  return {
    start: function () {
      listen('Ta demande ? (station la moins chère, retour maison…)', handle);
    }
  };
})();
