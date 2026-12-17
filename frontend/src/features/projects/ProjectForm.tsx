import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleCheck,
  CircleX,
  FileText,
  KeyRound,
  Link2,
  Plus,
  PlugZap,
  ShieldAlert,
  Trash2,
} from 'lucide-react'
import type { CheckpointKind, ConnectionCheck, Environment, LogConnector, Project, ProjectInput } from '@/types'
import { useDemoMode } from '@/app/demo-mode'
import { projectPath } from '@/app/paths'
import { useAction } from '@/data/useAction'
import { isApiConfigured } from '@/services/api'
import { Button } from '@/components/Button'
import { ChipInput } from '@/components/ChipInput'
import { CheckRow, Field, SecretInput, Segmented, inputCls } from '@/components/Field'
import { FileDrop } from '@/components/FileDrop'
import { DisabledHint } from '@/components/Overlay'
import { Panel } from '@/components/Panel'
import { formatBytes } from '@/utils/format'
import { maskSensitive } from '@/utils/mask'
import { cn } from '@/lib/cn'

const REQ_ACCEPT = ['.pdf', '.docx', '.md', '.markdown', '.txt']
const OPENAPI_ACCEPT = ['.json', '.yaml', '.yml']
const MAX_BYTES = 20 * 1024 * 1024

interface UserRow {
  role: string
  username: string
  password: string
  hasPassword: boolean
}

interface FormState {
  name: string
  appUrl: string
  environment: Environment
  notProduction: boolean
  users: UserRow[]
  files: File[]
  links: string[]
  keepIds: string[]
  openApiFile: File[]
  openApiUrl: string
  keepOpenApi: boolean
  allowedPaths: string[]
  blockedActions: string[]
  timeLimitMin: number
  retries: number
  jira: { site: string; projectKey: string; token: string; hasToken: boolean }
  repo: { url: string; branch: string; sourceUrl: string; token: string; hasToken: boolean }
  logs: { connector: LogConnector; endpoint: string; key: string; hasKey: boolean }
  checkpoints: Record<CheckpointKind, boolean>
}

const STEPS = ['Application', 'Test logins', 'Requirements', 'Scope', 'Integrations', 'Checkpoints', 'Review'] as const

const LOOKS_SAFE = /(^|[.-])(staging|stage|stg|test|testing|qa|uat|dev|sandbox|preview|demo)([.-]|$)|^localhost$|^127\.0\.0\.1$|\.(example|local|test|internal)$/i

function looksLikeTestEnv(url: string): boolean {
  try {
    return LOOKS_SAFE.test(new URL(url).hostname)
  } catch {
    return true
  }
}

const isUrl = (v: string) => {
  try {
    return /^https?:$/.test(new URL(v).protocol)
  } catch {
    return false
  }
}

type Defaults = NonNullable<ReturnType<typeof useDemoMode>['controls']>['defaults']

function initial(existing?: Project, d?: Defaults): FormState {
  if (existing)
    return {
      name: existing.name,
      appUrl: existing.appUrl,
      environment: existing.environment,
      notProduction: true,
      users: existing.users.map((u) => ({ ...u, password: '' })),
      files: [],
      links: [],
      keepIds: existing.requirements.map((r) => r.id),
      openApiFile: [],
      openApiUrl: '',
      keepOpenApi: !!existing.openApi,
      allowedPaths: existing.allowedPaths,
      blockedActions: existing.blockedActions,
      timeLimitMin: existing.timeLimitMin,
      retries: existing.retries,
      jira: { site: existing.jira.site ?? '', projectKey: existing.jira.projectKey ?? '', token: '', hasToken: existing.jira.hasToken },
      repo: { url: existing.repo.url ?? '', branch: existing.repo.branch ?? '', sourceUrl: existing.repo.sourceUrl ?? '', token: '', hasToken: existing.repo.hasToken },
      logs: { connector: existing.logs.connector, endpoint: existing.logs.endpoint ?? '', key: '', hasKey: existing.logs.hasKey },
      checkpoints: existing.checkpoints,
    }
  return {
    name: d?.name ?? '',
    appUrl: d?.appUrl ?? '',
    environment: 'staging',
    notProduction: false,
    users: (d?.users ?? [{ role: 'Admin', username: '' }]).map((u) => ({ ...u, password: '', hasPassword: false })),
    files: [],
    links: d?.requirementLinks ?? [],
    keepIds: [],
    openApiFile: [],
    openApiUrl: '',
    keepOpenApi: false,
    allowedPaths: d?.allowedPaths ?? [],
    blockedActions: d?.blockedActions ?? [],
    timeLimitMin: 15,
    retries: 1,
    jira: { site: d?.jira.site ?? '', projectKey: d?.jira.projectKey ?? '', token: '', hasToken: false },
    repo: { url: d?.repo.url ?? '', branch: d?.repo.branch ?? 'main', sourceUrl: d?.repo.sourceUrl ?? '', token: '', hasToken: false },
    logs: { connector: d?.logs.connector ?? 'none', endpoint: d?.logs.endpoint ?? '', key: '', hasKey: false },
    checkpoints: { scenarios: true, scripts: false, tickets: true, fixes: true },
  }
}

function toInput(f: FormState): ProjectInput {
  return {
    name: f.name.trim(),
    appUrl: f.appUrl.trim(),
    environment: f.environment,
    users: f.users.map((u) => ({ role: u.role.trim() || 'User', username: u.username.trim(), password: u.password || undefined })),
    requirementFiles: f.files,
    requirementLinks: f.links,
    keepRequirementIds: f.keepIds,
    openApiFile: f.openApiFile[0],
    openApiUrl: f.openApiUrl.trim() || undefined,
    keepOpenApi: f.keepOpenApi,
    allowedPaths: f.allowedPaths,
    blockedActions: f.blockedActions,
    timeLimitMin: f.timeLimitMin,
    retries: f.retries,
    jira: { site: f.jira.site.trim() || undefined, projectKey: f.jira.projectKey.trim() || undefined, token: f.jira.token || undefined },
    repo: { url: f.repo.url.trim() || undefined, branch: f.repo.branch.trim() || undefined, sourceUrl: f.repo.sourceUrl.trim() || undefined, token: f.repo.token || undefined },
    logs: { connector: f.logs.connector, endpoint: f.logs.endpoint.trim() || undefined, key: f.logs.key || undefined },
    checkpoints: f.checkpoints,
  }
}

function validate(step: number, f: FormState, existing?: Project): Record<string, string> {
  const e: Record<string, string> = {}
  if (step === 0) {
    if (!f.name.trim()) e.name = 'Give the project a name'
    if (!isUrl(f.appUrl.trim())) e.appUrl = 'Enter a full URL starting with http:// or https://'
    if (!f.notProduction) e.notProduction = 'Confirm this is a test or staging environment. The agent never runs against production.'
  }
  if (step === 1) {
    f.users.forEach((u, i) => {
      if (!u.username.trim()) e[`user-${i}`] = 'Enter the username the agent signs in with'
      if (!u.password && !u.hasPassword) e[`pw-${i}`] = 'Enter this user’s password'
    })
  }
  if (step === 2) {
    const kept = existing?.requirements.filter((r) => f.keepIds.includes(r.id)).length ?? 0
    if (f.files.length + f.links.length + kept === 0) e.requirements = 'Add at least one requirements document or link'
    if (f.openApiUrl.trim() && !isUrl(f.openApiUrl.trim())) e.openApi = 'Enter a full URL, or upload the spec file instead'
  }
  if (step === 3) {
    if (!(f.timeLimitMin >= 1 && f.timeLimitMin <= 60)) e.timeLimit = 'Between 1 and 60 minutes'
    if (!(f.retries >= 0 && f.retries <= 3)) e.retries = 'Between 0 and 3'
  }
  if (step === 4) {
    if (f.jira.site.trim() && !isUrl(f.jira.site.trim())) e.jiraSite = 'Enter the full Jira URL, e.g. https://your-team.atlassian.net'
    if (f.jira.projectKey.trim() && !/^[A-Z][A-Z0-9_]{1,9}$/.test(f.jira.projectKey.trim())) e.jiraKey = 'Jira keys are 2–10 capital letters or digits, e.g. SCH'
    if (f.repo.url.trim() && !isUrl(f.repo.url.trim())) e.repoUrl = 'Enter the repository URL (https://…)'
    if (f.repo.sourceUrl.trim() && !isUrl(f.repo.sourceUrl.trim())) e.sourceUrl = 'Enter the repository URL (https://…)'
  }
  return e
}

function CheckResults({ check }: { check: ConnectionCheck }) {
  return (
    <ul className={cn('space-y-1.5 rounded-[12px] border p-3', check.ok ? 'border-v-pass/40 bg-v-pass/5' : 'border-v-backend/40 bg-v-backend/5')} data-testid="connection-check" data-ok={check.ok}>
      {check.checks.map((c) => (
        <li key={c.id} className="flex items-start gap-2.5 text-[0.9rem]">
          {c.ok ? <CircleCheck className="mt-0.5 size-4.5 shrink-0 text-v-pass" aria-label="Passed" /> : <CircleX className="mt-0.5 size-4.5 shrink-0 text-v-backend" aria-label="Failed" />}
          <span>
            <span className="font-medium">{c.label}</span>
            <span className="text-muted"> · {maskSensitive(c.message)}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}

function Section({ title, description, children }: { title: string; description?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-4">
      <div>
        <h3 className="text-[1.1rem] font-semibold">{title}</h3>
        {description && <p className="mt-0.5 text-[0.9rem] text-muted">{description}</p>}
      </div>
      {children}
    </section>
  )
}

function ReviewRow({ label, children, onEdit }: { label: string; children: ReactNode; onEdit: () => void }) {
  return (
    <div className="grid grid-cols-[11rem_minmax(0,1fr)_auto] items-start gap-4 border-b border-line py-3 last:border-0">
      <span className="font-mono text-[0.72rem] tracking-[0.14em] text-dim uppercase">{label}</span>
      <div className="min-w-0 text-[0.92rem]">{children}</div>
      <button type="button" className="rounded-md px-2 py-0.5 text-[0.85rem] text-muted hover:bg-raised hover:text-fg" onClick={onEdit}>
        Edit
      </button>
    </div>
  )
}

/**
 * US-01: set up a project (app URL, test logins, requirements, scope) plus the settings the
 * other stories need: OpenAPI spec (US-05), Jira (US-08), repository (US-04, US-11),
 * log connector (US-07) and checkpoints (US-12). The URL and every login are checked
 * before anything is saved (US-01 AC2).
 */
export function ProjectForm({ existing }: { existing?: Project }) {
  const id = useId()
  const navigate = useNavigate()
  const { demo, source, controls } = useDemoMode()
  const { run, pending } = useAction()
  const [f, setF] = useState<FormState>(() => initial(existing, demo ? controls?.defaults : undefined))
  // Settings open on the Review step: a summary with an Edit link per section.
  const [step, setStep] = useState(existing ? STEPS.length - 1 : 0)
  const [reached, setReached] = useState(existing ? STEPS.length - 1 : 0)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [fileError, setFileError] = useState<string>()
  const [oaError, setOaError] = useState<string>()
  const [check, setCheck] = useState<ConnectionCheck>()
  const [checking, setChecking] = useState(false)
  const [checkError, setCheckError] = useState<string>()
  const top = useRef<HTMLDivElement>(null)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => {
    setF((s) => ({ ...s, [k]: v }))
    if (k === 'appUrl' || k === 'users') setCheck(undefined)
  }
  // Creating works with a backend; changing a saved project has no endpoint yet.
  const live = source.mode === 'live' && (!isApiConfigured || !!existing)
  const liveReason = isApiConfigured
    ? 'The backend API has no endpoint for changing a saved project yet.'
    : 'Backend not connected: VITE_API_URL is empty.'

  const go = (to: number) => {
    if (to > step) {
      for (let s = step; s < to; s++) {
        const e = validate(s, f, existing)
        if (Object.keys(e).length) {
          setErrors(e)
          setStep(s)
          return
        }
      }
    }
    setErrors({})
    setStep(to)
    setReached((r) => Math.max(r, to))
    top.current?.scrollIntoView({ block: 'start' })
  }

  const runCheck = async (): Promise<ConnectionCheck | undefined> => {
    setChecking(true)
    setCheckError(undefined)
    try {
      const c = await source.checkProject(toInput(f), existing?.id)
      setCheck(c)
      return c
    } catch (e) {
      setCheckError(e instanceof Error ? e.message : 'The check could not run.')
      return undefined
    } finally {
      setChecking(false)
    }
  }

  const save = async () => {
    for (let s = 0; s < STEPS.length - 1; s++) {
      const e = validate(s, f, existing)
      if (Object.keys(e).length) {
        setErrors(e)
        setStep(s)
        return
      }
    }
    // US-01 AC2: say what failed before anything is saved or explored.
    const c = await runCheck()
    if (!c?.ok) return
    const input = toInput(f)
    const saved = await run({
      action: () => (existing ? source.updateProject(existing.id, input) : source.createProject(input)),
      success: existing ? 'Project saved' : `Project “${input.name}” created`,
      invalidate: ['projects'],
    })
    if (saved) {
      // Secrets leave this page as soon as the backend has them.
      setF((s) => ({ ...s, users: s.users.map((u) => ({ ...u, password: '' })), jira: { ...s.jira, token: '' }, repo: { ...s.repo, token: '' }, logs: { ...s.logs, key: '' } }))
      if (mounted.current) navigate(projectPath(saved.id))
    }
  }

  const err = (k: string) => errors[k]
  const keptReqs = existing?.requirements.filter((r) => f.keepIds.includes(r.id)) ?? []

  return (
    <div ref={top} className="grid scroll-mt-28 grid-cols-[15rem_minmax(0,1fr)] items-start gap-6 min-[1500px]:grid-cols-[17rem_minmax(0,1fr)]">
      <nav className="panel sticky top-24 p-2" aria-label="Project setup steps">
        <ol>
          {STEPS.map((label, i) => {
            const done = i < step || (i <= reached && i !== step)
            const can = i <= reached
            return (
              <li key={label}>
                <button
                  type="button"
                  onClick={() => can && go(i)}
                  disabled={!can}
                  aria-current={i === step ? 'step' : undefined}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-[10px] px-3 py-2.5 text-left text-[0.92rem] transition-colors',
                    i === step ? 'bg-raised font-semibold' : can ? 'text-muted hover:bg-raised/70 hover:text-fg' : 'text-dim',
                  )}
                >
                  <span
                    className={cn(
                      'tnum flex size-6 shrink-0 items-center justify-center rounded-full border font-mono text-[0.75rem]',
                      i === step ? 'border-fg bg-fg text-white' : done ? 'border-v-pass/50 bg-v-pass/10 text-v-pass' : 'border-line-strong',
                    )}
                  >
                    {done && i !== step ? <Check className="size-3.5" strokeWidth={3} aria-hidden /> : i + 1}
                  </span>
                  {label}
                </button>
              </li>
            )
          })}
        </ol>
      </nav>

      <Panel className="min-w-0" data-testid="project-form" data-step={STEPS[step]}>
        <div className="border-b border-line px-6 py-4">
          <p className="font-mono text-[0.7rem] tracking-[0.14em] text-dim uppercase">
            Step {step + 1} of {STEPS.length}
          </p>
          <h2 className="text-[1.35rem] font-semibold">{STEPS[step]}</h2>
        </div>

        <div className="space-y-6 px-6 py-6">
          {step === 0 && (
            <Section title="Which application?" description="The agent explores this app like a real user. It only ever runs against test or staging.">
              <div className="grid grid-cols-2 gap-5">
                <Field label="Project name" htmlFor={`${id}-name`} error={err('name')}>
                  <input id={`${id}-name`} className={inputCls(!!err('name'), false)} value={f.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. School admin portal" />
                </Field>
                <Field label="App URL" htmlFor={`${id}-url`} error={err('appUrl')} hint="Where the agent starts, usually the login page">
                  <input
                    id={`${id}-url`}
                    className={inputCls(!!err('appUrl'))}
                    value={f.appUrl}
                    onChange={(e) => set('appUrl', e.target.value)}
                    placeholder="https://staging.your-app.com"
                    inputMode="url"
                    autoComplete="off"
                    aria-invalid={!!err('appUrl')}
                  />
                </Field>
              </div>
              <Field label="Environment" htmlFor={`${id}-env`}>
                <Segmented
                  name={`${id}-env`}
                  label="Environment"
                  value={f.environment}
                  onChange={(v) => set('environment', v)}
                  options={[
                    { value: 'staging', label: 'Staging', description: 'Pre-release copy of production' },
                    { value: 'test', label: 'Test', description: 'QA or test environment' },
                  ]}
                />
              </Field>
              {f.appUrl && isUrl(f.appUrl) && !looksLikeTestEnv(f.appUrl) && (
                <p className="flex items-start gap-2.5 rounded-[12px] border border-signal/40 bg-signal-soft px-4 py-3 text-[0.9rem]" role="status" data-testid="production-warning">
                  <ShieldAlert className="mt-0.5 size-4.5 shrink-0 text-signal" aria-hidden />
                  This address doesn't look like a test or staging environment. Check it: the agent must never explore production.
                </p>
              )}
              <CheckRow
                checked={f.notProduction}
                onChange={(v) => set('notProduction', v)}
                invalid={!!err('notProduction')}
                testId="not-production"
                title="This is a test or staging environment, not production"
                description="No production data. The agent fills forms with test data and submits them."
              />
              {err('notProduction') && (
                <p className="-mt-3 text-[0.82rem] text-v-backend" role="alert">
                  {err('notProduction')}
                </p>
              )}
            </Section>
          )}

          {step === 1 && (
            <Section
              title="Test logins"
              description="The first login is the main one. Add more to test roles, e.g. a non-admin user for “access denied” checks."
            >
              <p className="flex items-start gap-2.5 rounded-[12px] border border-line bg-raised px-4 py-3 text-[0.88rem] text-muted">
                <KeyNote />
              </p>
              <ul className="space-y-3">
                {f.users.map((u, i) => (
                  <li key={i} className="grid grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)_minmax(0,1fr)_auto] items-start gap-3 rounded-[12px] border border-line p-3.5" data-testid={`user-${i}`}>
                    <Field label="Role" htmlFor={`${id}-role-${i}`}>
                      <input
                        id={`${id}-role-${i}`}
                        className={inputCls(false, false)}
                        value={u.role}
                        onChange={(e) => set('users', f.users.map((x, j) => (j === i ? { ...x, role: e.target.value } : x)))}
                        placeholder={i === 0 ? 'Admin' : 'e.g. Teacher (non-admin)'}
                      />
                    </Field>
                    <Field label="Username" htmlFor={`${id}-user-${i}`} error={err(`user-${i}`)}>
                      <input
                        id={`${id}-user-${i}`}
                        className={inputCls(!!err(`user-${i}`))}
                        value={u.username}
                        autoComplete="off"
                        onChange={(e) => set('users', f.users.map((x, j) => (j === i ? { ...x, username: e.target.value } : x)))}
                      />
                    </Field>
                    <Field label="Password" htmlFor={`${id}-pw-${i}`} error={err(`pw-${i}`)}>
                      <SecretInput
                        id={`${id}-pw-${i}`}
                        value={u.password}
                        isSet={u.hasPassword}
                        invalid={!!err(`pw-${i}`)}
                        testId={`password-${i}`}
                        onChange={(v) => set('users', f.users.map((x, j) => (j === i ? { ...x, password: v } : x)))}
                      />
                    </Field>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="mt-7 px-2"
                      disabled={f.users.length === 1}
                      aria-label={`Remove login ${i + 1}`}
                      onClick={() => set('users', f.users.filter((_, j) => j !== i))}
                    >
                      <Trash2 />
                    </Button>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap items-center gap-3">
                <Button size="sm" onClick={() => set('users', [...f.users, { role: '', username: '', password: '', hasPassword: false }])}>
                  <Plus /> Add another login
                </Button>
                <span className="flex-1" />
                {live ? (
                  <DisabledHint reason={liveReason}>
                    <Button size="sm" disabled>
                      <PlugZap /> Check connection
                    </Button>
                  </DisabledHint>
                ) : (
                  <Button
                    size="sm"
                    loading={checking}
                    onClick={() => {
                      const e = { ...validate(0, f, existing), ...validate(1, f, existing) }
                      setErrors(e)
                      if (!Object.keys(e).length) void runCheck()
                    }}
                  >
                    <PlugZap /> Check connection
                  </Button>
                )}
              </div>
              {checkError && <p className="text-[0.85rem] text-v-backend" role="alert">{checkError}</p>}
              {check && <CheckResults check={check} />}
            </Section>
          )}

          {step === 2 && (
            <>
              <Section title="Requirements" description="Requirement, scope or product documents. The Reader agent turns them into features and expected behaviour.">
                <Field label="Documents" htmlFor={`${id}-files`} error={fileError ?? err('requirements')} hint="PDF, Word or Markdown · up to 20 MB each">
                  <FileDrop id={`${id}-files`} files={f.files} onChange={(v) => set('files', v)} accept={REQ_ACCEPT} maxBytes={MAX_BYTES} onError={setFileError} label="Selected requirement files" />
                </Field>
                {keptReqs.length > 0 && (
                  <ul className="space-y-1.5" aria-label="Saved requirement sources">
                    {keptReqs.map((r) => (
                      <li key={r.id} className="flex items-center gap-2 rounded-lg border border-line bg-raised px-3 py-1.5 text-[0.85rem]">
                        {r.kind === 'link' ? <Link2 className="size-4 text-dim" aria-hidden /> : <FileText className="size-4 text-dim" aria-hidden />}
                        <span className="truncate font-mono">{r.name}</span>
                        {r.size != null && <span className="text-dim">{formatBytes(r.size)}</span>}
                        <span className="ml-auto text-[0.78rem] text-dim">saved</span>
                        <button type="button" onClick={() => set('keepIds', f.keepIds.filter((x) => x !== r.id))} aria-label={`Remove ${r.name}`} className="text-dim hover:text-fg">
                          <Trash2 className="size-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <Field label="Links" htmlFor={`${id}-links`} hint="Confluence pages, specs or tickets. Press Enter to add." optional>
                  <ChipInput id={`${id}-links`} values={f.links} onChange={(v) => set('links', v)} placeholder="https://wiki.your-company.com/feature" validate={(v) => (isUrl(v) ? null : 'Enter a full URL starting with http:// or https://')} />
                </Field>
              </Section>
              <Section title="OpenAPI spec" description="Optional. With a spec, API tests check requests and responses against it; without one, they're built from the calls seen during exploration.">
                <div className="grid grid-cols-2 gap-5">
                  <Field label="Spec file" htmlFor={`${id}-oa`} error={oaError} hint="JSON or YAML" optional>
                    <FileDrop id={`${id}-oa`} files={f.openApiFile} onChange={(v) => set('openApiFile', v)} accept={OPENAPI_ACCEPT} maxBytes={MAX_BYTES} multiple={false} onError={setOaError} label="Selected OpenAPI file" />
                  </Field>
                  <Field label="…or spec URL" htmlFor={`${id}-oa-url`} error={err('openApi')} optional>
                    <input id={`${id}-oa-url`} className={inputCls(!!err('openApi'))} value={f.openApiUrl} onChange={(e) => set('openApiUrl', e.target.value)} placeholder="https://staging.your-app.com/openapi.json" />
                  </Field>
                </div>
                {existing?.openApi && f.keepOpenApi && !f.openApiFile.length && !f.openApiUrl && (
                  <p className="flex items-center gap-2 text-[0.88rem] text-muted">
                    <FileText className="size-4" aria-hidden /> Saved: <span className="font-mono">{existing.openApi.name}</span>
                    <button type="button" className="ml-2 underline underline-offset-2" onClick={() => set('keepOpenApi', false)}>
                      Remove
                    </button>
                  </p>
                )}
              </Section>
            </>
          )}

          {step === 3 && (
            <Section title="Scope and limits" description="The agent respects these in every run.">
              <div className="grid grid-cols-2 gap-5">
                <Field label="Allowed URL paths" htmlFor={`${id}-paths`} hint="The agent stays inside these paths. Empty means the whole app. Press Enter to add." optional>
                  <ChipInput id={`${id}-paths`} values={f.allowedPaths} onChange={(v) => set('allowedPaths', v)} placeholder="/schools" validate={(v) => (v.startsWith('/') ? null : 'Paths start with “/”, e.g. /schools')} />
                </Field>
                <Field label="Blocked actions" htmlFor={`${id}-blocked`} hint="The agent never clicks or submits these. Press Enter to add." optional>
                  <ChipInput id={`${id}-blocked`} values={f.blockedActions} onChange={(v) => set('blockedActions', v)} placeholder="Delete school" tone="danger" />
                </Field>
                <Field label="Exploration time limit (minutes)" htmlFor={`${id}-limit`} error={err('timeLimit')} hint="Exploration stops here and maps what it found. A 20-screen app takes under 15 minutes.">
                  <input id={`${id}-limit`} type="number" min={1} max={60} className={cn(inputCls(!!err('timeLimit')), 'tnum w-40')} value={f.timeLimitMin} onChange={(e) => set('timeLimitMin', Number(e.target.value))} />
                </Field>
                <Field label="Retries per failed test" htmlFor={`${id}-retries`} error={err('retries')} hint="A test that passes on retry is marked flaky, not failed.">
                  <input id={`${id}-retries`} type="number" min={0} max={3} className={cn(inputCls(!!err('retries')), 'tnum w-40')} value={f.retries} onChange={(e) => set('retries', Number(e.target.value))} />
                </Field>
              </div>
            </Section>
          )}

          {step === 4 && (
            <>
              <Section title="Jira" description="Where confirmed defects are raised. Repeat failures get a comment on the open ticket instead of a duplicate.">
                <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,0.6fr)_minmax(0,1fr)] gap-4">
                  <Field label="Jira site" htmlFor={`${id}-jira`} error={err('jiraSite')} optional>
                    <input id={`${id}-jira`} className={inputCls(!!err('jiraSite'))} value={f.jira.site} onChange={(e) => set('jira', { ...f.jira, site: e.target.value })} placeholder="https://your-team.atlassian.net" />
                  </Field>
                  <Field label="Project key" htmlFor={`${id}-jkey`} error={err('jiraKey')} optional>
                    <input id={`${id}-jkey`} className={inputCls(!!err('jiraKey'))} value={f.jira.projectKey} onChange={(e) => set('jira', { ...f.jira, projectKey: e.target.value.toUpperCase() })} placeholder="SCH" />
                  </Field>
                  <Field label="API token" htmlFor={`${id}-jtoken`} optional>
                    <SecretInput id={`${id}-jtoken`} label="Jira token" value={f.jira.token} isSet={f.jira.hasToken} onChange={(v) => set('jira', { ...f.jira, token: v })} />
                  </Field>
                </div>
              </Section>
              <Section title="Repository" description="Generated tests are committed to a branch here, and fixes are offered as pull requests. Nothing is ever merged without review.">
                <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,0.6fr)_minmax(0,1fr)] gap-4">
                  <Field label="Test repository" htmlFor={`${id}-repo`} error={err('repoUrl')} optional>
                    <input id={`${id}-repo`} className={inputCls(!!err('repoUrl'))} value={f.repo.url} onChange={(e) => set('repo', { ...f.repo, url: e.target.value })} placeholder="https://github.com/your-org/app-e2e" />
                  </Field>
                  <Field label="Base branch" htmlFor={`${id}-branch`} optional>
                    <input id={`${id}-branch`} className={inputCls(false)} value={f.repo.branch} onChange={(e) => set('repo', { ...f.repo, branch: e.target.value })} placeholder="main" />
                  </Field>
                  <Field label="Access token" htmlFor={`${id}-rtoken`} optional>
                    <SecretInput id={`${id}-rtoken`} label="repository token" value={f.repo.token} isSet={f.repo.hasToken} onChange={(v) => set('repo', { ...f.repo, token: v })} />
                  </Field>
                </div>
                <Field label="Application source repository" htmlFor={`${id}-src`} error={err('sourceUrl')} hint="With the source code, the coding agent can propose fixes for confirmed defects, linked to the Jira ticket." optional>
                  <input id={`${id}-src`} className={inputCls(!!err('sourceUrl'))} value={f.repo.sourceUrl} onChange={(e) => set('repo', { ...f.repo, sourceUrl: e.target.value })} placeholder="https://github.com/your-org/app" />
                </Field>
              </Section>
              <Section title="Application logs" description="The Analyst reads server logs through a connector and matches them to failing requests by correlation ID or time window.">
                <Segmented
                  name={`${id}-logs`}
                  label="Log connector"
                  value={f.logs.connector}
                  onChange={(v) => set('logs', { ...f.logs, connector: v })}
                  options={[
                    { value: 'none', label: 'None' },
                    { value: 'app_insights', label: 'Application Insights' },
                    { value: 'elk', label: 'ELK' },
                    { value: 'files', label: 'Log files' },
                  ]}
                />
                {f.logs.connector !== 'none' && (
                  <div className="grid grid-cols-2 gap-4">
                    <Field label={f.logs.connector === 'files' ? 'Log path or URL' : f.logs.connector === 'elk' ? 'Elasticsearch URL' : 'Application Insights resource'} htmlFor={`${id}-lend`}>
                      <input id={`${id}-lend`} className={inputCls(false)} value={f.logs.endpoint} onChange={(e) => set('logs', { ...f.logs, endpoint: e.target.value })} />
                    </Field>
                    {f.logs.connector !== 'files' && (
                      <Field label="API key" htmlFor={`${id}-lkey`} optional>
                        <SecretInput id={`${id}-lkey`} label="log API key" value={f.logs.key} isSet={f.logs.hasKey} onChange={(v) => set('logs', { ...f.logs, key: v })} />
                      </Field>
                    )}
                  </div>
                )}
              </Section>
            </>
          )}

          {step === 5 && (
            <Section title="Checkpoints" description="When approval mode is on (Autopilot off), the agent pauses here and shows you what it wants to do. Reject with a comment and it uses the comment next time.">
              <div className="grid grid-cols-2 gap-3" data-testid="checkpoint-settings">
                <CheckRow checked={f.checkpoints.scenarios} onChange={(v) => set('checkpoints', { ...f.checkpoints, scenarios: v })} title="Scenarios" description="Review, edit, approve or reject scenarios. Only approved ones get tests." />
                <CheckRow checked={f.checkpoints.scripts} onChange={(v) => set('checkpoints', { ...f.checkpoints, scripts: v })} title="Scripts" description="Look over the generated tests before they run." />
                <CheckRow
                  checked={f.checkpoints.tickets}
                  onChange={(v) => set('checkpoints', { ...f.checkpoints, tickets: v })}
                  testId="checkpoint-tickets"
                  title="Jira tickets (auto-creation off)"
                  description="Drafts wait for your approval before going to Jira. Turn off to create tickets automatically."
                />
                <CheckRow checked={f.checkpoints.fixes} onChange={(v) => set('checkpoints', { ...f.checkpoints, fixes: v })} title="Fixes" description="Approve before the Healer opens a pull request. Fixes are never merged automatically." />
              </div>
            </Section>
          )}

          {step === 6 && (
            <Section title="Review and save" description="Saving checks the URL and every login first. If anything fails, nothing is saved.">
              <div className="rounded-[12px] border border-line px-5" data-testid="project-review">
                <ReviewRow label="Application" onEdit={() => go(0)}>
                  <p className="font-semibold">{f.name || '—'}</p>
                  <p className="font-mono text-muted">{f.appUrl || '—'}</p>
                  <p className="text-[0.85rem] text-dim">{f.environment === 'staging' ? 'Staging' : 'Test'} environment</p>
                </ReviewRow>
                <ReviewRow label="Test logins" onEdit={() => go(1)}>
                  <ul>
                    {f.users.map((u, i) => (
                      <li key={i}>
                        <span className="font-medium">{u.role || `User ${i + 1}`}</span> · <span className="font-mono">{u.username}</span> · password {u.password || u.hasPassword ? 'set' : <span className="text-v-backend">missing</span>}
                      </li>
                    ))}
                  </ul>
                </ReviewRow>
                <ReviewRow label="Requirements" onEdit={() => go(2)}>
                  {[...keptReqs.map((r) => r.name), ...f.files.map((x) => x.name), ...f.links].join(' · ') || '—'}
                  <p className="text-[0.85rem] text-dim">
                    OpenAPI: {f.openApiFile[0]?.name ?? (f.openApiUrl || (f.keepOpenApi ? existing?.openApi?.name : undefined) || 'none, API tests use recorded traffic')}
                  </p>
                </ReviewRow>
                <ReviewRow label="Scope" onEdit={() => go(3)}>
                  <p>Paths: {f.allowedPaths.length ? <span className="font-mono">{f.allowedPaths.join(' ')}</span> : 'whole app'}</p>
                  <p>Never: {f.blockedActions.length ? f.blockedActions.join(', ') : '—'}</p>
                  <p className="text-[0.85rem] text-dim">
                    {f.timeLimitMin} min exploration limit · {f.retries} {f.retries === 1 ? 'retry' : 'retries'}
                  </p>
                </ReviewRow>
                <ReviewRow label="Integrations" onEdit={() => go(4)}>
                  <p>Jira: {f.jira.site ? `${f.jira.site} · ${f.jira.projectKey || 'no key'}` : 'not set'}</p>
                  <p>Repository: {f.repo.url || 'not set'}</p>
                  <p>Logs: {{ none: 'none', app_insights: 'Application Insights', elk: 'ELK', files: 'log files' }[f.logs.connector]}</p>
                </ReviewRow>
                <ReviewRow label="Checkpoints" onEdit={() => go(5)}>
                  {(Object.keys(f.checkpoints) as CheckpointKind[]).filter((k) => f.checkpoints[k]).join(', ') || 'none (fully automatic)'}
                </ReviewRow>
              </div>
              {checkError && <p className="text-[0.85rem] text-v-backend" role="alert">{checkError}</p>}
              {check && <CheckResults check={check} />}
              {check && !check.ok && (
                <p className="text-[0.9rem] font-medium text-v-backend" role="alert">
                  Nothing was saved. Fix what failed above, then save again.
                </p>
              )}
            </Section>
          )}
        </div>

        <div className="flex items-center gap-3 border-t border-line px-6 py-4">
          <Button variant="ghost" onClick={() => go(step - 1)} disabled={step === 0}>
            <ArrowLeft /> Back
          </Button>
          <span className="flex-1" />
          {step < STEPS.length - 1 ? (
            <Button variant="primary" onClick={() => go(step + 1)} data-testid="next-step">
              Next: {STEPS[step + 1]} <ArrowRight />
            </Button>
          ) : live ? (
            <DisabledHint reason={liveReason}>
              <Button variant="primary" disabled>
                {existing ? 'Save changes' : 'Create project'}
              </Button>
            </DisabledHint>
          ) : (
            <Button variant="primary" onClick={save} loading={pending || checking} data-testid="save-project">
              {checking ? 'Checking connection…' : existing ? 'Save changes' : 'Create project'}
            </Button>
          )}
        </div>
      </Panel>
    </div>
  )
}

function KeyNote() {
  return (
    <>
      <KeyRound className="mt-0.5 size-4.5 shrink-0 text-dim" aria-hidden />
      <span>
        Passwords are sent once when you save, then cleared from this page. This browser never stores them, and they are never shown again.
      </span>
    </>
  )
}
