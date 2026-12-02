/** The company's first content setup wrote to src/first-run.json ("content"). */
export type FirstRunContent = Record<string, unknown>;
export interface FirstRunOptions<Env> {
  /** src/first-run.json's "content"; nothing happens while it is absent. */
  content: FirstRunContent | undefined;
  /** Writes the seed's first content as the installer: idempotent, and never over what the owner changed. */
  apply: (env: Env, content: FirstRunContent) => Promise<void>;
  /** The D1 binding for the applied marker (default DB). */
  binding?: string;
}
/** Applies the company's first content once per database before the Worker serves. */
export function withFirstRun<Env, Handler extends { fetch?: (request: never, env: Env, execution: never) => unknown }>(worker: Handler, options: FirstRunOptions<Env>): Handler;
