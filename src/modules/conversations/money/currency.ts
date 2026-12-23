import {namesCurrency} from './amounts'
import {articleLanguages,numbers} from './article-words'
import type {Reading} from './words'

/** What a currency without digits says. On text that `plain` has folded. */
const start='(?<![\\p{L}\\p{N}])',end='(?![\\p{L}])'
const vague='few|couple(?: of)?|some|several|half|dozens?(?: of)?|hundreds of|thousands of|paar|einige|halb\\w*|quelques|demi|algunos|unos|alcuni|qualche|mezzo|enkele|alguns|uns|nagra|nogle|noen|halv|kilka|pare|pol|muutam\\w*|puoli'
// A number may go on: "venticinque", "kolmekymmentä".
const quantities=new RegExp(`${start}(?:${numbers}|(?:${vague})${end})`,'gu')
/** "Thirty euros" or "a few dollars" is a sum; "choose euros or dollars" is none. */
export const spelledSum=(sentence:string)=>[...sentence.matchAll(quantities)].some(match=>
 namesCurrency(sentence.slice(match.index!+match[0].length,match.index!+match[0].length+80).split(/[\s-]+/).filter(Boolean).slice(0,2).join(' ')))

/** Who writes, and what the reader is told to get: "I'll send you the euros", "you will get dollars". */
const persons:Readonly<Record<keyof typeof articleLanguages,string>>={
 en:`i(?:'ll|'m|'ve|'d)?|you(?:'ll| will| get| receive| are getting)|(?:to|for) you`,
 de:'ich|(?:sie|du) (?:erhalten|erhaltst|bekommen|bekommst)|(?:schick|send|uberweis|zahl|geb)\\w* (?:ihnen|dir)',
 fr:`je|j'\\w+|vous (?:rece|aur|touch)\\w*`,
 es:'yo|recibir(?:a|as|an)',
 it:'io|ricevera\\w*',
 nl:'ik|(?:je|jij|u) (?:krijgt|ontvangt)|krijg je',
 pt:'eu|recebera\\w*',
 nordic:'jag|jeg|(?:du|ni|i) (?:far|modtager|mottar)',
 pl:'ja|otrzyma\\w*|dostanie\\w*',
 fi:'mina|sinulle|saat',
}
const acts=new Map(Object.entries(articleLanguages).map(([language,one])=>[language,new RegExp(`${start}(?:(?:${one.ours})|(?:${persons[language]})${end})`,'u')]))
/** A currency alone still counts where it stands for a sum or where the company does something with it. "Press the currency and pick CAD"
 * tells how the product works and gives nothing. What cannot be read counts. */
export function standsForMoney(sentence:string,reading:Reading){
 if(!namesCurrency(sentence))return false
 const words=sentence.replace(/(?<![\p{L}])us(?= dollars?(?![\p{L}]))/gu,' ')
 return spelledSum(sentence)||!reading.length||reading.some(one=>acts.get(one.language)!.test(words))
}
