/* AMT · página de acceso (sin dependencias)
   Formulario de ingreso, frases en rotación y derivación a la plataforma
   según config.js. Esta página no envía ni guarda lo que se escribe. */
(function () {
  "use strict";
  var cfg = window.AMT_CONFIG || {};
  function byId(id) { return document.getElementById(id); }

  var pendiente = byId("acceso-pendiente");
  var activo = byId("acceso-activo");
  var boton = byId("ir-plataforma");

  if (pendiente && activo && cfg.platformLive) {
    if (boton && cfg.platformUrl) boton.setAttribute("href", cfg.platformUrl);
    pendiente.hidden = true;
    activo.hidden = false;
  }

  /* ---------- Formulario ---------- */
  var form = byId("acceso-form");
  var usuario = byId("acceso-usuario");
  var clave = byId("acceso-clave");
  var ver = byId("acceso-ver");
  var enviar = byId("acceso-enviar");
  var enviarTexto = byId("acceso-enviar-texto");
  var aviso = byId("acceso-aviso");
  var avisoTexto = byId("acceso-aviso-texto");
  var espera = null;

  function mostrarAviso(texto) {
    avisoTexto.textContent = texto;
    aviso.hidden = false;
  }
  // El fondo de la página acompaña lo que pasa en el formulario (acceso-fondo.js)
  function avisarFondo(estado) {
    try { document.dispatchEvent(new CustomEvent("amt:acceso", { detail: estado })); } catch (e) { /* sin CustomEvent el fondo no responde */ }
  }
  function ocupado(si) {
    enviar.disabled = si;
    enviar.classList.toggle("is-busy", si);
    enviar.setAttribute("aria-busy", si ? "true" : "false");
    enviarTexto.textContent = si ? "Verificando…" : "Ingresar";
    avisarFondo(si ? "verificando" : "listo");
  }

  if (form && !cfg.platformLive) {
    if (ver) {
      ver.addEventListener("click", function () {
        var visible = clave.type === "text";
        clave.type = visible ? "password" : "text";
        ver.textContent = visible ? "Mostrar" : "Ocultar";
        ver.setAttribute("aria-pressed", visible ? "false" : "true");
      });
    }

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (espera) return;
      aviso.hidden = true;

      if (!usuario.value.trim() || !clave.value) {
        mostrarAviso("Ingresa tu usuario y tu clave.");
        (usuario.value.trim() ? clave : usuario).focus();
        return;
      }

      ocupado(true);
      espera = window.setTimeout(function () {
        espera = null;
        clave.value = "";
        ocupado(false);
        mostrarAviso("Usuario o clave incorrectos. Revisa tus datos o solicita acceso a AMT.");
        avisarFondo("error");
        clave.focus();
      }, 1100 + Math.random() * 500);
    });
  }

  /* ---------- Las tres ideas, en rotación ---------- */
  var IDEAS = [
    ["Medimos", "Capturamos el dato donde ocurre el proceso, con trazabilidad desde el origen."],
    ["Analizamos", "Validamos y ordenamos cada registro para que sea comparable y defendible."],
    ["Creamos valor", "Indicadores listos para decidir, disponibles cuando los necesitas."]
  ];
  var caja = byId("portal-quote");
  var titulo = byId("portal-quote-t");
  var bajada = byId("portal-quote-s");
  var puntos = [].slice.call(document.querySelectorAll(".portal-dots button"));
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var actual = 0, reloj = null;

  function irA(i) {
    if (!caja || i === actual) return;
    actual = i;
    puntos.forEach(function (p, k) {
      p.classList.toggle("is-on", k === i);
      if (k === i) p.setAttribute("aria-current", "true"); else p.removeAttribute("aria-current");
    });
    function cambiar() {
      titulo.textContent = IDEAS[i][0];
      bajada.textContent = IDEAS[i][1];
      caja.classList.remove("is-out");
    }
    if (reduce) { cambiar(); return; }
    caja.classList.add("is-out");
    window.setTimeout(cambiar, 420);
  }
  function rotar() {
    if (reduce) return;
    window.clearInterval(reloj);
    reloj = window.setInterval(function () { irA((actual + 1) % IDEAS.length); }, 6000);
  }
  puntos.forEach(function (p, k) {
    p.addEventListener("click", function () { irA(k); rotar(); });
  });
  if (caja) rotar();
})();
