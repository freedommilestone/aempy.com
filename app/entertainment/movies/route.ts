import {mediaDirectoryPage} from '../../../lib/media-directory-page'
export const dynamic='force-static'
export async function GET(){return mediaDirectoryPage('movies')}
