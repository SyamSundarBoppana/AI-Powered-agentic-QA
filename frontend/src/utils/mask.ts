/**
 * Masks sensitive values before they are rendered in evidence viewers
 * (console logs, network entries, API responses, error messages).
 * This is a display-time safeguard; the backend should also redact evidence.
 */
const RULES: { pattern: RegExp; replace: string | ((...m: string[]) => string) }[] = [
  // Authorization headers / bearer tokens
  { pattern: /\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{6,}/gi, replace: '$1 ••••••' },
  // JWTs
  { pattern: /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, replace: '••••••(jwt)' },
  // key=value / "key": "value" for secret-like keys
  {
    pattern:
      /(["']?)(password|passwd|pwd|secret|token|access_token|refresh_token|api[_-]?key|authorization|session|cookie|set-cookie|otp|ssn)\1(\s*[:=]\s*)(["']?)([^"'&\s,}]+)\4/gi,
    replace: (_m, q, key, sep, vq) => `${q}${key}${q}${sep}${vq}••••••${vq}`,
  },
  // Student / person names in JSON or key=value form (e.g. "studentName": "Aarav Mehta")
  {
    pattern: /(["']?)((?:student|first|last|full|guardian|parent|middle)_?name)\1(\s*[:=]\s*)(["'])([^"']+)\4/gi,
    replace: (_m, q, key, sep, vq, value) => `${q}${key}${q}${sep}${vq}${maskName(value)}${vq}`,
  },
  // Emails
  {
    pattern: /\b([A-Za-z0-9._%+-])[A-Za-z0-9._%+-]*@([A-Za-z0-9.-]+\.[A-Za-z]{2,})\b/g,
    replace: (_m, first, domain) => `${first}•••@${domain}`,
  },
  // Card-like numbers (13-19 digits, optional separators)
  { pattern: /\b(?:\d[ -]?){12,18}\d\b/g, replace: '•••• •••• •••• ••••' },
  // Phone numbers (simple international/local forms); the "-" guards keep digit-heavy correlation ids readable
  { pattern: /(?<![\w.-])\+?\d{1,3}[ -]?\(?\d{2,4}\)?[ -]?\d{3,4}[ -]?\d{3,4}(?![\w.-])/g, replace: '•••-•••-••••' },
]

/** "Aarav Mehta" → "A•••• M••••" */
export function maskName(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => `${w[0]}••••`)
    .join(' ')
}

const NAME_COLUMN = /^(student|first|last|full|guardian|parent|middle)?_?name$/i

/** Masks name columns in CSV text (header row decides which columns), then other sensitive values. */
export function maskCsv(csv: string): string {
  const lines = csv.split('\n')
  const header = lines[0]?.split(',') ?? []
  const nameCols = header.map((h, i) => (NAME_COLUMN.test(h.trim()) ? i : -1)).filter((i) => i >= 0)
  if (!nameCols.length) return maskSensitive(csv)
  return [
    lines[0],
    ...lines.slice(1).map((line) =>
      line
        .split(',')
        .map((cell, i) => (nameCols.includes(i) && cell.trim() ? maskName(cell.trim()) : cell))
        .join(','),
    ),
  ]
    .map((l, i) => (i === 0 ? l : maskSensitive(l)))
    .join('\n')
}

export function maskSensitive(input: string | null | undefined): string {
  if (!input) return ''
  let out = input
  for (const rule of RULES) {
    out = out.replace(rule.pattern, rule.replace as never)
  }
  return out
}

/** Masks secret-like query parameters in a URL while keeping it readable. */
export function maskUrl(url: string): string {
  return maskSensitive(url)
}
