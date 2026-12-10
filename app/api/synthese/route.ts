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

function formatDateFr(dateStr: string) {
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function buildStructuredReport(alerts: AlertPayload[], days: number): string {
  const critiques = alerts.filter((a) => a.gravite === "Critique");
  const hautes = alerts.filter((a) => a.gravite === "Haute");
  const moyennes = alerts.filter((a) => a.gravite === "Moyenne");
  const prioritaires = [...critiques, ...hautes];

  const domainesTouches = Array.from(
    new Set(prioritaires.map((a) => a.domaine).filter(Boolean))
  );

  const lines: string[] = [
    `RAPPORT DE VEILLE CYBERSECURITE (${days} DERNIERS JOURS)`,
    `Date d'edition : ${new Date().toLocaleDateString("fr-FR")}`,
    `Volume analyse : ${alerts.length} alertes (${critiques.length} Critiques, ${hautes.length} Hautes, ${moyennes.length} Moyennes)`,
    "",
    "1. POINTS MAJEURS A RETENIR",
    `- ${prioritaires.length} alertes a criticite elevee ou critique ont ete recensees sur les ${days} derniers jours.`,
    domainesTouches.length > 0
      ? `- Perimetres les plus exposes : ${domainesTouches.join(", ")}.`
      : "- Surveillance generale des infrastructures, vulnerabilites et menaces actives.",
    "",
    "2. ALERTES CRITIQUES ET PRIORITAIRES",
  ];

  if (prioritaires.length === 0) {
    lines.push("- Aucune alerte Critique ou Haute detectee sur cette periode.");
  } else {
    for (const a of prioritaires.slice(0, 12)) {
      lines.push(
        `- [${a.gravite.toUpperCase()}] (${formatDateFr(a.date)} - ${a.source}) ${a.titre}`
      );
    }
  }

  lines.push("", "3. AUTRES BULLETINS NOTABLES (GRAVITE MOYENNE)");
  if (moyennes.length === 0) {
    lines.push("- Aucun bulletin de gravite moyenne sur cette periode.");
  } else {
    for (const a of moyennes.slice(0, 6)) {
      lines.push(`- (${formatDateFr(a.date)} - ${a.source}) ${a.titre}`);
    }
  }

  lines.push(
    "",
    "4. RECOMMANDATIONS D'ACTIONS POUR L'INFRASTRUCTURE",
    "- Appliquer en priorite les correctifs editeurs sur les equipements exposes (pare-feu, VPN, serveurs web et messagerie).",
    "- Verifier l'activation de l'authentification multifacteur (MFA) et controler les journaux d'acces distants.",
    "- S'assurer de l'isolation et du bon fonctionnement des sauvegardes hors ligne."
  );

  return lines.join("\n");
}

export async function POST(req: Request) {
  try {
    const { alerts, days } = (await req.json()) as {
      alerts: AlertPayload[];
      days: number;
    };

    const groqKey = process.env.GROQ_API_KEY;
    if (groqKey) {
      const prompt = `Tu es un analyste en cybersecurite. Redige une synthese claire en francais (sans emojis) des ${alerts.length} alertes des ${days} derniers jours en 3 parties : 1. Points majeurs, 2. Alertes critiques et prioritaires, 3. Recommandations d'actions. Alertes : ${JSON.stringify(alerts.slice(0, 30))}`;
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${groqKey}`,
        },
        body: JSON.stringify({
          model: "llama-3.3-70b-versatile",
          messages: [{ role: "user", content: prompt }],
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const text = data.choices?.[0]?.message?.content;
        if (text) return NextResponse.json({ synthese: text });
      }
    }

    const synthese = buildStructuredReport(alerts || [], days || 7);
    return NextResponse.json({ synthese });
  } catch {
    return NextResponse.json(
      { synthese: "Impossible de traiter les alertes pour le moment." },
      { status: 500 }
    );
  }
}
