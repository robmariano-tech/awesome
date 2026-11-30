// End-to-end flow against the dev server + local Supabase.
// Usage: node tests/e2e/flow.cjs <screenshotDir>
const { chromium, devices } = require('playwright')
const { execFileSync } = require('child_process')
const assert = require('assert')

const BASE = process.env.APP_URL || 'http://localhost:5173'
// HS_BACKEND=web → self-hosted build (worker/ + dist-web) instead of Supabase
const WEB = process.env.HS_BACKEND === 'web'
const api = (path, body) => fetch(`${BASE}/api/${path}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-hs': '1' }, body: JSON.stringify(body) })
const DB = process.env.SUPABASE_DB_URL || 'postgresql://postgres:postgres@127.0.0.1:54322/postgres'
const OUT = process.argv[2] || '.'
const sql = (q) => execFileSync('psql', [DB, '-v', 'ON_ERROR_STOP=1', '-tAc', q], { encoding: 'utf8' }).trim()
const stamp = Date.now()
const athlete = { email: `irma-${stamp}@test.dev`, pass: 'senha-forte-123', name: 'Juliana Mariano' }
const coach = { email: `coach-${stamp}@test.dev`, pass: 'senha-forte-123', name: 'Rob Coach' }
const log = (...a) => console.log('✓', ...a)

async function signup(page, u) {
  await page.goto(BASE)
  await page.getByRole('button', { name: 'Criar conta' }).click()
  await page.getByLabel('Nome').fill(u.name)
  await page.getByLabel('E-mail').fill(u.email)
  await page.getByLabel('Senha').fill(u.pass)
  await page.getByRole('button', { name: 'Criar conta' }).click()
}

;(async () => {
  // a fresh install makes its first account the coach — make sure one exists first
  if (WEB) {
    // fresh database: the coach creates the first account
    const r = await api('auth/signup', { email: coach.email, password: coach.pass, full_name: coach.name })
    assert.equal(r.status, 200, 'coach bootstrap signup')
  } else {
    const { createClient } = require('@supabase/supabase-js')
    const sb = createClient(process.env.SUPABASE_URL || 'http://127.0.0.1:54321', process.env.SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0', { auth: { persistSession: false } })
    await sb.auth.signUp({ email: `bootstrap-${stamp}@test.dev`, password: 'senha-forte-123' })
  }
  const browser = await chromium.launch()
  const errors = []
  const ctx = await browser.newContext({ ...devices['iPhone 13'] })
  await ctx.addInitScript(() => { if (!localStorage.getItem('hs.lang')) localStorage.setItem('hs.lang', 'pt') })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|Failed to load resource/.test(m.text())) errors.push(m.text()) })

  // 1. Signup → dashboard
  await signup(page, athlete)
  await page.getByText('Olá, Juliana').waitFor()
  await page.getByText('Semana atual').waitFor()
  await page.getByText('Próximo treino').waitFor()
  log('athlete signup → dashboard')
  // initial profile as specified
  if (WEB) {
    const ok = await page.evaluate(async () => {
      const me = (await (await fetch('/api/auth/session')).json()).user
      const r = await fetch('/api/rpc/updateAthleteProfile', { method: 'POST', headers: { 'content-type': 'application/json', 'x-hs': '1' }, body: JSON.stringify({ args: [me.id, { age: 27, height_cm: 160 }] }) })
      return r.ok
    })
    assert.ok(ok, 'athlete updates her profile')
  } else sql(`update public.athlete_profiles set age=27, height_cm=160 where id=(select id from auth.users where email='${athlete.email}')`)
  await page.screenshot({ path: `${OUT}/01-dashboard.png`, fullPage: true })

  // 2. Program → day → start
  await page.getByRole('link', { name: 'Treinos' }).click()
  await page.getByText('Meu programa').waitFor()
  await page.screenshot({ path: `${OUT}/02-programa.png`, fullPage: true })
  await page.getByRole('link', { name: /Inferiores A/ }).first().click()
  await page.getByText('Leg Press 45°').waitFor()
  for (const n of ['Leg Press 45°', 'Elevação Pélvica (Hip Thrust)', 'Agachamento Búlgaro', 'Cadeira Extensora', 'Panturrilha em Pé', 'Dead Bug']) await page.getByText(n, { exact: true }).waitFor()
  await page.getByText('Músculos-alvo').waitFor()
  await page.getByText(/Glúteos/).first().waitFor()
  await page.screenshot({ path: `${OUT}/03-dia.png`, fullPage: true })
  await page.getByRole('button', { name: /Iniciar treino/ }).click()
  await page.getByText('0/15 séries').waitFor()
  log('workout started: 15 sets in Lower A')

  // 3. Log Leg Press 3 sets
  const fill = async (n, kg, reps) => {
    if (kg != null) await page.getByLabel(`Carga série ${n}`).fill(String(kg))
    await page.getByLabel(new RegExp(`^(Repetições|Segundos) série ${n}$`)).fill(String(reps))
    await page.getByRole('button', { name: `Marcar série ${n} como feita` }).click()
  }
  // validation: reps required
  await page.getByLabel('Carga série 1').fill('60')
  await page.getByRole('button', { name: 'Marcar série 1 como feita' }).click()
  await page.getByText('Informe as repetições').waitFor()
  log('validation: reps required')
  await fill(1, 60, 12)
  await page.getByRole('timer').waitFor()
  await page.getByText('Descanso · Leg Press 45°').waitFor()
  log('rest timer starts after completing a set')
  await page.screenshot({ path: `${OUT}/04-tracker.png`, fullPage: false })
  await fill(2, '62,5', 12)
  await page.getByText('Salvo').first().waitFor({ timeout: 10000 })

  // 4. Refresh mid-workout → data persists
  await page.reload()
  await page.getByText('2/15 séries').waitFor()
  assert.equal(await page.getByLabel('Carga série 2').inputValue(), '62,5')
  log('refresh keeps entries (2/15, 62,5 kg)')
  // also verify it is in the DB, not only localStorage
  const dbCount = WEB
    ? String(await page.evaluate(async () => {
      const me = (await (await fetch('/api/auth/session')).json()).user
      const r = await fetch('/api/rpc/loadAthleteData', { method: 'POST', headers: { 'content-type': 'application/json', 'x-hs': '1' }, body: JSON.stringify({ args: [me.id] }) })
      return (await r.json()).data.sets.filter((x) => x.completed).length
    }))
    : sql(`select count(*) from public.set_records sr join auth.users u on u.id = sr.athlete_id where u.email='${athlete.email}' and completed`)
  assert.equal(dbCount, '2')
  log('sets stored in Postgres')

  await fill(3, '62,5', 12)
  await page.getByRole('button', { name: '3', exact: true }).click() // RIR 3
  await page.getByRole('button', { name: 'Próximo exercício' }).click()
  // Hip thrust
  await page.getByText('Primeira vez com este exercício', { exact: false }).first().waitFor()
  await fill(1, 30, 12); await fill(2, 35, 12); await fill(3, 35, 12)
  await page.getByRole('button', { name: '3', exact: true }).click()
  await page.getByRole('button', { name: 'Fechar cronômetro' }).click()
  await page.getByText('6/15 séries').waitFor()
  await page.getByLabel(/Como foi o treino/).fill('Me senti forte hoje!')
  await page.getByRole('button', { name: /Finalizar treino/ }).click()
  await page.getByText('Treino concluído!').waitFor()
  await page.getByText('Próximo treino: Sugestão: subir para 40 kg').waitFor()
  log('finished; recommendation for Hip Thrust = 40 kg (35 + 5)')
  await page.screenshot({ path: `${OUT}/05-resumo.png`, fullPage: true })
  await page.getByRole('button', { name: /Confirmar 40 kg/ }).click()
  await page.getByText('✓ Carga planejada: 40 kg').waitFor()
  if (WEB) {
    const kg = await page.evaluate(async () => {
      const me = (await (await fetch('/api/auth/session')).json()).user
      const r = await fetch('/api/rpc/loadAthleteData', { method: 'POST', headers: { 'content-type': 'application/json', 'x-hs': '1' }, body: JSON.stringify({ args: [me.id] }) })
      return (await r.json()).data.programExercises.find((x) => x.exercise_id === 'hip-thrust').target_load_kg
    })
    assert.equal(kg, 40)
  } else assert.equal(sql(`select target_load_kg from public.program_exercises pe join public.exercises e on e.id=pe.exercise_id join public.program_days d on d.id=pe.day_id join public.programs p on p.id=d.program_id join auth.users u on u.id=p.athlete_id where u.email='${athlete.email}' and e.slug='hip-thrust'`), '40.00')
  log('load increase only applied after confirmation')

  // 5. Next session shows previous performance + prefilled planned load
  await page.goto(`${BASE}/treinos`)
  await page.getByRole('link', { name: /Inferiores A/ }).first().click()
  await page.getByRole('button', { name: /Treinar novamente/ }).click()
  await page.getByText('Último treino', { exact: false }).first().waitFor()
  await page.getByText('60×12  ·  62,5×12  ·  62,5×12').waitFor()
  await page.getByText('Média anterior: 61,67 kg').waitFor()
  log('previous performance shown on new workout')
  await page.getByRole('button', { name: /Elevação Pélvica/ }).click()
  await page.getByText('Carga planejada: 40 kg').waitFor()
  assert.equal(await page.getByLabel('Carga série 1').inputValue(), '40')
  log('planned load prefilled (40 kg)')
  await page.screenshot({ path: `${OUT}/06-tracker-anterior.png`, fullPage: true })
  await page.getByRole('button', { name: /Descartar treino/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Descartar' }).click()
  await page.getByText('Meu programa').waitFor()
  log('discard workout')

  // 6. Exercise detail
  await page.getByRole('link', { name: 'Exercícios' }).click()
  await page.getByRole('link', { name: /Elevação Pélvica/ }).click()
  await page.getByText('Execução correta').waitFor()
  await page.getByText('Erros comuns').waitFor()
  await page.getByText('Recorde pessoal').waitFor()
  await page.getByText('Plano semana a semana').waitFor()
  await page.getByText('35 kg×12').waitFor()
  await page.screenshot({ path: `${OUT}/07-exercicio.png`, fullPage: true })
  await page.goto(`${BASE}/exercicios/bulgarian-split-squat`)
  await page.getByText('Ilustração').first().waitFor()
  await page.screenshot({ path: `${OUT}/07b-bulgaro.png`, fullPage: false })
  log('exercise pages')

  // 7. Body measurements
  await page.getByRole('navigation').getByRole('link', { name: 'Progresso' }).click()
  await page.getByRole('link', { name: 'Corpo', exact: true }).click()
  await page.getByRole('button', { name: 'Registrar' }).click()
  await page.getByLabel('Data').fill('2026-10-30')
  await page.getByLabel('Peso (kg)').fill('64,2'); await page.getByLabel('Cintura (cm)').fill('78')
  await page.getByLabel('Quadril (cm)').fill('100'); await page.getByLabel('Coxa (cm)').fill('58')
  await page.getByRole('button', { name: 'Salvar medida' }).click()
  await page.getByText('64,2 kg', { exact: true }).first().waitFor()
  await page.getByRole('button', { name: 'Registrar' }).click()
  await page.getByLabel('Peso (kg)').fill('63,1'); await page.getByLabel('Cintura (cm)').fill('76,5')
  await page.setInputFiles('#photo', { name: 'foto.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') })
  await page.getByRole('button', { name: 'Salvar medida' }).click()
  await page.getByText('63,1 kg', { exact: true }).first().waitFor()
  await page.getByText('-1,1 kg').first().waitFor() // weekly/monthly comparison
  await page.getByRole('button', { name: 'Ver foto' }).waitFor()
  await page.screenshot({ path: `${OUT}/08-corpo.png`, fullPage: true })
  log('measurements + photo + comparison')
  await page.reload()
  await page.getByText('63,1 kg', { exact: true }).first().waitFor()

  // 8. Dashboard reflects data
  await page.getByRole('navigation').getByRole('link', { name: 'Início' }).click()
  await page.getByText('63,1 kg').first().waitFor()
  await page.getByText('Seu corpo nesta semana').waitFor()
  await page.getByText('dias desde o último treino').waitFor()
  await page.getByText('Recuperação').waitFor()
  await page.locator('[data-muscle="glutes"]').first().click()
  await page.getByText(/Glúteos: 6 de [0-9,]+ séries/).waitFor()
  log('dashboard muscle map: glutes 6 sets done this week + recovery')
  await page.screenshot({ path: `${OUT}/09-dashboard-dados.png`, fullPage: true })
  await page.getByRole('navigation').getByRole('link', { name: 'Progresso' }).click()
  await page.getByText('Evolução de força').waitFor()
  await page.getByRole('button', { name: /Elevação Pélvica/ }).click()
  await page.screenshot({ path: `${OUT}/10-evolucao.png`, fullPage: true })
  log('progress page')

  // 9. Coach
  const cctx = await browser.newContext({ viewport: { width: 1366, height: 900 } })
  await cctx.addInitScript(() => { if (!localStorage.getItem('hs.lang')) localStorage.setItem('hs.lang', 'pt') })
  const cp = await cctx.newPage()
  cp.on('pageerror', (e) => errors.push(String(e)))
  if (WEB) {
    await cp.goto(BASE)
    await cp.getByLabel('E-mail').fill(coach.email)
    await cp.getByLabel('Senha').fill(coach.pass)
    await cp.getByRole('button', { name: 'Entrar' }).click()
  } else {
    await signup(cp, coach)
    await cp.getByText('Olá,').waitFor()
    sql(`select public.promote_to_coach('${coach.email}');`)
    await cp.reload()
  }
  await cp.getByText('Painel do treinador').waitFor()
  // invite link: the existing athlete opens it while signed in and joins this coach
  await cp.getByText('Convide clientes').waitFor()
  const invite = (await cp.getByTestId('invite-link').textContent()).trim()
  assert.match(invite, /\?convite=[0-9a-f]{10}$/)
  await page.goto(invite)
  await page.getByText('Semana atual').waitFor()
  await cp.reload()
  await cp.getByText(athlete.name).waitFor()
  log('existing athlete joined the coach through the invite link')
  // a brand-new client signs up through the link (no SQL)
  const nctx = await browser.newContext({ ...devices['Pixel 7'] })
  await nctx.addInitScript(() => { if (!localStorage.getItem('hs.lang')) localStorage.setItem('hs.lang', 'pt') })
  const np = await nctx.newPage()
  await np.goto(invite)
  await np.getByText('Você recebeu um convite do seu treinador', { exact: false }).waitFor()
  await np.getByLabel('Nome').fill('Cliente Nova')
  await np.getByLabel('E-mail').fill(`nova-${stamp}@test.dev`)
  await np.getByLabel('Senha').fill('senha-forte-123')
  await np.getByRole('button', { name: 'Criar conta' }).click()
  await np.getByText('Semana atual').waitFor()
  await np.getByRole('navigation').getByRole('link', { name: 'Mensagens' }).click()
  await np.getByLabel('Mensagem').fill('Oi coach, acabei de entrar!')
  await np.getByRole('button', { name: 'Enviar' }).click()
  await np.getByText('Oi coach, acabei de entrar!').waitFor()
  await np.screenshot({ path: `${OUT}/15-cliente-convite.png` })
  await cp.reload()
  await cp.getByText('Cliente Nova').waitFor()
  await cp.getByLabel('1 mensagens não lidas').waitFor()
  log('new client signed up via invite link, sent a message; coach sees her + unread badge')
  await cp.screenshot({ path: `${OUT}/16-coach-convite.png` })
  await cp.getByText(athlete.name).click()
  await cp.getByText('Relatório semanal').waitFor()
  await cp.getByText('Me senti forte hoje!').waitFor()
  await cp.getByText('1/3').first().waitFor()
  await cp.getByText('Volume por músculo · semana 1').waitFor()
  log('coach sees weekly report with adherence 1/3 and athlete notes')
  await cp.getByPlaceholder(/Escreva um feedback/).fill('Excelente começo! Mantenha a técnica no hip thrust.')
  await cp.getByRole('button', { name: 'Salvar nota' }).click()
  await cp.getByText('Excelente começo!', { exact: false }).last().waitFor()
  await cp.screenshot({ path: `${OUT}/11-coach-relatorio.png`, fullPage: true })
  await cp.getByRole('link', { name: 'Histórico' }).click()
  await cp.getByText('Todos os treinos').waitFor()
  await cp.getByRole('link', { name: /Inferiores A/ }).click()
  await cp.getByText('62,5 kg × 12 reps').first().waitFor()
  log('coach reviews sets')
  await cp.getByRole('link', { name: 'Medidas' }).click()
  await cp.getByText('63,1 kg', { exact: true }).first().waitFor()
  assert.equal(await cp.getByRole('button', { name: 'Registrar' }).count(), 0)
  await cp.getByRole('link', { name: 'Programa' }).click()
  await cp.getByText('Editar programa').waitFor()
  const legPressSets = cp.getByLabel('Séries Leg Press 45°')
  await legPressSets.fill('4')
  await cp.getByRole('button', { name: 'Salvar' }).first().click()
  await cp.getByText('✓ Salvo').first().waitFor()
  await cp.screenshot({ path: `${OUT}/12-coach-programa.png`, fullPage: false })
  log('coach edits program (Leg Press 4 sets)')

  // athlete sees the change
  await page.goto(`${BASE}/treinos`)
  await page.getByRole('link', { name: /Inferiores A/ }).first().click()
  await page.getByText('4 séries × 10–12 reps').waitFor()
  await page.goto(BASE)
  await page.getByText('Recado do treinador').waitFor()
  log('athlete sees program change + coach note')

  // revert so the program stays as prescribed
  await cp.getByLabel('Séries Leg Press 45°').fill('3')
  await cp.getByRole('button', { name: 'Salvar' }).first().click()
  await cp.getByText('✓ Salvo').first().waitFor()

  // 10. Desktop screenshot of athlete
  const dctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, storageState: await ctx.storageState() })
  await dctx.addInitScript(() => { if (!localStorage.getItem('hs.lang')) localStorage.setItem('hs.lang', 'pt') })
  const dp = await dctx.newPage()
  await dp.goto(BASE)
  await dp.getByText('Semana atual').waitFor()
  await dp.screenshot({ path: `${OUT}/13-desktop.png` })
  // Android viewport
  const actx = await browser.newContext({ ...devices['Pixel 7'], storageState: await ctx.storageState() })
  await actx.addInitScript(() => { if (!localStorage.getItem('hs.lang')) localStorage.setItem('hs.lang', 'pt') })
  const ap = await actx.newPage()
  await ap.goto(`${BASE}/treinos`)
  await ap.getByText('Meu programa').waitFor()
  const overflow = await ap.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
  assert.equal(overflow, false, 'horizontal overflow on Android')
  await ap.screenshot({ path: `${OUT}/14-android.png` })
  log('desktop + android render, no horizontal overflow')

  // logout
  await page.goto(`${BASE}/perfil`)
  await page.getByLabel('Idade').waitFor()
  assert.equal(await page.getByLabel('Idade').inputValue(), '27')
  assert.equal(await page.getByLabel('Altura (cm)').inputValue(), '160')
  await page.getByRole('button', { name: 'Sair' }).click()
  await page.getByRole('heading', { name: 'Entrar' }).waitFor()
  log('logout')

  if (WEB) {
    // forgotten password: the coach creates a temporary one, the client must replace it
    await page.getByRole('button', { name: 'Esqueci a senha' }).click()
    await page.getByLabel('E-mail').fill(athlete.email)
    await page.getByRole('button', { name: 'Enviar link' }).click()
    await page.getByText('Peça ao seu treinador uma senha temporária', { exact: false }).waitFor()
    await page.getByRole('button', { name: '← Voltar para entrar' }).click()
    await cp.goto(BASE + '/coach')
    await cp.getByText(athlete.name).click()
    await cp.getByRole('button', { name: 'Esqueceu a senha' }).click()
    await cp.getByRole('button', { name: 'Gerar senha temporária' }).click()
    const temp = (await cp.getByTestId('temp-password').textContent()).trim()
    assert.match(temp, /^[a-z0-9]{10}$/)
    await page.getByLabel('E-mail').fill(athlete.email)
    await page.getByLabel('Senha').fill(athlete.pass)
    await page.getByRole('button', { name: 'Entrar' }).click()
    await page.getByText('E-mail ou senha incorretos.').waitFor()
    await page.getByLabel('Senha').fill(temp)
    await page.getByRole('button', { name: 'Entrar' }).click()
    await page.getByRole('heading', { name: 'Nova senha' }).waitFor()
    await page.getByPlaceholder('Mínimo 8 caracteres').fill('outra-senha-456')
    await page.getByRole('button', { name: 'Salvar nova senha' }).click()
    await page.getByLabel('Idade').waitFor() // back in the app (on /perfil)
    await page.goto(BASE)
    await page.getByText('Semana atual').waitFor()
    await page.goto(`${BASE}/perfil`)
    await page.getByRole('button', { name: 'Sair' }).click()
    await page.getByLabel('E-mail').fill(athlete.email)
    await page.getByLabel('Senha').fill('outra-senha-456')
    await page.getByRole('button', { name: 'Entrar' }).click()
    await page.getByLabel('Idade').waitFor()
    log('forgot password → coach temporary password → client sets a new one')

    // program templates: default for new clients + switch a client who has not trained yet
    await cp.goto(BASE + '/coach')
    await cp.getByLabel('Programa inicial de quem entra pelo link').selectOption('full_body')
    await cp.getByText('✓ Salvo').first().waitFor()
    await cp.getByText('Cliente Nova').click()
    await cp.getByRole('link', { name: 'Programa' }).click()
    await cp.getByText('Modelos de programa').waitFor()
    await cp.getByTestId('template-home').getByRole('button', { name: 'Ver treinos' }).click()
    await cp.getByTestId('template-home').getByText('Casa A').waitFor()
    await cp.screenshot({ path: `${OUT}/17-modelos.png`, fullPage: false })
    await cp.getByTestId('template-home').getByRole('button', { name: 'Aplicar este programa' }).click()
    await cp.getByRole('button', { name: 'Aplicar', exact: true }).click()
    await cp.getByTestId('template-home').getByText('Atual').waitFor()
    await cp.locator('input[value="Casa A"]').first().waitFor()
    await np.goto(`${BASE}/treinos`)
    await np.getByText('Casa A').first().waitFor()
    log('coach switched a new client to the "Em Casa" template; client sees it')
    // a client who already trained cannot be switched (history stays)
    await cp.goto(BASE + '/coach')
    await cp.getByText(athlete.name).click()
    await cp.getByRole('link', { name: 'Programa' }).click()
    await cp.getByText('já há treinos registrados', { exact: true }).waitFor()
    await cp.getByText('Modelos de programa').click()
    await cp.getByText('Já há treinos registrados neste programa', { exact: false }).first().waitFor()
    assert.equal(await cp.getByRole('button', { name: 'Aplicar este programa' }).count(), 0)
    // the default now applies to new sign-ups through the link
    const tctx = await browser.newContext({ ...devices['Pixel 7'] })
    await tctx.addInitScript(() => { if (!localStorage.getItem('hs.lang')) localStorage.setItem('hs.lang', 'pt') })
    const tp = await tctx.newPage()
    await tp.goto(invite)
    await tp.getByLabel('Nome').fill('Pedro Teste')
    await tp.getByLabel('E-mail').fill(`pedro-${stamp}@test.dev`)
    await tp.getByLabel('Senha').fill('senha-forte-123')
    await tp.getByRole('button', { name: 'Criar conta' }).click()
    await tp.getByText('Semana atual').waitFor()
    await tp.getByText('Corpo Inteiro A').first().waitFor()
    log('new sign-up through the link got the default template (Corpo Inteiro 3×)')
  }

  await browser.close()
  if (errors.length) { console.error('Browser errors:\n' + errors.join('\n')); process.exit(1) }
  console.log('\nALL E2E CHECKS PASSED')
})().catch((e) => { console.error(e); process.exit(1) })
