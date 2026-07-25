import express from "express";
import multer from "multer";
// Importar pelo caminho da lib: o index.js do pdf-parse tenta ler um PDF
// de teste no boot e quebra em ESM.
import pdfParse from "pdf-parse/lib/pdf-parse.js";
import { fileURLToPath } from "node:url";
import { query } from "./db.js";
import { analyzeResume } from "./ai.js";
import "dotenv/config";

const app = express();
app.use(express.json());
app.use(express.static(fileURLToPath(new URL("../public", import.meta.url))));

// Em memoria: so o texto interessa, nao precisa guardar o PDF.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype !== "application/pdf") {
      return cb(new Error("Envie um arquivo PDF."));
    }
    cb(null, true);
  },
});

interface Job {
  id: number;
  title: string;
  description: string;
  created_at: Date;
}

interface Candidate {
  id: number;
  job_id: number;
  name: string;
  file_name: string;
  score: number;
  summary: string;
  strengths: string[];
  gaps: string[];
  created_at: Date;
}

// ── Vagas ────────────────────────────────────────────────

app.post("/api/jobs", async (req, res) => {
  const { title, description } = req.body ?? {};

  if (typeof title !== "string" || !title.trim()) {
    return res.status(400).json({ error: "Informe o titulo da vaga." });
  }
  if (typeof description !== "string" || description.trim().length < 20) {
    return res.status(400).json({ error: "Descreva a vaga com pelo menos 20 caracteres." });
  }

  const [job] = await query<Job>(
    "INSERT INTO jobs (title, description) VALUES ($1, $2) RETURNING *",
    [title.trim(), description.trim()]
  );

  res.status(201).json(job);
});

app.get("/api/jobs", async (_req, res) => {
  const jobs = await query<Job & { candidates: number }>(
    `SELECT j.*, COUNT(c.id)::int AS candidates
       FROM jobs j
       LEFT JOIN candidates c ON c.job_id = j.id
      GROUP BY j.id
      ORDER BY j.created_at DESC`
  );
  res.json(jobs);
});

// ── Candidatos ───────────────────────────────────────────

app.post("/api/jobs/:id/candidates", upload.single("resume"), async (req, res) => {
  const jobId = Number(req.params.id);
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";

  if (!Number.isInteger(jobId)) {
    return res.status(400).json({ error: "Vaga invalida." });
  }
  if (!name) {
    return res.status(400).json({ error: "Informe o nome do candidato." });
  }
  if (!req.file) {
    return res.status(400).json({ error: "Anexe o curriculo em PDF." });
  }

  const [job] = await query<Job>("SELECT * FROM jobs WHERE id = $1", [jobId]);
  if (!job) {
    return res.status(404).json({ error: "Vaga nao encontrada." });
  }

  let resumeText: string;
  try {
    const parsed = await pdfParse(req.file.buffer);
    resumeText = parsed.text.trim();
  } catch {
    return res.status(400).json({ error: "Nao foi possivel ler esse PDF." });
  }

  // PDF escaneado vem sem texto. Se passar vazio, a IA inventa a nota.
  if (resumeText.length < 100) {
    return res.status(400).json({
      error: "O PDF nao tem texto suficiente. Se for um documento escaneado, envie uma versao digital.",
    });
  }

  let analysis;
  try {
    analysis = await analyzeResume(job.title, job.description, resumeText);
  } catch (err) {
    console.error("Falha na analise por IA", err);
    return res.status(502).json({ error: "A IA nao respondeu. Tente de novo em instantes." });
  }

  const [candidate] = await query<Candidate>(
    `INSERT INTO candidates (job_id, name, file_name, score, summary, strengths, gaps)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [
      jobId,
      name,
      req.file.originalname,
      analysis.score,
      analysis.summary,
      analysis.strengths,
      analysis.gaps,
    ]
  );

  res.status(201).json(candidate);
});

app.get("/api/jobs/:id/candidates", async (req, res) => {
  const jobId = Number(req.params.id);
  if (!Number.isInteger(jobId)) {
    return res.status(400).json({ error: "Vaga invalida." });
  }

  const candidates = await query<Candidate>(
    "SELECT * FROM candidates WHERE job_id = $1 ORDER BY score DESC, created_at ASC",
    [jobId]
  );

  res.json(candidates);
});

// ── Tratamento de erro ───────────────────────────────────

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err);
  res.status(400).json({ error: err.message || "Erro inesperado." });
});

const port = Number(process.env.PORT) || 3333;
app.listen(port, () => console.log(`Rodando em http://localhost:${port}`));
