# Plan: repo nuevo de vídeos 3D de curiosidades y paridas

Plan para crear, a partir de `tts-tv-ttt`, un repositorio nuevo que produzca vídeos verticales con
**animación 3D** (como el vídeo de referencia del autobús), **narrados con ElevenLabs**, sobre
**curiosidades y paridas** («Cómo sobreviviría Busquets en la Edad Media», «Cómo tirarte un pedo sin
que te echen la culpa»…). Se mantiene el modelo de costes actual: **todo se prepara en local**
(Claude Code con la suscripción + render con la GPU del Mac) y solo si no queda ningún vídeo preparado,
GitHub Actions lo genera con la API.

---

## 0. Resumen

| | tts-tv-ttt (ahora) | Repo nuevo |
|---|---|---|
| Contenido | Historias por capítulos (telenovela, horóscopo, paridas) | **Vídeos sueltos**: curiosidades, guías absurdas, «cómo sobreviviría X en Y» |
| Imagen | 2D: SVG dibujados por Claude, animados por código | **3D**: personajes con esqueleto, escenarios modulares, cámara y luces |
| Motor | Remotion + React + SVG | **Remotion + three.js** (`@remotion/three`, React Three Fiber) |
| Assets | Claude dibuja SVG nuevos para cada historia (2,2-2,7 $ por la API) | **Biblioteca 3D fija** (CC0) que crece en local; Claude solo elige del catálogo |
| Voces | ElevenLabs con timestamps | Igual (sobre todo narrador en off, como en la referencia) |
| Dónde se genera | Local (GPU) → release `pendientes` → Actions publica | **Igual**. Respaldo en Actions con la API y render por software |
| Coste por vídeo | ElevenLabs (+ API si hay que inventar historia) | ElevenLabs. Con el respaldo, unos céntimos de API (ya no hay dibujos que pagar) |

La decisión clave es el **motor 3D**: three.js dentro de Remotion. Así se reutiliza casi toda la
tubería (audio, tiempos, subtítulos, música, efectos, volumen, release `pendientes`, workflow,
Telegram) y se mantiene la regla de oro del repo actual: **Claude solo produce datos (JSON) contra
catálogos fijos; la plantilla del vídeo es código fijo**. Antes de construir nada, una **prueba
técnica (fase 0)** mide si el render por software de Actions es lo bastante rápido para el respaldo.

---

## 1. Qué tiene el vídeo de referencia

Analizado fotograma a fotograma (27,7 s, 720×1280, 30 fps):

- **Personajes**: humanos 3D de proporciones realistas y materiales sencillos (el calvo de camiseta
  blanca y vaqueros es casi el modelo base de MakeHuman). Caras neutras, **sin sincronía de labios**:
  todo lo cuenta un narrador en off.
- **Animación de cuerpo**: correr, trotar, estirarse, conducir, andar. Clips de captura de
  movimiento reutilizados; varios personajes de fondo (paseantes) con su propio ciclo.
- **Escenarios**: calle europea con autobús rojo de dos pisos, tiendas, farolas, acera adoquinada,
  árboles. Construidos con piezas modulares y primitivas (el autobús son cajas con texturas). Nada
  fotorrealista: limpio, de colores planos y saturados.
- **Luz**: cambia con la historia: día → atardecer → noche, con **bloom** en farolas y faros, cielo
  en degradado y luz de interior azulada.
- **Cámara y montaje**: un corte cada 1,5-2,5 s. Plano general, plano medio, primer plano frontal,
  contrapicado, cámara dentro del autobús, y un plano «a través del retrovisor» (una segunda cámara
  pintada en una pantalla dentro de la escena).
- **Subtítulos**: 2-3 palabras cada vez, blancas, gruesas, con sombra suave, en el centro-abajo.
- **Formato**: guía absurda contada muy en serio («la mayoría corre detrás del autobús… eso es un
  error… da tres pasos… haz como si estuvieras haciendo footing…»). El humor sale del contraste entre
  el tono serio del narrador y lo ridículo que se ve.

Todo esto se puede reproducir con three.js: no hay nada (pelo simulado, ropa con física, caras
expresivas) que exija un motor de cine.

---

## 2. Decisiones de diseño

### 2.1 Motor 3D: Remotion + three.js (recomendado)

| Opción | A favor | En contra |
|---|---|---|
| **Remotion + three.js** (`@remotion/three`) | Reutiliza toda la tubería y el `render.mjs`; un solo lenguaje (TS/JS); el mismo código renderiza en el Mac (GPU, `gl: "angle"`) y en Actions (por software, `swangle`); determinista si todo se anima con `useCurrentFrame` | Calidad de luz algo por debajo de Blender; el render por software de Actions puede ser lento (lo mide la fase 0) |
| Blender (Eevee) por script + Remotion para subtítulos | Mejor luz y sombras; herramientas maduras para retargeting | Segunda tubería en Python; Eevee necesita GPU (en Actions iría lentísimo o con Cycles por CPU); en un Mac Intel la GPU es justa; dos renders por vídeo |
| Unreal / Unity | Calidad alta | Pesadísimo, nada automatizable en Actions |
| Vídeo con IA (Veo, Kling, Runway…) | Sin assets | Caro por segundo, personajes inconsistentes entre planos, nada determinista. Va contra «ahorrar dinero» |

Blender se usa **solo en desarrollo**, a mano y una vez, para preparar la biblioteca (exportar
actores, retargetear animaciones a un esqueleto común y exportar GLB). Si la fase 0 dice que three.js
no llega en calidad, el plan B es el híbrido Blender + Remotion, solo en local, con el respaldo de
Actions en three.js de baja calidad.

Reglas de la plantilla 3D (lo que dice la documentación de Remotion y lo que pide el determinismo):

- Todo se anima con `useCurrentFrame()`, nunca con `useFrame()` de R3F. Las animaciones de esqueleto
  se calculan con `AnimationMixer.setTime(segundos)` a partir del fotograma, no con `update(delta)`.
- **Un solo `<ThreeCanvas>`** para todo el vídeo: los cortes de plano cambian la cámara y el set
  dentro del mismo contexto WebGL (montar un canvas por plano crearía decenas de contextos).
- Los GLB se cargan con `staticFile` y `delayRender` hasta que están listos; nada de red.
- Nada de `Math.random()` sin semilla (los paseantes y variaciones salen de una semilla por vídeo).

### 2.2 Vídeos sueltos, no historias por partes

El formato de la referencia es un vídeo autocontenido. Se quitan las partes, el resumen, el
«Continuará…», las 3 historias simultáneas y los turnos. Cada vídeo es un **guion** independiente;
la cola es FIFO y el registro solo sirve para no repetirse. Si más adelante se quiere una serie
(«Busquets en la Edad Media, parte 2»), se añade un campo `serie` sin tocar lo demás.

### 2.3 Duración: decisión pendiente

- La referencia dura **28 s**. El repo actual exige **≥ 60 s** porque el programa de recompensas de
  TikTok (Creator Rewards) solo paga vídeos de más de un minuto.
- **Recomendación**: mantener `DURACION_MINIMA` configurable con 60 s por defecto (60-75 s, unas
  120-150 palabras de narración, 25-35 planos). Si el objetivo es viralidad y no monetizar, bajar a
  30-45 s con la misma variable.

### 2.4 Personas reales («Busquets en la Edad Media»)

El repo actual prohíbe personas reales. Para este formato propongo permitirlas **solo como
protagonistas de parodia blanca**, con estas reglas en el prompt y en la validación:

- El personaje 3D es un **actor genérico con rasgos de caricatura** (alto, delgado, barba), nunca un
  intento de parecido facial. Nada de escudos, patrocinadores ni marcas en la ropa.
- **Nunca su voz**: no se imita ni se clona (las condiciones de ElevenLabs lo prohíben sin su
  consentimiento). Lo cuenta el narrador, o habla con una voz genérica claramente de ficción.
- Nada difamatorio, sexual, político ni sobre su vida privada; humor sobre lo público (su oficio,
  su fama), del tipo «el mediocentro que daría pases hasta en una batalla medieval».
- Una lista blanca opcional de famosos permitidos (`famosos.md`) si se quiere controlar más.

### 2.5 El repo nuevo

- **Público**, como el actual: los minutos de Actions no cuentan (el respaldo en 3D por software
  consumirá bastantes) y la release `pendientes` es un borrador, invisible aunque el repo sea público.
- Por ser público, **solo assets CC0** (o hechos por nosotros). Un test lo comprueba (ver 4.6).
  Mixamo queda fuera: sus condiciones no permiten redistribuir los archivos sueltos.
- Historial limpio: el primer commit copia los módulos reutilizables (sección 3) y dice de qué commit
  de `tts-tv-ttt` vienen. No es un fork: no hay nada que sincronizar después.
- Nombre propuesto: `tts-tv-3d` (o `paridas-3d`).
- Configuración propia: secrets, variables, cronjob de cron-job.org apuntando al workflow nuevo y un
  chat de Telegram distinto para no mezclar los vídeos de los dos repos.

### 2.6 Idioma y público

Español neutro, como ahora. El público ya no es solo «chicas jóvenes que ven telenovelas»: humor
para un público joven general (16-34). Siguen los límites para no perder alcance en TikTok (adultos,
nada de sexo, violencia gráfica, drogas ni burlas a colectivos). Los pedos y el humor escatológico
blando sí entran: son de lo más visto del género.

---

## 3. Qué se copia de tts-tv-ttt

| Se copia casi tal cual | Se adapta | No se copia |
|---|---|---|
| `lib/archivos`, `dia`, `config`, `elevenlabs`, `etiquetas`, `ffmpeg`, `github`, `pendientes`, `telegram`, `claude`, `claude-code`, `temas`, `voces` | `lib/registro` (sin partes ni turnos: cola FIFO y franjas) | `assets.mjs`, `lib/svg.mjs` (dibujo de SVG) |
| `voz.mjs`, `lib/tiempos` (cada beat es una línea; pausas más cortas, 0,15 s) | `lib/cola`, `cola.mjs` (cola de guiones) | `src/Personaje`, `Rasgos`, `brazos`, `svg.ts`, `Objetos`, `Escena` (2D) |
| `publicar.mjs`, `toca-hoy.mjs`, `limpiar-ejecuciones.mjs`, `marcar-publicada.mjs`, `resumen.mjs` | `preparar.mjs`, `preparar-todo.sh` (sin partes) | `src/actuacion.ts`, `planos.ts` (las ideas sí: montaje automático y actuación por expresión) |
| `github-sync.mjs`, `telegram.mjs`, `musica.mjs` + `assets/musica/` (CC0) | `historia.mjs` → `guion.mjs`; `direccion.mjs` (planos 3D) | `assets/fondos/`, `assets/referencia/`, `historias/` |
| `efectos.mjs` (el generador; el catálogo será nuevo) | `lib/catalogos`, `lib/validar`, `lib/props`, `lib/guion`, `lib/rotacion` (sets y actores) | `temas.md` actual (se reescribe) |
| `render.mjs` (+ perfil de calidad, ver 5.4) | `src/Subtitulos`, `Rotulos`, `Sonidos`, `Efectos` | |
| `.github/workflows/diario.yml` (timeout y respaldo) | Skills: `guion-para-la-cola`, `preparar-videos`, `set-nuevo` | |
| Tests de lo copiado | | |

Aproximadamente la mitad del código actual (tubería, publicación, audio) sirve tal cual; lo que se
rehace es la plantilla visual y el formato del guion.

---

## 4. Biblioteca 3D (`assets/3d/`)

Se crea en desarrollo y crece en local. **Los vídeos nunca crean assets**, igual que ahora: en el
respaldo de Actions, Claude solo puede elegir lo que hay en el catálogo (enums del schema).

### 4.1 Actores (personajes)

- **12-16 actores base** creados con **MakeHuman / MPFB2** (sus exportaciones son CC0): varias edades,
  complexiones, tonos de piel y géneros, del estilo exacto de la referencia.
- **Un solo esqueleto para todos** (el «game engine» de MPFB o uno compatible con Mixamo), para que
  cualquier animación sirva a cualquier actor.
- **Vestuario** como mallas separadas dentro del mismo GLB, con el mismo esqueleto, que la plantilla
  enciende o apaga: `casual`, `oficina`, `traje`, `deporte`, `futbolista` (sin escudos), `campesino
  medieval`, `armadura`, `noble medieval`, `uniforme` (conductor, camarero, policía genérico),
  `pijama`… Los colores se tiñen por código desde el guion (como `colors` ahora).
- **Accesorios** rígidos enganchados a un hueso: gorras, cascos, coronas, gafas, barbas, pelucas,
  mochilas.
- Caras: neutras con parpadeo en la v1, como la referencia. Más adelante (fase 8): expresiones con
  shape keys y boca que se abre con el volumen de su voz cuando un personaje hable.
- Catálogo (`actores.json`): id, archivo, género, edad aparente, complexión, altura, vestuarios
  disponibles, huesos de las manos y la cabeza, y una descripción para Claude.
- Presupuesto: ≤ 4 MB por actor con todos sus vestuarios (GLB comprimido con meshopt).

### 4.2 Animaciones

- Base: **Universal Animation Library 1 y 2 de Quaternius** (CC0; unos 120 + 130 clips sobre un
  esqueleto humanoide universal: andar, trotar, correr, saltar, sentarse, bailar, caerse, empujar,
  gatear, luchar, saludar…; la descarga gratuita trae buena parte y la Pro, de unos 10 $, el resto). Se retargetean **una vez** al esqueleto de los actores en Blender y se exportan a
  `animaciones.glb` con un clip por nombre.
- Lo que no exista (conducir, comer, tirarse un pedo con disimulo, mirar el móvil) se hace con
  **poses por código**: la plantilla coloca brazos y manos con IK sobre un objeto (el volante, el
  móvil, la cuchara), como hoy `brazos.ts` coloca los brazos de los SVG, o se anima a mano en Blender
  con cuatro fotogramas clave.
- Catálogo (`animaciones.json`): id, clip, descripción para Claude, si es un ciclo, si **avanza**
  (andar, correr: la plantilla mueve al actor por la escena entre dos marcas sin que los pies
  patinen) o es **en el sitio**, si necesita un objeto (silla, volante) y si deja las manos libres.
- Objetivo para la v1: unas 60 animaciones bien elegidas, revisadas una a una en una galería.

### 4.3 Sets (escenarios)

Un set es un **JSON de composición**, no un modelo: piezas modulares colocadas, marcas con nombre y
cámaras sugeridas. Así Claude Code puede crear sets nuevos en local igual que hoy dibuja fondos SVG.

```json
{
  "id": "calle-parada-autobus",
  "descripcion": "Calle comercial europea con parada de autobús, tiendas, farolas y acera adoquinada",
  "piezas": [
    { "modelo": "kenney-city/road-straight", "pos": [0, 0, 0], "rot": [0, 90, 0], "escala": 1 },
    { "modelo": "propios/autobus-dos-pisos", "pos": [3, 0, -2], "rot": [0, 0, 0], "escala": 1 }
  ],
  "marcas": {
    "parada": { "pos": [2, 0, -1], "mira": [0, 0, 1] },
    "acera-lejos": { "pos": [-6, 0, -1], "mira": [1, 0, 0] },
    "asiento-conductor": { "pos": [3.2, 1.1, -3.5], "mira": [0, 0, 1], "postura": "sentado" }
  },
  "camaras": {
    "general": { "pos": [6, 1.6, 6], "mira": [0, 1, -1], "fov": 40 },
    "contrapicado-parada": { "pos": [2.5, 0.4, 1], "mira": [2, 1.7, -1], "fov": 35 }
  },
  "paseantes": { "zona": [[-8, -0.5], [8, 1.5]], "max": 6 },
  "luces": ["dia", "atardecer", "noche"]
}
```

- Piezas de kits **CC0**: Kenney (ciudad, carreteras, muebles, coches), packs de Quaternius
  (incluidos los medievales), modelos, texturas y HDRI de **Poly Haven**, y objetos propios hechos con
  primitivas por código (el autobús de la referencia son cajas).
- Sets de la v1 (unos 12): calle con parada de autobús, interior de autobús, oficina, ascensor,
  salón de casa, cocina, gimnasio, supermercado, bar, campo de fútbol, plaza de pueblo medieval,
  salón de castillo/taberna medieval.
- **Rotación** como los fondos ahora (`lib/rotacion`): un set usado descansa unos cuantos vídeos.
- Validación de un set nuevo: estructura (piezas que existen, marcas dentro del suelo), render de 4
  fotogramas (sus cámaras + vista cenital) que Claude Code mira antes de guardarlo.

### 4.4 Objetos (props)

GLB pequeños o primitivas por código, enganchados a la mano: móvil, café, balón, espada, escudo,
pollo asado, pergamino, cojín, maletín, ramo, copa… Catálogo con el agarre (una mano / dos manos) y
el sonido asociado (como ahora `movil`, `papel`, `copa`).

### 4.5 Luz y acabado

Presets en código: `dia`, `atardecer`, `noche`, `interior-calido`, `interior-frio`, `fluorescente`.
Cada uno: HDRI de Poly Haven (CC0) para el ambiente, sol direccional con sombra, color de cielo y
niebla, y posproceso (tone mapping ACES, **bloom** en luces y faros, viñeta, algo de grano). Las
luces de farolas y ventanas se encienden solas en `noche`.

### 4.6 Licencias

Cada archivo de `assets/3d/` está en `assets/3d/catalogo.json` con `fuente`, `autor`, `url` y
`licencia`. `npm test` falla si hay un archivo sin entrada o con una licencia que no sea `CC0-1.0` o
`propio`. Así nunca entra por error un asset que no se pueda tener en un repo público.

---

## 5. Plantilla 3D (`src/`)

### 5.1 Componentes

- `Video3D.tsx`: la composición (1080×1920, 30 fps, duración desde `tiempos.json`). Un
  `<ThreeCanvas>` con el set y los actores del plano actual, y encima, en 2D, subtítulos, rótulos,
  audio, música y efectos (reutilizados).
- `Set.tsx`: monta las piezas de un set (cacheadas: dos planos seguidos en el mismo set no recargan
  nada).
- `Actor.tsx`: clona el GLB con `SkeletonUtils`, aplica vestuario y colores, y mueve el esqueleto con
  `AnimationMixer.setTime()` calculado desde el fotograma. Fundido de 0,3 s entre clips; desplazamiento
  entre marcas sincronizado con la zancada; mira hacia otro actor o a cámara girando cabeza y torso.
- `Camara.tsx`: tipos de plano `general`, `medio`, `primer-plano`, `detalle`, `contrapicado`,
  `picado`, `cenital`, `subjetivo`, `seguimiento` (va con el actor), `orbita`; movimientos `fija`,
  `dolly-in`, `dolly-out`, `paneo`, `golpe-zoom`; profundidad de campo en los primeros planos.
- `Pantalla.tsx`: el truco del retrovisor de la referencia: una segunda cámara que se pinta en un
  espejo, un móvil o una tele dentro de la escena.
- `Luz.tsx` y `Postpro.tsx`: los presets de 4.5.
- `Paseantes.tsx`: actores de fondo con ciclos de andar por la zona del set (semilla por vídeo).
- Galería de revisión (`npm run studio`): todos los actores con todos sus vestuarios, todas las
  animaciones sobre un actor, y cada set desde sus cámaras. Sirve para revisar la biblioteca y para
  que Claude Code mire fotogramas al crear sets.

### 5.2 Estilo de los rótulos

- Subtítulos de 2-3 palabras, blancos, gruesos, con sombra suave, como la referencia, fuera del 20 %
  inferior y del borde derecho (zonas de TikTok).
- Hook en grande los 2 primeros segundos.
- Opcional: número de paso («1», «2», «3») en las guías.

### 5.3 Montaje automático

Si la dirección no trae plano para un beat, el montaje lo elige: primer beat en general, cambio de
tipo de plano en cada corte, nunca dos planos iguales seguidos, contraplano cuando hay dos actores,
primer plano en el remate. Un beat de más de 3 s se parte en dos planos.

### 5.4 Perfil de calidad

`CALIDAD_RENDER`:

- `alta` (local, GPU): 1080×1920, sombras suaves, bloom, profundidad de campo, antialiasing.
- `rapida` (Actions, por software): el 3D se pinta a 2/3 de resolución (el `dpr` del canvas) y se
  escala, mientras subtítulos y rótulos siguen nítidos a 1080×1920; sombras duras, sin profundidad de
  campo; los mismos planos y el mismo guion.

---

## 6. Formato del guion

### 6.1 Guion (lo escribe Claude al crear el vídeo): `videos/<id>/guion.json`

```json
{
  "id": "2027-01-10-como-tirarte-un-pedo-sin-que-te-culpen",
  "tema": "sin-que-te-pillen",
  "titulo": "Cómo tirarte un pedo sin que te echen la culpa",
  "premisa": "Guía paso a paso, muy seria, para sobrevivir a un pedo en un ascensor lleno",
  "famosos": [],
  "hook": "Si te tiras un pedo en un ascensor, tienes cuatro segundos.",
  "caption": "Guárdalo, algún día te salvará la vida #humor #paridas #consejos",
  "narrador": { "voiceId": "…", "name": "David", "gender": "M" },
  "musica": "asking-questions",
  "reparto": [
    { "id": "tu", "nombre": null, "actor": "hombre-30-a", "vestuario": "oficina",
      "colores": { "parteArriba": "#dfe7f2", "parteAbajo": "#2b2f3a" }, "voiceId": null },
    { "id": "senora", "nombre": "La señora del perfume", "actor": "mujer-60-b", "vestuario": "elegante",
      "colores": { "parteArriba": "#7a1f3d" }, "voiceId": "…" }
  ],
  "sets": ["ascensor-oficina", "pasillo-oficina"],
  "beats": [
    { "texto": "Si te tiras un pedo en un ascensor, tienes cuatro segundos.", "habla": "narrador",
      "set": "ascensor-oficina", "luz": "fluorescente",
      "queSeVe": "Tú, quieto, mirando al frente. Las puertas se cierran detrás de la señora." },
    { "texto": "La mayoría se queda quieta, mirando al techo. Error.", "habla": "narrador",
      "set": "ascensor-oficina", "luz": "fluorescente",
      "queSeVe": "Tú mirando al techo, rígido. La señora arruga la nariz." },
    { "texto": "[shouts] ¿Quién ha sido?", "habla": "senora", "set": "ascensor-oficina",
      "luz": "fluorescente", "queSeVe": "Primer plano de la señora, indignada." }
  ]
}
```

### 6.2 Dirección (en otra llamada, después del audio, como ahora)

Con las duraciones reales de cada beat, Claude pasa `queSeVe` a valores del catálogo. El schema es
plano y sale de los catálogos (como `lib/catalogos` ahora), así que nunca puede pedir algo que la
plantilla no sepa hacer:

```json
{ "beat": 1, "plano": "primer-plano", "sujeto": "tu", "movimiento": "dolly-in",
  "actores": [
    { "id": "tu", "marca": "centro", "animacion": "rigido-nervioso", "miraA": "camara", "objeto": null },
    { "id": "senora", "marca": "puerta", "animacion": "olfatear", "miraA": "tu", "objeto": "bolso" }
  ],
  "efecto": "golpe-zoom", "sonido": "pedo-corto", "rotulo": "PASO 1" }
```

Separar guion y dirección mantiene los dos schemas pequeños (la API rechaza gramáticas demasiado
grandes) y deja lo creativo y lo técnico en llamadas distintas.

### 6.3 Reglas del guion (prompt + validación)

- Hook que se entienda en 2 segundos; tono **serio y seco** contando disparates; frases cortas (un
  beat = una frase de 1,5-4 s); remate final que cierre el vídeo. Sin preguntas al espectador ni
  «comenta» (como ahora).
- Entre `PALABRAS_MIN` y `PALABRAS_MAX` (con 60 s: 120-150; se recalibra con el narrador elegido).
- 1-4 actores con nombre, 1-3 sets, todos del catálogo; cada beat en un set del guion.
- Narrador casi siempre; frases cortas de personaje con voz de ElevenLabs para los gritos y remates.
- **Curiosidades reales**: solo datos conocidos y comprobables. El guion lleva `datos` con cada
  afirmación y una fuente, y una segunda pasada de Claude los revisa; si alguno no está claro, se
  quita.

---

## 7. Temas (`temas.md` nuevo)

Mismo mecanismo que ahora (apartados `## Nombre`, texto libre para Claude, `Opciones:`). De partida:

1. **Cómo sobreviviría X en Y**: un famoso o un personaje tipo en una época o lugar imposible
   («Busquets en la Edad Media», «un abuelo en una discoteca de Ibiza», «un oficinista en una isla
   desierta»). Sets medievales, playa, discoteca…
2. **Sin que te pillen**: guías paso a paso para salir airoso de situaciones bochornosas («tirarte un
   pedo sin que te echen la culpa», «irte de una reunión antes de tiempo», «comerte el último trozo
   de pizza»).
3. **El error que todos cometemos**: el formato exacto de la referencia («todo el mundo corre detrás
   del autobús, y es un error»).
4. **Tipos de personas en…**: el gimnasio, una boda, el ascensor, la playa. Muy fácil de animar con el
   reparto y los sets.
5. **Curiosidades reales contadas con escenas absurdas**: con la regla de veracidad de 6.3.
6. **Qué pasaría si…**: a escala humana («si los lunes no existieran», «si tu jefe pudiera leerte la
   mente»).

Hashtags por tema, como ahora.

---

## 8. Flujo de producción

Igual que ahora en lo importante (local primero, Actions de respaldo), más simple al no haber partes:

1. **Cola de guiones (local, sin API)**. Skill `guion-para-la-cola`: `scripts/cola.mjs encargo
   [--tema]` deja el prompt, el schema y el contexto (tema sorteado sin repetir el anterior, narrador
   sorteado, sets disponibles y en descanso, registro de lo ya contado); Claude Code escribe
   `guion.json`; `cola.mjs guion` lo valida y enseña palabras y duración estimada; `cola.mjs guardar`
   lo encola en `videos/<id>/` con `queued`.
2. **Assets que falten (solo en local)**. Si a un guion le viene muy bien un set u objeto que no
   existe, la skill `set-nuevo` lo compone con piezas del kit, renderiza sus fotogramas de revisión y
   lo añade al catálogo. Si no, se usa el más parecido.
3. **Preparar vídeos (local)**. `npm run preparar -- plan N` y `./preparar-todo.sh <días>` como
   ahora: ElevenLabs genera el audio (caché en `.cache/elevenlabs`), Claude Code responde el encargo
   de dirección (y el de alargar si no llega a la duración mínima), se renderiza con la GPU y se sube
   a la release `pendientes`. Si la cola se acaba, `preparar-todo` escribe guiones nuevos con `claude
   -p` (sin API, con la suscripción), como ahora con las historias.
4. **Publicar (Actions)**. El job `publicar` no cambia: en cada franja coge el más antiguo de
   `pendientes`, lo sube como artefacto, lo manda por Telegram, lo marca y lo borra de la release.
5. **Respaldo (Actions, solo si no queda ninguno)**. Con `RESPALDO=renderizar`: el primero de la cola
   de guiones o, si está vacía, uno que escribe la API (solo texto, eligiendo del catálogo: céntimos);
   dirección con la API; audio; render con `CALIDAD_RENDER=rapida`. Con `RESPALDO=avisar`, solo avisa.
   Si el render por software no cabe en el tiempo (fase 0), se parte el vídeo en trozos que renderizan
   varios jobs en paralelo (matriz de Actions con `frameRange`) y se unen con ffmpeg.

`registro.json` guarda cada vídeo publicado (`tema`, `titulo`, `premisa`, `famosos`, `sets`, `actores`,
`published`) para no repetir premisas ni títulos y para rotar sets, actores protagonistas y temas.

---

## 9. Costes

| | Local (lo normal) | Respaldo en Actions |
|---|---|---|
| Guion y dirección | 0 (Claude Code con la suscripción) | API: guion + dirección, solo texto: unos céntimos (ya no hay SVG que dibujar ni revisar con visión) |
| Voces | ElevenLabs: ~1.000 caracteres por vídeo de 60-75 s | Igual |
| Render | GPU del Mac | Gratis (repo público), lento |
| Assets | 0 (CC0, una vez) | Nunca se crean |
| Efectos de sonido nuevos | ElevenLabs, una vez (pedo, golpe, multitud, espadas, motor de autobús…) | — |

---

## 10. Fases

Cada fase acaba con algo que se puede ver y con `npm test` en verde.

| Fase | Qué | Hecho cuando |
|---|---|---|
| **0. Prueba técnica** | Un vídeo de 15 s en Remotion + three.js: 1 actor de MakeHuman, 3 animaciones de Quaternius retargeteadas, una calle con piezas de Kenney, cortes de cámara, día → noche con bloom, subtítulos. Medir el tiempo de render en el Mac (`angle`) y en Actions (`swangle`, 1080 y 720), renderizar dos veces y comparar fotogramas (determinismo), mirar la memoria | Criterios para seguir: Mac ≤ 10 min por cada 60 s de vídeo; Actions ≤ 60 min (o con trozos en paralelo); sin parpadeos; calidad parecida a la referencia. Si no, plan B (Blender + Remotion) |
| **1. Repo y esqueleto** | Crear el repo, copiar lo reutilizable (sección 3), quitar partes, SVG e historias; configuración, secrets, Telegram | El workflow publica un mp4 de prueba de `pendientes` en su franja |
| **2. Biblioteca mínima** | 8 actores, 40 animaciones, 6 sets, 20 objetos, 4 luces, catálogos con licencias y galería | Galería revisada; test de licencias |
| **3. Plantilla 3D** | `Actor`, `Set`, `Camara`, `Pantalla`, `Luz`, `Postpro`, `Paseantes`, subtítulos, montaje automático, perfiles de calidad | Un vídeo de 60 s escrito a mano con buena pinta |
| **4. Guion** | `temas.md`, prompt, schemas desde catálogos, validaciones, registro, cola local y su skill | 5 guiones en la cola que validan |
| **5. Audio y dirección** | Audio por beat, tiempos, encargo de dirección, alargar si no llega | Un guion de la cola → vídeo completo en local |
| **6. Preparar en local** | `preparar.mjs`, `preparar-todo.sh`, release `pendientes`, `ESTADO.md` | `./preparar-todo.sh 3` deja 9 vídeos subidos sin intervención |
| **7. Respaldo** | API para guion y dirección, render rápido, trozos en paralelo si hace falta, avisos | Con `pendientes` vacía, Actions publica un vídeo en su franja |
| **8. Crecer y pulir** | Skill `set-nuevo`, más sets y animaciones, expresiones faciales y boca para los personajes que hablan, efectos de sonido nuevos | Continuo |

---

## 11. Riesgos

| Riesgo | Qué hacer |
|---|---|
| El render 3D por software en Actions es demasiado lento | Fase 0 lo mide antes de nada. Perfil `rapida`, trozos en paralelo, más timeout (el repo público no paga minutos) o `RESPALDO=avisar` y tener siempre varios días preparados |
| Mac Intel con GPU integrada | La fase 0 mide en tu Mac; si va justo, menos sombras y sin profundidad de campo también en local |
| Personajes «raros» (valle inquietante, pies que patinan) | Caras neutras como la referencia, cámara variada y cortes rápidos; desplazamiento sincronizado con la zancada |
| Retargeting de animaciones con artefactos | Se hace una vez y se revisa en la galería; las malas no entran al catálogo |
| Parpadeos o fotogramas distintos entre renders | Todo desde `useCurrentFrame`, semillas, un solo contexto WebGL, comprobación de determinismo en la fase 0 |
| Licencias de assets | Solo CC0 o propio, comprobado por test |
| Famosos reales | Reglas de 2.4; lista blanca opcional |
| Peso del repo | GLB comprimidos con meshopt y un tope por archivo en `npm test`; si la biblioteca pasa de ~300 MB, se mueve a una release `biblioteca-3d` que se descarga con caché |
| Poca variedad visual con pocos sets | Rotación, luces distintas, vestuarios y colores; un set nuevo por cada 2-3 guiones en local |

---

## 12. Lo que necesito que decidas

1. **Duración**: ¿≥ 60 s para monetizar (recomendado) o 30-45 s como la referencia?
2. **Famosos reales**: ¿se permiten con las reglas de 2.4, con lista blanca, o nada de famosos?
3. **Nombre y visibilidad del repo**: ¿`tts-tv-3d` y público (recomendado)?
4. **Voces de personaje**: ¿solo narrador, como la referencia, o también frases cortas de personajes?
5. **Vídeos al día y horas**: ¿las mismas franjas (8, 12, 16) que el repo actual?
6. **Tu Mac**: ¿sigue siendo el Intel del README o uno con Apple Silicon? Cambia bastante el
   tiempo de render en 3D.

Con eso, el siguiente paso es la **fase 0**: puedo crear el repo (desde aquí solo se puede crear
privado; luego lo pasas a público en Settings) y montar la prueba técnica, midiendo el render por
software aquí (Linux, como Actions) y dejándote el comando para medirlo en tu Mac.
