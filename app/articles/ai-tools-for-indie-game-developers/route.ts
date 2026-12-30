import {readAudience} from "../../../lib/age-session"
import {approvedSearchComments,publicCommentHtml} from "../../../lib/public-comments"
import {publicPage} from "../../../lib/gallery-seo"
import {withGalleryFooter} from "../../../lib/gallery-footer"
import { readFile } from "node:fs/promises";
import path from "node:path";

import {editorialId,hiddenPost,readVisibility} from "../../../lib/post-moderation"
export const dynamic = "force-dynamic";

export async function GET(req:Request) {
  const audience=readAudience(req)
  try{if(hiddenPost(editorialId,0,await readVisibility()))return new Response("Post unavailable.",{status:404,headers:{"X-Robots-Tag":"noindex, follow","Cache-Control":"no-store"}})}catch{return new Response("Post temporarily unavailable.",{status:503,headers:{"Cache-Control":"no-store"}})}
  const read = (file: string) => readFile(path.join(process.cwd(), "public/gallery", file), "utf8");
  const [home, page] = await Promise.all([read("index.html"), read("article.html")]);
  const header = home.slice(home.indexOf("<header>"), home.indexOf("</header>") + 9)
    .replace("location.reload()", "location.href='/'")
  const comments=audience==="adult"?await approvedSearchComments({id:editorialId,created:0},true):[]
  const markup=page.replace("<!--public-comments-->",()=>publicCommentHtml(editorialId,"/articles/"+editorialId,comments))
  return new Response(publicPage(await withGalleryFooter(markup.replace("<!--header-->", header),audience),"/articles/ai-tools-for-indie-game-developers"), {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control":"private, no-store", "Vary":"Cookie, Authorization" },
  });
}
