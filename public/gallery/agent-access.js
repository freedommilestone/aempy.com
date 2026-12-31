(async()=>{
 const $=id=>document.getElementById(id);window.setupPostNavigation();await window.aempyMemberReady;
 const token=()=>window.aempyMemberSession?.()?.access_token;
 let initialUser=window.aempyMemberSession?.()?.user?.id,active=false,busy=false,loaded=false;
 function clear(){ $('agentKey').value='';$('agentKey').type='password';$('agentReveal').textContent='Show key';$('agentSecret').hidden=true }
 function updateButton(){ $('agentGenerate').disabled=busy||!loaded||!$('agentConsent').checked;$('agentRevoke').disabled=busy;$('agentGenerate').textContent=active?'Replace posting key':'Create posting key';$('agentRevoke').hidden=!active }
 function setState(data){active=data.active===true;loaded=true;$('agentState').textContent=active?'Connected · expires '+new Date(data.expiresAt).toLocaleDateString():'No active posting key';updateButton()}
 function sameAccount(){return initialUser&&window.aempyMemberSession?.()?.user?.id===initialUser&&token()}
 async function request(method,body){const access=token();if(!sameAccount()||!access)throw Error('Sign in again.');const response=await fetch('/api/v1/agent-access',{method,headers:{Authorization:'Bearer '+access,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,cache:'no-store'});if(!sameAccount())throw Error('Account changed.');const json=await response.json();if(!response.ok)throw Error(json.error||'Agent access temporarily unavailable.');return json}
 if(!initialUser){$('agentGate').hidden=false;return}
 $('agentControls').hidden=false;
 $('agentConsent').addEventListener('change',updateButton);
 $('agentGenerate').addEventListener('click',async()=>{if(busy||!loaded||!$('agentConsent').checked)return;clear();busy=true;updateButton();$('agentMessage').textContent='Creating secure key…';try{const data=await request('POST',{confirm:true});setState(data);$('agentKey').value=data.key;$('agentSecret').hidden=false;$('agentConsent').checked=false;$('agentMessage').textContent='Key created. The previous key no longer works.'}catch(e){$('agentMessage').textContent=e.message}finally{busy=false;updateButton()}});
 $('agentRevoke').addEventListener('click',async()=>{if(busy||!active)return;busy=true;clear();updateButton();try{const data=await request('DELETE');setState(data);$('agentMessage').textContent='Agent access revoked.'}catch(e){$('agentMessage').textContent=e.message}finally{busy=false;updateButton()}});
 $('agentCopy').addEventListener('click',async()=>{if(!sameAccount())return clear();try{await navigator.clipboard.writeText($('agentKey').value);$('agentMessage').textContent='Key copied. Keep it private.'}catch{$('agentKey').type='text';$('agentKey').select();$('agentMessage').textContent='Copy the selected key manually.'}});
 $('agentReveal').addEventListener('click',()=>{const input=$('agentKey');input.type=input.type==='password'?'text':'password';$('agentReveal').textContent=input.type==='password'?'Show key':'Hide key'});
 $('agentHide').addEventListener('click',clear);addEventListener('pagehide',clear);addEventListener('storage',()=>{if(!sameAccount()){clear();$('agentControls').hidden=true;$('agentGate').hidden=false}});
 try{setState(await request('GET'))}catch(e){$('agentState').textContent=e.message;loaded=false;updateButton()}
})()
