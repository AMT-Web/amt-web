/* AMT · fondo de la página de acceso (sin dependencias)
   Un valle de puntos en 3D con un camino al fondo: el mismo relieve del inicio.
   Un punto de medición recorre el camino y lee una señal: donde la señal es
   inestable aparece una nube de ruido. Detrás deja dibujada la lectura y, al
   borde, el estado de cada tramo. El cursor (o el dedo) estabiliza el camino:
   donde pasa, el ruido baja.
   El fondo acompaña al formulario: un barrido mientras verifica y un destello
   si el ingreso no resulta.
   Todos los datos son inventados para la simulación: no corresponden a ninguna
   medición real. Con "reducir movimiento" se dibuja un solo cuadro y no hay
   interacción. */
(function () {
  "use strict";
  var canvas = document.getElementById("portal-bg");
  if (!canvas || !canvas.getContext) return;
  var ctx = canvas.getContext("2d");
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  function byId(id) { return document.getElementById(id); }

  /* ---------- Utilidades ---------- */
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function miles(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, "."); }   // 12480 → "12.480"
  function smooth(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function rng(seed) {
    return function () {
      seed = (seed + 0x6d2b79f5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- Relieve: el valle del inicio, con el camino por el fondo ---------- */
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
  var XMIN = -1.7, XMAX = 3.9, ZMAX = 2.9, CAM = 5.3;   // el valle se extiende más hacia un lado para llenar la pantalla
  var Z0 = -ZMAX * 0.97, Z1 = ZMAX * 0.97;       // parte del camino que se recorre: la que queda dentro de la pantalla
  function roadZ(u) { return Z0 + (Z1 - Z0) * Math.pow(u, 1.4); }   // el exponente compensa la perspectiva

  /* ---------- Simulación de una medición (valores inventados: nada viene de una medición real) ---------- */
  var NIVEL0 = [92, 84, 71, 44, 88, 77];         // estabilidad de la señal con que parte cada tramo (0 a 100)
  var TRAMOS = "ABCDEF";                         // nombre genérico de cada tramo
  var META = 70, NT = 6, PER = 28, NC = NT * PER; // bajo la meta el tramo está fuera de rango; 28 celdas por tramo
  var REG_PASADA = 2400;                         // registros que suma una pasada completa
  var nivel0 = new Float32Array(NC);             // estado al que vuelve cada celda
  var nivel = new Float32Array(NC);              // estado actual (sube al estabilizar)
  var meas = new Float32Array(NC);               // última lectura registrada
  var fresh = new Float32Array(NC);              // ajuste recién aplicado (destello)
  var nivelTramo = NIVEL0.slice();               // último nivel medido de cada tramo
  (function () {
    for (var i = 0; i < NC; i++) {
      var x = ((i + 0.5) / NC) * NT, k = Math.floor(x), t = x - k, v = NIVEL0[k];
      if (t < 0.2 && k > 0) v = lerp(NIVEL0[k - 1], NIVEL0[k], smooth(0, 1, 0.5 + t / 0.4));
      else if (t > 0.8 && k < NT - 1) v = lerp(NIVEL0[k], NIVEL0[k + 1], smooth(0, 1, (t - 0.8) / 0.4));
      nivel0[i] = nivel[i] = meas[i] = v;
    }
  })();
  function ruido(e) { return clamp((100 - e) / 60, 0, 1); }   // ruido relativo de la señal para un nivel de estabilidad
  function estado(e) { return e >= 90 ? "Estable" : e >= 80 ? "En rango" : e >= META ? "En observación" : "Fuera de rango"; }

  /* ---------- Estado ---------- */
  // Encuadre: en pantallas anchas el camino queda a la izquierda de la tarjeta; en angostas, en una franja sobre ella
  var VISTA_ANCHA = { yaw: 0.47, pitch: 0.6, ox: 0.23, oy: 0.78, uw: 0.23, uh: 0.33 };
  var VISTA_ANGOSTA = { yaw: 1.2, pitch: 0.68, ox: 0.5, oy: 0.2, uw: 0.66, uh: 0.2 };
  var vista = VISTA_ANCHA;
  var W = 0, H = 0, dpr = 1, small = false, unit = 1, focal = 1, ox = 0, oy = 0, dot = 1;
  var tarjeta = null, ocupadas = [];           // zonas de la interfaz: el fondo no escribe debajo de ellas
  var quality = 1;                               // baja sola si el equipo no alcanza a dibujar a tiempo
  var count = 0, PX, PY, PZ, PE, PG;             // puntos del relieve: posición, borde y tono
  var AX, AY, AS, NEXT;                          // proyección de cada punto y lista por lote
  var NA = 8, HEAD = new Int32Array(3 * NA);     // lotes: 3 tonos × 8 niveles de transparencia
  var RWX = new Float32Array(NC), RWY = new Float32Array(NC), RWZ = new Float32Array(NC);   // camino en el relieve
  var RX = new Float32Array(NC), RY = new Float32Array(NC), RD = new Float32Array(NC);      // camino en pantalla
  var JIT = new Float32Array(NC * 3);
  var time = 0, last = 0, t0 = -1, raf = 0;
  var veh = 0.12, lastCell = -1;                 // avance del punto de medición (0 a 1)
  var mx = 0, my = 0, tmx = 0, tmy = 0;          // giro de la cámara con el cursor
  var ptr = { x: -9999, y: -9999, on: false, touch: false, golpe: false, fin: 0 };
  var ajustando = false, yaAjusto = false;
  var busy = false, sweep = -1, flash = 0;       // acompañan al formulario
  var marcas = [];                               // marcas del ajuste
  var cy = 1, sy = 0, cp = 1, sp = 0, SX = 0, SY = 0, SD = 1;
  var PALETTE = [[19, 167, 179], [66, 186, 196], [170, 232, 237]];
  var STN = [[0.14, 0.42], [0.4, 0.46], [0.63, 0.44], [0.86, 0.4]];   // puntos de captura: avance y distancia al camino
  var SWX = [], SWY = [], SWZ = [];
  var hint = byId("portal-hint");
  var simTramo = byId("sim-tramo"), simLectura = byId("sim-lectura"), simEstado = byId("sim-estado"), simReg = byId("sim-registros");
  var hudT = -1, lectura = 164, registros = veh * REG_PASADA;

  (function () { var r = rng(19); for (var i = 0; i < NC * 3; i++) JIT[i] = r() - 0.5; })();

  // Ubica el recorrido en la parte del camino que se ve con este encuadre
  function camino() {
    var i, z, x, a = -ZMAX * 0.97, b = ZMAX * 0.9, desde = 0, dentro = false, mejor = 0, fin = ZMAX * 0.9;
    cy = Math.cos(vista.yaw); sy = Math.sin(vista.yaw); cp = Math.cos(vista.pitch); sp = Math.sin(vista.pitch);
    for (z = -ZMAX * 0.97; z <= fin; z += 0.02) {
      x = valleyX(z); spot(x, height(x, z) - 0.3, z);
      var seVe = SX > -40 && SX < W + 40 && SY > 30 && SY < H + 50 &&
        !(tarjeta && SX > tarjeta.left - 10 && SX < tarjeta.right + 10 && SY > tarjeta.top - 8 && SY < tarjeta.bottom + 10);
      if (seVe && !dentro) { dentro = true; desde = z; }
      if (dentro && (!seVe || z + 0.02 > fin)) {
        dentro = false;
        if (z - desde > mejor) { mejor = z - desde; a = desde; b = z; }
      }
    }
    if (mejor < 0.8) { a = -ZMAX * 0.97; b = fin; }
    Z0 = a; Z1 = b;
    for (i = 0; i < NC; i++) {
      z = roadZ((i + 0.5) / NC); x = valleyX(z);
      RWX[i] = x; RWZ[i] = z; RWY[i] = height(x, z) + 0.02;
    }
    SWX.length = SWY.length = SWZ.length = 0;
    for (i = 0; i < STN.length; i++) {
      z = roadZ(STN[i][0]); x = valleyX(z) + STN[i][1];
      SWX.push(x); SWZ.push(z); SWY.push(height(x, z) + 0.05);
    }
  }

  function build() {
    var r = rng(7);
    var gx = Math.round((small ? 150 : 268) * quality), gz = Math.round((small ? 78 : 90) * quality);
    var xmax = small ? 2.3 : XMAX;
    count = gx * gz;
    PX = new Float32Array(count); PY = new Float32Array(count); PZ = new Float32Array(count);
    PE = new Float32Array(count); PG = new Uint8Array(count);
    AX = new Float32Array(count); AY = new Float32Array(count); AS = new Float32Array(count);
    NEXT = new Int32Array(count);
    var k = 0;
    for (var a = 0; a < gz; a++) {
      var z = (-1 + (2 * (a + 0.5)) / gz) * ZMAX;
      for (var b = 0; b < gx; b++) {
        var x = XMIN + ((b + 0.5 + (r() - 0.5) * 0.5) / gx) * (xmax - XMIN), y = height(x, z);
        PX[k] = x; PY[k] = y; PZ[k] = z;
        // el borde de la lámina se disuelve en vez de cortarse
        PE[k] = clamp(Math.min(x - XMIN, xmax - x) / 0.5, 0, 1) * clamp((1 - Math.abs(z) / ZMAX) / 0.16, 0, 1);
        PG[k] = y < 0.2 ? 0 : y < 0.5 ? 1 : 2;
        k++;
      }
    }
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    var was = small;
    small = W < 700;
    vista = small ? VISTA_ANGOSTA : VISTA_ANCHA;
    unit = Math.max(W * vista.uw, H * vista.uh);
    focal = unit * 4.7;
    ox = W * vista.ox; oy = H * vista.oy;
    dot = clamp(unit / 300, 0.9, 1.3);
    if (!PX || was !== small) build();
    zonas();
    camino();
    kick();
  }

  function zonas() {
    var a = document.querySelector(".portal-card");
    tarjeta = a ? a.getBoundingClientRect() : null;
    ocupadas = [].map.call(document.querySelectorAll(".portal-card, .portal-quotes, .footer p, .portal-hud, .nav"), function (el) { return el.getBoundingClientRect(); });
  }
  function tapada(x, y, w, h) {
    for (var k = 0; k < ocupadas.length; k++) {
      var r = ocupadas[k];
      if (r.width && x < r.right + 8 && x + w > r.left - 8 && y < r.bottom + 8 && y + h > r.top - 8) return true;
    }
    return false;
  }

  function spot(x, y, z) {
    var a = x * cy - z * sy, b = x * sy + z * cy;
    var c = y * cp + b * sp, d = -y * sp + b * cp + CAM;
    if (d < 0.5) d = 0.5;
    SD = d; SX = ox + (a * focal) / d; SY = oy - (c * focal) / d;
  }

  /* ---------- Avance de la simulación ---------- */
  function medir(k) {
    meas[k] = nivel[k];
    if ((k + 1) % PER === 0) {                   // terminó un tramo: queda su nivel
      var tr = (k + 1) / PER - 1, s = 0;
      for (var j = tr * PER; j <= k; j++) s += meas[j];
      nivelTramo[tr] = s / PER;
    }
  }

  function step(dt) {
    var i;
    mx += (tmx - mx) * 0.06; my += (tmy - my) * 0.06;
    if (reduce) {                                // cuadro fijo: el punto queda a mitad del tramo fuera de rango
      veh = 0.58; lastCell = Math.floor(veh * NC);
      lectura = Math.round(55 + ruido(nivel[lastCell]) * 820);
      return;
    }

    // el ajuste se pierde de a poco y cada celda vuelve a su estado
    var kRel = 1 - Math.exp(-dt / 46), kFresh = Math.exp(-dt / 1.2);
    for (i = 0; i < NC; i++) { nivel[i] += (nivel0[i] - nivel[i]) * kRel; fresh[i] *= kFresh; }

    // ajuste con el cursor o el dedo (un toque sigue actuando un instante después de levantar el dedo)
    ajustando = false;
    if (ptr.fin && time >= ptr.fin) { ptr.on = false; ptr.fin = 0; }
    if (ptr.on) {
      var R = ptr.touch ? 92 : 66, R2 = R * R, fuerza = ptr.golpe ? 40 : 7;
      for (i = 0; i < NC; i++) {
        var dx = RX[i] - ptr.x, dy = RY[i] - ptr.y, d2 = dx * dx + dy * dy;
        if (d2 < R2) {
          var g = 1 - Math.sqrt(d2) / R;
          nivel[i] += (97 - nivel[i]) * (1 - Math.exp(-dt * fuerza * g));
          if (g > fresh[i]) fresh[i] = g;
          ajustando = true;
        }
      }
      ptr.golpe = false;
      if (ajustando) {
        if (marcas.length < 70) {
          for (i = 0; i < 2; i++) marcas.push({ x: ptr.x + (Math.random() - 0.5) * R, y: ptr.y - 14 - Math.random() * 26, vx: (Math.random() - 0.5) * 30, vy: 60 + Math.random() * 90, a: 1 });
        }
        if (!yaAjusto) { yaAjusto = true; if (hint) hint.classList.add("is-done"); }
      }
    }
    for (i = marcas.length - 1; i >= 0; i--) {
      var q = marcas[i];
      q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 260 * dt; q.a -= dt * 2.1;
      if (q.a <= 0) marcas.splice(i, 1);
    }

    // el punto de medición avanza y va registrando la lectura de cada celda
    var avance = 0.034 * (busy ? 2.2 : 1) * dt;
    veh += avance; registros += avance * REG_PASADA;
    if (veh >= 1) veh -= 1;
    var c = Math.min(NC - 1, Math.floor(veh * NC));
    if (c !== lastCell) {
      var k = lastCell < 0 ? (c + NC - 1) % NC : lastCell, guard = 0;
      while (k !== c && guard++ < NC) { k = (k + 1) % NC; medir(k); }
      lastCell = c;
    }

    if (busy) sweep = (sweep < 0 ? 0 : sweep + dt / 1.15) % 1; else sweep = -1;
    flash *= Math.exp(-dt / 0.45);

    // lectura del panel, cinco veces por segundo
    if (time - hudT > 0.2) {
      hudT = time;
      var e = nivel[c];
      lectura = Math.round(55 + ruido(e) * 820 * (1 + 0.07 * Math.sin(time * 2.7) + 0.05 * Math.sin(time * 7.3 + c)));
      if (simTramo) {
        simTramo.textContent = TRAMOS.charAt(Math.floor(c / PER));
        simLectura.textContent = lectura;
        simEstado.textContent = estado(e);
        simEstado.classList.toggle("is-low", e < META);
        simReg.textContent = miles(Math.floor(registros));
      }
    }
  }

  /* ---------- Dibujo ---------- */
  function draw() {
    var i, b, d, s, al, sz, w;
    var intro = reduce || t0 < 0 ? 1 : smooth(0, 1.8, time - t0);
    var relief = intro;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // Cámara: deriva lenta y un giro leve con el cursor
    var yaw = vista.yaw + (reduce ? 0 : 0.07 * Math.sin(time * 0.11)) + mx * 0.14;
    var pitch = vista.pitch + my * 0.06;
    cy = Math.cos(yaw); sy = Math.sin(yaw); cp = Math.cos(pitch); sp = Math.sin(pitch);

    // 1. Relieve, por lotes de tono y transparencia
    for (b = 0; b < HEAD.length; b++) HEAD[b] = -1;
    var zs = sweep >= 0 ? lerp(-ZMAX * 1.1, ZMAX * 1.1, sweep) : 1e9;   // barrido: del primer plano al fondo
    for (i = 0; i < count; i++) {
      var x = PX[i], y = (PY[i] - 0.3) * relief, z = PZ[i];
      var xr = x * cy - z * sy, zr = x * sy + z * cy;
      var yr = y * cp + zr * sp;
      d = -y * sp + zr * cp + CAM;
      if (d < 0.5) continue;
      s = focal / d;
      var ax = ox + xr * s, ay = oy - yr * s;
      if (ax < -6 || ax > W + 6 || ay < -6 || ay > H + 6) continue;
      var dn = clamp((d - (CAM - 2.7)) / 5.4, 0, 1);
      al = 0.9 * (1 - 0.7 * dn) * PE[i] * intro;
      sz = 2 * (1 - 0.45 * dn) * dot;
      if (zs < 1e8) {
        w = 1 - Math.abs(z - zs) / 0.36;
        if (w > 0) { al = Math.min(1, al + 0.55 * w * PE[i]); sz *= 1 + 0.5 * w; }
      }
      if (al < 0.03) continue;
      b = PG[i] * NA + Math.min(NA - 1, Math.floor(al * NA));
      AX[i] = ax; AY[i] = ay; AS[i] = sz;
      NEXT[i] = HEAD[b]; HEAD[b] = i;
    }
    for (b = 0; b < HEAD.length; b++) {
      i = HEAD[b];
      if (i < 0) continue;
      var col = PALETTE[Math.floor(b / NA)];
      ctx.fillStyle = "rgb(" + col[0] + "," + col[1] + "," + col[2] + ")";
      ctx.globalAlpha = ((b % NA) + 0.5) / NA;
      while (i >= 0) { sz = AS[i]; ctx.fillRect(AX[i] - sz / 2, AY[i] - sz / 2, sz, sz); i = NEXT[i]; }
    }
    ctx.globalAlpha = 1;

    // 2. Camino: pálido; el tramo fuera de rango tira a cálido y el estable a turquesa, con un brillo mientras el ajuste es reciente
    var cv = Math.min(NC - 1, Math.floor(veh * NC));
    for (i = 0; i < NC; i++) {
      spot(RWX[i], (RWY[i] - 0.3) * relief, RWZ[i]);
      RX[i] = SX; RY[i] = SY; RD[i] = SD;
    }
    for (i = 0; i < NC; i++) {
      var e = nivel[i], dnr = clamp((RD[i] - (CAM - 2.7)) / 5.4, 0, 1);
      var inest = smooth(META, 46, e), estab = smooth(84, 96, e), fr = fresh[i];
      var cr = lerp(lerp(214, 255, inest), 66, estab), cg = lerp(lerp(232, 150, inest), 186, estab), cb = lerp(lerp(238, 132, inest), 196, estab);
      ctx.fillStyle = "rgb(" + Math.round(cr) + "," + Math.round(cg) + "," + Math.round(cb) + ")";
      al = (0.78 - 0.5 * dnr) * intro;
      sz = (2.1 + 0.3 * estab + 1.5 * fr) * (1 - 0.4 * dnr) * dot;
      var nx = i < NC - 1 ? RX[i + 1] - RX[i] : RX[i] - RX[i - 1], ny = i < NC - 1 ? RY[i + 1] - RY[i] : RY[i] - RY[i - 1];
      ctx.globalAlpha = al;
      for (var j = 0; j < 3; j++) {
        var f = (j - 1) / 3 + JIT[i * 3 + j] * 0.2;
        ctx.fillRect(RX[i] + nx * f - sz / 2, RY[i] + ny * f + JIT[i * 3 + (j + 1) % 3] * 2.2 * dot - sz / 2, sz, sz);
      }
      if (fr > 0.05) {                              // brillo del camino recién ajustado
        ctx.globalAlpha = al * 0.36 * fr;
        ctx.fillStyle = "rgb(120,226,234)";
        var gs = sz * 3.6;
        ctx.fillRect(RX[i] - gs / 2, RY[i] - gs / 2, gs, gs);
      }
    }
    ctx.globalAlpha = 1;

    // 3. La lectura que deja el punto de medición: más alto, más ruido
    for (i = 0; i < NC; i++) {
      var hecho = i <= cv, pm = ruido(meas[i]);
      spot(RWX[i], (RWY[i] + 0.07 + 0.42 * pm - 0.3) * relief, RWZ[i]);
      var dnl = clamp((SD - (CAM - 2.7)) / 5.4, 0, 1);
      al = (hecho ? 0.92 : 0.3) * (1 - 0.6 * dnl) * intro;
      if (i % 4 === 0) {                           // tallo hasta el camino
        ctx.globalAlpha = al * 0.14;
        ctx.strokeStyle = meas[i] < META ? "rgb(255,130,115)" : "rgb(120,214,222)";
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(RX[i], RY[i]); ctx.lineTo(SX, SY); ctx.stroke();
      }
      ctx.globalAlpha = al;
      ctx.fillStyle = meas[i] < META ? "rgb(255,130,115)" : "rgb(196,241,244)";
      sz = 2.3 * (1 - 0.4 * dnl) * dot;
      ctx.fillRect(SX - sz / 2, SY - sz / 2, sz, sz);
    }
    ctx.globalAlpha = 1;

    // 4. Puntos de captura al borde del camino, enlazados; el dato viaja entre ellos
    var SP = [], n;
    for (n = 0; n < SWX.length; n++) { spot(SWX[n], (SWY[n] - 0.3) * relief, SWZ[n]); SP.push([SX, SY, SD]); }
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgb(66,186,196)";
    ctx.globalAlpha = 0.3 * intro;
    ctx.beginPath();
    for (n = 0; n < SP.length - 1; n++) { ctx.moveTo(SP[n][0], SP[n][1]); ctx.lineTo(SP[n + 1][0], SP[n + 1][1]); }
    ctx.stroke();
    ctx.fillStyle = "rgb(236,250,251)";
    for (n = 0; n < SP.length - 1; n++) {
      var tt = reduce ? 0.5 : (time * 0.3 + n * 0.37) % 1;
      ctx.globalAlpha = Math.sin(tt * Math.PI) * 0.95 * intro;
      ctx.fillRect(lerp(SP[n][0], SP[n + 1][0], tt) - 1.5 * dot, lerp(SP[n][1], SP[n + 1][1], tt) - 1.5 * dot, 3 * dot, 3 * dot);
    }
    if (tarjeta) {                                 // el dato llega al portal: un enlace hasta el borde de la tarjeta
      var qx = small ? tarjeta.left + tarjeta.width * 0.72 : tarjeta.left - 3;
      var qy = small ? tarjeta.top - 3 : tarjeta.top + tarjeta.height * 0.64;
      if (qy > 40 && qy < H) {
        var mejor = 0, dm = 1e12;
        for (n = 0; n < SP.length; n++) {
          var dq = (SP[n][0] - qx) * (SP[n][0] - qx) + (SP[n][1] - qy) * (SP[n][1] - qy);
          if (dq < dm) { dm = dq; mejor = n; }
        }
        ctx.globalAlpha = 0.34 * intro;
        ctx.strokeStyle = "rgb(66,186,196)";
        ctx.beginPath(); ctx.moveTo(SP[mejor][0], SP[mejor][1]); ctx.lineTo(qx, qy); ctx.stroke();
        for (n = 0; n < 2; n++) {
          var tq = reduce ? 0.3 + n * 0.4 : (time * 0.42 + n * 0.5) % 1;
          ctx.globalAlpha = Math.sin(tq * Math.PI) * 0.95 * intro;
          ctx.fillStyle = "rgb(236,250,251)";
          ctx.fillRect(lerp(SP[mejor][0], qx, tq) - 1.5 * dot, lerp(SP[mejor][1], qy, tq) - 1.5 * dot, 3 * dot, 3 * dot);
        }
        var gp = ctx.createRadialGradient(qx, qy, 0, qx, qy, 16 * dot);
        gp.addColorStop(0, "rgba(120,226,234,0.75)");
        gp.addColorStop(1, "rgba(120,226,234,0)");
        ctx.globalAlpha = intro * (0.7 + 0.3 * Math.sin(time * 2.6));
        ctx.fillStyle = gp;
        ctx.beginPath(); ctx.arc(qx, qy, 16 * dot, 0, 6.2832); ctx.fill();
      }
    }
    for (n = 0; n < SP.length; n++) {
      var cerca = 1 - clamp(Math.abs(veh - STN[n][0]) / 0.05, 0, 1);   // el punto de medición está pasando
      var pulse = reduce ? 0.35 : (time * 0.55 + n * 0.37) % 1;
      ctx.globalAlpha = intro * (1 - pulse) * (0.5 + 0.45 * cerca);
      ctx.strokeStyle = "rgb(66,186,196)"; ctx.lineWidth = (1.25 + cerca) * dot;
      ctx.beginPath(); ctx.arc(SP[n][0], SP[n][1], (4 + pulse * (14 + 14 * cerca)) * dot, 0, 6.2832); ctx.stroke();
      ctx.globalAlpha = intro;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath(); ctx.arc(SP[n][0], SP[n][1], (2.8 + 1.4 * cerca) * dot, 0, 6.2832); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 5. Estado de cada tramo, al borde del camino (solo en pantallas anchas)
    if (!small && W >= 900) {
      ctx.textBaseline = "alphabetic";
      for (n = 0; n < NT; n++) {
        var zm = roadZ((n + 0.5) / NT), xm = valleyX(zm) - 0.46, ym = height(xm, zm);
        spot(xm, (ym - 0.3) * relief, zm);
        var bx = SX, by = SY, dl = clamp((SD - (CAM - 2.7)) / 5.4, 0, 1);
        spot(xm, (ym + 0.3 - 0.3) * relief, zm);
        var izq = SX > 176;                          // el texto va hacia afuera del camino si cabe
        if (SX < 10 || SX > W - 120 || tapada(izq ? SX - 160 : SX - 4, SY - 12, 164, 36)) continue;
        var bajo = nivelTramo[n] < META, fa = (0.95 - 0.55 * dl) * intro, lx = izq ? SX - 7 : SX + 7;
        ctx.textAlign = izq ? "right" : "left";
        ctx.globalAlpha = fa * 0.5;
        ctx.strokeStyle = bajo ? "rgb(255,130,115)" : "rgb(157,177,204)";
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(SX, SY); ctx.stroke();
        ctx.globalAlpha = fa;
        ctx.fillStyle = bajo ? "rgb(255,130,115)" : "#ffffff";
        ctx.font = "600 " + Math.round(13 * dot) + "px Inter, system-ui, sans-serif";
        ctx.fillText("Tramo " + TRAMOS.charAt(n), lx, SY + 4);
        ctx.globalAlpha = fa * 0.8;
        ctx.fillStyle = bajo ? "rgb(255,170,158)" : "rgb(157,177,204)";
        ctx.font = "500 " + Math.round(11 * dot) + "px Inter, system-ui, sans-serif";
        ctx.fillText(estado(nivelTramo[n]), lx, SY + 4 + Math.round(14 * dot));
      }
      ctx.textAlign = "left";
      ctx.globalAlpha = 1;
    }

    // 6. Ruido de la señal alrededor del punto de medición: una nube en el tramo fuera de rango, casi nada en el estable.
    //    Cada partícula se queda donde apareció, sube, se abre y se dispersa.
    var NP = Math.round((small ? 210 : 420) * quality), pr = rng(3);
    var finPasada = 1 - smooth(0.955, 0.995, veh);
    for (n = 0; n < NP; n++) {
      var ph = pr(), r1 = pr(), r2 = pr(), r3 = pr(), r4 = pr();
      var age = reduce ? ph : (ph + time * 0.2) % 1;
      var ub = veh - age * 0.17;
      if (ub < 0) continue;
      var dd = ruido(nivel[Math.min(NC - 1, Math.floor(ub * NC))]);
      var wz = roadZ(ub), wx = valleyX(wz), a8 = Math.pow(age, 0.8);
      var mece = reduce ? 0 : 0.025 * Math.sin(time * 1.3 + n * 1.3) * age;
      spot(wx + (r1 - 0.5) * (0.05 + 0.55 * a8) + 0.26 * age * age + mece,
           (height(wx, wz) + 0.02 + (0.08 + 0.46 * r2) * a8 * (0.4 + 0.6 * dd) - 0.3) * relief,
           wz + (r3 - 0.5) * 0.2 * age);
      al = smooth(0, 0.05, age) * Math.pow(1 - age, 1.6) * (0.08 + 0.92 * dd) * intro * finPasada;
      if (ptr.on && ajustando) {                     // el ajuste también disipa la nube que tiene cerca
        var dp = Math.sqrt((SX - ptr.x) * (SX - ptr.x) + (SY - ptr.y) * (SY - ptr.y));
        if (dp < 110) al *= smooth(20, 110, dp);
      }
      if (al < 0.02) continue;
      var lejos = clamp(5.3 / SD, 0.65, 1.5), calido = smooth(0.5, 0.95, dd) > r4 ? 1 : 0;
      if (n % 4 === 0) {                           // granos sueltos, del mismo lenguaje de puntos
        ctx.fillStyle = calido ? "rgb(255,214,196)" : "rgb(226,247,249)";
        ctx.globalAlpha = Math.min(1, al * 0.9);
        sz = (1.5 + 1.6 * age) * dot * lejos;
        ctx.fillRect(SX - sz / 2, SY - sz / 2, sz, sz);
      } else {                                     // nube
        ctx.globalAlpha = al * 0.34;
        sz = (7 + 34 * a8) * (0.6 + 0.6 * dd) * dot * lejos;
        ctx.drawImage(NUBE[calido], SX - sz / 2, SY - sz / 2, sz, sz);
      }
    }
    ctx.globalAlpha = 1;

    // 7. El punto de medición
    var vz = roadZ(veh), vx = valleyX(vz);
    spot(vx, (height(vx, vz) + 0.035 - 0.3) * relief, vz);
    var VX = SX, VY = SY;
    var vis = intro * smooth(0, 0.035, veh) * (1 - smooth(0.955, 0.995, veh));
    var eNow = nivel[cv], alerta = Math.max(flash, 0);
    var ringCol = alerta > 0.05 ? "rgb(255,130,115)" : "rgb(66,186,196)";
    var halo = ctx.createRadialGradient(VX, VY, 0, VX, VY, 34 * dot);
    halo.addColorStop(0, alerta > 0.05 ? "rgba(255,130,115,0.5)" : "rgba(66,186,196,0.42)");
    halo.addColorStop(1, "rgba(66,186,196,0)");
    ctx.globalAlpha = vis;
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(VX, VY, 34 * dot, 0, 6.2832); ctx.fill();
    var vel = busy ? 2.4 : 0.9;
    for (n = 0; n < (busy ? 2 : 1); n++) {
      var pv = reduce ? 0.4 : (time * vel + n * 0.5) % 1;
      ctx.globalAlpha = vis * (1 - pv) * 0.85;
      ctx.strokeStyle = ringCol; ctx.lineWidth = 1.6 * dot;
      ctx.beginPath(); ctx.arc(VX, VY, (5 + pv * (18 + 22 * alerta)) * dot, 0, 6.2832); ctx.stroke();
    }
    ctx.globalAlpha = vis;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.arc(VX, VY, 4.2 * dot, 0, 6.2832); ctx.fill();

    // etiqueta con la lectura, pegada al punto
    var txt = "Lectura " + lectura;
    ctx.font = "600 " + Math.round(12 * dot) + "px Inter, system-ui, sans-serif";
    var tw = ctx.measureText(txt).width, th = Math.round(22 * dot), tx = VX + 14 * dot, ty = VY - 30 * dot;
    if (tx + tw + 16 > W) tx = VX - 14 * dot - tw - 16;
    ctx.globalAlpha = 0.82 * vis;
    ctx.fillStyle = "rgb(10,22,48)";
    caja(tx, ty, tw + 16, th, th / 2); ctx.fill();
    ctx.globalAlpha = 0.55 * vis;
    ctx.strokeStyle = eNow < META ? "rgb(255,130,115)" : "rgb(66,186,196)"; ctx.lineWidth = 1;
    caja(tx + 0.5, ty + 0.5, tw + 15, th - 1, (th - 1) / 2); ctx.stroke();
    ctx.globalAlpha = vis;
    ctx.fillStyle = eNow < META ? "rgb(255,170,158)" : "rgb(219,230,243)";
    ctx.textBaseline = "middle";
    ctx.fillText(txt, tx + 8, ty + th / 2 + 0.5);
    ctx.textBaseline = "alphabetic";
    ctx.globalAlpha = 1;

    // 8. Ajuste: el alcance del cursor sobre el camino y sus marcas
    if (ptr.on && !reduce) {
      var near = 1e9;
      for (i = 0; i < NC; i += 2) {
        var ex = RX[i] - ptr.x, ey = RY[i] - ptr.y, e2 = ex * ex + ey * ey;
        if (e2 < near) near = e2;
      }
      var prox = 1 - clamp((Math.sqrt(near) - 60) / 120, 0, 1);    // se insinúa al acercarse al camino
      if (prox > 0.02) {
        var Rr = ptr.touch ? 92 : 66;
        ctx.globalAlpha = 0.16 + 0.5 * prox * (ajustando ? 1 : 0.6);
        ctx.strokeStyle = "rgb(120,226,234)"; ctx.lineWidth = 1.25;
        ctx.setLineDash([3, 5]);
        ctx.beginPath(); ctx.arc(ptr.x, ptr.y, Rr * (0.62 + 0.38 * prox), 0, 6.2832); ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    ctx.fillStyle = "rgb(150,234,240)";
    for (i = 0; i < marcas.length; i++) {
      ctx.globalAlpha = clamp(marcas[i].a, 0, 1) * 0.9;
      ctx.fillRect(marcas[i].x - 1, marcas[i].y - 2.5, 2, 5);
    }
    ctx.globalAlpha = 1;

    // 9. Destello cuando el ingreso no resulta
    if (flash > 0.02) {
      var gf = ctx.createRadialGradient(W / 2, H * 0.52, 0, W / 2, H * 0.52, Math.max(W, H) * 0.7);
      gf.addColorStop(0, "rgba(255,130,115," + (0.16 * flash).toFixed(3) + ")");
      gf.addColorStop(1, "rgba(255,130,115,0)");
      ctx.fillStyle = gf;
      ctx.fillRect(0, 0, W, H);
    }
  }

  // Manchas suaves para la nube: una pálida y una cálida (tramo bajo la meta)
  var NUBE = [[226, 247, 249], [255, 214, 196]].map(function (c) {
    var cv = document.createElement("canvas");
    cv.width = cv.height = 64;
    var g = cv.getContext("2d"), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "rgba(" + c.join(",") + ",0.95)");
    gr.addColorStop(0.4, "rgba(" + c.join(",") + ",0.42)");
    gr.addColorStop(1, "rgba(" + c.join(",") + ",0)");
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return cv;
  });

  function caja(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /* ---------- Ciclo ---------- */
  var costo = 0, muestras = 0;
  function frame(now) {
    raf = 0;
    var dt = 0;
    if (reduce) time = 4;
    else {
      var t = now / 1000;
      dt = last ? Math.min(0.05, t - last) : 0.016;
      last = t; time += dt;
      if (t0 < 0) t0 = time;
    }
    step(dt);
    var a = window.performance && performance.now ? performance.now() : 0;
    draw();
    // si dibujar toma demasiado, baja la cantidad de puntos (una o dos veces)
    if (a && !reduce && time - t0 > 2.5 && quality > 0.5) {
      costo += performance.now() - a; muestras++;
      if (muestras >= 45) {
        if (costo / muestras > 11) { quality = quality > 0.75 ? 0.72 : 0.5; build(); }
        costo = 0; muestras = 0;
      }
    }
    if (!reduce && !document.hidden) kick(); else last = 0;
  }
  function kick() { if (!raf) raf = window.requestAnimationFrame(frame); }

  /* ---------- Entradas ---------- */
  function sobreInterfaz(t) { return !!(t && t.closest && t.closest(".portal-card, .nav, .portal-quotes, .footer, .portal-hud")); }
  function puntero(e) {
    var touch = e.pointerType === "touch";
    if (!touch) { tmx = (e.clientX / W - 0.5) * 2; tmy = (e.clientY / H - 0.5) * 2; }
    ptr.x = e.clientX; ptr.y = e.clientY; ptr.touch = touch; ptr.fin = 0;
    ptr.on = !sobreInterfaz(e.target);
  }
  window.addEventListener("resize", resize);
  window.addEventListener("scroll", function () { zonas(); kick(); }, { passive: true });
  window.addEventListener("load", zonas);
  document.addEventListener("visibilitychange", function () { last = 0; kick(); });
  if (!reduce) {
    window.addEventListener("pointermove", puntero, { passive: true });
    window.addEventListener("pointerdown", function (e) { puntero(e); if (ptr.on) ptr.golpe = true; }, { passive: true });
    window.addEventListener("pointerup", function (e) { if (e.pointerType === "touch" && ptr.on) ptr.fin = time + 0.45; }, { passive: true });
    window.addEventListener("pointercancel", function () { if (ptr.on) ptr.fin = time + 0.2; }, { passive: true });
    document.documentElement.addEventListener("pointerleave", function (e) {
      if (e.pointerType === "touch") return;       // al levantar el dedo el ajuste termina con su propio plazo
      ptr.on = false; tmx = 0; tmy = 0;
    });
    window.addEventListener("blur", function () { ptr.on = false; });
    // el formulario avisa cuando verifica y cuando el ingreso no resulta
    document.addEventListener("amt:acceso", function (e) {
      busy = e.detail === "verificando";
      if (e.detail === "error") flash = 1;
    });
    if (hint && window.matchMedia("(hover: none)").matches) hint.textContent = "Toca el camino para estabilizar la señal";
    document.documentElement.classList.add("fondo-vivo");
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(kick);
  document.documentElement.classList.add("fondo-listo");
  resize();
})();
