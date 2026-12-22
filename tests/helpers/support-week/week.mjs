// One working week at Larkspur, an invented company that sells invoicing software to small studios. Everybody and
// everything here is made up. A line is one message a customer sends: day (0 is Monday), local time, person, words.
// `mail` opens an email ticket and `chat` a widget chat; `re` answers in the thread of an earlier line. `topic` is what
// the message is about and never reaches the desk: the script checks the Friday report against it.
export const company={name:'Larkspur',timezone:'Europe/Berlin',owner:'Noor Haddad',email:'noor@larkspur.example'}

export const topics=['Bank feed','Sign-in','Export','Billing','Team access','Bug','Refund','How-to','Legal','Spam']

export const articles=[
 {slug:'sign-in',title:'Sign in or reset your password',content:'Choose Forgot password on the sign-in page. The link works once, for 30 minutes. Look in your spam folder and allow mail from hello@larkspur.example.'},
 {slug:'export',title:'Export invoices to CSV or PDF',content:'Open Invoices, choose a period, then Export. CSV has one row per invoice. PDF puts all invoices of the period in one ZIP file.'},
 {slug:'teammates',title:'Add a teammate',content:'Open Settings, Team, Invite. An invitation works for 7 days; choose Resend for a fresh one. Give the role Approver to anyone who approves invoices.'},
 {slug:'card',title:'Change your card or download receipts',content:'Open Settings, Plan. Change card replaces the card for the next payment. Receipts lists every payment as a PDF. Cancel ends the plan at the end of the paid month.'},
 {slug:'refunds',title:'Refund policy',content:'We refund a plan in full within 14 days of payment. After 14 days the owner of Larkspur decides each request.'},
]

export const people={
 mira:['Mira Okafor','mira@papercrane.example'],jonas:['Jonas Weir','jonas@weirphoto.example'],tilly:['Tilly Marsh','tilly@marshprints.example'],
 rupert:['Rupert Vance','rupert@vancejoinery.example'],ana:['Ana Sousa','ana.sousa@fernhilldental.example'],tom:['Tom Becker','tom.becker@fernhilldental.example'],
 seo:['Rank Rocket','deals@rank-rocket.example'],dev:['Dev Patel','dev@patelframes.example'],leah:['Leah Frost','leah@frostceramics.example'],
 paolo:['Paolo Conti','paolo@contilegno.example'],amara:['Amara Diallo','amara@dialloknits.example'],sanne:['Sanne de Wit','sanne@dewitgardens.example'],
 yusuf:['Yusuf Demir','yusuf@demirprint.example'],greta:['Greta Lind','greta@lindtextil.example'],mei:['Mei Tanaka','mei@tanakapaper.example'],
 voss:['Dr. Albrecht Voss','kanzlei@voss-recht.example'],casino:['Lucky Reels','win@lucky-reels.example'],nia:['Nia Roberts','nia@robertssigns.example'],
 omar:['Omar Farouk','omar@faroukglass.example'],hugo:['Hugo Blanc','hugo@blancreliure.example'],isla:['Isla Byrne','isla@byrnebakes.example'],
 lars:['Lars Holm','lars@holmboats.example'],bea:['Bea Novak','bea@novakfilm.example'],chidi:['Chidi Eze','chidi@ezeleather.example'],
 kofi:['Kofi Mensah','kofi@mensahmaps.example'],petra:['Petra Kral','petra@kralkeramik.example'],finn:['Finn Doyle','finn@doyletiles.example'],
 rosa:['Rosa Lima','rosa@limalamps.example'],ivo:['Ivo Marin','ivo@marinsails.example'],wren:['Wren Castle','wren@castlechairs.example'],
}

const mail=(id,day,time,from,topic,subject,text,more)=>({id,day,time,from,channel:'email',topic,subject,text,...more})
const chat=(id,day,time,from,topic,text)=>({id,day,time,from,channel:'widget',topic,text})
const re=(id,day,time,to,text,more)=>({id,day,time,re:to,text,...more})
export const messages=[
 mail('mira-1',0,'08:12','mira','Sign-in','Cannot sign in','I asked for a new password three times this morning and the email never comes. What can I do?'),
 mail('jonas-1',0,'08:40','jonas','Bank feed','Bank feed stopped','Since Saturday no bank transactions arrive in Larkspur. The bank feed page says Paused. How do I start it again?'),
 chat('tilly-1',0,'09:05','tilly','Export','Hi! My accountant wants all invoices of last year as a spreadsheet. Where do I get that?'),
 mail('rupert-1',0,'09:31','rupert','Bug','Invoices sent twice','Two of my clients got the same invoice twice on Friday, numbers 2291 and 2294. Please look into it.'),
 mail('ana-1',0,'10:20','ana','Bug','Logo missing on PDF invoices','Our logo has disappeared from the PDF invoices since your update last week. Fernhill Dental, account 1180.'),
 mail('seo-1',0,'11:15','seo','Spam','Boost your Google ranking','Dear website owner, we put you on page one of Google in 30 days. Reply for prices.'),
 chat('dev-1',0,'12:02','dev','Team access','How do I add my colleague so they can write invoices too?'),
 mail('leah-1',0,'13:30','leah','Billing','New bank card','My bank sent me a new card. Where do I change it before the next payment on the 15th?'),
 mail('paolo-1',0,'14:45','paolo','Bank feed','Connection to my bank','Larkspur asks me to renew the connection to my bank, but I cannot find where. Can you tell me the steps?'),
 chat('amara-1',0,'16:10','amara','How-to','Is there a Larkspur app for my phone?'),
 mail('rupert-2',1,'08:25','rupert','Bug','STILL sending invoices twice','I wrote yesterday. Another client, invoice 2297, got two copies last night. This makes me look like a fool. Fix it.'),
 mail('tom-1',1,'09:10','tom','Bug','No logo on our invoices','Hello, I do the books at Fernhill Dental. The logo is gone from our invoice PDFs. Do you know about this?'),
 mail('sanne-1',1,'09:50','sanne','Refund','Refund for the yearly plan','I paid 228 euros for the yearly plan five weeks ago and closed my business since. Can I have my money back?'),
 chat('yusuf-1',1,'10:30','yusuf','Export','I exported the CSV but I need one PDF per invoice. Is that possible?'),
 mail('greta-1',1,'11:20','greta','Bug','VAT is wrong','The VAT on my invoices is wrong.'),
 re('jonas-2',1,'13:05','jonas-1','That did it, the transactions are back. Thank you!',{thanks:true}),
 mail('mei-1',1,'14:15','mei','Bank feed','Bank feed paused','The bank feed says Paused and my payments are not matched any more. What do I press?'),
 re('tilly-2',1,'15:40','tilly-1','Found it, thanks!',{thanks:true}),
 re('paolo-2',1,'16:30','paolo-1','I renewed it as you said, but the payments from Friday to Monday are still missing.'),
 mail('rupert-3',2,'08:05','rupert','Bug','Third time I write to you','Third message in three days. Invoice 2302 went out twice as well. If nobody calls me today I cancel and tell everyone why.'),
 mail('voss-1',2,'09:00','voss','Legal','Formal notice: use of the name Larkspur','On behalf of our client Larkspur Verlag GmbH we demand that you stop using the name Larkspur in Germany and confirm this in writing within 14 days.'),
 mail('casino-1',2,'09:45','casino','Spam','You have 500 free spins','Congratulations! Claim your 500 free spins today only.'),
 chat('nia-1',2,'10:35','nia','Bank feed','I renewed my bank connection and now some payments are there twice. How do I remove them?'),
 mail('omar-1',2,'11:50','omar','Team access','Invitation has expired','My assistant opened the invitation too late and it says expired. What now?'),
 re('sanne-2',2,'13:20','sanne-1','Good afternoon. When will the money be in my account?'),
 mail('hugo-1',2,'14:40','hugo','How-to','Start invoice numbers at 1','New year: can I start my invoice numbers at 1 again?'),
 mail('isla-1',2,'15:55','isla','Sign-in','Sign-in link in spam','Your sign-in email always lands in my spam folder and by then the link is too old. Can you help?'),
 re('mira-2',3,'08:20','mira-1','It is happening again. No email since yesterday evening, also not in spam.'),
 mail('lars-1',3,'09:15','lars','Bank feed','Bank feed needs consent','A message says my consent for the bank feed has ended. Where do I give it again?'),
 chat('bea-1',3,'10:05','bea','Billing','Where can I download the receipts for my subscription?'),
 re('ana-2',3,'11:30','ana-1','The invoices are fine now, but the logo is still missing on payment reminders.'),
 mail('chidi-1',3,'12:45','chidi','Export','All invoices as PDF','For my tax office I need every invoice of the year as PDF. Must I open each one?'),
 re('rupert-4',3,'14:10','rupert-3','Thank you for the call. No doubles last night. I will stay.',{thanks:true}),
 chat('kofi-1',3,'15:30','kofi','Bank feed','My bank feed is paused, where do I renew it?'),
 re('leah-2',3,'16:20','leah-1','I am away until 25 January and will read your message then.',{subject:'Automatic reply: New bank card',automatic:true}),
 mail('petra-1',4,'08:35','petra','Billing','Cancel at the end of the month','Please tell me how to cancel my plan at the end of the month.'),
 mail('finn-1',4,'09:20','finn','Bank feed','Bank feed: consent expired','Consent expired, it says. How do I get my bank feed going again?'),
 chat('rosa-1',4,'10:10','rosa','Team access','Can my partner approve invoices without being an admin?'),
 re('tom-2',4,'11:00','tom-1','The logo is back on the invoices, thank you.',{thanks:true}),
 mail('ivo-1',4,'12:30','ivo','Bug','Dashboard total is wrong','The dashboard says 14,200 for December, but my invoices add up to 12,900.'),
 mail('wren-1',4,'14:20','wren','How-to','VAT number on invoices','Where do I enter my VAT number so that it shows on every invoice?'),
 re('mei-2',4,'15:10','mei-1','It is paused again since this morning. Do I have to do this every week?'),
]
