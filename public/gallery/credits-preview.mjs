import { MODELS, PACKS, COMMENT_PRICES, usd, quote, initialWallet, recharge, spend, contribution, restore, MAX_BALANCE } from './credits-model.mjs'
const $ = id => document.getElementById(id)
const params = new URLSearchParams(location.search)
const post = /^[\w-]{1,90}$/.test(params.get('post') || '') ? params.get('post') : ''
const back = params.get('returnTo')
if (back && /^\/(?:watch|articles)\/[\w-]+(?:\?comments=[\w-]+)?$/.test(back)) { $('back').href = back; $('back').textContent = '← Back to post' }
if (post) $('post-context').textContent = 'Preview a comment for post ' + post + '. Nothing is published.'
const key = model => 'aempy-credit-demo-v1-' + model
function getWallet(model) { try { return restore(model, JSON.parse(localStorage.getItem(key(model)) || '[]')) } catch { return initialWallet(model) } }
let model = 'split', pack = 500, price = 50, wallet = getWallet(model)
function save(next) { wallet = next; try { localStorage.setItem(key(model), JSON.stringify(wallet.entries)) } catch {} }
function message(text) { $('status').textContent = text }
const levels = ['Free', 'Regular', 'Highlighted', 'Premium']
function button(container, text, subtext, selected, action) {
  const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-pressed', String(selected));
  const title = document.createElement('strong'); title.textContent = text; const small = document.createElement('small'); small.textContent = subtext;
  b.append(title, small); b.onclick = action; container.append(b)
}
function render() {
  document.querySelectorAll('[data-model]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.model === model)))
  $('balance').textContent = wallet.balance.toLocaleString('en-US');
  $('packs').replaceChildren(); PACKS.forEach(p => { const q = quote(model,p); button($('packs'), p.toLocaleString('en-US'), usd(q.charge) + ' total', p === pack, () => { pack = p; render() }) })
  const q = quote(model,pack);
  $('quote-credits').textContent = q.credits.toLocaleString('en-US'); $('quote-service').textContent = usd(q.serviceFee); $('quote-total').textContent = usd(q.charge); $('quote-processor').textContent = usd(q.processing)
  $('recharge').disabled = wallet.balance + pack > MAX_BALANCE
  $('recharge').textContent = $('recharge').disabled ? 'Demo balance limit reached' : 'Simulate ' + usd(q.charge) + ' recharge'
  $('tiers').replaceChildren(); COMMENT_PRICES.forEach((p,i) => button($('tiers'),levels[i],p === 0 ? 'No credits' : p + ' credits · ' + usd(p),p === price,() => { price=p; render() }))
  $('price').textContent = price; $('creator-price').textContent = usd(model === 'split' ? Math.round(price * 70 / 100) : price)
  $('send').disabled = wallet.balance < price; $('send').textContent = wallet.balance < price ? 'Recharge to continue' : price ? 'Preview comment · ' + price + ' credits' : 'Preview free comment'
  for(const [id,cents] of Object.entries({paid:wallet.paid,earnings:wallet.creator,fees:wallet.serviceFees,share:wallet.platformShare,processing:wallet.processing,unspent:wallet.balance,contribution:contribution(wallet)})) $(id).textContent=usd(cents)
  const history=$('history'); history.replaceChildren();
  if(!wallet.entries.length) { const p=document.createElement('p');p.className='muted';p.textContent='Your test transactions will appear here.';history.append(p) }
  for(const e of [...wallet.entries].reverse()) {
    const block=document.createElement('div');block.className='entry'; const amount=document.createElement('span');amount.className='amount';amount.textContent=(e.kind==='recharge'?'+':'−')+e.credits+' credits';const heading=document.createElement('strong');heading.textContent=e.kind==='recharge'?'Simulated recharge':'Private comment preview';block.append(amount,heading);
    const detail=document.createElement('small');detail.textContent=e.kind==='recharge'?usd(e.charge)+' mock charge · '+usd(e.processing)+' estimated processing':usd(e.creator)+' modeled creator earnings';block.append(detail);
    if(e.kind==='comment'){const p=document.createElement('p');p.textContent=e.message;block.append(p)}history.append(block)
  }
}
for(const b of document.querySelectorAll('[data-model]')) b.onclick=()=>{if(!MODELS.includes(b.dataset.model))return; model=b.dataset.model;wallet=getWallet(model);message('Switched to a separate demo balance.');render()}
$('recharge').onclick=()=>{try{save(recharge(wallet,pack));message('Simulated recharge added '+pack+' credits. No card was charged.');render()}catch(e){message(e.message)}}
$('comment-form').onsubmit=e=>{e.preventDefault();try{save(spend(wallet,price,$('comment').value,post));$('comment').value='';message('Private preview saved. No public or paid comment was posted.');render()}catch(e){message(e.message)}}
$('reset').onclick=()=>{save(initialWallet(model)); message('Only this model’s demo history has been reset.');render()}
render()
