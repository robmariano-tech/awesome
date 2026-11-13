// E2E for the claude.ai artifact build (dist-artifact) using the runtime mock.
// Usage: node tests/e2e/artifact-flow.cjs <url> <screenshotDir>
const { chromium, devices } = require('playwright')
const assert = require('assert')
const fs = require('fs')
const path = require('path')
const URL_ = process.argv[2] || 'http://localhost:4180/'
const OUT = process.argv[3] || '.'
const mock = fs.readFileSync(path.join(__dirname, 'claude-runtime-mock.js'), 'utf8')
const log = (...a) => console.log('✓', ...a)

;(async () => {
  const b = await chromium.launch()
  const ctx = await b.newContext({ ...devices['iPhone 13'] })
  await ctx.addInitScript(mock)
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  const setRole = async (r) => { await page.evaluate((r) => localStorage.setItem('__mockrole', r), r); await page.reload() }

  // signed out
  await page.goto(URL_)
  await setRole('signedout')
  await page.getByText(/logada na sua conta Claude/).waitFor()
  log('signed-out message')
  // coach before the athlete joins: invite steps + can open the program
  await setRole('coach')
  await page.getByText('Convide sua atleta').waitFor()
  assert.equal(await page.getByText('Supabase').count(), 0)
  await page.getByText('Aguardando o primeiro acesso dela').click()
  await page.getByRole('link', { name: 'Programa' }).click()
  await page.getByText('Editar programa').waitFor()
  await page.screenshot({ path: `${OUT}/a0-coach-convite.png` })
  log('coach before athlete joins: invite card + program editor')
  // viewer without write access, before claim
  await setRole('viewer')
  await page.getByText(/compartilhar esta página com o seu e-mail como “Editor”/).waitFor()
  log('viewer told to ask for Editor access')

  // athlete claims
  await setRole('athlete')
  await page.getByText('Olá, Juliana').waitFor()
  await page.getByText('Semana atual').waitFor()
  log('athlete claimed + dashboard')
  await page.getByRole('link', { name: /Ver treino e começar/ }).click()
  await page.getByText('Músculos-alvo').waitFor()
  await page.getByRole('button', { name: /Iniciar treino/ }).click()
  await page.getByText('0/15 séries').waitFor()
  const fill = async (n, kg, reps) => {
    if (kg != null) await page.getByLabel(`Carga série ${n}`).fill(String(kg))
    await page.getByLabel(new RegExp(`^(Repetições|Segundos) série ${n}$`)).fill(String(reps))
    await page.getByRole('button', { name: `Marcar série ${n} como feita` }).click()
  }
  await fill(1, 50, 12)
  assert.equal(await page.getByLabel('Carga série 2').inputValue(), '50') // carried forward
  await fill(2, null, 12)
  await page.getByText('Salvo').first().waitFor({ timeout: 10000 })
  await page.reload()
  await page.getByText('Treino em andamento').waitFor()
  await page.getByText('Treino em andamento').click()
  await page.getByText('2/15 séries').waitFor()
  log('reload keeps the in-progress workout (2/15)')
  await fill(3, null, 12)
  await page.getByRole('button', { name: '3', exact: true }).click()
  await page.getByRole('button', { name: 'Próximo exercício' }).click()
  await fill(1, 30, 12); await fill(2, 30, 12); await fill(3, 30, 12)
  await page.getByRole('button', { name: 'Fechar cronômetro' }).click()
  await page.getByRole('button', { name: /Finalizar treino/ }).click()
  await page.getByText('Treino concluído!').waitFor()
  await page.getByRole('button', { name: /Confirmar 35 kg/ }).click()
  await page.getByText('✓ Carga planejada: 35 kg').waitFor()
  log('finish + confirm load (35 kg)')
  await page.screenshot({ path: `${OUT}/a1-resumo.png`, fullPage: true })

  // discard dialog (in-app, not window.confirm)
  await page.getByRole('link', { name: 'Treinos' }).click()
  await page.getByRole('link', { name: /Inferiores B/ }).first().click()
  await page.getByRole('button', { name: /Iniciar treino/ }).click()
  await page.getByRole('button', { name: /Descartar treino/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Descartar' }).click()
  await page.getByText('Meu programa').waitFor()
  log('in-app confirm dialog works')

  // body
  await page.getByRole('link', { name: 'Corpo', exact: true }).click()
  await page.getByRole('button', { name: 'Registrar' }).click()
  await page.getByLabel('Peso (kg)').fill('70,4'); await page.getByLabel('Cintura (cm)').fill('82')
  await page.getByRole('button', { name: 'Salvar medida' }).click()
  await page.getByText('70,4 kg', { exact: true }).first().waitFor()
  log('measurement saved')
  await page.getByRole('link', { name: 'Início' }).click()
  await page.getByText('Seu corpo nesta semana').waitFor()
  await page.screenshot({ path: `${OUT}/a2-dashboard.png`, fullPage: true })

  // coach (owner)
  await setRole('coach')
  await page.getByText('Painel do treinador').waitFor()
  await page.getByText('Juliana Mariano').click()
  await page.getByText('Relatório semanal').waitFor()
  await page.getByText('1/3').first().waitFor()
  await page.getByPlaceholder(/Escreva um feedback/).fill('Mandou bem! Semana que vem, foco no búlgaro.')
  await page.getByRole('button', { name: 'Salvar nota' }).click()
  await page.getByText('Mandou bem!', { exact: false }).last().waitFor()
  await page.getByRole('link', { name: 'Programa' }).click()
  await page.getByLabel('Carga Elevação Pélvica (Hip Thrust)').waitFor()
  assert.equal(await page.getByLabel('Carga Elevação Pélvica (Hip Thrust)').inputValue(), '35')
  await page.getByLabel('Séries Cadeira Extensora').fill('3')
  await page.getByRole('button', { name: 'Salvar' }).nth(3).click()
  await page.getByText('✓ Salvo').first().waitFor()
  await page.screenshot({ path: `${OUT}/a3-coach.png`, fullPage: false })
  log('coach: report, note, program edit')

  // athlete sees coach changes
  await setRole('athlete')
  await page.getByText('Recado do treinador').waitFor()
  await page.getByRole('link', { name: 'Treinos' }).click()
  await page.getByRole('link', { name: /Inferiores A/ }).first().click()
  await page.getByText('3 séries × 12–15 reps').waitFor()
  log('athlete sees note + program change')

  // a different person can't take over
  await page.evaluate(() => { const m = JSON.parse(localStorage.getItem('__mockdb')); m['app/profile'].athleteUserId = 'someone-else'; localStorage.setItem('__mockdb', JSON.stringify(m)) })
  await page.reload()
  await page.getByText('Este app está configurado para outra atleta.').waitFor()
  log('second athlete blocked')

  await b.close()
  if (errors.length) { console.error(errors.join('\n')); process.exit(1) }
  console.log('\nARTIFACT E2E PASSED')
})().catch((e) => { console.error(e); process.exit(1) })
