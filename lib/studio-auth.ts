import 'server-only'
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { cookies } from 'next/headers'
import { get, put } from '@/lib/private-storage'
import { reserveSecurityRateLimit, trustedRequestNetwork } from './security-rate-limit'

export const SESSION_COOKIE='aempy_studio_session'
export const SESSION_SECONDS=60*60*2
const STORE='security/studio-sessions-v2.json'
const MAX_SESSIONS=32
const hex=/^[a-f0-9]{64}$/
type Config={key:string;code:string;seed:Buffer|null;tag:string}
type State={version:2;credential:string;sessions:{id:string;expires:number}[];lastCounter:number|null}
const hmac=(key:string,label:string,payload:string)=>createHmac('sha256',key).update(label+'\0'+payload).digest('hex')
const equal=(a:string,b:string)=>a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b))

// RFC 4648 Base32. An invalid/short seed disables login, never MFA.
function decodeSeed(value:string):Buffer|null{
 const clean=value.toUpperCase().replace(/[\s-]+/g,'')
 if(!/^[A-Z2-7]{32,103}={0,6}$/.test(clean))return null
 const encoded=clean.replace(/=+$/,'')
 const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567',bytes:number[]=[]
 let bits=0,acc=0
 for(const c of encoded){
  acc=(acc<<5)|alphabet.indexOf(c);bits+=5
  if(bits>=8){bits-=8;bytes.push((acc>>bits)&255);acc&=(1<<bits)-1}
 }
 if(acc!==0||Math.ceil(bytes.length*8/5)!==encoded.length||bytes.length<20||bytes.length>64)return null
 return Buffer.from(bytes)
}
function configuration():Config|null{
 const key=process.env.STUDIO_SESSION_SECRET,code=process.env.STUDIO_ACCESS_CODE
 const required=process.env.STUDIO_MFA_REQUIRED,raw=process.env.STUDIO_TOTP_SECRET
 if(!key||!code||code.length>256||required!==undefined&&required!==''&&required!=='yes'&&required!=='no')return null
 const seed=raw?decodeSeed(raw):null
 if(raw&&!seed||required==='yes'&&!seed)return null
 // Rotating the access code or enabling/changing MFA makes every older
 // credential/session invalid immediately on the newly configured release.
 const tag=hmac(key,'studio-credential-v2',JSON.stringify([code,seed?.toString('hex')||null]))
 return {key,code,seed,tag}
}
export function loginConfigured(){return configuration()!==null}
export function studioMfaEnabled(){return !!configuration()?.seed}

function checkAccess(config:Config,value:unknown){
 if(typeof value!=='string'||value.length>256)return false
 const left=hmac(config.key,'studio-access-code',value.trim())
 const right=hmac(config.key,'studio-access-code',config.code)
 return equal(left,right)
}
export function validAccessCode(value:string){const config=configuration();return !!config&&checkAccess(config,value)}

// RFC 6238 authenticator code: 6 decimal digits, SHA-1, 30-second step.
// Permit one adjacent step for ordinary clock skew; the successful counter
// is consumed atomically in the durable session store to prevent replay.
function totp(seed:Buffer,counter:number){
 const buf=Buffer.alloc(8);buf.writeBigUInt64BE(BigInt(counter))
 const digest=createHmac('sha1',seed).update(buf).digest(),offset=digest[19]&15
 return String((digest.readUInt32BE(offset)&0x7fffffff)%1_000_000).padStart(6,'0')
}
function verifiedCounter(seed:Buffer,value:unknown,now:number):number|null{
 if(typeof value!=='string'||!/^\d{6}$/.test(value))return null
 const step=Math.floor(now/30000)
 let match:number|null=null
 for(let n=step-1;n<=step+1;n++)if(n>=0&&equal(totp(seed,n),value))match=n
 return match
}

const empty=(credential:string):State=>({version:2,credential,sessions:[],lastCounter:null})
async function readState(config:Config,now:number){
 const blob=await get(STORE,{access:'private',useCache:false})
 if(!blob)return {state:empty(config.tag),etag:undefined as string|undefined}
 if(!blob.stream||!blob.blob.etag)throw Error('Studio session state unavailable.')
 const raw=await new Response(blob.stream).text()
 if(raw.length>16_000)throw Error('Studio session state unavailable.')
 const state=JSON.parse(raw) as State
 if(state.version!==2||!hex.test(state.credential)||!Array.isArray(state.sessions)||state.sessions.length>MAX_SESSIONS||
  !state.sessions.every(s=>s&&typeof s.id==='string'&&hex.test(s.id)&&Number.isSafeInteger(s.expires)&&s.expires>0)||
  new Set(state.sessions.map(s=>s.id)).size!==state.sessions.length||
  state.lastCounter!==null&&(!Number.isSafeInteger(state.lastCounter)||state.lastCounter<0))throw Error('Studio session state unavailable.')
 if(state.credential!==config.tag)return {state:empty(config.tag),etag:blob.blob.etag}
 state.sessions=state.sessions.filter(s=>s.expires>now)
 return {state,etag:blob.blob.etag}
}
async function changeState<T>(config:Config,now:number,update:(state:State)=>{result:T;write:boolean}):Promise<T>{
 for(let i=0;i<4;i++){
  const {state,etag}=await readState(config,now)
  const {result,write}=update(state)
  if(!write)return result
  try{
   await put(STORE,JSON.stringify(state),{access:'private',contentType:'application/json',addRandomSuffix:false,allowOverwrite:!!etag,ifMatch:etag})
   return result
  }catch(e){if(i===3)throw e}
 }
 throw Error('Studio session state unavailable.')
}
const signature=(config:Config,payload:string)=>hmac(config.key,'studio-session-v2',config.tag+':'+payload)
const tokenId=(config:Config,nonce:string)=>hmac(config.key,'studio-session-id-v2',nonce)
function verifyToken(config:Config,token:unknown,now:number){
 if(typeof token!=='string'||token.length>150)return null
 const parts=token.split('.')
 if(parts.length!==4||parts[0]!=='v2'||!/^\d{10}$/.test(parts[1])||!/^[a-f0-9]{48}$/.test(parts[2])||!hex.test(parts[3]))return null
 const expires=Number(parts[1])
 if(!Number.isSafeInteger(expires)||expires<=now||expires>now+SESSION_SECONDS)return null
 const payload=parts.slice(0,3).join('.')
 if(!equal(parts[3],signature(config,payload)))return null
 return {id:tokenId(config,parts[2]),expires}
}
export type StudioLoginResult={ok:true;token:string}|{ok:false;reason:'unavailable'|'limited'|'invalid'}
export async function authenticateStudio(code:unknown,otp:unknown,headers:Pick<Headers,'get'>):Promise<StudioLoginResult>{
 const config=configuration()
 if(!config)return {ok:false,reason:'unavailable'}
 try{
  // Both per-network and installation-wide budgets are durable and atomic.
  // They count every admitted attempt, valid or not, before checking secrets.
  if(!await reserveSecurityRateLimit('studio-login',trustedRequestNetwork(headers),7,900,60,true))return {ok:false,reason:'limited'}
  if(!checkAccess(config,code))return {ok:false,reason:'invalid'}
  const nowMs=Date.now(),now=Math.floor(nowMs/1000)
  const counter=config.seed?verifiedCounter(config.seed,otp,nowMs):null
  if(config.seed&&counter===null)return {ok:false,reason:'invalid'}
  const nonce=randomBytes(24).toString('hex'),expires=now+SESSION_SECONDS
  const payload='v2.'+expires+'.'+nonce,token=payload+'.'+signature(config,payload),id=tokenId(config,nonce)
  const accepted=await changeState(config,now,state=>{
   if(counter!==null&&state.lastCounter!==null&&counter<=state.lastCounter)return {result:false,write:false}
   if(counter!==null)state.lastCounter=counter
   state.sessions.sort((a,b)=>b.expires-a.expires)
   state.sessions=state.sessions.slice(0,MAX_SESSIONS-1)
   state.sessions.push({id,expires})
   return {result:true,write:true}
  })
  return accepted?{ok:true,token}:{ok:false,reason:'invalid'}
 }catch{return {ok:false,reason:'unavailable'}}
}
export async function hasStudioSession(){
 const token=(await cookies()).get(SESSION_COOKIE)?.value
 if(!token)return false
 const config=configuration()
 if(!config)return false
 const now=Math.floor(Date.now()/1000),parsed=verifyToken(config,token,now)
 if(!parsed)return false
 try{
  const {state}=await readState(config,now)
  return state.sessions.some(s=>s.id===parsed.id&&s.expires===parsed.expires)
 }catch{return false}
}
// A successful logout revokes the session on the server, not just this
// browser's cookie. On a storage error the caller must report failure.
export async function revokeStudioSession(){
 const token=(await cookies()).get(SESSION_COOKIE)?.value,config=configuration()
 const now=Math.floor(Date.now()/1000),parsed=config&&verifyToken(config,token,now)
 if(!config||!parsed)return
 await changeState(config,now,state=>{
  const before=state.sessions.length
  state.sessions=state.sessions.filter(s=>s.id!==parsed.id)
  return {result:undefined,write:before!==state.sessions.length}
 })
}
