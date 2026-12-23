import {company} from './story.mjs'

// A time as the office clock shows it, and back.
export const london=stamp=>{const guess=Date.parse(stamp.replace(' ','T')+':00Z'),local=new Date(guess).toLocaleString('sv',{timeZone:company.timezone});return guess-(Date.parse(local.replace(' ','T')+'Z')-guess)}
export const wall=ms=>new Date(ms).toLocaleString('sv',{timeZone:company.timezone}).slice(0,16)
export const weekday=ms=>new Date(ms).toLocaleString('en-GB',{timeZone:company.timezone,weekday:'short'}).toLowerCase()
