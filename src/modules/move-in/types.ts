import type {PublicationCategory} from './category-publication'
import type { Json, SourceBundle, SourceRecord, TargetEffect } from '../import-kit/src/types'
export interface MoveInSourceRecord extends SourceRecord { packingLocations?:Json }
export type Vendor = 'zendesk' | 'intercom' | 'helpscout' | 'freshdesk' | 'mailbox'
export const MAPPING_VERSION = 'happytohelp-move-in-1'
/** The mapping's revision within MAPPING_VERSION. A revision only maps records an earlier
 * one refused (2: staff requesters as inert contacts, customers with no usable email,
 * Zendesk system-authored comments); every record an earlier revision mapped keeps the
 * same effects in revision 2. Revision 4 carries Zendesk lifecycle, satisfaction,
 * section follows and Help Center structure. Completed reviews retain their
 * original image. Revision 5 checks group visibility before publishing tickets. A changed mapping never overwrites a previous native edit.
 * Each review records the revision it was built under (none before 2). A pulled batch
 * reviewed under an earlier revision and not yet approved is planned again on Resume,
 * so its review reflects what this revision imports. */
export const MAPPING_REVISION = 5
export const reviewedRevision = (planJson:string|null):number => {try{const revision=JSON.parse(planJson||'{}').mappingRevision;return Number.isSafeInteger(revision)?revision:1}catch{return 1}}
export const LIMITS = { inputBytes: 2 * 1024 * 1024, expandedBytes: 2 * 1024 * 1024, records: 5000, opaqueNodes:4096, opaqueUploadNodes:200000, identityNodes:200000, identityLinks:20000, identityHashes:40000, archiveEntries: 64, parseBatch: 100, planChildren:500, nativeStatements:750, planContentBytes:512*1024, applyBatch: 20 } as const
/** One record bound for every run, uploaded or pulled from a connected Zendesk: a
 * ticket the pull can read can also be uploaded. The bound keeps the parsed row
 * (record and its serialized copy) inside D1's 2,000,000-byte statement limit.
 * A record larger than LIMITS.planContentBytes is alone in its reviewed child
 * plan. Larger reviewed children amortize job creation; apply still publishes at
 * most 20 entries per transaction and retains the 750 native-statement bound. */
export const RECORD_LIMITS = { recordBytes: 960 * 1024, shapeNodes: 32768, recordReviewBytes: 4 * 1024 * 1024, planBytes: 4 * 1024 * 1024, planBatch:100 } as const
/** An agent's file has no stored run: its reader names itself so the shared review knows whose rules apply. */
export type RunSource = 'upload' | 'zendesk-pull' | 'agent-file'
export interface Run { id:string; source?:RunSource; identity_audited:number; project_id:string; actor_id:string; session_hash:string; vendor:Vendor; filename:string; artifact_hash:string; object_key:string; bytes:number; state:string; cursor:number; file_index:number; files_json:string; diagnostics_json:string; parsed_total:number; kit_job_id:string|null; review_fingerprint:string|null; total:number; plan_json:string|null; report_json:string|null; error:string|null; created_at:number; updated_at:number }
/** conversations and contacts: what this workspace already holds under its own id, by the Zendesk ticket or person that stands for it. */
export interface MappingInput { projectId:string; actorId:string; vendor:Vendor; source:SourceBundle; tagIds:Map<string,string>; agentIds?:Map<string,string>; conflicts?:ReadonlySet<string>; unavailableGroupTickets?:ReadonlySet<string>; conversations?:ReadonlyMap<string,string>; contacts?:ReadonlyMap<string,string> }
export interface SourceClaim {identity:string;source_hash:string;mapping_version:string;effects_hash:string;job_id:string}
/** known: records an earlier import already holds without native effects; they stay out of new kit plans. */
export interface PreparedMapping { known:Set<string>; heldBack?:Map<string,string>; retained?:Map<string,SourceClaim>; retainedCategories?:PublicationCategory[]; effects:Map<string,TargetEffect[]>; rejections:Map<string,string>; omissions:Map<string,string[]>; staffEvidence?:Map<string,string[]>; carriedWith?:Map<string,{kind:'staff';id:string}> }
export const recordKey = (record:SourceRecord) => `${record.kind}/${record.sourceId}`
