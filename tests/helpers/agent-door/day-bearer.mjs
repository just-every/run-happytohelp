import assert from 'node:assert/strict'
import {accessToken,autonomousPolicy,policyEnvelope,renewalEnvelope,seconds} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'
import {IAT_SKEW_SECONDS} from '../../../src/vendor/agent-base/modules/agent-door/bearer-revision.ts'

const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))

/**
 * A Business bearer without a policy claim, signed by the Business key, lives as long as the door advertises.
 * Stop and the next adopted policy revision end it on its next request; signing the same policy sequence again does not.
 * The issuer's clock may run ahead of the door's by the issue-time skew, so a bearer is admitted only when issued
 * more than that skew after the policy was adopted; the tests issue theirs at exactly that edge.
 */
export async function dayBearerJourney({app,context,rpc,call,conversation}){
 const metadata=await app.call('/.well-known/oauth-protected-resource')
 const longest=metadata.data.bearer_max_lifetime_seconds
 assert.ok(Number.isInteger(longest)&&longest>=24*60*60,'the door advertises day-long Business bearers')
 const status=async credential=>(await rpc('tools/list',{},credential)).status
 const adoptedAt=async()=>Number((await app.first("SELECT json_extract(envelope,'$.adopted_at') AS at FROM agent_door_state WHERE id=1")).at)
 // The door refuses an issue time more than the skew ahead of its own clock, so a bearer at the edge waits for the next second.
 const settle=async at=>{while(seconds()<at+1)await wait(50)}
 const mint=async(overrides={})=>{const adopted=await adoptedAt();await settle(adopted);const iat=adopted+IAT_SKEW_SECONDS+1;return accessToken(context,{iat,exp:iat+longest,...overrides})}
 const push=async signed=>{const response=await app.call('/api/rer/agent-policy',{body:{policy:signed.policy}});assert.equal(response.status,200,JSON.stringify(response.data));return response}
 // A new adoption lands no earlier than the second after the last one, so a bearer minted for the current policy is always older than the next.
 const adoptNext=async options=>{for(let at=await adoptedAt();Number.isFinite(at)&&seconds()<at+1;)await wait(50);const signed=await policyEnvelope(context,autonomousPolicy(),options);await push(signed);context.revision=signed.payload.revision;context.seq=signed.payload.seq;return signed}

 const first=await adoptNext()
 const day=await mint()
 assert.equal(await status(day),200,'a bearer valid for the advertised lifetime is admitted')
 const adopted=await adoptedAt()
 const over=await mint({exp:adopted+IAT_SKEW_SECONDS+1+longest+1})
 assert.equal(await status(over),401,'a bearer valid for longer than the door advertises is refused')
 for(const [issued,reason] of [[adopted,'in the second the policy was adopted'],[adopted+IAT_SKEW_SECONDS,'as late as the issue-time skew allows'],[adopted+IAT_SKEW_SECONDS+0.5,'in the last second the skew allows, whatever its fraction']]){
  assert.equal(await status(await mint({iat:issued,exp:issued+longest})),401,`a bearer issued ${reason} is refused`)
 }

 // Signing the sequence already adopted again, a later second, keeps the bearer.
 await wait(1100)
 await push(await renewalEnvelope(context,first.payload))
 assert.equal(await status(day),200,'the same policy sequence signed again does not end the bearer')

 // The next sequence ends it on its next request; a bearer issued after that is admitted.
 await adoptNext()
 assert.equal(await status(day),401,'the next policy revision ends a bearer issued before it')
 assert.equal(await status(await mint()),200,'a bearer issued after the revision is admitted')

 // A door whose clock is behind the issuer's: the envelope's signed issue time dates the adoption, so a bearer the issuer minted
 // before the push, which the door's own clock would date later than the adoption, is refused.
 const ahead=seconds()+10,issuerClock=ahead+IAT_SKEW_SECONDS-5
 await adoptNext({iat:ahead,exp:ahead+300})
 assert.equal(await adoptedAt(),ahead,'the adoption is dated by the envelope when its issue time is ahead of the door clock')
 while(seconds()<issuerClock-IAT_SKEW_SECONDS+1)await wait(50)
 assert.equal(await status(await accessToken(context,{iat:issuerClock,exp:issuerClock+longest})),401,'a bearer issued within the skew of the envelope issue time is refused')

 // A policy row stored before the door recorded adoption times ends no bearer; the next revision ends the bearer again.
 const older=await mint({iat:seconds()-3600,exp:seconds()-3600+longest})
 await app.db.prepare("UPDATE agent_door_state SET envelope=json_remove(envelope,'$.adopted_at') WHERE id=1").run()
 assert.equal(await status(older),200,'a policy row without an adoption time ends nothing')
 await adoptNext()
 assert.equal(await status(older),401,'the next revision after the upgrade ends it')

 // Business Pause: the bearer issued before it is refused on its next request, and one issued during it runs no tool.
 const beforePause=await mint()
 await adoptNext({paused:true})
 assert.equal(await status(beforePause),401,'Pause ends a bearer issued before it')
 const refused=await call('happytohelp.conversations.note',{id:conversation.id,content:'A day-long bearer must not act while agents are paused',idempotency_key:crypto.randomUUID()},await mint())
 assert.equal(refused.code,'agents_paused')
 await adoptNext()

 // Business Stop: a bearer already live is refused on its next request, and admitted again once the Business runs.
 const live=await mint()
 assert.equal(await status(live),200)
 await app.db.prepare('UPDATE bs_settings SET stopped=1 WHERE singleton=1').run()
 assert.equal(await status(live),401,'Stop ends a live day-long bearer on its next request')
 await app.db.prepare('UPDATE bs_settings SET stopped=0 WHERE singleton=1').run()
 assert.equal(await status(live),200,'the same bearer is admitted again when the Business runs')
}
