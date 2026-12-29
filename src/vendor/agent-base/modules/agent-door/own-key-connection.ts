import type { AgentDoorOptions } from './types.ts'

export const OWN_KEY_TOKEN = /^rerk_[0-9a-f]{64}$/

/** The same name identifies a key on the owner's list and in either client's settings. */
export const connectionName = (seed: string, id: string) => `${seed}-${id.slice(0, 6)}`

/** Only the public name and address go in the command. Bash and zsh read the key without echo in a subshell.
 * Keep it out of tracing, the environment and argv. Only the shell's own printf handles it on the way to stdin. */
function claudeSetup(name: string, address: string) {
  const url = JSON.stringify(address).replaceAll("'", '\\u0027') // A JSON string inside shell single quotes.
  return String.raw`(
  set +ax
  unset rer_key
  printf 'Paste key (hidden) and press Enter: '
  IFS= read -rs rer_key || exit 1
  echo
  [[ $rer_key =~ ${OWN_KEY_TOKEN.source} ]] || { echo 'Invalid key. Copy the key and try again.'; exit 1; }
  builtin printf '{"type":"http","url":%s,"headers":{"Authorization":"Bearer %s"}}\n' '${url}' "$rer_key" |
    claude mcp add-json --scope user ${name} -
)`
}

/** Each key gets its own connection name. The registry checks the seed id and the key id is a UUID. */
export function ownKeyConnection({ seed, origin }: Pick<AgentDoorOptions, 'seed' | 'origin'>, { id, token: key }: { id: string; token: string }) {
  const address = `${origin}/mcp`, name = connectionName(seed, id)
  return {
    address,
    claude_code: claudeSetup(name, address),
    codex: `[mcp_servers.${name}]\nurl = "${address}"\nhttp_headers = { Authorization = "Bearer ${key}" }`,
  }
}

/** An address only this computer can open: the agent has to run here too. */
export const onlyThisComputer = (origin: string) => /^(localhost|.+\.localhost|127(\.\d+){3}|\[::1\])$/.test(new URL(origin).hostname)
