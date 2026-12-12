/* AMT · interacción del sitio (sin dependencias)
   1. Historia con scroll: relieve 3D de puntos con una red de captura → dato crudo → señal → barras por área
   2. Niveles: una pila 3D de cinco planos que se arma con el scroll
   3. Contacto: el logo hecho de puntos, que se aparta del cursor
   4. Detalles: cifras que cuentan, aparición de secciones y menú para pantallas angostas
   Todos los datos que se muestran en la historia son ilustrativos. */
(function () {
  "use strict";

  var root = document.documentElement;
  root.classList.add("js");
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- Utilidades ---------- */
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function pad(n) { return n < 10 ? "0" + n : "" + n; }
  function byId(id) { return document.getElementById(id); }
  var EASE = 0.16;   // segundos que tarda el avance en alcanzar al scroll (suavizado)
  function rng(seed) {
    return function () {
      seed = (seed + 0x6d2b79f5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function gauss(r) {
    var g = Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(2 * Math.PI * r());
    return clamp(g, -2.4, 2.4);
  }

  /* ---------- Datos ilustrativos de la historia ---------- */
  var EF = [94, 88, 76, 43, 86, 79];            // cumplimiento por área, % (las etiquetas están en index.html)
  var SOURCES = ["Sensor", "Planilla", "Sistema", "GPS", "Cámara"];
  var META = 70;                                 // meta de cumplimiento, %

  // Desviación relativa (0 a 1) en la posición u (0 a 1) de la serie
  function gap(u) {
    var x = clamp(u, 0, 0.9999) * 6, i = Math.floor(x), t = x - i;
    var cur = (100 - EF[i]) / 60;
    if (t < 0.2 && i > 0) return lerp((100 - EF[i - 1]) / 60, cur, smooth(0, 1, 0.5 + t / 0.4));
    if (t > 0.8 && i < 5) return lerp(cur, (100 - EF[i + 1]) / 60, smooth(0, 1, (t - 0.8) / 0.4));
    return cur;
  }
  function miles(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, "."); }
  // Hora actual de Chile continental, sea cual sea la zona horaria de quien visita
  var CLOCK_FMT = null;
  try {
    CLOCK_FMT = new Intl.DateTimeFormat("es-CL", { timeZone: "America/Santiago", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
  } catch (e) { CLOCK_FMT = null; }
  function clock() {
    var d = new Date();
    if (CLOCK_FMT) { try { return CLOCK_FMT.format(d); } catch (e) { /* sigue abajo */ } }
    return pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds());
  }

  /* ---------- 1. Historia con scroll ---------- */
  function initStory() {
    var story = document.querySelector(".story");
    var canvas = byId("story-canvas");
    if (!story || !canvas || !canvas.getContext) return;
    var ctx = canvas.getContext("2d");
    var sticky = story.querySelector(".story-sticky");
    var stages = [].slice.call(story.querySelectorAll(".stage"));
    var heroActions = story.querySelector(".hero-actions");
    var barsEl = story.querySelector(".story-bars");
    var noteEl = story.querySelector(".story-note");
    var hud = story.querySelector(".hud");
    var cue = story.querySelector(".scroll-cue");
    var hudTime = byId("hud-time"), hudSrc = byId("hud-src"), hudCount = byId("hud-count"), hudValid = byId("hud-valid");
    // El reloj del panel corre siempre, también con "reducir movimiento"
    function tickClock() { if (hudTime) hudTime.textContent = clock(); }
    tickClock();
    window.setInterval(tickClock, 1000);

    var W = 0, H = 0, dpr = 1, small = false, unit = 1;
    var L = 0, R = 0, T = 0, B = 0;              // rectángulo del gráfico
    var ZMAX = 2.3, XMAX = 1.75;
    var count = 0, X, Y, Z, U, D, G, JIT, FX, BY, TR, groups, nodes, links;
    // Puntos de captura repartidos por el relieve (x, z)
    var NODE_XZ = [[-1.05, -1.55], [0.3, -1.8], [1.15, -1.0], [-0.35, -0.8], [0.8, -0.15], [-1.2, 0.3], [0.1, 0.55], [1.2, 0.95], [-0.55, 1.45], [0.6, 1.8]];
    var p = 0, pt = 0, pReady = false, lastNow = 0, time = 0, t0 = -1, mx = 0, my = 0, tmx = 0, tmy = 0;
    var raf = 0, inView = true, lastHud = -1;

    // Relieve de puntos
    function hash(i, j) { var n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return n - Math.floor(n); }
    function vnoise(x, y) {
      var i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
      var u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
      var a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
      return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    }
    function fbm(x, y) { return vnoise(x, y) * 0.55 + vnoise(x * 2.1 + 7.3, y * 2.1 + 1.7) * 0.3 + vnoise(x * 4.3 + 3.1, y * 4.3 + 9.2) * 0.15; }
    function valleyX(z) { return 0.3 * Math.sin(1.25 * z + 0.6) + 0.1 * Math.sin(2.9 * z + 1.3); }
    function height(x, z) {
      var d = Math.abs(x - valleyX(z));
      return 0.95 * Math.pow(smooth(0.06, 1.7, d), 1.35) + (fbm(x * 1.6 + 5.2, z * 1.6 + 2.1) - 0.5) * (0.08 + 0.6 * Math.min(d, 1.4));
    }

    function build() {
      var r = rng(7);
      var gx = small ? 96 : 150, gz = small ? 46 : 64;
      count = gx * gz;
      X = new Float32Array(count); Y = new Float32Array(count); Z = new Float32Array(count);
      U = new Float32Array(count); D = new Float32Array(count); G = new Float32Array(count);
      JIT = new Float32Array(count); FX = new Float32Array(count); BY = new Float32Array(count);
      TR = new Uint8Array(count);
      groups = [[], [], [], [], [], []];           // 0-2 relieve por altura; +3 si el área está bajo la meta
      var k = 0;
      for (var a = 0; a < gz; a++) {
        var z = (-1 + (2 * (a + 0.5)) / gz) * ZMAX;
        for (var b = 0; b < gx; b++) {
          var x = (-1 + (2 * (b + 0.5 + (r() - 0.5) * 0.5)) / gx) * XMAX, y = height(x, z);
          var u = clamp((z / ZMAX + 1) / 2 + (r() - 0.5) / gz, 0, 0.9999), tr = Math.floor(u * 6);
          X[k] = x; Y[k] = y; Z[k] = z; U[k] = u; D[k] = gap(u); G[k] = gauss(r); JIT[k] = r() - 0.5;
          FX[k] = (tr + 0.16 + 0.68 * r()) / 6; BY[k] = Math.pow(r(), 0.8); TR[k] = tr;
          groups[(y < 0.2 ? 0 : y < 0.5 ? 1 : 2) + (EF[tr] < META ? 3 : 0)].push(k);
          k++;
        }
      }
      // Red de captura: cada punto se enlaza con sus dos vecinos más cercanos
      nodes = NODE_XZ.map(function (q) { return [q[0], height(q[0], q[1]) + 0.05, q[1]]; });
      links = [];
      var seen = {};
      nodes.forEach(function (n0, i) {
        var near = nodes.map(function (n1, j) { return [j, (n0[0] - n1[0]) * (n0[0] - n1[0]) + (n0[2] - n1[2]) * (n0[2] - n1[2])]; })
          .filter(function (q) { return q[0] !== i; })
          .sort(function (q1, q2) { return q1[1] - q2[1]; });
        for (var m = 0; m < 2; m++) {
          var j = near[m][0], key = Math.min(i, j) + "-" + Math.max(i, j);
          if (!seen[key]) { seen[key] = 1; links.push([Math.min(i, j), Math.max(i, j)]); }
        }
      });
    }

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = sticky.clientWidth; H = sticky.clientHeight;
      var wasSmall = small;
      small = W < 700;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      var cw = Math.min(1040, W * (small ? 0.9 : 0.84));
      L = (W - cw) / 2; R = L + cw;
      T = H * (small ? 0.46 : 0.45); B = H * (small ? 0.75 : 0.78);
      unit = clamp(W * 0.13, 150, 230);          // píxeles por unidad de terreno en el centro
      if (!X || wasSmall !== small) build();
      barsEl.style.left = L + "px"; barsEl.style.width = cw + "px"; barsEl.style.top = B + 12 + "px";
      kick();
    }

    // El scroll fija el destino (pt); el avance mostrado (p) lo alcanza con
    // suavizado, para que la rueda del mouse no produzca saltos.
    function readScroll() {
      var rect = story.getBoundingClientRect();
      pt = clamp(-rect.top / Math.max(1, rect.height - H), 0, 1);
    }

    function setStage(el, o, y) {
      el.style.opacity = o.toFixed(3);
      el.style.transform = "translate3d(0," + y.toFixed(1) + "px,0)";
      el.style.pointerEvents = o > 0.6 ? "auto" : "none";
    }

    function draw() {
      var tZoom = smooth(0.05, 0.36, p);
      var tA = smooth(0.38, 0.54, p);             // relieve → dato crudo
      var t1 = smooth(0.56, 0.65, p);             // dato crudo → señal
      var t2 = smooth(0.76, 0.9, p);              // señal → barras
      var intro = reduce || t0 < 0 ? 1 : smooth(0, 1.7, time - t0);
      var Hc = B - T, Wc = R - L;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      // Cámara
      var yaw = -0.62 + (reduce ? 0 : 0.14 * Math.sin(time * 0.12)) + mx * 0.28 + tZoom * 0.3;
      var pitch = 0.5 + my * 0.09 + tZoom * 0.1;
      var cam = lerp(5.3, 4.1, tZoom);
      var cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
      var focal = unit * 5.3, ox = W / 2, oy = H * lerp(small ? 0.72 : 0.75, small ? 0.76 : 0.82, tZoom);
      var dotScale = clamp(unit / 190, 0.85, 1.2);
      var relief = intro;

      // Marco del gráfico
      if (tA > 0.01) {
        ctx.lineWidth = 1;
        ctx.strokeStyle = "rgba(255,255,255," + (0.1 * tA).toFixed(3) + ")";
        ctx.beginPath();
        for (var c = 0; c <= 6; c++) { var gxp = Math.round(L + (c * Wc) / 6) + 0.5; ctx.moveTo(gxp, T - 8); ctx.lineTo(gxp, B); }
        ctx.stroke();
        ctx.strokeStyle = "rgba(255,255,255," + (0.28 * tA).toFixed(3) + ")";
        ctx.beginPath(); ctx.moveTo(L, Math.round(B) + 0.5); ctx.lineTo(R, Math.round(B) + 0.5); ctx.stroke();
      }
      if (t2 > 0.01) {
        var ym = Math.round(B - (META / 100) * 0.94 * Hc) + 0.5;
        ctx.setLineDash([5, 5]);
        ctx.strokeStyle = "rgba(255,255,255," + (0.5 * t2).toFixed(3) + ")";
        ctx.beginPath(); ctx.moveTo(L, ym); ctx.lineTo(R, ym); ctx.stroke();
        ctx.setLineDash([]);
        ctx.font = "600 12px Inter, system-ui, sans-serif";
        var label = "Meta " + META + " %", lw = ctx.measureText(label).width;
        ctx.fillStyle = "rgba(10,22,48," + (0.86 * t2).toFixed(3) + ")";
        ctx.fillRect(L + 4, ym - 23, lw + 12, 18);
        ctx.fillStyle = "rgba(219,230,243," + t2.toFixed(3) + ")";
        ctx.fillText(label, L + 10, ym - 10);
      }

      // Puntos
      var wob = reduce ? 0 : 1;
      for (var g = 0; g < 6; g++) {
        var list = groups[g], col = PALETTE[g % 3], mixc = g > 2 ? t2 : 0;
        ctx.fillStyle = "rgb(" + Math.round(lerp(col[0], 255, mixc)) + "," + Math.round(lerp(col[1], 130, mixc)) + "," + Math.round(lerp(col[2], 115, mixc)) + ")";
        for (var n = 0; n < list.length; n++) {
          var i = list[n];
          // posición en el relieve, proyectada
          var x = X[i], y = (Y[i] - 0.3) * relief, z = Z[i];
          var xr = x * cy - z * sy, zr = x * sy + z * cy;
          var yr = y * cp + zr * sp, zz = -y * sp + zr * cp;
          var depth = zz + cam; if (depth < 0.5) depth = 0.5;
          var s = focal / depth;
          var ax = ox + xr * s, ay = oy - yr * s;
          var dn = clamp((depth - (cam - 2.7)) / 5.4, 0, 1);
          var aT = 0.92 * (1 - 0.68 * dn) * intro;
          var sT = 1.9 * (1 - 0.42 * dn) * dotScale;
          var px = ax, py = ay, al = aT, sz = sT;
          if (tA > 0) {
            // posición en el gráfico
            var yC = B - (0.06 + D[i] * 0.9) * Hc;
            var yN = yC + G[i] * 0.15 * Hc + wob * Math.sin(time * 1.3 + i) * 3;
            px = lerp(ax, L + U[i] * Wc, tA);
            py = lerp(ay, yN, tA);
            if (t1 > 0) py = lerp(py, yC + JIT[i] * 2.6, t1);
            if (t2 > 0) {
              px = lerp(px, L + FX[i] * Wc, t2);
              py = lerp(py, B - BY[i] * (EF[TR[i]] / 100) * 0.94 * Hc, t2);
            }
            al = lerp(aT, 0.66, tA);
            sz = lerp(sT, 1.5, tA);
          }
          if (al < 0.02) continue;
          ctx.globalAlpha = al;
          ctx.fillRect(px - sz / 2, py - sz / 2, sz, sz);
        }
      }
      ctx.globalAlpha = 1;

      // Red de captura: puntos que toman el dato donde nace y lo envían
      var active = Math.floor(time / 1.5) % nodes.length;
      if (tA < 0.98) {
        var fade = (1 - tA) * intro, P = [], q, e;
        for (q = 0; q < nodes.length; q++) { spot(nodes[q][0], (nodes[q][1] - 0.3) * relief, nodes[q][2]); P.push([SX, SY]); }
        // enlaces
        ctx.lineWidth = 1;
        ctx.strokeStyle = "rgb(66,186,196)";
        ctx.globalAlpha = 0.3 * fade;
        ctx.beginPath();
        for (e = 0; e < links.length; e++) { ctx.moveTo(P[links[e][0]][0], P[links[e][0]][1]); ctx.lineTo(P[links[e][1]][0], P[links[e][1]][1]); }
        ctx.stroke();
        // datos que viajan por los enlaces
        ctx.fillStyle = "rgb(236,250,251)";
        for (e = 0; e < links.length; e++) {
          var pa = P[links[e][0]], pb = P[links[e][1]];
          var tt = reduce ? 0.5 : (time * 0.32 + e * 0.37) % 1;
          ctx.globalAlpha = Math.sin(tt * Math.PI) * 0.95 * fade;
          ctx.fillRect(lerp(pa[0], pb[0], tt) - 1.5, lerp(pa[1], pb[1], tt) - 1.5, 3, 3);
        }
        // registros que suben desde cada punto
        var pr = rng(3);
        for (q = 0; q < nodes.length; q++) {
          for (var w = 0; w < 7; w++) {
            var ph = pr(), r1 = pr(), r2 = pr();
            var age = reduce ? ph : (ph + time * 0.45) % 1;
            spot(nodes[q][0] + (r1 - 0.5) * 0.07, (nodes[q][1] + age * (0.18 + 0.32 * r2) - 0.3) * relief, nodes[q][2] + (r2 - 0.5) * 0.07);
            ctx.globalAlpha = (1 - age) * 0.8 * fade;
            ctx.fillRect(SX - 1, SY - 1, 2, 2);
          }
        }
        // los puntos y sus anillos; el que está transmitiendo se ve más grande
        for (q = 0; q < nodes.length; q++) {
          var on = q === active;
          var pulse = reduce ? 0.35 : (time * 0.55 + q * 0.37) % 1;
          ctx.globalAlpha = fade * (1 - pulse) * (on ? 0.95 : 0.55);
          ctx.strokeStyle = "rgb(66,186,196)"; ctx.lineWidth = on ? 2 : 1.25;
          ctx.beginPath(); ctx.arc(P[q][0], P[q][1], 4 + pulse * (on ? 26 : 15), 0, 6.2832); ctx.stroke();
          ctx.globalAlpha = fade;
          ctx.fillStyle = "#ffffff";
          ctx.beginPath(); ctx.arc(P[q][0], P[q][1], on ? 4.5 : 3, 0, 6.2832); ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
      function spot(x3, y3, z3) {
        var a = x3 * cy - z3 * sy, b = x3 * sy + z3 * cy;
        var c2 = y3 * cp + b * sp, d2 = Math.max(0.5, -y3 * sp + b * cp + cam);
        SX = ox + (a * focal) / d2; SY = oy - (c2 * focal) / d2;
      }

      // Lectura en vivo (simulada)
      var tick = Math.floor(time * 2);
      if (tick !== lastHud) {
        lastHud = tick;
        hudSrc.textContent = SOURCES[active % SOURCES.length];
        hudCount.textContent = miles(49920 + Math.floor(time * 28));
        hudValid.textContent = (98.6 + 0.3 * Math.sin(time * 0.4)).toFixed(1).replace(".", ",") + " %";
      }

      // Textos
      var o0 = 1 - smooth(0.06, 0.14, p);
      var o1 = smooth(0.16, 0.24, p) * (1 - smooth(0.4, 0.47, p));
      var o2 = smooth(0.48, 0.55, p) * (1 - smooth(0.7, 0.76, p));
      var o3 = smooth(0.78, 0.86, p);
      setStage(stages[0], o0, -46 * (1 - o0));
      setStage(stages[1], o1, 26 * (1 - o1));
      setStage(stages[2], o2, 26 * (1 - o2));
      setStage(stages[3], o3, 26 * (1 - o3));
      if (cue) cue.style.opacity = o0.toFixed(3);
      hud.style.opacity = o1.toFixed(3);          // el panel de captura acompaña solo a "Medimos"
      barsEl.style.opacity = smooth(0.88, 0.95, p).toFixed(3);
      if (noteEl) noteEl.style.opacity = (tA * 0.9).toFixed(3);
    }
    var SX = 0, SY = 0;
    var PALETTE = [[19, 167, 179], [66, 186, 196], [170, 232, 237]];

    function frame(now) {
      raf = 0;
      if (!reduce) { time = now / 1000; if (t0 < 0) t0 = time; }
      mx += (tmx - mx) * 0.06; my += (tmy - my) * 0.06;
      readScroll();
      var dt = lastNow ? Math.min(0.05, (now - lastNow) / 1000) : 0.016;
      lastNow = now;
      if (reduce || !pReady) { p = pt; pReady = true; }
      else {
        p += (pt - p) * (1 - Math.exp(-dt / EASE));
        if (Math.abs(pt - p) < 0.0004) p = pt;
      }
      draw();
      var settling = Math.abs(tmx - mx) + Math.abs(tmy - my) > 0.002 || p !== pt;
      if ((!reduce && inView && !document.hidden) || settling) kick();
      else lastNow = 0;
    }
    function kick() { if (!raf) raf = window.requestAnimationFrame(frame); }

    window.addEventListener("scroll", kick, { passive: true });
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", function (e) {
      if (e.pointerType === "touch" || !inView) return;
      tmx = (e.clientX / W - 0.5) * 2; tmy = (e.clientY / H - 0.5) * 2;
      kick();
    }, { passive: true });
    document.addEventListener("visibilitychange", kick);
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (es) { inView = es[0].isIntersecting; kick(); }).observe(story);
    }
    // Si alguien llega con el teclado a los botones del inicio, la página vuelve arriba
    if (heroActions) heroActions.addEventListener("focusin", function () { if (p > 0.05) window.scrollTo(0, story.offsetTop); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(kick);
    resize();
  }

  /* ---------- 2. Niveles: una pila 3D que se arma con el scroll ---------- */
  function initLevels() {
    var sec = document.querySelector(".levels");
    var canvas = byId("levels-canvas");
    if (!sec || !canvas || !canvas.getContext) return;
    var ctx = canvas.getContext("2d");
    var sticky = sec.querySelector(".levels-sticky");
    var items = [].slice.call(sec.querySelectorAll(".levels-list li"));
    var btns = [].slice.call(sec.querySelectorAll(".levels-list button"));
    var NL = 5, GAP = 0.36, SPAN = 4.4, CAM = 7;
    var RGB = [[98, 142, 214], [26, 150, 170], [19, 167, 179], [66, 186, 196], [236, 250, 251]];
    var NAMES = ["1   Datos", "2   Tablero", "3   Portal", "4   Inteligencia", "5   Tiempo real"];
    var W = 0, H = 0, dpr = 1, small = false, U = 200;
    var planes = [], bars = [], screen = [], sphere = [];
    var USERS = [[-0.62, 0.72], [0, 0.84], [0.62, 0.72]];
    var Lv = 0, pre = 0, LvT = 0, preT = 0, sReady = false, lastNow = 0, time = 0, mx = 0, my = 0, tmx = 0, tmy = 0, raf = 0, inView = false, active = -1;
    var PX = 0, PY = 0, PD = 1, ox = 0, oy = 0, focal = 1, camY = 0, cyw = 1, syw = 0, cpt = 1, spt = 0;
    var SX0 = -0.78, SX1 = 0.78, SY0 = 0.05, SY1 = 0.31;

    function rgba(c, a) { return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a.toFixed(3) + ")"; }

    function build() {
      var r = rng(21), n = small ? 26 : 44, a, b, q, j;
      planes = [];
      for (var k = 0; k < NL; k++) {
        var pts = [];
        for (a = 0; a < n; a++) {
          for (b = 0; b < n; b++) {
            var gx = -1 + (2 * a) / (n - 1), gz = -1 + (2 * b) / (n - 1), rad = Math.sqrt(gx * gx + gz * gz);
            pts.push({ x: gx, z: gz, r: rad, s: (gx + gz) / 2, sx: gx + (r() - 0.5) * 2.6, sy: -0.45 - r() * 0.6, sz: gz + (r() - 0.5) * 2.6, d: Math.min(1, rad / 1.41) * 0.45 + r() * 0.2 });
          }
        }
        planes.push(pts);
      }
      // Nivel 2: un gráfico de barras (contorno de cada barra, capa por capa)
      bars = [];
      var hs = [0.16, 0.25, 0.2, 0.32, 0.13, 0.28, 0.22], ring = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];
      for (j = 0; j < hs.length; j++) {
        for (q = 0.015; q <= hs[j] + 0.001; q += 0.027) {
          for (a = 0; a < 8; a++) bars.push({ x: -0.75 + j * 0.25 + ring[a][0] * 0.065, y: q, z: 0.12 + ring[a][1] * 0.065, f: q / 0.32, top: q + 0.027 > hs[j] });
        }
      }
      // Nivel 3: una pantalla con contenido
      screen = [];
      for (q = SX0; q <= SX1 + 0.001; q += 0.03) { screen.push({ x: q, y: SY0, c: 0 }); screen.push({ x: q, y: SY1, c: 0 }); }
      for (q = SY0 + 0.03; q < SY1 - 0.001; q += 0.03) { screen.push({ x: SX0, y: q, c: 0 }); screen.push({ x: SX1, y: q, c: 0 }); }
      [[0.25, 0.5], [0.185, 1.22], [0.12, 0.9]].forEach(function (ln) {
        for (q = SX0 + 0.1; q <= SX0 + 0.1 + ln[1] + 0.001; q += 0.03) screen.push({ x: q, y: ln[0], c: 1 });
      });
      // Nivel 4: una esfera de puntos
      sphere = [];
      var NS = small ? 150 : 260;
      for (j = 0; j < NS; j++) {
        var sy = 1 - (2 * (j + 0.5)) / NS, sr = Math.sqrt(1 - sy * sy), th = j * 2.39996;
        sphere.push([Math.cos(th) * sr, sy, Math.sin(th) * sr]);
      }
    }

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = sticky.clientWidth; H = sticky.clientHeight;
      var was = small;
      small = W < 929;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      U = small ? clamp(Math.min(W * 0.35, H * 0.2), 90, 210) : clamp(Math.min(W * 0.2, H * 0.31), 150, 300);
      if (!planes.length || was !== small) build();
      kick();
    }

    // Igual que en la historia: el scroll fija el destino y el avance lo alcanza suavizado
    function readScroll() {
      var rect = sec.getBoundingClientRect();
      preT = clamp(1 - rect.top / window.innerHeight, 0, 1);
      LvT = clamp(-rect.top / Math.max(1, rect.height - H), 0, 1) * SPAN;
    }

    function proj(x, y, z) {
      y -= camY;
      var xr = x * cyw - z * syw, zr = x * syw + z * cyw;
      var yr = y * cpt + zr * spt, zz = -y * spt + zr * cpt;
      PD = Math.max(0.8, zz + CAM);
      PX = ox + (xr * focal) / PD; PY = oy - (yr * focal) / PD;
    }
    function dot(size, alpha) {
      var s = size * (CAM / PD);
      ctx.globalAlpha = alpha;
      ctx.fillRect(PX - s / 2, PY - s / 2, s, s);
    }
    function quadPath(y) {
      ctx.beginPath();
      proj(-1, y, -1); ctx.moveTo(PX, PY);
      proj(1, y, -1); ctx.lineTo(PX, PY);
      proj(1, y, 1); ctx.lineTo(PX, PY);
      proj(-1, y, 1); ctx.lineTo(PX, PY);
      ctx.closePath();
    }

    function draw() {
      var k, i, j, q, tt = reduce ? 0 : time;
      var ap = [smooth(0.2, 0.95, pre)];
      for (k = 1; k < NL; k++) ap[k] = smooth(k - 0.75, k - 0.1, Lv);
      var act = pre < 0.999 ? 0 : clamp(Math.floor(Lv + 0.5), 0, NL - 1);
      var grown = clamp(Lv, 0, NL - 1) / (NL - 1);
      var base = small ? 1.6 : 2;
      var sweep = reduce ? 9 : ((tt * 0.42) % 2.4) - 1.2;   // franja de luz que recorre el plano activo

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      // Cámara: gira y sube con la pila
      var yaw = -0.8 + 0.36 * grown + (reduce ? 0 : 0.07 * Math.sin(time * 0.13)) + mx * 0.2, pitch = 0.42 + my * 0.06;
      cyw = Math.cos(yaw); syw = Math.sin(yaw); cpt = Math.cos(pitch); spt = Math.sin(pitch);
      camY = GAP * 2 * grown;
      focal = U * lerp(1.14, 0.94, grown) * CAM;
      ox = W * (small ? 0.5 : 0.62); oy = H * (small ? 0.7 : 0.54);

      for (k = 0; k < NL; k++) {
        var a = ap[k];
        if (a <= 0.002) continue;
        var pts = planes[k], on = k === act, lum = on ? 1 : 0.5, yk = k * GAP, c = RGB[k], solid = smooth(0.55, 1, a);

        // lámina del nivel
        quadPath(yk);
        ctx.globalAlpha = 1;
        ctx.fillStyle = rgba(c, (on ? 0.1 : 0.045) * solid);
        ctx.fill();

        // puntos del plano: llegan desordenados y quedan en grilla
        ctx.fillStyle = "rgb(" + c[0] + "," + c[1] + "," + c[2] + ")";
        for (i = 0; i < pts.length; i++) {
          q = pts[i];
          var e = smooth(q.d, q.d + 0.35, a);
          if (e <= 0.01) continue;
          var wave = k === 4 ? 0.04 * Math.sin(q.r * 8 - tt * 3.2) * a : 0;
          proj(lerp(q.sx, q.x, e), lerp(yk + q.sy, yk + wave, e), lerp(q.sz, q.z, e));
          var glow = on ? Math.max(0, 1 - Math.abs(q.s - sweep) / 0.16) : 0;
          dot(base * (1 + 0.5 * glow), e * Math.min(1, lum * clamp(1.9 - PD / CAM, 0.5, 1) * 0.8 + glow * 0.5));
        }

        if (k === 1) {                               // barras que crecen
          var grow = smooth(0.45, 1, a);
          for (i = 0; i < bars.length; i++) {
            q = bars[i];
            if (q.f > grow * 1.02) continue;
            proj(q.x, yk + q.y, q.z);
            ctx.fillStyle = q.top ? "#ffffff" : "rgb(120,214,222)";
            dot(base * 0.95, on ? 1 : 0.55);
          }
        } else if (k === 2) {                        // pantalla que se dibuja, una alerta y tres usuarios
          var rev = smooth(0.4, 1, a);
          for (i = 0; i < screen.length; i++) {
            q = screen[i];
            var u = (q.x - SX0) / (SX1 - SX0);
            if ((q.c ? 0.3 + 0.7 * u : 0.6 * u) > rev) continue;
            proj(q.x, yk + q.y, 0);
            ctx.fillStyle = q.c ? "#ffffff" : "rgb(130,220,228)";
            dot(base * 0.95, (on ? 1 : 0.55) * (q.c ? 0.9 : 1));
          }
          if (rev > 0.95) {
            ctx.lineWidth = 1;
            for (j = 0; j < USERS.length; j++) {
              proj(USERS[j][0] * 0.45, yk + SY0, 0); var hx = PX, hy = PY;
              proj(USERS[j][0], yk, USERS[j][1]);
              ctx.strokeStyle = "rgb(66,186,196)"; ctx.globalAlpha = on ? 0.45 : 0.2;
              ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(PX, PY); ctx.stroke();
              var up = reduce ? 0.4 : (tt * 0.6 + j * 0.33) % 1;
              ctx.globalAlpha = (1 - up) * (on ? 0.8 : 0.35);
              ctx.beginPath(); ctx.arc(PX, PY, 3 + up * 9, 0, 6.2832); ctx.stroke();
              ctx.fillStyle = "#ffffff"; ctx.globalAlpha = on ? 1 : 0.5;
              ctx.beginPath(); ctx.arc(PX, PY, 2.6, 0, 6.2832); ctx.fill();
            }
            var pl = reduce ? 0.4 : (tt * 0.8) % 1;
            proj(SX1 - 0.08, yk + SY1 - 0.06, 0);
            ctx.strokeStyle = "rgb(255,130,115)"; ctx.lineWidth = 1.5;
            ctx.globalAlpha = (1 - pl) * (on ? 0.9 : 0.45);
            ctx.beginPath(); ctx.arc(PX, PY, 3 + pl * 11, 0, 6.2832); ctx.stroke();
            ctx.fillStyle = "rgb(255,130,115)"; ctx.globalAlpha = on ? 1 : 0.55;
            ctx.beginPath(); ctx.arc(PX, PY, 3, 0, 6.2832); ctx.fill();
          }
        } else if (k === 3) {                        // esfera que gira, con brillo y una órbita
          var sa = smooth(0.4, 1, a), R = 0.15 * sa, cyS = yk + 0.19, ang = tt * 0.5, ca = Math.cos(ang), sn = Math.sin(ang);
          proj(0, cyS, 0);
          var dC = PD, gr = (R * focal) / PD;
          if (gr > 2) {
            var gl = ctx.createRadialGradient(PX, PY, 0, PX, PY, gr * 2.4);
            gl.addColorStop(0, "rgba(66,186,196," + (on ? 0.34 : 0.14) + ")");
            gl.addColorStop(1, "rgba(66,186,196,0)");
            ctx.globalAlpha = sa; ctx.fillStyle = gl;
            ctx.beginPath(); ctx.arc(PX, PY, gr * 2.4, 0, 6.2832); ctx.fill();
          }
          ctx.fillStyle = "#ffffff";
          for (i = 0; i < sphere.length; i++) {
            q = sphere[i];
            proj((q[0] * ca - q[2] * sn) * R, cyS + q[1] * R, (q[0] * sn + q[2] * ca) * R);
            dot(base * 0.85, sa * (PD > dC ? 0.3 : 1) * (on ? 1 : 0.6));
          }
          ctx.fillStyle = "rgb(120,214,222)";
          for (i = 0; i < 56; i++) {
            var ph = (i / 56) * 6.2832 - tt * 0.35;
            proj(Math.cos(ph) * 0.25 * sa, cyS + Math.sin(ph) * 0.07 * sa, Math.sin(ph) * 0.25 * sa);
            dot(base * 0.75, sa * 0.75 * (on ? 1 : 0.5));
          }
        } else if (k === 4) {                        // antena que emite
          var hgt = smooth(0.4, 1, a) * 0.3;
          proj(0, yk, 0); var bx0 = PX, by0 = PY;
          proj(0, yk + hgt, 0);
          ctx.strokeStyle = "rgb(236,250,251)"; ctx.lineWidth = 1.5; ctx.globalAlpha = 0.6 * a;
          ctx.beginPath(); ctx.moveTo(bx0, by0); ctx.lineTo(PX, PY); ctx.stroke();
          for (j = 0; j < 2; j++) {
            var pu = reduce ? 0.3 + j * 0.4 : (tt * 0.7 + j * 0.5) % 1;
            ctx.globalAlpha = (1 - pu) * 0.8 * a; ctx.lineWidth = 1.5;
            ctx.beginPath(); ctx.arc(PX, PY, 4 + pu * 30, 0, 6.2832); ctx.stroke();
          }
          ctx.fillStyle = "#ffffff"; ctx.globalAlpha = a;
          ctx.beginPath(); ctx.arc(PX, PY, 4, 0, 6.2832); ctx.fill();
        }

        // borde de la lámina
        quadPath(yk);
        ctx.globalAlpha = 1; ctx.lineWidth = 1;
        ctx.strokeStyle = rgba(c, (on ? 0.7 : 0.28) * solid);
        ctx.stroke();
      }

      // El dato sube por el centro de la pila
      var top = 0;
      for (k = 1; k < NL; k++) if (ap[k] > 0.5) top = k;
      if (top > 0) {
        proj(0, 0, 0); var cx0 = PX, cy0 = PY;
        proj(0, top * GAP, 0);
        ctx.strokeStyle = "rgb(66,186,196)"; ctx.lineWidth = 1; ctx.globalAlpha = 0.35;
        ctx.beginPath(); ctx.moveTo(cx0, cy0); ctx.lineTo(PX, PY); ctx.stroke();
        ctx.fillStyle = "#ffffff";
        for (j = 0; j < 5; j++) {
          var f = reduce ? (j + 0.5) / 5 : (tt * 0.3 + j / 5) % 1;
          proj(0, f * top * GAP, 0);
          dot(3.2, Math.sin(f * Math.PI) * 0.95);
        }
      }

      // Nombre de cada nivel junto a su lámina
      if (!small) {
        for (k = 0; k < NL; k++) {
          if (ap[k] < 0.3) continue;
          var bx = -1e9, by = 0;
          for (j = 0; j < 4; j++) {
            proj(j < 2 ? 1 : -1, k * GAP, j % 2 ? 1 : -1);
            if (PX > bx) { bx = PX; by = PY; }
          }
          ctx.font = (k === act ? "600 " : "500 ") + "13px Inter, system-ui, sans-serif";
          ctx.fillStyle = k === act ? "#ffffff" : "rgb(157,177,204)";
          ctx.globalAlpha = smooth(0.3, 0.8, ap[k]);
          ctx.fillText(NAMES[k], bx + 14, by + 4);
        }
      }
      ctx.globalAlpha = 1;

      if (act !== active) {
        active = act;
        items.forEach(function (li, n) {
          li.classList.toggle("is-on", n <= act);
          li.classList.toggle("is-active", n === act);
          if (n === act) btns[n].setAttribute("aria-current", "step"); else btns[n].removeAttribute("aria-current");
        });
      }
    }

    function frame(now) {
      raf = 0;
      if (!reduce) time = now / 1000;
      mx += (tmx - mx) * 0.06; my += (tmy - my) * 0.06;
      readScroll();
      var dt = lastNow ? Math.min(0.05, (now - lastNow) / 1000) : 0.016;
      lastNow = now;
      if (reduce || !sReady) { pre = preT; Lv = LvT; sReady = true; }
      else {
        var k = 1 - Math.exp(-dt / EASE);
        pre += (preT - pre) * k; Lv += (LvT - Lv) * k;
        if (Math.abs(preT - pre) < 0.0005) pre = preT;
        if (Math.abs(LvT - Lv) < 0.0015) Lv = LvT;
      }
      draw();
      var settling = Math.abs(tmx - mx) + Math.abs(tmy - my) > 0.002 || pre !== preT || Lv !== LvT;
      if ((!reduce && inView && !document.hidden) || settling) kick();
      else lastNow = 0;
    }
    function kick() { if (!raf) raf = window.requestAnimationFrame(frame); }

    btns.forEach(function (b, n) {
      b.addEventListener("click", function () {
        var top = sec.getBoundingClientRect().top + window.pageYOffset;
        var y = top + (n === 0 ? 0 : (n + 0.02) / SPAN) * (sec.offsetHeight - H);
        window.scrollTo({ top: y, behavior: reduce ? "auto" : "smooth" });
      });
    });
    window.addEventListener("scroll", kick, { passive: true });
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", function (e) {
      if (e.pointerType === "touch" || !inView) return;
      tmx = (e.clientX / W - 0.5) * 2; tmy = (e.clientY / H - 0.5) * 2;
      kick();
    }, { passive: true });
    document.addEventListener("visibilitychange", kick);
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (es) { inView = es[0].isIntersecting; kick(); }).observe(sec);
    } else { inView = true; }
    resize();
  }

  /* ---------- 3. Contacto: el logo hecho de puntos, que se aparta del cursor ---------- */
  var LOGO = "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";                        // x, y y color de cada punto del logo (generado desde el PNG)
  var LOGO_W = 693, LOGO_H = 203;
  function initLogo() {
    var sec = document.querySelector(".contact");
    var canvas = byId("logo-canvas");
    var slot = sec && sec.querySelector(".logo-slot");
    if (!sec || !canvas || !slot || !canvas.getContext || !window.atob) return;
    var ctx = canvas.getContext("2d");
    var raw = window.atob(LOGO), n = Math.floor(raw.length / 3), r = rng(5);
    var P = [];
    for (var i = 0; i < n; i++) {
      var c0 = raw.charCodeAt(3 * i), c1 = raw.charCodeAt(3 * i + 1), c2 = raw.charCodeAt(3 * i + 2);
      P.push({ u: (c0 | ((c1 & 3) << 8)) / LOGO_W, v: c2 / LOGO_H, teal: c1 >> 7, a: r(), b: r(), d: r() * 0.4, ph: r() * 6.28, x: 0, y: 0, vx: 0, vy: 0, gx: 0, gy: 0, sx: 0, sy: 0 });
    }
    var W = 0, H = 0, dpr = 1, size = 2, raf = 0, inView = false, time = 0, placed = false;
    var ptr = { x: 0, y: 0, on: false };

    function layout() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = sec.clientWidth; H = sec.clientHeight;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      var sr = slot.getBoundingClientRect(), br = sec.getBoundingClientRect();
      var lw = sr.width, lh = lw * (LOGO_H / LOGO_W), lx = sr.left - br.left, ly = sr.top - br.top + (sr.height - lh) / 2;
      size = clamp(lw / 250, 1.5, 2.3);
      for (var i = 0; i < P.length; i++) {
        var q = P[i];
        q.gx = lx + q.u * lw; q.gy = ly + q.v * lh;
        q.sx = q.a * W; q.sy = q.b * H;
        if (!placed) { q.x = q.sx; q.y = q.sy; }
      }
      placed = true;
      slot.classList.add("is-live");
      kick();
    }

    function frame(now) {
      raf = 0;
      if (!reduce) time = now / 1000;
      var rect = sec.getBoundingClientRect(), vh = window.innerHeight;
      var f = smooth(0.25, 0.95, clamp((vh - rect.top) / (vh * 0.9), 0, 1));
      var moving = false, R = Math.max(70, size * 48), R2 = R * R;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      for (var pass = 0; pass < 2; pass++) {
        ctx.fillStyle = pass ? "rgb(66,186,196)" : "rgb(240,250,252)";
        for (var i = 0; i < P.length; i++) {
          var q = P[i];
          if (q.teal !== pass) continue;
          var e = smooth(q.d, q.d + 0.6, f);
          var tx = lerp(q.sx, q.gx, e), ty = lerp(q.sy, q.gy, e);
          if (reduce) { q.x = tx; q.y = ty; }
          else if (pass === (q.teal ? 1 : 0)) {
            tx += Math.sin(time * 0.9 + q.ph) * 0.5; ty += Math.cos(time * 0.8 + q.ph) * 0.5;
            var ax = (tx - q.x) * 0.075, ay = (ty - q.y) * 0.075;
            if (ptr.on) {
              var dx = q.x - ptr.x, dy = q.y - ptr.y, d2 = dx * dx + dy * dy;
              if (d2 < R2) { var d = Math.sqrt(d2) || 1, push = (1 - d / R) * 3.4; ax += (dx / d) * push; ay += (dy / d) * push; }
            }
            q.vx = (q.vx + ax) * 0.84; q.vy = (q.vy + ay) * 0.84;
            q.x += q.vx; q.y += q.vy;
            if (Math.abs(q.vx) + Math.abs(q.vy) > 0.05) moving = true;
          }
          ctx.globalAlpha = 0.22 + 0.78 * e;
          ctx.fillRect(q.x - size / 2, q.y - size / 2, size, size);
        }
      }
      ctx.globalAlpha = 1;
      if ((!reduce && inView && !document.hidden) || moving) kick();
    }
    function kick() { if (!raf) raf = window.requestAnimationFrame(frame); }

    sec.addEventListener("pointermove", function (e) {
      var br = sec.getBoundingClientRect();
      ptr.x = e.clientX - br.left; ptr.y = e.clientY - br.top; ptr.on = true;
      kick();
    }, { passive: true });
    sec.addEventListener("pointerdown", function (e) {
      var br = sec.getBoundingClientRect();
      ptr.x = e.clientX - br.left; ptr.y = e.clientY - br.top; ptr.on = true;
      kick();
    }, { passive: true });
    sec.addEventListener("pointerleave", function () { ptr.on = false; });
    sec.addEventListener("pointercancel", function () { ptr.on = false; });
    window.addEventListener("scroll", kick, { passive: true });
    window.addEventListener("resize", layout);
    document.addEventListener("visibilitychange", kick);
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (es) { inView = es[0].isIntersecting; kick(); }).observe(sec);
    } else { inView = true; }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
    window.addEventListener("load", layout);
    layout();
  }

  /* ---------- 4. Detalles ---------- */
  // Cifras que cuentan hasta su valor cuando entran en pantalla
  function initCount() {
    var els = document.querySelectorAll("[data-count]");
    if (!els.length || reduce || !("IntersectionObserver" in window)) return;
    function show(el, v) { el.textContent = (el.getAttribute("data-prefix") || "") + miles(Math.round(v)) + (el.getAttribute("data-suffix") || ""); }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        io.unobserve(en.target);
        var el = en.target, to = +el.getAttribute("data-count"), t0 = 0;
        function step(now) {
          if (!t0) t0 = now;
          var k = Math.min(1, (now - t0) / 1400);
          show(el, to * (1 - Math.pow(1 - k, 3)));
          if (k < 1) window.requestAnimationFrame(step);
        }
        show(el, 0);
        window.requestAnimationFrame(step);
      });
    }, { threshold: 0.6 });
    [].forEach.call(els, function (el) { io.observe(el); });
  }
  function initReveal() {
    var els = document.querySelectorAll("[data-reveal]");
    if (reduce || !("IntersectionObserver" in window)) {
      [].forEach.call(els, function (el) { el.classList.add("is-in"); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); } });
    }, { rootMargin: "0px 0px -12% 0px" });
    [].forEach.call(els, function (el) { io.observe(el); });
  }

  /* ---------- Menú en pantallas angostas ---------- */
  function initMenu() {
    var nav = document.querySelector(".nav");
    var btn = nav && nav.querySelector(".nav-toggle");
    var menu = byId("nav-menu");
    if (!btn || !menu) return;
    var label = btn.querySelector("span");
    function set(open) {
      nav.classList.toggle("is-open", open);
      btn.setAttribute("aria-expanded", open ? "true" : "false");
      if (label) label.textContent = open ? "Cerrar" : "Menú";
    }
    btn.addEventListener("click", function () { set(!nav.classList.contains("is-open")); });
    menu.addEventListener("click", function (e) { if (e.target.closest && e.target.closest("a")) set(false); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && nav.classList.contains("is-open")) { set(false); btn.focus(); } });
    window.addEventListener("resize", function () { if (window.innerWidth > 928) set(false); });
  }

  initMenu();
  initStory();
  initLevels();
  initLogo();
  initCount();
  initReveal();
})();
