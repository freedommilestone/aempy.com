import {galleryFeed} from '../lib/gallery-feed'
export const dynamic='force-dynamic'
export async function GET(){return galleryFeed({kind:'home'})}
