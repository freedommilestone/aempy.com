import {renderDiscover} from '../../../lib/discover-page'
export const dynamic='force-dynamic'
export async function GET(){return renderDiscover('console')}
