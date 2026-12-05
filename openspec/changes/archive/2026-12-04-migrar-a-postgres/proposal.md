## Why

El sistema va a dar servicio a varios negocios pequeños y medianos desde una sola instalación (modelo
compartido) y se va a desplegar en contenedores Docker, ya sea en un host o en una mini PC del local. SQLite
es un archivo que solo puede usar la máquina donde vive, no tiene tipo decimal (EF lo guarda como texto) y
escribe de una en una, lo que hoy esconde problemas que aparecerían con varias cajas y varios negocios.
Se eligió PostgreSQL por ser la opción de menor costo: gratis, sin límites de licencia, ligera en RAM y
disponible también en ARM (D-08, D-09).

Además, el esquema actual tiene defectos que conviene corregir ahora, mientras todo en `aba.db` es de
prueba (D-06) y la migración inicial se puede regenerar sin migrar datos:

- **Fechas sin zona horaria:** SQLite devuelve las fechas sin `Kind`, la API las manda sin `Z` y el
  navegador las toma como hora local. El Historial y el corte de las 14:00 del Tablero quedan 6 horas
  adelantados.
- **Venta doble entre cajas:** dos ventas simultáneas pueden vender el mismo bulto, porque nada en la base
  detecta que el lote cambió entre la lectura y la escritura.
- **Nombres duplicados:** la regla de no duplicar productos y proveedores solo vive en el código, y P-31
  ya la rompe dentro de una misma compra.
- **Decimales sin precisión, enums mezclados (número y texto), sin restricciones `CHECK`, sin índices
  para fechas ni para elegir lote.**

## What Changes

- El back usa PostgreSQL (Npgsql) en lugar de SQLite. Para desarrollo hay un `compose.dev.yml` con solo
  la base. `aba.db` y las migraciones de SQLite se eliminan y se genera una migración inicial nueva.
- Esquema con nombres en `snake_case`, fechas `timestamptz` (siempre UTC, la API responde con `Z`),
  dinero `numeric(12,2)`, costos unitarios `numeric(14,4)`, kilos y cantidades `numeric(12,3)`, todos los
  enums como texto, IDs UUID v7, `created_at` en todas las tablas y `Phone` del proveedor opcional.
- Índices únicos por nombre normalizado en productos y proveedores, y corrección de P-31 (dos líneas
  de la misma compra con un producto nuevo crean un solo producto).
- Token de concurrencia (`xmin`) en los lotes: una venta que choca con otra simultánea se rechaza con
  `409` sin registrar nada.
- Restricciones `CHECK` (existencias, precios y montos no negativos; kilos restantes ≤ marcados) e índices
  para ventas, compras y gastos por fecha, y para elegir lote por producto, estado y fecha.
- Las pruebas del back corren contra un PostgreSQL real con Testcontainers (requiere Docker).

## Capabilities

### New Capabilities
- `persistence`: cómo se guardan los datos: motor, tipos, fechas en UTC, nombres únicos y reglas que la
  base hace cumplir.

### Modified Capabilities
- `sales`: una existencia no se vende dos veces aunque dos ventas ocurran al mismo tiempo.
- `purchases`: un producto nuevo repetido en dos líneas de la misma compra se crea una sola vez.
- `unit-tests`: las pruebas del back usan un PostgreSQL desechable en lugar de SQLite en memoria.
- `e2e-qa`: las suites corren contra la base de desarrollo en PostgreSQL, ya no contra `aba.db`.

## Impact

- Back (`a.b.a-back`): `backend-aba.csproj` (Npgsql, EFCore.NamingConventions; sale
  `Microsoft.EntityFrameworkCore.Sqlite`), `Program.cs`, `Data/AppDbContext.cs` (entidades y
  configuración), `Services/PosStore.cs`, `Controllers/SalesController.cs` y `PurchasesController.cs`
  (respuesta `409`), `Migrations/` (se reemplaza completa), `appsettings*.json`, `compose.dev.yml` (nuevo),
  `.gitignore`, `README.md`, `CLAUDE.md`, `tests/BackendAba.Tests` (infraestructura con Testcontainers;
  sale `AddProductKindMigrationTests`).
- Front (`a.b.a-front`): `scripts/start-with-backend.ps1` y `playwright.config.ts` levantan la base de
  desarrollo antes que el backend; `CLAUDE.md`, `README.md`, `docs/PENDIENTES.md` y estos artefactos. Sin
  cambios en el contrato de la API, salvo las fechas, que ahora llegan con `Z`.
- Ramas: `dev-refactor-migrar-a-postgres` en los dos repos, desde `dev` (requiere el Paso 0: volver a
  crear `dev`).
- Desarrollo: cada persona necesita Docker Desktop para `dotnet run` y `dotnet test`.
