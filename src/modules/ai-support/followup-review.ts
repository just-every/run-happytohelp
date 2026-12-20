type Evidence = {dependency_id: string | null, readback_at: number | null, closed: number | null, recovery: string | null}
export type LinkedIssue = Evidence & {dependency_id: string, issue_key: string, url: string}

/** The tool and pre-due drafts use the same observation and readback rules. */
export function dependencyEvidence(row: Evidence, now = Date.now()) {
  const stale = !!row.dependency_id && (!row.readback_at || row.readback_at > now || row.readback_at < now - 86400000)
  const observed = !!row.dependency_id && !stale && row.closed === 1 && row.recovery === 'observed'
  return {id: row.dependency_id, stale, readbackAt: row.readback_at || null, progress: observed ? 'recovery observed' : 'unconfirmed'}
}

const normalize = (value: string) => value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase()

// Plain-text backstops for the final answer only. Keep these separate from
// procedure policy, tool effects and the copy check over the entire response.
const commitment = /\b(?:i|we|our team)(?:['’]ll| will| promise to| (?:am|are) going to) (?:personally |also |definitely )?(?:follow[ -]up|update|send|contact|reach out|check|investigate|get back|keep you|notify|email|call|fix|resolve|refund|issue|reply|respond)\b/g
const recovery = /\b(?:(?:it|this|(?:your|the) (?:\w+ ){0,2}\w+)(?:['’]s| is| was| has been) (?:now )?(?:fixed|resolved|restored|working again|back to normal)|we(?:['’]ve| have)? (?:fixed|resolved|restored|observed recovery)|recovery is confirmed)\b(?![-‐‑]\w)/g

function unsupportedClaim(text: string, unconfirmed: boolean) {
  // Exclude a quoted UI label, not the rest of the sentence or every quote
  // repeated from the customer. A promise can follow a label or a denial.
  const prose = text.replace(/“[^“”]*”|"[^"]*"|`[^`]*`/g, (quote, index) => {
    const before = text.slice(0, index), after = text.slice(index + quote.length)
    return /\b(?:screen|label|button|message|page) (?:says?|reads?|shows?) $/.test(before)
      || /^ (?:label|button|message|option|status)\b/.test(after) ? ' ' : quote
  })
  for (const pattern of unconfirmed ? [commitment, recovery] : [commitment]) {
    for (const match of prose.matchAll(pattern)) {
      const before = prose.slice(0, match.index)
      if (/(?:n['’]t|cannot|not) (?:promise|guarantee|confirm|say|know|verify) (?:that |whether )?$/.test(before)) continue
      if (pattern === recovery && /\b(?:whether|if|to see if) $/.test(before)) continue
      return true
    }
  }
  return false
}

// Kept in memory only for the final admission check.
export type AcceptedFollowup = {
  id: string, version: number, ownerId: string, dueAt: number,
  stopCondition: string, dependencyId: string | null, quote: string
}

/** Review is scoped to one generation. A read can never clear a proposal. */
export function followupReview({reviewReads = false, canPropose = false} = {}) {
  const references = new Set<string>()
  const accepted: AcceptedFollowup[] = []
  let read = false
  let required = false
  let confirmedUntil = Infinity
  return {
    requireReview() { required = true },
    accepted,
    acceptedDuplicate(terms: AcceptedFollowup) {
      accepted.push(terms)
      const {id, dependencyId} = terms
      references.add(id)
      if (dependencyId) references.add(dependencyId)
    },
    lookup(rows: LinkedIssue[], now: number) {
      read = true
      if (!rows.length) confirmedUntil = 0
      return rows.map(row => {
        const evidence = dependencyEvidence(row, now)
        confirmedUntil = Math.min(confirmedUntil, evidence.progress === 'recovery observed' ? row.readback_at! + 86400000 : 0)
        // Numeric issue keys need a marker so an unrelated number in a reply is safe.
        const issueKey = /^\d+$/.test(row.issue_key) ? '#' + row.issue_key : row.issue_key
        references.add(row.dependency_id)
        references.add(issueKey)
        references.add(row.url)
        // Only an offered proposal needs a reference. Even in read-only mode
        // keep the server-side copy guard over every linked reference.
        const {stale, readbackAt, progress} = evidence
        return canPropose ? {...evidence, issueKey} : {stale, readbackAt, progress}
      })
    },
    required(response: string, notes: {id: string, content: string}[]) {
      if (required) return true
      if (!read && !accepted.length) return false
      if (read && reviewReads) return true
      const text = normalize(response)
      // Withhold a verbatim echo even if the model ignored the privacy instructions.
      const copied = (value: string) => !!value.trim() && text.includes(normalize(value))
      if ([...references].some(copied) || notes.some(note => copied(note.id) || copied(note.content))) return true
      return unsupportedClaim(text, !read || confirmedUntil < Date.now())
    },
  }
}
