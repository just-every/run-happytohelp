import {deploymentHealth} from '../../base/deployment-health'
import type {Env} from '../../platform/env'
import type {ReceiverQualification} from '../../vendor/agent-base/modules/agent-door/receiver-qualification'

export function receiverDeployment(env:Env):ReceiverQualification|undefined{
 const {sourceSha,fingerprint,versionId}=deploymentHealth(env).deployment
 if(sourceSha===null&&fingerprint===null&&versionId===null)return undefined
 return {deployment:{source_sha:sourceSha??'',fingerprint:fingerprint??'',version_id:versionId??''}}
}
