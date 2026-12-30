import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  outputFileTracingRoot: path.join(__dirname),
  outputFileTracingIncludes: {"/member-session/sdk": ["./node_modules/@supabase/supabase-js/dist/umd/supabase.js"]},
  async headers() {
    return [
      {source:'/gallery/:file(.*\\.html)',headers:[{key:'X-Robots-Tag',value:'noindex, follow'}]},
      {source:'/credits',headers:[{key:'X-Robots-Tag',value:'noindex, follow'}]},
      {source:'/account',headers:[{key:'X-Robots-Tag',value:'noindex, follow'}]},
      {source:'/following',headers:[{key:'X-Robots-Tag',value:'noindex, nofollow'}]},
    ]
  },
};

export default nextConfig;
