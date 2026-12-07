import {canonicalJson,sha256} from '../../../import-kit/src/provenance/identity'
import type {PlanEntry} from '../../../import-kit/src/types'
import {withoutPackingProvenance} from '../../readers/zendesk-offline'

export const manifestFormat='zendesk-catchup-manifest/1'

/** The exact source an order covers: every record's kind, Zendesk ID and
 * content digest without packing provenance, so a fresh pack of the same
 * records matches and any added, missing or changed record does not.
 * scripts/zendesk-catchup-manifest.mjs computes the same digest from a pack. */
export function sourceManifest(entries:readonly Pick<PlanEntry,'source'>[]){
 const rows=new Map<string,string>()
 for(const {source} of entries){
  const row=canonicalJson([source.kind,source.sourceId,sha256(canonicalJson(withoutPackingProvenance(source.kind,source.payload)))])
  rows.set(row,row)
 }
 const records=[...rows.values()].sort().map(row=>JSON.parse(row) as [string,string,string])
 return {digest:sha256(canonicalJson({format:manifestFormat,records})),records:records.length,byKind:records.reduce<Record<string,number>>((counts,[kind])=>({...counts,[kind]:(counts[kind]??0)+1}),{})}
}
