// This switch exposes an isolated, non-monetary preview only. A production Vercel
// deployment cannot turn it on, even if the local demo flag is set by mistake.
export function creditsPreviewEnabled() {
  return process.env.VERCEL_ENV === 'preview' ||
    (process.env.VERCEL_ENV !== 'production' && process.env.AEMPY_CREDITS_DEMO === '1')
}
