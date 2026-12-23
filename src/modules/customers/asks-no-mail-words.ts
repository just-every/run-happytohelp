/** The plain ways to ask for no more mail, in the languages a request form can be shown in: English, French, Spanish,
 * German, Italian, Portuguese, Dutch, Japanese and Chinese. The text arrives in lower case, without accents on Latin
 * letters and with single spaces. A pattern names the wish itself. Words that also mean "you no longer write to me" are
 * left out or held to the start of a sentence, since a missing mail is a question somebody has to answer. */
const start="(?:^|[.!;:] ?|please,? |por favor,? |s'il vous plait,? |svp,? |bitte,? |per favore,? |prego,? |alstublieft,? |aub,? )"
/** The clause is over, and it was no question. */
const end="(?= ?(?:[.,;:!)]|$|por favor|gracias|obrigad|s'il vous plait|svp|merci|bitte|danke|per favore|grazie|alstublieft|aub|svp|bedankt|dank))"
const lines=(...sources:string[])=>sources.map(source=>new RegExp(source))

const en=[
 /\b(?:stop|quit) (?:e-?mailing|mailing|messaging|contacting|writing to) (?:me|us)\b/,
 /\b(?:stop|quit) sending (?:me |us )?(?:any )?(?:more )?(?:of )?(?:these |your )?(?:e-?mails?|mail|messages)\b/,
 /\b(?:do not|don't|never) (?:e-?mail|mail|message|contact|write to|write) (?:me|us) (?:ever )?(?:again|any ?more)\b/,
 /\b(?:do not|don't|never) send (?:me|us) (?:any(?:thing)?|more|further)(?: more| further)?(?: e-?mails?| mail| messages)?(?: ever)? ?(?:again|any ?more)\b/,
 /\b(?:want|wish|send me|send us|please),? (?:to (?:get|receive) )?no (?:more|further) (?:e-?mails?|mail|messages)\b/,
 /\bno (?:more|further) (?:e-?mails?|mail|messages),? (?:please|thanks|thank you)\b/,
 /\bi (?:do not|don't|no longer) (?:want|wish)(?: to (?:get|receive))?(?: any)?(?: more| further)?(?: of)?(?: your| these)? (?:e-?mails|mail|messages)\b/,
 /\bunsubscribe me\b/,
 /\b(?:remove|take) me (?:from|off) (?:your|the|this) (?:(?:e-?mail|mailing) )?list\b/,
]

const frMail="(?:e-?mails?|mails?|courriels?|courriers? electroniques?|messages?(?! d'erreur))"
const fr=lines(
 `\\b(?:arretez|cessez) de (?:m'ecrire|nous ecrire|me contacter|nous contacter)\\b`,
 `\\b(?:arretez|cessez) de (?:m'|nous )envoyer (?:des |ces |vos |tous ces |tous vos |autant de )?${frMail}`,
 `(?<!\\bvous )\\bne (?:m'ecrivez|nous ecrivez|me contactez|nous contactez) (?:plus|plus jamais)${end}`,
 `(?<!\\bvous )\\bne (?:m'|nous )envoyez plus (?:(?:de vos |de ces |de |d'|aucun |vos |ces )${frMail}|rien${end})`,
 `\\b(?:je ne (?:veux|souhaite|desire|voudrais)|nous ne (?:voulons|souhaitons|desirons)) plus (?:recevoir )?(?:de vos |de ces |de |d'|vos |ces |aucun )${frMail}`,
 `\\b(?:je ne (?:veux|souhaite|desire)|nous ne (?:voulons|souhaitons|desirons)) pas recevoir (?:de vos |de ces |vos |ces )${frMail}`,
 `\\b(?:desabonnez|desinscrivez)[- ]moi(?:${end}| de (?:votre|vos|la|cette|ces) (?:liste(?! d'attente)|newsletter|lettre d'information|${frMail}))`,
 `\\b(?:retirez|supprimez|enlevez)[- ]moi de (?:votre|vos|la|cette) liste(?! d'attente)`,
)

const esMail='(?:e-?mails?|mails?|correos?(?: electronicos?)?|mensajes?(?! de error))'
const es=lines(
 `(?<!\\bno )\\b(?:dejen|deje|dejad|paren|parad) (?:ya )?de (?:escribir|contactar)(?:me|nos)\\b`,
 `(?<!\\bno )\\b(?:dejen|deje|dejad|paren|parad) (?:ya )?de (?:enviar|mandar)(?:me|nos) (?:mas |sus |estos |esos |tantos |los )?${esMail}`,
 `${start}(?:deja|para) (?:ya )?de (?:(?:escribir|contactar)(?:me|nos)\\b|(?:enviar|mandar)(?:me|nos) (?:mas |tus |estos |esos |tantos )?${esMail})`,
 `\\bno (?:me|nos) (?:escriban?|escribas|contacten?|contactes) (?:nunca )?mas${end}`,
 `\\bno (?:me|nos) (?:envien?|envies|manden?|mandes) (?:nunca )?(?:mas ${esMail}|(?:sus |estos |esos )?${esMail} (?:nunca )?mas${end}|nada mas${end})`,
 `\\bno (?:quiero|deseo|queremos|deseamos) (?:recibir |que (?:me|nos) (?:envien|manden) )(?:mas |sus |estos |esos )${esMail}`,
 `\\bno (?:quiero|queremos) mas ${esMail}`,
 `\\bya no (?:quiero|deseo|queremos|deseamos) (?:recibir |que (?:me|nos) (?:envien|manden) )(?:mas |sus |estos |esos )?${esMail}`,
 `\\b(?:denme|deme|dadme|dame|darme) de baja (?:de|en) (?:la|su|esta|sus|estos|los) (?:lista(?! de espera)|boletin|newsletter|${esMail})`,
 `\\b(?:quiten|quite|saquen|saque|eliminen|elimine|borren|borre)me de (?:la|su|esta) lista(?! de espera)\\b`,
)

const deMail='(?:e-?mails?|mails?|nachrichten?)'
const de=lines(
 `(?<!\\b(?:warum|wieso|weshalb|wenn|dass|falls) )\\b(?:schreiben|mailen|kontaktieren) sie (?:mir|mich|uns) (?:bitte )?(?:nicht mehr|nie mehr|nie wieder)${end}`,
 `\\bbitte (?:schreibt?|mailt?|kontaktiert?) (?:mir|mich|uns) (?:nicht mehr|nie mehr|nie wieder)${end}`,
 `(?<!\\b(?:warum|wieso|weshalb|wenn|dass|falls) )\\b(?:schicken|senden) sie (?:mir|uns) (?:bitte )?keine (?:weiteren ${deMail}|${deMail} mehr)\\b(?! ?\\?)`,
 `\\bbitte (?:schickt?|sende|sendet) (?:mir|uns) keine (?:weiteren ${deMail}|${deMail} mehr)\\b`,
 `\\bhoren sie (?:bitte )?auf,? (?:mir|mich|uns) (?:standig |immer )?(?:${deMail} zu (?:schicken|senden)|zu (?:schreiben|mailen|kontaktieren))\\b`,
 `\\b(?:ich (?:mochte|will|wunsche)|wir (?:mochten|wollen|wunschen)) (?:bitte |von ihnen )?keine (?:weiteren ${deMail}(?: von ihnen)?|${deMail} (?:von ihnen )?mehr(?: von ihnen)?)(?: (?:erhalten|bekommen|empfangen)\\b|${end})`,
 `\\b(?:ich (?:mochte|will|wunsche)|wir (?:mochten|wollen|wunschen)) keine ${deMail} von ihnen (?:erhalten|bekommen|empfangen)\\b`,
 `${start}keine (?:weiteren ${deMail}|${deMail} mehr)${end}`,
 `\\b(?:nehmen|streichen|entfernen|loschen) sie (?:mich|uns) (?:bitte )?(?:aus|von) (?:ihrem|ihrer|dem|der|diesem|dieser) (?:e-?mail-?|mailing-?)?(?:verteiler|liste|newsletter)\\b`,
 `\\bmelden sie (?:mich|uns) (?:bitte )?(?:vom|von (?:ihrem|diesem|dem)) (?:newsletter|verteiler) ab\\b`,
)

const itMail='(?:e-?mail|mail|messaggi(?! di errore))'
const it=lines(
 `(?<!\\bnon )\\b(?:smettete|smettetela|smetta|smetti|smettila|smettiamola|basta) di (?:scriver|contattar)(?:mi|ci)\\b`,
 `(?<!\\bnon )\\b(?:smettete|smettetela|smetta|smetti|smettila|basta) di (?:mandar|inviar)(?:mi|ci) (?:altre |altri |queste |questi |le vostre |i vostri |tutte queste )?${itMail}\\b`,
 `\\bnon (?:scrivete|contattate|scriver|contattar)(?:mi|ci) (?:mai )?piu${end}`,
 `\\bnon (?:mi|ci) (?:scriva|contatti) (?:mai )?piu${end}`,
 `${start}non (?:mi|ci) (?:scrivete|contattate) (?:mai )?piu${end}`,
 `\\bnon (?:(?:mandate|inviate)(?:mi|ci)|(?:mi|ci) (?:mandi|invii)) (?:mai )?(?:piu|altre|altri) (?:altre |le vostre |i vostri |queste )?${itMail}\\b`,
 `${start}non (?:mi|ci) (?:mandate|inviate) (?:mai )?(?:piu|altre|altri) (?:altre |le vostre |i vostri |queste )?${itMail}\\b(?! ?\\?)`,
 `\\bnon (?:voglio|desidero|vorrei|vogliamo|desideriamo) (?:piu (?:ricevere )?|ricevere (?:piu |altre |altri |(?=le vostre |i vostri |queste )))(?:altre |le vostre |i vostri |queste |vostre )?${itMail}\\b`,
 `\\bdisiscrivetemi(?:${end}| dalla | da questa )`,
 `\\b(?:cancellate|togliete|rimuovete|eliminate)mi dal(?:la)? (?:vostra |vostro |questa )?(?:lista|mailing list|newsletter)\\b(?! d(?:'| di )?attesa)(?! di attesa)`,
)

const ptMail='(?:e-?mails?|mails?|correios? eletronicos?|mensage(?:m|ns)(?! de erro))'
const pt=lines(
 `(?<!\\bnao )\\b(?:parem|pare|deixem|deixe) de (?:(?:me|nos) (?:escrever|contatar|contactar|incomodar)|(?:escrever|contatar|contactar|incomodar)-(?:me|nos))\\b`,
 `(?<!\\bnao )\\b(?:parem|pare|deixem|deixe) de (?:(?:me|nos) (?:enviar|mandar)|(?:enviar|mandar)-(?:me|nos)) (?:mais |esses |estes |os seus |os vossos |tantos )?${ptMail}`,
 `\\bnao (?:me|nos) (?:escrevam?|contatem?|contactem?) (?:nunca )?mais${end}`,
 `\\bnao (?:me |nos )?(?:enviem?|mandem?) (?:nunca )?mais (?:(?:nenhum |nenhuma )?${ptMail}|nada${end})`,
 `\\bnao (?:quero|desejo|queremos|desejamos|pretendo) (?:mais (?:receber )?|receber (?:mais |nenhum |(?=os seus |os vossos |esses |estes )))(?:os seus |os vossos |esses |estes )?${ptMail}`,
 `\\b(?:retirem?|removam?|tirem?)-(?:me|nos) d(?:a|esta|essa) (?:vossa |sua )?lista(?! de espera)\\b`,
 `\\b(?:me|nos) (?:retirem?|removam?|tirem?) d(?:a|esta|essa) (?:sua )?lista(?! de espera)\\b`,
)

const nlMail='(?:e-?mails?|mails?|mailtjes|berichten)'
const nlPlease='(?:alstublieft |alsjeblieft |aub |a\\.u\\.b\\. |svp )?'
const nl=lines(
 `(?<!\\b(?:ik|we|wij|jullie|u|je|niet|willen|wil) )\\bstop(?:pen)? ${nlPlease}met (?:(?:het )?(?:mailen|e-mailen)\\b|(?:het )?(?:sturen|versturen|zenden) van (?:deze |die |jullie |uw )?${nlMail}\\b|(?:mij|me|ons) (?:te (?:mailen|e-mailen|schrijven|contacteren|benaderen)\\b|(?:steeds )?(?:deze |die |jullie |uw )?${nlMail} te (?:sturen|zenden)\\b))`,
 `\\b(?:(?:e-?)?mail|schrijf|contacteer|benader) (?:mij|me|ons) ${nlPlease}(?:niet meer|nooit meer|niet weer)${end}`,
 `\\b(?:stuur|zend) (?:mij|me|ons) ${nlPlease}geen (?:verdere ${nlMail}|${nlMail} meer)\\b`,
 `\\b(?:ik (?:wil|wens)|(?:wij|we) (?:willen|wensen)) (?:graag )?geen (?:verdere ${nlMail}|${nlMail} meer)(?: van (?:u|jullie))?(?: (?:meer )?(?:ontvangen|krijgen|te ontvangen)\\b|${end})`,
 `${start}geen (?:verdere ${nlMail}|${nlMail} meer)${end}`,
 `\\b(?:haal|verwijder|schrap) (?:mij|me|ons) ${nlPlease}(?:van|uit) (?:de|uw|jullie|deze) (?:mailing|verzend|mail|e-mail)?-?(?:lijst|list|bestand)\\b`,
 `\\bschrijf (?:mij|me|ons) ${nlPlease}uit (?:voor|van|uit) (?:de|uw|jullie|deze) (?:nieuwsbrief|mailinglijst|mailinglist|${nlMail})`,
)

const jaMail='(?:メール|メッセージ|メルマガ)'
const jaStop='(?:しないで|送らないで|送信しないで|配信しないで|送ってこないで|よこさないで|やめて|止めて|いりません|要りません|いらない|要らない|不要です|結構です)'
const ja=lines(
 `(?:もう|今後|これ以上|二度と|以後)[^。！？!?]{0,12}(?:${jaMail}|連絡)(?:を|は|も)?${jaStop}`,
 `(?:${jaMail}|連絡)(?:を|は)(?:もう|今後|これ以上|二度と|以後)(?:は)?${jaStop}`,
 `${jaMail}(?:の)?(?:配信|送信)(?:登録)?(?:を|は)?(?:停止|解除|中止)(?:して(?:ください|下さい|ほしい|欲しい)|(?:を|の)?お願い|(?:を)?希望)`,
 `${jaMail}(?:の)?(?:配信|送信)(?:を|は)?(?:やめて|止めて)(?:ください|下さい|ほしい|欲しい)`,
 `${jaMail}(?:を|は)?(?:送る|送信する|送りつける|送ってくる)の(?:を|は)?(?:やめて|止めて)`,
 `(?<!迷惑)${jaMail}(?:を|は)?(?:受け取りたく(?:ありません|ない)|受信したく(?:ありません|ない)|希望しません)`,
 `(?:配信リスト|配信先|メーリングリスト|メールリスト)から[^。！？!?]{0,6}(?:外して|削除して|除外して)`,
)

const zhMail='(?:电子|電子)?(?:邮件|郵件|信息|訊息|消息|短信|簡訊)'
const zhNot='(?:不要再|别再|別再|请勿再|請勿再|勿再|不要继续|不要繼續)'
const zhMe='(?:我|我们|我們)'
const zhSend='(?:发送|發送|寄送|发|發|寄)'
const zhThese='(?:任何|这些|這些|更多|这种|這種|垃圾|广告|廣告|的)*'
const zh=lines(
 `${zhNot}(?:给|給|向)${zhMe}${zhSend}(?:了)?(?:${zhThese}${zhMail}|(?=[。，！!,. ]|$))`,
 `${zhNot}${zhSend}${zhThese}${zhMail}(?:给我|給我|了|[。！!. ]|$)`,
 `${zhNot}(?:联系|聯繫|聯絡|联络|打扰|打擾)${zhMe}`,
 `${zhNot}(?:给|給)${zhMe}(?:写信|寫信)`,
 `(?:不想|不愿意|不願意|不希望)(?:再|继续|繼續)(?:收到|接收)(?:你们|你們|您|贵公司|貴公司)?${zhThese}${zhMail}`,
 `(?:请|請)(?:你们|你們|您|立即|马上|馬上|立刻)*停止(?:(?:给|給|向)${zhMe})?${zhSend}${zhThese}${zhMail}`,
 `(?:退订|退訂|取消订阅|取消訂閱)(?:你们|你們|贵公司|貴公司)?${zhThese}(?:${zhMail}|电子报|電子報)`,
 `(?:把|将|將)我(?:从|從)[^。，！？!?]{0,8}(?:邮件列表|郵件列表|邮件名单|郵件名單|邮寄名单|郵寄名單)(?:中|里|裡)?(?:移除|删除|刪除|去掉)`,
)

export const asksInEveryLanguage=[en,fr,es,de,it,pt,nl,ja,zh].flat()
