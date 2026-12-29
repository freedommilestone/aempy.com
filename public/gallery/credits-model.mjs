// Integer-cent illustrative model. These are demo balances, not money or a
// substitute for an authenticated, transactional server-side financial ledger.
export const MODELS = ['split', 'recharge']
export const PACKS = [500, 1000, 2000]
export const COMMENT_PRICES = [0, 50, 100, 300]
export const MAX_BALANCE = 5000
export const usd = cents => (cents < 0 ? '-' : '') + '$' + (Math.abs(cents) / 100).toFixed(2)
export function quote(model, credits) {
  if (!MODELS.includes(model) || !PACKS.includes(credits)) throw Error('Choose a valid test recharge.')
  const serviceFee = model === 'recharge' ? Math.round(credits * 20 / 100) : 0
  const charge = credits + serviceFee
  const processing = Math.round(charge * 29 / 1000) + 30
  const creator = model === 'split' ? Math.round(credits * 70 / 100) : credits
  return { credits, serviceFee, charge, processing, creator, contribution: charge - creator - processing }
}
export function initialWallet(model) {
  if (!MODELS.includes(model)) throw Error('Invalid model.')
  return { model, balance: 0, paid: 0, processing: 0, serviceFees: 0, platformShare: 0, creator: 0, entries: [] }
}
export function recharge(wallet, credits) {
  const q = quote(wallet.model, credits)
  if (wallet.balance + credits > MAX_BALANCE) throw Error('Balance limit is 5,000 test credits.')
  return { ...wallet, balance: wallet.balance + credits, paid: wallet.paid + q.charge, processing: wallet.processing + q.processing, serviceFees: wallet.serviceFees + q.serviceFee, entries: [...wallet.entries, { kind: 'recharge', credits, ...q }] }
}
export function spend(wallet, credits, message, post = '') {
  if (!COMMENT_PRICES.includes(credits)) throw Error('Choose a valid comment level.')
  if (typeof message !== 'string' || !message.trim() || message.trim().length > 400) throw Error('Write a comment of 1–400 characters.')
  if (wallet.balance < credits) throw Error('Not enough credits. Recharge to continue.')
  const creator = wallet.model === 'split' ? Math.round(credits * 70 / 100) : credits
  return { ...wallet, balance: wallet.balance - credits, creator: wallet.creator + creator, platformShare: wallet.platformShare + credits - creator, entries: [...wallet.entries, { kind: 'comment', credits, creator, message: message.trim(), post }] }
}
export function contribution(wallet) { return wallet.serviceFees + wallet.platformShare - wallet.processing }
export function restore(model, events) {
  let wallet = initialWallet(model)
  if (!Array.isArray(events) || events.length > 1000) return wallet
  try {
    for (const e of events) {
      if (e.kind === 'recharge') wallet = recharge(wallet, e.credits)
      else if (e.kind === 'comment') wallet = spend(wallet, e.credits, e.message, e.post)
      else throw Error('Invalid event.')
    }
    return wallet
  } catch { return initialWallet(model) }
}
