# HYBRID STRENGTH
**Strength. Shape. Performance.**

Web app (PWA) de treino de força para treinadores e as pessoas que eles treinam — em **português e inglês**.
Quem você treina abre um link no navegador (iPhone, Android ou computador), cria o login e já começa a treinar.

## O que o app faz

**Cliente / atleta**
- Programa de 8 semanas (Seg: Inferiores A · Qua: Inferiores B · Sex: Corpo Inteiro), modelo RIR 3 → 2–3 → 2 → 1–2.
- Registro de treino: carga e repetições por série, ✓ por série, cronômetro de descanso, desempenho anterior, salvamento automático (funciona sem sinal e sobrevive a fechar o app).
- Sugestão de aumento de carga — só aplica depois que ela confirma.
- **Trocar ou adicionar exercícios** no plano (alternativas do mesmo músculo); o treinador vê e aprova.
- **Biblioteca com 200 exercícios** com fotos: 100 de academia + 100 de peso corporal, funcional e em casa — técnica, músculos e erros comuns.
- **Coach IA**: meta de água pelo peso, objetivo e dia de treino, com lembretes no app; dicas personalizadas; perguntas à IA (na versão aberta pelo Claude).
- Corpo: peso, cintura, quadril, coxa, fotos privadas, gráficos e comparações semanais/mensais. Mapa muscular e recuperação.
- **Mensagens**: chat com o treinador e mural de avisos.

**Treinador**
- **Link de convite**: quem cria a conta pelo link entra automaticamente na sua lista (botão de WhatsApp incluso).
- Relatório semanal, histórico, evolução, medidas, editor do programa, notas, chat por cliente e mural de avisos.

**Idioma:** português ou inglês, escolhido por cada pessoa no Perfil (e na tela de login).

**Segurança:** banco privado com Row Level Security — cada cliente só vê os próprios dados; cada treinador só vê as clientes vinculadas a ele. Coberto por testes automáticos.

---

## 🔗 App no ar

**https://hybridstrength.higgsfield.app** — hospedado no Higgsfield (Cloudflare Worker + banco D1 + fotos privadas em R2), com login próprio: as clientes não precisam de conta Claude nem Higgsfield.

- A **primeira conta criada** vira o **treinador**. Depois, em *Convide clientes*, copie o link e envie.
- Cliente esqueceu a senha → *Atletas → nome dela → "Cliente esqueceu a senha"* gera uma senha temporária; ao entrar, ela cria uma nova.
- Código do backend: `worker/` · build: `npm run build:web` · montagem no site Higgsfield: `deploy/higgsfield/assemble.sh`.

---

## Alternativa: Supabase + Vercel — ~10 minutos

### 1. Banco de dados e login — Supabase
1. Crie uma conta em <https://supabase.com> → **New project** (região *South America (São Paulo)*).
2. Abra **SQL Editor** → **New query** → cole todo o conteúdo de [`supabase/setup_all.sql`](supabase/setup_all.sql) → **Run**.
3. **Authentication → Sign In / Providers → Email**: desligue **Confirm email** (assim a cliente entra direto, sem esperar e-mail; o envio de e-mails gratuito do Supabase é limitado).
4. **Project Settings → API**: copie a **Project URL** e a chave **anon / publishable**.

### 2. Hospedagem — Vercel
1. Crie uma conta em <https://vercel.com> com **Continue with GitHub**.
2. **Add New → Project** → importe o repositório `robmariano-tech/awesome` (branch `claude/hybrid-strength-women-app-76qv78`).
3. **Root Directory**: `hybrid-strength` · Framework: **Vite**.
4. **Environment Variables**:
   ```
   VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
   VITE_SUPABASE_ANON_KEY=sua-chave-anon
   ```
5. **Deploy**. O link fica algo como `https://hybrid-strength.vercel.app`.
6. Volte ao Supabase → **Authentication → URL Configuration** → *Site URL* = o link da Vercel.

### 3. Começar a usar
1. **Você cria a primeira conta no app** — a primeira conta de uma instalação nova vira automaticamente o **treinador**.
2. No painel, em **Convide clientes**, copie o link (ou envie pelo WhatsApp).
3. A cliente abre o link, cria o login e já cai no programa dela, vinculada a você.

> Instalar no celular: iPhone → Safari → Compartilhar → *Adicionar à Tela de Início*. Android → Chrome → ⋮ → *Instalar app*.

---

## Versão no Claude (alternativa)
`npm run build -- --mode artifact` gera a mesma interface usando login e banco do claude.ai (uma atleta por página, compartilhada como *Editor*).

## Desenvolvimento

```bash
cd hybrid-strength
npm install
npx supabase start            # Postgres + Auth + Storage locais (Docker)
cp .env.example .env.local    # URL/anon key que o comando acima mostra
npm run dev
```

### Testes
```bash
npm test            # lógica: progressão, músculos, água, traduções
npm run test:db     # auth, persistência e segurança (RLS) contra o Supabase local
npm run dev &       # depois:
npm run test:e2e    # fluxo completo no navegador (iPhone, Android, desktop), incluindo convite e chat
```

Imagens dos exercícios: fotos de domínio público do projeto [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (Unlicense); o agachamento búlgaro usa ilustração própria.
