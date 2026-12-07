import assert from "node:assert/strict";
import { test } from "node:test";
import { argumentosClaude, entornoSinApi } from "../lib/claude-code.mjs";
import { VARIABLES_MODELO, modeloClaude } from "../lib/config.mjs";

test("a `claude` nunca le llega la clave de la API (cobraría por la API y no por la suscripción)", () => {
  const env = entornoSinApi({ ANTHROPIC_API_KEY: "sk-ant-x", ANTHROPIC_AUTH_TOKEN: "t", PATH: "/bin", ELEVENLABS_API_KEY: "e" });
  assert.deepEqual(env, { PATH: "/bin", ELEVENLABS_API_KEY: "e" });
});

test("argumentos de claude -p: respuesta con schema y sin herramientas, o agente con permisos acotados", () => {
  const schema = { type: "object" };
  const r = argumentosClaude({ systemFile: "s.md", schema, effort: "medium" });
  assert.equal(r[0], "-p");
  assert.deepEqual(r.slice(r.indexOf("--tools"), r.indexOf("--tools") + 2), ["--tools", ""]);
  assert.equal(r[r.indexOf("--json-schema") + 1], JSON.stringify(schema));
  assert.equal(r[r.indexOf("--system-prompt-file") + 1], "s.md");
  assert.ok(!r.includes("--permission-mode"));
  assert.equal(r[r.indexOf("--model") + 1], "opus");
  assert.ok(r.includes("--strict-mcp-config"));
  assert.equal(r[r.indexOf("--setting-sources") + 1], "project,local");

  const a = argumentosClaude({ allowedTools: ["Read", "Bash(node x:*)"], effort: "high" });
  assert.equal(a[a.indexOf("--permission-mode") + 1], "acceptEdits");
  assert.equal(a[a.indexOf("--allowedTools") + 1], "Read,Bash(node x:*)");
  assert.equal(a[a.indexOf("--tools") + 1], "Read,Bash");
  assert.ok(!a.includes("--json-schema") && !a.includes("--system-prompt-file"));

  const s = argumentosClaude({ modelo: "sonnet", systemFile: "s.md", schema });
  assert.equal(s[s.indexOf("--model") + 1], "sonnet");
});

test("modelo de cada tarea: opus por defecto, o el que diga su variable (opus, sonnet o haiku)", () => {
  const antes = Object.fromEntries(Object.values(VARIABLES_MODELO).map((v) => [v, process.env[v]]));
  try {
    for (const v of Object.values(VARIABLES_MODELO)) delete process.env[v];
    for (const tarea of Object.keys(VARIABLES_MODELO)) assert.equal(modeloClaude(tarea), "opus");
    process.env.MODELO_DIRECCION = " Sonnet ";
    process.env.MODELO_DIBUJOS = " ";
    assert.equal(modeloClaude("direccion"), "sonnet");
    assert.equal(modeloClaude("dibujos"), "opus");
    assert.equal(modeloClaude("historia"), "opus");
    process.env.MODELO_ALARGAR = "gpt-5";
    assert.throws(() => modeloClaude("alargar"), /MODELO_ALARGAR tiene que ser opus, sonnet, haiku/);
    assert.throws(() => modeloClaude("musica"), /No hay ninguna tarea "musica"/);
  } finally {
    for (const [v, valor] of Object.entries(antes)) {
      if (valor === undefined) delete process.env[v];
      else process.env[v] = valor;
    }
  }
});
