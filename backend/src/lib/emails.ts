/**
 * Email templates (plain, brand-coloured HTML that renders in every client).
 * Customer emails follow the language the order or account was made in.
 */
const BRAND = process.env.STORE_NAME || "Tarakna Sisters"
const STOREFRONT = (process.env.STOREFRONT_URL || "http://localhost:3000").replace(/\/$/, "")

type Strings = {
  orderSubject: (n: number) => string
  orderTitle: string
  orderIntro: (name: string) => string
  orderNo: string
  item: string
  qty: string
  subtotal: string
  shipping: string
  discount: string
  total: string
  deliverTo: string
  timing: string
  questions: string
  shippedSubject: (n: number) => string
  shippedIntro: string
  tracking: string
  resetSubject: string
  resetIntro: string
  resetButton: string
  resetIgnore: string
  free: string
}

const en: Strings = {
  orderSubject: (n) => `Your ${BRAND} order no. ${n}`,
  orderTitle: "Thank you for your order",
  orderIntro: (n) => `Hello ${n}, we have received your order and our workshop is getting to work.`,
  orderNo: "Order no.",
  item: "Item",
  qty: "Qty",
  subtotal: "Subtotal",
  shipping: "Delivery",
  discount: "Discount",
  total: "Total (taxes included)",
  deliverTo: "Delivery address",
  timing: "Pieces in stock ship within 15 to 21 working days; made-to-measure pieces within 8 weeks. You will receive a tracking number as soon as your order leaves the workshop.",
  questions: "A question? Simply reply to this email.",
  shippedSubject: (n) => `Your ${BRAND} order no. ${n} is on its way`,
  shippedIntro: "Good news: your order has left our workshop.",
  tracking: "Tracking",
  resetSubject: `Choose a new ${BRAND} password`,
  resetIntro: "You asked to reset your password. Click the button below to choose a new one (the link is valid for 15 minutes).",
  resetButton: "Choose a new password",
  resetIgnore: "If you did not ask for this, you can ignore this email.",
  free: "Free",
}
const fr: Strings = {
  orderSubject: (n) => `Votre commande ${BRAND} n° ${n}`,
  orderTitle: "Merci pour votre commande",
  orderIntro: (n) => `Bonjour ${n}, nous avons bien reçu votre commande et notre atelier se met au travail.`,
  orderNo: "Commande n°",
  item: "Article",
  qty: "Qté",
  subtotal: "Sous-total",
  shipping: "Livraison",
  discount: "Réduction",
  total: "Total TTC",
  deliverTo: "Adresse de livraison",
  timing: "Les pièces en stock sont expédiées sous 15 à 21 jours ouvrés, les pièces sur-mesure sous 8 semaines. Vous recevrez un numéro de suivi dès que votre commande quittera l’atelier.",
  questions: "Une question ? Répondez simplement à cet e-mail.",
  shippedSubject: (n) => `Votre commande ${BRAND} n° ${n} est en route`,
  shippedIntro: "Bonne nouvelle : votre commande a quitté notre atelier.",
  tracking: "Suivi",
  resetSubject: `Choisissez un nouveau mot de passe ${BRAND}`,
  resetIntro: "Vous avez demandé à réinitialiser votre mot de passe. Cliquez sur le bouton ci-dessous pour en choisir un nouveau (lien valable 15 minutes).",
  resetButton: "Choisir un nouveau mot de passe",
  resetIgnore: "Si vous n’êtes pas à l’origine de cette demande, ignorez cet e-mail.",
  free: "Offerte",
}
const de: Strings = {
  ...en,
  orderSubject: (n) => `Ihre ${BRAND}-Bestellung Nr. ${n}`,
  orderTitle: "Danke für Ihre Bestellung",
  orderIntro: (n) => `Hallo ${n}, wir haben Ihre Bestellung erhalten und unser Atelier macht sich an die Arbeit.`,
  orderNo: "Bestellung Nr.",
  item: "Artikel",
  qty: "Menge",
  subtotal: "Zwischensumme",
  shipping: "Versand",
  discount: "Rabatt",
  total: "Gesamt (inkl. MwSt.)",
  deliverTo: "Lieferadresse",
  timing: "Lagerware wird innerhalb von 15 bis 21 Werktagen versandt, Maßanfertigungen innerhalb von 8 Wochen. Sie erhalten eine Sendungsnummer, sobald Ihre Bestellung das Atelier verlässt.",
  questions: "Fragen? Antworten Sie einfach auf diese E-Mail.",
  shippedSubject: (n) => `Ihre ${BRAND}-Bestellung Nr. ${n} ist unterwegs`,
  shippedIntro: "Gute Nachricht: Ihre Bestellung hat unser Atelier verlassen.",
  tracking: "Sendungsverfolgung",
  resetSubject: `Neues ${BRAND}-Passwort wählen`,
  resetIntro: "Sie haben das Zurücksetzen Ihres Passworts angefordert. Klicken Sie auf die Schaltfläche, um ein neues zu wählen (15 Minuten gültig).",
  resetButton: "Neues Passwort wählen",
  resetIgnore: "Falls Sie dies nicht angefordert haben, ignorieren Sie diese E-Mail.",
  free: "Kostenlos",
}
const es: Strings = {
  ...en,
  orderSubject: (n) => `Tu pedido ${BRAND} n.º ${n}`,
  orderTitle: "Gracias por tu pedido",
  orderIntro: (n) => `Hola ${n}, hemos recibido tu pedido y nuestro taller se pone manos a la obra.`,
  orderNo: "Pedido n.º",
  item: "Artículo",
  qty: "Cant.",
  shipping: "Envío",
  discount: "Descuento",
  total: "Total (impuestos incluidos)",
  deliverTo: "Dirección de entrega",
  timing: "Las piezas en stock se envían en 15 a 21 días laborables; las piezas a medida, en 8 semanas. Recibirás un número de seguimiento cuando tu pedido salga del taller.",
  questions: "¿Alguna pregunta? Responde a este correo.",
  shippedSubject: (n) => `Tu pedido ${BRAND} n.º ${n} está en camino`,
  shippedIntro: "Buenas noticias: tu pedido ha salido de nuestro taller.",
  tracking: "Seguimiento",
  resetSubject: `Elige una nueva contraseña de ${BRAND}`,
  resetIntro: "Has pedido restablecer tu contraseña. Haz clic en el botón para elegir una nueva (enlace válido 15 minutos).",
  resetButton: "Elegir una nueva contraseña",
  resetIgnore: "Si no lo has pedido tú, ignora este correo.",
  free: "Gratis",
}
const it: Strings = {
  ...en,
  orderSubject: (n) => `Il tuo ordine ${BRAND} n. ${n}`,
  orderTitle: "Grazie per il tuo ordine",
  orderIntro: (n) => `Ciao ${n}, abbiamo ricevuto il tuo ordine e il nostro laboratorio si mette al lavoro.`,
  orderNo: "Ordine n.",
  item: "Articolo",
  qty: "Qtà",
  subtotal: "Subtotale",
  shipping: "Spedizione",
  discount: "Sconto",
  total: "Totale (IVA inclusa)",
  deliverTo: "Indirizzo di consegna",
  timing: "I pezzi disponibili partono entro 15-21 giorni lavorativi, quelli su misura entro 8 settimane. Riceverai un numero di tracciamento non appena l’ordine lascerà il laboratorio.",
  questions: "Domande? Rispondi semplicemente a questa email.",
  shippedSubject: (n) => `Il tuo ordine ${BRAND} n. ${n} è in viaggio`,
  shippedIntro: "Buone notizie: il tuo ordine ha lasciato il nostro laboratorio.",
  tracking: "Tracciamento",
  resetSubject: `Scegli una nuova password ${BRAND}`,
  resetIntro: "Hai chiesto di reimpostare la password. Clicca sul pulsante per sceglierne una nuova (link valido 15 minuti).",
  resetButton: "Scegli una nuova password",
  resetIgnore: "Se non sei stato tu, ignora questa email.",
  free: "Gratuita",
}
const nl: Strings = {
  ...en,
  orderSubject: (n) => `Uw ${BRAND}-bestelling nr. ${n}`,
  orderTitle: "Bedankt voor uw bestelling",
  orderIntro: (n) => `Hallo ${n}, we hebben uw bestelling ontvangen en ons atelier gaat aan de slag.`,
  orderNo: "Bestelling nr.",
  item: "Artikel",
  qty: "Aantal",
  subtotal: "Subtotaal",
  shipping: "Verzending",
  discount: "Korting",
  total: "Totaal (incl. btw)",
  deliverTo: "Bezorgadres",
  timing: "Producten op voorraad worden binnen 15 tot 21 werkdagen verzonden, maatwerk binnen 8 weken. U ontvangt een trackingnummer zodra uw bestelling het atelier verlaat.",
  questions: "Vragen? Beantwoord gewoon deze e-mail.",
  shippedSubject: (n) => `Uw ${BRAND}-bestelling nr. ${n} is onderweg`,
  shippedIntro: "Goed nieuws: uw bestelling heeft ons atelier verlaten.",
  tracking: "Track & trace",
  resetSubject: `Kies een nieuw ${BRAND}-wachtwoord`,
  resetIntro: "U heeft gevraagd uw wachtwoord te herstellen. Klik op de knop om een nieuw wachtwoord te kiezen (15 minuten geldig).",
  resetButton: "Nieuw wachtwoord kiezen",
  resetIgnore: "Heeft u dit niet gevraagd? Dan kunt u deze e-mail negeren.",
  free: "Gratis",
}
const pl: Strings = {
  ...en,
  orderSubject: (n) => `Twoje zamówienie ${BRAND} nr ${n}`,
  orderTitle: "Dziękujemy za zamówienie",
  orderIntro: (n) => `Witaj ${n}, otrzymaliśmy Twoje zamówienie i nasza pracownia zabiera się do pracy.`,
  orderNo: "Zamówienie nr",
  item: "Produkt",
  qty: "Ilość",
  subtotal: "Suma częściowa",
  shipping: "Dostawa",
  discount: "Rabat",
  total: "Razem (z VAT)",
  deliverTo: "Adres dostawy",
  timing: "Produkty dostępne wysyłamy w ciągu 15–21 dni roboczych, produkty na zamówienie w ciągu 8 tygodni. Numer przesyłki otrzymasz, gdy zamówienie opuści pracownię.",
  questions: "Pytania? Po prostu odpowiedz na tę wiadomość.",
  shippedSubject: (n) => `Twoje zamówienie ${BRAND} nr ${n} jest w drodze`,
  shippedIntro: "Dobra wiadomość: Twoje zamówienie opuściło naszą pracownię.",
  tracking: "Śledzenie przesyłki",
  resetSubject: `Ustaw nowe hasło ${BRAND}`,
  resetIntro: "Poprosiłeś o zresetowanie hasła. Kliknij przycisk, aby ustawić nowe (link ważny 15 minut).",
  resetButton: "Ustaw nowe hasło",
  resetIgnore: "Jeśli to nie Ty, zignoruj tę wiadomość.",
  free: "Bezpłatna",
}
const sv: Strings = {
  ...en,
  orderSubject: (n) => `Din ${BRAND}-beställning nr ${n}`,
  orderTitle: "Tack för din beställning",
  orderIntro: (n) => `Hej ${n}, vi har tagit emot din beställning och vår ateljé sätter igång.`,
  orderNo: "Order nr",
  item: "Artikel",
  qty: "Antal",
  subtotal: "Delsumma",
  shipping: "Frakt",
  discount: "Rabatt",
  total: "Totalt (inkl. moms)",
  deliverTo: "Leveransadress",
  timing: "Varor i lager skickas inom 15–21 arbetsdagar, måttbeställda inom 8 veckor. Du får ett spårningsnummer när beställningen lämnar ateljén.",
  questions: "Frågor? Svara bara på det här mejlet.",
  shippedSubject: (n) => `Din ${BRAND}-beställning nr ${n} är på väg`,
  shippedIntro: "Goda nyheter: din beställning har lämnat vår ateljé.",
  tracking: "Spårning",
  resetSubject: `Välj ett nytt ${BRAND}-lösenord`,
  resetIntro: "Du har bett om att återställa ditt lösenord. Klicka på knappen för att välja ett nytt (giltig i 15 minuter).",
  resetButton: "Välj nytt lösenord",
  resetIgnore: "Om du inte bad om detta kan du ignorera mejlet.",
  free: "Gratis",
}
const da: Strings = {
  ...en,
  orderSubject: (n) => `Din ${BRAND}-ordre nr. ${n}`,
  orderTitle: "Tak for din ordre",
  orderIntro: (n) => `Hej ${n}, vi har modtaget din ordre, og vores værksted går i gang.`,
  orderNo: "Ordre nr.",
  item: "Vare",
  qty: "Antal",
  subtotal: "Subtotal",
  shipping: "Levering",
  discount: "Rabat",
  total: "I alt (inkl. moms)",
  deliverTo: "Leveringsadresse",
  timing: "Varer på lager sendes inden for 15–21 arbejdsdage, specialfremstillede inden for 8 uger. Du får et trackingnummer, når ordren forlader værkstedet.",
  questions: "Spørgsmål? Svar blot på denne e-mail.",
  shippedSubject: (n) => `Din ${BRAND}-ordre nr. ${n} er på vej`,
  shippedIntro: "Gode nyheder: din ordre har forladt vores værksted.",
  tracking: "Sporing",
  resetSubject: `Vælg en ny ${BRAND}-adgangskode`,
  resetIntro: "Du har bedt om at nulstille din adgangskode. Klik på knappen for at vælge en ny (gyldig i 15 minutter).",
  resetButton: "Vælg ny adgangskode",
  resetIgnore: "Hvis du ikke har bedt om dette, kan du ignorere denne e-mail.",
  free: "Gratis",
}
const DICTS: Record<string, Strings> = { fr, en, de, es, it, nl, pl, sv, da }

export const langOf = (locale?: string | null) => (locale ?? "fr").slice(0, 2).toLowerCase()
export const stringsFor = (locale?: string | null) => DICTS[langOf(locale)] ?? en

/** Storefront path prefix for a language (French lives at "/"). */
export function storefrontPath(locale: string | null | undefined, path: string) {
  const lang = langOf(locale)
  return `${STOREFRONT}${lang === "fr" ? "" : `/${lang}`}${path}`
}

const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!)

export function money(amount: unknown, currency: string, locale?: string | null) {
  const n = Number(amount ?? 0)
  try {
    return new Intl.NumberFormat(locale || "fr-FR", { style: "currency", currency: currency.toUpperCase() }).format(n)
  } catch {
    return `${n.toFixed(2)} ${currency.toUpperCase()}`
  }
}

export function layout(title: string, body: string) {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(title)}</title></head>
<body style="margin:0;background:#f5efe5;font-family:Helvetica,Arial,sans-serif;color:#2b211c">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5efe5;padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#fffaf3;padding:36px 32px">
<tr><td style="padding-bottom:24px;border-bottom:1px solid #e3d6c3"><a href="${STOREFRONT}"><img src="${STOREFRONT}/brand/tarakna-sisters-logo-email.png" width="180" height="86" alt="${esc(BRAND)}" style="display:block;border:0;color:#b95828;font-family:Georgia,serif;font-size:24px"></a></td></tr>
<tr><td style="padding-top:24px;font-size:15px;line-height:1.6">${body}</td></tr>
<tr><td style="padding-top:32px;border-top:1px solid #e3d6c3;font-size:12px;color:#7a6a5d">${esc(BRAND)} · <a href="${STOREFRONT}" style="color:#7a6a5d">${esc(STOREFRONT.replace(/^https?:\/\//, ""))}</a></td></tr>
</table></td></tr></table></body></html>`
}

export function button(href: string, label: string) {
  return `<p style="margin:28px 0"><a href="${esc(href)}" style="background:#2b211c;color:#fffaf3;text-decoration:none;padding:14px 22px;display:inline-block;font-size:13px;letter-spacing:.08em;text-transform:uppercase">${esc(label)}</a></p>`
}

export type OrderForEmail = {
  display_id: number
  email: string
  currency_code: string
  locale?: string | null
  total: unknown
  item_total: unknown
  shipping_total: unknown
  discount_total: unknown
  items: { product_title?: string | null; title: string; variant_title?: string | null; quantity: unknown; total?: unknown; subtotal?: unknown; unit_price: unknown }[]
  shipping_address?: {
    first_name?: string | null
    last_name?: string | null
    address_1?: string | null
    address_2?: string | null
    postal_code?: string | null
    city?: string | null
    country_code?: string | null
    phone?: string | null
  } | null
  shipping_methods?: { name: string }[]
}

export function orderTable(o: OrderForEmail, s: Strings) {
  const fmt = (a: unknown) => money(a, o.currency_code, o.locale)
  const rows = o.items
    .map(
      (i) => `<tr><td style="padding:8px 0;border-bottom:1px solid #eee3d3">${esc(i.product_title ?? i.title)}${
        i.variant_title && i.variant_title !== "Default" && i.variant_title !== (i.product_title ?? i.title) ? `<br><span style="color:#7a6a5d;font-size:13px">${esc(i.variant_title)}</span>` : ""
      }</td><td align="center" style="border-bottom:1px solid #eee3d3">${esc(i.quantity)}</td><td align="right" style="border-bottom:1px solid #eee3d3">${fmt(
        i.subtotal ?? Number(i.unit_price) * Number(i.quantity)
      )}</td></tr>`
    )
    .join("")
  const discount = Number(o.discount_total ?? 0)
  const ship = Number(o.shipping_total ?? 0)
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;margin:20px 0">
<tr style="color:#7a6a5d;font-size:12px;text-transform:uppercase;letter-spacing:.06em"><td>${s.item}</td><td align="center">${s.qty}</td><td align="right"></td></tr>${rows}
<tr><td colspan="2" style="padding-top:12px">${s.subtotal}</td><td align="right" style="padding-top:12px">${fmt(Number(o.item_total) + discount)}</td></tr>
${discount > 0 ? `<tr><td colspan="2">${s.discount}</td><td align="right">−${fmt(discount)}</td></tr>` : ""}
<tr><td colspan="2">${s.shipping}${o.shipping_methods?.[0] ? ` · ${esc(o.shipping_methods[0].name)}` : ""}</td><td align="right">${ship > 0 ? fmt(ship) : s.free}</td></tr>
<tr><td colspan="2" style="padding-top:8px;font-weight:bold">${s.total}</td><td align="right" style="padding-top:8px;font-weight:bold">${fmt(o.total)}</td></tr></table>`
}

export function addressBlock(o: OrderForEmail, s: Strings) {
  const a = o.shipping_address
  if (!a) return ""
  return `<p><strong>${s.deliverTo}</strong><br>${esc(a.first_name)} ${esc(a.last_name)}<br>${esc(a.address_1)}${a.address_2 ? `, ${esc(a.address_2)}` : ""}<br>${esc(a.postal_code)} ${esc(a.city)} · ${esc(a.country_code?.toUpperCase())}${
    a.phone ? `<br>${esc(a.phone)}` : ""
  }</p>`
}

export { esc, BRAND, STOREFRONT }
