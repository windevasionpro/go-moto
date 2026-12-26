/* Go Ride — petit moteur 3D maison (canvas 2D), moto générique construite en volumes simples */
(function () {
  function hex(c) {
    c = c.replace('#', '');
    return [parseInt(c.slice(0, 2), 16), parseInt(c.slice(2, 4), 16), parseInt(c.slice(4, 6), 16)];
  }
  function sub(a, b) {
    return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  }
  function cross(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  }
  function norm(a) {
    var l = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  }
  function dot(a, b) {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  }

  function boxFaces(c, s, col) {
    var x = s[0] / 2,
      y = s[1] / 2,
      z = s[2] / 2,
      v = [];
    for (var i = 0; i < 8; i++) v.push([c[0] + (i & 1 ? x : -x), c[1] + (i & 2 ? y : -y), c[2] + (i & 4 ? z : -z)]);
    return quads(v, col);
  }
  function quads(v, col) {
    var F = [
      [0, 1, 3, 2],
      [4, 6, 7, 5],
      [0, 4, 5, 1],
      [2, 3, 7, 6],
      [0, 2, 6, 4],
      [1, 5, 7, 3]
    ];
    return F.map(function (f) {
      return {
        p: f.map(function (i) {
          return v[i];
        }),
        col: col
      };
    });
  }
  function beam(a, b, t, col) {
    var d = norm(sub(b, a)),
      up = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    var u = norm(cross(d, up)),
      w = norm(cross(d, u)),
      h = t / 2,
      v = [];
    for (var i = 0; i < 8; i++) {
      var base = i & 1 ? b : a,
        su = i & 2 ? h : -h,
        sw = i & 4 ? h : -h;
      v.push([base[0] + u[0] * su + w[0] * sw, base[1] + u[1] * su + w[1] * sw, base[2] + u[2] * su + w[2] * sw]);
    }
    return quads(v, col);
  }
  function wheel(cx, cy, r, w, tyre, rim) {
    var out = [],
      n = 24,
      i,
      a0,
      a1;
    function ring(R, W, col) {
      var z = W / 2;
      for (i = 0; i < n; i++) {
        a0 = (i / n) * Math.PI * 2;
        a1 = ((i + 1) / n) * Math.PI * 2;
        var p0 = [cx + Math.cos(a0) * R, cy + Math.sin(a0) * R],
          p1 = [cx + Math.cos(a1) * R, cy + Math.sin(a1) * R];
        out.push({
          p: [
            [p0[0], p0[1], -z],
            [p1[0], p1[1], -z],
            [p1[0], p1[1], z],
            [p0[0], p0[1], z]
          ],
          col: col
        });
      }
      [-z, z].forEach(function (zz) {
        var pts = [];
        for (i = 0; i < n; i++) {
          a0 = (i / n) * Math.PI * 2;
          pts.push([cx + Math.cos(a0) * R, cy + Math.sin(a0) * R, zz]);
        }
        out.push({ p: pts, col: col });
      });
    }
    ring(r, w, tyre);
    ring(r * 0.6, w + 0.02, rim);
    return out;
  }

  function ellip(c, r, col, nu, nv) {
    nu = nu || 14;
    nv = nv || 8;
    var out = [],
      i,
      j;
    function pt(u, v) {
      var th = (u / nu) * Math.PI * 2,
        ph = (v / nv) * Math.PI - Math.PI / 2;
      return [
        c[0] + r[0] * Math.cos(ph) * Math.cos(th),
        c[1] + r[1] * Math.sin(ph),
        c[2] + r[2] * Math.cos(ph) * Math.sin(th)
      ];
    }
    for (i = 0; i < nu; i++)
      for (j = 0; j < nv; j++) out.push({ p: [pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1)], col: col });
    return out;
  }
  function build(type, color) {
    var C = hex(color),
      dark = hex('#232427'),
      metal = hex('#7d828a'),
      black = hex('#151515'),
      eng = hex('#4d5157'),
      glass = hex('#5f7f8f'),
      light = hex('#f2f2ea');
    var f = [],
      R = 0.33,
      hs = {};
    function add(a) {
      f = f.concat(a);
    }
    if (type === 'scooter') {
      R = 0.24;
      add(wheel(-0.6, R, R, 0.13, black, metal));
      add(wheel(0.62, R, R, 0.12, black, metal));
      add(boxFaces([-0.3, 0.55, 0], [0.8, 0.38, 0.36], C));
      add(boxFaces([0.12, 0.3, 0], [0.55, 0.06, 0.34], dark));
      add(boxFaces([0.5, 0.68, 0], [0.12, 0.72, 0.42], C));
      add(boxFaces([-0.32, 0.8, 0], [0.62, 0.1, 0.3], dark));
      add(beam([0.62, R, 0], [0.5, 1.08, 0], 0.07, metal));
      add(beam([0.5, 1.1, -0.3], [0.5, 1.1, 0.3], 0.045, dark));
      add(boxFaces([0.58, 0.98, 0], [0.08, 0.12, 0.22], light));
      add(boxFaces([0.62, 0.52, 0], [0.26, 0.04, 0.16], C));
      add(beam([-0.35, 0.3, -0.18], [-0.85, 0.38, -0.2], 0.08, metal));
      hs = {
        tires: [
          [0.62, R, 0.1],
          [-0.6, R, 0.1]
        ],
        oil: [[-0.4, 0.38, 0.2]],
        fuel: [[-0.2, 0.8, 0.16]],
        chain: [[-0.5, 0.3, 0.12]]
      };
      return { faces: f, hs: hs };
    }
    var seatY = 0.8,
      tankY = 0.84,
      barY = 1.04,
      forkTop = [0.5, 1.0, 0];
    if (type === 'trail') {
      R = 0.37;
      seatY = 0.92;
      tankY = 0.94;
      barY = 1.14;
      forkTop = [0.5, 1.1, 0];
    }
    if (type === 'custom') {
      seatY = 0.66;
      tankY = 0.8;
      barY = 1.06;
      forkTop = [0.62, 0.98, 0];
    }
    if (type === 'sportive') {
      seatY = 0.88;
      barY = 0.92;
    }
    var front = type === 'custom' ? 0.86 : 0.72,
      chrome = hex('#c9ccd1');
    add(wheel(-0.72, R, R, 0.15, black, metal));
    add(wheel(front, R, R, 0.12, black, metal));
    add(wheel(front, R, R * 0.42, 0.2, chrome, chrome));
    add(boxFaces([-0.05, 0.42, 0], [0.42, 0.3, 0.28], eng));
    add(boxFaces([-0.05, 0.6, 0], [0.34, 0.1, 0.3], metal));
    add(boxFaces([0.22, 0.48, 0], [0.06, 0.26, 0.3], dark));
    add(beam([-0.72, R, 0.12], [-0.14, 0.4, 0.12], 0.06, dark));
    add(beam([-0.72, R, -0.12], [-0.14, 0.4, -0.12], 0.06, dark));
    add(beam([-0.66, R + 0.05, 0.14], [-0.5, seatY - 0.04, 0.14], 0.05, chrome));
    add(beam([-0.66, R + 0.05, -0.14], [-0.5, seatY - 0.04, -0.14], 0.05, chrome));
    add(beam([-0.16, 0.62, 0.1], [0.46, forkTop[1] - 0.08, 0.05], 0.05, dark));
    add(beam([-0.16, 0.62, -0.1], [0.46, forkTop[1] - 0.08, -0.05], 0.05, dark));
    add(beam([-0.5, seatY - 0.04, 0], [-0.16, 0.66, 0], 0.06, dark));
    add(ellip([0.16, tankY, 0], [0.3, 0.13, 0.18], C, 16, 8));
    add(ellip([-0.34, seatY + 0.02, 0], [0.3, 0.06, 0.15], dark, 14, 6));
    add(ellip([-0.7, seatY + 0.06, 0], [0.18, 0.06, 0.11], C, 12, 6));
    add(beam([front, R, 0.08], [forkTop[0], forkTop[1], 0.08], 0.055, chrome));
    add(beam([front, R, -0.08], [forkTop[0], forkTop[1], -0.08], 0.055, chrome));
    add(beam([forkTop[0] - 0.02, barY, -0.34], [forkTop[0] - 0.02, barY, 0.34], 0.035, dark));
    add(beam([forkTop[0] - 0.04, barY, 0.26], [forkTop[0] - 0.08, barY + 0.2, 0.32], 0.02, chrome));
    add(beam([forkTop[0] - 0.04, barY, -0.26], [forkTop[0] - 0.08, barY + 0.2, -0.32], 0.02, chrome));
    add(ellip([forkTop[0] - 0.08, barY + 0.22, 0.33], [0.03, 0.04, 0.05], dark, 8, 4));
    add(ellip([forkTop[0] - 0.08, barY + 0.22, -0.33], [0.03, 0.04, 0.05], dark, 8, 4));
    add(beam([0.12, 0.34, -0.12], [-0.4, 0.36, -0.18], 0.06, chrome));
    add(ellip([-0.62, 0.46, -0.2], [0.24, 0.07, 0.07], chrome, 12, 6));
    add(ellip([front, R + 0.36, 0], [0.18, 0.025, 0.08], C, 10, 4));
    if (type === 'sportive') {
      add(ellip([0.46, 0.76, 0], [0.22, 0.24, 0.19], C, 14, 8));
      add(boxFaces([0.56, 1.0, 0], [0.1, 0.12, 0.2], glass));
      add(ellip([0.66, 0.8, 0], [0.03, 0.05, 0.1], light, 8, 4));
    } else if (type === 'trail') {
      add(ellip([0.62, 1.0, 0], [0.06, 0.09, 0.1], light, 10, 6));
      add(boxFaces([0.56, 1.18, 0], [0.05, 0.22, 0.26], glass));
    } else {
      add(ellip([0.6, 0.93, 0], [0.07, 0.09, 0.09], chrome, 12, 6));
      add(ellip([0.66, 0.93, 0], [0.02, 0.075, 0.075], light, 10, 6));
    }
    hs = {
      tires: [
        [front, R, 0.1],
        [-0.72, R, 0.1]
      ],
      chain: [[-0.42, 0.37, 0.17]],
      oil: [[-0.05, 0.4, 0.16]],
      fuel: [[0.16, tankY + 0.14, 0]]
    };
    return { faces: f, hs: hs };
  }

  var STC = { ok: '#2BD47D', mid: '#FFC21A', bad: '#FF4D4D' };

  function create(canvas, opt) {
    var ctx = canvas.getContext('2d'),
      yaw = -0.6,
      pitch = 0.18,
      model,
      status = opt.status || {},
      raf = 0,
      last = 0,
      drag = null,
      idle = 0,
      alive = true;
    function rebuild() {
      model = build(opt.type || 'roadster', opt.color || '#FF7A1A');
    }
    rebuild();
    function size() {
      var r = canvas.getBoundingClientRect(),
        d = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, r.width * d);
      canvas.height = Math.max(1, r.height * d);
      ctx.setTransform(d, 0, 0, d, 0, 0);
      return r;
    }
    var rect = size();
    function tr(p) {
      var x = p[0],
        y = p[1] - 0.55,
        z = p[2];
      var cy = Math.cos(yaw),
        sy = Math.sin(yaw);
      var x1 = x * cy + z * sy,
        z1 = -x * sy + z * cy;
      var cp = Math.cos(pitch),
        sp = Math.sin(pitch);
      var y2 = y * cp - z1 * sp,
        z2 = y * sp + z1 * cp;
      return [x1, y2, z2];
    }
    var L = norm([0.4, 0.8, 0.7]),
      D = 3.4;
    function draw() {
      var W = rect.width,
        H = rect.height,
        f = Math.min(W, H * 1.4) * 1.3,
        cx = W / 2,
        cyy = H * 0.52;
      ctx.clearRect(0, 0, W, H);
      var sh = tr([0, 0, 0]);
      ctx.fillStyle = 'rgba(0,0,0,.35)';
      ctx.beginPath();
      ctx.ellipse(cx, cyy - (sh[1] * f) / (D - sh[2]) + 4, f * 0.42, f * 0.07, 0, 0, Math.PI * 2);
      ctx.fill();
      var list = model.faces.map(function (fc) {
        var q = fc.p.map(tr),
          z = 0;
        for (var i = 0; i < q.length; i++) z += q[i][2];
        var n = norm(cross(sub(q[1], q[0]), sub(q[2], q[0])));
        if (n[2] < 0) n = [-n[0], -n[1], -n[2]];
        var s = 0.32 + 0.68 * Math.max(0, dot(n, L));
        return {
          q: q,
          z: z / q.length,
          c:
            'rgb(' + Math.round(fc.col[0] * s) + ',' + Math.round(fc.col[1] * s) + ',' + Math.round(fc.col[2] * s) + ')'
        };
      });
      list.sort(function (a, b) {
        return a.z - b.z;
      });
      list.forEach(function (o) {
        ctx.beginPath();
        o.q.forEach(function (p, i) {
          var k = f / (D - p[2]),
            X = cx + p[0] * k,
            Y = cyy - p[1] * k;
          if (i) ctx.lineTo(X, Y);
          else ctx.moveTo(X, Y);
        });
        ctx.closePath();
        ctx.fillStyle = o.c;
        ctx.fill();
        ctx.strokeStyle = o.c;
        ctx.lineWidth = 0.6;
        ctx.stroke();
      });
      Object.keys(model.hs).forEach(function (k) {
        var st = status[k];
        if (!st) return;
        model.hs[k].forEach(function (p) {
          var q = tr(p),
            kk = f / (D - q[2]),
            X = cx + q[0] * kk,
            Y = cyy - q[1] * kk;
          ctx.beginPath();
          ctx.arc(X, Y, 9, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(0,0,0,.45)';
          ctx.fill();
          ctx.beginPath();
          ctx.arc(X, Y, 6, 0, Math.PI * 2);
          ctx.fillStyle = STC[st] || '#888';
          ctx.fill();
        });
      });
    }
    function loop(t) {
      if (!alive) return;
      var dt = last ? Math.min(50, t - last) : 16;
      last = t;
      if (!drag && t - idle > 1800) yaw += dt * 0.0005;
      draw();
      raf = requestAnimationFrame(loop);
    }
    raf = requestAnimationFrame(loop);
    canvas.addEventListener('pointerdown', function (e) {
      drag = [e.clientX, e.clientY];
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!drag) return;
      yaw += (e.clientX - drag[0]) * 0.012;
      pitch = Math.max(-0.15, Math.min(0.75, pitch + (e.clientY - drag[1]) * 0.006));
      drag = [e.clientX, e.clientY];
    });
    function up() {
      drag = null;
      idle = performance.now();
    }
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    window.addEventListener('resize', function () {
      rect = size();
    });
    return {
      setColor: function (c) {
        opt.color = c;
        rebuild();
      },
      setType: function (t) {
        opt.type = t;
        rebuild();
      },
      setStatus: function (s) {
        status = s;
      },
      destroy: function () {
        alive = false;
        cancelAnimationFrame(raf);
      }
    };
  }
  window.Moto3D = { create: create };
})();
