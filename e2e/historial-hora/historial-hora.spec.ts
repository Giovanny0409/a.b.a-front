import { expect, test } from '@playwright/test';
import { comprarBultos } from '../support/api';
import { darIdDeVendedor, terminarVenta } from '../support/avisos';
import { PRODUCTOS, PROVEEDORES } from '../support/catalogo';
import { ventas } from '../ventas/ventas.locators';
import { COLUMNA_FECHA, historial } from './historial-hora.locators';

// Escenario «Fecha de una venta leída del historial» (spec persistence, change migrar-a-postgres), visto como
// lo ve la persona: P-36. Con SQLite la API mandaba las fechas sin `Z`, el navegador las tomaba como hora
// local y el Historial salía 6 horas adelantado. El navegador corre con la zona de la forrajería, así que
// la hora que se ve debe ser la de la venta en esa zona, no la de UTC.

const ZONA = 'America/Mexico_City';
const ALIMENTO = PRODUCTOS.polloEngordaMalta;

test.use({ timezoneId: ZONA });

/** La fecha como la muestra el Historial (`date: 'dd/MM/yyyy HH:mm'`), en la zona indicada. */
function comoLaMuestraElHistorial(instante: Date, zona: string): string {
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: zona,
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23'
    }).formatToParts(instante).map((parte) => [parte.type, parte.value])
  );
  return `${partes['day']}/${partes['month']}/${partes['year']} ${partes['hour']}:${partes['minute']}`;
}

test('el historial muestra la hora local de una venta recién hecha', async ({ page, request }) => {
  test.info().annotations.push({ type: 'datos', description: ALIMENTO.nombre });
  await comprarBultos(request, PROVEEDORES.maltaCleyton, ALIMENTO, 1);

  await page.goto('/tablero');
  const pantalla = ventas(page);
  await pantalla.entrar();
  await darIdDeVendedor(page, '0409');
  await pantalla.producto.selectOption({ label: ALIMENTO.nombre });
  await pantalla.modo.selectOption('bag');
  const cotizacion = page.waitForResponse((r) => r.url().includes('/api/sales/quote') && r.ok());
  await pantalla.cantidad.fill('1');
  await cotizacion;
  await pantalla.agregar.click();
  const venta = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().endsWith('/api/sales/batch'));
  await pantalla.finalizar.click();
  const respuesta = await venta;
  expect(respuesta.status()).toBe(200);
  await terminarVenta(page, 'nueva venta');

  const soldAt = (await respuesta.json()).soldAt as string;
  expect(soldAt).toMatch(/Z$/);
  const instante = new Date(soldAt);

  await historial(page).entrar();
  const fecha = historial(page).filasDeVentas.first().locator('td').nth(COLUMNA_FECHA);
  await expect(fecha).toHaveText(comoLaMuestraElHistorial(instante, ZONA));
  // La hora de UTC es la que salía con el defecto.
  await expect(fecha).not.toHaveText(comoLaMuestraElHistorial(instante, 'UTC'));
});
