import {statement,type TeamReportContext} from './team-scope'

export type WorkloadRow={id:string|null;label:string;incoming:number;resolved:number;backlog:number;oldest_age_ms:number|null;ageBuckets:{id:string;count:number}[]}
export const teamDimensionsSQL=(population='cohort',fields='')=>`, dimensions AS (
 SELECT c.id conversation_id,c.created_at,c.status_category,d.value dimension,
 CASE d.value WHEN 'agent' THEN c.assigned_to WHEN 'team' THEN c.group_id WHEN 'channel' THEN c.channel WHEN 'brand' THEN COALESCE(c.brand_id,c.project_id) WHEN 'account' THEN a.id ELSE t.id END key,
 CASE d.value WHEN 'agent' THEN COALESCE(u.name,c.assigned_to,'Unassigned') WHEN 'team' THEN COALESCE(g.name,c.group_id,'No team') WHEN 'channel' THEN c.channel WHEN 'brand' THEN CASE WHEN COALESCE(c.brand_id,c.project_id)=p.id THEN p.name ELSE c.brand_id END WHEN 'account' THEN COALESCE(a.name,'No account') ELSE COALESCE(t.name,'Untagged') END label${fields}
 FROM ${population} c CROSS JOIN json_each('["agent","team","channel","brand","account","tag"]') d
 JOIN projects p ON p.id=c.project_id
 LEFT JOIN users u ON d.value='agent' AND u.id=c.assigned_to
 LEFT JOIN ticket_groups g ON d.value='team' AND g.project_id=c.project_id AND g.id=c.group_id
 LEFT JOIN contact_companies cc ON d.value='account' AND cc.project_id=c.project_id AND cc.contact_id=c.contact_id
 LEFT JOIN companies a ON a.project_id=cc.project_id AND a.id=cc.company_id AND a.merged_into IS NULL
 LEFT JOIN conversation_tags ct ON d.value='tag' AND ct.project_id=c.project_id AND ct.conversation_id=c.id
 LEFT JOIN workspace_tags t ON t.project_id=ct.project_id AND t.id=ct.tag_id
 )`
const active="status_category NOT IN ('solved','closed')"
export async function teamWorkload(context:TeamReportContext){
 const filter=`project_id=?1 AND (?4 IS NULL OR team_id=?4) AND (?5 IS NULL OR brand_id=?5) AND (?6=1 OR imported=0)`
 const {results}=await context.env.DB.prepare(`WITH inventory AS (
  SELECT dimension,item_key FROM reporting_workload_keys WHERE ${filter} AND first_created_at<?3 GROUP BY dimension,item_key
 ), selected AS (
  SELECT w.dimension,w.item_key,w.created_at,w.status_category
  FROM reporting_conversations r INDEXED BY reporting_conversations_created
  CROSS JOIN reporting_workload_items w ON w.conversation_id=r.conversation_id
  WHERE r.project_id=?1 AND r.created_at>=?2 AND r.created_at<?3 AND
   (?4 IS NULL OR w.team_id=?4) AND (?5 IS NULL OR w.brand_id=?5) AND (?6=1 OR w.imported=0)
  UNION ALL SELECT w.dimension,w.item_key,w.created_at,w.status_category
  FROM reporting_conversations r INDEXED BY reporting_conversations_active
  CROSS JOIN reporting_workload_items w ON w.conversation_id=r.conversation_id
  WHERE r.project_id=?1 AND r.created_at<?2 AND r.created_at<?3 AND r.status_category NOT IN ('solved','closed') AND
   (?4 IS NULL OR w.team_id=?4) AND (?5 IS NULL OR w.brand_id=?5) AND (?6=1 OR w.imported=0)
 ), counts AS (
  SELECT dimension,item_key,SUM(created_at>=?2) incoming,SUM(created_at>=?2 AND status_category IN ('solved','closed')) resolved,SUM(${active}) backlog,
   MIN(CASE WHEN ${active} THEN created_at END) oldest,
   COALESCE(SUM(${active} AND ?7-created_at<86400000),0) under_1d,
   COALESCE(SUM(${active} AND ?7-created_at>=86400000 AND ?7-created_at<259200000),0) days_1_3,
   COALESCE(SUM(${active} AND ?7-created_at>=259200000 AND ?7-created_at<604800000),0) days_3_7,
   COALESCE(SUM(${active} AND ?7-created_at>=604800000 AND ?7-created_at<2592000000),0) days_7_30,
   COALESCE(SUM(${active} AND ?7-created_at>=2592000000),0) days_30_plus
  FROM selected GROUP BY dimension,item_key
 ) SELECT i.dimension,i.item_key id,
  CASE i.dimension WHEN 'agent' THEN COALESCE(u.name,i.item_key,'Unassigned') WHEN 'team' THEN COALESCE(g.name,i.item_key,'No team')
   WHEN 'channel' THEN i.item_key WHEN 'brand' THEN CASE WHEN i.item_key=p.id THEN p.name ELSE i.item_key END
   WHEN 'account' THEN COALESCE(a.name,'No account') ELSE COALESCE(t.name,'Untagged') END label,
  COALESCE(n.incoming,0) incoming,COALESCE(n.resolved,0) resolved,COALESCE(n.backlog,0) backlog,n.oldest,
  COALESCE(n.under_1d,0) under_1d,COALESCE(n.days_1_3,0) days_1_3,COALESCE(n.days_3_7,0) days_3_7,COALESCE(n.days_7_30,0) days_7_30,COALESCE(n.days_30_plus,0) days_30_plus
  FROM inventory i LEFT JOIN counts n ON n.dimension=i.dimension AND n.item_key IS i.item_key
  JOIN projects p ON p.id=?1
  LEFT JOIN users u ON i.dimension='agent' AND u.id=i.item_key
  LEFT JOIN ticket_groups g ON i.dimension='team' AND g.project_id=?1 AND g.id=i.item_key
  LEFT JOIN companies a ON i.dimension='account' AND a.project_id=?1 AND a.id=i.item_key
  LEFT JOIN workspace_tags t ON i.dimension='tag' AND t.project_id=?1 AND t.id=i.item_key
  ORDER BY i.dimension,incoming DESC,backlog DESC,label,i.item_key`)
 .bind(context.projectId,context.range.startAt,context.range.endAt,context.filters.teamId,context.filters.brandId,context.filters.includeImported?1:0,context.now).all<any&{dimension:'agent'|'team'|'channel'|'brand'|'tag'|'account'}>()
 const workload:{agent:WorkloadRow[];team:WorkloadRow[];channel:WorkloadRow[];brand:WorkloadRow[];tag:WorkloadRow[];account:WorkloadRow[]}={agent:[],team:[],channel:[],brand:[],tag:[],account:[]}
 for(const {dimension,oldest,under_1d,days_1_3,days_3_7,days_7_30,days_30_plus,...row} of results)workload[dimension as keyof typeof workload].push({...row,oldest_age_ms:oldest===null?null:Math.max(0,context.now-oldest),ageBuckets:Object.entries({under_1d,days_1_3,days_3_7,days_7_30,days_30_plus}).map(([id,count])=>({id,count:count as number}))})
 return workload
}

export async function teamBacklog(context:TeamReportContext){
 const row=await statement(context,`SELECT COUNT(*) total,MIN(created_at) oldest_created_at,
 SUM(CASE WHEN ?7-created_at<86400000 THEN 1 ELSE 0 END) under_1d,
 SUM(CASE WHEN ?7-created_at>=86400000 AND ?7-created_at<259200000 THEN 1 ELSE 0 END) days_1_3,
 SUM(CASE WHEN ?7-created_at>=259200000 AND ?7-created_at<604800000 THEN 1 ELSE 0 END) days_3_7,
 SUM(CASE WHEN ?7-created_at>=604800000 AND ?7-created_at<2592000000 THEN 1 ELSE 0 END) days_7_30,
 SUM(CASE WHEN ?7-created_at>=2592000000 THEN 1 ELSE 0 END) days_30_plus
 FROM scoped WHERE ${active}`,'backlog').bind(context.projectId,context.range.startAt,context.range.endAt,context.filters.teamId,context.filters.brandId,context.filters.includeImported?1:0,context.now).first<any>()
 return {total:row.total,oldest_age_ms:row.oldest_created_at===null?null:Math.max(0,context.now-row.oldest_created_at),buckets:[
  {id:'under_1d',label:'Under 1 day',count:row.under_1d??0},{id:'days_1_3',label:'1–3 days',count:row.days_1_3??0},{id:'days_3_7',label:'3–7 days',count:row.days_3_7??0},{id:'days_7_30',label:'7–30 days',count:row.days_7_30??0},{id:'days_30_plus',label:'30 days or more',count:row.days_30_plus??0}
 ]}
}
