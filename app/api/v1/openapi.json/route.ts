import spec from './spec.json'
export const dynamic='force-static'
export async function GET(){return Response.json(spec,{headers:{'Cache-Control':'public, max-age=3600'}})}
