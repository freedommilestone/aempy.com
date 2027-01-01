import type { NextConfig } from "next";
import path from "path";

const header = (key: string, value: string) => ({ key, value });
const dev = process.env.NODE_ENV === 'development';

// Browser requests use exactly the configured project origin, not a wildcard
// for every Supabase project. Development fixtures may use a loopback URL.
function memberConnectSources() {
  try {
    const url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || '');
    if (url.username || url.password ||
        (url.protocol !== 'https:' &&
         !(dev && url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)))) return [];
    return [url.origin, url.origin.replace(/^http/, 'ws')];
  } catch { return []; }
}

// Exact, reviewed cover-art origins in the directory snapshots, plus Steam
// CDN variants, YouTube thumbnails and local/temporary image previews. Adding
// a new artwork source to the catalog must also review this allowlist.
const imageSources = [
  "'self'", 'data:', 'blob:',
  'https://*.steamstatic.com', 'https://*.ytimg.com', 'https://www.youtube.com',
  'https://static-cdn.jtvnw.net', 'https://is1-ssl.mzstatic.com',
  'https://assets.nintendo.com', 'https://assets.xboxservices.com',
  'https://cms-assets.xboxservices.com', 'https://image.api.playstation.com',
  'https://cdn.prod.website-files.com', 'https://godsunchained.com',
  'https://lumiterra.net', 'https://storage.googleapis.com', 'https://www.bigtime.gg',
  'https://dw9to29mmj727.cloudfront.net', 'https://images.squarespace-cdn.com',
  'https://lumiere-a.akamaihd.net', 'https://www.ghibli.jp', 'https://www.toei-animation.com',
];
const youtube = ['https://www.youtube.com', 'https://www.youtube-nocookie.com'];
const steam = 'https://*.steamstatic.com';
const scriptSources = ["'self'", 'https://www.youtube.com', 'https://s.ytimg.com'];

function publicPolicy(strictInline = false) {
  const scripts = [...scriptSources];
  // Next's current hydration and legacy gallery bootstraps/handlers still
  // require inline JS. Report-only is the migration target, not an assertion
  // that inline-script execution has been eliminated.
  if (!strictInline) scripts.push("'unsafe-inline'");
  if (dev) scripts.push("'unsafe-eval'"); // local Next dev/HMR only
  return [
    "default-src 'self'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "form-action 'self'",
    'script-src ' + scripts.join(' '),
    'script-src-attr ' + (strictInline ? "'none'" : "'unsafe-inline'"),
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    'img-src ' + imageSources.join(' '),
    'frame-src ' + youtube.join(' '),
    // Steam HLS fetches playlists/segments from its CDN and uses a local blob
    // worker. Supabase Auth and API calls use the exact project origin.
    "media-src 'self' blob: data: " + steam,
    "worker-src 'self' blob:",
    "connect-src 'self' " + [...memberConnectSources(), ...youtube, steam,
      ...(dev ? ['ws://localhost:*', 'ws://127.0.0.1:*'] : [])].join(' '),
    "manifest-src 'self'",
  ].join('; ');
}

const staticPrivatePolicy = "default-src 'none'; style-src 'self'; font-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'";
const inlineStylePrivatePolicy = staticPrivatePolicy.replace("style-src 'self'", "style-src 'self' 'unsafe-inline'");
const mediaPolicy = "default-src 'none'; sandbox; base-uri 'none'; frame-ancestors 'none'";
const privacy = header('Referrer-Policy', 'no-referrer');
const csp = (policy: string) => header('Content-Security-Policy', policy);

const nextConfig: NextConfig = {
  poweredByHeader: false,
  outputFileTracingRoot: path.join(__dirname),
  outputFileTracingIncludes: {"/member-session/sdk": ["./node_modules/@supabase/supabase-js/dist/umd/supabase.js"]},
  async headers() {
    return [
      {source:'/:path*', headers:[
        header('X-Frame-Options', 'DENY'),
        header('X-Content-Type-Options', 'nosniff'),
        header('Referrer-Policy', 'strict-origin-when-cross-origin'),
        // Preserve autoplay, fullscreen, encrypted media and clipboard use.
        // Payment checkout opens on Stripe as a top-level navigation.
        header('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), usb=(), serial=(), bluetooth=(), payment=()'),
        csp(publicPolicy()),
        // No report-uri or report-to: violations are visible locally in the
        // developer console and are not sent to a third party.
        header('Content-Security-Policy-Report-Only', publicPolicy(true)),
      ]},
      {source:'/gallery/:file(.*\\.html)',headers:[header('X-Robots-Tag','noindex, follow')]},
      {source:'/credits',headers:[header('X-Robots-Tag','noindex, follow')]},
      {source:'/account',headers:[header('X-Robots-Tag','noindex, follow')]},
      {source:'/following',headers:[header('X-Robots-Tag','noindex, nofollow')]},
      {source:'/login',headers:[privacy]},
      {source:'/dashboard/:path*',headers:[privacy]},
      // These pages are server-rendered forms, not React hydration pages.
      // Explicit later rules override the public policy; existing route-level
      // CSPs remain in force and never become weaker. /studio itself is React.
      {source:'/admin/:path*',headers:[privacy,csp(staticPrivatePolicy),header('Content-Security-Policy-Report-Only',staticPrivatePolicy)]},
      ...['post-reports','communities','comment-search','saved-collections','storage-migration'].map(route => ({
        source:'/studio/'+route,headers:[privacy,csp(staticPrivatePolicy),header('Content-Security-Policy-Report-Only',staticPrivatePolicy)]
      })),
      ...['support','game-submissions'].map(route => ({
        source:'/studio/'+route,headers:[privacy,csp(inlineStylePrivatePolicy),header('Content-Security-Policy-Report-Only',inlineStylePrivatePolicy)]
      })),
      {source:'/report/:path*',headers:[privacy,csp(staticPrivatePolicy),header('Content-Security-Policy-Report-Only',staticPrivatePolicy)]},
      {source:'/comments/media',headers:[privacy,csp(mediaPolicy),header('Content-Security-Policy-Report-Only',mediaPolicy)]},
    ]
  },
};

export default nextConfig;
