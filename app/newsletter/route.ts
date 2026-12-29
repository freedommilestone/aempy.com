import {publicPage} from "../../lib/gallery-seo"
import {withGalleryFooter} from "../../lib/gallery-footer"
import { readFile } from "node:fs/promises";
import path from "node:path";

export const dynamic = "force-static";

export async function GET() {
  const read = (file: string) => readFile(path.join(process.cwd(), "public/gallery", file), "utf8");
  const [home, page] = await Promise.all([read("index.html"), read("newsletter.html")]);
  const header = home.slice(home.indexOf("<header>"), home.indexOf("</header>") + 9)
    .replace("location.reload()", "location.href='/'")
    .replace('onclick="newsletter()">Newsletter', 'aria-current="page" onclick="newsletter()">Newsletter');
  return new Response(publicPage(await withGalleryFooter(page.replace("<!--header-->", header)),"/newsletter"), {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}
