import { NextResponse } from "next/server";

interface AlertPayload {
  titre: string;
  gravite: string;
  categorie: string;
  domaine: string;
  date: string;
  source: string;
}

export async function POST(req: Request) {
  try {
    const { alerts, days } = (await req.json()) as {
      alerts: AlertPayload[];
      days: number;
    };

    const token = process.env.GITHUB_TOKEN;

    // Secours automatique si aucun jeton API n'est configuré
    if (!token) {
      const critiques = alerts.filter(
        (a) => a.gravite === "Critique" || a.gravite === "Haute"
      );
      const fallback = [
        `SYNTHÈSE AUTOMATIQUE (${days} DERNIERS JOURS — ${alerts.length} ALERTES)`,
        "",
        "1. Alertes prioritaires (Critiques & Hautes) :",
        ...critiques
          .slice(0, 8)
          .map((a) => `- [${a.gravite}] ${a.titre} (${a.source})`),
        "",
        "2. Recommandations générales :",
        "- Vérifier l'application des correctifs sur les équipements exposés (VPN, pare-feu, serveurs).",
        "- Contrôler les journaux d'authentification et l'activation du MFA.",
      ].join("\n");

      return NextResponse.json({ synthese: fallback });
    }

    const prompt = `Tu es un analyste en cybersécurité. Rédige une synthèse structurée en français des ${alerts.length} alertes collectées sur les ${days} derniers jours.
Organise la synthèse en 3 parties claires :
1. Points majeurs à retenir (3 à 5 puces)
2. Alertes critiques et prioritaires pour une infrastructure
3. Recommandations d'actions immédiates

Alertes : ${JSON.stringify(alerts.slice(0, 35))}`;

    const response = await fetch(
      "https://models.github.ai/inference/chat/completions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          model: "openai/gpt-4o",
          messages: [{ role: "user", content: prompt }],
        }),
      }
    );

    const data = await response.json();
    const synthese =
      data.choices?.[0]?.message?.content ||
      "Impossible de générer la synthèse avec le modèle.";

    return NextResponse.json({ synthese });
  } catch {
    return NextResponse.json(
      { synthese: "Erreur interne lors de la génération de la synthèse." },
      { status: 500 }
    );
  }
}
