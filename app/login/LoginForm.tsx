"use client";

import { useActionState } from "react";
import { login } from "./actions";

export default function LoginForm({ configured,admin=false,mfa=false }: { configured: boolean;admin?:boolean;mfa?:boolean }) {
  const [state, action, pending] = useActionState(login, { error: "" });
  return <form action={action} className="access-form">
    {admin&&<input type="hidden" name="next" value="admin"/>}
    <label htmlFor="access-code">Studio access code</label>
    <input id="access-code" name="code" type="password" autoComplete="current-password" placeholder="Enter your access code" maxLength={256} required aria-describedby="access-status" disabled={pending || !configured}/>
    {mfa&&<div className="access-mfa"><label htmlFor="studio-otp">Authenticator code</label><input id="studio-otp" name="otp" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} placeholder="6-digit code" required aria-describedby="access-status" disabled={pending || !configured}/></div>}
    <p className="access-error" id="access-status" role="status">{configured ? state.error : "Studio access is being connected. Please try again shortly."}</p>
    <button type="submit" disabled={pending || !configured}>{pending ? "Opening…" : admin?"Enter Admin":"Enter Studio"}<span aria-hidden="true">→</span></button>
    <p className="access-note">Private access · Authorized staff only.</p>
  </form>;
}
