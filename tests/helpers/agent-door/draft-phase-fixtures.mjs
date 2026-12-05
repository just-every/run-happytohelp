import supportFixtures from './support-phase-fixtures.mjs'
import {connectDraftClient} from './draft-client.mjs'

export default async function(input){
 const fixtures=await supportFixtures(input)
 const draft=await connectDraftClient({...input,project:fixtures.values.support.project_id})
 return {...fixtures,clients:{...fixtures.clients,draft}}
}
