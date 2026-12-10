import firstRun from '../../first-run.json'

// Server only: src/first-run.json is server-only input, so the browser never imports this file.
// A deploy given the company's facts (rer deploy --answers with a company) writes its name into the file's content,
// unless rer only assumed the seed's own name. It names the workspace when setup answered no name.
const company = firstRun as {content?: {name?: unknown}; contentNameAssumed?: unknown}
const name = company.content?.name
/** The company name a deploy wrote into src/first-run.json, if any. */
export const firstRunName = company.contentNameAssumed !== true && typeof name === 'string' && name.trim() ? name.trim().slice(0, 200) : undefined
