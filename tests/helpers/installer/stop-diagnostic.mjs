import {stopCheckpointedServer} from '../rer-command.mjs'

const phases=new Set(['initial-setup','seeded-workspace','restored-setup-1','restored-setup-2','restored-login','restored-reads','fresh-owner'])
const control=new Map([
 ['Invalid owned process tree.','invalid-process-tree'],
 ['Could not establish owned process tree identity.','unconfirmed-process-tree'],
 ['Expected one owned journey server control socket','owned-socket-count'],
 ['Owned server cleanup timed out','control-timeout'],
 ['Invalid owned server reply','control-reply-size'],
 ['Unverified owned server','control-identity'],
 ['Owned server could not confirm that every helper stopped','helpers-unconfirmed'],
 ['Owned server exited unexpectedly during shutdown','unexpected-exit'],
 ['Rer did not finish owned cleanup','cleanup-incomplete'],
])
const storage=[
 ['Invalid fixture storage directory: ','storage-directory'],
 ['Invalid fixture database: ','storage-file'],
 ['Could not reserve the fixture SQLite writer: ','writer-reservation'],
 ['Fixture ConversationSocket databases changed during shutdown: ','database-set-changed'],
 ['Could not checkpoint the stopped fixture database: ','checkpoint'],
 ['Fixture SQLite recovery file remains after checkpoint: ','recovery-file'],
]

// Never forward error text, nested causes, paths, process identities or control replies.
function failureClass(error){
 const message=error?.message
 if(control.has(message))return control.get(message)
 if(typeof message==='string'){
  for(const [prefix,label] of storage)if(message.startsWith(prefix))return label
 }
 if(error instanceof SyntaxError)return 'invalid-json'
 switch(error?.code){
  case 'ENOENT':return 'missing-path'
  case 'EACCES':return 'access-denied'
  case 'ECONNREFUSED':return 'connection-refused'
  case 'ECONNRESET':return 'connection-reset'
  case 'ERR_SQLITE_ERROR':return 'sqlite-error'
  default:return 'unknown'
 }
}

export class InstallStopFailure extends Error {}

export async function stopForInstall(root,server,phase){
 try{await stopCheckpointedServer(root,server)}
 catch(error){
  const stage=phases.has(phase)?phase:'unknown'
  throw new InstallStopFailure(`Rer journey failed (stop ${stage}, ${failureClass(error)}). Private diagnostics withheld.`)
 }
}
