import { escape } from '../agent-door/page-frame.ts'
import type { AskMode } from './setting.mjs'

/** What the page says under each setting. `signin`: how the owner gets in without the Business, or null when there is no way yet.
 * `command`: how the owner makes the choice, in an app that has a command of its own for it. `olderEnters`: made that way, a version
 * from before the choice does not hold it. `alsoEnds`: a sentence on what else of this app ends or changes when it is made. `check`: links to what an owner checks here, because it was made before and still works. */
export interface AccessFacts { app: string; mode: 'enter' | AskMode; signin: string | null; pausedByBusiness?: boolean; command?(access: string): string; olderEnters?: boolean; alsoEnds?: string; check: { href: string; label: string }[] }

const list = (items: string[]) => `<ul class="items">${items.map(item => `<li>${item}</li>`).join('')}</ul>`
const rerCommand = (access: string) => `rer deploy --business ${access} --environment production`

/** Said beside each claim about what the Business signs: this setting is no wall around the owner's own account. */
const account = (app: string) => `<p>This is about what your Business signs. <strong>While it can still use your Cloudflare account, Run Edit Run can read what ${app} stores there, and undo this choice.</strong> To end that, take its permission back in Cloudflare.</p>`

/** The section on Agents that tells an owner, in plain words, what their Business can do in this tool. */
export function accessSection({ app: name, mode, signin, pausedByBusiness, command: line = rerCommand, olderEnters, alsoEnds, check }: AccessFacts): string {
  const command = (access: string) => `<pre class="words">${escape(line(access))}</pre>`
  const app = escape(name), section = (body: string) => `<section aria-labelledby="business-access-title" data-business-access="${mode}"><h2 id="business-access-title">What your Business can do here</h2>${body}</section>`
  if (mode === 'enter') return section(`<p>Your Business may enter. What it signs lets its agents read and work here, sets your agent policy and team, passes on your yes, and signs you in.</p>
<details><summary>Let it ask, but not enter</summary><p>Then nothing your Business signs opens ${app}. You sign in to ${app} yourself, set the rules here, and make a key for your own agent. Your Business still gets the count of what waits, a list of what agents did, and Stop.</p>${account(app)}
<p>Run this on your computer, with your own Cloudflare login:</p>${command('ask')}
<p>${signin === null ? `<strong>First set a password in ${app}.</strong> Sign-in links come through your Business now, and they stop.` : `You can still get in: ${escape(signin)}.`} Everybody is signed out once, and every agent key, pass and lasting yes from before ends, with the rules saved here before.${alsoEnds ? ' ' + escape(alsoEnds) : ''}</p></details>`)
  const words = mode === 'ask-with-words'
  return section(`<p><strong>Your Business may ask, not enter.</strong>${pausedByBusiness ? ' It has paused your agents. You can resume them above.' : ''}</p>${account(app)}
<h3>What it signs cannot</h3>${list([`let an agent, a person or itself in to ${app}`, 'read a conversation, or anything else kept here', 'allow more than your own rules allow, or resume what you paused', 'say yes in your name'
    + (words ? ', except to one exact draft whose words your own computer sent it' : ''), 'add a person or give one more access', `send you a sign-in link for ${app}`])}
<h3>What it signs can</h3>${list(['see how many requests wait, and what your agents did: the action, when, the result and the ID of the record. No names and no text', 'pause all agents, and end that pause again, but never yours', 'refuse an action or make it wait for you, on top of your rules',
    'remove a person or lower their access, and change your company name here', ...(words ? ['<strong>read the words of each request that waits, when your own computer carries them there. They can quote a customer</strong>'] : [])])}
<h3>This setting does not cover</h3>${list([`the software: ${app} and its updates come from Run Edit Run. An update can change what is said here, so take one only when you want it`, 'what your own agent writes in its reports', 'anybody else who can change your Cloudflare account, or use your computer',
    ...(check.length ? [`what was made before and still works. Check it yourself: ${check.map(({ href, label }) => `<a href="${escape(href)}">${escape(label)}</a>`).join(', ')}`] : [])])}
<details><summary>Change this</summary><p>${words ? 'To keep the words of requests here' : 'To read and answer requests in your Business, with their words'}:</p>${command(words ? 'ask' : 'ask-with-words')}<p>To let your Business enter again:</p>${command('enter')}
<p>${olderEnters ? `Versions of ${app} from before this choice do not know it. If you go back to one, your Business can enter again.` : `An older version of ${app} keeps your Business out too, but then the count and Stop wait until you update. Putting back a deployment from before you chose this brings the old access back.`}</p></details>`)
}
