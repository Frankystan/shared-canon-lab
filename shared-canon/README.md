# shared-canon

Contratos y utilidades de fechas compartidos por Angular y Cloud Functions. Versión 1.3.1, generada desde `dm-perplexity-fechas-zonas-horarias.md` v3.2.0.

- Angular: `import { … } from "shared-canon"` y `"shared-canon/schemas/…"`.
- Functions: `import { … } from "#shared-canon"` y `"#shared-canon/schemas/….js"`. Es una copia generada en cada build.
- Comprobar: `npm --workspace shared-canon run check`.

No edites aquí el núcleo (`src/temporal`): cámbialo en el documento y reinstala. Los contratos de `src/schemas` sí se adaptan a cada proyecto.
