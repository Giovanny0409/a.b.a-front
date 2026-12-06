# persistence Specification

## Purpose

Cubre cómo guarda sus datos el back: PostgreSQL con migraciones de EF Core y la cadena de conexión desde la
configuración, fechas en UTC con zona horaria, nombres únicos de productos y proveedores, y las existencias y
montos imposibles que la base rechaza aunque el código no los valide.
## Requirements
### Requirement: Datos en PostgreSQL con migraciones
El back SHALL guardar todos sus datos en PostgreSQL a través de EF Core y SHALL crear o actualizar el
esquema solo con migraciones de EF Core. La cadena de conexión SHALL venir de la configuración
(`ConnectionStrings:DefaultConnection`), nunca escrita en el código. Si falta, la API SHALL negarse a
arrancar con un mensaje que lo diga.

#### Scenario: Arranque con la base de desarrollo
- **WHEN** se levanta `compose.dev.yml` y se ejecuta `dotnet run` en `a.b.a-back`
- **THEN** la API aplica las migraciones pendientes sobre PostgreSQL y responde en `http://localhost:5028`

#### Scenario: Arranque sin cadena de conexión
- **WHEN** se ejecuta la API sin `ConnectionStrings:DefaultConnection`
- **THEN** la API no arranca y el log dice que falta la cadena de conexión

### Requirement: Fechas en UTC con zona horaria
El back SHALL guardar todas las fechas como `timestamptz` en UTC y SHALL devolverlas en la API en formato
ISO 8601 con la `Z` de UTC, para que el front las muestre en la hora local de quien las ve.

#### Scenario: Fecha de una venta leída del historial
- **WHEN** se registra una venta y después se consulta `GET /api/history/sales`
- **THEN** su `soldAt` termina en `Z` y corresponde al momento de la venta en UTC

### Requirement: Nombres de productos y proveedores únicos
La base SHALL impedir dos productos, o dos proveedores, con el mismo nombre normalizado: sin espacios al
inicio ni al final, con espacios repetidos juntados, sin acentos y sin distinguir mayúsculas.

#### Scenario: Mismo producto escrito distinto
- **WHEN** existe el producto «maiz quebrado» y se registra una compra de «Maíz  Quebrado»
- **THEN** la compra se asocia al producto existente y no se crea otro

#### Scenario: Dos altas simultáneas del mismo nombre
- **WHEN** dos compras crean al mismo tiempo un producto nuevo con el mismo nombre normalizado
- **THEN** una se registra y la otra se rechaza con `400 { message }`, sin crear un producto duplicado

### Requirement: La base rechaza existencias y montos imposibles
La base SHALL rechazar existencias negativas, kilos restantes mayores que los kilos marcados del bulto,
piezas restantes mayores que las compradas, precios y costos negativos, cantidades vendidas de cero o
menos y gastos de cero o menos, aunque el código no los haya validado.

#### Scenario: Bulto con más kilos de los marcados
- **WHEN** se intenta guardar un bulto con `remaining_kg` mayor que `marked_kg`
- **THEN** la base rechaza la escritura y no queda guardado
