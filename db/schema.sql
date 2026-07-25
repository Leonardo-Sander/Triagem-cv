-- Estrutura do banco. Rode com: npm run db:setup

CREATE TABLE IF NOT EXISTS jobs (
  id          SERIAL PRIMARY KEY,
  title       TEXT NOT NULL,
  description TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS candidates (
  id         SERIAL PRIMARY KEY,
  job_id     INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  file_name  TEXT NOT NULL,
  score      INTEGER NOT NULL CHECK (score BETWEEN 0 AND 100),
  summary    TEXT NOT NULL,
  strengths  TEXT[] NOT NULL DEFAULT '{}',
  gaps       TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Atende o ranking: candidatos de uma vaga, da maior nota para a menor.
CREATE INDEX IF NOT EXISTS candidates_ranking_idx
  ON candidates (job_id, score DESC);
