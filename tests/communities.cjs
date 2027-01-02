// Exercise server API, private store, SSR and admin actions without production data.
const ts=require('typescript'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict')
const db=new Map(),mods=new Map(),identity={owner:{id:'owner-private-uuid',name:'Indie Creator',username:'indie_creator'},member:{id:'member-private-uuid',name:'First Member',username:'first_member'},other:{id:'other-private-uuid',name:'Other Person',username:'other_person'},teen:{id:'teen-private-uuid',name:'Young Person',username:'young_person'},teen2:{id:'teen2-private-uuid',name:'Peer',username:'peer'}}
const hash=require('node:crypto').createHash
const publicId=id=>hash('sha256').update(id).digest('hex')
let studio=false,writes=0,failNext=false,shelfReads=0,slowPreview=false
const blob={get:async k=>{if(k==='community/interest-library-v1.json')shelfReads++;return db.has(k)?{stream:db.get(k).data,blob:{etag:db.get(k).etag}}:null},put:async(k,data,opts)=>{assert.equal(opts.access,'private');if(failNext){failNext=false;throw Error('conflict')}assert.equal(opts.ifMatch,db.get(k)?.etag);db.set(k,{data,etag:'v'+(++writes)})}}
function load(file){
 file=path.resolve(file);if(mods.has(file))return mods.get(file)
 const out={};mods.set(file,out)
 new Function('require','exports',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText)(name=>{
  if(name==='@/lib/private-storage')return blob
  if(name==='server-only')return {}
  if(name.endsWith('/member'))return {verifiedProfile:async req=>{const user=identity[req.headers.get('authorization')?.slice(7)];return user?{user:{id:user.id},profile:{displayName:user.name,username:user.username}}:null}}
  if(name.endsWith('/age-session'))return {memberAudience:async req=>['Bearer teen','Bearer teen2'].includes(req.headers.get('authorization'))?'teen':req.headers.has('authorization')?'adult':'guest',readAudience:()=> 'guest'}
  if(name.endsWith('/public-profile'))return {profileIdFromUser:publicId,getPublicProfile:async id=>({publicId:id,displayName:'Member',username:'member'}),getPublicProfileCards:async ids=>{assert.ok(ids.length<=30,'profile lookup batch bounded');if(slowPreview)await new Promise(r=>setTimeout(r,1600));return ids.map(id=>({id,name:'Member',username:'member',avatar:'/profile-avatar/'+id+'?v=1'}))}}
  if(name.endsWith('/game-directory'))return {readDirectory:async()=>({available:true,games:[{id:'test-game',name:'Test Game',genre:'RPG'},{id:'other-game',name:'Other Game',genre:'Action'},{id:'grand-theft-auto-vi',name:'Grand Theft Auto VI',genre:'Action'}]})}
  if(name.endsWith('/media-directory'))return {mediaTitles:[{id:'test-show',name:'Test Show'},{id:'one-piece',name:'One Piece'}],mediaPath:t=>'/entertainment/title/'+t.id,mediaType:()=> 'Anime'}
  if(name.endsWith('.json'))return require(path.resolve(path.dirname(file),name))
  if(name.endsWith('/studio-auth'))return {hasStudioSession:async()=>studio}
  if(name.startsWith('.'))return load(path.resolve(path.dirname(file),name)+'.ts')
  return require(name)
 },out);return out
}
const api=load('app/communities/api/route.ts'),model=load('lib/communities.ts'),pages=load('lib/communities-page.ts'),admin=load('app/studio/communities/route.ts')
const origin='https://www.aempy.com'
async function call(who,x,requestOrigin=origin){
 const r=await api.POST(new Request(origin+'/communities/api',{method:'POST',headers:{'Content-Type':'application/json',Origin:requestOrigin,...(who?{Authorization:'Bearer '+who}:{})},body:JSON.stringify(x)}));return {status:r.status,data:await r.json()}
}
const base={action:'create',slug:'indie-devs',name:'Indie Devs',description:'A real group for developers to discuss original games.',rules:'Be kind and respect intellectual property.',category:'Gaming',mode:'free',accept:true}
;(async()=>{
 assert.equal((await call(null,base)).status,401)
 assert.equal((await call('teen',base)).status,403)
 assert.equal((await call('owner',base,'https://not-aempy.test')).status,403)
 assert.equal((await call('owner',{...base,slug:'api'})).status,400)
 assert.equal((await call('owner',{...base,accept:false})).status,400)
 failNext=true
 let r=await call('owner', {...base,owner:{id:'spoofed-owner'},members:[{id:'spoofed-member',role:'owner'}]})
 assert.equal(r.status,200);assert.equal(r.data.community.owner.id,publicId(identity.owner.id));assert.equal(r.data.community.memberCount,1)
 assert.equal((await call('member',base)).status,409)
 let html=await(await pages.communitiesPage('guest')).text()
 assert.ok(!html.includes('Indie Devs'))
 assert.ok(!html.includes('About communities &amp; parties'),'directory omits redundant help disclosure')
 assert.ok(html.includes('partyCreateBanner'),'create party banner remains')
 html=await(await pages.communitiesPage('adult')).text();assert.ok(html.includes('Indie Devs'))
 assert.equal((await pages.communityPage('indie-devs','guest')).status,404)
 assert.equal((await pages.communityPage('indie-devs','adult')).headers.get('x-robots-tag'),'noindex, follow')
 assert.equal((await call('member',{action:'post',slug:base.slug,title:'Spoof',body:'PRIVATE unauthorized'})).status,403)
 assert.equal((await call('member',{action:'join',slug:base.slug,role:'owner'})).data.community.role,'member')
 assert.equal((await call('member',{action:'join',slug:base.slug})).data.community.memberCount,2)
 const posted=await call('owner',{action:'post',slug:base.slug,title:'Member-only guide',body:'SECRET_PRIVATE_TEXT <script>alert(1)</script>'})
 const postId=posted.data.community.posts[0].id
 assert.equal(posted.data.community.discussionCursor,null)
 assert.equal((await call('member',{action:'read',slug:base.slug})).data.community.discussionCursor,postId)
 assert.equal((await call('member',{action:'mine'})).data.communities[0].unreadDiscussions,1)
 assert.equal((await call('owner',{action:'mine'})).data.communities[0].unreadDiscussions,0)
 assert.equal((await call('other',{action:'read',slug:base.slug})).data.community.discussionCursor,undefined)
 assert.equal((await call('other',{action:'readDiscussions',slug:base.slug,through:postId})).status,403)
 assert.equal((await call('member',{action:'readDiscussions',slug:base.slug,through:'bogus'})).status,400)
 assert.equal((await call('member',{action:'readDiscussions',slug:base.slug,through:postId})).data.unreadDiscussions,0)

 assert.equal((await call('member',{action:'post',slug:base.slug,replyTo:postId,body:'Secret member reply'})).data.community.posts.length,2)
 const replyCursor=(await call('owner',{action:'read',slug:base.slug})).data.community.discussionCursor
 assert.notEqual(replyCursor,postId)
 assert.equal((await call('owner',{action:'mine'})).data.communities[0].unreadDiscussions,1)
 // A delayed acknowledgement of an older page cannot clear a newer reply.
 assert.equal((await call('owner',{action:'readDiscussions',slug:base.slug,through:postId})).data.unreadDiscussions,1)
 assert.equal((await call('owner',{action:'readDiscussions',slug:base.slug,through:replyCursor})).data.unreadDiscussions,0)
 const oldWrites=writes
 assert.equal((await call('owner',{action:'readDiscussions',slug:base.slug,through:postId})).data.unreadDiscussions,0)
 assert.equal(writes,oldWrites)

 assert.equal((await call('other',{action:'read',slug:base.slug})).data.community.posts.length,0)
 assert.equal((await call('member',{action:'read',slug:base.slug})).data.community.posts.length,2)
 assert.equal((await call('member',{action:'read',slug:base.slug})).data.community.members.length,0)
 assert.equal((await call('member',{action:'memberRole',slug:base.slug,memberId:publicId(identity.member.id),role:'moderator'})).status,403)
 assert.equal((await call('member',{action:'removePost',slug:base.slug,postId})).status,403)
 assert.equal((await call('owner',{action:'memberRole',slug:base.slug,memberId:publicId(identity.member.id),role:'moderator'})).status,200)
 assert.equal((await call('member',{action:'read',slug:base.slug})).data.community.members.length,2)
 assert.equal((await call('member',{action:'report',slug:base.slug,postId,reason:'Copyright concern'})).status,200)
 assert.equal((await call('member',{action:'report',slug:base.slug,postId,reason:'Copyright concern'})).status,200)
 assert.equal((await call('owner',{action:'read',slug:base.slug})).data.community.reports.length,1)
 assert.equal((await admin.GET()).status,303)
 studio=true
 html=await(await admin.GET()).text();assert.ok(html.includes('SECRET_PRIVATE_TEXT &lt;script&gt;alert(1)&lt;/script&gt;'));assert.ok(!html.includes('member-private-uuid'))
 let c=(await model.readCommunities()).state.communities[0]
 assert.equal((await model.moderateCommunity(c.slug,'approve','',c.updated-1)).status,409)
 assert.equal((await model.moderateCommunity(c.slug,'approve','',c.updated)).status,200)
 let res=await pages.communityPage(c.slug,'guest');html=await res.text();assert.equal(res.status,200);assert.equal(res.headers.get('x-robots-tag'),null);assert.ok(html.includes('Indie Devs'))
 for(const secret of ['SECRET_PRIVATE_TEXT','Secret member reply','First Member','member-private-uuid','owner-private-uuid','first_member'])assert.ok(!html.includes(secret),secret)
 fs.writeFileSync('/tmp/aempy-community-detail.html',html)
 html=await(await pages.communitiesPage('guest')).text();assert.ok(html.includes('/communities/indie-devs'));fs.writeFileSync('/tmp/aempy-community-directory.html',html)
 assert.equal((await call('member',{action:'removePost',slug:c.slug,postId})).data.community.posts.length,0)
 assert.equal((await call('owner',{action:'removeMember',slug:c.slug,memberId:publicId(identity.member.id)})).status,200)
 assert.equal((await call('member',{action:'join',slug:c.slug})).status,403)
 assert.equal((await call('owner',{action:'settings',slug:c.slug,...base,action:'settings',mode:'paid',priceCents:500})).data.community.mode,'free')
 assert.equal((await pages.communityPage(c.slug,'guest')).status,404)
 assert.equal((await call('owner',{action:'archive',slug:c.slug,value:true})).status,200)
 assert.equal((await call('other',{action:'read',slug:c.slug})).status,404)
 assert.equal((await call('owner',{action:'archive',slug:c.slug,value:false})).status,200)
 const paid={...base,slug:'paid-devs',name:'Paid Devs',mode:'paid',priceCents:500}
 assert.equal((await call('owner',{...paid,priceCents:99})).status,400)
 assert.equal((await call('owner',paid)).data.community.checkoutAvailable,false)
 assert.equal((await call('other',{action:'join',slug:'paid-devs',paid:true,receipt:'spoofed',paymentStatus:'paid'})).status,409)
 assert.equal((await call('other',{action:'post',slug:'paid-devs',title:'Bypass',body:'attempt to bypass'})).status,403)
 assert.equal((await model.moderateCommunity(c.slug,'hide','',0)).status,200)
 assert.equal((await call('owner',{action:'post',slug:c.slug,title:'Restricted',body:'not allowed'})).status,403)
 assert.equal((await pages.communityPage(c.slug,'adult')).status,404)
 assert.equal((await model.moderateCommunity(c.slug,'restore','',0)).status,200)
 assert.equal((await pages.communityPage(c.slug,'guest')).status,404)
 // Title membership derives from the badge store: existing private badges
 // are never included or exposed until the verified adult explicitly shares.
 const library=load('lib/interest-library.ts'),titleKey='game:test-game',show='show:test-show'
 const owner=publicId(identity.owner.id),member=publicId(identity.member.id),other=publicId(identity.other.id)
 await library.editLibrary(owner,'adult',{action:'add',key:titleKey,visible:true})
 await library.editLibrary(member,'adult',{action:'add',key:titleKey,visible:false})
 assert.equal((await call('owner',{action:'mine'})).data.titleCommunities[0].key,titleKey)
 const solo=(await call('owner',{action:'mine',withMemberPreviews:true})).data.memberPreviews[titleKey];assert.equal(solo.memberCount,0);assert.deepEqual(solo.people,[])
 const soloRoster=(await call('owner',{action:'roster',titleKey})).data;assert.equal(soloRoster.memberCount,0);assert.deepEqual(soloRoster.people,[])
 assert.equal((await call('member',{action:'mine'})).data.titleCommunities.length,0)
 assert.equal((await call('teen',{action:'title',titleKey})).data.privateMembership,true)
 let d=await call('owner',{action:'title',titleKey});assert.equal(d.data.joined,true);assert.equal(d.data.memberCount,1);assert.equal(d.data.people.length,0)
 assert.equal((await call('member',{action:'joinTitle',titleKey})).status,400)
 const party={...base,action:'createParty',slug:'test-party',name:'Private Test Party',titleKey,visibility:'invite'}
 assert.equal((await call('member',party)).status,403)
 assert.equal((await call('owner',{...party,titleKey:'game:other-game'})).status,403)
 assert.equal((await call('owner',party)).status,200)
 assert.equal((await call('other',{action:'read',slug:party.slug})).status,404)
 assert.equal((await call('other',{action:'join',slug:party.slug})).status,404)
 assert.equal((await call('other',{action:'title',titleKey})).data.parties.length,0)
 assert.ok(!(await (await pages.communitiesPage('adult')).text()).includes(party.name))
 assert.ok(!(await (await pages.titleCommunityPage(titleKey,'adult')).text()).includes(party.name))
 assert.equal((await pages.communityPage(party.slug,'adult')).status,404)
 d=await call('member',{action:'joinTitle',titleKey,confirm:true});assert.equal(d.data.joined,true);assert.equal(d.data.memberCount,2)
 assert.equal((await call('member',{action:'read',slug:party.slug})).status,404)
 await library.editLibrary(member,'adult',{action:'invites',value:true})
 assert.equal((await call('owner',{action:'invite',slug:party.slug,target:member})).status,200)
 assert.equal((await call('member',{action:'mine'})).data.invitations[0].slug,party.slug)
 assert.equal((await call('other',{action:'mine'})).data.invitations.length,0)
 assert.equal((await call('member',{action:'read',slug:party.slug})).data.community.invited,true)
 const joinedParty=await call('member',{action:'join',slug:party.slug});assert.equal(joinedParty.data.community.role,'member');assert.equal(joinedParty.data.community.members.length,2)
 assert.equal((await call('member',{action:'post',slug:party.slug,title:'Game tonight',body:'Meet at the usual time.'})).status,200)
 // Party schedules are member-only, use server-derived actor and one RSVP
 // per member, and survive old records without a separate table.
 const when=Date.now()+3*86400000
 const eventInput={action:'schedulePlayDate',slug:party.slug,name:'Private raid night',start:when,duration:90,format:'online'}
 assert.equal((await call(null,eventInput)).status,401)
 assert.equal((await call('teen',eventInput)).status,404)
 assert.equal((await call('other',eventInput)).status,404)
 assert.equal((await call('member',{...eventInput,start:Date.now()-1000})).status,400)
 assert.equal((await call('member',{...eventInput,duration:12})).status,400)
 assert.equal((await call('member',{...eventInput,format:'spoofed'})).status,400)
 let event=(await call('member',eventInput)).data.community.playDates[0]
 assert.equal(event.organizer,identity.member.name);assert.equal(event.going,1);assert.equal(event.response,'going')
 assert.equal(event.start,when);assert.equal(event.duration,90)
 assert.equal((await call('owner',{action:'mine'})).data.communities.find(c=>c.slug===party.slug).nextPlayDate.start,when)
 assert.ok(!(await (await pages.communitiesPage('adult')).text()).includes(event.name))
 assert.ok(!(await (await pages.titleCommunityPage(titleKey,'adult')).text()).includes(event.name))
 assert.ok(!JSON.stringify((await call('other',{action:'title',titleKey})).data).includes(event.name))
 const dateRef={slug:party.slug,playDateId:event.id,updated:event.updated}
 let response=(await call('owner',{action:'respondPlayDate',...dateRef,choice:'maybe'})).data.community.playDates[0]
 assert.equal(response.maybe,1);assert.equal(response.response,'maybe')
 response=(await call('owner',{action:'respondPlayDate',...dateRef,choice:'going'})).data.community.playDates[0]
 assert.equal(response.going,2);assert.equal(response.maybe,0);assert.equal(response.response,'going')
 assert.equal((await call('owner',{action:'respondPlayDate',...dateRef,choice:null})).data.community.playDates[0].going,1)
 assert.equal((await call('member',{action:'cancelPlayDate',...dateRef})).status,400)
 event=(await call('owner',{...eventInput,action:'editPlayDate',...dateRef,start:when+3600000})).data.community.playDates[0]
 assert.equal(event.going,0,'Reschedule resets previous RSVPs')
 assert.equal((await call('owner',{action:'respondPlayDate',...dateRef,choice:'going'})).status,409)
 assert.equal((await call('member',{action:'respondPlayDate',...dateRef,updated:event.updated,choice:'going'})).data.community.playDates[0].going,1)
 assert.equal((await call('member',{action:'report',slug:party.slug,playDateId:event.id,reason:'Other policy concern'})).status,200)
 assert.equal((await call('other',{action:'report',slug:party.slug,playDateId:event.id,reason:'Other policy concern'})).status,404)
 let studioHtml=await(await admin.GET()).text()
 assert.ok(studioHtml.includes('Private raid night'));assert.ok(studioHtml.includes('Hide reported play date'))
 assert.equal((await model.moderateCommunity(party.slug,'hidePlayDate',event.id,event.updated-1)).status,409)
 assert.equal((await model.moderateCommunity(party.slug,'hidePlayDate',event.id,event.updated)).status,200)
 assert.equal((await call('owner',{action:'read',slug:party.slug})).data.community.playDates.length,0)
 const cancelled=(await call('owner',{...eventInput,name:'Cancelled fixture'})).data.community.playDates[0]
 assert.equal((await call('member',{action:'cancelPlayDate',slug:party.slug,playDateId:cancelled.id,updated:cancelled.updated,confirm:true})).status,403)
 assert.equal((await call('owner',{action:'cancelPlayDate',slug:party.slug,playDateId:cancelled.id,updated:cancelled.updated,confirm:true})).data.community.playDates[0].cancelled,true)
 assert.equal((await call('owner',{action:'mine'})).data.communities.find(c=>c.slug===party.slug).nextPlayDate,null)
 const active=(await call('owner',{...eventInput,name:'Upcoming fixture'})).data.community.playDates.find(d=>!d.cancelled)
 assert.equal((await call('member',{action:'respondPlayDate',slug:party.slug,playDateId:active.id,updated:active.updated,choice:'going'})).data.community.playDates.find(d=>d.id===active.id).going,2)

 assert.equal((await call('other',{action:'read',slug:party.slug})).status,404)
 d=await call('member',{action:'leaveTitle',titleKey,confirm:true});assert.equal(d.data.joined,false);assert.equal(d.data.hasPrivateBadge,true);assert.equal(d.data.memberCount,1)
 assert.equal((await call('member',{action:'read',slug:party.slug})).data.community.role,'member','Explicitly joined private party is independent of badge visibility')
 assert.equal((await call('member',{action:'leave',slug:party.slug})).status,200);assert.equal((await call('member',{action:'read',slug:party.slug})).status,404)
 assert.equal((await call('owner',{action:'read',slug:party.slug})).data.community.playDates.find(d=>d.id===active.id).going,1)
 const pub={...party,slug:'test-public-party',name:'Public Test Party',visibility:'public'}
 assert.equal((await call('owner',pub)).status,200);assert.equal((await call('member',{action:'join',slug:pub.slug})).status,403)
 await library.editLibrary(member,'adult',{action:'visibility',key:titleKey,visible:true})
 assert.equal((await call('member',{action:'join',slug:pub.slug})).status,200)
 d=await call('owner',{action:'joinTitle',titleKey:show,confirm:true});assert.equal(d.data.joined,true);assert.equal(d.data.title.kind,'show')
 const newMembership=(await library.ownLibrary(owner,'adult')).entries.find(t=>t.key===show)
 assert.ok(newMembership.visible&&!newMembership.badgeHref)
 assert.equal(await library.sharedBadge(library.badgeThread(owner,show,newMembership.version)),null)
 assert.equal((await call('owner',{action:'title',titleKey:show,summary:true})).data.joined,true)
 assert.equal((await call('owner',{action:'title',titleKey:show,summary:true})).data.people,undefined)
 assert.equal((await call('teen',{action:'joinTitle',titleKey:show,confirm:true,summary:true})).data.joined,true)
 const writeCount=writes;assert.equal((await call('owner',{action:'joinTitle',titleKey:show,confirm:true,summary:true})).data.joined,true);assert.equal(writes,writeCount)
 await library.editLibrary(owner,'adult',{action:'delete',key:show})
 assert.ok(!(await call('owner',{action:'mine'})).data.titleCommunities.some(t=>t.key===show))
 await library.editLibrary(member,'adult',{action:'delete',key:titleKey})
 assert.equal((await call('member',{action:'title',titleKey})).data.joined,false)
 assert.equal((await call('member',{action:'title',titleKey})).data.hasPrivateBadge,false)
 assert.equal((await call('member',{action:'read',slug:pub.slug})).data.community.role,'member')
 await library.editLibrary(member,'adult',{action:'add',key:titleKey,visible:false})
 assert.equal((await call('member',{action:'title',titleKey})).data.hasPrivateBadge,true)
 assert.equal((await call('member',{action:'title',titleKey})).data.joined,false)
 await library.editLibrary(member,'adult',{action:'visibility',key:titleKey,visible:true})
 assert.equal((await call('member',{action:'title',titleKey})).data.joined,true)
 // Member previews are requested only on the signed-in Communities page.
 // Hidden activity and unrelated title interests never enter previews/rosters.
 await library.editLibrary(other,'adult',{action:'add',key:titleKey,visible:false})
 for(let i=1;i<=33;i++)assert.equal((await library.setTitleMembership(i.toString(16).padStart(64,'0'),titleKey,true)).status,200)
 const beforeMine=shelfReads
 const minePreview=await call('owner',{action:'mine',withMemberPreviews:true})
 assert.equal(shelfReads-beforeMine,1,'membership list and previews share one shelf snapshot')
 const preview=minePreview.data.memberPreviews[titleKey]
 assert.equal(preview.memberCount,34);assert.equal(preview.people.length,4)
 assert.ok(preview.people.every(p=>p.id!==owner&&p.id!==other&&p.avatar.startsWith('/profile-avatar/')))
 slowPreview=true
 const slow=await call('owner',{action:'mine',withMemberPreviews:true})
 slowPreview=false
 assert.equal(slow.status,200);assert.ok(slow.data.titleCommunities.some(t=>t.key===titleKey));assert.equal(slow.data.memberPreviews,null,'optional avatar timeout must not hide communities')
 assert.equal((await call('owner',{action:'mine'})).data.memberPreviews,undefined)
 assert.equal((await call('other',{action:'mine',withMemberPreviews:true})).data.memberPreviews[titleKey],undefined)
 assert.equal((await call(null,{action:'roster',titleKey})).status,401)
 assert.equal((await call('teen',{action:'roster',titleKey})).status,403)
 assert.equal((await call('other',{action:'roster',titleKey})).status,403)
 assert.equal((await call('owner',{action:'roster',titleKey,after:'bad'})).status,400)
 const r1=(await call('owner',{action:'roster',titleKey})).data
 assert.equal(r1.memberCount,34);assert.equal(r1.people.length,30);assert.ok(r1.nextCursor)
 const r2=(await call('owner',{action:'roster',titleKey,after:r1.nextCursor})).data
 assert.equal(r2.people.length,4);assert.equal(r2.nextCursor,null)
 const ids=[...r1.people,...r2.people].map(p=>p.id)
 assert.equal(new Set(ids).size,34);assert.ok(!ids.includes(owner)&&ids.includes(member)&&!ids.includes(other))
 await library.setTitleMembership(member,titleKey,false)
 assert.equal((await call('member',{action:'roster',titleKey})).status,403)
 // Minimal creation generates a unique slug and default text; optional
 // member limit includes the owner and is enforced inside conditional writes.
 const short={action:'createParty',titleKey,name:'Friday friends',visibility:'public',mode:'free',accept:true,maxMembers:2}
 const limited=await call('owner',short);assert.equal(limited.status,200);assert.equal(limited.data.community.maxMembers,2);assert.ok(limited.data.community.description)
 const limitedSlug=limited.data.community.slug
 assert.equal((await call('owner',{...short,maxMembers:0})).status,400)
 assert.equal((await call('member',{action:'joinTitle',titleKey,confirm:true})).status,200)
 assert.equal((await call('member',{action:'join',slug:limitedSlug})).data.community.full,true)
 await call('other',{action:'joinTitle',titleKey,confirm:true})
 assert.equal((await call('other',{action:'join',slug:limitedSlug})).status,409)
 assert.equal((await call('member',{action:'join',slug:limitedSlug})).status,200)
 const values={action:'settings',slug:limitedSlug,name:short.name,description:limited.data.community.description,rules:limited.data.community.rules,category:'Gaming',accept:true}
 assert.equal((await call('owner',{...values,maxMembers:1})).status,400)
 assert.equal((await call('owner',{...values,maxMembers:null})).data.community.maxMembers,null)
 assert.equal((await call('other',{action:'join',slug:limitedSlug})).status,200)
 // Eligible teen accounts create free, private-to-peers groups. No adult or
 // guest can discover them, and unreviewed UGC/in-person events stay gated.
 const teen=publicId(identity.teen.id)
 assert.equal((await call('teen',{action:'joinTitle',titleKey,confirm:true})).data.joined,true)
 assert.equal((await library.publicLibrary(teen)).entries.length,0)
 assert.equal((await call('teen',{action:'mine',withMemberPreviews:true})).data.privateMembership,true)
 assert.equal((await call('teen',{action:'mine',withMemberPreviews:true})).data.memberPreviews,undefined)
 assert.equal((await call('teen',{...short,mode:'paid',priceCents:500})).status,403)
 const youth=await call('teen',{...short,maxMembers:null,name:'Peer game session'})
 assert.equal(youth.status,200);assert.equal(youth.data.community.onlineOnly,true)
 const youthSlug=youth.data.community.slug
 assert.equal((await call('owner',{action:'read',slug:youthSlug})).status,404)
 assert.equal((await call('teen',{action:'read',slug:limitedSlug})).status,404)
 assert.equal((await pages.communityPage(youthSlug,'guest')).status,404)
 assert.equal((await call('teen',{action:'post',slug:youthSlug,title:'Hello',body:'Hello friends'})).status,403)
 assert.equal((await call('teen',{action:'schedulePlayDate',slug:youthSlug,name:'Meet',start:Date.now()+86400000,duration:60,format:'in-person'})).status,403)
 assert.equal((await call('teen',{action:'schedulePlayDate',slug:youthSlug,name:'Online game',start:Date.now()+86400000,duration:60,format:'online'})).status,200)
 await call('teen2',{action:'joinTitle',titleKey,confirm:true})
 assert.equal((await call('teen2',{action:'join',slug:youthSlug})).status,404)
 const youthRow=(await model.readCommunities()).state.communities.find(c=>c.slug===youthSlug)
 assert.equal((await model.moderateCommunity(youthSlug,'approve','',youthRow.updated)).status,200)
 assert.equal((await call('teen2',{action:'join',slug:youthSlug})).status,200)
 assert.equal((await call('owner',{action:'join',slug:youthSlug})).status,404)
 assert.ok(!(await (await pages.communitiesPage('guest')).text()).includes('Peer game session'))
 assert.ok(!(await call('owner',{action:'title',titleKey})).data.parties.some(p=>p.slug===youthSlug))
 assert.ok((await call('teen2',{action:'title',titleKey})).data.parties.some(p=>p.slug===youthSlug))
 fs.writeFileSync('/tmp/aempy-party-create-context.html',await(await pages.createCommunityPage('adult',titleKey)).text())
 fs.writeFileSync('/tmp/aempy-title-community-gta.html',await(await pages.titleCommunityPage('game:grand-theft-auto-vi','guest')).text())
 fs.writeFileSync('/tmp/aempy-title-community-show.html',await(await pages.titleCommunityPage('show:one-piece','guest')).text())
 fs.writeFileSync('/tmp/aempy-title-community.html',await(await pages.titleCommunityPage(titleKey,'guest')).text())
 console.log('Communities passed: verified adult gates, create, free join, private discussions and replies, roles, reports, admin review/version gating, archive/restore, removal, paid checkout fail-closed, SSR privacy.')
})().catch(e=>{console.error(e);process.exit(1)})
