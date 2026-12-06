# Guía y Principios de Desarrollo — ABA Punto de Venta

> **Este archivo es la fuente única de verdad para el flujo de trabajo y los principios de desarrollo del proyecto.**
> Claude debe **leer y aplicar este documento ANTES de**:
> - Realizar cualquier cambio en el código.
> - Generar o modificar artefactos de OpenSpec (`proposal.md`, `design.md`, `tasks.md`, `spec.md`).
>
> Si un cambio contradice algún principio de aquí, primero avísalo y propón cómo alinearlo.
>
> **Antes de empezar, `docs/PENDIENTES.md`.** Lo identificado y no cerrado de los dos repos vive ahí:
> pendientes, decisiones y deuda. Se lee antes de trabajar, para no redescubrir un problema conocido ni
> actuar sobre una decisión que no se ha tomado. Lo que aparezca y no sea del change en curso **se
> registra en el mismo commit en que se descubre y no se corrige ahí**. Ampliar el alcance es una
> decisión que se pregunta.

---

## Contexto del proyecto

- Sistema de punto de venta para **Alimentos Balanceados Alonso** (forrajería): ventas, compras, inventario, tablero y gastos.
- Este repositorio (`aba-punto-venta`, remoto `a.b.a-front`) es el **frontend**. El backend vive por separado en
  el repo hermano `../a.b.a-back` (ASP.NET Core 9 + EF Core + PostgreSQL, remoto `a.b.a-back`), corriendo en
  `http://localhost:5028`. Ambos se arrancan juntos con `npm start` (`scripts/start-with-backend.ps1`, que busca el
  backend en `../a.b.a-back` o en la ruta de la variable de entorno `ABA_BACKEND_PATH`), pero son
  **repos de Git independientes** — un cambio que toque ambos genera commits/PRs separados, uno por repo.
- **Docker Desktop es requisito.** La base de desarrollo es un PostgreSQL en Docker (`compose.dev.yml` del back):
  `npm start` y `npm run test:e2e` la levantan solos antes de `dotnet run` (`scripts/backend/start-dev-db.mjs`, que
  avisa si Docker no está abierto), y las pruebas del back (`dotnet test`) usan un PostgreSQL desechable de
  Testcontainers.
- Cambios que requieran datos o endpoints nuevos casi siempre implican tocar **ambos** repos: valida el contrato
  (forma del JSON, nombres de propiedades) contra los controladores y modelos reales del backend, no solo contra
  lo que el frontend espera.

## Stack del proyecto

- **Angular 21** con **componentes standalone** (patrón `standalone-architecture`, sin `NgModule` por feature).
- **NgRx** (store por feature: `actions`, `effects`, `reducer`, `selectors`).
- **PrimeNG** para UI.
- **ngx-translate** para internacionalización — **solo español** (ver Principio 1).
- **OpenSpec** (`schema: spec-driven`) para gestionar cambios en `openspec/`.
- Pruebas unitarias con **Vitest** (`@angular/build:unit-test`, jsdom): un `*.spec.ts` junto a cada archivo con
  lógica de `src/app`, datos de prueba en `src/app/testing/`. `npm test` corre una vez y termina;
  `npm run test:watch` se queda observando.
- Pruebas de punta a punta con **Playwright** en `e2e/` (`npm run test:e2e`), contra la app local.

---

## Flujo de trabajo Git

### Ramas base

- **`main`**: rama estable. No se trabaja directo sobre ella.
- **`dev`**: rama de integración. Toda rama de cambio se crea **a partir de `dev`**, nunca de `main`.
- Este modelo (`main` / `dev` / rama de cambio) aplica **igual en `a.b.a-front` y en `a.b.a-back`**.

### Nomenclatura de ramas

- Formato: `dev-<tipo>-<descripcion-en-kebab-case>`, creada desde `dev`.
- `<tipo>`: `feat`, `fix`, `chore`, `refactor`, `docs`, `test`, `perf`, `style`.
- Ejemplos:
  - `dev-feat-alerta-stock-bajo`
  - `dev-refactor-limpieza-compras`
  - `dev-fix-formato-kilos-abiertos`

**Comportamiento de Claude:** crea la rama él mismo, desde `dev` actualizado
(`git fetch -q origin && git checkout -b dev-<tipo>-<descripcion> origin/dev`), antes de tocar código.
Nunca empieza un change en la rama de otro. Si la rama necesita commits que aún no están en `dev`, la apila
sobre la rama que los tiene y lo anota en `docs/PENDIENTES.md`.

### Mensajes de commit (formato commitlint / Conventional Commits)

- Formato: `tipo(scope): descripción en minúscula`
- `tipo`: `feat`, `fix`, `chore`, `refactor`, `docs`, `test`, `perf`, `style`, `build`, `ci`.
- `scope`: área o feature afectada (ej. `ventas`, `compras`, `inventario`, `tablero`, `gastos`, `notificaciones`, `codigo-barras`).
- Ejemplos:
  - `feat(notificaciones): enviar alerta al encargado cuando el stock llega al minimo`
  - `refactor(compras): eliminar kilos reales y costo real huerfanos`
  - `chore(inventario): limpiar codigo muerto de la tabla de inventario neto`

- Siempre en **inglés**, con un cuerpo que explique el porqué cuando no sea obvio.
- Cada commit hace una sola cosa. Un cambio que toca los dos repos lleva un commit en cada uno.

**Comportamiento de Claude:** hace los commits él mismo, en la rama del change, cuando una unidad de
trabajo queda completa y sus compuertas pasan (`npm run build`, `npm test`, `npm run test:e2e` si tocó una
pantalla, `dotnet test` si tocó el back). Lo que cambia lleva sus pruebas nuevas o actualizadas en el mismo
commit; una prueba que falla por algo anterior al change se registra en `docs/PENDIENTES.md` y se marca como
omitida citando su ID, nunca se debilita.

**Todo defecto se detecta con una prueba automática.** Antes de corregir un defecto reportado, Claude escribe
la prueba que lo reproduce (unitaria si es de una pieza, E2E si es de lo que hace la persona en la app), la
corre y la ve fallar por el defecto; la corrección es lo que la hace pasar, y la prueba se queda como
regresión. Si un defecto llegó sin que ninguna prueba fallara, el change también cierra ese hueco.

### Formato de Pull Request

- **Título**: mismo formato que el commit — `tipo(scope): descripción en minúscula`.
  - Ejemplo: `feat(inventario): umbral minimo editable desde compras e inventario`
- **Descripción**, en español, con las siguientes secciones (usar las que apliquen, en este orden):
  1. `## Resumen` — 1-2 frases explicando qué resuelve el cambio y, si aplica, con qué endpoint/objeto de API interactúa.
  2. `## Cambios` — lista con viñetas; cada viñeta inicia con una **etiqueta corta en negrita** (área o capa afectada) seguida de `:` y la descripción.
  3. `## Pruebas` — comandos ejecutados (build, lint, tests) y su resultado; QA manual realizado (dispositivo/navegador, escenarios cubiertos).
  4. `## Nota / deuda` — *(opcional)* caveats, deuda técnica conocida o seguimientos pendientes antes de producción. Omitir la sección si no aplica.

- El change de OpenSpec se **archiva antes del PR** (`/opsx:archive`), para que el PR revise el mismo árbol
  que se fusiona.

**Comportamiento de Claude:** prepara el título y la descripción, y **pregunta antes** de hacer push y de
abrir el PR con `gh pr create` hacia `dev`. Una aprobación vale para ese paso, no para los siguientes. Nunca
fusiona un PR.

---

## Principios de desarrollo (obligatorios)

### 1. Sin textos hardcodeados → siempre i18n
- Todo texto visible al usuario se agrega en el diccionario `src/assets/i18n/es.json` (**único idioma: español**,
  no existe `en.json` ni se planea agregar).
- En plantillas/código se usa la clave de traducción (`| translate` / `TranslateService`), nunca el literal.
- Todas las pantallas ya están en `es.json` (`instalar-i18n-espanol`). Todo componente nuevo o modificado se
  escribe con claves desde el inicio. No es opcional.
- `provideI18n()` (`src/app/core/i18n/`) registra el diccionario, que viaja dentro del bundle, y el formato
  `es-MX` («$1,250.00»). Las etiquetas devuelven la clave y la plantilla la traduce. Los textos que llevan
  datos y los avisos se traducen con `TranslateService.instant()`. Un mensaje del backend no es una clave,
  así que se muestra tal cual.
- Los valores que se guardan como dato (categorías, apartados, «Publico general», «Sin proveedor») no son
  textos de pantalla: se quedan en el código. Solo su etiqueta visible sale del diccionario.
- Las pruebas comparan contra el diccionario con `t()` (`src/app/testing/translate.ts` y
  `e2e/support/textos.ts`), nunca contra el literal.

### 2. Principios SOLID
- Aplicar SOLID siempre:
  - **S**: responsabilidad única por componente/servicio/clase.
  - **O**: extender sin modificar lo existente cuando sea posible.
  - **L**: sustitución sin romper contratos.
  - **I**: interfaces pequeñas y específicas.
  - **D**: depender de abstracciones (inyección de dependencias de Angular).

### 3. Estructura de código estandarizada y coherente
- Al **crear o actualizar** cualquier componente, mantener la misma estructura que los componentes existentes para conservar estandarización y coherencia.
- Estructura de referencia de un feature (ver `src/app/features/inventory/` o `src/app/features/sales/` como ejemplo real en este repo):
  ```text
  <feature>/
  ├── <feature>-page.component.ts   (standalone, incluye template/estilos inline salvo que crezcan demasiado)
  ├── <feature>.store.ts            (fachada de NgRx para el componente)
  ├── README.md
  └── store/{<feature>.actions,<feature>.effects,<feature>.reducer,<feature>.selectors}.ts
  ```
- Convenciones: componentes standalone, view-model en camelCase, contrato de API (cable) en snake_case cuando aplique (el backend en .NET serializa en camelCase, validar contra los `record` reales antes de asumir el shape).
- Modelos y servicios compartidos por todos los features viven en `src/app/core/` (`pos.models.ts`, `pos-api.service.ts`); no dupliques ahí un modelo o llamada que ya exista.
- **Importaciones:** entre carpetas de primer nivel se usa el alias (`@core/*`, `@features/*`, `@layout/*`,
  `@testing/*`, `@env/*`, definidos en `tsconfig.json`); dentro de la misma carpeta, rutas relativas. Nunca
  `../../` hacia otra carpeta de `src/app`.
- **Arranque:** `src/main.ts` solo arranca la app; los providers viven en `src/app/app.config.ts`, agrupados por
  secciones (HTTP, i18n, avisos, NgRx, router). Un feature nuevo registra ahí su reducer y su effect. El store
  corre con `runtimeChecks` estrictos: el estado y las acciones no se mutan y se pueden serializar.
- **Configuración del build:** lo que cambia por build (la URL del backend, las Redux DevTools de desarrollo)
  vive en `src/environments/` (`environment.ts` y `environment.development.ts`, con `fileReplacements`), nunca
  escrito en un servicio.

### 4. Reutilizar estilos estandarizados
- Usar los estilos ya definidos en `src/assets/layout/` (`_base`, `_buttons`, `_forms`, `_cards`, `_tables`, `_badges`, `_primeng`, `_variables`).
- **No crear estilos nuevos si ya existen** equivalentes en `src/assets/layout/`.
- Solo agregar estilos nuevos cuando no exista uno reutilizable; hacerlo de forma coherente con las variables existentes en `_variables.scss`.

### 5. Sin código basura ni elementos huérfanos
- No dejar código muerto, imports sin usar, comentarios de scaffolding ni logs de depuración.
- `npm run logs:check` (`scripts/logs/check-debug-logs.mjs`) corre solo antes de `npm run build` y `npm test`.
  Falla si un `.ts` de `src/`, salvo los `*.spec.ts`, llama a `console.log`, `console.debug`, `console.info` o
  `console.trace`, aunque esté comentado. `console.warn` y `console.error` se permiten, porque reportan errores.
- `npm run i18n:check` (`scripts/i18n/check-i18n-keys.mjs`) corre después de `logs:check`, también antes de
  `npm run build` y `npm test`. Falla si `src/app` usa una clave que no está en `es.json`, o si `es.json`
  tiene una clave que nadie usa. Por eso las claves se escriben completas en el código, nunca armadas por
  concatenación.
- No dejar componentes, métodos, servicios, actions/effects/selectors ni claves i18n huérfanas (sin uso).
- Al eliminar una funcionalidad, limpiar todas sus referencias — **incluyendo el backend** cuando el campo o endpoint ya no se use desde el frontend (por ejemplo, campos que el frontend dejó de usar pero siguen vivos en los `record` de `backend aba`).

### 6. Documentación `.md` por componente
- En cada **creación o cambio** de un componente, **crear o actualizar** su `README.md`.
- Ejemplos de referencia: `src/app/features/sales/README.md` y `src/app/features/purchases/README.md`.
- Secciones estándar del README (usar las que apliquen, en este orden):
  1. `# <Nombre del feature>`
  2. `## Descripción`
  3. `## Responsabilidades y alcance`
  4. `## Estructura de archivos`
  5. `## Componentes`
  6. `## Modelos y contratos`
  7. `## Estado NgRx`
  8. `## Efectos y flujo de datos`
  9. `## Servicios y endpoints`
  10. `## Rutas e integración`
  11. `## Permisos y guards`
  12. `## UI/UX`
  13. `## Internacionalización`
  14. `## Manejo de errores y observabilidad`
  15. `## Pruebas`
  16. `## Dependencias`
  17. `## Limitaciones y trabajo pendiente`
  18. `## Notas de mantenimiento`

---

## Principios para OpenSpec

Al generar o actualizar artefactos en `openspec/changes/<id>/` (`proposal.md`, `design.md`, `tasks.md`, `spec.md`):

- **Alinear las tareas con los 6 principios de arriba.** En particular, las `tasks.md` deben incluir explícitamente (cuando apliquen):
  - Agregar/actualizar claves i18n en `src/assets/i18n/es.json` (Principio 1) — recordar que es el único diccionario, no hay `en.json`.
  - Respetar la estructura estándar del feature y NgRx (Principios 2 y 3).
  - Reutilizar estilos de `src/assets/layout/` (Principio 4).
  - Verificar que no queden elementos huérfanos ni `NgModule` residual, tanto en el frontend como en `backend aba` cuando aplique (Principio 5).
  - Crear/actualizar el `README.md` del feature con el formato estándar (Principio 6).
  - Crear/actualizar el `*.spec.ts` correspondiente.
  - Actualizar `docs/PENDIENTES.md` al inicio (en el mismo commit que los artefactos) y cerrar sus registros con
    evidencia al final.
  - Si el change toca una pantalla, probarla en la app con la skill **`qa-playwright`** antes del PR: las suites
    de `e2e/` de las pantallas que toca, más la suite de lo nuevo con los escenarios de sus specs, y la
    evidencia en la tarea de QA (ver `e2e/README.md`).
- Las reglas de `openspec/config.yaml` repiten lo esencial de esta sección para que los artefactos lo hereden;
  si se cambia aquí, se cambia allá.
- Para implementar un change aprobado en una conversación nueva, con el contexto limpio, se usa la skill
  `handoff-approved-openspec-change`.
- Reutilizar servicios/catálogos existentes en lugar de duplicarlos.
- Confirmar rutas, permisos (`Permits`), menú y guards afectados.
- Cuando el cambio requiera datos o comportamiento nuevo del lado del servidor, dejar explícito en `design.md` qué controlador/`record` de `backend aba` se toca o se crea.
- Mantener el estilo y granularidad de tareas de los cambios ya archivados en `openspec/changes/archive/` como referencia (a medida que existan).

---

## Recordatorio de comportamiento de Claude

- Antes de cualquier cambio o de generar tareas OpenSpec: **consultar este archivo y `docs/PENDIENTES.md`**.
- **Claude crea las ramas y hace los commits.** **Pregunta antes** de hacer push, abrir un PR y cualquier acción
  difícil de revertir (borrar la base de desarrollo, reescribir historia). Una aprobación vale para ese paso, no para los
  siguientes.
- **La memoria del agente es solo para hechos de la máquina** (rutas, herramientas instaladas). Lo que es del
  proyecto (decisiones, pendientes, contexto de un change) va al repositorio, para que sobreviva a un cambio de
  laptop.
