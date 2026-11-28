import assert from "node:assert/strict";
import { test } from "node:test";
import { cabecera, copiable, pieVideo } from "../lib/telegram.mjs";
import { ponerVariable } from "../telegram.mjs";

test("el pie del vídeo lleva la parte y la descripción copiable, con el HTML escapado", () => {
  const pie = pieVideo({ titulo: "Amor & <Odio>", parte: 2, total: 4, descripcion: "Ella lo sabía todo. Parte 2/4 #telenovela #drama\n" });
  assert.equal(pie, "🎬 <b>Amor &amp; &lt;Odio&gt;</b> · parte 2 de 4\n\n<code>Ella lo sabía todo. Parte 2/4 #telenovela #drama</code>");
  assert.equal(copiable("  a < b  "), "<code>a &lt; b</code>");
  assert.equal(cabecera({ titulo: "X", parte: 1, total: 3 }), "🎬 <b>X</b> · parte 1 de 3");
});

test("si la descripción no cabe en el pie del vídeo, va aparte", () => {
  assert.equal(pieVideo({ titulo: "X", parte: 1, total: 2, descripcion: "a".repeat(1100) }), null);
});

test("guardar el chat en el .env cambia la línea si existe y si no la añade", () => {
  assert.equal(ponerVariable("A=1\nTELEGRAM_CHAT_ID=\nB=2\n", "TELEGRAM_CHAT_ID", 123), "A=1\nTELEGRAM_CHAT_ID=123\nB=2\n");
  assert.equal(ponerVariable("A=1", "TELEGRAM_CHAT_ID", 123), "A=1\nTELEGRAM_CHAT_ID=123\n");
  assert.equal(ponerVariable("A=1\n\n", "TELEGRAM_CHAT_ID", -5), "A=1\nTELEGRAM_CHAT_ID=-5\n");
});
