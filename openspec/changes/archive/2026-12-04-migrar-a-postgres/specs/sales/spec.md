## ADDED Requirements

### Requirement: Una existencia no se vende dos veces en ventas simultáneas
Cuando dos ventas intentan descontar el mismo lote al mismo tiempo, el sistema SHALL registrar solo la
primera que se guarda y SHALL rechazar la otra completa, sin registrar ninguna de sus líneas ni descontar
inventario, con `409 { message: "El inventario cambió mientras se cobraba. Intenta de nuevo." }`.

#### Scenario: Dos cajas cobran el único bulto
- **WHEN** dos ventas de 1 bulto del mismo producto se cobran al mismo tiempo y solo hay un bulto sellado
- **THEN** una venta se registra, la otra responde `409` sin registrarse, y el bulto queda vendido una sola vez

#### Scenario: Reintento después del choque
- **WHEN** la venta rechazada con `409` se vuelve a cobrar y ya no hay bultos sellados
- **THEN** el sistema la rechaza con «No hay inventario suficiente para esta venta.»
