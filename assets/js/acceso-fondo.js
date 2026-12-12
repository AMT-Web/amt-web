/* AMT · fondo de la página de acceso (sin dependencias)
   Relieve de puntos en perspectiva con una red de puntos de captura, el mismo
   lenguaje del inicio. Los nodos se enlazan con el cursor cuando pasa cerca.
   Respeta "reducir movimiento": en ese caso dibuja un solo cuadro. */
(function () {
  "use strict";
  var canvas = document.getElementById("portal-bg");
  if (!canvas || !canvas.getContext) return;
  var ctx = canvas.getContext("2d");
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var W = 0, H = 0, dpr = 1, cols = 0, rows = 0;
  var px = 0, py = 0, tx = 0, ty = 0;         // desplazamiento por cursor (actual y objetivo)
  var mx = -9999, my = -9999;                 // cursor en pantalla
  var NODES = [[0.16, 0.30], [0.34, 0.62], [0.47, 0.22], [0.69, 0.80], [0.70, 0.40], [0.86, 0.58], [0.25, 0.88]];
  var LINKS = [[0, 1], [1, 2], [2, 4], [3, 4], [4, 5], [3, 5], [1, 6], [0, 6]];

  function size() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cols = W < 640 ? 46 : 92;
    rows = W < 640 ? 34 : 46;
  }

  // Altura del relieve en (u, v) de 0 a 1, en el tiempo t
  function alto(u, v, t) {
    return 0.34 * Math.sin(u * 5.2 + t * 0.35) * Math.cos(v * 3.4 - t * 0.22)
         + 0.22 * Math.sin((u + v) * 7.1 - t * 0.28)
         + 0.16 * Math.cos(u * 11.3 - v * 4.7 + t * 0.18);
  }

  // Proyección: (u, v, h) → pantalla. v = 0 es el fondo, v = 1 el primer plano.
  function proy(u, v, h) {
    var z = 3.4 - v * 2.3;                    // distancia a la cámara
    var f = Math.max(H, W * 0.5) * 0.9;
    var x = (u - 0.5) * 6.4;
    return {
      x: W * 0.5 + px + (x / z) * f,
      y: H * 0.4 + py + ((0.95 - h * 0.42) / z) * f,
      z: z
    };
  }

  function frame(ms) {
    var t = reduce ? 4 : ms / 1000;
    px += (tx - px) * 0.05; py += (ty - py) * 0.05;
    ctx.clearRect(0, 0, W, H);

    var i, j, u, v, h, p, a, s;
    for (j = 0; j < rows; j++) {
      v = j / (rows - 1);
      for (i = 0; i < cols; i++) {
        u = i / (cols - 1);
        h = alto(u, v, t);
        p = proy(u, v, h);
        if (p.x < -4 || p.x > W + 4 || p.y > H + 4) continue;
        a = (0.2 + 0.6 * v) * (0.5 + 0.5 * (h + 0.72) / 1.44);
        s = Math.max(1, 2.8 / p.z);
        ctx.fillStyle = h > 0.28 ? "rgba(196,241,244," + a.toFixed(3) + ")" : "rgba(66,186,196," + a.toFixed(3) + ")";
        ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
      }
    }

    // Red de captura
    var pts = NODES.map(function (n) { return proy(n[0], n[1], alto(n[0], n[1], t)); });
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(66,186,196,0.26)";
    ctx.beginPath();
    LINKS.forEach(function (l) { ctx.moveTo(pts[l[0]].x, pts[l[0]].y); ctx.lineTo(pts[l[1]].x, pts[l[1]].y); });
    ctx.stroke();

    pts.forEach(function (q, k) {
      var d = Math.hypot(q.x - mx, q.y - my);
      if (d < 220) {
        ctx.strokeStyle = "rgba(196,241,244," + (0.55 * (1 - d / 220)).toFixed(3) + ")";
        ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(mx, my); ctx.stroke();
      }
      var pulso = reduce ? 0.5 : 0.5 + 0.5 * Math.sin(t * 1.6 + k * 1.3);
      ctx.strokeStyle = "rgba(66,186,196," + (0.18 + 0.3 * pulso).toFixed(3) + ")";
      ctx.beginPath(); ctx.arc(q.x, q.y, 7 + 4 * pulso, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath(); ctx.arc(q.x, q.y, 2.6, 0, Math.PI * 2); ctx.fill();
    });

    if (!reduce) window.requestAnimationFrame(frame);
  }

  window.addEventListener("resize", function () { size(); if (reduce) frame(0); });
  if (!reduce) {
    window.addEventListener("pointermove", function (e) {
      mx = e.clientX; my = e.clientY;
      tx = (e.clientX / W - 0.5) * -26;
      ty = (e.clientY / H - 0.5) * -12;
    }, { passive: true });
    window.addEventListener("pointerleave", function () { mx = my = -9999; });
  }
  size();
  window.requestAnimationFrame(frame);
})();
