import type { Analysis, TestResult } from '@/types'
import { NEEDS_REVIEW_BELOW, type VerdictKey } from '@/components/Verdict'

export interface ScenarioOutcome {
  scenarioId: string
  ui?: TestResult
  api?: TestResult
  analysis?: Analysis
  failed: boolean
  flaky: boolean
  verdict: VerdictKey | 'pending'
  needsReview: boolean
}

/** Groups UI + API results per scenario and attaches the analyst's verdict. */
export function outcomes(results: TestResult[], analysis: Analysis[] = []): ScenarioOutcome[] {
  const ids = [...new Set(results.map((r) => r.scenarioId))]
  return ids.map((id) => {
    const ui = results.find((r) => r.scenarioId === id && r.layer === 'ui')
    const api = results.find((r) => r.scenarioId === id && r.layer === 'api')
    const a = analysis.find((x) => x.scenarioId === id)
    const failed = [ui, api].some((r) => r?.status === 'failed')
    const flaky = [ui, api].some((r) => r?.status === 'passed' && (r.evidence.retries ?? 0) > 0)
    const needsReview = !!a && a.confidence < NEEDS_REVIEW_BELOW
    return {
      scenarioId: id,
      ui,
      api,
      analysis: a,
      failed,
      flaky,
      needsReview,
      verdict: !failed ? 'passed' : a ? a.category : 'pending',
    }
  })
}

/** Natural sort for ids like S2, S10 */
export const byId = (a: { scenarioId: string }, b: { scenarioId: string }) =>
  a.scenarioId.localeCompare(b.scenarioId, undefined, { numeric: true })
