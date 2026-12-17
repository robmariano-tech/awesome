# HYBRID STRENGTH
**Strength. Shape. Performance.**

Web app (PWA) de treino de força para treinadores e as pessoas que eles treinam — em **português e inglês**.
Quem você treina abre um link no navegador (iPhone, Android ou computador), cria o login e já começa a treinar.

## Padrão HYBRID — 8 exercícios por treino (regra fixa)
Todo treino, de qualquer objetivo, programa ou cliente (novos e antigos), tem **sempre 8 exercícios**, nesta ordem:
1. **Mobilidade e ativação** — 1 exercício (ex.: Alongamento do Maior do Mundo, Gato-camelo, Inchworm).
2. **Bloco principal** — 6 exercícios de força / hipertrofia, conforme o objetivo da pessoa.
3. **Cardio final** — 15 minutos (esteira, bike, remo, elíptico, escada ou corrida ao ar livre), registrado em minutos.

Os 10 modelos seguem o padrão (testado em `tests/templates.test.ts`). Planos antigos: no Painel do treinador, o cartão
“Padrão HYBRID” mostra o que muda e aplica a todos com um toque (cargas, semana e histórico preservados). O editor avisa
quando um dia sai do padrão. Mobilidade e cardio não contam como volume muscular.

## O que o app faz

**Atleta (quem treina)**
- Programa de 8 semanas (Seg: Inferiores A · Qua: Inferiores B · Sex: Corpo Inteiro), modelo RIR 3 → 2–3 → 2 → 1–2.
- Registro de treino: carga e repetições por série, ✓ por série, cronômetro de descanso, desempenho anterior, salvamento automático (funciona sem sinal e sobrevive a fechar o app).
- Sugestão de aumento de carga — só aplica depois que ela confirma.
- **Trocar ou adicionar exercícios** no plano (alternativas do mesmo músculo); o treinador vê e aprova.
- **Biblioteca com 213 exercícios** com fotos: 100 de academia + 100 de peso corporal, funcional e em casa + 6 de mobilidade e 7 de cardio — técnica, músculos e erros comuns.
- **Coach IA**: meta de água pelo peso, objetivo e dia de treino, com lembretes no app; dicas personalizadas; perguntas à IA (na versão aberta pelo Claude).
- Corpo: peso, cintura, quadril, coxa, fotos privadas, gráficos e comparações semanais/mensais. Mapa muscular e recuperação.
- **Mensagens**: chat com o treinador e mural de avisos.

- **Suporte**: relatar dor, desconforto ou "não gostei" de um exercício → orientação de segurança, 3 alternativas sugeridas pelo Coach IA (mesmos músculos, poupando a região dolorida, no mesmo ambiente: academia/casa/ar livre), troca com um toque e aviso automático no chat do treinador.

- **Questionário inicial (anamnese)** logo após o cadastro, em 4 passos (~2 min): dados básicos, triagem de saúde no estilo PAR-Q (coração, dor no peito, tontura, doenças crônicas, medicamentos, lesões, cirurgias, gestação), experiência/disponibilidade/local, metas de 1 e 3 meses, sono, estresse e alimentação. Preenche o perfil e o primeiro peso automaticamente; pode ser adiado e editado no Perfil.
- **Check-in semanal**: peso + cintura, quadril, coxa, peito e braço, com lembrete na tela inicial.

**Treinador**
- **Painel do cliente**: contato, plano e semana, adesão, último check-in, anamnese com alertas de saúde e programa sugerido, perfil editável, troca de plano a qualquer momento (histórico preservado).
- **10 modelos de programa**: 8 semanas (Glúteos & Inferiores, Corpo Inteiro 3×, Hipertrofia Geral, Força Base, Em Casa, Funcional) e 12 semanas (Hipertrofia 4×/semana, Perda de Peso, Em Casa, Outdoor) com fases de RIR e semana de recuperação. Escolha o modelo padrão do link de convite ou aplique por cliente (antes do primeiro treino).
- **Vídeos próprios**: em cada exercício, envie um vídeo direto do celular (até 95 MB) ou cole um link do YouTube — só os seus clientes assistem.
- **Link de convite**: quem cria a conta pelo link entra automaticamente na sua lista (botão de WhatsApp incluso).
- Relatório semanal, histórico, evolução, medidas, editor do programa, notas, chat por cliente e mural de avisos.

**Idioma:** português ou inglês, escolhido por cada pessoa no Perfil (e na tela de login).

**Segurança:** banco privado com Row Level Security — cada cliente só vê os próprios dados; cada treinador só vê as pessoas vinculadas a ele. Coberto por testes automáticos.

---

## 🔗 App no ar

**https://hybridstrength.higgsfield.app** — hospedado no Higgsfield (Cloudflare Worker + banco D1 + fotos privadas em R2), com login próprio: ninguém precisa de conta Claude nem Higgsfield.

- A **primeira conta criada** vira o **treinador**. Depois, em *Convide clientes*, copie o link e envie.
- Alguém esqueceu a senha → *Atletas → nome da pessoa → "Esqueceu a senha"* gera uma senha temporária; ao entrar, a pessoa cria uma nova.
- Código do backend: `worker/` · build: `npm run build:web` · montagem no site Higgsfield: `deploy/higgsfield/assemble.sh`.

---

## Alternativa: Supabase + Vercel — ~10 minutos

### 1. Banco de dados e login — Supabase
1. Crie uma conta em <https://supabase.com> → **New project** (região *South America (São Paulo)*).
2. Abra **SQL Editor** → **New query** → cole todo o conteúdo de [`supabase/setup_all.sql`](supabase/setup_all.sql) → **Run**.
3. **Authentication → Sign In / Providers → Email**: desligue **Confirm email** (assim a pessoa entra direto, sem esperar e-mail; o envio de e-mails gratuito do Supabase é limitado).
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
3. A pessoa abre o link, cria o login e já cai no programa, vinculada a você.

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
