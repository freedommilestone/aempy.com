// Expose the demo link inside the discussion UI only in preview/local builds.
// Production viewers can use the isolated /credits lab from their account;
// it never creates payment sessions or publishes comments.
export function creditsPreviewEnabled() {
  return process.env.VERCEL_ENV === 'preview' ||
    (process.env.VERCEL_ENV !== 'production' && process.env.AEMPY_CREDITS_DEMO === '1')
}
