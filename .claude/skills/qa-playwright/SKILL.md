---
name: qa-playwright
description: Prueba y valida con Playwright, en la app real (front :4200 y backend :5028), lo que cambió la rama en curso. Elige las suites de e2e/ que recorren las pantallas cambiadas, escribe o actualiza la suite del change con los escenarios de sus specs, corre todo, separa defectos del producto de pruebas viejas o frágiles, corrige lo que es del change y registra lo que no. Úsala sin que la pidan al terminar de implementar un change que toque una pantalla, antes de marcar su tarea de QA y antes de abrir el PR. Úsala también cuando pidan "prueba esto", "valídalo", "haz la QA", "corre las pruebas e2e", "¿funciona en la app?", "revisa la pantalla" o "corre Playwright".
license: MIT
compatibility: Requiere Node 22+, las dependencias del proyecto (@playwright/test con Chromium instalado), el SDK de .NET 9 para el backend y Docker Desktop abierto para su base de PostgreSQL.
metadata:
  version: "1.0"
---

La batería de [`e2e/`](../../../e2e/README.md) prueba la app como la usa una persona: el front local de
la rama contra el backend local y su base de desarrollo (PostgreSQL en Docker). **Las pruebas unitarias no bastan**: un change puede compilar y
pasar sus unitarias y aun así mandar un cuerpo que el backend no entiende o no reflejarse en otra pantalla.

```bash
npm run test:e2e                                   # toda la batería
npx playwright test e2e/compras-inventario         # una suite
npm run test:e2e:ui                                # UI interactiva, para depurar
npx playwright show-trace test-results/<prueba>/trace.zip
```

Playwright revisa por separado el backend (`:5028/api/products`) y el front (`:4200`): reutiliza el que
ya responda, arranca solo el que falte (`dotnet run` en `../a.b.a-back`, `ng serve`) y al terminar cierra
solo lo que arrancó. **Si el change tocó el back**, detén antes el backend que esté corriendo; si no,
Playwright reutiliza el que tiene el código anterior y la QA prueba lo que no es.

## Cuándo correrla

- **Al terminar de implementar** un change que toque `src/app/features/<pantalla>/`, `src/app/core/` o
  `src/app/layout/`, antes de marcar su tarea de QA en `tasks.md`.
- **Antes de abrir el PR**, si hubo commits desde la última corrida.
- **Antes de corregir un defecto reportado**: primero se escribe la prueba que lo reproduce y se corre para
  verla fallar por el defecto; la corrección es lo que la hace pasar. La prueba recorre lo que hizo la
  persona (entrar, salir, volver, cambiar), no solo una pieza aislada: así se escribió `e2e/ventas/` para
  P-14, que las unitarias del guard no veían.
- **No aplica** en un change solo de documentación, de scripts o del backend que no cambie lo que ve la
  persona. Se marca la tarea diciendo por qué.

## Flujo

1. **Elegir.** Por cada carpeta cambiada en `src/app/features/<pantalla>/`, las suites de `e2e/` que
   recorren esa pantalla (lo dice el nombre de la suite y su cabecera). Un cambio en `core/`
   (`pos-api.service.ts`, `pos.models.ts`) o en `layout/` toca todas: corre la batería completa.
2. **Escribir la suite del change.** Lo nuevo se prueba en `e2e/<capacidad-o-flujo>/`, con un escenario
   por cada `WHEN/THEN` de las specs del change. Referencia: [`e2e/compras-inventario/`](../../../e2e/compras-inventario/).
   - Verifica las tres capas: lo que se ve, el cuerpo que se manda (`page.waitForRequest` +
     `postDataJSON()`) y lo que responde el backend (`page.waitForResponse`).
   - Los datos salen de `e2e/support/catalogo.ts`: productos y proveedores con nombres reales, fijos
     (D-07). Si el change necesita mercancía nueva, se agrega ahí con su nombre real; la misma mercancía
     de otra marca lleva la marca en el nombre del producto.
   - Como los nombres se repiten entre corridas, **nunca se compara contra un valor absoluto**: se lee el
     antes con `e2e/support/api.ts` y se espera `antes + lo que hizo la prueba`.
   - La prueba anota con `test.info().annotations.push({ type: 'datos', description: … })` qué productos
     tocó, para que el reporte lo diga.
   - Los locators van en `<suite>.locators.ts` y toman sus textos de `es.json` con `t(clave)`
     (`e2e/support/textos.ts`), nunca repitiendo el literal.
   - Un flujo que cruza pantallas va en una sola prueba, o en serie (`test.describe.configure({ mode:
     'serial' })`) sobre una página creada en `beforeAll`.
3. **Correr** las suites elegidas más la del change.
4. **Leer cada falla** en `test-results/<prueba>/error-context.md` (foto del DOM) y su `trace.zip`, y
   clasificarla antes de tocar nada:

   | Qué es | Cómo se reconoce | Qué se hace |
   |---|---|---|
   | Defecto del change | Lo que la spec pide no ocurre: cuerpo, respuesta o pantalla | Se corrige en la rama y se anota en `tasks.md` |
   | Prueba vieja | El change cambió ese comportamiento a propósito | Se actualiza la prueba, explicando en un comentario qué cambió |
   | Prueba frágil | Depende de un texto exacto, del orden de filas o de un tiempo | Se arregla la prueba con las recetas de abajo |
   | Defecto anterior al change | Falla igual sin el change y no es de lo que el change toca | Se registra en `docs/PENDIENTES.md` en el mismo commit, y no se corrige aquí |

   Nunca se debilita una aserción para que pase. Si una prueba no puede verificar lo que la spec pide,
   la spec o la prueba están mal, y eso se pregunta.
5. **Dejar evidencia** en la tarea de QA de `tasks.md`: suites y resultado (`N pasaron`), el ambiente
   (front `:4200`, backend `:5028`, base de desarrollo en PostgreSQL), los productos que tocó y los defectos encontrados,
   con su tarea o su ID de `PENDIENTES`.

## Datos

- Hasta la entrega, todo en la base de desarrollo es de prueba (D-06), y las suites escriben ahí. Antes de entregar se
  limpia y se aísla la batería (P-08).
- Solo se compra, vende o registra con la mercancía y los proveedores de `e2e/support/catalogo.ts`.

## Recetas que ya costaron una corrida

- **Botones con icono de PrimeIcons**: el nombre accesible empieza con el glifo del icono (`" Producto"`),
  así que `getByRole('button', { name: 'Producto', exact: true })` no lo encuentra. Usa una expresión
  regular anclada al final: `{ name: /Producto$/ }`.
- **`select` nativo**: `selectOption('<value>')` con el `value` de la opción (`bag`, `unit`), no con su
  texto.
- **`input` con `datalist`**: es un `input` normal; `fill()` basta, no hay overlay que elegir.
- **Campos que aparecen según otro** (`markedKg` y `salePriceKg` solo en líneas «Bultos»): cambia primero
  el tipo de la línea y luego llena sus campos.
- **Diálogos de la app (SweetAlert2)**: el ID de vendedor, el fin de venta («Ver ticket» / «Nueva venta»),
  las confirmaciones y los avisos de éxito o error son `.swal2-popup` dentro de la página, no diálogos del
  navegador: `page.on('dialog')` ya no los ve. Usa `e2e/support/avisos.ts`: `darIdDeVendedor(page, id)`
  después de entrar a Ventas, `terminarVenta()`, `esperarExito()` y `cerrarError()`.
- **Un aviso tapa la pantalla**: mientras se ve (un éxito dura 2.5 s), su fondo recibe los clics. Espera a que
  se cierre (`esperarExito`) antes de pulsar lo de abajo.
- **Un aviso que sigue a otro** (ID rechazado → error) ocupa la misma ventana: no esperes a que se oculte la
  ventana, sino el campo o el botón del aviso anterior.
- **Autollenado de Compras**: un producto existente llena su línea 150 ms después de escribirlo y fija su
  tipo. Espera antes de capturar el resto, o lo sobrescribe; el tipo ya no se puede elegir.
- **Sin conexión**: `page.route('http://localhost:5028/api/**', (route) => route.abort())` antes de navegar.
  Para contar avisos, `vigilarAvisos(page)` antes de `goto` y `contarAvisos(page)` después.
- **Columnas de una tabla**: localiza la fila por el texto de su primera celda y la columna por índice,
  con el índice como constante con nombre en el `.locators.ts`.

## Después

- La suite del change se queda en `e2e/` y se versiona con el change: es la prueba de regresión de lo que
  se hizo.
- Si una receta nueva costó una corrida, agrégala aquí.
