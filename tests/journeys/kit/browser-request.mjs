import {request as playwrightRequest} from 'playwright'

const cookieKey = ({name, domain, path}) => JSON.stringify([name, domain, path])

// Apply only changes from this request, so unrelated cookies set by the page
// while the request was in flight stay in the browser's jar.
async function updateCookies(browserContext, previous, current) {
  const originals = new Map(previous.map(cookie => [cookieKey(cookie), cookie]))
  const updates = []
  for (const cookie of current) {
    const key = cookieKey(cookie)
    if (JSON.stringify(originals.get(key)) !== JSON.stringify(cookie)) updates.push(cookie)
    originals.delete(key)
  }
  for (const cookie of originals.values()) {
    if (cookie.expires < 0 || cookie.expires > Date.now() / 1000) {
      updates.push({...cookie, expires: 1})
    }
  }
  if (updates.length) await browserContext.addCookies(updates)
}

// Each Playwright API context owns its connection pool. Dispose of that pool
// after the request so workerd's 5 s idle close can't race the next API call.
export async function browserRequest(browserContext, method, url, options) {
  const cookies = await browserContext.cookies()
  const request = await playwrightRequest.newContext({storageState: {cookies, origins: []}})
  try {
    const response = await request[method](url, options)
    const {cookies: updated} = await request.storageState()
    await updateCookies(browserContext, cookies, updated)
    const status = response.status()
    const headers = response.headers()
    const bytes = await response.body()
    return {
      status: () => status,
      ok: () => status >= 200 && status <= 299,
      headers: () => headers,
      body: async () => bytes,
      text: async () => bytes.toString('utf8'),
      json: async () => JSON.parse(bytes.toString('utf8')),
    }
  } finally {
    await request.dispose()
  }
}
