import fs from 'node:fs';
import path from 'node:path';
import { AgentCtx, Feature, FeaturesSchema, ROOT, loadConfig, log, writeJson } from './common';
import { askJSON } from './llm';

/** Deterministic parse of "## R1 Title" + bullet lists (used offline, and as schema documentation). */
export function parseRequirements(md: string): Feature[] {
  const features: Feature[] = [];
  let cur: Feature | undefined;
  const prose = new Map<Feature, string[]>(); // text extracted from PDF/DOCX often has no bullet characters
  for (const line of md.split(/\r?\n/)) {
    const h = /^(?:##\s+)?(R\d+)\s+(.+)$/.exec(line);
    if (h) { cur = { id: h[1], title: h[2].trim(), expectedBehaviours: [] }; features.push(cur); continue; }
    const b = /^\s*[-*•●]\s+(.+)$/.exec(line);
    if (b && cur) cur.expectedBehaviours.push(b[1].trim());
    else if (cur && line.trim() && !line.startsWith('#')) prose.set(cur, [...(prose.get(cur) ?? []), line.trim()]);
  }
  for (const x of features) if (!x.expectedBehaviours.length) x.expectedBehaviours = (prose.get(x) ?? []).join(' ').split(/(?<=[.!?"])\s+(?=[A-Z])/).filter(Boolean);
  return features;
}

export async function run({ project, runId }: AgentCtx) {
  const cfg = loadConfig(project);
  const md = fs.readFileSync(path.join(ROOT, 'projects', project, cfg.requirementsFile), 'utf8');
  const out = await askJSON(
    'You are a QA analyst. Turn the requirements document into testable features. Use ids R1, R2... in document order (reuse ids if the document has them). Each feature has a short title and a list of concrete, testable expectedBehaviours.',
    `Return {"features":[{"id":"R1","title":"...","expectedBehaviours":["..."]}]}\n\nREQUIREMENTS:\n${md}`,
    FeaturesSchema,
    { runId, task: 'requirements', fallback: () => ({ features: parseRequirements(md) }) },
  );
  writeJson(runId, 'requirements.json', out);
  log('requirements', `${out.features.length} features`);
}
