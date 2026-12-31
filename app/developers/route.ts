import {galleryInfo} from '../../lib/gallery-info'
export const dynamic='force-static'
export async function GET(){return galleryInfo('developers.html')}
