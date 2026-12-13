# AMT · sitio web público (www.amt-chile.com)

Sitio público de AMT SpA (AutomateMind Technologies) y página de acceso para
clientes. Es estático: no tiene paso de compilación ni dependencias externas,
se publica tal cual. La plataforma de clientes es otro proyecto (repositorio
`AMT-Web/PaginaWEB__Antigravity`) y va en `portal.amt-chile.com`.

## Verlo en local

- **En Mac:** doble clic en `Abrir sitio AMT.command`. Levanta un servidor
  local y abre el navegador. Para detenerlo, cerrar esa ventana de Terminal.
- **En cualquier sistema:**

  ```bash
  python3 -m http.server 8000
  ```

  y abrir <http://localhost:8000>.

## Estructura

```
index.html                Página de inicio (cuatro escenas)
acceso/index.html         Portal AMT: ingreso de clientes
404.html                  Página de error; usa rutas absolutas (/assets/...)
Abrir sitio AMT.command   Lanzador para ver el sitio en local (Mac)
robots.txt                Permite a los buscadores recorrer el sitio
sitemap.xml               Mapa del sitio para buscadores
assets/css/styles.css     Estilos; los colores de marca están al inicio, en :root
assets/js/main.js         Interacción del inicio (ver abajo)
assets/js/config.js       Dirección de la plataforma y si ya está publicada
assets/js/acceso.js       Formulario de ingreso, frases en rotación y estado según config.js
assets/js/acceso-fondo.js Fondo interactivo de la página de acceso (valle con camino; ver abajo)
assets/img/               Logo (blanco y color), íconos y og.jpg (imagen al compartir el enlace)
assets/fonts/             Archivo (títulos) e Inter (texto), alojadas en el sitio
```

## Las cuatro escenas del inicio

1. **Del dato a la decisión** (inicio): relieve 3D de puntos con una red de
   puntos de captura. Al bajar se convierte en dato crudo (Medimos), señal
   (Analizamos) y barras de cumplimiento por área (Creamos valor).
2. **Quiénes somos** (`#nosotros`): una frase, un párrafo y cuatro cifras que
   cuentan hasta su valor al entrar en pantalla.
3. **Cinco niveles** (`#niveles`): una pila 3D de cinco láminas que se arma con
   el scroll, una por nivel (grilla, barras, pantalla, esfera, antena). La
   lista de la izquierda también sirve para saltar a un nivel.
4. **Conversemos** (`#contacto`): el logo hecho de puntos, que se arma al
   llegar y se aparta del cursor.

Todo se dibuja en `<canvas>`, sin librerías. Respeta "reducir movimiento" del
sistema, funciona con teclado y tiene menú plegable en pantallas angostas. Sin
JavaScript el contenido se lee como texto y el logo se muestra como imagen.

## El fondo de la página de acceso

`assets/js/acceso-fondo.js` dibuja en `<canvas>`, sin librerías, el mismo valle
de puntos del inicio, visto con un camino por el fondo:

- Un punto de medición recorre el camino y lee una señal. Donde la señal es
  inestable aparece una nube de ruido; donde es estable, casi nada. Lleva
  pegada su lectura y deja dibujada sobre el camino la lectura de la pasada y,
  al borde, el estado de cada tramo.
- El cursor (o el dedo) estabiliza el camino: donde pasa, el ruido baja y el
  estado de ese tramo mejora en la siguiente pasada. El ajuste se pierde solo.
- Los puntos de captura al borde del camino se enlazan entre sí y con la
  tarjeta de ingreso: el dato llega al portal.
- El fondo acompaña al formulario: un barrido mientras verifica y un destello
  si el ingreso no resulta (`acceso.js` avisa con el evento `amt:acceso`).
- En pantallas anchas, un panel muestra tramo, lectura, estado y registros
  ("Simulación de una medición"). En teléfonos la tarjeta baja y deja una
  franja para ver la escena.

Todos los datos del fondo son inventados para la simulación (`NIVEL0` y
`TRAMOS` al inicio del archivo) y el panel lo dice: ningún valor viene de una
medición real. Con "reducir movimiento" se dibuja un solo cuadro y no hay
interacción. Si el equipo no alcanza a dibujar a tiempo, el fondo baja solo la
cantidad de puntos. El encuadre de cada tamaño de pantalla está en
`VISTA_ANCHA` y `VISTA_ANGOSTA`.

## Direcciones

- Web pública: `https://www.amt-chile.com/` (así están escritas las direcciones
  absolutas de `index.html`, `robots.txt` y `sitemap.xml`).
- Plataforma: `https://portal.amt-chile.com/` (en `assets/js/config.js`).
- La página de acceso ("Portal AMT") muestra el formulario de ingreso mientras
  `platformLive` sea `false` en `assets/js/config.js`. La página no envía ni
  guarda lo que se escribe (los campos no tienen `name`).
- El diseño parte del login de la plataforma (tarjeta de vidrio, botón con
  candado, frases en rotación) llevado a la paleta y al lenguaje de este sitio.
- El inicio de sesión real es el de la plataforma.

Cuando la plataforma esté publicada, cambiar en `assets/js/config.js`:

```js
platformLive: true
```

Con eso el formulario se reemplaza por el botón "Ingresar a la plataforma".
El ingreso real del portal es con cuenta Microsoft.

## Publicación

El sitio se publica con GitHub Pages desde este repositorio
(`.github/workflows/pages.yml`): cada cambio en la rama `main` se publica solo.
Se publican únicamente los archivos del sitio; este README y el lanzador de Mac
quedan fuera. El dominio `www.amt-chile.com` se configura en Settings > Pages
del repositorio y con un registro CNAME `www` hacia `amt-web.github.io` en el
DNS del dominio.

## Para que nos encuentren

- Título, descripción y datos de organización (JSON-LD) en `index.html`.
- El nombre del sitio para buscadores es "AMT Chile". Va escrito igual en el
  título, en `og:site_name` y en los datos `WebSite` (JSON-LD) de `index.html`;
  si cambia, se cambia en los tres.
- Al cambiar el contenido del inicio, poner al día `lastmod` en `sitemap.xml`.
- `og.jpg` es la imagen que aparece al compartir el enlace en WhatsApp o LinkedIn.
- Al publicar: dar de alta el sitio en Google Search Console y enviar `sitemap.xml`.

## Marca

De la marca se usan solo el logo y los colores (azul marino, turquesas y azul
acero del manual). Tipografías, composición y gráficos son propios del sitio.
Los puntos del logo de la escena de contacto están generados desde
`assets/img/logo-blanco.png` y guardados en `main.js` (variable `LOGO`).
