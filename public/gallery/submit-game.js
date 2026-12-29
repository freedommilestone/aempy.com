(()=>{
 window.setupPostNavigation()
 const $=id=>document.getElementById(id),form=$('gameSubmitForm')
 const token=()=>window.memberToken()
 async function loadMine(){
  if(!token())return
  const box=$('myGameSubmissions'),list=$('mySubmissionRows');box.hidden=false
  try{
   const response=await fetch('/game-submissions',{headers:{Authorization:'Bearer '+token()},cache:'no-store'})
   const result=await response.json()
   if(!response.ok||!Array.isArray(result.submissions))throw Error()
   list.replaceChildren()
   if(!result.submissions.length){list.textContent='No submissions yet.';return}
   for(const row of result.submissions){
    const item=document.createElement('div');item.className='submitStatusRow'
    const name=row.url&&/^\/game\/community-[a-f0-9-]{36}$/.test(row.url)?document.createElement('a'):document.createElement('strong')
    if(name.tagName==='A')name.href=row.url
    name.textContent=row.name
    const badge=document.createElement('small');badge.textContent=row.status;item.append(name,badge);list.append(item)
   }
  }catch{list.textContent='Submission status is temporarily unavailable.'}
 }
 if(token()){$('submitGate').hidden=true;form.hidden=false;document.querySelector('.memberLink').textContent='Account';loadMine()}
 $('description').addEventListener('input',()=>{$('submitCount').textContent=$('description').value.length+' / 600 characters · minimum 80'})
 form.addEventListener('submit',async e=>{
  e.preventDefault()
  const data=new FormData(form),input={...Object.fromEntries(data),platforms:data.getAll('platform')};delete input.platform;input.blockchain=data.has('blockchain')
  const status=$('submitStatus'),btn=form.querySelector('button[type=submit]')
  if(!input.platforms.length){status.textContent='Choose at least one platform.';status.classList.add('createError');return}
  if(!token()){status.textContent='Sign in again before submitting.';status.classList.add('createError');return}
  btn.disabled=true;status.textContent='Submitting…';status.classList.remove('createError')
  try{
   const response=await fetch('/game-submissions',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token()},body:JSON.stringify(input)})
   const result=await response.json()
   if(!response.ok||result.status!=='pending'||!result.id)throw Error(result.error||'Could not confirm submission.')
   form.hidden=true;$('submitSuccess').hidden=false;$('submissionReference').textContent='Reference: '+result.id;$('submitSuccess').focus();loadMine()
  }catch(error){status.textContent=error.message||'Could not submit the game.';status.classList.add('createError')}
  finally{btn.disabled=false}
 })
})()
