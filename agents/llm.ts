/**
 * The ONLY file that talks to an LLM. To swap providers, change `callModel` below.
 *
 * Modes:
 *  - online  : ANTHROPIC_API_KEY set -> real model from LLM_MODEL
 *  - offline : no key, or LLM_MODE=offline -> the caller-provided deterministic `fallback` stands in for the model
 *              (keeps the whole pipeline runnable/CI-able; output quality is template-level, not "intelligent").
 */
import Anthropic from '@anthropic-ai/sdk';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { runDir } from './common';

export interface AskOptions<T> {
  runId?: string;
  task: string;                 // label for usage logging
  maxTokens?: number;
  fallback?: () => T | Promise<T>; // deterministic stand-in used in offline mode
}

export const isOffline = () => process.env.LLM_MODE === 'offline' || !process.env.ANTHROPIC_API_KEY;
const model = () => process.env.LLM_MODEL || 'claude-sonnet-5-5';

let client: Anthropic | undefined;
async function callModel(system: string, messages: { role: 'user' | 'assistant'; content: string }[], maxTokens: number) {
  client ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  const res = await client.messages.create({ model: model(), max_tokens: maxTokens, system, messages });
  const text = res.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
  return { text, inputTokens: res.usage.input_tokens, outputTokens: res.usage.output_tokens };
}

function recordUsage(runId: string | undefined, entry: Record<string, unknown>) {
  if (!runId) return;
  const file = path.join(runDir(runId), 'llm-usage.json');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const all = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : [];
  all.push({ at: new Date().toISOString(), ...entry });
  fs.writeFileSync(file, JSON.stringify(all, null, 2));
}

export function stripFences(s: string): string {
  const t = s.trim();
  const m = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(t);
  if (m) return m[1];
  // tolerate prose around a JSON object
  const first = t.search(/[{[]/);
  const last = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'));
  return first >= 0 && last > first ? t.slice(first, last + 1) : t;
}

export async function askJSON<T>(system: string, user: string, schema: z.ZodType<T>, opts: AskOptions<T>): Promise<T> {
  if (isOffline()) {
    if (!opts.fallback) throw new Error(`LLM offline (no ANTHROPIC_API_KEY) and task "${opts.task}" has no deterministic fallback`);
    const data = schema.parse(await opts.fallback());
    recordUsage(opts.runId, { task: opts.task, model: 'offline-heuristic', inputTokens: 0, outputTokens: 0, offline: true });
    return data;
  }
  const sys = `${system}\n\nRespond with a single valid JSON value only. No prose, no markdown fences.`;
  const messages: { role: 'user' | 'assistant'; content: string }[] = [{ role: 'user', content: user }];
  let lastErr = '';
  for (let attempt = 0; attempt < 2; attempt++) {
    const r = await callModel(sys, messages, opts.maxTokens ?? 8000);
    recordUsage(opts.runId, { task: opts.task, model: model(), inputTokens: r.inputTokens, outputTokens: r.outputTokens, attempt, offline: false });
    try {
      return schema.parse(JSON.parse(stripFences(r.text)));
    } catch (e) {
      lastErr = e instanceof Error ? e.message : String(e);
      messages.push({ role: 'assistant', content: r.text }, { role: 'user', content: `Your reply was not valid for the required JSON shape: ${lastErr.slice(0, 1500)}\nReply again with corrected JSON only.` });
    }
  }
  throw new Error(`LLM output for "${opts.task}" failed validation after retry: ${lastErr.slice(0, 500)}`);
}
