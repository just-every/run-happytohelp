import branding from '../../branding.json'
import firstRun from '../../first-run.json'

// src/branding.json is the company's committed brand. HappyToHelp's setup writes the company name and colour there
// (scripts/installer/native-local.mjs), and a deploy builds from it, so a hosted claim names the workspace from setup's
// answers. A key is absent until setup or the company writes it. The browser imports this file too.
// A deploy given the company's facts (rer deploy --answers with a company) writes its name into src/first-run.json's
// content instead, unless rer only assumed the seed's own name.
export const PRODUCT_NAME = 'HappyToHelp'
const brand = branding as {name?: unknown; primaryColor?: unknown}
const company = firstRun as {content?: {name?: unknown}; contentNameAssumed?: unknown}
const named = (value: unknown) => typeof value === 'string' && value.trim() ? value.trim().slice(0, 200) : undefined
/** The company name setup wrote, if any. */
export const setupName = named(brand.name) ?? (company.contentNameAssumed === true ? undefined : named(company.content?.name))
/** The company colour setup wrote, if any. */
export const setupColour = typeof brand.primaryColor === 'string' && /^#[0-9a-f]{6}$/i.test(brand.primaryColor) ? brand.primaryColor.toLowerCase() : undefined
