import {readFile} from 'node:fs/promises';
export const dynamic='force-static';
export async function GET(){
 const js=await readFile(process.cwd()+'/node_modules/hls.js/dist/hls.light.min.js','utf8');
 return new Response(js,{headers:{'Content-Type':'text/javascript'}});
}
