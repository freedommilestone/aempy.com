import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  outputFileTracingRoot: path.join(__dirname),
  async headers() {
    return [
      {source:'/gallery/:file(.*\\.html)',headers:[{key:'X-Robots-Tag',value:'noindex, follow'}]},
      {source:'/credits',headers:[{key:'X-Robots-Tag',value:'noindex, follow'}]},
      {source:'/account',headers:[{key:'X-Robots-Tag',value:'noindex, follow'}]},
    ]
  },
};

export default nextConfig;
