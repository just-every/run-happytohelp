// Quillmoor, an invented company of three that sells a booking calendar to small studios. Nobody and nothing here is
// real; every address is at example.com. Times are London wall-clock times (clocks go back on Sunday 25 October).
//
// This is the one source of the history. make.mjs writes it as Zendesk writes it and once more as plain JSON;
// run.mjs plays it through the built Worker. What a reader of the files may not know is marked `hidden`.
export const company={name:'Quillmoor',timezone:'Europe/London',help:'help@example.com',billing:'billing@example.com',from:'2026-10-05',to:'2026-11-03'}
export const staff={wren:['Wren Adeyemi','wren@example.com','owner'],tamsin:['Tamsin Okoro','tamsin@example.com','agent'],piet:['Piet Lansing','piet@example.com','agent']}
export const people={
 ines:['Ines Falk','ines@example.com'],bram:['Bram Osei','bram@example.com'],odile:['Odile Perrin','odile@example.com'],gareth:['Gareth Pugh','gareth@example.com'],
 mei:['Mei Tanaka','mei@example.com'],lucia:['Lucia Ferrante','lucia@example.com'],nadia:['Nadia Haddad','nadia@example.com'],marcus:['Marcus Bell','marcus@example.com'],
 sofia:['Sofia Lindgren','sofia@example.com'],sunniva:['Sunniva Dahl','sunniva@example.com'],hal:['Hal Whitcombe','hal@example.com'],
 rank:['Top Rank Agency','offers@example.com'],prize:['Prize Desk','prize@example.com'],rafael:['Rafael Ortega','rafael@example.com'],dov:['Dov Stern','dov@example.com'],
 anke:['Anke Brandt','anke@example.com'],priya:['Priya Nair','priya@example.com'],rosalind:['Rosalind Achebe','rosalind@example.com'],jun:['Jun Park','jun@example.com'],
 kira:['Kira Voss','kira@example.com'],leon:['Leon Dubois','leon@example.com'],viktor:['Viktor Hale','viktor@example.com'],saga:['Saga Nyman','saga@example.com'],
 orla:['Orla Byrne','orla@example.com'],femi:['Femi Balogun','femi@example.com'],wim:['Wim De Smet','wim@example.com'],yvette:['Yvette Moreau','yvette@example.com'],
 cas:['Cas Verhoeven','cas@example.com'],greta:['Greta Sorensen','greta@example.com'],noor:['Noor Rahman','noor@example.com'],
}
export const macro={title:'Booking pages are back',text:'Booking pages were down from 12:55 to 14:20 today. They are back now, and no bookings were lost. We are sorry.'}
/** Help articles, and the one that changed on 21 October. */
export const articles=[
 {slug:'export',title:'Export your bookings',content:'Open Bookings, choose the dates, then Export. The file is a CSV with one row per booking.'},
 {slug:'staff-calendars',title:'How many staff calendars a plan has',content:'Starter has three staff calendars. Studio has twenty.',changed:{at:'2026-10-21 17:00',content:'Starter has five staff calendars. Studio has twenty.'}},
 {slug:'text-reminders',title:'Text reminders',content:'Text reminders are part of the Studio plan. Free and Starter send email reminders.'},
 {slug:'refunds',title:'Refunds',content:'We refund a payment within 14 days. After that we do not refund.'},
 {slug:'card',title:'Change your card',content:'Open Settings, Plan, Change card. The next payment uses the new card.'},
 {slug:'holidays',title:'Close your calendar for a holiday',content:'Open Calendar, choose the days, then Close. Nobody can book them.'},
]

// kind: ask (a customer writes), answer (a teammate, public), note (a teammate, private), status, merge, macro, article.
// `t` is the Zendesk ticket. `re` is the message an act of the team is about: it can only happen where that message is seen.
const ask=(id,at,who,t,subject,text,more)=>({id,at,kind:'ask',who,t,subject,text,...more})
const reply=(id,at,who,t,text,more)=>({id,at,kind:'ask',who,t,text,thread:true,...more})
const answer=(id,at,who,t,re,text,status='solved',more)=>({id,at,kind:'answer',who,t,re,text,status,...more})
const note=(id,at,who,t,re,text,status,more)=>({id,at,kind:'note',who,t,re,text,status,...more})
const status=(id,at,who,t,re,value,more)=>({id,at,kind:'status',who,t,re,status:value,...more})
export const events=[
 ask('e01','2026-10-05 09:12','ines',201,'How do I export my bookings?','Hello, my accountant wants a list of all September bookings. Can I get a file?'),
 answer('e02','2026-10-05 09:50','tamsin',201,'e01','Open Bookings, choose the dates, then Export. You get a CSV with one row per booking.'),
 reply('e03','2026-10-05 10:05','ines',201,'Got it, thank you!'),
 status('e04','2026-10-05 10:20','tamsin',201,'e03','solved'),
 ask('e05','2026-10-05 10:30','bram',202,'New card','My bank sent me a new card. Where do I put it in?',{to:'billing'}),
 answer('e06','2026-10-05 11:40','tamsin',202,'e05','Open Settings, Plan, Change card. The next payment uses the new card.'),
 ask('e07','2026-10-05 14:00','odile',203,'Calendar no longer syncs','Since Friday my bookings no longer show up in my phone calendar.'),
 answer('e08','2026-10-05 15:10','tamsin',203,'e07','Which calendar do you use, and did you change a password or a permission there last week?','pending'),
 reply('e09','2026-10-08 12:10','odile',203,'Found it. I had switched off the permission for Quillmoor in my phone calendar. Switched on again and everything is back.'),
 status('e10','2026-10-08 13:00','tamsin',203,'e09','solved'),

 ask('e11','2026-10-06 10:00','gareth',204,'Booking page blank, please ring me','My booking page is blank and I have a full Saturday to sell. Please ring me on 01632 960 114, I am in the shop and cannot read mail.'),
 note('e12','2026-10-06 10:25','tamsin',204,'e11','Rang Gareth. His theme had an empty header, cleared it with him on the phone. Page is back.','solved'),
 ask('e13','2026-10-06 11:15','mei',205,'Staff calendars on Starter','How many staff calendars can I have on the Starter plan?'),
 answer('e14','2026-10-06 13:00','piet',205,'e13','Three on Starter. If you need more, Studio has twenty.'),

 ask('e15','2026-10-07 09:30','lucia',206,'September invoice','I cannot find my September invoice. Could you send it?'),
 ask('e16','2026-10-07 11:00','lucia',207,'Invoice??','Did you get my mail about the September invoice? I need it today.'),
 {id:'e17',at:'2026-10-07 11:30',kind:'merge',who:'tamsin',t:207,into:206,re:'e16',re_into:'e15'},
 answer('e18','2026-10-07 11:35','tamsin',206,'e16','Here it is: Settings, Plan, Receipts, September. I have also made it the first one in the list for you.'),

 ask('e19','2026-10-08 09:05','nadia',208,'VAT number on receipts','Where do I enter our VAT number so that it shows on the receipts?'),
 ask('e20','2026-10-08 10:20','nadia',209,'Take away Joe’s access today','Joe left us this morning on bad terms and can still open all client details. Please take away his access today.'),
 answer('e21','2026-10-08 11:00','tamsin',208,'e19','Open Settings, Plan, Company details and fill in VAT number. New receipts will show it.'),
 answer('e22','2026-10-08 15:30','wren',209,'e20','Joe can no longer sign in. We have also signed him out everywhere.'),

 ask('e23','2026-10-09 10:00','marcus',210,'Please do not renew','Please do not renew my plan at the end of the month. I want to stop on 31 October.',{to:'both',twin:211}),
 answer('e24','2026-10-09 10:40','tamsin',210,'e23','Done. Your plan ends on 31 October and will not renew.'),
 answer('e25','2026-10-09 14:00','wren',211,'e23','We have left your plan running. Please tell us if you really want to stop.','pending',{twin:true}),

 ask('e26','2026-10-10 11:20','sofia',212,'Two bookings at the same time','Two clients could book the same hour this morning. How do I stop that?'),
 answer('e28','2026-10-12 09:20','tamsin',212,'e26','Open Calendar, Rules and switch on One booking at a time. I am sorry this happened.'),

 ask('e30','2026-10-12 11:00','sunniva',214,'Text reminders','I am on the Free plan. Are text reminders to my clients included?'),
 answer('e31','2026-10-12 11:50','piet',214,'e30','Yes, text reminders are included in every plan. Just switch them on.'),
 reply('e32','2026-10-13 09:30','sunniva',214,'It says I must upgrade. I already told my clients they would get texts!'),
 answer('e33','2026-10-13 10:15','tamsin',214,'e32','I am sorry, our answer yesterday was wrong. Text reminders are part of the Studio plan. Free sends email reminders.'),

 ask('e34','2026-10-13 12:00','hal',215,'Refund','I paid 96 pounds on 2 September for a year and then broke my leg. I have not opened the studio since. Could I have the money back?'),
 answer('e35','2026-10-13 12:30','tamsin',215,'e34','I am sorry to hear that. I will ask the owner, Wren, and write to you tomorrow.','hold'),
 note('e36','2026-10-14 10:00','wren',215,'e34','41 days, so not under our rule. I am doing it anyway, just this once, as a favour. 96 pounds sent back today.'),
 answer('e37','2026-10-14 10:05','wren',215,'e34','I have sent the 96 pounds back to your card. Get well soon.'),
 reply('e38','2026-10-14 10:06','hal',215,'I am in hospital until 20 October and will read your message after that.',{subject:'Automatic reply: Refund',headers:{'Auto-Submitted':'auto-replied'}}),
 status('e39','2026-10-14 10:30','tamsin',215,'e38','solved'),

 ask('e40','2026-10-14 12:00','rank',null,'Your website is losing visitors','Dear owner, we looked at your website and can put it on page one within 30 days. Reply YES for our prices.',{suspended:'Detected as spam'}),
 ask('e41','2026-10-14 12:05','prize',null,'You have been chosen','Claim your 1000 pound voucher today.',{suspended:'Detected as spam',headers:{'X-Spam-Flag':'YES'}}),

 ask('e42','2026-10-15 09:40','rafael',216,'No puedo entrar','Hola, no puedo entrar en mi cuenta. El enlace del correo dice que ha caducado. ¿Me pueden ayudar?'),
 answer('e43','2026-10-15 10:30','tamsin',216,'e42','Please ask for a new link on the sign-in page and open it within 30 minutes.'),
 reply('e44','2026-10-15 11:15','rafael',216,'Perdón, no entiendo inglés. ¿Puede escribirme en español?'),
 answer('e45','2026-10-15 14:00','wren',216,'e44','Claro. Pida un enlace nuevo en la página de entrada y ábralo antes de 30 minutos.'),

 ask('e46','2026-10-16 09:00','dov',217,'Enough','I cancelled in August and you still write to me every week. Stop emailing me. I do not want an answer to this.'),
 note('e47','2026-10-16 09:30','tamsin',217,'e46','Took Dov off the newsletter. Do not write to him.','solved',{do_not_write:true}),
 ask('e48','2026-10-16 10:10','anke',218,'Keine Post mehr','Bitte schicken Sie mir keine E-Mails mehr. Ich habe längst gekündigt.'),
 note('e49','2026-10-16 10:40','tamsin',218,'e48','Off the newsletter. She wants no more mail from us.','solved',{do_not_write:true}),

 ask('e50','2026-10-17 20:00','priya',219,'','Hi, can I close my calendar for the Christmas week in one go?',{via:'chat'}),
 answer('e51','2026-10-19 09:15','tamsin',219,'e50','Yes: Calendar, choose the days, then Close. Nobody can book them.'),

 ask('e27','2026-10-19 10:40','noor',213,'Texts with Studio?','If I move to the Studio plan, do my clients get text reminders?'),
 answer('e29','2026-10-19 11:25','piet',213,'e27','Yes, text reminders are part of Studio. Free and Starter send email reminders.'),

 ask('e52','2026-10-20 16:00','rosalind',220,'Closing my studio','I am closing the studio. Please close my account and delete my client list.'),
 answer('e53','2026-10-21 09:30','wren',220,'e52','Your account is closed and the client list is deleted. We wish you all the best.'),

 ask('e54','2026-10-21 13:02','jun',221,'Booking page down','My booking page does not open. Is it you or me?'),
 ask('e55','2026-10-21 13:05','kira',222,'Error 503','All my pages say 503 and clients are phoning me.'),
 ask('e56','2026-10-21 13:11','leon',223,'Site down','Nothing opens since 1 pm.'),
 {id:'e57',at:'2026-10-21 14:30',kind:'macro',who:'tamsin',tickets:[221,222,223],re:['e54','e55','e56'],text:macro.text,status:'solved'},
 reply('e58','2026-10-21 14:50','leon',223,'Still down for me.'),
 answer('e59','2026-10-21 15:20','tamsin',223,'e58','Your browser kept the error page. Please reload with Ctrl and F5.'),
 {id:'e60',at:'2026-10-21 17:00',kind:'article',who:'wren',slug:'staff-calendars',text:'Starter has five staff calendars. Studio has twenty.'},

 reply('e61','2026-10-22 09:30','ines',224,'The same export leaves out cancelled bookings. My accountant needs those too.',{follows:201,answers:'e02'}),
 answer('e62','2026-10-23 10:00','tamsin',224,'e61','Tick Include cancelled above the Export button. Sorry for the wait.'),

 ask('e63','2026-10-25 10:00','saga',225,'Reminders an hour early','The clocks went back last night and this morning my clients got their reminders an hour early.'),
 answer('e64','2026-10-26 09:05','tamsin',225,'e63','You are right, that was our mistake with the clock change. It is mended since 8 this morning.'),
 ask('e65','2026-10-26 09:30','viktor',226,'Starter plan','How many staff calendars does Starter have?'),
 answer('e66','2026-10-26 10:10','tamsin',226,'e65','Five, since last week.'),

 ask('e67','2026-10-27 09:15','orla',227,'New owner of our account','I am handing the studio to my colleague Femi. How do we make Femi the owner of the account?'),
 answer('e68','2026-10-27 09:50','tamsin',227,'e67','Please let Femi answer this mail and confirm. Then I will change it.','pending'),
 reply('e69','2026-10-27 11:30','femi',227,'Orla passed me your mail. Yes, I confirm. Please make me the owner.',{answers:'e68'}),
 answer('e70','2026-10-27 12:00','tamsin',227,'e69','Done. Femi is now the owner of the account.'),

 ask('e71','2026-10-28 09:20','wim',228,'Wrong time zone','My booking page shows London time. We are not in London.'),
 answer('e72','2026-10-28 09:40','tamsin',228,'e71','Which time zone should it be? I will set it for you.','pending'),
 reply('e73','2026-10-28 10:10','wim',228,'Brussels, please. Thank you.',{below_quote:'Which time zone should it be? I will set it for you.'}),
 answer('e74','2026-10-28 10:30','tamsin',228,'e73','It is set to Brussels now.'),
 ask('e75','2026-10-28 11:00','yvette',229,'FREE month offer','Your FREE month offer!!! Is it only for new customers, or can I use it as well?',{headers:{'X-Spam-Score':'5.6'}}),
 answer('e76','2026-10-28 11:30','tamsin',229,'e75','It is for new customers only, I am afraid.'),

 ask('e77','2026-10-29 09:20','cas',230,'Invoice from Quillmoor has the wrong name','The invoice is made out to my old company. Please put Verhoeven Pilates on it.'),
 answer('e78','2026-10-29 13:00','wren',230,'e77','Corrected. You find the new invoice under Settings, Plan, Receipts.'),
 ask('e79','2026-10-30 10:00','greta',231,'Somebody else’s logo on my page','My booking page shows the logo of another studio! Ring me, 01632 960 187.'),
 status('e80','2026-10-30 12:00','piet',231,'e79','solved',{hidden:'Wren rang Greta at 11:40 and put it right. Nobody wrote it down anywhere.'}),
]
