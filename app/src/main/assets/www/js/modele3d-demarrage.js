/* Go Ride — modele3d-demarrage.js : Modèle 3D personnel (.glb gardé sur le téléphone) puis démarrage de l'appli (premier affichage). */
/* ---------- modèle 3D perso (fichier .glb gardé sur le téléphone) ---------- */
function idb() {
  return new Promise(function (ok, ko) {
    var r = indexedDB.open('gomoto', 1);
    r.onupgradeneeded = function () {
      r.result.createObjectStore('files');
    };
    r.onsuccess = function () {
      ok(r.result);
    };
    r.onerror = ko;
  });
}
function idbPut(k, v) {
  return idb().then(function (db) {
    return new Promise(function (ok, ko) {
      var t = db.transaction('files', 'readwrite');
      t.objectStore('files').put(v, k);
      t.oncomplete = ok;
      t.onerror = ko;
    });
  });
}
function idbGet(k) {
  return idb().then(function (db) {
    return new Promise(function (ok, ko) {
      var q = db.transaction('files').objectStore('files').get(k);
      q.onsuccess = function () {
        ok(q.result);
      };
      q.onerror = ko;
    });
  });
}
var mvLoaded = false,
  mvUrl = null;
function loadMV() {
  if (mvLoaded || (window.customElements && customElements.get('model-viewer'))) return Promise.resolve();
  return new Promise(function (ok, ko) {
    var sc = document.createElement('script');
    sc.type = 'module';
    sc.src = 'vendor/model-viewer.min.js';
    sc.onload = function () {
      mvLoaded = true;
      ok();
    };
    sc.onerror = ko;
    document.head.appendChild(sc);
  });
}
function showModel() {
  var info = function (t) {
    var el = $('#mvinfo');
    if (el) el.textContent = t;
  };
  Promise.all([loadMV(), idbGet('model3d')])
    .then(function (r) {
      var blob = r[1],
        mv = $('#mv');
      if (!mv) return;
      if (!blob) {
        info('Modèle introuvable sur ce téléphone, remets-le');
        return;
      }
      if (!mvUrl) mvUrl = URL.createObjectURL(blob);
      mv.addEventListener(
        'load',
        function () {
          info('Fais glisser pour la tourner · pince pour zoomer');
          try {
            if (S.bike.model3dTint && mv.model)
              mv.model.materials.forEach(function (m) {
                var c = m.pbrMetallicRoughness.baseColorFactor,
                  lum = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
                if (m.pbrMetallicRoughness.metallicFactor < 0.5 && lum > 0.05) {
                  var h = S.bike.couleur.replace('#', '');
                  m.pbrMetallicRoughness.setBaseColorFactor([
                    parseInt(h.slice(0, 2), 16) / 255,
                    parseInt(h.slice(2, 4), 16) / 255,
                    parseInt(h.slice(4, 6), 16) / 255,
                    1
                  ]);
                }
              });
          } catch (e) {}
        },
        { once: true }
      );
      mv.addEventListener(
        'error',
        function () {
          info('❌ Ce fichier 3D ne s\u2019ouvre pas. Prends un .glb');
        },
        { once: true }
      );
      mv.src = mvUrl;
    })
    .catch(function () {
      info('❌ Il faut Internet la première fois pour afficher le modèle');
    });
}
/* compresse les textures d'un .glb (redimension + JPEG) pour passer sous la limite */
function compressGLB(buf, maxSide) {
  var dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0x46546c67) return Promise.reject(new Error('pas un glb'));
  var jl = dv.getUint32(12, true),
    json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jl)));
  var binOff = 20 + jl + 8,
    binLen = dv.getUint32(20 + jl, true),
    bin = new Uint8Array(buf, binOff, binLen);
  var views = json.bufferViews || [],
    repl = {};
  var jobs = (json.images || []).map(function (im) {
    if (im.bufferView == null) return Promise.resolve();
    var v = views[im.bufferView],
      bytes = bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength);
    return createImageBitmap(new Blob([bytes], { type: im.mimeType || 'image/png' }))
      .then(function (bmp) {
        var k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height)),
          c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(bmp.width * k));
        c.height = Math.max(1, Math.round(bmp.height * k));
        var g = c.getContext('2d');
        g.drawImage(bmp, 0, 0, c.width, c.height);
        var alpha = false;
        if (im.mimeType === 'image/png') {
          var d = g.getImageData(0, 0, c.width, c.height).data;
          for (var i = 3; i < d.length; i += 64)
            if (d[i] < 250) {
              alpha = true;
              break;
            }
        }
        var type = alpha ? 'image/png' : 'image/jpeg';
        return new Promise(function (ok) {
          c.toBlob(ok, type, 0.82);
        })
          .then(function (b) {
            return b.arrayBuffer();
          })
          .then(function (ab) {
            if (ab.byteLength < v.byteLength) {
              repl[im.bufferView] = new Uint8Array(ab);
              im.mimeType = type;
            }
          });
      })
      .catch(function () {});
  });
  return Promise.all(jobs).then(function () {
    var parts = [],
      off = 0;
    views.forEach(function (v, i) {
      if ((v.buffer || 0) !== 0) return;
      var data = repl[i] || bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength),
        pad = (4 - (off % 4)) % 4;
      if (pad) {
        parts.push(new Uint8Array(pad));
        off += pad;
      }
      v.byteOffset = off;
      v.byteLength = data.byteLength;
      parts.push(data);
      off += data.byteLength;
    });
    var pad = (4 - (off % 4)) % 4;
    if (pad) {
      parts.push(new Uint8Array(pad));
      off += pad;
    }
    json.buffers[0].byteLength = off;
    var js = new TextEncoder().encode(JSON.stringify(json)),
      jp = (4 - (js.length % 4)) % 4,
      jsonLen = js.length + jp;
    var head = new ArrayBuffer(20),
      hd = new DataView(head);
    hd.setUint32(0, 0x46546c67, true);
    hd.setUint32(4, 2, true);
    hd.setUint32(8, 20 + jsonLen + 8 + off, true);
    hd.setUint32(12, jsonLen, true);
    hd.setUint32(16, 0x4e4f534a, true);
    var bh = new ArrayBuffer(8),
      bd = new DataView(bh);
    bd.setUint32(0, off, true);
    bd.setUint32(4, 0x004e4942, true);
    var jpad = new Uint8Array(jp);
    jpad.fill(32);
    return new Blob([head, js, jpad, bh].concat(parts), { type: 'model/gltf-binary' });
  });
}
var MAX3D = 60 * 1024 * 1024;
window.impModel = function (inp) {
  var f = inp.files && inp.files[0];
  window.picking = false;
  if (!f) return;
  if (!/\.glb$/i.test(f.name)) return toast('❌ Il faut un fichier .glb');
  var store = function (blob) {
    return idbPut('model3d', blob).then(function () {
      if (mvUrl) {
        URL.revokeObjectURL(mvUrl);
        mvUrl = null;
      }
      S.bike.model3d = f.name;
      save();
      render();
      toast('✅ Modèle 3D installé · ' + Math.round(blob.size / 1048576) + ' Mo');
    });
  };
  var p;
  if (f.size <= MAX3D) {
    toast('Import du modèle…');
    p = store(f);
  } else {
    toast('Fichier de ' + Math.round(f.size / 1048576) + ' Mo : compression…');
    p = f
      .arrayBuffer()
      .then(function (buf) {
        return compressGLB(buf, 2048).then(function (b) {
          return b.size <= MAX3D
            ? b
            : compressGLB(buf, 1024).then(function (b2) {
                return b2.size <= MAX3D ? b2 : compressGLB(buf, 512);
              });
        });
      })
      .then(function (b) {
        if (b.size > MAX3D) {
          toast(
            '❌ Toujours ' +
              Math.round(b.size / 1048576) +
              ' Mo : la forme est trop détaillée, prends une version plus légère'
          );
          return;
        }
        return store(b);
      });
  }
  p.catch(function () {
    toast('❌ Impossible de lire ou compresser ce fichier');
  });
};
window.impFile = function (inp) {
  var f = inp.files && inp.files[0];
  if (!f) return;
  window.picking = false;
  toast('Lecture du fichier…');
  f.text()
    .then(function (x) {
      try {
        var acc = S.account,
          data = JSON.parse(x),
          n = (data.entretien || []).length;
        if (data.partial) {
          delete data.partial;
          data = resolveRel(data);
          Object.keys(data).forEach(function (k) {
            if (Array.isArray(data[k]) || typeof data[k] !== 'object' || !S[k]) S[k] = data[k];
            else merge(S[k], data[k]);
          });
          if (S.entretien) S.entretien.forEach(normEnt);
        } else {
          S = merge(clone(DEF), data);
          if (!S.account) S.account = acc;
        }
        save();
        setAccent();
        go('moto');
        setTimeout(function () {
          toast('✅ Données importées' + (n ? ' · ' + n + ' entretiens' : ''));
        }, 50);
      } catch (_) {
        toast('❌ Ce fichier n\u2019est pas un fichier Go Ride');
      }
    })
    .catch(function () {
      toast('❌ Impossible de lire le fichier');
    });
};
function resolveRel(data) {
  var km = data.bike && data.bike.km != null ? +data.bike.km : +S.bike.km || 0;
  (data.entretien || []).forEach(function (e) {
    if (e.inKm != null) {
      e.due = km + e.inKm;
      delete e.inKm;
    }
    if (e.inDays != null) {
      e.due = addDays(e.inDays);
      delete e.inDays;
    }
  });
  return data;
}
function photo(f) {
  var img = new Image();
  img.onload = function () {
    var k = Math.min(1, 640 / Math.max(img.width, img.height)),
      c = document.createElement('canvas');
    c.width = img.width * k;
    c.height = img.height * k;
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    S.parking = merge(S.parking || { lat: null, lon: null, time: new Date().toISOString() }, {
      photo: c.toDataURL('image/jpeg', 0.6)
    });
    save();
    render();
    URL.revokeObjectURL(img.src);
  };
  img.src = URL.createObjectURL(f);
}
document.addEventListener('visibilitychange', function () {
  if (!document.hidden && !window.picking && view !== 'auth' && view !== 'onb') render();
});

/* Adresse ou point reçu d'une autre appli (Maps, SMS, contacts…) → destination sur la carte */
function takeGeo() {
  var raw = N && N.consumePendingGeo && N.consumePendingGeo();
  if (!raw) return false;
  var g;
  try {
    g = JSON.parse(raw);
  } catch (e) {
    return false;
  }
  if (view === 'auth' || view === 'onb') return false;
  if (S.current) {
    toast('Trajet déjà en cours');
    return false;
  }
  var apply = function (lat, lon, label) {
    S.addr.other = { label: label || 'Point reçu', lat: lat, lon: lon };
    window._destFresh = true;
    if (window.MapState) {
      MapState.route = null;
      MapState.st = null;
      MapState.results = null;
    }
    save();
    window.picking = false;
    go('carte');
    toast('📍 Destination reçue');
  };
  if (g.lat != null) {
    apply(g.lat, g.lon, g.label);
    return true;
  }
  if (g.q) {
    toast('Recherche de l’adresse…');
    geocode(g.q)
      .then(function (p) {
        if (p) return apply(p.lat, p.lon, g.q);
        return fetch('https://photon.komoot.io/api/?lang=fr&limit=1&q=' + encodeURIComponent(g.q))
          .then(function (r) {
            return r.json();
          })
          .then(function (j) {
            var f = j && j.features && j.features[0];
            if (!f) return toast('Adresse introuvable');
            apply(f.geometry.coordinates[1], f.geometry.coordinates[0], g.q);
          });
      })
      .catch(function () {
        toast('Adresse introuvable');
      });
    return true;
  }
  return false;
}
window.onNativeResume = function () {
  try {
    checkUpdate(false);
  } catch (e) {}
  if (S.theme === 'auto') setAccent();
  if (takeGeo()) return;
  if (window._wazeAfterSms) {
    var wd = window._wazeAfterSms;
    window._wazeAfterSms = null;
    setTimeout(function () {
      openWaze(wd);
    }, 400);
  }
  syncBubble();
  checkLoc();
  setTimeout(function () {
    var o = document.getElementById('permsheet');
    if (o && o._draw) o._draw();
  }, 1200);
  var pd = N && N.consumePendingDo && N.consumePendingDo();
  if (pd === 'waze') {
    ACT.waze();
    return;
  }
  if (pd === 'arrivee') {
    if (S.current) return endTrip(false);
    return toast('Aucun trajet en cours');
  }
  if (pd === 'alerte') {
    if (confirm('Envoyer l\u2019alerte à tes proches ?')) ACT.alerte();
  }
  if (N && N.consumeArrived) N.consumeArrived();
  if (S.current && view !== 'carte' && view !== 'auth' && view !== 'onb' && !window.picking) {
    view = 'carte';
  }
  if (!window.picking && view !== 'auth' && view !== 'onb') render();
  setTimeout(function () {
    window.picking = false;
  }, 3000);
};

__mark('avant thème');
setAccent();
__mark('thème ok');
view = S.mode === 'user' ? (S.onboarded ? 'home' : 'onb') : S.mode === 'guest' ? 'home' : 'auth';
(function () {
  var sp = document.getElementById('splash');
  if (sp) {
    sp.innerHTML = logoSvg(120) + wordmark(30);
  }
  __mark('premier affichage');
  try {
    render();
  } catch (e) {
    __mark('erreur affichage : ' + e.message);
  }
  __mark('affiché');
  setTimeout(function () {
    if (sp) {
      sp.classList.add('out');
      setTimeout(function () {
        sp.remove();
      }, 600);
    }
    fadeNext = true;
    try {
      render();
    } catch (e) {
      view = 'home';
      render();
    }
    setTimeout(takeGeo, 300);
  }, 1100);
})();
