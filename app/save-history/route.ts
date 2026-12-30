import {saveHistoryPage} from '../../lib/save-history-page'
export const dynamic='force-static'
export async function GET(){return saveHistoryPage()}
