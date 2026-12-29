import {publicPage} from "../../lib/gallery-seo"
import {withGalleryFooter} from "../../lib/gallery-footer"
import { readFile } from "node:fs/promises";
import path from "node:path";

export const dynamic = "force-static";

export async function GET() {
  const html = await readFile(path.join(process.cwd(), "public/gallery/index.html"), "utf8");
  return new Response(publicPage(await withGalleryFooter(html.replace('href="/creator-spotlight"', 'href="/creator-spotlight" aria-current="page"').replace("<title>Aempy", "<title>Creator Spotlight | Aempy")),"/creator-spotlight"), { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
