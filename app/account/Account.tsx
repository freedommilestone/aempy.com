'use client'

import { createClient, type User } from '@supabase/supabase-js'
import { useEffect, useState, type FormEvent } from 'react'
import AccountHub from './AccountHub'
import {parseIdentity,validDisplayName,type PublicIdentity} from '../../lib/profile'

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
  const [username,setUsername]=useState('')
  const [displayName,setDisplayName]=useState('')
  const [record,setRecord]=useState<{userId:string;profile:PublicIdentity|null}|null>(null)
  const [profileError,setProfileError]=useState('')
  const [profileAttempt,retryProfile]=useState(0)
  const activeProfile=record?.userId===user?.id?record?.profile:undefined

  async function profileRequest(action?:'claim'|'display',fields?:Record<string,string>,signal?:AbortSignal) {
    const token=(await auth?.getSession())?.data.session?.access_token
    if(!token)throw Error('Sign in again to manage your profile.')
    const response=await fetch('/profiles',{method:action?'POST':'GET',headers:{Authorization:'Bearer '+token,...(action?{'Content-Type':'application/json'}:{})},body:action?JSON.stringify({action,...fields}):undefined,signal,cache:'no-store'})
    const data=await response.json()
    if(!response.ok)throw Error(data.error||'Could not load your profile.')
    return data.profile?parseIdentity(data.profile):null
  }

  useEffect(()=>{
    if(mode!=='profile'||!user||busy||record?.userId===user.id)return
    const controller=new AbortController()
    setProfileError('')
    profileRequest(undefined,undefined,controller.signal).then(profile=>{
      if(!controller.signal.aborted)setRecord({userId:user.id,profile})
    }).catch(error=>{if(!controller.signal.aborted)setProfileError(error.message||'Profile service temporarily unavailable.')})
    return()=>controller.abort()
  },[mode,user?.id,busy,profileAttempt,record?.userId])


  useEffect(() => {
    if (mode !== 'profile' || !user || !activeProfile || busy) return
    const path = new URLSearchParams(location.search).get('returnTo')
    if (path?.startsWith('/') && !path.startsWith('//')) {
      const target = new URL(path, location.origin)
      if (target.origin === location.origin && target.pathname !== '/account') location.replace(target.href)
    }
  }, [mode, user, activeProfile, busy])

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
      if (event === 'SIGNED_OUT') { setRecord(null);go('login') }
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
        const identity=parseIdentity({username,displayName})
        if(!identity)throw Error('Choose a valid username (3–20 letters, numbers or underscores) and display name (1–40 characters).')
        const { data, error } = await auth.signUp({ ...credentials, options: { emailRedirectTo: redirect + location.search,data:{aempy_username:identity.username,aempy_display_name:identity.displayName} } })
        if (error) throw Error(/database error saving new user/i.test(error.message)?'Could not register with that username. It may be taken; choose another and try again.':error.message)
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
      setUser(null);setRecord(null);setEmail('');go('login','Signed out on this device.')
    } catch(error) {
      go('profile',error instanceof Error?error.message:'Could not sign out.')
    } finally {setBusy(false)}
  }

  async function claimProfile(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if(!user||busy)return
    const value=parseIdentity({username,displayName})
    if(!value){setProfileError('Choose a valid username and display name.');return}
    setBusy(true);setProfileError('')
    try{
      const profile=await profileRequest('claim',value)
      if(!profile)throw Error('Profile was not saved. Try again.')
      setRecord({userId:user.id,profile})
      setMessage('')
    }catch(error){setProfileError(error instanceof Error?error.message:'Could not save your profile.')}
    finally{setBusy(false)}
  }

  async function updateDisplayName(value:string) {
    if(!user||!validDisplayName(value))throw Error('Enter a display name of 1–40 characters.')
    const profile=await profileRequest('display',{displayName:value})
    if(!profile)throw Error('Profile was not saved.')
    setRecord({userId:user.id,profile})
  }

  const identityFields=<>
    <label>Display name<input name="displayName" autoComplete="nickname" required maxLength={40} placeholder="e.g. Game Explorer" value={displayName} onChange={e=>setDisplayName(e.target.value)}/></label>
    <label>Username<div className="handleField"><span>@</span><input name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} required minLength={3} maxLength={20} pattern="[A-Za-z0-9_]{3,20}" placeholder="game_explorer" value={username} onChange={e=>setUsername(e.target.value)}/></div></label>
    <p className="identityHint">Choose a unique username using 3–20 letters, numbers or underscores. Your display name and @username are public on comments; your email is private.</p>
  </>

  if(mode==='profile'&&user) {
    if(activeProfile) return <>
      {message&&<p role="status">{message}</p>}
      <AccountHub key={user.id} user={user} identity={activeProfile} onDisplayName={updateDisplayName} getToken={async()=>((await auth?.getSession())?.data.session?.access_token??null)} onSignOut={signOut} onPassword={()=>go('change')} sponsoring={sponsoring}/>
    </>
    if(activeProfile===null) return <form onSubmit={claimProfile} method="post"><h1>Complete your profile</h1><p>Choose the identity you'll use in Aempy's community.</p>{identityFields}{profileError&&<p role="alert">{profileError}</p>}<button disabled={busy} type="submit">Save profile</button><button disabled={busy} type="button" onClick={signOut}>Sign out</button></form>
    return <form onSubmit={e=>e.preventDefault()}><h1>Your account</h1><p role="status">{profileError||'Loading your Aempy profile…'}</p>{profileError&&<button type="button" onClick={()=>retryProfile(n=>n+1)}>Try again</button>}<button type="button" onClick={signOut}>Sign out</button></form>
  }

  return <form key={mode} onSubmit={submit} method="post">
    <h1>{titles[mode]}</h1>
    <>
      {mode === 'signup' && identityFields}
      {mode !== 'change' && <label>Email address<input type="email" name="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></label>}
      {mode !== 'forgot' && <label>Password<input type="password" name="password" required minLength={mode === 'login' ? 1 : 8} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} placeholder={mode === 'login' ? '' : 'At least 8 characters'} /></label>}
    </>
    {message && <p role="status">{message}</p>}
    <button disabled={busy} type="submit">{mode === 'profile' ? 'Sign out' : mode === 'forgot' ? 'Send reset link' : titles[mode]}</button>
    {mode === 'login' && <button disabled={busy} type="button" onClick={() => go('forgot')}>Forgot password?</button>}
    <button disabled={busy} type="button" onClick={() => go(mode === 'profile' ? 'change' : mode === 'change' ? 'profile' : mode === 'login' ? 'signup' : 'login')}>
      {mode === 'profile' ? 'Change password' : mode === 'change' ? 'Cancel' : mode === 'login' ? 'New to Aempy? Sign up' : 'Back to sign in'}
    </button>
  </form>
}
