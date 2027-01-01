"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { authenticateStudio, revokeStudioSession, SESSION_COOKIE, SESSION_SECONDS } from "../../lib/studio-auth";

export type LoginState={error:string};

export async function login(_previous:LoginState,form:FormData):Promise<LoginState>{
  const result=await authenticateStudio(form.get("code"),form.get("otp"),await headers());
  if(!result.ok){
    if(result.reason==="limited")return {error:"Too many sign-in attempts. Please try again in 15 minutes."};
    if(result.reason==="unavailable")return {error:"Studio sign-in is temporarily unavailable. Please try again shortly."};
    return {error:"Sign-in details aren't correct. Please try again."};
  }
  const jar=await cookies();
  jar.set(SESSION_COOKIE,result.token,{httpOnly:true,secure:process.env.NODE_ENV==="production"||!!process.env.VERCEL,sameSite:"lax",path:"/",maxAge:SESSION_SECONDS});
  redirect(form.get("next")==="admin"?"/admin":"/dashboard");
}
export async function logout(){
  await revokeStudioSession();
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}
