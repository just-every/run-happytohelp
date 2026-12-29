import type { AgentDoorOptions } from './types.ts'

export const OWN_KEY_TOKEN = /^rerk_[0-9a-f]{64}$/

/** The same name identifies a key on the owner's list and in either client's settings. */
export const connectionName = (seed: string, id: string) => `${seed}-${id.slice(0, 6)}`

/** Disable echo before inviting a paste. A separate prompt followed by read -s alone can echo fast input.
 * Restore the terminal even on cancellation. Only the shell's printf sends the key to the client, on stdin. */
function claudeSetup(name: string, address: string) {
  const url = JSON.stringify(address).replaceAll("'", '\\u0027') // A JSON string inside shell single quotes.
  return String.raw`(
  set +ax
  unset rer_key
  rer_tty=$(stty -g) || exit 1
  trap 'stty "$rer_tty"' EXIT
  trap 'exit 1' HUP INT TERM
  stty -echo || exit 1
  printf 'Paste key (hidden) and press Enter: '
  IFS= read -rs rer_key || exit 1
  stty "$rer_tty" || exit 1
  trap - EXIT HUP INT TERM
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
