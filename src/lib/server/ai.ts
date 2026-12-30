/**
 * AI service (Groq) — server-only. Powers the JD assistant and AI grading.
 * The AI fills the GGS questionnaire (band + the 7 factor levels); the
 * deterministic engine then computes the grade, so results stay explainable.
 */

import "server-only";
import Groq from "groq-sdk";
import type { ChatCompletionCreateParamsNonStreaming } from "groq-sdk/resources/chat/completions";
import { FACTORS } from "@/lib/grading/factors";
import { BANDS } from "@/lib/grading/bands";

// Groq retires models over time (llama-3.3-70b-versatile returned 404 for us), so the
// default must stay on a supported one that offers JSON mode.
const DEFAULT_MODEL = "openai/gpt-oss-120b";
const MODEL = process.env.GROQ_MODEL?.trim() || DEFAULT_MODEL;

function client(): Groq {
  // Trim: a stray space/newline pasted into the env var makes the header invalid.
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) throw new Error("GROQ_API_KEY is not configured.");
  return new Groq({ apiKey });
}

type ChatParams = Omit<ChatCompletionCreateParamsNonStreaming, "model">;

/** Run a completion; if GROQ_MODEL names a retired model, fall back to the default. */
async function complete(params: ChatParams) {
  const groq = client();
  try {
    return await groq.chat.completions.create({ ...params, model: MODEL });
  } catch (err) {
    const retired =
      err instanceof Groq.APIError && /model_not_found|model_decommissioned/.test(err.message);
    if (!retired || MODEL === DEFAULT_MODEL) throw err;
    console.warn(`GROQ_MODEL "${MODEL}" is unavailable; using ${DEFAULT_MODEL}.`);
    return groq.chat.completions.create({ ...params, model: DEFAULT_MODEL });
  }
}

async function chatText(system: string, user: string, temperature = 0.4): Promise<string> {
  const res = await complete({
    temperature,
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
  });
  return res.choices[0]?.message?.content?.trim() ?? "";
}

async function chatJSON<T>(system: string, user: string): Promise<T> {
  const res = await complete({
    temperature: 0.2,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
  });
  const raw = res.choices[0]?.message?.content ?? "{}";
  return JSON.parse(raw) as T;
}

// --- Shared GGS context for prompts ---

function factorCatalog(): string {
  return FACTORS.map((f) => {
    const levels = f.levels.map((l) => `      ${l.index} = ${l.label}: ${l.description}`).join("\n");
    return `  ${f.id} ("${f.name}") — pick a level index 0..${f.levels.length - 1}:\n${levels}`;
  }).join("\n");
}

function bandCatalog(): string {
  return BANDS.map((b) => `  ${b.key} = ${b.code} ${b.name} (${b.path}) — ${b.description}`).join("\n");
}

// --- Public functions ---

export interface JDContext {
  title: string;
  family?: string;
  band?: string;
  careerPath?: string;
  jobPurpose?: string;
  factorSummary?: string;
  company?: string;
}

export async function generateJD(ctx: JDContext): Promise<string> {
  const system =
    "You are an expert HR job architect. Write a clear, professional Job Description in Markdown. " +
    "Use these sections: '## Job Purpose', '## Key Responsibilities' (5–8 bullets), " +
    "'## Required Knowledge & Experience', '## Skills & Competencies', and '## Scope & Impact'. " +
    "Be concise, specific and realistic. Do not invent a company name unless given one.";
  const user = [
    `Job title: ${ctx.title}`,
    ctx.company ? `Company: ${ctx.company}` : "",
    ctx.family ? `Function / family: ${ctx.family}` : "",
    ctx.band ? `GGS band: ${ctx.band}` : "",
    ctx.careerPath ? `Career path: ${ctx.careerPath}` : "",
    ctx.jobPurpose ? `Job purpose (seed): ${ctx.jobPurpose}` : "",
    ctx.factorSummary ? `Grading factor selections to reflect:\n${ctx.factorSummary}` : "",
    "\nWrite the full job description now.",
  ]
    .filter(Boolean)
    .join("\n");
  return chatText(system, user, 0.5);
}

export interface AIGradeResult {
  band: string;
  careerPath: "IC" | "M";
  factors: Record<string, number>;
  reasoning: string;
}

export async function gradeFromJD(jd: string, title?: string): Promise<AIGradeResult> {
  const system =
    "You are a job-leveling analyst applying the WTW Global Grading System (GGS). " +
    "Given a job description, choose the GGS band and a level for EACH of the seven factors. " +
    "Grade the job, not the person; assume a fully competent incumbent. " +
    "Return STRICT JSON only with this shape: " +
    '{ "band": <band key>, "careerPath": "IC"|"M", "factors": { <factorId>: <levelIndex>, ... for all 7 }, "reasoning": <2-3 sentences> }.\n\n' +
    `Bands:\n${bandCatalog()}\n\nFactors (choose a level index for each):\n${factorCatalog()}`;
  const user = `${title ? `Job title: ${title}\n\n` : ""}Job description:\n"""\n${jd.slice(0, 12000)}\n"""`;
  return chatJSON<AIGradeResult>(system, user);
}

export interface ExtractedJob {
  title: string;
  jobPurpose: string;
  family: string;
}

export async function extractJob(documentText: string): Promise<ExtractedJob> {
  const system =
    "Extract the job from this document. Return STRICT JSON: " +
    '{ "title": <job title>, "jobPurpose": <1-2 sentence purpose>, "family": <a short function/family name e.g. Finance, Engineering, Sales, HR, Operations> }.';
  const user = documentText.slice(0, 12000);
  return chatJSON<ExtractedJob>(system, user);
}

export async function rewriteJD(currentJD: string, changeSummary: string): Promise<string> {
  const system =
    "You are an expert HR job architect. Rewrite the Job Description in Markdown so it is consistent with the " +
    "updated grading-factor selections described by the user. Keep the same section structure " +
    "('## Job Purpose', '## Key Responsibilities', '## Required Knowledge & Experience', '## Skills & Competencies', '## Scope & Impact'). " +
    "Preserve correct facts; adjust scope, seniority and responsibilities to match the changes.";
  const user = `Updated factor selections:\n${changeSummary}\n\nCurrent job description:\n"""\n${currentJD.slice(0, 12000)}\n"""\n\nReturn the full revised job description.`;
  return chatText(system, user, 0.5);
}

/** Compare a JD against global best practice for the role. Returns Markdown. */
export async function analyzeJD(jd: string, title?: string): Promise<string> {
  const system =
    "You are a senior HR job-architecture consultant. Compare the given Job Description against global best " +
    "practice for this role. Write decision-useful Markdown with these sections: " +
    "'## Overall assessment' (1-2 sentences + an approximate completeness score out of 100), " +
    "'## Strengths' (what the JD does well), " +
    "'## Missing — recommended additions' (concrete sections/bullets that best-practice JDs include but this one lacks), " +
    "'## Excessive or unclear — consider trimming' (anything redundant, vague or off-level), " +
    "'## Suggested best-practice structure' (the ideal section outline for this role). " +
    "Be specific and reference the role.";
  const user = `${title ? `Role: ${title}\n\n` : ""}Job description:\n"""\n${jd.slice(0, 12000)}\n"""`;
  return chatText(system, user, 0.4);
}

/** Translate a JD to Azerbaijani, preserving Markdown structure. */
export async function translateJD(jd: string, target: "az" | "en" = "az"): Promise<string> {
  const lang = target === "az" ? "Azerbaijani" : "English";
  const system =
    `You are a professional HR translator. Translate the Job Description into ${lang}. ` +
    "Preserve the Markdown structure exactly (translate the section headings too, keep the same heading levels and bullet lists). " +
    "Use natural, professional HR terminology. Do not add commentary — return only the translated job description.";
  const user = `Job description to translate into ${lang}:\n"""\n${jd.slice(0, 12000)}\n"""`;
  return chatText(system, user, 0.3);
}

export async function compareStructures(a: { name: string; rows: unknown }, b: { name: string; rows: unknown }): Promise<string> {
  const system =
    "You are a Total Rewards / compensation consultant. Compare two pay structures (grade tables) and " +
    "produce a concise, decision-useful analysis in Markdown with sections: '## Summary', " +
    "'## Key differences' (bullets: midpoint progression, range spread, competitiveness, cost implications), " +
    "'## Risks & considerations', and '## Recommendation'. Reference grades and figures where useful.";
  const user = `Structure A — ${a.name}:\n${JSON.stringify(a.rows).slice(0, 6000)}\n\nStructure B — ${b.name}:\n${JSON.stringify(b.rows).slice(0, 6000)}`;
  return chatText(system, user, 0.4);
}

export async function explainData(input: {
  title: string;
  kind: "chart" | "table";
  data: unknown;
  language: "en" | "az";
}): Promise<string> {
  const lang = input.language === "az" ? "Azerbaijani" : "English";
  const system =
    `You are a Total Rewards / HR analytics expert. Explain a ${input.kind} to a non-technical manager in ${lang}. ` +
    "Write clear Markdown with: a one-line plain summary, then '## What it shows', " +
    "'## Key takeaways' (3-5 bullets referencing the actual numbers), and '## What to watch / actions'. " +
    `Be concise and practical. Respond ONLY in ${lang}.`;
  const user = `${input.kind === "chart" ? "Chart" : "Table"} title: ${input.title}\n\nData (JSON):\n${JSON.stringify(input.data).slice(0, 7000)}`;
  return chatText(system, user, 0.4);
}

export async function payInsights(summary: string): Promise<string> {
  const system =
    "You are a Total Rewards analyst. Given workforce pay-vs-structure statistics, write a sharp executive " +
    "narrative in Markdown with sections: '## Headlines', '## Pay competitiveness', '## Pay equity', " +
    "'## Cost to remediate', and '## Recommended actions' (prioritized bullets). Be specific and reference the numbers.";
  return chatText(system, `Workforce analysis summary:\n${summary}`, 0.4);
}
