;(()=>{
 const money=cents=>'$'+(cents/100).toFixed(2)
 const icon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 3h16a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H9l-6 4v-4a2 2 0 0 1-1-2V5a2 2 0 0 1 2-2Z"/></svg>'
 async function load(box,action='read',fields={}){
  const id=box.dataset.thread
  const status=box.querySelector('[role=status]')
  if(box.dataset.busy)return
  box.dataset.busy='1'
  status.textContent=action==='read'?'Loading comments…':'Please wait…'
  const body=box.querySelector('.threadBody')
  try{
   const response=await fetch('/comments',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,action,...fields})})
   const result=await response.json()
   if(!response.ok)throw Error(result.error)
   if(result.url){location.assign(result.url);return}
   const {entries,price,owner,enabled,share,studio}=result
   status.textContent=action==='price'?'Price saved.':''
   body.replaceChildren(status)
   function add(tag,text,cls=''){
    const el=document.createElement(tag)
    el.className=cls
    el.textContent=text
    body.append(el)
    return el
   }
   if(owner){
    const form=add('form','')
    form.innerHTML='<label>Price per comment (USD)<input name="amount" type="number" min="1" max="500" step="0.01" required placeholder="1.00"></label><button>Save price</button>'
    if(price)form.amount.value=(price/100).toFixed(2)
    form.onsubmit=e=>{e.preventDefault();load(box,'price',{price:Math.round(form.amount.valueAsNumber*100)})}
    add('div','You receive 70% of each payment. Aempy keeps 30% and pays Stripe fees.','hint')
    if(share&&!enabled)add('button','Set up Stripe payouts →').onclick=()=>load(box,'connect')
   }
   if(price&&enabled){
    const form=add('form','')
    form.innerHTML='<label>Public display name<input name="alias" maxlength="32" required></label><label>Public comment<textarea rows="3" name="message" required maxlength="400"></textarea></label><button>Pay '+money(price)+' USD to comment →</button>'
    form.onsubmit=e=>{e.preventDefault();load(box,'checkout',{name:form.alias.value,message:form.message.value,price})}
    add('div','One payment publishes one comment after Stripe confirms payment. Names are unverified.','hint')
   }else add('div',(price?money(price)+' per comment · ':'')+'Paid comments are not open yet.','hint')
   for(const entry of entries){
    const reply=add('div',entry.message,'reply')
    const title=document.createElement('strong')
    title.textContent=entry.name+' · '+new Date(entry.created).toLocaleDateString()
    reply.prepend(title)
    if(studio)add('button','Hide comment').onclick=()=>load(box,'hide',{receipt:entry.receipt})
   }
   const paid=new URLSearchParams(location.search).get('paid')
   if(paid&&new URLSearchParams(location.search).get('comments')===id){
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(paid))),n=>n.toString(16).padStart(2,'0')).join('')
    if(entries.some(e=>e.receipt===hash)){
     status.textContent='Your comment is live.'
     history.replaceState(null,'',location.pathname)
    }else{
     status.textContent='Waiting for payment confirmation. Refresh comments before paying again.'
     add('button','Refresh comments').onclick=()=>load(box)
    }
   }
  }catch(e){status.textContent=e.message||'Could not load comments.'}
  finally{delete box.dataset.busy}
 }
 function mount(box){
  if(box.firstChild)return
  box.innerHTML='<button class="threadToggle" aria-expanded="false">'+icon+'Comments</button>'
  const button=box.firstChild
  button.onclick=()=>{
   if(box.dataset.busy)return
   const body=box.querySelector('.threadBody')
   button.setAttribute('aria-expanded',String(!body))
   if(body){body.remove();return}
   box.insertAdjacentHTML('beforeend','<div class="threadBody"><div role="status"></div></div>')
   load(box)
  }
 }
 window.openReturnedThread=()=>{
  const id=new URLSearchParams(location.search).get('comments')
  for(const box of document.querySelectorAll('[data-thread]')){
   mount(box)
   if(box.dataset.thread===id){
    if(!box.querySelector('.threadBody'))box.firstChild.click()
    box.scrollIntoView({block:'center'})
   }
  }
 }
 if(location.pathname.startsWith('/articles/')){
  window.openReturnedThread()
  document.querySelector('.threadToggle[aria-expanded=false]')?.click()
 }else{
  window.mountThreads=()=>document.querySelectorAll('[data-thread]').forEach(mount)
 }
})()
