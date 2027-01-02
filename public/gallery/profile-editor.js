;(()=>{
 const root=document.querySelector('[data-member-profile]');if(!root)return
 const id=root.dataset.memberProfile,coverUrl='/profile-cover/'+id
 const cover=document.getElementById('profileCoverImage')
 function showCover(){cover.hidden=!(cover.complete&&cover.naturalWidth)}
 if(cover){cover.addEventListener('load',showCover);cover.addEventListener('error',showCover);showCover()}
 const camera='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h4l2-3h4l2 3h4a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z"/></svg>'
 const dialog=document.createElement('dialog');dialog.className='profileEditDialog';dialog.setAttribute('aria-labelledby','profileEditTitle')
 dialog.innerHTML=`<form class="profileEditForm"><div class="profileEditTop"><button type="button" class="profileEditCancel" aria-label="Cancel editing">×</button><h2 id="profileEditTitle">Edit profile</h2><button class="profileEditSave" type="submit" disabled>Save</button></div><div class="profileEditBody"><div class="profileEditCover"><img alt="" hidden><label class="profileEditCamera" title="Change cover photo">${camera}<span class="profileEditSr">Change cover photo</span><input type="file" name="coverPhoto" accept="image/jpeg,image/png,image/webp" aria-label="Cover photo"></label><button type="button" class="profileEditRemove" data-remove="cover" aria-label="Remove cover photo" hidden>×</button></div><div class="profileEditAvatarRow"><div class="profileEditAvatar"><span></span><img alt="" hidden><label class="profileEditCamera" title="Change profile picture">${camera}<span class="profileEditSr">Change profile picture</span><input type="file" name="avatarPhoto" accept="image/jpeg,image/png,image/webp" aria-label="Profile picture"></label></div><button type="button" class="profileEditPhotoRemove" data-remove="avatar" hidden>Remove photo</button></div><fieldset disabled><label class="profileEditField">Name<input name="displayName" maxlength="40" autocomplete="nickname" required></label><label class="profileEditField">Username<input name="username" maxlength="20" minlength="3" pattern="[A-Za-z0-9_]{3,20}" autocomplete="username" autocapitalize="none" spellcheck="false" required></label><div class="profileEditBioFields"><label class="profileEditField">Bio<textarea name="bio" maxlength="500" rows="3"></textarea></label><label class="profileEditField">Location<input name="location" maxlength="100" autocomplete="off"></label><label class="profileEditField">Website<input name="website" type="url" maxlength="500" placeholder="https://example.com" autocomplete="url" autocapitalize="none" spellcheck="false"></label><p class="profileEditPublicNote">These details appear publicly on your profile.</p></div></fieldset><p class="profileEditStatus" role="status" aria-live="polite"></p></div></form>`
 document.body.append(dialog)
 const form=dialog.querySelector('form'),fields=form.elements,save=form.querySelector('.profileEditSave'),fieldset=form.querySelector('fieldset'),status=form.querySelector('.profileEditStatus'),coverImg=form.querySelector('.profileEditCover img'),avatarImg=form.querySelector('.profileEditAvatar img'),initial=form.querySelector('.profileEditAvatar span'),bioFields=form.querySelector('.profileEditBioFields'),removeCover=form.querySelector('[data-remove=cover]'),removeAvatar=form.querySelector('[data-remove=avatar]')
 let identity=null,draft=null,owner=null,avatar,coverChange,serial=0,preparing=0,saving=false,loaded=false,canBio=false,persisted=false
 const session=()=>window.aempyMemberSession?.()
 const same=()=>owner&&session()?.user?.id===owner
 const setStatus=s=>{status.textContent=s}
 const busy=()=>{save.disabled=!loaded||saving||preparing>0;fieldset.disabled=!loaded||saving;for(const f of [fields.coverPhoto,fields.avatarPhoto,removeCover,removeAvatar])f.disabled=!loaded||saving||preparing>0;form.querySelector('.profileEditCancel').disabled=saving}
 async function api(path,body){
  const s=session();if(!same()||!s?.access_token)throw Error('Sign in to edit your profile.')
  const r=await fetch(path,{cache:'no-store',headers:{Authorization:'Bearer '+s.access_token,...(body!==undefined?{'Content-Type':'application/json'}:{})},...(body!==undefined?{method:'POST',body:JSON.stringify(body)}:{})})
  const data=await r.json().catch(()=>null)
  if(!same())throw Error('Account changed.')
  if(!r.ok)throw Error(data?.error||'Could not save profile details. Try again.')
  return data
 }
 function preview(img,button,src){
  img.hidden=true;button.hidden=true;img.onload=()=>{if(img.getAttribute('src')===src){img.hidden=false;button.hidden=false}}
  img.onerror=()=>{img.hidden=true;button.hidden=true}
  if(src){img.src=src;if(img.complete&&img.naturalWidth){img.hidden=false;button.hidden=false}}else img.removeAttribute('src')
 }
 function close(refresh=false){const reload=refresh&&persisted;persisted=false;serial++;loaded=false;saving=false;preparing=0;owner=null;dialog.close();identity=draft=null;avatar=coverChange=undefined;form.reset();coverImg.removeAttribute('src');avatarImg.removeAttribute('src');busy();if(reload)location.reload()}
 form.querySelector('.profileEditCancel').onclick=()=>{if(!saving)close(true)}
 dialog.addEventListener('cancel',e=>{e.preventDefault();if(!saving)close(true)})
 async function open(){
  if(dialog.open)return
  const s=session();if(!s?.user?.id)return
  owner=s.user.id;persisted=false;const n=++serial;identity=draft=null;avatar=coverChange=undefined;loaded=false;canBio=false;fieldset.disabled=true;bioFields.hidden=true;setStatus('Loading profile…');form.reset();preview(coverImg,removeCover,coverUrl);preview(avatarImg,removeAvatar,null);initial.textContent='';busy()
  dialog.showModal();dialog.querySelector('.profileEditCancel').focus({preventScroll:true})
  try{
   const data=await api('/profiles')
   if(n!==serial||!same())return
   const p=data?.profile;if(!p||p.publicId!==id||!p.channelKey)throw Error('This profile is not yours.')
   identity=p;fields.displayName.value=p.displayName;fields.username.value=p.username;initial.textContent=p.displayName.slice(0,1).toUpperCase();preview(avatarImg,removeAvatar,p.avatarUrl||null)
   const info=await api('/subscriptions',{action:'read',profileChannel:p.channelKey,accountOverview:true})
   if(n!==serial||!same())return
   const row=info?.channels?.find(c=>c.channel===p.channelKey)
   if(row?.managedByMe||row?.editable){
    const d=row.profile||{}
    draft={bio:d.bio||'',location:d.location||'',website:Array.isArray(d.links)?d.links[0]||'':''}
    fields.bio.value=draft.bio;fields.location.value=draft.location;fields.website.value=draft.website
    canBio=true;bioFields.hidden=false
   }
   loaded=true;setStatus(canBio?'':'Bio and links are not available for this account yet.');busy()
  }catch(e){if(n===serial){setStatus(e.message);busy()}}
 }
 root.addEventListener('click',e=>{const a=e.target.closest('#profilePrimaryAction .memberEdit');if(a&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){e.preventDefault();open()}})
 // The settings shortcut enters the same editor only after owner controls are
 // verified. Visitors using ?edit=1 never receive an editor or private draft.
 if(new URLSearchParams(location.search).get('edit')==='1'){
  const action=root.querySelector('#profilePrimaryAction')
  const check=()=>{if(!action?.querySelector('.memberEdit'))return;observer.disconnect();const url=new URL(location.href);url.searchParams.delete('edit');history.replaceState(history.state,'',url.pathname+url.search+url.hash);open()}
  const observer=new MutationObserver(check)
  if(action){observer.observe(action,{childList:true,subtree:true});check()}
 }

 window.addEventListener('storage',e=>{if(dialog.open&&(e.key===null||e.key===window.AEMPY_AUTH_CONFIG?.storageKey)&&!same())close()})
 window.addEventListener('pagehide',()=>{if(dialog.open)close()})
 async function image(file,w,h,limit){
  if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8000000)throw Error('Choose a JPG, PNG or WebP image under 8 MB.')
  let bitmap,url
  try{
   if(typeof createImageBitmap==='function'){try{bitmap=await createImageBitmap(file)}catch{}}
   if(!bitmap){url=URL.createObjectURL(file);bitmap=new Image();bitmap.src=url;await bitmap.decode()}
   if(!bitmap.width||!bitmap.height)throw Error('Could not read image.')
   const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;const ctx=canvas.getContext('2d');if(!ctx)throw Error('Could not open image.')
   const scale=Math.max(w/bitmap.width,h/bitmap.height),sw=w/scale,sh=h/scale
   ctx.fillStyle='#202e30';ctx.fillRect(0,0,w,h);ctx.drawImage(bitmap,(bitmap.width-sw)/2,(bitmap.height-sh)/2,sw,sh,0,0,w,h)
   for(const quality of [.86,.74,.6,.45]){const raw=canvas.toDataURL('image/jpeg',quality).split(',')[1];if(raw&&raw.length<=limit)return raw}
   throw Error('Image is too large.')
  }finally{bitmap?.close?.();if(url)URL.revokeObjectURL(url)}
 }
 async function choose(event,kind){
  const file=event.target.files?.[0];event.target.value='';if(!file||!loaded||saving)return
  const n=serial;preparing++;busy();setStatus('')
  try{
   const raw=await image(file,kind==='cover'?1000:192,kind==='cover'?400:192,kind==='cover'?310000:80000)
   if(n!==serial||!same())return
   if(kind==='cover'){coverChange=raw;preview(coverImg,removeCover,'data:image/jpeg;base64,'+raw)}
   else{avatar=raw;preview(avatarImg,removeAvatar,'data:image/jpeg;base64,'+raw)}
  }catch(e){if(n===serial)setStatus(e.message||'Could not read image.')}
  finally{if(n===serial){preparing--;busy()}}
 }
 fields.coverPhoto.onchange=e=>choose(e,'cover');fields.avatarPhoto.onchange=e=>choose(e,'avatar')
 removeCover.onclick=()=>{coverChange=null;preview(coverImg,removeCover,null)}
 removeAvatar.onclick=()=>{avatar=null;preview(avatarImg,removeAvatar,null)}
 form.onsubmit=async e=>{
  e.preventDefault();if(!loaded||saving||preparing||!same())return
  const n=serial,username=fields.username.value.trim().toLowerCase(),displayName=fields.displayName.value.trim()
  if(!/^[a-z0-9_]{3,20}$/.test(username)||!displayName||Array.from(displayName).length>40){setStatus('Enter a valid name and username.');return}
  const value={bio:fields.bio.value.trim(),location:fields.location.value.trim(),website:fields.website.value.trim()}
  if(canBio&&value.website){try{const u=new URL(value.website);if(/\s/.test(value.website)||!/^https?:$/.test(u.protocol)||u.username||u.password||u.href.length>500)throw Error()}catch{setStatus('Enter one valid website link starting with https:// or http://.');return}}
  saving=true;busy();setStatus('Saving…');
  try{
   if(username!==identity.username||displayName!==identity.displayName||avatar!==undefined){
    const result=await api('/profiles',{action:'edit',username,displayName,...(avatar!==undefined?{avatar}:{})})
    if(n!==serial||!same())return
    if(result?.profile?.publicId!==id)throw Error('Could not confirm your identity update.')
    identity=result.profile;avatar=undefined;persisted=true
    try{localStorage.setItem('aempy-profile-revision',String(Date.now()))}catch{}
   }
   if(canBio&&JSON.stringify(value)!==JSON.stringify(draft)){
    await api('/subscriptions',{action:'public-profile',name:identity.channelKey,value,profileChannel:identity.channelKey})
    if(n!==serial||!same())return
    draft=value;persisted=true
   }
   if(coverChange!==undefined){
    await api(coverUrl,{cover:coverChange})
    if(n!==serial||!same())return
    coverChange=undefined;persisted=true
   }
   close(true)
  }catch(e){if(n===serial)setStatus((persisted?'Some changes were saved. ':'')+(e.message||'Could not save profile.'))}
  finally{if(n===serial){saving=false;busy()}}
 }
})()
