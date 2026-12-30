// Presentation-only demo playback: silent still-image motion, no fake post,
// view, watch history, comment, wallet, engagement or network mutation.
;(()=>{
 let dialog,timer=0,frames=[],index=0,playing=false,launch=null,motionPromise,observer
 const motionMedia=new Set()
 function loadMotion(){if(window.AEMPY_SAMPLE_MOTION)return Promise.resolve(window.AEMPY_SAMPLE_MOTION);if(!motionPromise)motionPromise=new Promise(resolve=>{const script=document.createElement('script');script.src='/gallery/sample-motion-data.js';script.onload=()=>resolve(window.AEMPY_SAMPLE_MOTION||{});script.onerror=()=>resolve({});document.head.append(script)});return motionPromise}
 function pauseMotion(){for(const v of motionMedia)v.pause()}
 function setupMotion(){
  const buttons=[...document.querySelectorAll('.sampleHomeMedia[data-sample-motion]:not([data-motion-ready])')];if(!buttons.length)return
  buttons.forEach(b=>b.dataset.motionReady='true')
  loadMotion().then(data=>{
   if(!observer&&typeof IntersectionObserver==='function')observer=new IntersectionObserver(entries=>{for(const e of entries){const v=e.target;if(!e.isIntersecting||document.hidden||dialog?.open||matchMedia('(prefers-reduced-motion: reduce)').matches)v.pause();else{pauseMotion();v.play().catch(()=>{})}}},{threshold:.65})
   for(const button of buttons){if(!button.isConnected||!data[button.dataset.sampleMotion])continue;const video=document.createElement('video');video.src=data[button.dataset.sampleMotion];video.muted=true;video.defaultMuted=true;video.loop=true;video.playsInline=true;video.preload='none';video.setAttribute('aria-hidden','true');video.poster=button.querySelector('img')?.src||'';button.prepend(video);motionMedia.add(video);observer?.observe(video)}
   for(const v of motionMedia)if(!v.isConnected){observer?.unobserve(v);motionMedia.delete(v)}
  })
 }
 function stop(){clearInterval(timer);timer=0;playing=false;if(dialog){const b=dialog.querySelector('[data-sample-toggle]');if(b)b.textContent='Play';dialog.querySelectorAll('.sampleMotion').forEach(el=>el.style.animationPlayState='paused')}}
 function showFrame(){const frame=dialog.querySelector('.sampleFrame'),img=frame.querySelector('img');if(!frames.length){img.hidden=true;const title=frame.querySelector('.sampleFrameTitle');if(title){title.hidden=false;title.classList.remove('sampleMotion');void title.offsetWidth;title.classList.add('sampleMotion');title.style.animationPlayState=playing?'running':'paused'}return}img.hidden=false;img.src=frames[index];img.alt='Sample image '+(index+1);img.classList.remove('sampleMotion');void img.offsetWidth;img.classList.add('sampleMotion');img.style.animationPlayState=playing?'running':'paused';dialog.querySelector('.sampleCounter').textContent=(index+1)+' / '+frames.length}
 function play(){stop();playing=true;dialog.querySelector('[data-sample-toggle]').textContent='Pause';showFrame();timer=setInterval(()=>{index=frames.length?(index+1)%frames.length:0;showFrame()},2500)}
 function open(button){
  if(button.closest('dialog'))return
  if(!dialog){
   dialog=document.createElement('dialog');dialog.className='samplePreviewDialog';dialog.setAttribute('aria-labelledby','samplePreviewTitle');document.body.append(dialog)
   dialog.addEventListener('close',()=>{stop();dialog.querySelector('video')?.pause();launch?.focus({preventScroll:true})})
   dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()})
  }
  stop();pauseMotion();launch=button
  const article=button.dataset.sampleKind==='article',short=button.dataset.sampleKind==='short'
  dialog.innerHTML='<div class="samplePreviewTop"><div><small>Sample · Not a published post</small><h2 id="samplePreviewTitle"></h2></div><button type="button" data-sample-close aria-label="Close preview">×</button></div>'+(article?'<p class="sampleArticleBody"></p>':'<div class="sampleFrame'+(short?' sampleFramePortrait':'')+'"><img alt=""><strong class="sampleFrameTitle" hidden></strong><span>Artwork / screenshot preview</span></div><div class="samplePreviewControls"><button type="button" data-sample-toggle>Play</button><span class="sampleCounter"></span><button type="button" data-sample-next>Next image ›</button></div><p class="samplePreviewNote">Silent visual example, not a gameplay recording or a real creator post.</p>')
  dialog.querySelector('h2').textContent=button.dataset.sampleTitle||'Sample preview'
  dialog.querySelector('[data-sample-close]').onclick=()=>dialog.close()
  if(article)dialog.querySelector('.sampleArticleBody').textContent=button.dataset.sampleText||''
  else{
   try{frames=JSON.parse(button.dataset.sampleImages||'[]').filter(s=>typeof s==='string'&&(s.startsWith('/gallery/')||/^https:\/\/[^\s]+$/.test(s)))}catch{frames=[]}
   index=0
   const img=dialog.querySelector('img')
   img.onerror=()=>{img.hidden=true}
   if(!frames.length){dialog.querySelector('.sampleFrameTitle').textContent=button.dataset.sampleTitle||'Sample layout';dialog.querySelector('.sampleFrame span').textContent='Artwork not available · Layout example'}
   dialog.querySelector('[data-sample-next]').disabled=frames.length<2
   dialog.querySelector('[data-sample-toggle]').onclick=()=>playing?stop():play()
   dialog.querySelector('[data-sample-next]').onclick=()=>{index=(index+1)%frames.length;showFrame()}
   showFrame()
  }
  dialog.showModal()
  if(!article&&button.dataset.sampleMotion){
   const current=dialog
   loadMotion().then(data=>{
    if(!current.open||launch!==button||!data[button.dataset.sampleMotion])return
    stop();const video=document.createElement('video');video.src=data[button.dataset.sampleMotion];video.controls=true;video.muted=true;video.playsInline=true;video.loop=true;video.setAttribute('aria-label','Silent artwork sample')
    current.querySelector('.sampleFrame').replaceChildren(video)
    current.querySelector('.samplePreviewControls').hidden=true
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches)video.play().catch(()=>{})
   })
  }else if(!article&&!matchMedia('(prefers-reduced-motion: reduce)').matches)play()
 }
 document.addEventListener('click',e=>{const button=e.target.closest('[data-sample-title]');if(button){e.preventDefault();open(button)}})
 const feed=document.getElementById('videos')
 if(feed&&location.pathname==='/'){new MutationObserver(setupMotion).observe(feed,{childList:true});setupMotion()}
 document.addEventListener('visibilitychange',()=>{if(document.hidden){stop();pauseMotion();dialog?.querySelector('video')?.pause()}})
 window.addEventListener('pagehide',stop)
})()
