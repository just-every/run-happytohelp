import type { Env } from '../../platform/env'
import { installationContact } from '../public-site/installation-contact'
import { PRODUCT_NAME, setupName } from './installation-brand'
import { firstRunName } from './first-run-name'
import { FALLBACK_WORKSPACE_NAME } from './workspace-defaults'

/** The name a signed-out visitor and the team's account mail see: the installation's own workspace, else the name setup
 *  wrote before anyone claimed it. The fallback "My workspace" names no company, and an installation with sign-up open
 *  hosts other people's workspaces: both keep the product's name. */
export async function installationName(env: Env): Promise<string> {
 if (env.REGISTRATION_ENABLED === 'true') return PRODUCT_NAME
 const name = (await installationContact(env))?.name ?? setupName ?? firstRunName
 return name && name !== FALLBACK_WORKSPACE_NAME ? name : PRODUCT_NAME
}

/** Whether mail names the service: " on HappyToHelp" where the installation keeps the product's name, nothing where the
 *  installation is the company's own (its workspace already names it). */
export async function serviceSuffix(env: Env): Promise<string> {
 return await installationName(env) === PRODUCT_NAME ? ` on ${PRODUCT_NAME}` : ''
}
