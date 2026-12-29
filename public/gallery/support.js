;(()=>{
 const form=document.getElementById('supportForm'),topic=document.getElementById('supportTopic'),attestation=document.getElementById('safetyAttestation'),statusForm=document.getElementById('statusForm')
 if(!form||!statusForm)return
 const f=form.elements,params=new URLSearchParams(location.search)
 if([...topic.options].some(o=>o.value===params.get('topic')))topic.value=params.get('topic')
 if(params.get('location'))f.location.value=params.get('location').slice(0,600)
 if(params.get('reference'))f.details.value='Comment reference: '+params.get('reference').slice(0,100)+'\n'
 function update(){
  const intimate=topic.value==='intimate'
  attestation.hidden=!intimate;f.attested.required=intimate;f.name.required=intimate
  f.location.required=['content','copyright','intimate'].includes(topic.value)
 }
 topic.onchange=update;update()
 document.getElementById('safetyRequest').onclick=()=>{topic.value='intimate';update()}
 form.onsubmit=async e=>{
  e.preventDefault()
  const button=form.querySelector('[type=submit]'),result=document.getElementById('supportResult')
  button.disabled=true;result.textContent='Submitting request…'
  try{
   const body=Object.fromEntries(new FormData(form));body.attested=f.attested.checked
   const r=await fetch('/support/requests',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
   const data=await r.json()
   if(!r.ok)throw Error(data.error||'Request could not be saved.')
   result.textContent='Request received. Keep this reference: '+data.id
   statusForm.elements.id.value=data.id
   form.reset();update()
  }catch(e){result.textContent=e.message||'Could not submit the request.'}
  finally{button.disabled=false;result.focus()}
 }
 statusForm.onsubmit=async e=>{
  e.preventDefault()
  const result=document.getElementById('statusResult'),button=statusForm.querySelector('[type=submit]')
  button.disabled=true;result.textContent='Checking status…'
  try{
   const r=await fetch('/support/requests?id='+encodeURIComponent(statusForm.elements.id.value.trim()),{cache:'no-store'})
   const data=await r.json()
   if(!r.ok)throw Error(data.error||'Could not find the request.')
   const labels={new:'Received',reviewing:'Under review',resolved:'Resolved',closed:'Closed'}
   result.textContent='Status: '+(labels[data.status]||'Unknown')+' · Last updated '+new Date(data.updated).toLocaleString()
  }catch(e){result.textContent=e.message||'Could not check status.'}
  finally{button.disabled=false;result.focus()}
 }
})()
