// Historia mínima para las pruebas (no depende de nada del repo que pueda cambiar).
const escena = (background, camera, characters, lines, cameraTarget = null) => ({ background, camera, cameraTarget, characters, lines });
const pj = (id, position, expression = "neutral", action = "idle") => ({ id, position, expression, action });
const linea = (speaker, text, expression = null) => ({ speaker, text, expression });

export const historiaDePrueba = () => ({
  id: "prueba",
  title: "La boda de Valeria",
  narrator: { voiceId: "narrador", name: "Narradora", gender: "female" },
  characters: [
    { id: "valeria", name: "Valeria", gender: "female", voiceSlot: "VOZ_1", voiceId: "v1", colors: {} },
    { id: "sebastian", name: "Sebastián", gender: "male", voiceSlot: "VOZ_2", voiceId: "v2", colors: {} },
  ],
  parts: [
    {
      part: 1,
      title: "El nombre equivocado",
      hook: "En pleno altar, mi novio dijo el nombre de otra mujer.",
      recap: "",
      caption: "Lo que pasó en mi boda. Parte 1/1 #telenovela",
      scenes: [
        escena("iglesia", "zoom-in", [pj("valeria", "center", "happy")], [
          linea("narrator", "Valeria llevaba años soñando con este día. La iglesia estaba llena de flores blancas."),
          linea("valeria", "Hoy empieza el resto de mi vida.", "in-love"),
        ]),
        escena("iglesia", "static", [pj("valeria", "left", "in-love"), pj("sebastian", "right", "happy", "enter-right")], [
          linea("narrator", "Sebastián llegó al altar con una sonrisa perfecta. Demasiado perfecta."),
          linea("sebastian", "Estás preciosa, mi amor. Nunca había estado tan seguro de algo."),
        ]),
        escena("iglesia", "dramatic-zoom", [pj("valeria", "left"), pj("sebastian", "right", "in-love")], [
          linea("narrator", "Llegó el momento de los votos. Sebastián tomó aire y dijo:"),
          linea("sebastian", "Yo, Sebastián, te acepto a ti… Camila."),
        ], "sebastian"),
        escena("iglesia", "static", [pj("valeria", "left", "surprised", "shake"), pj("sebastian", "right", "surprised")], [
          linea("valeria", "¿Camila? ¿Dijiste Camila? ¿Mi mejor amiga?"),
          linea("sebastian", "Valeria, yo… no es lo que piensas.", "sad"),
        ]),
        escena("salon-mansion", "pan-right", [pj("valeria", "left", "crying", "approach"), pj("sebastian", "right", "sad", "turn-away")], [
          linea("narrator", "Esa misma tarde, Valeria se arrancó el velo con las manos temblando."),
          linea("valeria", "¡Dímelo a la cara! ¿Desde cuándo me engañas?"),
        ]),
        escena("salon-mansion", "zoom-in", [pj("valeria", "left", "angry", "slap"), pj("sebastian", "right", "surprised")], [
          linea("valeria", "¡Eres un mentiroso!"),
          linea("narrator", "El golpe resonó en todo el salón. Y entonces sonó el timbre."),
        ]),
      ],
    },
  ],
});
