import { GoogleGenAI, Type } from "@google/genai";
import "dotenv/config";

export interface Analysis {
  score: number;
  summary: string;
  strengths: string[];
  gaps: string[];
}

// Mesmo esquema do siteradar: sem chave, roda com dados de exemplo.
function mockAnalysis(): Analysis {
  return {
    score: 60 + Math.floor(Math.random() * 30),
    summary: "[MOCK] Configure a GEMINI_API_KEY no .env para receber uma analise real.",
    strengths: ["[MOCK] Ponto forte de exemplo", "[MOCK] Outro ponto forte de exemplo"],
    gaps: ["[MOCK] Lacuna de exemplo"],
  };
}

export async function analyzeResume(
  jobTitle: string,
  jobDescription: string,
  resumeText: string
): Promise<Analysis> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return mockAnalysis();

  const client = new GoogleGenAI({ apiKey });

  const response = await client.models.generateContent({
    model: "gemini-flash-latest",
    contents:
      `VAGA: ${jobTitle}\n\nDESCRICAO E REQUISITOS:\n${jobDescription}\n\n` +
      `CURRICULO DO CANDIDATO:\n${resumeText.slice(0, 30000)}`,
    config: {
      systemInstruction:
        "Voce avalia a aderencia de um curriculo a uma vaga especifica. " +
        "Atribua uma nota de 0 a 100 baseada apenas no que esta escrito no curriculo, " +
        "sem inferir experiencias que nao foram mencionadas. " +
        "Em 'strengths', cite evidencias concretas do curriculo que atendem aos requisitos. " +
        "Em 'gaps', aponte requisitos da vaga que o curriculo nao comprova. " +
        "Ignore nome, idade, genero, foto e endereco: avalie somente competencias e experiencia. " +
        "Responda em portugues do Brasil, de forma objetiva.",
      responseMimeType: "application/json",
      // Obriga o modelo a devolver sempre este formato.
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          score: { type: Type.INTEGER, minimum: 0, maximum: 100 },
          summary: { type: Type.STRING },
          strengths: { type: Type.ARRAY, minItems: "2", maxItems: "5", items: { type: Type.STRING } },
          gaps: { type: Type.ARRAY, minItems: "1", maxItems: "5", items: { type: Type.STRING } },
        },
        required: ["score", "summary", "strengths", "gaps"],
      },
    },
  });

  const parsed = JSON.parse(response.text ?? "") as Analysis;

  return {
    score: Math.max(0, Math.min(100, Math.round(parsed.score))),
    summary: parsed.summary,
    strengths: parsed.strengths.slice(0, 5),
    gaps: parsed.gaps.slice(0, 5),
  };
}
