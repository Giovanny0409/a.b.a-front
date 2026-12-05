## MODIFIED Requirements

### Requirement: Datos de prueba con nombres reales
Las suites SHALL crear sus datos con los productos y proveedores del catálogo `e2e/support/catalogo.ts`,
con nombres como los que maneja la forrajería. Como los nombres se repiten entre corridas, toda
verificación de inventario SHALL compararse contra lo que había antes de la prueba, leído por la API, y
nunca contra un valor absoluto.

#### Scenario: Dos corridas seguidas
- **WHEN** la suite de compras corre dos veces seguidas contra la misma base de desarrollo
- **THEN** las dos pasan, y después de la segunda cada producto del catálogo tiene el inventario de las dos compras sumado
