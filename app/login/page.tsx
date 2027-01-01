import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AempyMark from "../components/AempyMark";
import { hasStudioSession, loginConfigured, studioMfaEnabled } from "../../lib/studio-auth";
import LoginForm from "./LoginForm";
import "./login.css";

export const metadata: Metadata = { title: "Log in — Aempy Studio", robots: { index: false, follow: false } };

export default async function LoginPage({searchParams}:{searchParams:Promise<{next?:string}>}) {
  const admin=(await searchParams).next==="admin";
  if (await hasStudioSession()) redirect(admin?"/admin":"/dashboard");
  return <main className="access-page">
    <a className="access-brand" href="/"><AempyMark/><span>Aempy</span></a>
    <section className="access-card">
      <p className="access-eyebrow">{admin?"PRIVATE ADMINISTRATION":"YOUR NEXT WORLD IS WAITING"}</p>
      <h1>{admin?<>Aempy<br/><em>administration.</em></>:<>Welcome back,<br/><em>storyteller.</em></>}</h1>
      <p className="access-description">A little idea. An extraordinary world.<br/>Step inside your creative studio.</p>
      <LoginForm configured={loginConfigured()} admin={admin} mfa={studioMfaEnabled()}/>
      <a className="access-back" href="/">← Back to Aempy</a>
    </section>
    <p className="access-footer">Create. Tell. Belong.</p>
  </main>;
}
