# Triagem de Currículos com IA

API que recebe currículos em PDF e os classifica por aderência a uma vaga, usando o Google Gemini com saída estruturada.

O recrutador cadastra a vaga, envia os PDFs e recebe um ranking com nota de 0 a 100, resumo, pontos fortes comprovados no currículo e requisitos que o candidato não atende.

**Stack:** Node.js · Express · TypeScript · PostgreSQL · Google Gemini

---

## Rodando

```bash
npm install
cp .env.example .env     # no Windows: copy .env.example .env
```

Preencha o `.env`:

- `DATABASE_URL` — Postgres local ou um banco grátis em [neon.tech](https://neon.tech)
- `GEMINI_API_KEY` — chave grátis em [aistudio.google.com/apikey](https://aistudio.google.com/apikey)

Sem a chave do Gemini a aplicação roda em **modo mock**, com dados de exemplo. Útil para testar a interface e o banco sem consumir cota.

```bash
npm run db:setup    # cria as tabelas
npm run dev         # http://localhost:3333
```

---

## Endpoints

| Método | Rota | O que faz |
|---|---|---|
| `POST` | `/api/jobs` | Cadastra uma vaga (`title`, `description`) |
| `GET` | `/api/jobs` | Lista as vagas com a contagem de candidatos |
| `POST` | `/api/jobs/:id/candidates` | Envia um currículo em PDF (multipart: `name`, `resume`) |
| `GET` | `/api/jobs/:id/candidates` | Ranking dos candidatos, da maior nota para a menor |

Exemplo:

```bash
curl -X POST http://localhost:3333/api/jobs \
  -H "Content-Type: application/json" \
  -d '{"title":"Dev Backend Júnior","description":"Node.js, Express, PostgreSQL, APIs REST"}'

curl -X POST http://localhost:3333/api/jobs/1/candidates \
  -F "name=Maria Silva" \
  -F "resume=@curriculo.pdf"
```

---

## Como funciona

1. O PDF chega por upload e fica **em memória** — nunca é gravado em disco, já que só o texto interessa.
2. O `pdf-parse` extrai o texto. Se vier com menos de 100 caracteres, a requisição é recusada: é sinal de PDF escaneado (imagem sem texto), e mandar string vazia para a IA faria ela inventar uma avaliação.
3. O texto e a descrição da vaga vão para o Gemini com **`responseSchema`**, que obriga o modelo a devolver exatamente `{ score, summary, strengths[], gaps[] }`. Sem isso viria texto livre, e cada resposta quebraria o parse de um jeito diferente.
4. O resultado é gravado no Postgres e o ranking sai por `ORDER BY score DESC`, apoiado no índice `candidates_ranking_idx`.

---

## Decisões

**Arquivo em memória, com limite de 5 MB.** Guardar o PDF não serve para nada depois da extração, e limite de tamanho evita que um upload gigante derrube o servidor.

**`responseSchema` em vez de pedir JSON no prompt.** Pedir "responda em JSON" funciona na maioria das vezes — e é justamente o "na maioria" que quebra em produção. O schema é garantido pela API.

**Instrução para ignorar nome, idade, gênero e endereço.** Triagem automatizada de currículo reproduz viés com facilidade. Restringir a avaliação a competências e experiência reduz esse risco, ainda que não o elimine.

**SQL direto com `pg`, sem ORM.** São quatro consultas. Um ORM aqui adicionaria uma camada sem resolver nenhum problema real.

**Consultas parametrizadas (`$1`, `$2`).** Nunca concatenar valor do usuário dentro da string SQL — é assim que nasce SQL injection.

---

## Limitações conhecidas

- Não há autenticação: qualquer pessoa com acesso à URL vê todas as vagas
- PDFs escaneados não são suportados (seria necessário OCR)
- A nota vem de um modelo de linguagem e serve para **ordenar** candidatos, não para decidir sozinha quem passa
