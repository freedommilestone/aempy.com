'use client'

import { createClient, isAuthSessionMissingError, type AuthError, type User } from '@supabase/supabase-js'
import { useEffect, useState, type FormEvent } from 'react'
import AccountHub, {AccountLoading} from './AccountHub'
import ConnectionsScreen,{ConnectionsLoading,type ConnectionView} from './ConnectionsScreen'
import Onboarding from './Onboarding'
import type {Preferences} from '../../lib/preferences'
import {ageAt,type Audience} from '../../lib/age'
import {genderOptions,validGender,type Gender} from '../../lib/gender'
import {memberStorageKey} from '../../lib/member-session-config'
import {newPasswordMinimum,newPasswordError} from '../../lib/password-policy'
import {parseIdentity,type ProfileDetails} from '../../lib/profile'
import {accountViewFromSearch,defaultAccountView,type AccountView} from '../../lib/account-view'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
const auth = typeof window !== 'undefined' && url && key
  ? createClient(url, key, { auth: { storageKey: memberStorageKey, flowType: 'pkce', detectSessionInUrl: false, persistSession: true, autoRefreshToken: true } }).auth
  : null

const titles = {
  login: 'Sign in',
  signup: 'Create account',
  forgot: 'Reset password',
  change: 'Set new password',
  profile: 'Your account'
}
type Mode = keyof typeof titles
let exchange: {code:string;promise:ReturnType<NonNullable<typeof auth>['exchangeCodeForSession']>} | undefined

export default function Account({followingPage=false,connectionView='following',initialView=defaultAccountView}:{followingPage?:boolean;connectionView?:ConnectionView;initialView?:AccountView}) {
  const [view,setView]=useState<AccountView>(initialView)
  useEffect(()=>{
    if(followingPage)return
    const sync=()=>{const next=accountViewFromSearch(location.search);setView(old=>old.tab===next.tab&&old.library===next.library&&old.profileSection===next.profileSection&&old.add===next.add?old:next)}
    sync();window.addEventListener('popstate',sync)
    return()=>window.removeEventListener('popstate',sync)
  },[followingPage,initialView.tab,initialView.library,initialView.profileSection,initialView.add])
  const [sponsoring, setSponsoring] = useState(false)
  const [mode, setMode] = useState<Mode>('login')
  const [passwordRecovery,setPasswordRecovery]=useState(false)
  const [user, setUser] = useState<User | null>(null)
  const [busy, setBusy] = useState(true)
  const [boot,setBoot]=useState<'checking'|'ready'|'unavailable'>('checking')
  const [sessionAttempt,retrySession]=useState(0)
  const [message, setMessage] = useState('')
  const [birthDate,setBirthDate]=useState('')
  const [gender,setGender]=useState<Gender|''>('')
  const [ageScreen,setAgeScreen]=useState<'entry'|'passed'|'ineligible'>('entry')
  const [ageRecord,setAgeRecord]=useState<{userId:string;status:'required'|'teen'|'adult'|'ineligible'}|null>(null)
  const [ageError,setAgeError]=useState('')
  const activeAge=ageRecord?.userId===user?.id?ageRecord?.status:undefined
  const [email, setEmail] = useState('')
  const [username,setUsername]=useState('')
  const [displayName,setDisplayName]=useState('')
  const [record,setRecord]=useState<{userId:string;profile:ProfileDetails|null}|null>(null)
  const [profileError,setProfileError]=useState('')
  const [profileAttempt,retryProfile]=useState(0)
  const activeProfile=record?.userId===user?.id?record?.profile:undefined
  const [preferenceRecord,setPreferenceRecord]=useState<{userId:string;value:Preferences}|null>(null)
  const [editingInterests,setEditingInterests]=useState(false)
  const [signupJourney,setSignupJourney]=useState(false)
  const activePreferences=preferenceRecord?.userId===user?.id?preferenceRecord?.value:undefined
  const getToken=async()=>((await auth?.getSession())?.data.session?.access_token??null)
  async function preferenceRequest(token:string,signal?:AbortSignal):Promise<Preferences>{
    const r=await fetch('/preferences?status=1',{headers:{Authorization:'Bearer '+token},cache:'no-store',signal})
    if(!r.ok)throw Error('Preferences unavailable.')
    const data=await r.json()
    const value=data.preferences
    if(!value||!Array.isArray(value.topics)||!Array.isArray(value.games)||typeof value.completed!=='boolean')throw Error('Preferences unavailable.')
    return value
  }
  // Every endpoint verifies the same bearer independently. Start them together
  // instead of waiting for one network round trip before launching the next.
  function accountSnapshot(token:string,signal:AbortSignal){
    return Promise.allSettled([ageRequest(undefined,signal,token),profileRequest(undefined,undefined,signal,token),preferenceRequest(token,signal)] as const)
  }
  function applySnapshot(userId:string,results:Awaited<ReturnType<typeof accountSnapshot>>){
    const [age,profile,preferences]=results
    if(age.status==='fulfilled')setAgeRecord({userId,status:age.value})
    if(age.status==='fulfilled'&&['adult','teen'].includes(age.value)){
      if(profile.status==='fulfilled')setRecord({userId,profile:profile.value})
      if(profile.status==='fulfilled'&&profile.value&&preferences.status==='fulfilled')setPreferenceRecord({userId,value:preferences.value})
    }
  }
  useEffect(()=>{
    if(mode!=='profile'||!user||!activeProfile||!['teen','adult'].includes(activeAge||'')||busy||preferenceRecord?.userId===user.id)return
    const controller=new AbortController()
    async function load(){
      const token=await getToken()
      if(!token)throw Error()
      const value=await preferenceRequest(token,controller.signal)
      if(!controller.signal.aborted)setPreferenceRecord({userId:user!.id,value})
    }
    load().catch(()=>{if(!controller.signal.aborted)setPreferenceRecord({userId:user.id,value:{topics:[],games:[],completed:true}})})
    return()=>controller.abort()
  },[mode,user?.id,activeProfile,activeAge,busy,preferenceRecord?.userId])

  function finishInterests(value:Preferences){
    if(!user)return
    setPreferenceRecord({userId:user.id,value})
    setSignupJourney(false)
    const clean=new URL(location.href)
    if(clean.searchParams.has('onboarding')){clean.searchParams.delete('onboarding');history.replaceState(null,'',clean.pathname+clean.search+clean.hash)}
    if(editingInterests){setEditingInterests(false);history.replaceState(null,'','/account?settings=1');setView({tab:'settings',library:'liked'});return}
    const dest=new URLSearchParams(location.search).get('returnTo')
    if(!dest&&!followingPage&&view.tab!=='profile'){location.replace('/');return}
  }

  async function ageRequest(date?:string,signal?:AbortSignal,bearer?:string){
    const token=bearer??(await auth?.getSession())?.data.session?.access_token
    if(!token)throw Error('Sign in again.')
    const r=await fetch('/age',{method:date?'POST':'GET',headers:{Authorization:'Bearer '+token,...(date?{'Content-Type':'application/json'}:{})},body:date?JSON.stringify({birthDate:date}):undefined,signal,cache:'no-store'})
    const data=await r.json()
    if(data.ineligible||data.status==='ineligible')return 'ineligible'
    if(!r.ok)throw Error(data.error||'Age check unavailable.')
    if(!['required','teen','adult'].includes(data.status))throw Error('Age check unavailable.')
    return data.status as 'required'|'teen'|'adult'
  }

  useEffect(()=>{
    if(mode!=='profile'||!user||busy||ageRecord?.userId===user.id)return
    const controller=new AbortController()
    setAgeError('')
    ageRequest(undefined,controller.signal).then(status=>{if(!controller.signal.aborted)setAgeRecord({userId:user.id,status})}).catch(error=>{if(!controller.signal.aborted)setAgeError(error.message)})
    return ()=>controller.abort()
  },[mode,user?.id,busy,ageRecord?.userId,profileAttempt])

  async function completeAge(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    if(!user||busy)return
    if(ageAt(birthDate)===null){setAgeError('Enter your valid date of birth.');return}
    setBusy(true);setAgeError('')
    try{const status=await ageRequest(birthDate);setAgeRecord({userId:user.id,status});setBirthDate('')}
    catch(error){setAgeError(error instanceof Error?error.message:'Age check unavailable.')}
    finally{setBusy(false)}
  }
  function screenSignup(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    const age=ageAt(birthDate)
    if(age===null){setAgeError('Enter your valid date of birth.');return}
    setAgeError('')
    if(age<13){setBirthDate('');setAgeScreen('ineligible');return}
    setAgeScreen('passed')
  }

  async function profileRequest(action?:'claim'|'display'|'edit',fields?:Record<string,string|null>,signal?:AbortSignal,bearer?:string) {
    const token=bearer??(await auth?.getSession())?.data.session?.access_token
    if(!token)throw Error('Sign in again to manage your profile.')
    const response=await fetch('/profiles',{method:action?'POST':'GET',headers:{Authorization:'Bearer '+token,...(action?{'Content-Type':'application/json'}:{})},body:action?JSON.stringify({action,...fields}):undefined,signal,cache:'no-store'})
    const data=await response.json()
    if(!response.ok)throw Error(data.error||'Could not load your profile.')
    return data.profile&&parseIdentity(data.profile)?data.profile as ProfileDetails:null
  }

  useEffect(()=>{
    if(mode!=='profile'||!user||busy||!['teen','adult'].includes(activeAge||'')||record?.userId===user.id)return
    const controller=new AbortController()
    setProfileError('')
    profileRequest(undefined,undefined,controller.signal).then(profile=>{
      if(!controller.signal.aborted)setRecord({userId:user.id,profile})
    }).catch(error=>{if(!controller.signal.aborted)setProfileError(error.message||'Profile service temporarily unavailable.')})
    return()=>controller.abort()
  },[mode,user?.id,busy,profileAttempt,record?.userId,activeAge])


  useEffect(() => {
    if (mode !== 'profile' || !user || !activeProfile || busy || (signupJourney&&!activePreferences?.completed) || editingInterests || !['teen','adult'].includes(activeAge||'')) return
    const path = new URLSearchParams(location.search).get('returnTo')
    if (path?.startsWith('/') && !path.startsWith('//')) {
      const target = new URL(path, location.origin)
      if (target.origin === location.origin && target.pathname !== '/account') location.replace(target.href)
    }
  }, [mode, user, activeProfile, busy,activeAge,activePreferences?.completed,editingInterests,signupJourney])

  function go(next: Mode, text = '') {
    setMode(next)
    if(next!=='change')setPasswordRecovery(false)
    setMessage(text)
    if(next==='signup'&&ageScreen!=='ineligible'){setAgeScreen('entry');setBirthDate('');setAgeError('')}
    if(next!=='signup'||ageScreen!=='passed')setGender('')
  }

  // Restore the existing browser session before showing any account form.
  // A slow or temporarily unavailable Auth service is not a sign-out.
  useEffect(() => {
    setBoot('checking');setBusy(true)
    if (!auth) {
      setMessage('Account setup is still in progress.')
      setBoot('ready');setBusy(false)
      return
    }
    const client = auth
    const params = new URLSearchParams(location.search)
    setSponsoring(params.get('next') === 'sponsor');setEditingInterests(params.get('interests')==='1');setSignupJourney(params.get('onboarding')==='1')
    let cancelled=false,checking=true
    let snapshotController:AbortController|undefined
    function remember(signedIn:boolean){
      try{if(signedIn)localStorage.setItem('aempy-member','1');else localStorage.removeItem('aempy-member')}catch{}
    }
    function clearAccount(){
      setUser(null);setRecord(null);setAgeRecord(null);setPreferenceRecord(null);setSignupJourney(false)
      remember(false)
    }
    const { data } = client.onAuthStateChange((event, session) => {
      if(cancelled)return
      if(event==='SIGNED_OUT'){
        snapshotController?.abort();clearAccount();fetch('/age',{method:'DELETE',keepalive:true}).catch(()=>{})
        if(!checking)go('login')
        return
      }
      // INITIAL_SESSION and startup recovery may expose a cached user before
      // Auth verification. Only the result of getUser completes startup.
      if(checking||event==='INITIAL_SESSION')return
      if(session){
        setUser(session.user);remember(true)
        if(event==='TOKEN_REFRESHED')fetch('/age',{headers:{Authorization:'Bearer '+session.access_token},cache:'no-store'}).catch(()=>{})
        if(event==='SIGNED_IN')setMode(old=>old==='change'?old:'profile')
      }
    })
    function invalidSession(error:AuthError|null){
      return !!error&&(isAuthSessionMissingError(error)||['session_not_found','session_expired','refresh_token_not_found','refresh_token_already_used','user_not_found','user_banned','bad_jwt'].includes(error.code||'')||error.status===401)
    }
    function signedOut(text=''){
      if(cancelled)return
      clearAccount();go(params.has('signup')?'signup':'login',text);setBoot('ready')
    }
    async function start() {
      const code = params.get('code')
      let linkError=false,recoveryCallback=false
      if (code || params.has('error')) {
        try{
          if (!code) throw new Error()
          if(exchange?.code!==code)exchange={code,promise:client.exchangeCodeForSession(code)}
          const {error,data}=await exchange.promise
          if(error)throw error
          recoveryCallback=params.has('reset')&&('redirectType' in data)&&data.redirectType==='recovery'&&!!data.session
        }catch{linkError=true}
        // Keep the PKCE callback single-use, without reprocessing on retries.
        if(!cancelled){
          const clean=new URL(location.href);for(const flag of ['code','error','error_code','error_description'])clean.searchParams.delete(flag);history.replaceState(null,'',clean.pathname+clean.search)
        }
      }
      const {data:stored,error:sessionError}=await client.getSession()
      if(cancelled)return
      if(sessionError){
        if(invalidSession(sessionError)){signedOut('Your session ended. Please sign in again.');return}
        throw sessionError
      }
      if(!stored.session){signedOut(linkError?'This link could not be verified. Open it in the browser where you requested it or request a new link.':'');return}
      function snapshot(token:string){
        snapshotController?.abort()
        const controller=new AbortController();snapshotController=controller
        const timeout=setTimeout(()=>controller.abort(),8000)
        return accountSnapshot(token,controller.signal).finally(()=>clearTimeout(timeout))
      }
      let token=stored.session.access_token
      let pending=recoveryCallback?null:snapshot(token)
      let verified=await client.getUser(token)
      // Recover an expired/rejected access token once using the SDK's
      // refresh-token handling. Never bypass server-side identity checks.
      if(verified.error&&invalidSession(verified.error)&&!isAuthSessionMissingError(verified.error)){
        snapshotController?.abort()
        if(pending)await pending
        const refreshed=await client.refreshSession()
        if(refreshed.error){
          if(invalidSession(refreshed.error)){signedOut('Your session ended. Please sign in again.');return}
          throw refreshed.error
        }
        if(!refreshed.data.session){signedOut('Your session ended. Please sign in again.');return}
        token=refreshed.data.session.access_token
        pending=recoveryCallback?null:snapshot(token)
        verified=await client.getUser(token)
      }
      if(cancelled)return
      if(verified.error){
        if(invalidSession(verified.error)){signedOut('Your session ended. Please sign in again.');return}
        throw verified.error
      }
      if(!verified.data.user){signedOut();return}
      // Only commit data after Auth has verified this exact token and user.
      if(pending){
        const results=await pending
        if(cancelled)return
        const current=await client.getSession()
        if(cancelled)return
        if(current.error){
          if(invalidSession(current.error)){signedOut('Your session ended. Please sign in again.');return}
          throw current.error
        }
        if(!current.data.session){signedOut();return}
        if(current.data.session.user.id!==verified.data.user.id){retrySession(n=>n+1);return}
        applySnapshot(verified.data.user.id,results)
      }
      setUser(verified.data.user);remember(true)
      setPasswordRecovery(recoveryCallback)
      go(recoveryCallback?'change':'profile',linkError?'This link could not be verified. Your existing account is still signed in.':'')
      setBoot('ready')
    }
    start().catch(()=>{
      if(!cancelled){setBoot('unavailable');setMessage('We couldn’t check your session right now. Your saved sign-in has not been cleared.')}
    }).finally(()=>{
      snapshotController?.abort()
      checking=false
      if(!cancelled)setBusy(false)
    })
    return()=>{cancelled=true;snapshotController?.abort();data.subscription.unsubscribe()}
  }, [sessionAttempt])

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!auth || busy) return
    const formData=new FormData(e.currentTarget)
    const password = String(formData.get('password') ?? '')
    const redirect = location.origin + '/account'
    const credentials = { email: email.trim(), password }
    setBusy(true)
    setMessage('')
    try {
      if(mode==='signup'||mode==='change'){const invalid=newPasswordError(password);if(invalid)throw Error(invalid)}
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
        const current=String(formData.get('currentPassword')??'')
        if(!passwordRecovery&&!current)throw Error('Enter your current password.')
        // Account changes supply the current password to Auth for verification.
        // A genuine, successfully exchanged recovery flow has its own proof.
        const { error } = await auth.updateUser({password,...(!passwordRecovery?{current_password:current}:{})})
        if(error)throw error
        const clean=new URL(location.href);clean.searchParams.delete('reset');history.replaceState(null,'',clean.pathname+clean.search+clean.hash)
        go('profile','Password updated.')
      } else if (mode === 'signup') {
        if(ageScreen!=='passed'||(ageAt(birthDate)??-1)<13)throw Error('Complete the date of birth check.')
        const identity=parseIdentity({username,displayName})
        if(!identity)throw Error('Choose a valid username (3–20 letters, numbers or underscores) and optional display name (1–40 characters).')
        const confirmation=new URL(redirect)
        confirmation.search=followingPage?'?returnTo='+encodeURIComponent(connectionView==='followers'?'/followers':'/following'):location.search
        // Explicit first-signup journey, including the email confirmation
        // callback. Missing optional preferences alone never means signup.
        confirmation.searchParams.set('onboarding','1')
        const { data, error } = await auth.signUp({ ...credentials, options: { emailRedirectTo: confirmation.href,data:{aempy_username:identity.username,aempy_display_name:identity.displayName,aempy_birth_date:birthDate,...(validGender(gender)?{aempy_gender:gender}:{})} } })
        if (error) throw Error(/database error saving new user/i.test(error.message)?'Could not register with that username. It may be taken; choose another and try again.':error.message)
        setBirthDate('');setGender('')
        setSignupJourney(true)
        const clean=new URL(location.href);clean.searchParams.set('onboarding','1');history.replaceState(null,'',clean.pathname+clean.search+clean.hash)
        if (data.session) {
          setUser(data.user);go('profile')
          const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),8000)
          try{applySnapshot(data.session.user.id,await accountSnapshot(data.session.access_token,controller.signal))}finally{clearTimeout(timeout)}
        }
        else go('login','Check your email for a confirmation link. Open it in this browser, then sign in.')
      } else {
        const { data, error } = await auth.signInWithPassword(credentials)
        if (error) throw error
        setSignupJourney(new URLSearchParams(location.search).get('onboarding')==='1')
        setUser(data.user);go('profile')
        if(data.session){const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),8000);try{applySnapshot(data.session.user.id,await accountSnapshot(data.session.access_token,controller.signal))}finally{clearTimeout(timeout)}}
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
      await fetch('/age',{method:'DELETE',keepalive:true}).catch(()=>{})
      const clean=new URL(location.href);clean.searchParams.delete('onboarding');history.replaceState(null,'',clean.pathname+clean.search+clean.hash)
      setUser(null);setRecord(null);setAgeRecord(null);setPreferenceRecord(null);setSignupJourney(false);setEmail('');setBirthDate('');go('login','Signed out on this device.')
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
      try{localStorage.setItem('aempy-profile-revision',String(Date.now()))}catch{}
      setMessage('')
    }catch(error){setProfileError(error instanceof Error?error.message:'Could not save your profile.')}
    finally{setBusy(false)}
  }

  async function updateProfile(value:Record<string,string|null>) {
    if(!user)throw Error('Sign in first.')
    const profile=await profileRequest('edit',value)
    if(!profile)throw Error('Profile was not saved.')
    setRecord({userId:user.id,profile})
    try{localStorage.setItem('aempy-profile-revision',String(Date.now()))}catch{}
  }

  const identityFields=<>
    <label>Display name (optional)<input name="displayName" autoComplete="nickname" maxLength={40} placeholder="e.g. Game Explorer" value={displayName} onChange={e=>setDisplayName(e.target.value)}/></label>
    <label>Username<div className="handleField"><span>@</span><input name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} required minLength={3} maxLength={20} pattern="[A-Za-z0-9_]{3,20}" placeholder="game_explorer" value={username} onChange={e=>setUsername(e.target.value)}/></div></label>
    <p className="identityHint">Choose a unique username using 3–20 letters, numbers or underscores. Your display name and @username are public on comments; your email is private.</p>
  </>

  const birthdayField=<label>Date of birth<input type="date" name="birthDate" autoComplete="bday" max={new Date().toISOString().slice(0,10)} required value={birthDate} onChange={e=>setBirthDate(e.target.value)}/></label>
  const Loading=followingPage?({status,onRetry,onSignOut}:Parameters<typeof AccountLoading>[0])=><ConnectionsLoading view={connectionView} status={status} onRetry={onRetry} onSignOut={onSignOut}/>:AccountLoading
  if(boot!=='ready')return <Loading view={view} followingPage={followingPage} status={boot==='checking'?'Checking your session…':message} onRetry={boot==='unavailable'?()=>{setBoot('checking');retrySession(n=>n+1)}:undefined}/>

  if(mode==='signup'&&ageScreen!=='passed')return <form method="post" onSubmit={screenSignup}>
    <h1>{ageScreen==='ineligible'?'Account unavailable':'Before you create an account'}</h1>
    {ageScreen==='ineligible'?<p>An Aempy account cannot be created for the date of birth provided. You can browse available content or contact <a href="/help">Help &amp; Safety</a>.</p>:<><p>Enter your date of birth so we can show content and features appropriate for you. Your birthday is private and never appears on your public profile.</p>{birthdayField}{ageError&&<p role="alert">{ageError}</p>}<button type="submit" disabled={busy}>Continue</button></>}
    <button type="button" onClick={()=>go('login')}>Back to sign in</button>
  </form>
  if(mode==='profile'&&user) {
    if(activeAge==='ineligible')return <form onSubmit={e=>e.preventDefault()}><h1>Account unavailable</h1><p>Contact <a href="/help">Help &amp; Safety</a> for assistance.</p><button type="button" onClick={signOut}>Sign out</button></form>
    if(activeAge==='required')return <form onSubmit={completeAge}><h1>Confirm your date of birth</h1><p>We need your birthday to personalize content safely. This is private and cannot be changed in your public profile.</p>{birthdayField}{ageError&&<p role="alert">{ageError}</p>}<button type="submit" disabled={busy}>Save and continue</button><button type="button" onClick={signOut}>Sign out</button></form>
    if(!activeAge)return <Loading view={view} followingPage={followingPage} status={ageError||'Checking content preferences…'} onRetry={ageError?()=>retryProfile(n=>n+1):undefined} onSignOut={signOut}/>
    if(activeProfile&&signupJourney&&!activePreferences&&!editingInterests)return <Loading view={view} followingPage={followingPage} status='Loading your content preferences…' onSignOut={signOut}/>
    if(activeProfile&&(editingInterests||signupJourney&&!activePreferences?.completed))return <Onboarding key={user.id} getToken={getToken} editing={editingInterests} onComplete={finishInterests}/>
    if(activeProfile&&followingPage)return <ConnectionsScreen view={connectionView} identity={activeProfile} key={user.id+':'+connectionView} userId={user.id} audience={activeAge as Audience} getToken={getToken}/>
    if(activeProfile) return <>
      {message&&<p role="status">{message}</p>}
      <AccountHub view={view} onViewChange={setView} followingPage={followingPage} key={user.id} user={user} identity={activeProfile} audience={activeAge as Audience} onProfile={updateProfile} getToken={getToken} onSignOut={signOut} onPassword={()=>go('change')} sponsoring={sponsoring}/>
    </>
    if(activeProfile===null) return <form onSubmit={claimProfile} method="post"><h1>Complete your profile</h1><p>Choose the identity you'll use in Aempy's community.</p>{identityFields}{profileError&&<p role="alert">{profileError}</p>}<button disabled={busy} type="submit">Save profile</button><button disabled={busy} type="button" onClick={signOut}>Sign out</button></form>
    return <Loading view={view} followingPage={followingPage} status={profileError||'Loading your Aempy profile…'} onRetry={profileError?()=>retryProfile(n=>n+1):undefined} onSignOut={signOut}/>
  }

  return <form key={mode} onSubmit={submit} method="post">
    <h1>{titles[mode]}</h1>
    <>
      {mode === 'signup' && <><p className="identityHint">Date of birth recorded for age-appropriate content. It stays private.</p>{identityFields}<label>Gender (optional)<select name="gender" autoComplete="off" value={gender} onChange={e=>setGender(validGender(e.target.value)?e.target.value:'')}><option value="">Prefer not to say</option>{genderOptions.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select><small className="identityHint">Optional. Helps us understand our audience. Never shown on your public profile.</small></label></>}
      {mode !== 'change'  && <label>Email address<input type="email" name="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></label>}
      {mode==='change'&&!passwordRecovery&&<label>Current password<input type="password" name="currentPassword" required autoComplete="current-password" /></label>}
      {mode !== 'forgot' && <label>Password<input type="password" name="password" required minLength={mode === 'login' ? 1 : newPasswordMinimum} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} placeholder={mode === 'login' ? '' : 'At least '+newPasswordMinimum+' characters'} /></label>}
    </>
    {message && <p role="status">{message}</p>}
    <button disabled={busy} type="submit">{mode === 'profile' ? 'Sign out' : mode === 'forgot' ? 'Send reset link' : titles[mode]}</button>
    {mode === 'login' && <button disabled={busy} type="button" onClick={() => go('forgot')}>Forgot password?</button>}
    <button disabled={busy} type="button" onClick={() => go(mode === 'profile' ? 'change' : mode === 'change' ? 'profile' : mode === 'login' ? 'signup' : 'login')}>
      {mode === 'profile' ? 'Change password' : mode === 'change' ? 'Cancel' : mode === 'login' ? 'New to Aempy? Sign up' : 'Back to sign in'}
    </button>
  </form>
}
