# First run

A seed's first-run hook. `rer setup --answers FILE` takes what an agent knows about the company as one
`company` object (name, timeZone, locale, currency, email, phone, address, website, and what it offers:
offers, people, hours, about, or any key a seed takes). rer applies the shared keys to every seed the
same way: the setup fields a seed declares for them (Base's Business-field table) and `src/branding.json`
(timeZone, locale, currency, contact). A seed that takes first content commits `src/first-run.json`:

```json
{
  "opens": "online booking at /book",
  "takes": {
    "offers": { "label": "services", "default": [{ "name": "Initial evaluation", "minutes": 60 }] },
    "people": { "label": "practitioners" },
    "hours": { "label": "weekly hours", "default": { "mon": "09:00-17:00" } }
  }
}
```

Setup adds `"content"` (the company's values, each missing one from `default`, plus the shared keys), and
prints what it applied and what it assumed. The Worker entry wraps its handler:

```ts
import { withFirstRun } from '@runeditrun/rer/modules/first-run'
import firstRun from './first-run.json'
export default withFirstRun(worker, { content: firstRun.content, apply: applyFirstRun })
```

`apply(env, content)` writes the seed's rows as the installer, idempotently, and leaves anything the
owner already changed. It runs once per distinct content per database, never in a demo.
