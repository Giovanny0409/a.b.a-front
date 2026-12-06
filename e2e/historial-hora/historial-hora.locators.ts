import { Page } from '@playwright/test';
import { t } from '../support/textos';

// Columna de la fecha en la tabla de ventas del Historial (primera columna).
export const COLUMNA_FECHA = 0;

export function historial(page: Page) {
  const ventas = page.locator('article.panel').filter({ has: page.getByRole('heading', { name: t('history.sales.title') }) });
  return {
    entrar: () => page.locator('a[href="/historial"]').first().click(),
    filasDeVentas: ventas.locator('tbody tr')
  };
}
