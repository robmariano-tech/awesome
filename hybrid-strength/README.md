# HYBRID STRENGTH – WOMEN
**Strength. Shape. Performance.**

Web app (PWA) de treino de força e acompanhamento de evolução, 100% em português (pt-BR), para uma atleta e o(a) treinador(a).

- **Stack:** React + TypeScript + Vite · Tailwind CSS v4 · Supabase (Auth + PostgreSQL + Storage) com Row Level Security · Recharts · PWA instalável (vite-plugin-pwa).
- **Programa:** 3 dias/semana (Seg: Inferiores A · Qua: Inferiores B · Sex: Corpo Inteiro), 8 semanas, modelo RIR 3 → 2–3 → 2 → 1–2. Exercícios, séries, reps e descansos exatamente como especificado.

## Funcionalidades

| Atleta | Treinador(a) |
|---|---|
| Painel: semana atual (1–8), adesão semanal, próximo treino, total de treinos, peso atual, destaques de força, recado do treinador | Lista de atletas e relatório semanal (adesão, cargas semana × semana anterior, exercícios estagnados, medidas, observações da atleta), imprimível |
| Registro de treino: carga (kg) e reps por série, ✓ por série, prescrição visível, cronômetro de descanso automático, desempenho anterior, salvamento automático (sobrevive a refresh/fechar o app/sem sinal), edição antes de finalizar, reabrir treino finalizado | Histórico completo de treinos e séries |
| Progressão: sugestão de aumento de carga quando atinge o topo da faixa com técnica boa e RIR da semana — **só aplica após confirmação** | Gráficos de evolução e recordes |
| Evolução de força: carga anterior/atual/diferença, reps, recordes pessoais, 1RM estimado, gráficos | Medidas corporais (somente leitura) |
| Corpo: peso, cintura, quadril, coxa, foto opcional (privada), gráficos, comparação semanal e mensal | Editor do programa: trocar exercício, séries, reps, descanso, carga planejada, observação, ordem, dia da semana, data de início |
| Biblioteca de exercícios: imagens de posição inicial/final, explicação, execução correta, músculos, erros comuns, seu desempenho | Notas de coaching (a atleta vê no painel) |

**Imagens dos exercícios:** fotos de domínio público (licença Unlicense) do projeto [free-exercise-db](https://github.com/yuhonas/free-exercise-db), mostrando o exercício correto em posição inicial e final. Para o Agachamento Búlgaro não havia foto fiel (pé de trás no banco), então foi usada uma **ilustração** própria, marcada como “Ilustração”.

## Segurança

- Toda conta nova é criada como **atleta**; o papel não pode ser escolhido nem alterado pelo app. O treinador é promovido via SQL.
- RLS em todas as tabelas: a atleta só vê os próprios dados; o treinador só vê atletas vinculadas a ele; usuários anônimos não acessam nada.
- Fotos de progresso em bucket **privado**, acessadas só por URLs assinadas temporárias.
- Coberto por testes de integração com JWTs reais (`tests/db.integration.test.ts`).

---

## Publicar (deploy) — passo a passo

### 1. Supabase (banco + login)
1. Crie um projeto gratuito em <https://supabase.com> (região **South America (São Paulo)** é a mais rápida para o Brasil).
2. Aplique o banco — escolha **uma** opção:
   - **SQL Editor:** cole e execute, nesta ordem, `supabase/migrations/20261113000000_schema.sql` e depois `supabase/migrations/20261113000001_exercise_library.sql`.
   - **CLI:** `npx supabase link --project-ref SEU_REF && npx supabase db push`
3. **Authentication → URL Configuration:** em *Site URL* coloque a URL final do app (ex.: `https://hybrid-strength.vercel.app`).
4. Copie em **Project Settings → API** a *Project URL* e a chave *anon/publishable*.

### 2. Hospedagem (HTTPS)
**Vercel** (recomendado): importe o repositório → *Root Directory* = `hybrid-strength` → Framework *Vite* → adicione as variáveis:
```
VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
VITE_SUPABASE_ANON_KEY=sua-chave-anon
```
→ Deploy. (`vercel.json` já faz o roteamento SPA.)
**Netlify** também funciona: base `hybrid-strength`, build `npm run build`, publish `dist` (o `public/_redirects` já está incluído).

### 3. Criar as contas e vincular
1. Abra o link do app: a atleta e o treinador clicam em **Criar conta** (cada um com seu e-mail).
2. No Supabase → SQL Editor, edite os e-mails em `supabase/setup.sql` e execute (promove o treinador, vincula a atleta, define idade 27 e altura 160 cm — o peso **não** é inventado; ela registra no app).
3. Recomendado: desative novos cadastros em *Authentication → Sign In / Providers → Allow new users to sign up*.

### 4. Instalar no celular
- **iPhone:** Safari → Compartilhar → *Adicionar à Tela de Início*.
- **Android:** Chrome → ⋮ → *Instalar app*.

---

## Desenvolvimento local

```bash
cd hybrid-strength
npm install
npx supabase start            # Postgres + Auth + Storage locais (Docker)
cp .env.example .env.local    # use a URL/anon key que o comando acima mostra
npm run dev
```

### Testes
```bash
npm test            # lógica de progressão (unitário)
npm run test:db     # auth, persistência e RLS contra o Supabase local
npm run dev &       # depois:
npm run test:e2e    # fluxo completo no navegador (iPhone, Android, desktop)
```
