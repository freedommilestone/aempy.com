/* Shared navigation for individual video, short, and article pages. */
window.setupPostNavigation=(searchPosts)=>{
 const header=document.querySelector('header'),nav=header.querySelector('nav')
 document.body.classList.add('cleanPost')
 const glyph=(d)=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+d+'"/></svg>'
 const home=glyph('M3 10 12 3l9 7v11h-6v-7H9v7H3z')
 const discover=glyph('M3 9l2-3h14l2 3 1 9-3 2-4-4H9l-4 4-3-2 1-9zM7 10v4M5 12h4m5 0h1m2 0h1')
 const create=glyph('M12 5v14M5 12h14')
 const account=glyph('M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21v-2a8 8 0 0 1 8-6 8 8 0 0 1 8 6v2')
 nav.innerHTML='<a href="/">Home</a><a href="/games">Discover Games</a><a href="/creator-spotlight" class="secondaryNav">Creator Spotlight</a><a href="/newsletter" class="secondaryNav">Newsletter</a>'
 const createLink=document.createElement('a')
 createLink.className='postCreate';createLink.href='/?create=1'
 createLink.innerHTML=create+'<span>Create</span>'
 header.insertBefore(createLink,header.querySelector('.memberLink'))
 const search=header.querySelector('.search')
 search.removeAttribute('onclick')
 search.onclick=searchPosts||(()=>location.assign('/?search=1'))
 const menu=header.querySelector('.menu')
 menu.setAttribute('aria-expanded','false')
 menu.onclick=()=>menu.setAttribute('aria-expanded',String(nav.classList.toggle('open')))
 document.addEventListener('click',e=>{if(!header.contains(e.target)){nav.classList.remove('open');menu.setAttribute('aria-expanded','false')}})
 const mobile=document.createElement('nav')
 mobile.className='postBottomNav';mobile.setAttribute('aria-label','Main navigation')
 mobile.innerHTML='<a href="/">'+home+'<span>Home</span></a><a href="/games">'+discover+'<span>Discover</span></a><a class="postMobileCreate" href="/?create=1">'+create+'<span>Create</span></a><a href="/account">'+account+'<span>Account</span></a>'
 document.body.append(mobile)
}
