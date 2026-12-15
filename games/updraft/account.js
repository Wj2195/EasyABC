// The browser identity is only a transport credential. An Updraft login binds
// this tab's device session to a player in the private database schema.
const api='https://rygtjnzccemtpkjellgs.supabase.co'
export const key='sb_publishable_WQibr98hDPjOIVqA0twL1g_OVUxgynh'
const authKey='updraft.device.v1'
const read=(s,k)=>{try{return JSON.parse(s.getItem(k))}catch{return null}}
const write=(s,k,v)=>{try{v==null?s.removeItem(k):s.setItem(k,JSON.stringify(v));return true}catch{return false}}
let session=null,refreshTask=null
try{session=read(sessionStorage,authKey)}catch{}
export async function passwordProof(id,password){
 const enc=new TextEncoder()
 const seed=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits'])
 const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt:enc.encode('EasyABC/Updraft/account/v1/'+id),iterations:600000,hash:'SHA-256'},seed,256)
 return Array.from(new Uint8Array(bits),n=>n.toString(16).padStart(2,'0')).join('')
}
async function post(path,data,token,keepalive=false){
 let ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),13000)
 try{
   const headers={apikey:key,'Content-Type':'application/json'}
   if(token)headers.Authorization='Bearer '+token
   const res=await fetch(api+path,{method:'POST',headers,body:JSON.stringify(data),cache:'no-store',signal:ctrl.signal,keepalive})
   let json=await res.json().catch(()=>null)
   if(!res.ok){
     if(res.status===429)throw Error('Please wait a minute before trying again.')
     if(res.status===401||json?.error_code==='refresh_token_not_found')throw Error('Sign in again.')
     if(path.startsWith('/auth'))throw Error('Player service unavailable. Please retry.')
     throw Error('Could not reach the game server. Try again.')
   }
   if(json?.error)throw Error(json.error)
   return json
 }catch(e){
   if(e.name==='AbortError'||e instanceof TypeError)throw Error('Connection lost. Check your internet and retry.')
   throw e
 }finally{clearTimeout(timer)}
}
function storeSession(s){
 session=s?{access_token:s.access_token,refresh_token:s.refresh_token,expires:Date.now()+s.expires_in*1000}:null
 try{write(sessionStorage,authKey,session)}catch{}
}
export async function token(create=false){
 if(!session&&!create)throw Error('Sign in again.')
 if(session?.expires>Date.now()+90000)return session.access_token
 if(!refreshTask){
  const s=session
  refreshTask=post(s?'/auth/v1/token?grant_type=refresh_token':'/auth/v1/signup',s?{refresh_token:s.refresh_token}:{data:{}})
   .then(data=>{if(s===session)storeSession(data)})
   .catch(e=>{if(s===session&&e.message==='Sign in again.')storeSession(null);throw e})
   .finally(()=>{refreshTask=null})
 }
 await refreshTask
 if(!session)throw Error('Sign in again.')
 return session.access_token
}
export async function request(op,body={},keepalive=false){
 const jwt=await token(op==='login'||op==='register')
 return post('/rest/v1/rpc/updraft_v1',{op,body},jwt,keepalive)
}
export const account={id:'',rev:0,save:null,status:'',pending:null,conflict:false,change:()=>{}}
function status(s){account.status=s;account.change()}
function cacheKey(){return 'updraft.pending.'+account.id}
function use(data){
 Object.assign(account,{id:data.id,save:data.save,rev:data.rev,pending:null,conflict:false})
 const old=read(localStorage,cacheKey())
 if(old?.save&&old.rev===data.rev){
   account.save=old.save;account.pending=old.save
   flush()
 }else if(old)write(localStorage,cacheKey(),null)
 status(account.pending?'Saving…':'Saved')
 return account
}
export async function login(id,password,register){
 id=id.toLowerCase().trim()
 if(!/^[a-z0-9_]{3,16}$/.test(id))throw Error('Use 3–16 letters, numbers or underscores.')
 if(password.length<8||password.length>100)throw Error('Use 8–100 characters for your password.')
 const proof=await passwordProof(id,password)
 return use(await request(register?'register':'login',{id,proof}))
}
export async function restore(){
 if(!session)return
 try{return use(await request('me'))}catch(e){if(e.message==='Sign in again.')storeSession(null);else throw e}
}
let uploading=null
export function queueSave(state){
 if(!account.id||account.conflict)return false
 account.save=state;account.pending=state
 write(localStorage,cacheKey(),{rev:account.rev,save:state})
 flush()
 return true
}
export function flush(){
 if(uploading)return uploading
 if(!account.pending||account.conflict)return Promise.resolve(!account.conflict)
 uploading=(async()=>{
   try{
    status('Saving…')
    while(account.pending){
     const save=account.pending
     let r=await request('save',{save,rev:account.rev},true)
     if(r.conflict){
       account.conflict=true;status('Newer save on another device')
       return false
     }
     account.rev=r.rev
     if(account.pending===save)account.pending=null
     write(localStorage,cacheKey(),account.pending?{rev:account.rev,save:account.pending}:null)
    }
    status('Saved');return true
   }catch(e){status(e.message==='Sign in again.'?e.message:'Sync pending');return false}
 })().finally(()=>{uploading=null})
 return uploading
}
export async function logout(){
 if(!account.conflict&&!await flush())throw Error('Save pending. Reconnect before signing out.')
 if(account.conflict)write(localStorage,cacheKey(),null)
 try{await request('logout',{},true)}catch{}
 const previous=session
 storeSession(null)
 Object.assign(account,{id:'',save:null,pending:null,conflict:false,rev:0,status:''})
 if(previous)post('/auth/v1/logout?scope=local',{},previous.access_token,true).catch(()=>{})
 account.change()
}
export function oldSave(){
 try{
   const s=read(localStorage,'easyabc.updraft.1')
   if(s?.version===1&&!localStorage.getItem('updraft.imported.v1'))return s
 }catch{}
 return null
}
export function dismissOld(){try{localStorage.setItem('updraft.imported.v1','1')}catch{}}

