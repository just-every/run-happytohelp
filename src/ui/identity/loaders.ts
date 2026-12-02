import { createServerFn } from '@tanstack/react-start'

export type SetupInitialState = {
 state: 'available' | 'complete' | 'unavailable'
 tokenRequired: boolean
 error: string
 signedIn?: boolean
}

// Protected imports stay inside the handler; the browser receives RPC stubs.
export const loadSetup = createServerFn({ method: 'GET' }).handler(async (): Promise<SetupInitialState> => {
 const { nativeLoaderResponse, nativeLoaderError } = await import('../../platform/native-loader.server')
 try {
  const response = await nativeLoaderResponse('/api/identity/setup')
  if (!response.ok) throw await nativeLoaderError(response)
  const result = await response.json() as { available: boolean; tokenRequired?: boolean; signedIn?: boolean }
  return { state: result.available ? 'available' : 'complete', tokenRequired: Boolean(result.tokenRequired), signedIn: result.signedIn, error: '' }
 } catch (error) {
  return { state: 'unavailable', tokenRequired: false, error: error instanceof Error ? error.message : String(error) }
 }
})

export const checkNativeSession = createServerFn({ method: 'GET' }).handler(async () => {
 const { nativeLoaderResponse } = await import('../../platform/native-loader.server')
 const { dashboardSession } = await import('../../platform/dashboard-session')
 return dashboardSession(await nativeLoaderResponse('/api/identity/session'))
})

/** The installation's name for the signed-out pages, read on the server so the first paint already carries it. A read
 *  that fails (D1 busy, a network blip during client navigation) leaves the page as it always was: the product's name. */
export const loadInstallationName = createServerFn({ method: 'GET' }).handler(async (): Promise<string> => {
 const { PRODUCT_NAME } = await import('../../modules/identity/installation-brand')
 try {
  const { nativeLoaderResponse } = await import('../../platform/native-loader.server')
  const response = await nativeLoaderResponse('/api/identity/auth-options')
  if (!response.ok) { await response.body?.cancel(); return PRODUCT_NAME }
  const name = (await response.json() as { name?: unknown }).name
  return typeof name === 'string' && name.trim() ? name : PRODUCT_NAME
 } catch { return PRODUCT_NAME }
})
