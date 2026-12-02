import {withFirstRun} from '@runeditrun/rer/modules/first-run'
import type {Env} from '../../platform/env'
import declaration from '../../first-run.json'
import type {CompanyContent} from './content'

type Handler = {fetch: (request: Request, env: Env, ctx: ExecutionContext) => Promise<Response>}
type Content = CompanyContent & Record<string, unknown>
const configured = (declaration as {content?: Content}).content

export function withCompany<Worker extends Handler>(worker: Worker, content = configured) {
 if (!content) return () => worker
 const claimed = new WeakMap<D1Database, Worker>()
 return async (env: Env) => {
  if (env.TSS_PRERENDERING === 'true' || env.RER_DEMO === '1') return worker
  const ready = claimed.get(env.DB)
  if (ready) return ready
  // The installer starts the Worker to claim its native owner. Only enter the
  // shared hook once its target exists, so it cannot mark an empty database done.
  const {anchorState} = await import('../../modules/identity/recovery-authority/first-owner')
  if (!await env.DB.prepare('SELECT 1 FROM owner_setup WHERE singleton=1 AND first_content=1').first()
      || !(await anchorState(env)).owner) return worker
  const seeded = withFirstRun<Env, Worker>(worker, {
   content, apply: async (env, company) => (await import('./apply')).applyCompany(env, company),
  })
  claimed.set(env.DB, seeded)
  return seeded
 }
}
