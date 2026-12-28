export type ChannelProfile = {
  bio: string
  location: string
  links: string[]
  showBio: boolean
  showLocation: boolean
  showLinks: boolean
}

export function parseProfile(value: unknown): ChannelProfile | null {
  if (!value || typeof value !== 'object') return null
  const p = value as Partial<ChannelProfile>
  if (typeof p.bio !== 'string' || p.bio.length > 500 ||
      typeof p.location !== 'string' || p.location.length > 100 ||
      !Array.isArray(p.links) || p.links.length > 5) return null
  const links = new Set<string>()
  for (const link of p.links) {
    if (typeof link !== 'string' || link.length > 500 || !/^https?:\/\//i.test(link)) return null
    try {
      const url = new URL(link)
      if (url.username || url.password || url.href.length > 500) return null
      links.add(url.href)
    } catch { return null }
  }
  return {
    bio: p.bio.trim(), location: p.location.trim(), links: [...links],
    showBio: p.showBio === true, showLocation: p.showLocation === true, showLinks: p.showLinks === true
  }
}

export function publicProfile(p?: ChannelProfile) {
  if (!p) return
  return {
    bio: p.showBio && p.bio || undefined,
    location: p.showLocation && p.location || undefined,
    links: p.showLinks && p.links.length ? p.links : undefined
  }
}
