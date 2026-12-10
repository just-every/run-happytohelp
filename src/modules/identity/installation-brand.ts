import branding from '../../branding.json'

// src/branding.json is the company's committed brand. HappyToHelp's setup writes the company name and colour there
// (scripts/installer/native-local.mjs), and a deploy builds from it, so a hosted claim names the workspace from setup's
// answers. A key is absent until setup or the company writes it. The browser imports this file too.
export const PRODUCT_NAME = 'HappyToHelp'
const brand = branding as {name?: unknown; primaryColor?: unknown}
/** The company name setup wrote, if any. */
export const setupName = typeof brand.name === 'string' && brand.name.trim() ? brand.name.trim().slice(0, 200) : undefined
/** The company colour setup wrote, if any. */
export const setupColour = typeof brand.primaryColor === 'string' && /^#[0-9a-f]{6}$/i.test(brand.primaryColor) ? brand.primaryColor.toLowerCase() : undefined
