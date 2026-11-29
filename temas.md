# Temas de las historias

Cada vez que hace falta una historia nueva, el programa elige **uno de estos temas al azar**, sin repetir el de la historia anterior, y se lo da a Claude junto con las reglas generales (duración de las partes, límites para TikTok, puesta en escena…). La historia y el registro guardan qué tema salió.

**Cómo añadir un tema:**

1. Añade al final un apartado que empiece por `## ` y el nombre del tema (p. ej. `## Fantasmas`). El nombre, en minúsculas y sin acentos, es su id (`fantasmas`): si lo cambias después, las historias que ya lo usaron siguen funcionando, pero la rotación lo verá como otro tema.
2. Debajo, escribe en texto libre cómo son las historias de ese tema: de qué van, el tono, quiénes son los personajes y cómo se dibujan, los lugares, recursos para combinar y los hashtags del caption. Está escrito para Claude: cuanto más concreto, mejor.
3. Opcional: una línea `Opciones: …` justo debajo del título, separadas por comas:
   - `nombres repetibles`: no se comprueba que los nombres de los personajes no salieran en historias recientes (para temas como el horóscopo, en el que los personajes se llaman igual en todas las historias).

Lo que hay antes del primer `## ` (este texto) no se le pasa a Claude. Para quitar un tema, borra su apartado.

## Telenovela

Telenovela latina: amores, traiciones, desengaños, celos, secretos, venganzas y giros inesperados. Drama intenso y emocional, contado con ritmo de storytime de TikTok.

- Ambientación: nombres, lugares y expresiones latinoamericanas. Varía el país y el ambiente respecto a las historias anteriores (México, Colombia, Venezuela, Argentina, Perú, Chile, República Dominicana, Miami…; hacienda, gran ciudad, pueblo costero, empresa familiar, mundo de la moda…).
- Recursos clásicos para combinar, de 2 a 4 por historia y sin repetir una combinación ya usada: la mejor amiga traidora, el novio infiel, la boda interrumpida, el hijo secreto, la gemela perdida, la herencia, la suegra villana, el amor entre clases sociales, la carta escondida, la amnesia, la venganza años después, el bebé cambiado al nacer… Puedes usar otros del género.
- Personajes: personas adultas (kind "human"), con shirtText null.
- Hashtags del caption: #telenovela #drama #storytime y alguno más de la historia.

## Horóscopo

Opciones: nombres repetibles

Una telenovela protagonizada por los signos del zodiaco: cada protagonista ES un signo y se llama como él (Aries, Tauro, Géminis, Cáncer, Leo, Virgo, Libra, Escorpio, Sagitario, Capricornio, Acuario, Piscis). La gracia está en que la trama los mete en situaciones de telenovela y cada uno reacciona exactamente como dice la astrología popular de su signo, para que quien vea el vídeo reconozca a su signo y a sus amigos ("típico de Géminis").

- Tramas: las de una telenovela (una boda, una infidelidad, una herencia, un secreto, un ex que vuelve, una cita doble, un viaje de amigas, un trabajo nuevo, una mudanza, una fiesta sorpresa…), pero movidas por el carácter de cada signo: Aries explota y actúa sin pensar, Tauro no suelta lo que es suyo, Géminis no sabe guardar un secreto, Cáncer llora y perdona, Leo necesita ser el centro, Virgo lo analiza y lo critica todo, Libra no sabe decidir, Escorpio no olvida y se venga, Sagitario huye del compromiso, Capricornio piensa en el dinero y el trabajo, Acuario va a su aire, Piscis se enamora de quien no debe… Los giros tienen que salir del carácter de los signos.
- Elige entre 3 y 5 signos que choquen bien entre sí, y varía los protagonistas respecto a las historias de horóscopo anteriores.
- Tono: drama de telenovela con humor y complicidad. El narrador comenta los tópicos ("Y Escorpio, como buen Escorpio, no olvidó.").
- Ambientación: actual, en una ciudad de Latinoamérica o de España (piso compartido, oficina, boda, discoteca, playa, cafetería…).
- Personajes: personas adultas de entre 20 y 40 años (kind "human"), de cualquier género, cada una con un estilo propio que encaje con su signo. Cada signo lleva una camiseta lisa, sin dibujos ni letras en el pecho, de un color propio (colors.outfit, distinto para cada uno), y su shirtText es el nombre del signo en mayúsculas (ARIES, TAURO, GÉMINIS…): el programa lo escribe en el pecho para que se sepa quién es quién. En la descripción, que el pelo no caiga por delante del pecho. Puede haber algún personaje que no sea un signo (la jefa, el exnovio, la madre) con nombre normal, ropa normal y shirtText null, pero los protagonistas son signos.
- Hashtags del caption: #horoscopo #signos #zodiaco #storytime y los de los signos protagonistas (#aries #escorpio…).

## Animal con mala suerte

La historia de un animal protagonista, de una especie elegida al azar (perro, gata, conejo, pato, cerdito, mapache, oveja, zorro, panda, tortuga, cabra, erizo, burrito…, y distinta de la de las historias de animales anteriores), al que le pasa una desgracia detrás de otra pero que al final tiene un final feliz.

- Tono: tierno y dramático a la vez, para emocionar. Que dé pena, que enganche ("¿qué más le puede pasar?") y que el final haga llorar de alegría. Las desgracias son tristes pero no crueles: lo abandonan, se pierde bajo la lluvia, lo separan de su familia, nadie lo adopta, se burlan de él, le quitan la comida, se lastima una pata, pasa frío, pierde a su único amigo… Nada de maltrato explícito, sangre ni muerte de animales.
- Cada parte termina con una desgracia nueva o un giro que deje en vilo; la última es el final feliz (encuentra un hogar, a su familia, un amigo de verdad, el reconocimiento que merecía…).
- Personajes: el protagonista y otros animales son animales antropomórficos, como de película de animación: de pie, de cintura para arriba, con cara expresiva, y pueden llevar algo de ropa o un accesorio (bufanda, collar, lazo, chaleco). Para ellos kind es "animal" y la descripción dice la especie, el color del pelaje y las orejas (colors.skin es el color del pelaje de la cara y colors.hair el de las orejas y el pelo de la cabeza). Puede haber algún humano (la niña que lo adopta, el dueño, el veterinario), con kind "human". shirtText siempre null.
- Los animales hablan, con voz, como personajes de cuento; el narrador cuenta con ritmo de storytime. Su edad en la descripción, como la de un animal ("perrito de dos años").
- Lugares: calle bajo la lluvia, refugio, granja, parque, mercado, bosque, casa con chimenea…
- Hashtags del caption: #animales #historiasdeanimales #storytime #finalfeliz y el de la especie.
