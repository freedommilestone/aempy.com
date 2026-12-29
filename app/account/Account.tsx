'use client'

import { createClient, type User } from '@supabase/supabase-js'
import { useEffect, useState, type FormEvent } from 'react'
import AccountHub from './AccountHub'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
const auth = typeof window !== 'undefined' && url && key
  ? createClient(url, key, { auth: { flowType: 'pkce', detectSessionInUrl: false } }).auth
  : null

const titles = {
  login: 'Sign in',
  signup: 'Create account',
  forgot: 'Reset password',
  change: 'Set new password',
  profile: 'Your account'
}
type Mode = keyof typeof titles
let exchange: ReturnType<NonNullable<typeof auth>['exchangeCodeForSession']> | undefined

export default function Account() {
  const [sponsoring, setSponsoring] = useState(false)
  const [mode, setMode] = useState<Mode>('login')
  const [user, setUser] = useState<User | null>(null)
  const [busy, setBusy] = useState(true)
  const [message, setMessage] = useState('')
  const [email, setEmail] = useState('')

  useEffect(() => {
    if (mode !== 'profile' || !user) return
    const path = new URLSearchParams(location.search).get('returnTo')
    if (path?.startsWith('/') && !path.startsWith('//')) {
      const target = new URL(path, location.origin)
      if (target.origin === location.origin && target.pathname !== '/account') location.replace(target.href)
    }
  }, [mode, user])

  function go(next: Mode, text = '') {
    setMode(next)
    setMessage(text)
  }

  useEffect(() => {
    if (!auth) {
      setMessage('Account setup is still in progress.')
      setBusy(false)
      return
    }
    const client = auth
    const params = new URLSearchParams(location.search)
    setSponsoring(params.get('next') === 'sponsor')
    const { data } = client.onAuthStateChange((event, session) => {
      setUser(session?.user ?? null)
      if (event === 'SIGNED_OUT') go('login')
      if (event === 'SIGNED_IN') setMode(old => old === 'change' ? old : 'profile')
      try {
        if (session) localStorage.setItem('aempy-member', '1')
        else localStorage.removeItem('aempy-member')
      } catch {}
    })
    async function start() {
      const code = params.get('code')
      if (code || params.has('error')) {
        if (!code) throw new Error()
        exchange ??= client.exchangeCodeForSession(code)
        const { error } = await exchange
        if (error) throw error
      }
      const { data: { user } } = await client.getUser()
      if (user) go(params.has('reset') ? 'change' : 'profile')
      else go(params.has('signup') ? 'signup' : 'login')
    }
    start().catch(() => go('login','This link could not be verified. Open it in the browser where you requested it or request a new link.'))
      .finally(() => {
        if (params.has('code') || params.has('error')) {
          const clean=new URL(location.href); for(const flag of ['code','error','error_code','error_description']) clean.searchParams.delete(flag); history.replaceState(null,'',clean.pathname+clean.search)
        }
        setBusy(false)
      })
    return () => data.subscription.unsubscribe()
  }, [])

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!auth || busy) return
    const password = String(new FormData(e.currentTarget).get('password') ?? '')
    const redirect = location.origin + '/account'
    const credentials = { email: email.trim(), password }
    setBusy(true)
    setMessage('')
    try {
      if (mode === 'profile') {
        const { error } = await auth.signOut({ scope: 'local' })
        if (error) throw error
        setEmail('')
        go('login','Signed out on this device.')
      } else if (mode === 'forgot') {
        const { error } = await auth.resetPasswordForEmail(credentials.email, { redirectTo: redirect + '?reset=1' })
        if (error) throw error
        go('login','If an account exists, open the reset email in this browser.')
      } else if (mode === 'change') {
        const { error } = await auth.updateUser({ password })
        if (error) throw error
        go('profile','Password updated.')
      } else if (mode === 'signup') {
        const { data, error } = await auth.signUp({ ...credentials, options: { emailRedirectTo: redirect + location.search } })
        if (error) throw error
        if (data.session) go('profile')
        else go('login','Check your email for a confirmation link. Open it in this browser, then sign in.')
      } else {
        const { error } = await auth.signInWithPassword(credentials)
        if (error) throw error
        go('profile')
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Please try again.')
    } finally {
      setBusy(false)
    }
  }

  async function signOut() {
    if (!auth) return
    setBusy(true)
    try {
      const { error }=await auth.signOut({scope:'local'})
      if(error)throw error
      setUser(null);setEmail('');go('login','Signed out on this device.')
    } catch(error) {
      go('profile',error instanceof Error?error.message:'Could not sign out.')
    } finally {setBusy(false)}
  }

  if(mode==='profile'&&user&&!busy) return <>
    {message&&<p role="status">{message}</p>}
    <AccountHub key={user.id} user={user} getToken={async()=>((await auth?.getSession())?.data.session?.access_token??null)} onSignOut={signOut} onPassword={()=>go('change')} sponsoring={sponsoring}/>
  </>

  return <form key={mode} onSubmit={submit} method="post">
    <h1>{titles[mode]}</h1>
    {mode === 'profile' ? <><p>{user?.email}</p><a href="/games/sponsor">{sponsoring ? "Continue to your ad →" : "Manage game ads →"}</a><details><summary>Channel management</summary><p>Share this account ID with Aempy Studio to request channel access.</p><code style={{overflowWrap:"anywhere"}}>{user?.id}</code></details></> : <>
      {mode !== 'change' && <label>Email address<input type="email" name="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></label>}
      {mode !== 'forgot' && <label>Password<input type="password" name="password" required minLength={mode === 'login' ? 1 : 8} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} placeholder={mode === 'login' ? '' : 'At least 8 characters'} /></label>}
    </>}
    {message && <p role="status">{message}</p>}
    <button disabled={busy} type="submit">{mode === 'profile' ? 'Sign out' : mode === 'forgot' ? 'Send reset link' : titles[mode]}</button>
    {mode === 'login' && <button disabled={busy} type="button" onClick={() => go('forgot')}>Forgot password?</button>}
    <button disabled={busy} type="button" onClick={() => go(mode === 'profile' ? 'change' : mode === 'change' ? 'profile' : mode === 'login' ? 'signup' : 'login')}>
      {mode === 'profile' ? 'Change password' : mode === 'change' ? 'Cancel' : mode === 'login' ? 'New to Aempy? Sign up' : 'Back to sign in'}
    </button>
  </form>
}
