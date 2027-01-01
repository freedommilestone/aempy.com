import type Stripe from 'stripe'

// This is a deliberate release interlock, not proof that a provider integration
// has been tested. Never set the flag automatically from checkout or a webhook.
export function checkoutAllowed(secret=process.env.STRIPE_SECRET_KEY){
 if(!secret||!process.env.STRIPE_COMMENT_WEBHOOK_SECRET||process.env.AEMPY_STORAGE_BACKEND==='vercel-readonly')return false
 if(secret.startsWith('sk_live_'))return process.env.VERCEL_ENV==='production'&&process.env.AEMPY_PAYMENT_HISTORY_RECONCILED==='yes'&&process.env.AEMPY_LIVE_CHECKOUT_VERIFIED==='yes'
 // Actual Stripe test checkouts are isolated from production (demo credits use
 // a separate implementation). An operator must explicitly configure a test deployment.
 return secret.startsWith('sk_test_')&&!productionPaymentMode()&&process.env.AEMPY_TEST_CHECKOUT==='enabled'&&process.env.AEMPY_TEST_STORAGE_ISOLATED==='yes'&&(process.env.AEMPY_STORAGE_BACKEND!=='supabase-fresh'||process.env.AEMPY_PAYMENT_HISTORY_RECONCILED==='yes')
}
export const productionPaymentMode=()=>process.env.VERCEL_ENV==='production'||!process.env.VERCEL_ENV&&process.env.NODE_ENV==='production'
export const referenceId=(x:unknown):string=>typeof x==='string'?x:x!==null&&typeof x==='object'&&'id' in x&&typeof x.id==='string'?x.id:''
export const paymentProducts=new Set(['aempy-comment','aempy-boost','aempy-game-ad'])
export type VerifiedPayment={session:Stripe.Checkout.Session;intent:Stripe.PaymentIntent;charge:Stripe.Charge;held:boolean}
export function verifyPayment(session:Stripe.Checkout.Session,expectedId:string,live:boolean):VerifiedPayment|null{
 if(session.id!==expectedId||session.livemode!==live||session.status!=='complete'||session.mode!=='payment'||session.payment_status!=='paid'||session.currency!=='usd'||!Number.isSafeInteger(session.amount_total)||session.amount_total!<100||session.amount_total!>50000||!Number.isSafeInteger(session.created)||session.created<1||session.created*1000>Date.now()+60000)return null
 const intent=session.payment_intent
 if(typeof intent!=='object'||!intent||intent.object!=='payment_intent'||!/^pi_[A-Za-z0-9_]+$/.test(intent.id)||intent.livemode!==live||intent.status!=='succeeded'||intent.currency!=='usd'||intent.amount!==session.amount_total||intent.amount_received!==session.amount_total)return null
 const charge=intent.latest_charge
 if(typeof charge!=='object'||!charge||charge.object!=='charge'||!/^ch_[A-Za-z0-9_]+$/.test(charge.id)||referenceId(charge.payment_intent)!==intent.id||charge.livemode!==live||charge.status!=='succeeded'||charge.paid!==true||charge.captured!==true||charge.currency!=='usd'||charge.amount!==session.amount_total||charge.amount_captured!==session.amount_total||!Number.isSafeInteger(charge.amount_refunded)||charge.amount_refunded<0||charge.amount_refunded>session.amount_total!||typeof charge.refunded!=='boolean'||typeof charge.disputed!=='boolean')return null
 return {session,intent,charge,held:charge.amount_refunded>0||charge.refunded||charge.disputed}
}
