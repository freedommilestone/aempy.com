import 'server-only'
import {htmlEscape as e} from './gallery-seo'
export const privateHeaders={'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'none'; style-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"}
export const redirectAdmin=()=>new Response(null,{status:303,headers:{...privateHeaders,Location:'/login?next=admin'}})
export function adminPage(title:string,content:string,status=200){
 return new Response('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>'+e(title)+' · Aempy</title><link rel="stylesheet" href="/gallery/admin.css"></head><body><header><a href="/admin" class="brand">aempy<span>.</span> <small>ADMIN</small></a><nav><a href="/dashboard">Studio</a><a href="/">View site</a><form method="post" action="/admin/logout"><button>Sign out</button></form></nav></header><main>'+content+'</main></body></html>',{status,headers:{...privateHeaders,'Content-Type':'text/html; charset=utf-8'}})
}
