import { NextResponse } from "next/server";

interface AlertPayload {
  titre: string;
  resume?: string;
  gravite: string;
  categorie: string;
  domaine: string;
  date: string;
  source: string;
  url?: string;
}

export interface ChronologieRow {
  date: string;
  evenement: string;
  interetInfra: string;
}

export interface ChronologieSemaine {
  semaine: string;
  lignes: ChronologieRow[];
}

export interface StructuredReport {
  titreDocument: string;
  periode: string;
  dateEdition: string;
  volumeStats: string;
  synthesePoints: { accroche: string; detail: string }[];
  chronologie: ChronologieRow[];
  chronologieHebdo: ChronologieSemaine[];
  typologieAttaques: { type: string; exemples: string; aRetenir: string }[];
  tendances: { sousTitre: string; points: string[]; contenu?: string }[];
  actionsRecommandees: string[];
  pointsASuivre: { sujet: string; pourquoi: string }[];
  fiabilitePoints: string[];
  sources: string[];
  texteBrut: string;
}

function formatDateCourtFr(dateStr: string): string {
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
  });
}

function getMonday(d: Date): Date {
  const date = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = date.getDay();
  const diff = date.getDate() - day + (day === 0 ? -6 : 1);
  date.setDate(diff);
  return date;
}

function groupAlertsByWeek(
  items: { rawDate: string; row: ChronologieRow }[]
): ChronologieSemaine[] {
  if (items.length === 0) return [];

  const sorted = [...items].sort((a, b) => {
    const ta = new Date(a.rawDate).getTime();
    const tb = new Date(b.rawDate).getTime();
    if (Number.isNaN(ta) || Number.isNaN(tb)) return 0;
    return ta - tb;
  });

  const buckets = new Map<string, { start: Date; end: Date; rows: ChronologieRow[] }>();

  for (const item of sorted) {
    const parsed = new Date(item.rawDate);
    if (Number.isNaN(parsed.getTime())) {
      const key = "Période analysée";
      if (!buckets.has(key)) {
        buckets.set(key, { start: new Date(0), end: new Date(0), rows: [] });
      }
      buckets.get(key)!.rows.push(item.row);
      continue;
    }
    const monday = getMonday(parsed);
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    const key = monday.toISOString().slice(0, 10);
    if (!buckets.has(key)) {
      buckets.set(key, { start: monday, end: sunday, rows: [] });
    }
    buckets.get(key)!.rows.push(item.row);
  }

  let index = 1;
  const result: ChronologieSemaine[] = [];
  for (const [key, group] of buckets.entries()) {
    if (key === "Période analysée") {
      result.push({ semaine: `Semaine ${index} – Relevé de la période`, lignes: group.rows });
    } else {
      const startLabel = group.start.toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
      const endLabel = group.end.toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
      result.push({
        semaine: `Semaine ${index} – du ${startLabel} au ${endLabel}`,
        lignes: group.rows,
      });
    }
    index++;
  }
  return result;
}

function deduireInteretInfra(a: AlertPayload): string {
  const t = `${a.titre} ${a.resume || ""}`.toLowerCase();
  if (
    t.includes("vpn") ||
    t.includes("forti") ||
    t.includes("sonicwall") ||
    t.includes("ivanti") ||
    t.includes("cisco") ||
    t.includes("zyxel") ||
    t.includes("barracuda") ||
    t.includes("pare-feu") ||
    t.includes("gateway")
  ) {
    return "Équipement de bordure exposé : vérifier la version, supprimer l'exposition directe des interfaces d'administration et contrôler les journaux MFA/SAML.";
  }
  if (
    t.includes("ot") ||
    t.includes("ics") ||
    t.includes("scada") ||
    t.includes("automate") ||
    t.includes("industriel") ||
    t.includes("node-red")
  ) {
    return "Risque cyber-physique / OT : isoler les contrôleurs derrière un VPN, supprimer les mots de passe par défaut et appliquer les correctifs.";
  }
  if (
    t.includes("iis") ||
    t.includes("asp.net") ||
    t.includes(".net") ||
    t.includes("serveur") ||
    t.includes("windows") ||
    t.includes("linux") ||
    t.includes("openssh") ||
    t.includes("gitlab") ||
    t.includes("php")
  ) {
    return "Couche serveur et applicative : déployer les correctifs critiques en priorité et limiter la surface exposée.";
  }
  if (
    t.includes("ransomware") ||
    t.includes("rançongiciel") ||
    t.includes("incident") ||
    t.includes("fuite") ||
    t.includes("prestataire")
  ) {
    return "Risque d'interruption et de compromission via un tiers : vérifier l'immuabilité des sauvegardes hors ligne et auditer les accès prestataires.";
  }
  if (t.includes("ia ") || t.includes("intelligence artificielle") || t.includes("gpt") || t.includes("claude")) {
    return "Évolution de l'outillage offensif et défensif : encadrer les usages IA et anticiper l'accélération des exploitations.";
  }
  return `Surveillance du périmètre « ${a.domaine} » : appliquer les recommandations de l'éditeur (${a.source}).`;
}

function buildFallbackStructuredReport(alerts: AlertPayload[], days: number): StructuredReport {
  const now = new Date();
  const start = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const startStr = start.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
  const endStr = now.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
  const periode = `du ${startStr} au ${endStr}`;
  const dateEdition = endStr;

  const critiques = alerts.filter((a) => a.gravite === "Critique");
  const hautes = alerts.filter((a) => a.gravite === "Haute");
  const prioritaires = [...critiques, ...hautes];
  const attaques = alerts.filter((a) => a.categorie === "Attaques");
  const evolutions = alerts.filter((a) => a.categorie === "Évolution cyber");

  const domainesTouches = Array.from(new Set(prioritaires.map((a) => a.domaine).filter(Boolean)));
  const sources = Array.from(new Set(alerts.map((a) => a.source).filter(Boolean)));

  const synthesePoints = [
    {
      accroche: "Pression soutenue sur les infrastructures exposées.",
      detail: `${prioritaires.length} alertes à criticité élevée ou critique ont été recensées sur la période (dont ${critiques.length} critiques).`,
    },
    {
      accroche: "Les équipements de bordure et serveurs restent la porte d'entrée n°1.",
      detail:
        domainesTouches.length > 0
          ? `Les bulletins ciblent en priorité : ${domainesTouches.join(", ")}.`
          : "Les vulnérabilités concernent principalement les passerelles réseau, serveurs et services exposés.",
    },
    {
      accroche: "Exploitation rapide des failles critiques et zero-days.",
      detail:
        critiques.length > 0
          ? `Plusieurs vulnérabilités majeures exigent un déploiement immédiat des correctifs (ex. ${critiques[0].titre}).`
          : "Maintenir une priorisation stricte via les bulletins CERT-FR et le catalogue CISA KEV.",
    },
    {
      accroche: "Évolution des menaces et automatisation.",
      detail: `${attaques.length} signalements liés à des campagnes d'attaques et ${evolutions.length} publications sur les tendances de fond (IA, géopolitique, régulation).`,
    },
  ];

  const selection = (prioritaires.length > 0 ? prioritaires : alerts).slice(0, 20);
  const rawChrono = selection.map((a) => ({
    rawDate: a.date,
    row: {
      date: formatDateCourtFr(a.date),
      evenement: `${a.titre} (${a.source}).`,
      interetInfra: deduireInteretInfra(a),
    },
  }));

  const chronologieHebdo = groupAlertsByWeek(rawChrono);
  const chronologie = chronologieHebdo.flatMap((s) => s.lignes);

  const typologieAttaques = [
    {
      type: "Cyber-physique / OT-ICS",
      exemples:
        alerts
          .filter((a) => /ot|ics|industriel|scada|automate|node-red/i.test(`${a.titre} ${a.resume || ""}`))
          .slice(0, 3)
          .map((a) => a.titre)
          .join(" ; ") || "Interfaces d'administration OT/IoT exposées sur Internet.",
      aRetenir: "Supprimer toute exposition directe sur Internet, passer par VPN et changer les identifiants par défaut.",
    },
    {
      type: "Exploitation de failles sur équipements de bordure / zero-day",
      exemples:
        prioritaires
          .filter((a) => a.domaine === "Réseaux et pare-feu" || a.domaine === "Serveurs et systèmes")
          .slice(0, 3)
          .map((a) => a.titre)
          .join(" ; ") || "Passerelles VPN, pare-feu, serveurs web et messagerie.",
      aRetenir: "Exploitation parfois avant la publication du correctif ; surveiller les contournements MFA.",
    },
    {
      type: "Attaque via un tiers / chaîne d'approvisionnement",
      exemples:
        attaques
          .filter((a) => /prestataire|tiers|fournisseur|supply|chaine|chaîne/i.test(`${a.titre} ${a.resume || ""}`))
          .slice(0, 3)
          .map((a) => a.titre)
          .join(" ; ") || "Compromission de prestataires techniques ou composants tiers.",
      aRetenir: "La sécurité de l'infrastructure vaut celle du maillon le plus faible.",
    },
    {
      type: "Rançongiciel, extorsion et destruction de données",
      exemples:
        attaques.slice(0, 3).map((a) => a.titre).join(" ; ") ||
        "Incidents paralysant l'activité d'entreprises, collectivités et acteurs de santé.",
      aRetenir: "Le chiffrement des sauvegardes est systématiquement visé : isoler des copies hors ligne.",
    },
    {
      type: "Cloud, identités et ingénierie sociale",
      exemples:
        alerts
          .filter((a) => a.domaine === "Cloud et Active Directory")
          .slice(0, 3)
          .map((a) => a.titre)
          .join(" ; ") || "Hameçonnage ciblé, vol de jetons de session et compromission d'annuaires.",
      aRetenir: "L'humain et les identités restent des vecteurs d'entrée majeurs.",
    },
  ];

  const tendances = [
    {
      sousTitre: "5.1 L'IA bascule dans le champ offensif et défensif",
      points:
        evolutions.length > 0
          ? evolutions.slice(0, 3).map((e) => `${e.titre} (${e.source}).`)
          : [
              "Les modèles d'IA avancés accélèrent la découverte de vulnérabilités critiques comme l'automatisation des tests offensifs.",
              "L'encadrement des accès aux modèles spécialisés et la supervision des agents IA deviennent des enjeux de sécurité.",
            ],
    },
    {
      sousTitre: "5.2 Le délai entre faille et exploitation se raccourcit",
      points: [
        `Sur les ${days} derniers jours, ${alerts.length} alertes ont été recensées auprès de ${sources.length} sources.`,
        "La hausse continue du volume de CVE mensuelles impose une priorisation stricte fondée sur l'exploitation active (catalogue CISA KEV et alertes CERT-FR).",
      ],
    },
    {
      sousTitre: "5.3 Géopolitique et réponse des États",
      points: [
        "Les opérations cyber s'inscrivent dans un contexte de tensions géopolitiques permanentes (hacktivisme DDoS, espionnage, opérations de perturbation).",
        "Les autorités renforcent la coordination judiciaire et technique ainsi que le démantèlement d'infrastructures criminelles.",
      ],
    },
    {
      sousTitre: "5.4 Droit, régulation et doctrine",
      points: [
        "L'ANSSI et le CERT-FR rappellent trois fondamentaux : inventaire exhaustif des actifs, gestion rigoureuse des correctifs et maîtrise des accès distants (y compris prestataires).",
      ],
    },
  ];

  const actionsRecommandees = [
    "Retirer d'Internet toute interface d'administration OT/IoT ou d'infrastructure ; à défaut, imposer un VPN IPsec, un filtrage des IP sources et une authentification forte.",
    "Traiter en priorité les vulnérabilités activement exploitées (avis CERT-FR et catalogue KEV de la CISA).",
    "Revoir les passerelles VPN avec SAML/MFA et auditer les journaux de connexion des équipements de bordure.",
    "Cartographier et auditer les prestataires ayant des accès à l'infrastructure ; limiter leurs privilèges et tracer leurs sessions.",
    "Isoler les sauvegardes (hors ligne ou immuables) et tester régulièrement les procédures de restauration.",
    "Protéger contre le DDoS les services publics exposés et sensibiliser les équipes au phishing et à l'ingénierie sociale.",
  ];

  const pointsASuivre = prioritaires.slice(0, 5).map((a) => ({
    sujet: `${a.source} — ${a.domaine}`,
    pourquoi: `Suivre la publication des correctifs définitifs, les échéances de remédiation et les indicateurs de compromission liés à : ${a.titre}.`,
  }));

  if (pointsASuivre.length === 0) {
    pointsASuivre.push({
      sujet: "Prochain Patch Tuesday Microsoft et avis CERT-FR",
      pourquoi: "Surveiller la publication des correctifs critiques mensuels et des vulnérabilités zero-day.",
    });
  }

  const fiabilitePoints = [
    "Les volumes de vulnérabilités et bilans d'incidents peuvent varier selon les méthodes de comptage des éditeurs et chercheurs.",
    "Certaines revendications publiques d'attaques (groupes hacktivistes ou cybercriminels) ne constituent pas une attribution technique confirmée.",
    "Les estimations financières ou d'impact issues de déclarations préliminaires sont susceptibles d'évoluer au fil des enquêtes.",
    "Les informations provenant d'une source unique sont signalées comme telles et doivent être recoupées avant décision.",
  ];

  const sourcesFormatted =
    sources.length > 0
      ? sources.map((s) => `${s} – bulletins et analyses collectés sur la période`)
      : [
          "ANSSI / CERT-FR – avis et alertes de sécurité : cert.cyber.gouv.fr",
          "BleepingComputer, IT-Connect, Le Monde Informatique – actualités et analyses cybersécurité",
        ];

  const texteBrut = [
    "VEILLE TECHNOLOGIQUE – SÉCURITÉ DES INFRASTRUCTURES",
    `Période couverte : ${periode}`,
    `Document établi le ${dateEdition}`,
    "",
    "2. SYNTHÈSE – CE QU'IL FAUT RETENIR",
    ...synthesePoints.map((p) => `- ${p.accroche} ${p.detail}`),
    "",
    "3. AXE 1 – SÉCURITÉ DES INFRASTRUCTURES : CHRONOLOGIE HEBDOMADAIRE",
    ...chronologieHebdo.flatMap((s) => [
      `[${s.semaine}]`,
      ...s.lignes.map((c) => `- ${c.date} : ${c.evenement} -> ${c.interetInfra}`),
    ]),
    "",
    "6. ACTIONS RECOMMANDÉES POUR UNE INFRASTRUCTURE",
    ...actionsRecommandees.map((act) => `- ${act}`),
  ].join("\n");

  return {
    titreDocument: "Veille technologique – Sécurité des infrastructures",
    periode,
    dateEdition,
    volumeStats: `${alerts.length} alertes analysées (${critiques.length} Critiques, ${hautes.length} Hautes)`,
    synthesePoints,
    chronologie,
    chronologieHebdo,
    typologieAttaques,
    tendances,
    actionsRecommandees,
    pointsASuivre,
    fiabilitePoints,
    sources: sourcesFormatted,
    texteBrut,
  };
}

export async function POST(req: Request) {
  try {
    const { alerts, days } = (await req.json()) as {
      alerts: AlertPayload[];
      days: number;
    };

    const safeAlerts = alerts || [];
    const safeDays = days || 7;
    const baseReport = buildFallbackStructuredReport(safeAlerts, safeDays);

    const groqKey = process.env.GROQ_API_KEY;
    const geminiKey = process.env.GEMINI_API_KEY;

    const systemPrompt = `Tu es un analyste cybersécurité senior rédigeant un rapport de veille technologique formel sur la sécurité des infrastructures sur ${safeDays} jours.
Produis UNIQUEMENT un objet JSON valide en français (aucun texte autour, pas de balises markdown) respectant exactement cette structure :
{
  "synthesePoints": [
    {"accroche": "Titre court percutant.", "detail": "Explication factuelle et recoupée avec chiffres et acteurs clés."}
  ],
  "chronologieHebdo": [
    {
      "semaine": "Semaine 1 – du JJ mois au JJ mois",
      "lignes": [
        {"date": "JJ mois", "evenement": "Résumé factuel précis de l'incident ou de la faille (acteurs, CVE, impact).", "interetInfra": "Enseignement technique et action pour une infrastructure."}
      ]
    }
  ],
  "typologieAttaques": [
    {"type": "Famille d'attaque (ex: Cyber-physique / OT-ICS, Équipements de bordure / zero-day, Chaîne d'approvisionnement, Rançongiciel, etc.)", "exemples": "Exemples concrets de la période.", "aRetenir": "Point clé de défense."}
  ],
  "tendances": [
    {"sousTitre": "5.1 L'IA bascule dans le champ offensif et défensif", "points": ["Fait analysé 1.", "Fait analysé 2."]},
    {"sousTitre": "5.2 Le délai entre faille et exploitation se raccourcit", "points": ["Fait analysé 1.", "Fait analysé 2."]},
    {"sousTitre": "5.3 Géopolitique et réponse des États", "points": ["Fait analysé 1.", "Fait analysé 2."]},
    {"sousTitre": "5.4 Droit, régulation et doctrine", "points": ["Fait analysé 1."]}
  ],
  "actionsRecommandees": [
    "Action technique opérationnelle concrète 1",
    "Action technique opérationnelle concrète 2"
  ],
  "pointsASuivre": [
    {"sujet": "Échéance ou sujet précis", "pourquoi": "Raison du suivi pour l'infrastructure."}
  ],
  "fiabilitePoints": [
    "Point méthodologique, écart de comptage entre sources ou limite de confirmation."
  ],
  "sources": [
    "Nom du média ou organisme – thème couvert : domaine.ext"
  ]
}
Règles strictes : traduis les titres anglais en français professionnel, écarte les articles hors-sujet non liés à la cybersécurité, adopte un ton analytique sobre et rigoureux.`;

    const finalizeReport = (parsed: Partial<StructuredReport>): StructuredReport => {
      const hebdo =
        Array.isArray(parsed.chronologieHebdo) && parsed.chronologieHebdo.length > 0
          ? parsed.chronologieHebdo
          : baseReport.chronologieHebdo;
      const flatChrono = hebdo.flatMap((s) => s.lignes || []);
      const normalizedTendances =
        Array.isArray(parsed.tendances) && parsed.tendances.length > 0
          ? parsed.tendances.map((t) => ({
              sousTitre: t.sousTitre,
              points: Array.isArray(t.points) && t.points.length > 0 ? t.points : t.contenu ? [t.contenu] : [],
              contenu: t.contenu,
            }))
          : baseReport.tendances;

      const merged: StructuredReport = {
        ...baseReport,
        ...parsed,
        chronologieHebdo: hebdo,
        chronologie: flatChrono.length > 0 ? flatChrono : baseReport.chronologie,
        tendances: normalizedTendances,
        fiabilitePoints:
          Array.isArray(parsed.fiabilitePoints) && parsed.fiabilitePoints.length > 0
            ? parsed.fiabilitePoints
            : baseReport.fiabilitePoints,
        sources:
          Array.isArray(parsed.sources) && parsed.sources.length > 0
            ? parsed.sources
            : baseReport.sources,
      };

      merged.texteBrut = [
        merged.titreDocument.toUpperCase(),
        `Période couverte : ${merged.periode}`,
        `Document établi le ${merged.dateEdition}`,
        "",
        "2. SYNTHÈSE – CE QU'IL FAUT RETENIR",
        ...merged.synthesePoints.map((p) => `- ${p.accroche} ${p.detail}`),
        "",
        "3. AXE 1 – SÉCURITÉ DES INFRASTRUCTURES : CHRONOLOGIE HEBDOMADAIRE",
        ...merged.chronologieHebdo.flatMap((s) => [
          `[${s.semaine}]`,
          ...s.lignes.map((c) => `- ${c.date} : ${c.evenement} -> ${c.interetInfra}`),
        ]),
        "",
        "6. ACTIONS RECOMMANDÉES POUR UNE INFRASTRUCTURE",
        ...merged.actionsRecommandees.map((a) => `- ${a}`),
      ].join("\n");

      return merged;
    };

    if (geminiKey) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: `${systemPrompt}\n\nAlertes : ${JSON.stringify(safeAlerts.slice(0, 45))}` }] }],
            generationConfig: { responseMimeType: "application/json" },
          }),
        }
      );
      if (res.ok) {
        const data = await res.json();
        const raw = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (raw) {
          const merged = finalizeReport(JSON.parse(raw));
          return NextResponse.json({ report: merged, synthese: merged.texteBrut });
        }
      }
    } else if (groqKey) {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${groqKey}`,
        },
        body: JSON.stringify({
          model: "llama-3.3-70b-versatile",
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: JSON.stringify(safeAlerts.slice(0, 45)) },
          ],
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const raw = data.choices?.[0]?.message?.content;
        if (raw) {
          const merged = finalizeReport(JSON.parse(raw));
          return NextResponse.json({ report: merged, synthese: merged.texteBrut });
        }
      }
    }

    return NextResponse.json({ report: baseReport, synthese: baseReport.texteBrut });
  } catch {
    return NextResponse.json({ synthese: "Erreur lors de la génération du rapport." }, { status: 500 });
  }
}
