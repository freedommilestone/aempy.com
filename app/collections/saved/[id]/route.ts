import {savedCollectionPage} from '../../../../lib/saved-collections-page'
export const dynamic='force-dynamic'
export async function GET(_:Request,{params}:{params:Promise<{id:string}>}){return savedCollectionPage((await params).id)}
