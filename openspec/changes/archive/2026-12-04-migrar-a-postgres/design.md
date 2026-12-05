## Context

El back (`a.b.a-back`) guarda todo en SQLite (`aba.db`) con EF Core 9 y dos migraciones (`InitialSchema`,
`AddProductKind`). `AppDbContext` define 8 entidades sin precisión en los decimales, sin índices únicos
(solo los de las llaves foráneas) y con `Product.Kind` como número mientras los demás enums son texto. Las
fechas se escriben con `DateTime.UtcNow`, pero SQLite las devuelve con `Kind = Unspecified`, así que
`System.Text.Json` las serializa sin `Z` y el front (`new Date(...)`, pipe `date`) las interpreta como hora
local de México.

`PosStore.RegisterSaleBatch` usa una transacción y guarda línea por línea (P-11). En SQLite las escrituras
van en fila, así que dos ventas simultáneas no chocan. En PostgreSQL, con *Read Committed*, dos
transacciones pueden leer el mismo bulto sellado y marcarlo vendido las dos.

`FindOrCreateProduct` y `FindOrCreateSupplier` buscan por nombre en la base con `ToLower()`, pero no en lo
agregado dentro de la misma compra (P-31), y nada en la base impide el duplicado.

Las pruebas (`tests/BackendAba.Tests`) usan SQLite en memoria con las migraciones reales (`TestDatabase`,
`ApiFactory`), y `AddProductKindMigrationTests` prueba la migración de datos de `AddProductKind`.

## Goals / Non-Goals

**Goals:**
- PostgreSQL como única base, en desarrollo, pruebas y producción.
- Fechas UTC de punta a punta; dinero y cantidades con precisión fija; enums como texto; nombres en
  `snake_case`.
- Que la base, y no solo el código, impida nombres duplicados, existencias negativas y ventas dobles por
  concurrencia.
- Sin cambios en la forma del JSON de la API.

**Non-Goals** (cada uno va en su propio change):
- `TenantId`, usuarios y login (`negocios-y-usuarios`).
- Encabezado de compra, kárdex de inventario y lotes por cantidad (`rediseno-compras-e-inventario`).
- Forma de pago, estado, folio y cancelación de ventas (`ventas-completas`).
- Qué bulto se vende primero (P-13): los índices de este change lo dejan listo, pero la regla no cambia.
- Dockerfiles de la API y del front, y el compose de despliegue (`desplegar-en-docker`).
- Base aparte para las pruebas E2E (P-08).
- `IsActive` en productos y proveedores: se agrega cuando exista la pantalla que lo use, para no dejar una
  columna huérfana.

## Decisions

**D1. Proveedor Npgsql y configuración.** `backend-aba.csproj` cambia `Microsoft.EntityFrameworkCore.Sqlite`
por `Npgsql.EntityFrameworkCore.PostgreSQL` 9.x y agrega `EFCore.NamingConventions` 9.x. `Program.cs` usa
`UseNpgsql(connectionString).UseSnakeCaseNamingConvention()`. La cadena sale de
`ConnectionStrings:DefaultConnection`: en `appsettings.Development.json` apunta a la base de
`compose.dev.yml`; en `appsettings.json` no hay cadena, y en producción llega por la variable de entorno
`ConnectionStrings__DefaultConnection`. Si falta, la API no arranca y lo dice en el log.

**D2. Base de desarrollo.** `compose.dev.yml` (nuevo, en la raíz del back) levanta solo `postgres:17-alpine`
con base, usuario y contraseña `aba`/`aba`/`aba_dev`, publicado únicamente en `127.0.0.1:5432`, con
volumen `aba_pg_dev` y `healthcheck` con `pg_isready`. Se levanta con
`docker compose -f compose.dev.yml up -d --wait`. La contraseña es solo de desarrollo; las de producción
van en el `.env` del change de despliegue.

**D3. Migraciones desde cero.** Se borran `Migrations/` completa y `AddProductKindMigrationTests`, y se
genera `InitialPostgres`. No hay datos que conservar (D-06). Alternativa descartada: convertir las
migraciones de SQLite, que traen tipos `TEXT`/`INTEGER` y SQL propio de SQLite (`AddProductKind`).

**D4. Fechas.** Npgsql mapea `DateTime` a `timestamptz`, exige `Kind = Utc` al escribir y devuelve
`Kind = Utc` al leer, así que la API responde `2026-12-02T20:15:00Z`. Todo el código ya escribe
`DateTime.UtcNow`; la siembra también. El front no cambia: `new Date('...Z')` y el pipe `date` muestran la
hora local correcta, y el corte de las 14:00 del Tablero empieza a cuadrar.

**D5. Tipos numéricos.** `ConfigureConventions` fija `decimal` en `numeric(12,2)` (dinero) y se sobrescribe
por propiedad:
- `numeric(14,4)`: `BagLot.PurchaseCost` (costo por bulto, sale de una división).
- `numeric(12,3)`: `BagLot.MarkedKg`, `BagLot.RemainingKg`, `UnitLot.Quantity`,
  `UnitLot.RemainingQuantity`, `Purchase.Quantity`, `Purchase.MarkedKg`, `SaleLine.Quantity`.
- El resto (precios, inversión, totales, costo y ganancia de venta, gastos) queda en `numeric(12,2)`.

**D6. Enums como texto.** `Product.Kind` pasa a `HasConversion<string>()` como los demás; todos con
`HasMaxLength(20)`. Se guardan en PascalCase (`Bag`, `Unit`), igual que hoy los otros enums.

**D7. IDs UUID v7.** Todos los `Guid.NewGuid()` de `PosStore` (entidades y `SaleLine` de la cotización)
pasan a `Guid.CreateVersion7()`: ordenados por tiempo, el índice de la llave primaria no se fragmenta. Los
GUID fijos de la siembra se quedan.

**D8. Nombres únicos.** Productos y proveedores ganan `NormalizedName` (`varchar(160)`, requerido) con
índice único. La normalización vive en un solo método (`NameNormalizer.Normalize`): recorta, junta
espacios repetidos, quita acentos (`FormD` sin marcas) y pasa a minúsculas, así que «Maíz  Quebrado» y
«maiz quebrado» son el mismo producto. `FindOrCreateProduct` y `FindOrCreateSupplier` buscan por
`NormalizedName`, primero en `db.Products.Local` / `db.Suppliers.Local` (lo agregado en esta compra, P-31)
y después en la base. Si dos peticiones simultáneas crean el mismo nombre, el índice rechaza la segunda
(`PostgresException` `23505`), que se traduce a `InvalidOperationException` y el controlador responde
`400 { message }`. Alternativas descartadas: `citext` (extensión extra y no quita acentos) y colación no
determinista (rompe `LIKE` y no quita acentos).

**D9. Concurrencia en lotes.** `BagLotEntity` y `UnitLotEntity` ganan `uint Version` con `IsRowVersion()`,
que Npgsql mapea a la columna de sistema `xmin`. Si otra venta cambió el lote entre la lectura y el
`SaveChanges`, EF lanza `DbUpdateConcurrencyException`. `RegisterSaleBatch` deja la transacción sin
`Commit` (no se registra nada), y `SalesController` responde
`409 { message: "El inventario cambió mientras se cobraba. Intenta de nuevo." }`. El front ya muestra el
mensaje del backend tal cual (CLAUDE.md, principio 1), así que no hay clave nueva en `es.json`. Alternativa
descartada por ahora: reintentar en el servidor; agrega complejidad para un choque que en una tienda
chica es raro, y el cajero solo vuelve a cobrar.

**D10. Restricciones `CHECK`.** Con `ToTable(t => t.HasCheckConstraint(...))`:
- `products`: `min_bags >= 0`.
- `bag_lots`: `marked_kg >= 0`, `remaining_kg >= 0 AND remaining_kg <= marked_kg`, `purchase_cost >= 0`,
  `sale_price_bag >= 0`, `sale_price_kg >= 0`.
- `unit_lots`: `quantity > 0`, `remaining_quantity >= 0 AND remaining_quantity <= quantity`,
  `purchase_cost >= 0`, `sale_price_piece >= 0`.
- `purchases`: `investment >= 0`. `sale_lines`: `quantity > 0`, `unit_price >= 0`. `expenses`: `amount > 0`.

Son la última defensa: las validaciones de `Requests.cs` y de `PosStore` siguen siendo las que dan el
mensaje al usuario.

**D11. Índices.** Además de las llaves foráneas: `sales(sold_at)`, `purchases(purchased_at)`,
`expenses(expense_at)`, `bag_lots(product_id, status, purchased_at)` y
`unit_lots(product_id, purchased_at)`.

**D12. Auditoría mínima.** Todas las entidades ganan `CreatedAt` (`timestamptz`), que llena un
`SaveChangesInterceptor` para lo que se agrega (una interfaz `IHasCreatedAt`). `CreatedBy` llega con los
usuarios. `SupplierEntity.Phone` pasa a `string?`; el contrato (`Supplier.Phone`) ya lo acepta como opcional
en la petición, y en la respuesta se sigue mandando `""` cuando es nulo para no cambiar el front.

**D13. Pruebas con PostgreSQL real.** `Testcontainers.PostgreSql` levanta un `postgres:17-alpine` por
corrida (`PostgresFixture`, colección de xUnit compartida por todas las clases). El fixture migra una base
plantilla `aba_template` una sola vez y limpia el pool. `TestDatabase` y `ApiFactory` crean cada uno su base
`t_<guid>` con `CREATE DATABASE ... TEMPLATE aba_template` (rápido, sin volver a migrar) y la borran al
terminar. Nunca tocan la base de desarrollo. Alternativa descartada: SQLite en memoria para las pruebas y
Postgres en producción; probaría otro motor y no detectaría ni D8 ni D9.

**D14. Front y E2E.** `scripts/start-with-backend.ps1` y la entrada del backend en `playwright.config.ts`
corren `docker compose -f <back>/compose.dev.yml up -d --wait` antes de `dotnet run`. Si Docker no está
abierto, el script lo dice en lugar de fallar con un error de conexión de Npgsql.

## Risks / Trade-offs

- [Cada persona necesita Docker Desktop para correr y probar el back] → es la misma herramienta del
  despliegue (D-08); se documenta en los `README.md` y `CLAUDE.md` de los dos repos.
- [Las pruebas del back tardan más (arranque del contenedor, ~5 s)] → un solo contenedor por corrida y
  bases copiadas de una plantilla.
- [`xmin` cambia también por `VACUUM FULL`] → solo provoca un `409` de más, nunca una venta doble.
- [Al quitar acentos, dos productos que solo difieren en un acento se vuelven el mismo] → es lo que se
  quiere en una tienda («Maiz»/«Maíz», P-27).
- [Se pierde la historia de migraciones de SQLite] → no hay datos reales (D-06); `InitialPostgres` es el
  nuevo punto de partida.
