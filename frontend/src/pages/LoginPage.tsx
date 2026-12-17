import { useState, type FormEvent } from 'react'
import { useDemoMode } from '@/app/demo-mode'
import { Button } from '@/components/Button'
import { Field, inputCls } from '@/components/Field'
import { Panel } from '@/components/Panel'
import { Logo } from '@/layout/Logo'
import { toApiError } from '@/services/api'
import { login, type PortalUser } from '@/services/auth.service'

export default function LoginPage({ unreachable, onSignedIn }: { unreachable?: unknown; onSignedIn: (u: PortalUser) => void }) {
  const { setDemo } = useDemoMode()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string>()
  const [pending, setPending] = useState(false)
  const message = error ?? (unreachable ? toApiError(unreachable).message : undefined)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setPending(true)
    setError(undefined)
    try {
      onSignedIn(await login(email.trim(), password))
    } catch (err) {
      setPassword('')
      setError(toApiError(err).message)
      setPending(false)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-6">
      <Panel className="w-full max-w-md p-8">
        <Logo />
        <h1 className="mt-8 text-[1.6rem] font-semibold">Sign in</h1>
        <p className="mt-1 text-[0.92rem] text-muted">Use the portal account to see projects and runs.</p>
        <form className="mt-6 space-y-4" onSubmit={(e) => void submit(e)} aria-label="Sign in">
          <Field label="Email" htmlFor="login-email">
            <input id="login-email" type="email" autoComplete="username" required className={inputCls(false, false)} value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label="Password" htmlFor="login-password">
            <input id="login-password" type="password" autoComplete="current-password" required className={inputCls(false, false)} value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          {message && (
            <p role="alert" className="text-[0.88rem] text-v-backend">
              {message}
            </p>
          )}
          <Button type="submit" variant="primary" size="lg" className="w-full" loading={pending}>
            Sign in
          </Button>
        </form>
        <button type="button" className="mt-5 text-[0.88rem] text-muted underline underline-offset-2 hover:text-fg" onClick={() => setDemo(true)}>
          Look around in Demo mode instead
        </button>
      </Panel>
    </main>
  )
}
