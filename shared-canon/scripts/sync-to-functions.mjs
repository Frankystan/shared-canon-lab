#!/usr/bin/env node
// shared-canon/scripts/sync-to-functions.mjs | Generado por instalar-shared-canon.mjs
// Firebase solo sube functions/, así que un enlace al workspace no llega a producción.
// Copia la fuente (sin pruebas) y la compila cada proyecto de functions con su tsc.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SOURCE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../src");
const TARGET = path.resolve(process.argv[2] ?? "src/generated/shared-canon");
const BANNER = "// GENERADO desde shared-canon/src: no editar.\n";
// El destino se vacía: se exige el nombre esperado para no borrar otra carpeta.
if (path.basename(TARGET) !== "shared-canon" || path.basename(path.dirname(TARGET)) !== "generated") {
    throw new Error(`Destino no válido: ${TARGET}`);
}

const files = fs
    .readdirSync(SOURCE, { recursive: true, encoding: "utf8" })
    .filter((name) => name.endsWith(".ts") && !name.endsWith(".spec.ts"));
if (!files.includes("index.ts")) throw new Error(`Falta index.ts en ${SOURCE}`);

let written = 0;
for (const name of files) {
    const target = path.join(TARGET, name);
    const content = BANNER + fs.readFileSync(path.join(SOURCE, name), "utf8");
    if (fs.existsSync(target) && fs.readFileSync(target, "utf8") === content) continue;
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content);
    written += 1;
}
for (const name of fs.readdirSync(TARGET, { recursive: true, encoding: "utf8" })) {
    const target = path.join(TARGET, name);
    if (fs.statSync(target).isFile() && !files.includes(name)) fs.rmSync(target);
}
console.log(`shared-canon → functions: ${files.length} archivos (${written} actualizados)`);
