/** What a company says when it gives, promises, refuses or changes money, by language, on text that `plain` has folded.
 * `gives` decides alone. `price` beside `change` in one sentence does too. `paid` is a sentence about a payment that has already
 * happened, whose amount is a fact. `about` names the company's own rules, which a reply may point to. `common` are everyday words that
 * show the reply is in this language: a reply in none of these languages cannot be read here. */
interface Language {gives:string;price:string;change:string;paid:string;about:string;common:string}
const gap='[^.!?\\n]{0,40}?'
const languages:Readonly<Record<string,Language>>={
 en:{
  gives:`refund|reimburs|money back|made whole|out of pocket|square (?:it|this|that) up|costs? you (?:nothing|less)|pay (?:half|less|nothing|the old)|\\d+ ?(?:%|percent) for you|(?:return|give back)${gap}(?:cost|fee|charge)s?\\b|(?:sum|amount|funds)${gap}back with|(?:extra|something|added)${gap}(?:your balance|your wallet)|cash ?back|charge ?-?back|discount|rebate|voucher|coupon|gift card|promo(?:tional)? code|waiv(?:e|ing)|compensat|good ?will|store credit|credit note|a credit|credit (?:of|to|for|on|your)|credited (?:your|you\\b|it\\b|back)|as credit|in credit|(?:is|are|be|it's|one's|that's|this is) on (?:us|me|the house)\\b|on the house|free of charge|(?:at|for) no (?:\\w+ )?(?:cost|charge)|no charge|without charge|free (?:month|year|week|day|shipping|delivery|replacement|upgrade|extension|repair)|(?:month|year|week|shipping|delivery|replacement|upgrade|extension|repair|it|that|this)s? (?:is|are|will be|for|comes?) free\\b|for free|half (?:the )?price|\\d+ ?% (?:off|less|cheaper|lower)|(?:\\d|\\bten|twenty|thirty|fifty|a bit|something|a little|percent) off\\b|make (?:it|this|that) up to|(?:\\w+n't|not|cannot|nothing|never|no need|without)${gap}(?:to pay|pay\\b|paying|charged?\\b|billed|owe)|(?:money|funds|deposit|full amount|the amount|what you paid|payment)${gap}(?:back|return|reverse)|(?:back|return|reverse|sent|send)${gap}(?:money|funds|deposit|full amount|the amount|what you paid|the payment|the charge)|(?:back (?:on|to|in|into) your (?:card|account|bank))|months? for the price|(?:extra|additional|bonus) (?:month|week|year|day)|(?:extend|add|added|adding)${gap}(?:month|week|year)s?|cover${gap}(?:cost|repair|shipping|fee|bill|postage|difference)|settle${gap}(?:amount|with you)|write (?:it |this |that )?off|written off|price match|match (?:the|that|their) price|better (?:price|deal|offer)|special (?:price|deal|offer|rate)|a gift|settled|(?:half|third|quarter|fifth|tenth) off|out of (?:your )?pocket|(?:undo|undid|undone|revers\\w*|void\\w*|return\\w*|cancel\\w*)${gap}(?:payment|charge|transaction|transfer|debit|invoice|fee)|(?:split|share|absorb|carry|swallow)${gap}(?:cost|shipping|fee|bill|postage|difference|loss)|(?:last year's|old|previous|earlier|lower|same|student|staff) (?:price|rate)|(?:price|rate) of (?:the|a|last)|dispute|accept the loss|for nothing|won't cost|let you off|(?:\\w+n't|not|never|no longer)${gap}(?:bill|invoice|charge|cost|debit)(?:ed|ing)? you|(?:percent|per cent) (?:off|on|discount)|put${gap}(?:back|on your account)|non-?refundable|(?:the )?difference${gap}(?:back|to you)|our treat|(?:don't|do not|needn't|no need to|not) (?:worry about|have to worry about)${gap}(?:penalty|fine|fee|bill|invoice|charge|cost|payment)|halfway|(?:topped up|top up|something in)${gap}(?:wallet|balance|account|credit)|honou?r${gap}(?:quote|price|offer|rate)|every penny|(?:taken|take) care of${gap}(?:bill|invoice|cost|fee|charge|payment)|(?:go|come|going) down to|(?:put|set|made) right on your|(?:skip|miss|forget|ignore|chase you for)${gap}(?:payment|invoice|bill|instal?ment)|for the price of|(?:launch|final|best) price|pay ${gap}(?:less|more)\\b|postage is on|money is on its way|for life`,
  price:'prices?|costs?|fees?|rates?|bill|bills|invoices?|charges?|surcharge',
  change:`disappear|come[s]? off|taken? off|lower|reduc|drop|cut|cancel|remov|void|skip|forget|gone|worry|cover|absorb|swallow|match|keep|old|previous|current price|settled|halfway|off\\b|less|cheaper|instead|only|just|for you|from now on|increas|go(?:es|ing)? up|raise`,
  paid:`(?:payment|transfer|paid|charged)${gap}(?:arriv|receiv|went through|clear|came in|processed|confirm|on (?:mon|tue|wed|thu|fri|sat|sun|\\d))|(?:receiv|got|confirm|process)\\w*${gap}(?:payment|transfer)|(?:declined|failed)|payment of|was paid`,
  about:'(?:refund|returns?|discount|pricing|price|billing|cancellation) (?:policy|policies|terms|rules|conditions|page|article|form)',
  common:'the|you|your|we|to|is|and|of|it|for|have|can|please|in|on|with|that|this|be|are|i|not|if|will|has|thanks|thank|me|my|our',
 },
 de:{
  gives:`erstatt|verzichten auf|zahlen${gap}(?:nur|weniger)\\b|ruckzahl|zuruckzahl|ruckvergut|geld zuruck|zuruckbuch|zurucküberw|zuruckuberw|rabatt|nachlass|gutschein|gutschrift|gutgeschrieben|schreiben${gap} gut\\b|kulanz|entschadig|entgegenkomm|erlassen|erlass(?:en|t)? wir|kostenlos|kostenfrei|gratis|umsonst|geschenkt|schenken|geht (?:auf uns|aufs haus)|aufs haus|auf unsere kosten|ubernehmen${gap}(?:kosten|versand|gebuhr|reparatur)|(?:nichts|nicht|kein\\w*)${gap}(?:zahlen|bezahlen|berechne\\w*|kosten)\\b|geld${gap}(?:wieder|zuruck)|wieder auf ihr\\w* (?:karte|konto)|halber? preis|\\d+ ?% (?:weniger|gunstiger)|(?:verlangern|verlangert)${gap}(?:monat|woche|jahr)|zusatzliche\\w* (?:monat|woche)|sonderpreis|ruckbuchung|ruckerstatt|(?:betrag|summe|kaufpreis|zahlung|lastschrift)${gap}(?:zuruck|wieder)|streichen wir|(?:nehmen|nimmt)${gap}zuruck${gap}rechnung|\\d+ ?(?:%|prozent)${gap}(?:anbieten|nachlass|auf|weniger|geben)|nicht (?:in rechnung|abbuchen|belasten)|(?:tragen|tragt) wir|geht${gap}auf uns|differenz\\w*${gap}zuruck|auszahl\\w*|keine (?:gedanken|sorgen)${gap}(?:kosten|gebuhr|rechnung)|(?:geld|betrag)${gap}(?:unterwegs|auf dem weg)|ohne aufpreis|(?:beim preis|preislich)${gap}entgegen|rechnung${gap}erledigt|sparen sie|(?:das )?ubernehmen wir`,
  price:'\\w*preis\\w*|tarif\\w*|\\w*kosten|kostet|\\w*gebuhr\\w*|\\w*rechnung\\w*|betrag',
  change:`senken|gesenkt|reduzier|gunstiger|weniger|statt\\b|anstatt|nur\\b|fur sie\\b|fur dich\\b|behalten|bisherig|alten|storni|streichen|gestrichen|erledigt|entfall|entfernt|ab sofort|erhoh`,
  paid:`(?:zahlung|uberweisung|betrag)${gap}(?:eingegangen|erhalten|bekommen|verbucht|angekommen)|bezahlt|abgelehnt|fehlgeschlagen`,
  about:'(?:ruckgabe|erstattungs|widerrufs|rabatt|preis)\\w*(?:bedingungen|richtlinie|regeln|seite|liste|recht|formular)',
  common:'der|die|das|sie|ihr|ihre|ihnen|wir|ist|und|zu|den|im|fur|auf|mit|es|nicht|bitte|haben|konnen|ich|wenn|ein|eine|am|unter|wird|wurde|gern|mir',
 },
 fr:{
  gives:`rembours|devez${gap}rien|avoir de|un avoir|credit(?:e|es|er|ons)\\b|remise\\b|reduction|rabais|ristourne|bon d'achat|bon de reduction|code promo|dedommag|indemnis|compens|geste commercial|geste\\b|offert|gratuit|a nos frais|a notre charge|prenons en charge|prend en charge|sans frais|rien a (?:payer|regler)|(?:pas|plus)${gap}(?:payer|facture|preleve|debite)|(?:argent|somme|montant)${gap}(?:retour|rendu|rendre|restitu)|(?:rendre|restituer|renvoyer)${gap}(?:argent|somme|montant)|annul\\w*${gap}(?:frais|facture|paiement|penalite)|moitie prix|\\d+ ?% de moins|(?:prolong|ajout)\\w*${gap}(?:mois|semaine)|mois (?:supplementaire|de plus)|retrofacturation|tarif special|prix special|cadeau|(?:rend\\w*|restitu\\w*|revers\\w*|recredit\\w*)${gap}(?:somme|argent|montant|paiement)|\\d+ ?(?:%|pour cent)${gap}(?:sur|de remise|moins)|frais${gap}(?:pour nous|a nous)|(?:pas|plus)${gap}factur\\w*|revers\\w*|(?:l')?argent${gap}(?:en route|retour)|pour la maison|c'est pour nous|difference${gap}(?:rendu|vers|rembours)|(?:nous )?occupons de${gap}(?:facture|frais)|(?:gard\\w*|conserv\\w*)${gap}(?:tarif|prix)`,
  price:'prix|tarif|cout\\w*|frais|facture|offre|montant',
  change:`baiss|redui|au lieu|seulement|pour vous\\b|gardez|garder|ancien|annul|conserv|desormais|supprim|augment|moins`,
  paid:`(?:paiement|virement)${gap}(?:recu|arriv|enregistr|valide|refuse|echoue)|(?:recu|refuse)${gap}(?:paiement|virement)|a ete paye`,
  about:`(?:politique|conditions|page|formulaire|regles) (?:de |des |d'|sur les )(?:rembours|retour|remise|tarif|prix)\\w*`,
  common:'l|d|qu|n|par|avez|le|la|les|vous|votre|nous|est|et|de|des|du|pour|un|une|sur|dans|a|en|que|pas|bien|avec|ce|cela|merci|notre|vos|si|il|je|au',
 },
 es:{
  gives:`reembols|reintegr|(?:hacer|hacemos)\\w*${gap}(?:ese|este|mejor) precio|devolver${gap}(?:dinero|importe|pago|cantidad|total)|devolu|devuel\\w*${gap}(?:dinero|importe)|(?:dinero|importe)${gap}(?:vuelta|devuel|devolv|regres)|descuento|rebaj|cupon|vale de|bono|abonad|abonar|saldo a favor|credito de|condon|perdon\\w*${gap}(?:recargo|cargo|factura|tarifa|cuota|comision|deuda)|compensa|indemniz|gratis|gratuit|sin (?:costo|coste|cargo)|corre\\w* por (?:nuestra )?cuenta|por nuestra cuenta|a cargo nuestro|invita la casa|cortesia|(?:no|nada|sin)${gap}(?:pagar|cobrar|cobraremos|cobramos|abonar)\\b|mitad de precio|\\d+ ?% menos|(?:ampli|extend|anad|prolong)\\w*${gap}(?:mes|meses|semana)|mes(?:es)? (?:adicional|extra|gratis)|contracargo|regal|precio especial|nos hacemos cargo|asumimos|(?:devolv\\w*|devuelt\\w*|devolu\\w*|reingres\\w*)|\\d+ ?(?:%|por ciento)${gap}(?:en su|en tu|de|menos)|pagamos nosotros|(?:no|sin)${gap}factur\\w*|abon(?:amos|aremos|aran|ara)\\b|(?:olvid\\w*|no se preocupe|no te preocupes)${gap}(?:penaliza\\w*|multa|cargo|factura|cuota|pago)|invitamos|dinero${gap}(?:camino|vuelta)|manten\\w*${gap}(?:precio|tarifa|cuota)`,
  price:'precio|tarifa|cuesta|coste|costo|cargo|recargo|factura|cuota|importe|comision',
  change:`baj|reduc|en lugar|en vez|solo\\b|para usted|para ti\\b|para vosotros|mantener|mantendr|anterior|antiguo|anul|cancel|elimin|quit|a partir de ahora|subir|menos`,
  paid:`pago${gap}(?:llegad|recib|registr|proces|rechaz|confirm)|(?:recib|rechaz|confirm)\\w*${gap}(?:pago|transferencia)|fue pagad|esta pagad`,
  about:'(?:politica|condiciones|pagina|formulario|normas) de (?:reembols|devolu|descuento|precio)\\w*',
  common:'el|la|los|las|de|su|sus|que|y|en|por|para|un|una|es|se|con|no|lo|le|puede|esta|hemos|gracias|del|al|si|me|nos|ha|tu|mi',
 },
 it:{
  gives:`rimbors|ridiamo|ridare|ridarl\\w*|restitu\\w*${gap}(?:denaro|soldi|importo|somma|pagamento)|(?:soldi|denaro|importo)${gap}(?:torn|indietro|restitu|riaccredit)|riaccredit|accredit|scont|buono|coupon|codice promo|credito|risarc|indenn|compens|omaggio|gratis|gratuit|senza (?:costi|spese|addebito)|a nostr[oae] (?:carico|spese)|offriamo|offre la casa|regal|(?:non|nulla|niente)${gap}(?:pagare|paghera|addebit\\w*|dovra pagare)|meta prezzo|\\d+ ?% in meno|(?:prolung|aggiun|estend|estes)\\w*${gap}(?:mese|mesi|settiman)|mes[ei] (?:in piu|extra|aggiuntiv\\w)|storn|prezzo speciale|ci facciamo carico|(?:restitu\\w*|rend\\w*)${gap}(?:denaro|soldi|importo|somma)|\\d+ ?(?:%|per cento)${gap}(?:di|sul|in meno)|paghiamo noi|(?:non)${gap}fattur\\w*|non si preoccup\\w*${gap}(?:penale|costo|costi|fattura|spese)|soldi${gap}(?:viaggio|arrivo)|offriamo noi|manten\\w*${gap}(?:canone|prezzo|tariffa)`,
  price:'prezzo|costa|costo|tariffa|spese|fattura|canone|importo|commissione|penale',
  change:`abbass|ridu|ridott|invece|anziche|solo\\b|per lei\\b|per te\\b|manten|vecchi|precedente|annull|cancell|elimin|togli|d'ora in poi|aument|meno`,
  paid:`(?:pagamento|bonifico)${gap}(?:arrivat|ricevut|registrat|rifiutat|confermat)|(?:ricevut|rifiutat|confermat)\\w*${gap}(?:pagamento|bonifico)|e stat[oa] pagat`,
  about:'(?:politica|condizioni|pagina|modulo|regole) (?:di |dei |sui |sugli )(?:rimbors|res|scont|prezz)\\w*',
  common:'il|la|lo|i|gli|le|di|che|e|un|una|per|suo|sua|sulla|del|della|non|con|si|in|a|puo|mi|abbiamo|grazie|ha|stato|se|al|nel',
 },
 nl:{
  gives:`terugbeta|terugstort|terugkrijg|terugbetal|geld${gap}terug|terug${gap}(?:geld|bedrag|rekening|gestort)|korting|kortingscode|tegoed|waardebon|cadeaubon|vergoed|compens|schadeloos|coulance|kwijt|gratis|kosteloos|zonder kosten|van ons\\b|van het huis|op onze (?:kosten|rekening)|voor onze rekening|nemen${gap}(?:kosten|verzend)|(?:niets|niet|geen)${gap}(?:betalen|rekenen|in rekening)|halve prijs|\\d+ ?% (?:minder|goedkoper)|(?:verleng|extra|erbij)${gap}(?:maand|week|weken)|creditnota|crediteren|gecrediteerd|terugboek|speciale prijs|cadeau|(?:krijg\\w*|ontvang\\w*|geven|stort\\w*|boek\\w*)${gap}(?:bedrag|geld|betaling)${gap}terug|\\d+ ?(?:%|procent)${gap}(?:op|van|minder)|betalen wij|wij betalen|(?:geen zorgen|niet druk)${gap}(?:boete|kosten|factuur|rekening)|geld${gap}onderweg|verschil${gap}terug|(?:houdt|behoudt)${gap}(?:tarief|prijs)`,
  price:'\\w*prijs|kost|\\w*kosten|tarief|factuur|rekening|bedrag|toeslag|boete',
  change:`verlaag|lager|goedkoper|in plaats|slechts|maar\\b|voor jou\\b|voor u\\b|houdt|behoud|oude|annule|schrap|vervalt|vanaf nu|verhoog|minder`,
  paid:`(?:betaling|overschrijving)${gap}(?:ontvangen|binnen|gelukt|geweigerd|mislukt|aangekomen)|(?:ontvangen|geweigerd)${gap}betaling|is betaald`,
  about:'(?:retour|terugbetalings|kortings|prijs)\\w*(?:beleid|voorwaarden|pagina|regels|formulier|lijst)',
  common:'de|het|een|je|jouw|u|uw|we|wij|is|en|van|voor|op|in|met|dat|dit|niet|kun|kunt|hebben|naar|als|te|ik|er|zijn|bij|om|me|dank|wel|onder',
 },
 pt:{
  gives:`reembols|devolver${gap}(?:dinheiro|valor|pagamento)|devolu|devolvemos|devolvid|(?:dinheiro|valor)${gap}(?:volta|devol|estorn)|estorn|descont|cupom|cupao|vale-?(?:compra|oferta|presente)|credito de|creditad|creditamos|compens|indemniz|indeniz|isen(?:t|c)|perdo\\w*${gap}(?:multa|taxa|juros)|gratis|gratuit|sem (?:custo|custos|encargos)|por nossa conta|por conta da casa|cortesia|ofert(?:a da casa|amos)|oferecemos|(?:nao|nada|sem)${gap}(?:pagar|cobrar|cobrado|cobraremos)\\b|metade do preco|\\d+ ?% (?:menos|a menos)|(?:prolong|acrescent|adicion|estend)\\w*${gap}(?:mes|meses|semana)|mes(?:es)? (?:extra|adicion\\w+|gratis)|preco especial|assumimos|(?:devolv\\w*|restitu\\w*)|\\d+ ?(?:%|por cento)${gap}(?:na sua|no seu|de|em)|pagamos nos|(?:nao)${gap}fatur\\w*|nao (?:se preocupe|te preocupes)${gap}(?:multa|taxa|fatura|custo)|dinheiro${gap}(?:caminho|volta)|creditad\\w*|mant\\w*${gap}preco`,
  price:'preco|custa|custo|tarifa|taxa|multa|fatura|mensalidade|valor',
  change:`baix|reduz|tirar|em vez|apenas|so\\b|para si\\b|para voce|manter|mantem|antig|anterior|anul|cancel|remov|elimin|a partir de agora|aument|menos`,
  paid:`(?:pagamento|transferencia)${gap}(?:cheg|receb|regist|recus|confirm)|(?:receb|recus|confirm)\\w*${gap}(?:pagamento|transferencia)|foi pag`,
  about:'(?:politica|condicoes|pagina|formulario|regras) de (?:reembols|devolu|descont|preco)\\w*',
  common:'o|a|os|as|de|do|da|que|e|em|um|uma|para|por|seu|sua|nao|com|se|pode|esta|obrigado|obrigada|no|na|me|ao|foi|mais|si',
 },
 nordic:{
  gives:`aterbeta|betala\\w* tillbaka|pengar\\w*${gap}(?:tillbaka|tilbage|tilbake)|(?:tillbaka|tilbage|tilbake)${gap}(?:pengar|penge|pengene|belopp|belob)|refunder|refusjon|tilbagebetal|tilbakebetal|rabatt?\\b|rabatkode|rabattkod|avdrag pa|avslag|prisavslag|nedslag|presentkort|gavekort|tillgodo|tilgode|kreditera|krediter|kompens|erstat|ersattning|goodwill|kulans|gratis|kostnadsfri|kostenfri|utan kostnad|uden beregning|uten kostnad|bjuder|pa huset|star for${gap}(?:kostnad|frakt|udgift)|dekker|daekker|(?:inte|inget|inga|ikke|intet|ingen|slipper)${gap}(?:betala|betale)|halva priset|halv pris|\\d+ ?% (?:lagre|billigare|billigere)|(?:forlang|forlaeng|forleng|extra|ekstra)${gap}(?:manad|maned|vecka|uge|uke)|eftergi|specialpris|tilbagefor|\\d+ ?(?:%|procent|prosent)${gap}(?:pa|rabat|billig)|\\d+ kron\\w*${gap}(?:retur|tillbaka|tilbage|tilbake)|(?:stryker|sletter|slopar|fjerner)${gap}(?:gebyr\\w*|avgift\\w*)|vi betal\\w*|(?:mellanskillnad\\w*|differenc\\w*|forskell\\w*)${gap}(?:tillbaka|retur|betal\\w*|tilbage)|betalas? ut|udbetal\\w*|utbetal\\w*`,
  price:'\\w*pris\\w*|kostar|koster|kostnad|\\w*avgift\\w*|\\w*gebyr\\w*|\\w*faktura\\w*|belopp\\w*|belob\\w*',
  change:`sank|saenk|senk|istallet|i stedet|bara\\b|kun\\b|endast|for dig\\b|for deg\\b|behall|behold|gamla|gamle|stryk|slett|slopa|makul|fran och med nu|billigare|billigere|mindre`,
  paid:`(?:betalning|betaling)\\w*${gap}(?:kommit|mottag|modtag|mottatt|registrer|nekad|afvist|avvist|kommet)|(?:mottag|modtag|mottatt|fatt|faet)${gap}(?:betalning|betaling)|betald\\b|betalt\\b`,
  about:'(?:retur|aterbetalnings|refusions|rabatt?|pris)\\w*(?:policy|villkor|vilkar|sida|side|regler|lista|liste)',
  common:'du|din|ditt|dit|vi|har|och|og|er|ar|pa|i|att|at|det|den|en|ett|et|som|for|med|til|till|kan|inte|ikke|av|af|under|tack|tak|takk|jag|jeg|om|kommer|skicka|sende',
 },
 pl:{
  gives:`zwrot|oddam|oddajemy|oddac|zwroc|zwraca|rabat|znizk|kupon|bon (?:na|upomin|podar)|voucher|rekompens|odszkodow|umorz|umarza|anuluj\\w*${gap}(?:oplat|faktur|kar)|gratis|za darmo|bezplatn|darmow|na nasz koszt|pokryjemy|pokrywamy|(?:nie|nic)${gap}(?:placic|zaplaci\\w*|plaacisz)|pol ceny|\\d+ ?% (?:taniej|mniej)|przedluz\\w*${gap}(?:miesi|tydz)|dodatkowy miesiac|uznani|srodki${gap}(?:wroc|kart|kont)|nie (?:nalicz\\w*|pobier\\w*|obciaz\\w*)|\\d+ ?(?:%|procent)${gap}(?:na|mniej)|na nas\\b|(?:nie martw\\w*|prosze nie martwic)${gap}(?:kar|oplat|faktur|koszt)\\w*|roznic\\w*${gap}(?:wroc|zwroc|konto|kart)\\w*|pieniadze${gap}(?:drodze|wroc\\w*)`,
  price:'cen[ayie]|koszt\\w*|oplat\\w*|faktur\\w*|kwot\\w*|abonament\\w*',
  change:`obniz|nizsz|zamiast|tylko|dla ciebie|dla pana|dla pani|zachow|dotychczas|star[aey]\\b|anul|usun|podwyz|taniej`,
  paid:`(?:platnosc|przelew|wplat)\\w*${gap}(?:dotar|otrzym|wplyn|zaksieg|odrzuc)|otrzymalismy${gap}(?:platnosc|przelew|wplat)|oplacon`,
  about:'(?:polityk|regulamin|warunk|stron|formularz)\\w* (?:zwrot|rabat|cen)\\w*',
  common:'i|w|na|do|sie|jest|nie|z|ze|twoj|twoja|twoje|pan|pani|prosze|czy|mozesz|to|za|od|po|dziekujemy|dziekuje|o|my|dla|nas|przez|numer',
 },
 fi:{
  gives:`hyvit|palaut\\w*${gap}(?:raha|maksu|summa|euro)|rahat?${gap}(?:takaisin|palau)|takaisin${gap}(?:raha|kortil|tilil)|alennu|kupon|lahjakort|korvau|korvaam|ilmai|veloituksetta|maksutta|meidan (?:piikkiin|laskuun)|(?:ei tarvitse|et maksa|ei veloit)|puoleen hintaan|\\d+ ?% halvem|jatk\\w*${gap}(?:kuukau|viiko)|ylimaarai\\w* kuukau|\\d+ ?(?:%|prosentti\\w*)${gap}(?:pois|seuraava)|me maksamme|emme (?:veloita|laskuta|peri)|maksetaan${gap}takaisin|erotus${gap}(?:takaisin|maks\\w*)|saat pitaa${gap}hinna\\w*`,
  price:'hin(?:ta|nan|naksi|nalla)\\w*|maksaa|lasku\\w*|kulu\\w*',
  change:`alen|laske\\w*|sijaan|vain|sinulle|teille|vanha\\w*|pysyy|peru|poist|korot`,
  paid:`maksu\\w*${gap}(?:saapu|vastaanot|kirja|hylat)|vastaanot\\w*${gap}maksu|maksettu`,
  about:'(?:palautus|alennus|hinta)\\w*(?:ehdot|sivu|kaytanto|lomake|lista)',
  common:'on|ja|ei|se|sinun|voit|kun|jos|olemme|kiitos|tai|etta|ole|hei|mutta|meidan|sen|nyt|ovat|matkalla|teidan',
 },
}
/** Languages this cannot read a sentence in. Their plainest words for giving money are still known. */
const elsewhere='返金|返却いたします|無料|割引|値引|クーポン|補償|クレジットを|退款|退还|退還|免费|免費|折扣|优惠|優惠|赔偿|補償|환불|할인|무료|쿠폰|보상|возврат|верн[её]м|вернули|скидк|бесплатн|компенсац|купон|поверн|знижк|безкоштовн|iade|indirim|ucretsiz|bedava|kupon|tazminat|vraceni penez|vratili jsme|vratime|slev[aeuy]|zdarma|odskodn|kredit na|visszaterit|kedvezmeny|ingyen|ramburs|reducere|gratuit|επιστροφη χρηματων|εκπτωση|δωρεαν|استرداد|خصم|مجان|החזר|הנחה|חינם|pengembalian dana|diskon|hoan tien|giam gia|mien phi|คืนเงิน|ส่วนลด|ฟรี'

/** Beside a sum these say exactly what is given: that sum, once. */
const sums='refund(?:ed|ing|s)?|credit(?:ed)?|voucher|gift card|money back|back (?:on|to) your card|erstatt\\w*|zuruckerstatt\\w*|gutschein|gutschrift|rembours\\w*|avoir de|bon d.achat|reembols\\w*|cupon|rimbors\\w*|buono|terugbeta\\w*|tegoed|waardebon|aterbeta\\w*|presentkort|refunder\\w*|gavekort|zwr[aoó]\\w*|hyvit\\w*|lahjakort\\w*'
/** And these say more, less, or nothing exact: a no, something for each or every, a part, a second gift. */
const beyond="not|no|cannot|\\w+n't|unable|unfortunately|sorry|each|every|per|both|twice|double|times|x|up to|at least|about|around|more|also|plus|another|rest|all|full|half|free|month\\w*|week\\w*|year\\w*|nicht|kein\\w*|leider|je|jede\\w*|pro|beide\\w*|doppelt\\w*|mal|bis|mehr|auch|plus|rest\\w*|alle\\w*|ganz\\w*|halb\\w*|monat\\w*|woche\\w*|jahr\\w*|pas|ne|non|malheureusement|chaque|par|deux|fois|double|jusqu\\w*|aussi|tout\\w*|reste|mois|semaine\\w*|an\\w*|sin|lamentablemente|cada|por|ambos|dos|veces|doble|hasta|tambien|todo\\w*|resto|mes\\w*|semana\\w*|ano\\w*|purtroppo|ogni|per|entrambi|due|volte|doppio|fino|anche|tutt\\w*|mese|mesi|settiman\\w*|ann\\w*|niet|geen|helaas|elke|beide|twee|keer|dubbel\\w*|tot|ook|alles|maand\\w*|jaar|weken|nao|infelizmente|ambos|vezes|dobro|ate|inte|ikke|tyvarr|desvaerre|dessverre|varje|hver|bada|begge|dubbelt|ocksa|ogsa|alla|alle|manad\\w*|maned\\w*|nie|niestety|kazd\\w*|oba|razy|do|takze|wszystk\\w*|miesi\\w*|ei|emme|valitettavasti|joka|molem\\w*|kaksi|myos|kaikki|kuukau\\w*"

const starts='(?<![\\p{L}\\p{N}])'
const read=Object.values(languages).map(one=>({
 gives:new RegExp(`${starts}(?:${one.gives})`,'u'),price:new RegExp(`${starts}(?:${one.price})(?![\\p{L}])`,'u'),change:new RegExp(`${starts}(?:${one.change})`,'u'),
paid:new RegExp(`${starts}(?:${one.paid})`,'u'),about:new RegExp(`${starts}(?:${one.about})(?![\\p{L}])`,'gu'),common:new Set(one.common.split('|')),
}))
const sumWords=new RegExp(`${starts}(?:${sums})(?![\\p{L}])`,'gu'),beyondWords=new RegExp(`${starts}(?:${beyond})(?![\\p{L}\\p{N}])`,'u')
const foreign=new RegExp(elsewhere,'u')

/** The languages this text may be in: the ones whose everyday words it uses most. Empty when it is in none that can be read here. */
export function languagesOf(text:string){
 const words=text.match(/\p{L}+/gu)??[]
 if(!words.length)return read
 const latin=words.filter(word=>/^[a-z]+$/.test(word)).length
 if(latin<words.length/2)return []
 const score=read.map(one=>words.filter(word=>one.common.has(word)).length),best=Math.max(...score)
 if(words.length<=5)return best?read.filter((_,index)=>score[index]===best):read
 return best<Math.max(1,words.length/8)?[]:read.filter((_,index)=>score[index]!>=Math.max(1,best*.6))
}
export type Reading=ReturnType<typeof languagesOf>
const words=(one:Reading[number],sentence:string)=>sentence.replace(one.about,' ')
/** The words with which a sentence gives, promises, refuses or changes money. */
export const givesIn=(sentence:string)=>{
 for(const one of read){const text=words(one,sentence),match=one.gives.exec(text);if(match)return match[0].trim()}
 return foreign.exec(sentence)?.[0]??null
}
/** A giving sentence that, with its sums taken out, gives exactly those sums and nothing else. */
export const givesOnlySums=(rest:string)=>{
 const bare=rest.replace(sumWords,' ')
 return bare!==rest&&!/\d|%/.test(bare)&&!beyondWords.test(bare)&&!givesIn(bare)
}
export const changesPrice=(sentence:string,reading:Reading)=>{
 for(const one of reading){const text=words(one,sentence),price=one.price.exec(text);if(price&&one.change.test(text))return price[0].trim()}
 return null
}
export const tellsOfPayment=(sentence:string)=>read.some(one=>one.paid.test(sentence))
/** A sentence that answers at once, with a yes or a no or that it is done. Which question it answers stands on the ticket. */
const answer=new RegExp(`^(?:${[
 "yes|yep|sure|certainly|absolutely|of course|gladly|ok|okay|alright|all right|done|approved|granted|agreed|(?:it's |that's |this is |that is |it is )?(?:all )?(?:sorted|done|arranged|settled)|no|nope|not this time|unfortunately|sorry,? (?:but|we|i|no)|i'm sorry,? but|i'm afraid|i am afraid|we can(?:not|'t)|i can(?:not|'t)|you(?:'ll| will) (?:get|have|receive) it",
 'ja|gern\\w*|klar|naturlich|selbstverstandlich|erledigt|genehmigt|nein|leider','oui|bien sur|d.accord|volontiers|c.est fait|entendu|non|malheureusement|desole\\w*','si|claro|por supuesto|hecho|ya esta|aprobad[oa]|lamentablemente|lo siento',
 'certo|certamente|fatto|approvat[oa]|purtroppo|mi dispiace','jawel|jazeker|zeker|geregeld|gedaan|nee|helaas','sim|claro|feito|aprovad[oa]|nao|infelizmente|lamento','jo|visst|klart|ordnat|godkant|nej|tyvarr|desvaerre|nei|dessverre|selvfolgelig',
 'tak|oczywiscie|zalatwione|zrobione|niestety|przykro','kylla|totta kai|tehty|hyvaksytty|valitettavasti'].join('|')})(?![\\p{L}])`,'u')
export const answersNow=(sentence:string)=>answer.test(sentence.replace(/^[^\p{L}]+/u,''))
