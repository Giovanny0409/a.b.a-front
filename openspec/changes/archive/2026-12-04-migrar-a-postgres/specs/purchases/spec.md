## ADDED Requirements

### Requirement: Un producto nuevo repetido en la misma compra se crea una vez
Cuando varias líneas de una misma compra traen un producto que todavía no existe con el mismo nombre
normalizado, el sistema SHALL crear un solo producto y asociarle todas esas líneas.

#### Scenario: Dos líneas del mismo producto nuevo
- **WHEN** se registra una compra con dos líneas `bag` de «Avena Rolada», que no existe todavía
- **THEN** el sistema crea un solo producto «Avena Rolada» con los bultos de las dos líneas

#### Scenario: Dos líneas del mismo producto nuevo con tipos distintos
- **WHEN** se registra una compra con una línea `bag` y otra `unit` de un producto nuevo con el mismo nombre
- **THEN** el sistema rechaza la compra con `400 { message }` y no crea ningún producto
