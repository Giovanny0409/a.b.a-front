## 1. Registros

- [x] 1.1 En `docs/PENDIENTES.md`, en el mismo commit que los artefactos:
  - Decisiones nuevas: **D-08** el sistema es para negocios pequeños y medianos, con modelo compartido
    (varios negocios en una instalación) y despliegue en Docker en un host o en una mini PC del local; se
    elige siempre la opción de menor costo de operación (reemplaza la parte de D-04 que dice que no hay
    publicación ni ambientes). **D-09** PostgreSQL como base de datos, por D-08.
  - Pasar P-31 a «En curso» con este change.
  - Registros nuevos con el siguiente ID libre: fechas sin zona horaria (el Historial y el corte del
    Tablero quedan 6 h adelantados), en curso con este change; venta doble entre dos cajas simultáneas,
    en curso con este change; compra de bultos con decimales que se trunca (`(int)line.Quantity` en
    `RegisterPurchase`); productos por pieza siempre «necesita resurtir» (`sealedBags <= MinBags` con 0 y
    0); y para changes futuros: compras sin encabezado ni lote ligado a la compra, sin kárdex de
    inventario, venta sin forma de pago, estado ni folio, y apartados y categorías fijos de un solo
    negocio.

## 2. Base de desarrollo y proveedor (back)

- [x] 2.1 Crear `compose.dev.yml` con PostgreSQL 17 solo en `127.0.0.1:5432` (D2). Agregar al
  `.gitignore` lo que haga falta y quitar `*.db` solo cuando ya no quede ningún `aba.db`.
- [x] 2.2 En `backend-aba.csproj`, cambiar el proveedor de SQLite por `Npgsql.EntityFrameworkCore.PostgreSQL`
  y agregar `EFCore.NamingConventions` (D1). En `Program.cs`, `UseNpgsql(...).UseSnakeCaseNamingConvention()`
  y error claro si falta la cadena. Cadena de desarrollo en `appsettings.Development.json`; quitarla de
  `appsettings.json`.

## 3. Pruebas primero (back)

- [x] 3.1 Agregar `Testcontainers.PostgreSql` y reescribir `TestDatabase` y `ApiFactory` sobre
  `PostgresFixture` con base plantilla (D13). Quitar `Microsoft.Data.Sqlite` de las pruebas y borrar
  `AddProductKindMigrationTests` (D3).
- [x] 3.2 Escribir, antes de corregir, las pruebas de los defectos y anotar cómo fallan:
  - `ApiTests`: una venta registrada y luego leída en `GET /api/history/sales` trae `soldAt` terminado en
    `Z` (fechas, D4).
  - `PosStoreSaleTests`: dos contextos cobran el único bulto al mismo tiempo; uno se registra y el otro se
    rechaza sin venta, y el bulto se vende una sola vez (D9). Por HTTP, el rechazo es `409` con su mensaje.
  - `PosStorePurchaseTests`: una compra con dos líneas «Avena Rolada» nuevas crea un solo producto (P-31);
    «Maíz  Quebrado» reutiliza «maiz quebrado» (D8).
  - `PosStoreCatalogTests`: la base rechaza un lote con `remaining_kg` mayor que `marked_kg` (D10).
  - **Cómo fallaron (2026-12-04):** la de fechas, todavía sobre SQLite, con `Assert.EndsWith() Failure:
    Expected end: "Z"`; sobre PostgreSQL pasa sin más cambio, porque Npgsql devuelve `Kind = Utc`. Las otras 9,
    sobre PostgreSQL con el modelo anterior: las dos cajas cobran el único bulto (en `PosStore` y por HTTP en
    `/api/sales` y `/api/sales/batch`, dos `200`: «contained 2 matching items») y el reintento no falla;
    «Avena Rolada» en dos líneas crea dos productos (IDs distintos), y con tipos distintos no se rechaza;
    «Maíz  Quebrado» y «Forrajería  López» crean otro producto y otro proveedor; dos compras simultáneas
    registran las dos; y la base guarda el bulto con más kilos de los marcados («No exception was thrown»).

## 4. Esquema (back)

- [x] 4.1 En `AppDbContext`: precisión de decimales (D5), enums como texto (D6), `NormalizedName` con
  índice único en productos y proveedores (D8), `Version` como `xmin` en los lotes (D9), restricciones
  `CHECK` (D10), índices (D11), `CreatedAt` con su interceptor y `Phone` opcional (D12).
- [x] 4.2 Borrar `Migrations/` y generar `dotnet ef migrations add InitialPostgres`. Revisar el SQL
  generado (`dotnet ef migrations script`): tipos, nombres en `snake_case`, índices y `CHECK`.

## 5. Código (back)

- [x] 5.1 `NameNormalizer.Normalize` y búsqueda por `NormalizedName` en `FindOrCreateProduct` y
  `FindOrCreateSupplier`, primero en `Local` y después en la base; traducir la violación `23505` a
  `InvalidOperationException` (D8).
- [x] 5.2 `RegisterSaleBatch`: dejar que `DbUpdateConcurrencyException` salga sin `Commit`;
  `SalesController` la responde como `409 { message }` en `POST /api/sales` y `POST /api/sales/batch` (D9).
- [x] 5.3 `Guid.CreateVersion7()` en todo `PosStore` (D7). Respuestas de proveedor con `""` cuando el
  teléfono es nulo (D12).
- [x] 5.4 `dotnet build` sin advertencias y `dotnet test` en verde, sin omitidas. Las pruebas de 3.2 pasan.

## 6. Front, scripts y documentación

- [x] 6.1 `scripts/start-with-backend.ps1` y la entrada del backend en `playwright.config.ts` levantan
  `compose.dev.yml` antes de `dotnet run`, y avisan si Docker no está abierto (D14).
- [x] 6.2 Actualizar `README.md` y `CLAUDE.md` de los dos repos: PostgreSQL en el stack, Docker Desktop
  como requisito, cómo levantar la base de desarrollo, y que las pruebas del back usan Testcontainers.
- [x] 6.3 Verificar que no quede nada de SQLite: paquetes, `using Microsoft.Data.Sqlite`, menciones a
  `aba.db` en código, scripts, specs y documentación.

## 7. Verificación y cierre

- [x] 7.1 QA: no cambia ninguna pantalla, pero cambia la base debajo de todas. Correr la batería completa
  `npm run test:e2e` con el backend sobre PostgreSQL, y revisar a mano en Historial que la hora de una
  venta recién hecha sea la hora local.
  - **Evidencia (2026-12-04):** front `:4200`, backend `:5028` arrancado por Playwright desde cero, base de
    desarrollo en PostgreSQL 17 (`compose.dev.yml`, levantada por `scripts/backend/start-dev-db.mjs`).
    `npm run test:e2e`: **31 pasaron** (las 30 de antes y la suite nueva `e2e/historial-hora/`). La revisión
    de la hora en Historial quedó automática en esa suite: con el navegador en `America/Mexico_City`, una
    venta cobrada en Ventas sale en Historial con su hora local. Para comprobar que detecta P-36 se corrió
    una vez una copia temporal que quitaba la `Z` de las fechas, como el backend de SQLite: falló con
    `Expected: "04/12/2026 19:35"`, `Received: "05/12/2026 01:35"`. Datos: «Alimento pollo de engorda Malta
    Cleyton 40 kg» (1 bulto comprado por la API y vendido). Sin defectos nuevos.
- [x] 7.2 Compuertas: `npm run build`, `npm test` y `dotnet test`.
  - **Evidencia (2026-12-04):** `npm run build` correcto; `npm test` 32 archivos, 199 pruebas; `dotnet build`
    0 advertencias; `dotnet test` 93 pasan, 0 omitidas (antes 76).
- [x] 7.3 `openspec validate migrar-a-postgres --strict`.
  - **Evidencia (2026-12-04):** el comando se detenía en `openspec/config.yaml` por P-26 (línea 43, el
    renglón que empezaba con `PR: `). Con aprobación del usuario se corrigió en este change (la regla dice
    «antes del PR, con las suites…»), y la respuesta es «Change 'migrar-a-postgres' is valid», sin aviso
    de `config.yaml`.
- [x] 7.4 En `docs/PENDIENTES.md`, cerrar P-31 y los registros de fechas y concurrencia con su evidencia.
