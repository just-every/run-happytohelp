// workerd closes idle sockets after 5 s. Keep requests out of Playwright's
// idle pool while preserving the browser's cookie jar and Playwright's response handling.
export function browserRequest(request, method, url, options = {}) {
  return request[method](url, {
    ...options,
    headers: {...options.headers, connection: 'close'},
  })
}
