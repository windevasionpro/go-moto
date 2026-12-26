/* Go Ride — moto 3D réaliste en WebGL (formes lisses, chrome, peinture vernie).
   Modèle générique, sans marque ni logo. Repli sur le moteur 2D si WebGL est absent. */
(function () {
  var old = window.Moto3D;
  var TAU = Math.PI * 2;

  /* ---------- petits outils vecteurs ---------- */
  function add(a, b) {
    return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  }
  function sub(a, b) {
    return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  }
  function mul(a, s) {
    return [a[0] * s, a[1] * s, a[2] * s];
  }
  function dot(a, b) {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  }
  function cross(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  }
  function len(a) {
    return Math.hypot(a[0], a[1], a[2]);
  }
  function nrm(a) {
    var l = len(a) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  }
  function lerp(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  }
  function spow(x, e) {
    return (x < 0 ? -1 : 1) * Math.pow(Math.abs(x), e);
  }
  function hex(c) {
    c = (c || '#888888').replace('#', '');
    return [parseInt(c.slice(0, 2), 16) / 255, parseInt(c.slice(2, 4), 16) / 255, parseInt(c.slice(4, 6), 16) / 255];
  }

  /* ---------- constructeur de maillage ---------- */
  function Mesh() {
    this.P = [];
    this.N = [];
    this.C = [];
    this.M = [];
  }
  Mesh.prototype.tri = function (a, b, c, na, nb, nc, mt) {
    var P = this.P,
      N = this.N,
      C = this.C,
      M = this.M;
    [
      [a, na],
      [b, nb],
      [c, nc]
    ].forEach(function (x) {
      P.push(x[0][0], x[0][1], x[0][2]);
      N.push(x[1][0], x[1][1], x[1][2]);
      C.push(mt.c[0], mt.c[1], mt.c[2]);
      M.push(mt.s, mt.r, mt.m);
    });
  };
  // grille paramétrique : u fermé (anneau), v ouvert
  Mesh.prototype.grid = function (nu, nv, fn, mt, center) {
    var G = [],
      i,
      j,
      all = [0, 0, 0],
      cnt = 0;
    for (j = 0; j <= nv; j++) {
      var row = [];
      for (i = 0; i < nu; i++) {
        var p = fn(i / nu, j / nv);
        row.push(p);
        all = add(all, p);
        cnt++;
      }
      G.push(row);
    }
    all = mul(all, 1 / cnt);
    var NG = [];
    for (j = 0; j <= nv; j++) {
      var nr = [],
        rc = [0, 0, 0];
      for (i = 0; i < nu; i++) rc = add(rc, G[j][i]);
      rc = mul(rc, 1 / nu);
      for (i = 0; i < nu; i++) {
        var du = sub(G[j][(i + 1) % nu], G[j][(i - 1 + nu) % nu]);
        var dv = sub(G[Math.min(nv, j + 1)][i], G[Math.max(0, j - 1)][i]);
        var n = cross(du, dv),
          ref = center ? sub(G[j][i], center) : sub(G[j][i], rc);
        if (len(n) < 1e-9 || len(du) < 1e-7) {
          n = sub(G[j][i], center || all);
          if (j === 0 || j === nv) n = sub(G[j][i], j === 0 ? (G[1] ? avg(G[1]) : all) : avg(G[nv - 1]));
        } else if (dot(n, ref) < 0) n = mul(n, -1);
        nr.push(nrm(n));
      }
      NG.push(nr);
    }
    function avg(r) {
      var s = [0, 0, 0];
      r.forEach(function (p) {
        s = add(s, p);
      });
      return mul(s, 1 / r.length);
    }
    for (j = 0; j < nv; j++)
      for (i = 0; i < nu; i++) {
        var i1 = (i + 1) % nu;
        this.tri(G[j][i], G[j][i1], G[j + 1][i1], NG[j][i], NG[j][i1], NG[j + 1][i1], mt);
        this.tri(G[j][i], G[j + 1][i1], G[j + 1][i], NG[j][i], NG[j + 1][i1], NG[j + 1][i], mt);
      }
    return this;
  };
  // superellipsoïde orientée (boîtes arrondies, sphères, capots)
  Mesh.prototype.sbox = function (c, half, ex, mt, axes, nu, nv) {
    axes = axes || [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1]
    ];
    var e = 2 / (ex || 2);
    return this.grid(
      nu || 20,
      nv || 12,
      function (u, v) {
        var th = u * TAU,
          ph = -Math.PI / 2 + v * Math.PI;
        var cp = spow(Math.cos(ph), e),
          x = half[0] * cp * spow(Math.cos(th), e),
          y = half[1] * spow(Math.sin(ph), e),
          z = half[2] * cp * spow(Math.sin(th), e);
        return add(c, add(mul(axes[0], x), add(mul(axes[1], y), mul(axes[2], z))));
      },
      mt,
      c
    );
  };
  // tube le long d'une courbe (Catmull-Rom), rayon fixe ou fonction de t
  function spline(pts, t) {
    var n = pts.length - 1,
      f = Math.min(n - 1e-6, Math.max(0, t * n)),
      i = Math.floor(f),
      s = f - i;
    var p0 = pts[Math.max(0, i - 1)],
      p1 = pts[i],
      p2 = pts[i + 1],
      p3 = pts[Math.min(n, i + 2)];
    var s2 = s * s,
      s3 = s2 * s;
    return [0, 1, 2].map(function (k) {
      return (
        0.5 *
        (2 * p1[k] +
          (-p0[k] + p2[k]) * s +
          (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * s2 +
          (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * s3)
      );
    });
  }
  Mesh.prototype.tube = function (pts, r, mt, opt) {
    opt = opt || {};
    var nv = opt.seg || Math.max(8, pts.length * 8),
      nu = opt.nu || 12,
      C = [],
      T = [],
      i;
    for (i = 0; i <= nv; i++) C.push(pts.length === 2 ? lerp(pts[0], pts[1], i / nv) : spline(pts, i / nv));
    for (i = 0; i <= nv; i++) T.push(nrm(sub(C[Math.min(nv, i + 1)], C[Math.max(0, i - 1)])));
    var up = Math.abs(T[0][1]) > 0.9 ? [1, 0, 0] : [0, 1, 0],
      Nf = [nrm(cross(cross(T[0], up), T[0]))],
      Bf = [];
    for (i = 1; i <= nv; i++) {
      var n = Nf[i - 1],
        t = T[i];
      n = nrm(sub(n, mul(t, dot(n, t))));
      Nf.push(n);
    }
    for (i = 0; i <= nv; i++) Bf.push(cross(T[i], Nf[i]));
    var rf =
        typeof r === 'function'
          ? r
          : function () {
              return r;
            },
      rz = opt.flat || 1;
    this.grid(
      nu,
      nv,
      function (u, v) {
        var k = Math.round(v * nv),
          a = u * TAU,
          rr = rf(v);
        return add(C[k], add(mul(Nf[k], Math.cos(a) * rr), mul(Bf[k], Math.sin(a) * rr * rz)));
      },
      mt
    );
    if (opt.cap) {
      this.disc(C[0], mul(T[0], -1), 0, rf(0), mt);
      this.disc(C[nv], T[nv], 0, rf(1), mt);
    }
    return this;
  };
  // anneau / disque plat (double face)
  Mesh.prototype.disc = function (c, n, r0, r1, mt, seg) {
    seg = seg || 32;
    n = nrm(n);
    var a = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0],
      u = nrm(cross(n, a)),
      w = cross(n, u);
    for (var i = 0; i < seg; i++) {
      var t0 = (i / seg) * TAU,
        t1 = ((i + 1) / seg) * TAU;
      var o0 = add(c, add(mul(u, Math.cos(t0) * r1), mul(w, Math.sin(t0) * r1))),
        o1 = add(c, add(mul(u, Math.cos(t1) * r1), mul(w, Math.sin(t1) * r1)));
      var i0 = add(c, add(mul(u, Math.cos(t0) * r0), mul(w, Math.sin(t0) * r0))),
        i1 = add(c, add(mul(u, Math.cos(t1) * r0), mul(w, Math.sin(t1) * r0)));
      this.tri(i0, o0, o1, n, n, n, mt);
      this.tri(i0, o1, i1, n, n, n, mt);
    }
    return this;
  };
  // carrosserie lissée : sections superellipse le long de x
  Mesh.prototype.loft = function (secs, mt, opt) {
    opt = opt || {};
    var ex = 2 / (opt.ex || 2.4),
      z0 = opt.z || 0,
      nv = opt.seg || secs.length * 6;
    var S = secs.map(function (s) {
      return [s[0], s[1], s[2], s[3]];
    });
    this.grid(
      opt.nu || 28,
      nv,
      function (u, v) {
        var s = spline(
            S.map(function (q) {
              return [q[0], q[1], 0];
            }),
            v
          ),
          d = spline(
            S.map(function (q) {
              return [q[2], q[3], 0];
            }),
            v
          );
        var th = u * TAU,
          w = Math.max(0, d[0]),
          h = Math.max(0, d[1]);
        return [s[0], s[1] + h * spow(Math.sin(th), ex), z0 + w * spow(Math.cos(th), ex)];
      },
      mt
    );
    return this;
  };
  // tore (pneu, jante) autour de l'axe z, section superellipse
  Mesh.prototype.torus = function (c, R, rr, rz, mt, opt) {
    opt = opt || {};
    var e = 2 / (opt.ex || 2),
      a0 = opt.a0 || 0,
      a1 = opt.a1 == null ? TAU : opt.a1;
    return this.grid(
      opt.nu || 16,
      opt.nv || 64,
      function (u, v) {
        var th = u * TAU,
          ph = a0 + (a1 - a0) * v,
          rad = R + rr * spow(Math.cos(th), e);
        return [c[0] + Math.cos(ph) * rad, c[1] + Math.sin(ph) * rad, c[2] + rz * spow(Math.sin(th), e)];
      },
      mt
    );
  };

  /* ---------- matières ---------- */
  function MAT(c, s, r, m) {
    return { c: typeof c === 'string' ? hex(c) : c, s: s, r: r, m: m };
  }

  /* ---------- roue complète ---------- */
  function wheel(G, x, R, tw, o, front, spokes) {
    var rim = R - 0.095;
    G.torus([x, R, 0], R - 0.048, 0.047, tw, o.tyre, { ex: 3.2, nu: 18, nv: 72 });
    G.torus([x, R, 0], rim, 0.012, tw * 0.82, o.rim, { ex: 5, nu: 12, nv: 64 });
    G.torus([x, R, 0], rim - 0.012, 0.006, tw * 0.6, o.rimDark, { ex: 4, nu: 10, nv: 64 });
    G.tube(
      [
        [x, R, -tw * 1.2],
        [x, R, tw * 1.2]
      ],
      0.045,
      o.hub,
      { cap: true, nu: 20 }
    );
    G.tube(
      [
        [x, R, -tw * 1.5],
        [x, R, tw * 1.5]
      ],
      0.014,
      o.chrome,
      { cap: true }
    );
    var n = spokes || 6,
      i;
    for (i = 0; i < n; i++) {
      var a = (i / n) * TAU + 0.3,
        zz = spokes > 10 ? (i % 2 ? 0.03 : -0.03) : 0,
        a2 = a + (spokes > 10 ? 0.25 : 0.12);
      if (spokes > 10)
        G.tube(
          [
            [x + Math.cos(a) * 0.04, R + Math.sin(a) * 0.04, zz * 1.4],
            [x + Math.cos(a2) * (rim - 0.01), R + Math.sin(a2) * (rim - 0.01), 0]
          ],
          0.0028,
          o.chrome,
          { nu: 5 }
        );
      else
        G.tube(
          [
            [x + Math.cos(a) * 0.045, R + Math.sin(a) * 0.045, 0],
            [x + Math.cos(a + 0.06) * 0.12, R + Math.sin(a + 0.06) * 0.12, 0],
            [x + Math.cos(a2) * (rim - 0.008), R + Math.sin(a2) * (rim - 0.008), 0]
          ],
          function (t) {
            return n <= 3 ? 0.03 - t * 0.012 : 0.016 - t * 0.006;
          },
          o.rim,
          { nu: 10, flat: n <= 3 ? 0.45 : 0.75 }
        );
    }
    // disques de frein
    var sides = front ? [-1, 1] : [1];
    sides.forEach(function (s) {
      var dz = s * (tw + 0.012),
        dr = front ? 0.15 : 0.115;
      G.disc([x, R, dz], [0, 0, 1], dr * 0.62, dr, o.disc, 48);
      G.torus([x, R, dz], dr - 0.002, 0.002, 0.003, o.disc, { nv: 48, nu: 6 });
      G.disc([x, R, dz + s * 0.002], [0, 0, 1], 0.045, dr * 0.62, o.hub, 24);
      // étrier
      var ca = front ? 2.55 : -2.3,
        cp = [x + Math.cos(ca) * (dr - 0.02), R + Math.sin(ca) * (dr - 0.02), dz + s * 0.012];
      G.sbox(cp, [0.045, 0.028, 0.02], 4, o.caliper, [
        [Math.cos(ca + Math.PI / 2), Math.sin(ca + Math.PI / 2), 0],
        [Math.cos(ca), Math.sin(ca), 0],
        [0, 0, 1]
      ]);
    });
  }

  /* ---------- la moto ---------- */
  function build(type, color, status, ps) {
    ps = ps || {};
    var G = new Mesh(),
      paint = ps.mat ? MAT(color, 0.3, 0.7, 0) : MAT(color, 1, 0.1, 0),
      lum = 0.3 * paint.c[0] + 0.59 * paint.c[1] + 0.11 * paint.c[2];
    var o = {
      paint: paint,
      tyre: MAT('#1b1b1c', 0.25, 0.75, 0),
      rim: MAT('#26272a', 0.8, 0.35, 0.6),
      rimDark: MAT('#111111', 0.4, 0.5, 0),
      hub: MAT('#5b5f66', 0.8, 0.3, 1),
      chrome: MAT('#e8eaee', 1, 0.04, 1),
      brushed: MAT('#b9bdc4', 1, 0.3, 1),
      disc: MAT('#a9adb3', 1, 0.28, 1),
      caliper: MAT('#2a2b2e', 0.7, 0.35, 0.3),
      frame: MAT('#1a1b1d', 0.8, 0.3, 0),
      eng: MAT('#3a3d42', 0.9, 0.35, 0.7),
      engLight: MAT('#9da2aa', 1, 0.22, 1),
      black: MAT('#141415', 0.6, 0.45, 0),
      seat: MAT('#19191a', 0.35, 0.7, 0),
      glass: MAT('#cfd8e0', 1, 0.02, 1),
      lamp: MAT('#ffffff', 0, 0, 3),
      red: MAT('#c4161c', 1, 0.15, 0),
      amber: MAT('#f29a1d', 1, 0.15, 0),
      plate: MAT('#3a3b3e', 0.4, 0.6, 0),
      spring: MAT(lum < 0.25 ? '#b3241c' : '#1d1e20', 1, 0.2, 0.2),
      stanch: MAT('#dfe3e8', 1, 0.05, 1),
      slider: MAT('#2b2c2f', 0.9, 0.3, 0.5)
    };
    if (ps.jantes) {
      o.rim = MAT(ps.jantes, 0.9, 0.3, 0.8);
    }
    if (ps.ressorts) o.spring = MAT(ps.ressorts, 0.8, 0.35, 0.2);
    var gardeBoue = ps.gardeBoue ? MAT(ps.gardeBoue, 0.45, 0.55, 0) : o.paint;
    var phareChrome = !!ps.phareChrome,
      smoke = MAT('#3a2a18', 1, 0.08, 0.3);
    if (type === 'scooter') return scooter(G, o, status);
    var P = {
      Rr: 0.31,
      Rf: 0.3,
      twR: 0.078,
      twF: 0.058,
      rake: 25,
      fork: 0.76,
      xr: -0.715,
      xf: 0.715,
      seat: 0.8,
      tank: 0.875,
      bar: 1.02,
      barW: 0.38,
      spokes: 6
    };
    if (type === 'trail') {
      P.Rr = 0.34;
      P.Rf = 0.37;
      P.twR = 0.07;
      P.twF = 0.05;
      P.fork = 0.92;
      P.xf = 0.78;
      P.xr = -0.72;
      P.seat = 0.92;
      P.tank = 0.95;
      P.bar = 1.16;
      P.barW = 0.42;
      P.spokes = 32;
    }
    if (type === 'custom') {
      P.Rr = 0.32;
      P.Rf = 0.33;
      P.twR = 0.1;
      P.fork = 0.9;
      P.rake = 33;
      P.xf = 0.86;
      P.xr = -0.74;
      P.seat = 0.68;
      P.tank = 0.86;
      P.bar = 1.08;
      P.barW = 0.44;
    }
    if (type === 'sportive') {
      P.Rr = 0.31;
      P.Rf = 0.3;
      P.twR = 0.095;
      P.rake = 24;
      P.fork = 0.72;
      P.xf = 0.7;
      P.xr = -0.7;
      P.seat = 0.84;
      P.tank = 0.89;
      P.bar = 0.9;
      P.barW = 0.33;
      P.spokes = 5;
    }
    var xf = P.xf,
      xr = P.xr,
      Rf = P.Rf,
      Rr = P.Rr;

    wheel(G, xr, Rr, P.twR, o, false, P.spokes > 10 ? 32 : ps.rayons || P.spokes);
    wheel(G, xf, Rf, P.twF, o, true, ps.rayons || P.spokes);

    // fourche
    var rk = (P.rake * Math.PI) / 180,
      d = [-Math.sin(rk), Math.cos(rk), 0],
      F = [xf, Rf, 0];
    function fk(s, z) {
      return [F[0] + d[0] * s, F[1] + d[1] * s, z];
    }
    var fz = P.twF + 0.045,
      L = P.fork;
    [-1, 1].forEach(function (s) {
      G.tube([fk(-0.03, s * fz), fk(0.36, s * fz)], 0.031, o.slider, { cap: true, nu: 16 });
      G.tube([fk(0.33, s * fz), fk(L - 0.02, s * fz)], 0.022, o.stanch, { cap: true, nu: 16 });
      G.sbox(fk(0.0, s * (fz + 0.01)), [0.02, 0.02, 0.02], 3, o.hub);
    });
    var lowC = fk(L * 0.72, 0),
      topC = fk(L - 0.01, 0),
      ax = [[d[1], -d[0], 0], d, [0, 0, 1]];
    G.sbox(lowC, [0.05, 0.022, fz + 0.035], 4, o.engLight, ax);
    G.sbox(topC, [0.05, 0.018, fz + 0.035], 4, o.engLight, ax);
    // tête de fourche du cadre
    G.tube([fk(L * 0.66, 0), fk(L - 0.04, 0)], 0.034, o.frame, { cap: true, nu: 16 });

    // garde-boue avant
    if (type === 'trail')
      G.loft(
        [
          [xf + 0.32, Rf + 0.42, 0.005, 0.004],
          [xf + 0.2, Rf + 0.43, 0.07, 0.01],
          [xf - 0.05, Rf + 0.42, 0.08, 0.012],
          [xf - 0.25, Rf + 0.38, 0.06, 0.01],
          [xf - 0.3, Rf + 0.36, 0.005, 0.004]
        ],
        o.paint,
        { ex: 3 }
      );
    else
      G.torus([xf, Rf, 0], Rf + 0.035, 0.006, P.twF + 0.022, gardeBoue, { a0: 0.35, a1: 2.15, ex: 6, nu: 10, nv: 40 });

    // guidon, rétros, compteurs
    var b0 = add(topC, [0, 0.03, 0]),
      by = P.bar,
      bw = P.barW;
    if (type === 'sportive') {
      [-1, 1].forEach(function (s) {
        G.tube([fk(L - 0.08, s * fz), add(fk(L - 0.08, s * fz), [-0.12, -0.02, s * 0.2])], 0.012, o.black, {
          cap: true
        });
        G.tube(
          [add(fk(L - 0.08, s * fz), [-0.08, -0.013, s * 0.13]), add(fk(L - 0.08, s * fz), [-0.12, -0.02, s * 0.2])],
          0.018,
          o.seat,
          { cap: true }
        );
      });
    } else {
      var bx = b0[0];
      G.tube(
        [
          [bx - 0.12, by + 0.03, -bw],
          [bx - 0.06, by + 0.02, -bw * 0.75],
          [bx, by, -0.12],
          [bx + 0.01, by - 0.01, 0],
          [bx, by, 0.12],
          [bx - 0.06, by + 0.02, bw * 0.75],
          [bx - 0.12, by + 0.03, bw]
        ],
        0.011,
        o.black,
        { seg: 60, cap: true }
      );
      G.tube([b0, [bx + 0.01, by - 0.01, 0]], 0.02, o.black, { cap: true });
      [-1, 1].forEach(function (s) {
        G.tube(
          [
            [bx - 0.075, by + 0.022, s * bw * 0.72],
            [bx - 0.122, by + 0.03, s * (bw + 0.01)]
          ],
          0.018,
          o.seat,
          { cap: true, nu: 14 }
        );
        G.sbox([bx - 0.065, by + 0.02, s * bw * 0.64], [0.03, 0.03, 0.025], 3, o.black);
        G.tube(
          [
            [bx - 0.04, by + 0.01, s * bw * 0.6],
            [bx + 0.03, by - 0.005, s * bw * 0.8],
            [bx + 0.0, by - 0.005, s * bw * 0.98]
          ],
          0.006,
          o.brushed,
          { cap: true }
        );
        // rétroviseurs
        var m0 = [bx - 0.05, by + 0.03, s * bw * 0.62],
          m1 = [bx - 0.1, by + 0.17, s * (bw * 0.62 + 0.08)];
        G.tube([m0, lerp(m0, m1, 0.6), m1], 0.006, o.chrome, { nu: 8 });
        if (ps.retrosAnguleux)
          G.sbox(add(m1, [0, 0.03, s * 0.045]), [0.018, 0.04, 0.075], 6, o.black, [
            [1, 0, 0],
            nrm([0, 1, s * 0.35]),
            nrm([0, -s * 0.35, 1])
          ]);
        else
          G.sbox(add(m1, [0, 0.03, s * 0.03]), [0.02, 0.036, 0.058], 2.6, o.black, [
            [1, 0, 0],
            [0, 1, 0],
            [0, 0, 1]
          ]);
        G.disc(add(m1, [-0.023, 0.03, s * 0.03]), [-1, 0, 0], 0, 0.03, o.glass, 24);
      });
      if (ps.supportTel) {
        var pm = [bx + 0.0, by + 0.035, 0.09],
          blue = MAT(ps.supportTel, 0.9, 0.3, 0);
        G.tube([[bx, by, 0.07], pm], 0.008, o.black, { cap: true });
        G.sbox(pm, [0.02, 0.012, 0.02], 3, o.black);
        G.tube([add(pm, [0, 0.01, 0]), add(pm, [0, 0.035, 0])], 0.022, blue, { cap: true, nu: 20 });
        G.sbox(add(pm, [-0.02, 0.05, 0]), [0.08, 0.005, 0.04], 6, MAT('#0d0d0e', 1, 0.05, 0), [
          nrm([1, 0.25, 0]),
          nrm([-0.25, 1, 0]),
          [0, 0, 1]
        ]);
      }
      // compteurs ronds
      [-1, 1].forEach(function (s) {
        var cc = add(topC, [-0.02, 0.09, s * 0.055]),
          dn = nrm([-0.6, 0.8, 0]);
        G.tube([add(cc, mul(dn, -0.03)), add(cc, mul(dn, 0.02))], 0.045, ps.compteursChrome ? o.chrome : o.black, {
          nu: 24
        });
        if (ps.compteursChrome)
          G.tube(circleN(add(cc, mul(dn, 0.021)), dn, 0.046, 32), 0.005, o.chrome, { seg: 32, nu: 8 });
        G.disc(add(cc, mul(dn, 0.021)), dn, 0, 0.04, MAT('#e9ebee', 0.6, 0.3, 0), 28);
      });
    }

    // phare
    if (type !== 'sportive') {
      var hc = fk(L * 0.58, 0);
      hc = [hc[0] + 0.12, hc[1], 0];
      G.loft(
        [
          [hc[0] - 0.11, hc[1], 0.001, 0.001],
          [hc[0] - 0.1, hc[1], 0.035, 0.035],
          [hc[0] - 0.05, hc[1], 0.075, 0.075],
          [hc[0], hc[1], 0.088, 0.088],
          [hc[0] + 0.012, hc[1], 0.09, 0.09]
        ],
        phareChrome ? o.chrome : o.black,
        { ex: 2, nu: 32 }
      );
      var ringC = [hc[0] + 0.014, hc[1], 0];
      G.tube(circleX(ringC, 0.088, 40), 0.009, o.chrome, { seg: 40, nu: 10 });
      G.sbox([hc[0] + 0.006, hc[1], 0], [0.022, 0.082, 0.082], 2, o.glass, null, 32, 16);
      G.sbox([hc[0] + 0.012, hc[1], 0], [0.012, 0.045, 0.045], 2, o.lamp, null, 20, 10);
      [-1, 1].forEach(function (s) {
        G.tube([[hc[0] - 0.03, hc[1] + 0.02, s * 0.085], fk(L * 0.6, s * (fz - 0.01))], 0.008, o.black);
      });
      // clignotants avant
      [-1, 1].forEach(function (s) {
        var p = [hc[0] - 0.06, hc[1] - 0.02, s * 0.16];
        G.tube([[hc[0] - 0.06, hc[1] - 0.02, s * 0.06], p], 0.007, o.black);
        G.sbox(
          add(p, [0.02, 0, 0]),
          [0.032, 0.018, 0.018],
          ps.clignosFumes ? 1.4 : 2.2,
          ps.clignosFumes ? smoke : o.amber
        );
      });
    }

    // cadre
    var hd = fk(L * 0.7, 0),
      pv = [-0.17, 0.39],
      sx = -0.32;
    [-1, 1].forEach(function (s) {
      G.tube(
        [
          [hd[0] - 0.02, hd[1] + 0.06, s * 0.03],
          [hd[0] - 0.25, P.tank - 0.13, s * 0.11],
          [sx + 0.08, P.seat - 0.1, s * 0.12],
          [sx - 0.05, P.seat - 0.07, s * 0.11]
        ],
        0.022,
        o.frame,
        { seg: 40 }
      );
      G.tube(
        [
          [hd[0], hd[1] - 0.03, s * 0.03],
          [hd[0] - 0.08, 0.6, s * 0.08],
          [0.24, 0.3, s * 0.1],
          [0.12, 0.2, s * 0.1],
          [-0.1, 0.2, s * 0.1],
          [pv[0], pv[1], s * 0.11]
        ],
        0.019,
        o.frame,
        { seg: 60 }
      );
      G.tube(
        [
          [pv[0], pv[1], s * 0.115],
          [sx + 0.05, P.seat - 0.1, s * 0.11]
        ],
        0.02,
        o.frame
      );
      G.tube(
        [
          [sx + 0.05, P.seat - 0.07, s * 0.11],
          [xr - 0.08, P.seat - 0.01, s * 0.085]
        ],
        0.015,
        o.frame
      );
    });

    // moteur bicylindre avec ailettes
    var eng = o.eng;
    G.sbox([0.02, 0.4, 0], [0.21, 0.12, 0.14], 4, eng, null, 24, 14);
    G.sbox([-0.15, 0.4, 0], [0.1, 0.1, 0.12], 4, eng);
    G.sbox([0.03, 0.31, 0], [0.16, 0.05, 0.11], 3, o.black);
    G.sbox([0.03, 0.39, 0.142], [0.1, 0.085, 0.02], 2.2, o.engLight, null, 28, 12);
    G.sbox([-0.02, 0.41, -0.142], [0.085, 0.08, 0.02], 2.2, o.engLight, null, 28, 12);
    var cyl = nrm([0.4, 0.92, 0]),
      cp = [cyl[1], -cyl[0], 0],
      cax = [cp, cyl, [0, 0, 1]],
      cb = [0.1, 0.49, 0],
      k;
    G.sbox(add(cb, mul(cyl, 0.12)), [0.07, 0.12, 0.12], 3, o.black, cax);
    for (k = 0; k < 11; k++)
      G.sbox(
        add(cb, mul(cyl, 0.03 + k * 0.019)),
        [0.085 + (k % 2) * 0, 0.005, 0.135],
        6,
        k % 2 ? eng : o.engLight,
        cax,
        20,
        6
      );
    var hc2 = add(cb, mul(cyl, 0.26));
    G.sbox(hc2, [0.088, 0.04, 0.14], 4, eng, cax);
    G.sbox(add(hc2, mul(cyl, 0.055)), [0.075, 0.025, 0.12], 3, o.engLight, cax);
    // admission + boîte à air sous le réservoir
    G.sbox([-0.08, P.tank - 0.19, 0], [0.13, 0.07, 0.11], 3, o.black);
    G.sbox(add(cb, add(mul(cyl, 0.16), mul(cp, -0.1))), [0.05, 0.04, 0.1], 3, o.black, cax);
    // échappement : collecteurs + silencieux
    var right = 1,
      mz = 0.17;
    [-0.055, 0.055].forEach(function (zz) {
      var e0 = add(hc2, add(mul(cp, 0.075), [0, -0.01, 0]));
      e0 = [e0[0], e0[1], zz];
      G.tube(
        [
          e0,
          [e0[0] + 0.07, e0[1] - 0.09, zz * 1.1],
          [0.3, 0.3, zz * 1.2],
          [0.2, 0.19, zz],
          [0.0, 0.17, zz * 0.6],
          [-0.2, 0.2, 0.06 + (zz > 0 ? 0.02 : 0)],
          [-0.34, 0.28, mz * right]
        ],
        0.019,
        o.brushed,
        { seg: 70, nu: 12 }
      );
    });
    var ms = [-0.32, 0.27, mz],
      me = [-0.78, 0.47, mz];
    G.tube(
      [ms, me],
      function (t) {
        return t < 0.08 ? 0.03 + t * 0.4 : t > 0.96 ? 0.062 - (t - 0.96) * 0.5 : 0.062;
      },
      o.chrome,
      { seg: 30, nu: 24 }
    );
    G.disc(me, sub(me, ms), 0, 0.044, o.black, 24);
    G.disc(add(me, mul(nrm(sub(me, ms)), 0.002)), sub(me, ms), 0.012, 0.02, o.chrome, 16);

    // réservoir
    var ty = P.tank,
      tx0 = hd[0] - 0.02;
    if (type === 'custom')
      G.loft(
        [
          [tx0 + 0.02, ty - 0.07, 0.001, 0.001],
          [tx0 - 0.02, ty - 0.04, 0.08, 0.06],
          [tx0 - 0.2, ty, 0.13, 0.1],
          [tx0 - 0.45, ty - 0.05, 0.1, 0.07],
          [tx0 - 0.56, ty - 0.1, 0.02, 0.02],
          [tx0 - 0.57, ty - 0.1, 0.001, 0.001]
        ],
        o.paint,
        { ex: 2.2, nu: 32 }
      );
    else
      G.loft(
        [
          [tx0 + 0.03, ty - 0.06, 0.001, 0.001],
          [tx0, ty - 0.05, 0.07, 0.06],
          [tx0 - 0.08, ty - 0.01, 0.145, 0.105],
          [tx0 - 0.22, ty + 0.005, 0.17, 0.125],
          [tx0 - 0.38, ty - 0.01, 0.16, 0.115],
          [tx0 - 0.5, ty - 0.05, 0.13, 0.09],
          [tx0 - 0.6, ty - 0.09, 0.07, 0.05],
          [tx0 - 0.625, ty - 0.1, 0.001, 0.001]
        ],
        o.paint,
        { ex: 2.6, nu: 36, seg: 50 }
      );
    G.tube(
      [
        [tx0 - 0.2, ty + 0.11, 0],
        [tx0 - 0.2, ty + 0.14, 0]
      ],
      0.035,
      o.brushed,
      { cap: true, nu: 20 }
    );

    // caches latéraux
    [-1, 1].forEach(function (s) {
      G.sbox([sx - 0.02, P.seat - 0.1, s * 0.115], [0.13, 0.055, 0.015], 3, o.paint, null, 24, 10);
    });

    // selle
    var st = P.seat,
      s0 = tx0 - 0.58;
    if (type === 'custom')
      G.loft(
        [
          [s0, st + 0.01, 0.001, 0.001],
          [s0 - 0.03, st + 0.02, 0.12, 0.04],
          [s0 - 0.2, st, 0.17, 0.06],
          [s0 - 0.3, st + 0.04, 0.12, 0.06],
          [s0 - 0.36, st + 0.07, 0.07, 0.05],
          [s0 - 0.38, st + 0.07, 0.001, 0.001]
        ],
        o.seat,
        { ex: 2.6 }
      );
    else
      G.loft(
        [
          [s0, st - 0.01, 0.001, 0.001],
          [s0 - 0.03, st, 0.11, 0.04],
          [s0 - 0.17, st + 0.005, 0.15, 0.05],
          [s0 - 0.3, st + 0.015, 0.145, 0.05],
          [s0 - 0.36, st + 0.045, 0.13, 0.05],
          [s0 - 0.48, st + 0.06, 0.115, 0.05],
          [s0 - 0.56, st + 0.05, 0.08, 0.04],
          [s0 - 0.58, st + 0.045, 0.001, 0.001]
        ],
        o.seat,
        { ex: 2.8, nu: 32, seg: 50 }
      );
    // coque arrière + feu
    var tz = s0 - 0.42;
    G.loft(
      [
        [tz + 0.08, st - 0.03, 0.001, 0.001],
        [tz + 0.05, st - 0.03, 0.12, 0.06],
        [tz - 0.12, st, 0.1, 0.055],
        [tz - 0.24, st + 0.005, 0.06, 0.04],
        [tz - 0.26, st + 0.005, 0.001, 0.001]
      ],
      o.paint,
      { ex: 2.8 }
    );
    G.sbox([tz - 0.245, st - 0.005, 0], [0.012, 0.022, 0.05], 3, o.red);
    [-1, 1].forEach(function (s) {
      G.tube(
        [
          [s0 - 0.25, st - 0.02, s * 0.15],
          [s0 - 0.42, st + 0.0, s * 0.14],
          [s0 - 0.5, st + 0.01, s * 0.08],
          [s0 - 0.52, st + 0.01, 0]
        ],
        0.011,
        o.brushed,
        { seg: 30 }
      );
    });
    // support plaque
    var pl = [tz - 0.22, st - 0.27, 0];
    G.tube([[tz - 0.12, st - 0.07, 0], [tz - 0.2, st - 0.15, 0], pl], 0.02, o.black, { flat: 3 });
    G.sbox(pl, [0.006, 0.055, 0.1], 6, o.plate);
    [-1, 1].forEach(function (s) {
      var p = [tz - 0.18, st - 0.14, s * 0.12];
      G.tube([[tz - 0.16, st - 0.13, s * 0.03], p], 0.006, o.black);
      G.sbox(
        add(p, [-0.02, 0, 0]),
        [0.03, 0.017, 0.017],
        ps.clignosFumes ? 1.4 : 2.2,
        ps.clignosFumes ? smoke : o.amber
      );
    });
    // garde-boue arrière (lèche-roue)
    G.torus([xr, Rr, 0], Rr + 0.03, 0.005, P.twR + 0.015, o.black, { a0: 1.2, a1: 2.3, ex: 6, nu: 8, nv: 20 });

    // bras oscillant
    [-1, 1].forEach(function (s) {
      var a = [pv[0], pv[1], s * 0.11],
        b = [xr, Rr, s * (P.twR + 0.035)],
        dd = nrm(sub(b, a)),
        mid = lerp(a, b, 0.5);
      G.sbox(mid, [len(sub(b, a)) / 2, 0.032, 0.016], 4, o.brushed, [dd, [-dd[1], dd[0], 0], [0, 0, 1]], 24, 8);
      G.sbox(b, [0.03, 0.022, 0.02], 3, o.hub);
    });
    G.tube(
      [
        [pv[0], pv[1], -0.13],
        [pv[0], pv[1], 0.13]
      ],
      0.022,
      o.hub,
      { cap: true }
    );

    // amortisseurs (deux, avec ressorts)
    [-1, 1].forEach(function (s) {
      var lo = lerp([pv[0], pv[1], 0], [xr, Rr, 0], 0.78);
      lo = [lo[0], lo[1] + 0.03, s * (P.twR + 0.05)];
      var hi = [xr + 0.1, st - 0.1, s * (P.twR + 0.045)],
        ax2 = nrm(sub(hi, lo)),
        q = [],
        i,
        n1 = cross(ax2, [0, 0, 1]),
        n2 = [0, 0, 1];
      G.tube([lo, hi], 0.017, o.chrome, { cap: true, nu: 14 });
      G.tube([add(lo, mul(ax2, 0.02)), add(lo, mul(ax2, 0.12))], 0.026, o.slider, { cap: true, nu: 16 });
      for (i = 0; i <= 160; i++) {
        var t = i / 160,
          a = t * 11 * TAU;
        q.push(
          add(
            lerp(add(lo, mul(ax2, 0.11)), sub(hi, mul(ax2, 0.04)), t),
            add(mul(n1, Math.cos(a) * 0.032), mul(n2, Math.sin(a) * 0.032))
          )
        );
      }
      G.tube(q, 0.0065, o.spring, { seg: 320, nu: 6 });
      G.sbox(hi, [0.02, 0.02, 0.022], 3, o.black);
      G.sbox(lo, [0.02, 0.02, 0.022], 3, o.black);
    });

    // transmission : pignons + chaîne (côté gauche)
    var cz = -(P.twR + 0.02),
      fs = [-0.05, 0.37, cz],
      rs = [xr, Rr, cz];
    G.disc(fs, [0, 0, 1], 0.01, 0.045, o.hub, 20);
    G.disc(rs, [0, 0, 1], 0.05, 0.105, o.hub, 40);
    var ch = MAT('#4a4c50', 0.8, 0.4, 0.8);
    G.tube(
      [
        [fs[0], fs[1] + 0.047, cz],
        [rs[0], rs[1] + 0.108, cz]
      ],
      0.007,
      ch,
      { flat: 1.6 }
    );
    G.tube(
      [
        [fs[0], fs[1] - 0.047, cz],
        [rs[0], rs[1] - 0.108, cz]
      ],
      0.007,
      ch,
      { flat: 1.6 }
    );
    G.torus([rs[0], rs[1], cz], 0.108, 0.007, 0.011, ch, { a0: Math.PI / 2, a1: Math.PI * 1.5, nv: 24, nu: 6 });
    G.torus([fs[0], fs[1], cz], 0.047, 0.007, 0.011, ch, { a0: -Math.PI / 2, a1: Math.PI / 2, nv: 12, nu: 6 });
    G.sbox(lerp(fs, rs, 0.55), [len(sub(rs, fs)) * 0.25, 0.012, 0.025], 4, o.black, [
      nrm(sub(rs, fs)),
      cross([0, 0, 1], nrm(sub(rs, fs))),
      [0, 0, 1]
    ]);

    // repose-pieds, sélecteur, béquille
    [-1, 1].forEach(function (s) {
      G.tube(
        [
          [-0.13, 0.33, s * 0.12],
          [-0.13, 0.33, s * 0.22]
        ],
        0.012,
        o.black,
        { cap: true }
      );
      G.tube(
        [
          [-0.45, 0.42, s * 0.14],
          [-0.45, 0.42, s * 0.22]
        ],
        0.01,
        o.black,
        { cap: true }
      );
      G.tube(
        [
          [-0.2, 0.44, s * 0.12],
          [-0.13, 0.33, s * 0.13]
        ],
        0.012,
        o.brushed
      );
    });
    G.tube(
      [
        [-0.12, 0.25, -0.12],
        [-0.2, 0.05, -0.32],
        [-0.21, 0.015, -0.34]
      ],
      0.012,
      o.black,
      { cap: true }
    );

    // radiateur
    if (type !== 'custom') {
      var rc = [hd[0] - 0.11, 0.58, 0],
        rax = [nrm([0.35, -0.94, 0]), nrm([0.94, 0.35, 0]), [0, 0, 1]];
      G.sbox(rc, [0.12, 0.014, 0.13], 8, o.black, [rax[1], rax[0], rax[2]]);
      for (k = -4; k <= 4; k++)
        G.sbox(
          add(rc, add(mul(rax[0], k * 0.024), mul(rax[1], 0.016))),
          [0.003, 0.009, 0.125],
          4,
          o.hub,
          [rax[1], rax[0], rax[2]],
          8,
          4
        );
    }

    // carénage sportive
    if (type === 'sportive') {
      var fx = topC[0] + 0.14,
        fy = topC[1] - 0.12;
      G.loft(
        [
          [fx + 0.1, fy - 0.03, 0.001, 0.001],
          [fx + 0.08, fy - 0.02, 0.07, 0.06],
          [fx, fy, 0.12, 0.09],
          [fx - 0.1, fy - 0.01, 0.14, 0.11],
          [fx - 0.18, fy - 0.05, 0.11, 0.09],
          [fx - 0.21, fy - 0.09, 0.001, 0.001]
        ],
        o.paint,
        { ex: 2.6, nu: 32 }
      );
      [-1, 1].forEach(function (s2) {
        G.sbox([fx + 0.075, fy - 0.01, s2 * 0.035], [0.02, 0.022, 0.03], 3, o.lamp);
      });
      G.sbox([fx - 0.03, fy + 0.13, 0], [0.09, 0.006, 0.11], 3, MAT('#3b4148', 1, 0.02, 0), [
        nrm([0.5, 0.86, 0]),
        nrm([-0.86, 0.5, 0]),
        [0, 0, 1]
      ]);
      G.loft(
        [
          [0.3, 0.2, 0.001, 0.001],
          [0.26, 0.2, 0.12, 0.04],
          [-0.05, 0.19, 0.15, 0.05],
          [-0.15, 0.22, 0.001, 0.001]
        ],
        o.paint,
        { ex: 3 }
      );
    }

    // points d'état (pneus, chaîne, huile, essence)
    var spots = {
      tires: [
        [xf + (Rf + 0.04) * Math.cos(0.15), Rf + (Rf + 0.04) * Math.sin(0.15), 0],
        [xr - (Rr + 0.05) * 0.6, Rr + (Rr + 0.05) * 0.8, 0]
      ],
      chain: [[(fs[0] + rs[0]) / 2, 0.42, cz - 0.03]],
      oil: [[0.02, 0.4, 0.18]],
      fuel: [[tx0 - 0.22, ty + 0.19, 0]]
    };
    var STC = { ok: '#2BD47D', mid: '#FFC21A', bad: '#FF4D4D' };
    Object.keys(spots).forEach(function (key) {
      var stt = status && status[key];
      if (!stt) return;
      spots[key].forEach(function (p) {
        G.sbox(p, [0.036, 0.036, 0.036], 2, MAT(STC[stt] || '#888888', 0, 0, 3), null, 16, 10);
      });
    });
    return G;
  }
  function circleN(c, n, r, k) {
    n = nrm(n);
    var a = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0],
      u = nrm(cross(n, a)),
      w = cross(n, u),
      q = [];
    for (var i = 0; i <= k; i++) {
      var t = (i / k) * TAU;
      q.push(add(c, add(mul(u, Math.cos(t) * r), mul(w, Math.sin(t) * r))));
    }
    return q;
  }
  function circleX(c, r, n) {
    var q = [];
    for (var i = 0; i <= n; i++) {
      var a = (i / n) * TAU;
      q.push([c[0], c[1] + Math.cos(a) * r, c[2] + Math.sin(a) * r]);
    }
    return q;
  }

  function scooter(G, o, status) {
    var R = 0.24;
    wheel(G, -0.62, R, 0.07, o, false, 5);
    wheel(G, 0.66, R, 0.06, o, true, 5);
    G.loft(
      [
        [-0.98, 0.62, 0.001, 0.001],
        [-0.95, 0.62, 0.1, 0.08],
        [-0.7, 0.58, 0.18, 0.15],
        [-0.4, 0.52, 0.19, 0.16],
        [-0.2, 0.42, 0.16, 0.1],
        [-0.15, 0.4, 0.001, 0.001]
      ],
      o.paint,
      { ex: 2.4 }
    );
    G.loft(
      [
        [-0.2, 0.33, 0.001, 0.001],
        [-0.18, 0.33, 0.16, 0.03],
        [0.35, 0.33, 0.17, 0.03],
        [0.4, 0.33, 0.001, 0.001]
      ],
      o.black,
      { ex: 4 }
    );
    G.loft(
      [
        [0.3, 0.3, 0.001, 0.001],
        [0.35, 0.35, 0.18, 0.06],
        [0.45, 0.6, 0.2, 0.08],
        [0.55, 0.9, 0.16, 0.07],
        [0.57, 1.0, 0.001, 0.001]
      ],
      o.paint,
      { ex: 3 }
    );
    G.loft(
      [
        [-0.85, 0.79, 0.001, 0.001],
        [-0.82, 0.8, 0.12, 0.04],
        [-0.5, 0.79, 0.16, 0.05],
        [-0.25, 0.76, 0.14, 0.04],
        [-0.22, 0.75, 0.001, 0.001]
      ],
      o.seat,
      { ex: 2.8 }
    );
    G.tube(
      [
        [0.66, R, 0],
        [0.5, 0.95, 0]
      ],
      0.03,
      o.slider,
      { cap: true }
    );
    G.tube(
      [
        [0.5, 1.05, -0.33],
        [0.52, 1.03, 0],
        [0.5, 1.05, 0.33]
      ],
      0.013,
      o.black,
      { cap: true }
    );
    G.sbox([0.56, 0.98, 0], [0.04, 0.05, 0.14], 3, o.lamp);
    G.tube(
      [
        [-0.3, 0.3, 0.16],
        [-0.85, 0.38, 0.17]
      ],
      function (t) {
        return t < 0.2 ? 0.02 + t * 0.15 : 0.05;
      },
      o.brushed,
      { cap: true }
    );
    return G;
  }

  /* ---------- rendu WebGL ---------- */
  var VS =
    'attribute vec3 p,n,c,m;uniform mat4 VP;varying vec3 wp,wn,col,mt;void main(){wp=p;wn=n;col=c;mt=m;gl_Position=VP*vec4(p,1.);}';
  var FS = [
    'precision highp float;varying vec3 wp,wn,col,mt;uniform vec3 eye;uniform float mode;',
    'vec3 lin(vec3 c){return pow(c,vec3(2.2));}',
    'vec3 env(vec3 R,float ro){float t=R.y;vec3 c=mix(vec3(.04),vec3(.16,.17,.19),smoothstep(-1.,0.,t));c=mix(c,vec3(.55,.57,.6),smoothstep(-.05,.9,t));',
    'float k=mix(.985,.55,ro);c+=vec3(2.6)*smoothstep(k,1.,dot(R,normalize(vec3(.35,.65,.7))));c+=vec3(1.4)*smoothstep(k,1.,dot(R,normalize(vec3(-.75,.35,-.55))));',
    'c+=vec3(1.)*smoothstep(k-.02,1.,dot(R,normalize(vec3(.1,.98,0.))));c+=vec3(.5)*exp(-pow(t*14.,2.))*(1.-ro);return c;}',
    'void main(){',
    ' if(mode>.5){float d=length(col.xy);gl_FragColor=vec4(0.,0.,0.,col.z*(1.-smoothstep(.0,1.,d)));return;}',
    ' if(mt.z>3.5){gl_FragColor=vec4(.07,.07,.07,1.);return;}',
    ' if(mt.z>2.5){vec3 e=col;gl_FragColor=vec4(e,1.);return;}',
    ' vec3 N=normalize(wn);vec3 V=normalize(eye-wp);if(dot(N,V)<0.)N=-N;',
    ' vec3 base=lin(col);float sp=mt.x,ro=mt.y,me=mt.z;',
    ' vec3 L1=normalize(vec3(.4,.85,.45)),L2=normalize(vec3(-.6,.35,-.6)),L3=normalize(vec3(-.3,.5,.9));',
    ' float d1=max(dot(N,L1),0.),d2=max(dot(N,L2),0.),d3=max(dot(N,L3),0.);',
    ' vec3 amb=mix(vec3(.10,.10,.11),vec3(.32,.33,.36),N.y*.5+.5);',
    ' vec3 diff=base*(amb+vec3(1.9,1.85,1.75)*d1+vec3(.45,.5,.6)*d2+vec3(.35)*d3)*(1.-me*.92);',
    ' float sh=mix(600.,10.,ro);float s=0.;',
    ' s+=pow(max(dot(N,normalize(L1+V)),0.),sh)*2.2;s+=pow(max(dot(N,normalize(L2+V)),0.),sh)*.6;s+=pow(max(dot(N,normalize(L3+V)),0.),sh)*.5;',
    ' s*=sp*(sh+8.)/80.;',
    ' float ndv=max(dot(N,V),0.);float F=.04+.96*pow(1.-ndv,5.);',
    ' vec3 R=reflect(-V,N);vec3 E=env(R,ro);',
    ' vec3 refl=mix(E*F*sp*(1.-ro*.8),E*base,me);',
    ' vec3 spec=vec3(s)*mix(vec3(1.),base,me)*(me>.5?1.:mix(1.,.25,ro));',
    ' vec3 c=diff+refl+spec;',
    ' c=vec3(1.)-exp(-c*1.25);c=pow(c,vec3(1./2.2));gl_FragColor=vec4(c,1.);}'
  ].join('\n');

  function persp(fov, a, n, f) {
    var t = 1 / Math.tan(fov / 2);
    return [t / a, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, (2 * f * n) / (n - f), 0];
  }
  function look(e, c, u) {
    var z = nrm(sub(e, c)),
      x = nrm(cross(u, z)),
      y = cross(z, x);
    return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1];
  }
  function mm(a, b) {
    var r = new Array(16);
    for (var i = 0; i < 4; i++)
      for (var j = 0; j < 4; j++) {
        var s = 0;
        for (var k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k];
        r[i * 4 + j] = s;
      }
    return r;
  }

  function create(canvas, opt) {
    var gl = null;
    try {
      gl =
        canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: true }) ||
        canvas.getContext('experimental-webgl');
    } catch (e) {
      gl = null;
    }
    if (!gl) return old ? old.create(canvas, opt) : null;
    function sh(t, src) {
      var s = gl.createShader(t);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    }
    var pr;
    try {
      pr = gl.createProgram();
      gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS));
      gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
      gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error('link');
    } catch (e) {
      return old ? old.create(canvas, opt) : null;
    }
    gl.useProgram(pr);
    var A = ['p', 'n', 'c', 'm'].map(function (k) {
      return gl.getAttribLocation(pr, k);
    });
    var U = {
      VP: gl.getUniformLocation(pr, 'VP'),
      eye: gl.getUniformLocation(pr, 'eye'),
      mode: gl.getUniformLocation(pr, 'mode')
    };
    var bufs = [gl.createBuffer(), gl.createBuffer(), gl.createBuffer(), gl.createBuffer()],
      count = 0;
    var sbufs = [gl.createBuffer(), gl.createBuffer(), gl.createBuffer(), gl.createBuffer()],
      scount = 0;
    function upload(B, arrs) {
      arrs.forEach(function (a, i) {
        gl.bindBuffer(gl.ARRAY_BUFFER, B[i]);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(a), gl.STATIC_DRAW);
      });
    }
    var status = opt.status || {};
    function rebuild() {
      var g = build(opt.type || 'roadster', opt.color || '#FF7A1A', status, opt.perso);
      upload(bufs, [g.P, g.N, g.C, g.M]);
      count = g.P.length / 3;
    }
    // ombres au sol : grande ombre douce + contact sous les roues
    (function () {
      var P = [],
        N = [],
        C = [],
        M = [];
      function quad(cx, cz, rx, rz, a) {
        var q = [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, -1],
          [1, 1],
          [-1, 1]
        ];
        q.forEach(function (v) {
          P.push(cx + v[0] * rx, 0.001, cz + v[1] * rz);
          N.push(0, 1, 0);
          C.push(v[0], v[1], a);
          M.push(0, 0, 0);
        });
      }
      quad(0, 0, 1.25, 0.42, 0.45);
      quad(0.72, 0, 0.22, 0.12, 0.6);
      quad(-0.72, 0, 0.24, 0.14, 0.6);
      upload(sbufs, [P, N, C, M]);
      scount = P.length / 3;
    })();
    rebuild();
    var yaw = 0.75,
      pitch = 0.16,
      dist = 3.15,
      raf = 0,
      last = 0,
      drag = null,
      idle = 0,
      alive = true,
      W = 1,
      H = 1;
    function size() {
      var r = canvas.getBoundingClientRect(),
        dpr = Math.min(2.5, window.devicePixelRatio || 1);
      W = Math.max(1, r.width);
      H = Math.max(1, r.height);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
    }
    size();
    function bind(B) {
      B.forEach(function (b, i) {
        gl.bindBuffer(gl.ARRAY_BUFFER, b);
        gl.enableVertexAttribArray(A[i]);
        gl.vertexAttribPointer(A[i], 3, gl.FLOAT, false, 0, 0);
      });
    }
    function draw() {
      var tgt = [0, 0.52, 0],
        e = [
          tgt[0] + dist * Math.cos(pitch) * Math.sin(yaw),
          tgt[1] + dist * Math.sin(pitch),
          tgt[2] + dist * Math.cos(pitch) * Math.cos(yaw)
        ];
      var asp = W / H,
        fov = asp < 1.1 ? 0.62 / Math.min(1, asp * 0.9) : 0.55;
      var VP = mm(persp(Math.min(1.1, fov), asp, 0.1, 30), look(e, tgt, [0, 1, 0]));
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniformMatrix4fv(U.VP, false, new Float32Array(VP));
      gl.uniform3fv(U.eye, e);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      gl.uniform1f(U.mode, 1);
      bind(sbufs);
      gl.drawArrays(gl.TRIANGLES, 0, scount);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.uniform1f(U.mode, 0);
      bind(bufs);
      gl.drawArrays(gl.TRIANGLES, 0, count);
    }
    function loop(t) {
      if (!alive) return;
      var dt = last ? Math.min(50, t - last) : 16;
      last = t;
      if (!drag && t - idle > 1800) yaw += dt * 0.00035;
      draw();
      raf = requestAnimationFrame(loop);
    }
    raf = requestAnimationFrame(loop);
    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', function (ev) {
      drag = [ev.clientX, ev.clientY];
      try {
        canvas.setPointerCapture(ev.pointerId);
      } catch (x) {}
    });
    canvas.addEventListener('pointermove', function (ev) {
      if (!drag) return;
      yaw -= (ev.clientX - drag[0]) * 0.01;
      pitch = Math.max(-0.05, Math.min(0.9, pitch + (ev.clientY - drag[1]) * 0.006));
      drag = [ev.clientX, ev.clientY];
    });
    function up() {
      drag = null;
      idle = performance.now();
    }
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    function onR() {
      size();
    }
    window.addEventListener('resize', onR);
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
        status = s || {};
        rebuild();
      },
      setView: function (y, p) {
        yaw = y;
        pitch = p;
        idle = performance.now() + 1e9;
      },
      destroy: function () {
        alive = false;
        cancelAnimationFrame(raf);
        window.removeEventListener('resize', onR);
        var ext = gl.getExtension('WEBGL_lose_context');
        if (ext) ext.loseContext();
      }
    };
  }
  window.Moto3D = { create: create, legacy: old };
})();
