/**
 * The brand story, rewritten for Tarakna Sisters: women weavers from a village
 * in the Middle Atlas who are coming together as a cooperative. Applied after
 * brand normalization (see brand.ts) so a re-import keeps it.
 *
 * Replaces the source's founder story ("Our project" page, the home page's story
 * block, the page excerpts) and the founder's name where it stood for the brand:
 * the contact page description, the custom-order contact line and journal bylines.
 * Legal notices (publication director, legal representative) are left as they are:
 * they name the legal entity's representative, not the story.
 */
import type { LocaleCatalog } from "../../src/lib/types";

export const BYLINE = "Tarakna Sisters";

type Story = {
  /** "Our project" page: paragraphs between the heading and the links line. */
  body: string[];
  /** Home page story block text. */
  home: string;
  /** "Our project" page meta description. */
  seo: string;
  /** Contact page meta description. */
  contact: string;
};

const STORIES: Record<string, Story> = {
  fr: {
    body: [
      "Notre histoire commence <strong>dans un village du Moyen Atlas</strong>. Comme leurs mères et leurs grands-mères avant elles, les femmes y tissent. Pendant longtemps, chacune travaillait seule, chez elle, sur son métier, et vendait ses tapis à des intermédiaires, au prix qu’on voulait bien lui en donner.",
      "Un jour, elles ont décidé de <strong>s’unir</strong> : mettre en commun la laine, les métiers à tisser et leur savoir-faire, apprendre les unes des autres et fixer ensemble un <strong>prix juste</strong> pour leur travail. C’est de là qu’est né le projet de <strong>coopérative</strong> qui porte aujourd’hui Tarakna Sisters.",
      "La coopérative se construit pas à pas. Les tisseuses se partagent les tâches (laver et filer la laine, teindre, tisser, finir), se forment entre elles et ouvrent leurs portes à de nouvelles femmes du village. Leur travail devient un <strong>revenu</strong> pour leur foyer, une <strong>indépendance</strong> nouvelle, et un savoir qui se transmet aux plus jeunes.",
      "Chaque pièce est tissée à la main, à plusieurs mains. Les motifs viennent de leur <strong>patrimoine</strong> ; les couleurs et les formats s’ouvrent à la <strong>création contemporaine</strong>, et peuvent être imaginés avec vous, sur mesure.",
      "<strong>Les sœurs de Tarakna</strong>, ce sont elles : des femmes d’un même village qui ont choisi de tisser ensemble.",
    ],
    home: "Dans un village du Moyen Atlas, des tisseuses s’unissent en coopérative pour créer, ensemble, des tapis contemporains tissés à la main au Maroc.",
    seo: "Des tisseuses d’un village du Moyen Atlas qui s’unissent en coopérative : découvrez l’histoire de Tarakna Sisters et de leurs tapis tissés à la main au Maroc.",
    contact: "Une question sur un tapis berbère, le zellige ou un projet sur mesure ? Contactez Tarakna Sisters, nous vous accompagnons.",
  },
  en: {
    body: [
      "Our story begins <strong>in a village in the Middle Atlas</strong>. Like their mothers and grandmothers before them, the women there weave. For a long time, each one worked alone at her own loom at home, selling her rugs to middlemen for whatever price they were willing to pay.",
      "One day, they decided to <strong>join forces</strong>: to pool their wool, their looms and their skills, to learn from one another, and to agree together on a <strong>fair price</strong> for their work. That is how the <strong>cooperative</strong> behind Tarakna Sisters began.",
      "The cooperative is growing step by step. The weavers share the work (washing and spinning the wool, dyeing, weaving, finishing), train one another and welcome new women from the village. Their work becomes an <strong>income</strong> for their families, a new <strong>independence</strong>, and a craft passed on to the next generation.",
      "Every piece is woven by hand, by many hands. The patterns come from their <strong>heritage</strong>; the colours and sizes open up to <strong>contemporary design</strong>, and can be imagined with you, made to measure.",
      "<strong>The sisters of Tarakna</strong> are these women: neighbours from one village who chose to weave together.",
    ],
    home: "In a village in the Middle Atlas, women weavers are coming together as a cooperative to create contemporary rugs, handwoven in Morocco.",
    seo: "Women weavers from a Middle Atlas village coming together as a cooperative: discover the story of Tarakna Sisters and their rugs, handwoven in Morocco.",
    contact: "Questions about Moroccan rugs, zellige or a bespoke project? Get in touch with Tarakna Sisters and we will help.",
  },
  de: {
    body: [
      "Unsere Geschichte beginnt <strong>in einem Dorf im Mittleren Atlas</strong>. Wie schon ihre Mütter und Großmütter weben dort die Frauen. Lange Zeit arbeitete jede für sich, zu Hause an ihrem eigenen Webstuhl, und verkaufte ihre Teppiche an Zwischenhändler, zu dem Preis, den man ihr eben bot.",
      "Eines Tages beschlossen sie, sich <strong>zusammenzuschließen</strong>: Wolle, Webstühle und Können zu teilen, voneinander zu lernen und gemeinsam einen <strong>fairen Preis</strong> für ihre Arbeit festzulegen. So entstand die Idee der <strong>Kooperative</strong>, die heute hinter Tarakna Sisters steht.",
      "Die Kooperative wächst Schritt für Schritt. Die Weberinnen teilen sich die Arbeit (Wolle waschen und spinnen, färben, weben, veredeln), lernen voneinander und nehmen neue Frauen aus dem Dorf auf. Ihre Arbeit wird zu einem <strong>Einkommen</strong> für ihre Familien, zu neuer <strong>Unabhängigkeit</strong> und zu einem Wissen, das an die Jüngeren weitergegeben wird.",
      "Jedes Stück wird von Hand gewebt, von vielen Händen. Die Muster stammen aus ihrem <strong>Erbe</strong>; Farben und Formate öffnen sich für <strong>zeitgenössisches Design</strong> und können gemeinsam mit Ihnen nach Maß entworfen werden.",
      "<strong>Die Schwestern von Tarakna</strong> sind diese Frauen: Nachbarinnen aus einem Dorf, die sich entschieden haben, gemeinsam zu weben.",
    ],
    home: "In einem Dorf im Mittleren Atlas schließen sich Weberinnen zu einer Kooperative zusammen und schaffen gemeinsam zeitgenössische Teppiche, handgewebt in Marokko.",
    seo: "Weberinnen aus einem Dorf im Mittleren Atlas gründen eine Kooperative: Entdecken Sie die Geschichte von Tarakna Sisters und ihre in Marokko handgewebten Teppiche.",
    contact: "Fragen zu marokkanischen Teppichen, Zellige oder einer Maßanfertigung? Kontaktieren Sie Tarakna Sisters, wir beraten Sie gern.",
  },
  es: {
    body: [
      "Nuestra historia comienza <strong>en un pueblo del Atlas Medio</strong>. Como sus madres y abuelas antes que ellas, allí las mujeres tejen. Durante mucho tiempo, cada una trabajaba sola, en casa, en su propio telar, y vendía sus alfombras a intermediarios al precio que quisieran pagarle.",
      "Un día decidieron <strong>unirse</strong>: compartir la lana, los telares y su saber hacer, aprender unas de otras y fijar juntas un <strong>precio justo</strong> por su trabajo. Así nació el proyecto de <strong>cooperativa</strong> que hoy da vida a Tarakna Sisters.",
      "La cooperativa se construye paso a paso. Las tejedoras se reparten las tareas (lavar e hilar la lana, teñir, tejer, rematar), se forman entre ellas y abren sus puertas a nuevas mujeres del pueblo. Su trabajo se convierte en un <strong>ingreso</strong> para sus familias, en una nueva <strong>independencia</strong> y en un saber que se transmite a las más jóvenes.",
      "Cada pieza se teje a mano, a muchas manos. Los motivos vienen de su <strong>patrimonio</strong>; los colores y los formatos se abren al <strong>diseño contemporáneo</strong> y pueden imaginarse contigo, a medida.",
      "<strong>Las hermanas de Tarakna</strong> son ellas: mujeres de un mismo pueblo que eligieron tejer juntas.",
    ],
    home: "En un pueblo del Atlas Medio, unas tejedoras se unen en cooperativa para crear juntas alfombras contemporáneas, tejidas a mano en Marruecos.",
    seo: "Tejedoras de un pueblo del Atlas Medio que se unen en cooperativa: descubre la historia de Tarakna Sisters y sus alfombras tejidas a mano en Marruecos.",
    contact: "¿Dudas sobre alfombras marroquíes, zellige o un proyecto a medida? Ponte en contacto con Tarakna Sisters y te acompañaremos.",
  },
  it: {
    body: [
      "La nostra storia comincia <strong>in un villaggio del Medio Atlante</strong>. Come le loro madri e nonne prima di loro, lì le donne tessono. Per molto tempo ognuna ha lavorato da sola, in casa, al proprio telaio, vendendo i tappeti a intermediari al prezzo che questi volevano offrire.",
      "Un giorno hanno deciso di <strong>unirsi</strong>: mettere in comune la lana, i telai e il loro saper fare, imparare le une dalle altre e fissare insieme un <strong>prezzo equo</strong> per il proprio lavoro. È nato così il progetto di <strong>cooperativa</strong> che oggi dà vita a Tarakna Sisters.",
      "La cooperativa cresce passo dopo passo. Le tessitrici si dividono i compiti (lavare e filare la lana, tingere, tessere, rifinire), si formano a vicenda e accolgono nuove donne del villaggio. Il loro lavoro diventa un <strong>reddito</strong> per le famiglie, una nuova <strong>indipendenza</strong> e un sapere che passa alle più giovani.",
      "Ogni pezzo è tessuto a mano, a più mani. I motivi vengono dal loro <strong>patrimonio</strong>; colori e formati si aprono al <strong>design contemporaneo</strong> e possono essere immaginati con te, su misura.",
      "<strong>Le sorelle di Tarakna</strong> sono loro: donne di uno stesso villaggio che hanno scelto di tessere insieme.",
    ],
    home: "In un villaggio del Medio Atlante, alcune tessitrici si uniscono in cooperativa per creare insieme tappeti contemporanei, tessuti a mano in Marocco.",
    seo: "Tessitrici di un villaggio del Medio Atlante che si uniscono in cooperativa: scopri la storia di Tarakna Sisters e dei loro tappeti tessuti a mano in Marocco.",
    contact: "Domande sui tappeti marocchini, sullo zellige o su un progetto su misura? Contatta Tarakna Sisters, ti accompagneremo.",
  },
  nl: {
    body: [
      "Ons verhaal begint <strong>in een dorp in de Midden-Atlas</strong>. Net als hun moeders en grootmoeders weven de vrouwen daar. Lange tijd werkte ieder van hen alleen, thuis aan haar eigen weefgetouw, en verkocht ze haar tapijten aan tussenhandelaars, voor de prijs die zij ervoor wilden geven.",
      "Op een dag besloten ze <strong>de handen ineen te slaan</strong>: wol, weefgetouwen en vakmanschap delen, van elkaar leren en samen een <strong>eerlijke prijs</strong> voor hun werk bepalen. Zo ontstond het idee van de <strong>coöperatie</strong> achter Tarakna Sisters.",
      "De coöperatie groeit stap voor stap. De weefsters verdelen het werk (wol wassen en spinnen, verven, weven, afwerken), leren van elkaar en verwelkomen nieuwe vrouwen uit het dorp. Hun werk wordt een <strong>inkomen</strong> voor hun gezin, een nieuwe <strong>zelfstandigheid</strong> en vakmanschap dat wordt doorgegeven aan de jongere generatie.",
      "Elk stuk wordt met de hand geweven, door vele handen. De motieven komen uit hun <strong>erfgoed</strong>; kleuren en formaten staan open voor <strong>eigentijds design</strong> en kunnen samen met u op maat worden bedacht.",
      "<strong>De zussen van Tarakna</strong>, dat zijn zij: vrouwen uit één dorp die ervoor kozen samen te weven.",
    ],
    home: "In een dorp in de Midden-Atlas slaan weefsters de handen ineen in een coöperatie en maken samen eigentijdse tapijten, met de hand geweven in Marokko.",
    seo: "Weefsters uit een dorp in de Midden-Atlas die samen een coöperatie vormen: ontdek het verhaal van Tarakna Sisters en hun handgeweven tapijten uit Marokko.",
    contact: "Vragen over Marokkaanse tapijten, zellige of een project op maat? Neem contact op met Tarakna Sisters, wij helpen u graag.",
  },
  pl: {
    body: [
      "Nasza historia zaczyna się <strong>w wiosce w Atlasie Średnim</strong>. Tak jak ich matki i babki, kobiety tkają tam od pokoleń. Przez długi czas każda pracowała sama, w domu, przy własnym krośnie, i sprzedawała dywany pośrednikom za cenę, jaką ci chcieli zapłacić.",
      "Pewnego dnia postanowiły <strong>połączyć siły</strong>: dzielić się wełną, krosnami i umiejętnościami, uczyć się od siebie nawzajem i wspólnie ustalać <strong>uczciwą cenę</strong> za swoją pracę. Tak narodził się pomysł <strong>spółdzielni</strong>, która stoi dziś za Tarakna Sisters.",
      "Spółdzielnia rozwija się krok po kroku. Tkaczki dzielą się pracą (pranie i przędzenie wełny, farbowanie, tkanie, wykańczanie), uczą się nawzajem i przyjmują kolejne kobiety z wioski. Ich praca staje się <strong>dochodem</strong> dla rodzin, nową <strong>niezależnością</strong> i wiedzą przekazywaną młodszym.",
      "Każdy dywan jest tkany ręcznie, wieloma rękami. Wzory pochodzą z ich <strong>dziedzictwa</strong>; kolory i rozmiary otwierają się na <strong>współczesny design</strong> i mogą powstać razem z Tobą, na wymiar.",
      "<strong>Siostry Tarakna</strong> to właśnie one: kobiety z jednej wioski, które postanowiły tkać razem.",
    ],
    home: "W wiosce w Atlasie Średnim tkaczki łączą siły w spółdzielni, by wspólnie tworzyć współczesne dywany tkane ręcznie w Maroku.",
    seo: "Tkaczki z wioski w Atlasie Średnim łączą siły w spółdzielni: poznaj historię Tarakna Sisters i ich dywanów tkanych ręcznie w Maroku.",
    contact: "Pytania o marokańskie dywany, zellige lub projekt na wymiar? Skontaktuj się z Tarakna Sisters, chętnie pomożemy.",
  },
  sv: {
    body: [
      "Vår historia börjar <strong>i en by i Mellersta Atlas</strong>. Precis som deras mödrar och mormödrar väver kvinnorna där. Länge arbetade var och en för sig, hemma vid sin egen vävstol, och sålde sina mattor till mellanhänder för det pris de ville betala.",
      "En dag bestämde de sig för att <strong>gå samman</strong>: dela på ullen, vävstolarna och kunnandet, lära av varandra och tillsammans sätta ett <strong>rättvist pris</strong> på sitt arbete. Så föddes idén om det <strong>kooperativ</strong> som i dag står bakom Tarakna Sisters.",
      "Kooperativet växer steg för steg. Väverskorna delar på arbetet (tvätta och spinna ullen, färga, väva, göra färdigt), lär upp varandra och välkomnar nya kvinnor från byn. Deras arbete blir en <strong>inkomst</strong> för familjen, ett nytt <strong>oberoende</strong> och ett kunnande som förs vidare till de yngre.",
      "Varje matta vävs för hand, av många händer. Mönstren kommer från deras <strong>kulturarv</strong>; färger och format öppnar sig för <strong>modern design</strong> och kan tas fram tillsammans med dig, efter mått.",
      "<strong>Systrarna i Tarakna</strong>, det är de: kvinnor från samma by som har valt att väva tillsammans.",
    ],
    home: "I en by i Mellersta Atlas går väverskor samman i ett kooperativ för att tillsammans skapa moderna mattor, handvävda i Marocko.",
    seo: "Väverskor från en by i Mellersta Atlas som går samman i ett kooperativ: upptäck historien om Tarakna Sisters och deras handvävda mattor från Marocko.",
    contact: "Har du frågor om marockanska mattor, zellige eller ett måttbeställt projekt? Kontakta Tarakna Sisters så hjälper vi dig.",
  },
  da: {
    body: [
      "Vores historie begynder <strong>i en landsby i Mellematlas</strong>. Ligesom deres mødre og bedstemødre væver kvinderne der. I lang tid arbejdede hver for sig, derhjemme ved sin egen væv, og solgte sine tæpper til mellemhandlere til den pris, de ville give.",
      "En dag besluttede de at <strong>gå sammen</strong>: dele uld, væve og kunnen, lære af hinanden og sammen fastsætte en <strong>fair pris</strong> for deres arbejde. Sådan opstod idéen om det <strong>kooperativ</strong>, der i dag står bag Tarakna Sisters.",
      "Kooperativet vokser skridt for skridt. Væverne deler arbejdet (vask og spinding af ulden, farvning, vævning, efterbehandling), oplærer hinanden og byder nye kvinder fra landsbyen velkommen. Deres arbejde bliver en <strong>indkomst</strong> for familien, en ny <strong>uafhængighed</strong> og en viden, der gives videre til de yngre.",
      "Hvert tæppe væves i hånden, af mange hænder. Mønstrene kommer fra deres <strong>kulturarv</strong>; farver og formater åbner sig for <strong>moderne design</strong> og kan udtænkes sammen med dig, efter mål.",
      "<strong>Søstrene i Tarakna</strong>, det er dem: kvinder fra samme landsby, der har valgt at væve sammen.",
    ],
    home: "I en landsby i Mellematlas går vævere sammen i et kooperativ for at skabe moderne tæpper, håndvævet i Marokko.",
    seo: "Vævere fra en landsby i Mellematlas, der går sammen i et kooperativ: oplev historien om Tarakna Sisters og deres håndvævede tæpper fra Marokko.",
    contact: "Har du spørgsmål om marokkanske tæpper, zellige eller et projekt på mål? Kontakt Tarakna Sisters, så hjælper vi dig.",
  },
};

function excerptOf(html: string, n = 220) {
  const t = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  return t.length > n ? t.slice(0, n).replace(/\s+\S*$/, "") + "…" : t;
}

/** Applies the story to one storefront's catalog, in place. */
export function applyStory<T extends LocaleCatalog>(c: T): T {
  const s = STORIES[c.storefront.lang];
  if (!s) throw new Error(`No brand story for language ${c.storefront.lang}`);
  const prefix = c.storefront.id === "fr" ? "" : `/${c.storefront.id}`;

  const project = c.pages.find((p) => p.handle === "notre-projet");
  if (project) {
    const lines = project.bodyHtml.split("\n");
    const heading = lines.find((l) => l.startsWith("<h3>")) ?? "";
    // Keep the closing links, pointed at this storefront (the source linked /en from /en-us).
    const links = (lines.find((l) => l.includes("<a href=")) ?? "").replace(
      /href="\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(collections|pages)\//g,
      `href="${prefix}/$1/`,
    );
    project.bodyHtml = [heading, ...s.body.map((p) => `<p>${p}</p>`), links].filter(Boolean).join("\n");
    project.excerpt = excerptOf(project.bodyHtml);
    project.seoDescription = s.seo;
  }

  const story = c.home.sections.find((x) => x.type === "image-with-text-block");
  if (story && story.texts.length > 1) story.texts[1] = s.home;

  const contact = c.pages.find((p) => p.handle === "contact-1");
  if (contact) contact.seoDescription = s.contact;

  const bespoke = c.pages.find((p) => p.handle === "sur-mesure");
  if (bespoke) bespoke.bodyHtml = bespoke.bodyHtml.replace("<strong>Sophie</strong>", `<strong>${BYLINE}</strong>`);

  for (const a of c.articles) if (/sophie/i.test(a.author ?? "")) a.author = BYLINE;
  return c;
}
