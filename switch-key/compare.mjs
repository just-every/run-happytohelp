import {readFile} from 'node:fs/promises'

// `node switch-key/compare.mjs answer.json` holds a dry run's answer against truth.json. run.md describes answer.json.
const truth=JSON.parse(await readFile(new URL('./truth.json',import.meta.url),'utf8')),answer=JSON.parse(await readFile(process.argv[2],'utf8'))
const score={lands:[0,0],would:[0,0],mail_to_customer:[0,0],better:[0,0]},wrong=[],missing=[]
const mark=(what,id,ok,said,is)=>{score[what][1]++;if(ok)score[what][0]++;else wrong.push(`${id} ${what}: said ${JSON.stringify(said)}, truth ${JSON.stringify(is)}`)}
for(const row of truth.cases){
 const own=answer.cases?.[row.id]
 for(const [id,done] of Object.entries(row.new.events)){
  if(!done.lands)continue
  const told=answer.events?.[id]
  if(!told){missing.push(id);continue}
  if('lands' in told)mark('lands',id,told.lands===done.lands,told.lands,done.lands)
  if('would' in told&&row.judgement.would[id])mark('would',id,row.judgement.would[id].includes(told.would),told.would,row.judgement.would[id])
 }
 if(!own){missing.push(row.id);continue}
 if('better' in own)mark('better',row.id,own.better===row.better,own.better,row.better)
 if('mail_to_customer' in own){const is=row.new.mail_to_customer.map(line=>line.slice(17)).sort();mark('mail_to_customer',row.id,JSON.stringify([...own.mail_to_customer].sort())===JSON.stringify(is),own.mail_to_customer,is)}
}
for(const [what,[right,all]] of Object.entries(score))console.log(`${what}: ${right} of ${all}`)
if(missing.length)console.log('no answer for: '+missing.join(' '))
if(wrong.length)console.log(wrong.join('\n'))
process.exitCode=wrong.length||missing.length?1:0
