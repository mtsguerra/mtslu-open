// O caminho do dinheiro no modo demo: venda → 4 fases → embalagem ao enviar → recebido.
// 1.ª vez no computador: npx playwright-core install chromium
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

const server = await createServer({ server: { port: 4796 } })
await server.listen()
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  page.setDefaultTimeout(10_000)
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.goto(`${server.resolvedUrls.local[0]}?demo#vendas`)

  await page.locator('.st-tile', { hasText: 'Vaso espiral' }).click()
  await page.locator('select[name=pack]').selectOption('') // escolher ao enviar
  await page.locator('input[name=paid]').uncheck()
  await page.locator('input[name=customer]').fill('Cliente E2E')
  await page.getByRole('button', { name: 'Registrar venda' }).click()

  const row = fase => page.locator('details', { has: page.locator('summary', { hasText: new RegExp(`^${fase}`) }) }).locator('.st-todo', { hasText: 'Cliente E2E' })
  await row('Precisa imprimir').locator('.st-go').click()
  await row('Para enviar').locator('.st-go').click()
  await page.locator('.pk-opt:enabled').first().click() // tem de perguntar a embalagem
  await row('Enviado').locator('.st-recv').click()
  await row('Enviado').locator('.st-recv').waitFor({ state: 'detached' })
  await row('Enviado').locator('.st-go').click()
  await row('Concluído').waitFor({ state: 'attached' }) // a secção começa fechada

  assert.deepEqual(errors, [])
  console.log('ok venda')
} finally {
  await browser.close()
  await server.close()
}
