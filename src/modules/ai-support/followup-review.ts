type Evidence = {dependency_id: string | null, readback_at: number | null, closed: number | null, recovery: string | null}
export type LinkedIssue = Evidence & {dependency_id: string, issue_key: string, url: string}

/** The tool and pre-due drafts use the same observation and readback rules. */
export function dependencyEvidence(row: Evidence, now = Date.now()) {
  const stale = !!row.dependency_id && (!row.readback_at || row.readback_at < now - 86400000)
  const observed = !!row.dependency_id && !stale && row.closed === 1 && row.recovery === 'observed'
  return {id: row.dependency_id, stale, readbackAt: row.readback_at || null, progress: observed ? 'recovery observed' : 'unconfirmed'}
}

const normalize = (value: string) => value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase()

// Narrow backstops for direct English promises and affirmative recovery claims.
// Avoid treating a question or "I can't confirm ... is fixed" as a claim.
const commitment = /\b(?:i|we|our team)(?:['’]ll| will| promise to) (?:follow up|update you|send|contact|reach out|check back|get back|keep you|notify|email|call|fix|resolve)\b/
const recovery = /^(?:it['’]s|(?:it|this|(?:your|the) \w+) (?:is|was|has been)) (?:now )?(?:fixed|resolved|restored|working again|back to normal)\b/
const confirmation = /^(?:we(?:['’]ve| have)? (?:fixed|resolved|restored|observed recovery)|recovery is confirmed)\b/

/** Review is scoped to one generation. A read can never clear a proposal. */
export function followupReview(reviewReads = false) {
  const references = new Set<string>()
  let read = false
  let required = false
  let unconfirmed = false
  return {
    requireReview() { required = true },
    lookup(rows: LinkedIssue[], now: number) {
      read = true
      if (!rows.length) unconfirmed = true
      return rows.map(row => {
        const evidence = dependencyEvidence(row, now)
        if (evidence.progress !== 'recovery observed') unconfirmed = true
        // Numeric issue keys need a marker so an unrelated number in a reply is safe.
        const issueKey = /^\d+$/.test(row.issue_key) ? '#' + row.issue_key : row.issue_key
        references.add(row.dependency_id)
        references.add(issueKey)
        references.add(row.url)
        // Keep the reference for an exact proposal. Omit URLs and raw provider state.
        return {...evidence, issueKey}
      })
    },
    required(response: string, notes: {id: string, content: string}[]) {
      if (required) return true
      if (!read) return false
      if (reviewReads) return true
      const text = normalize(response)
      if (commitment.test(text)) return true
      if (unconfirmed && text.split(/(?<=[.!?]) /).some(sentence =>
        !sentence.endsWith('?') && (recovery.test(sentence) || confirmation.test(sentence)))) return true

      // Withhold a verbatim echo even if the model ignored the privacy instructions.
      const copied = (value: string) => !!value.trim() && text.includes(normalize(value))
      return [...references].some(copied) || notes.some(note => copied(note.id) || copied(note.content))
    },
  }
}
