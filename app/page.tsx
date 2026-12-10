"use client";

import React, { useState, useMemo } from "react";
import {
  Server,
  Bug,
  TrendingUp,
  Search,
  Shield,
  Activity,
  FileText,
  AlertTriangle,
  ExternalLink,
  Copy,
  Check,
  Loader2,
} from "lucide-react";
import alertsRaw from "../data/alerts.json";

interface AlertItem {
  id: string;
  titre: string;
  resume: string;
  url: string;
  source: string;
  date: string;
  categorie: "Infrastructure" | "Attaques" | "Évolution cyber" | string;
  domaine: string;
  gravite: "Critique" | "Haute" | "Moyenne" | "Faible" | "Information" | string;
}

const alerts = alertsRaw as AlertItem[];

const CATEGORIES = [
  {
    id: "Infrastructure",
    title: "Sécurité d'une infrastructure",
    description:
      "Surveillance des serveurs, réseaux, systèmes et infrastructures cloud.",
    icon: Server,
    accent: "text-amber-400",
    barColor: "bg-cyan-400",
  },
  {
    id: "Attaques",
    title: "Les différents types d'attaques",
    description:
      "Comprendre les cyberattaques, leurs méthodes et leurs conséquences.",
    icon: Bug,
    accent: "text-orange-400",
    barColor: "bg-orange-500",
  },
  {
    id: "Évolution cyber",
    title: "Évolution de la cyber",
    description:
      "Suivre les tendances, actualités et évolutions de la cybersécurité.",
    icon: TrendingUp,
    accent: "text-indigo-400",
    barColor: "bg-indigo-400",
  },
];

const DOMAINES = [
  "Serveurs et systèmes",
  "Réseaux et pare-feu",
  "Cloud et Active Directory",
  "Bonnes pratiques de sécurité",
];

const GRAVITES = [
  {
    id: "Critique",
    desc: "Danger majeur",
    dot: "bg-red-500",
    bar: "bg-red-500",
    badge: "bg-red-500/10 text-red-400 border-red-500/30",
  },
  {
    id: "Haute",
    desc: "Risque important",
    dot: "bg-orange-500",
    bar: "bg-orange-500",
    badge: "bg-orange-500/10 text-orange-400 border-orange-500/30",
  },
  {
    id: "Moyenne",
    desc: "Risque modéré",
    dot: "bg-amber-400",
    bar: "bg-amber-400",
    badge: "bg-amber-500/10 text-amber-400 border-amber-500/30",
  },
  {
    id: "Faible",
    desc: "Risque limité",
    dot: "bg-lime-400",
    bar: "bg-lime-400",
    badge: "bg-lime-500/10 text-lime-400 border-lime-500/30",
  },
  {
    id: "Information",
    desc: "Information générale",
    dot: "bg-emerald-400",
    bar: "bg-emerald-400",
    badge: "bg-emerald-500/10 text-emerald-400 border-emerald-500/30",
  },
];

function formatDateFr(dateStr: string) {
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

export default function VeilleDashboard() {
  const [selectedCategory, setSelectedCategory] = useState<string>("Infrastructure");
  const [selectedDomain, setSelectedDomain] = useState<string | null>(null);
  const [selectedSeverity, setSelectedSeverity] = useState<string>("Toutes");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [visibleCount, setVisibleCount] = useState<number>(20);

  // États pour le générateur de synthèse
  const [days, setDays] = useState<number>(7);
  const [loadingSynthese, setLoadingSynthese] = useState<boolean>(false);
  const [syntheseText, setSyntheseText] = useState<string>("");
  const [copied, setCopied] = useState<boolean>(false);

  const activeCategoryObj =
    CATEGORIES.find((c) => c.id === selectedCategory) || CATEGORIES[0];

  // 1. Statistiques globales (toutes catégories confondues)
  const globalStats = useMemo(() => {
    const total = alerts.length;
    const bySeverity: Record<string, number> = {
      Critique: 0,
      Haute: 0,
      Moyenne: 0,
      Faible: 0,
      Information: 0,
    };
    const byCategory: Record<string, number> = {
      Infrastructure: 0,
      Attaques: 0,
      "Évolution cyber": 0,
    };

    for (const a of alerts) {
      if (bySeverity[a.gravite] !== undefined) bySeverity[a.gravite]++;
      if (byCategory[a.categorie] !== undefined) byCategory[a.categorie]++;
    }

    return { total, bySeverity, byCategory };
  }, []);

  // 2. Alertes de la catégorie sélectionnée (pour les compteurs des boutons de gravité)
  const categoryAlerts = useMemo(() => {
    return alerts.filter((a) => {
      const matchCat = a.categorie === selectedCategory;
      const matchDom = !selectedDomain || a.domaine === selectedDomain;
      const q = searchQuery.trim().toLowerCase();
      const matchSearch =
        !q ||
        a.titre.toLowerCase().includes(q) ||
        a.resume.toLowerCase().includes(q) ||
        a.source.toLowerCase().includes(q);
      return matchCat && matchDom && matchSearch;
    });
  }, [selectedCategory, selectedDomain, searchQuery]);

  // 3. Compteurs par gravité pour la sélection actuelle
  const severityCounts = useMemo(() => {
    const counts: Record<string, number> = {
      Toutes: categoryAlerts.length,
      Critique: 0,
      Haute: 0,
      Moyenne: 0,
      Faible: 0,
      Information: 0,
    };
    for (const a of categoryAlerts) {
      if (counts[a.gravite] !== undefined) counts[a.gravite]++;
    }
    return counts;
  }, [categoryAlerts]);

  // 4. Liste finale affichée
  const filteredAlerts = useMemo(() => {
    if (selectedSeverity === "Toutes") return categoryAlerts;
    return categoryAlerts.filter((a) => a.gravite === selectedSeverity);
  }, [categoryAlerts, selectedSeverity]);

  // 5. Génération de la synthèse IA
  async function handleGenerateSynthese() {
    setLoadingSynthese(true);
    setSyntheseText("");
    try {
      const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
      let recentAlerts = alerts.filter((a) => {
        const t = new Date(a.date).getTime();
        return !Number.isNaN(t) && t >= cutoff;
      });
      if (recentAlerts.length === 0) {
        recentAlerts = alerts.slice(0, 25);
      }

      const res = await fetch("/api/synthese", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ alerts: recentAlerts, days }),
      });
      const data = await res.json();
      setSyntheseText(data.synthese || "Aucune synthèse retournée.");
    } catch {
      setSyntheseText("Erreur lors de la communication avec le serveur.");
    } finally {
      setLoadingSynthese(false);
    }
  }

  function handleCopy() {
    navigator.clipboard.writeText(syntheseText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <main className="min-h-screen bg-[#090d16] text-slate-100 px-4 py-10 md:px-10">
      <div className="max-w-6xl mx-auto space-y-8">
        {/* EN-TÊTE */}
        <header className="space-y-3">
          <p className="text-xs font-bold tracking-widest text-amber-400 uppercase">
            Centre de veille et d&apos;information
          </p>
          <h1 className="text-3xl md:text-5xl font-extrabold tracking-tight text-white">
            Restez informé sur les{" "}
            <span className="text-amber-400">cybermenaces.</span>
          </h1>
          <p className="text-slate-400 max-w-2xl text-sm md:text-base">
            Retrouvez les informations essentielles pour comprendre les risques,
            suivre les attaques et renforcer la sécurité de vos infrastructures.
          </p>
        </header>

        {/* SÉLECTEUR DES 3 AXES DE VEILLE */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            const isSelected = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                onClick={() => {
                  setSelectedCategory(cat.id);
                  setSelectedDomain(null);
                  setSelectedSeverity("Toutes");
                  setVisibleCount(20);
                }}
                className={`text-left p-5 rounded-xl border transition-all ${
                  isSelected
                    ? "bg-[#131926] border-amber-400/80 shadow-lg shadow-amber-500/5"
                    : "bg-[#0f1420] border-slate-800 hover:border-slate-700"
                }`}
              >
                <div className="flex items-center justify-between mb-4">
                  <div className="p-2 rounded-lg bg-slate-900 border border-slate-800">
                    <Icon className={`w-5 h-5 ${cat.accent}`} />
                  </div>
                  {isSelected && (
                    <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-amber-400/10 text-amber-400 border border-amber-400/30">
                      Sélectionné
                    </span>
                  )}
                </div>
                <h2 className="font-bold text-white text-base mb-1">
                  {cat.title}
                </h2>
                <p className="text-xs text-slate-400 leading-relaxed">
                  {cat.description}
                </p>
              </button>
            );
          })}
        </section>

        {/* PANNEAU DE RECHERCHE & DOMAINES SURVEILLÉS */}
        <section className="bg-[#0f1420] border border-slate-800 rounded-xl p-6 space-y-5">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-cyan-500/10 border border-cyan-500/20 mt-0.5">
              <activeCategoryObj.icon className="w-5 h-5 text-cyan-400" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">
                {activeCategoryObj.title}
              </h2>
              <p className="text-xs text-slate-400">
                {activeCategoryObj.description}
              </p>
            </div>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher une alerte (ex: SonicWall, GitLab, CVE, CERT-FR)..."
              className="w-full bg-[#090d16] border border-slate-800 focus:border-cyan-500 rounded-lg pl-10 pr-4 py-2.5 text-sm text-slate-200 placeholder:text-slate-500 outline-none"
            />
          </div>

          {selectedCategory === "Infrastructure" && (
            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-slate-300">
                Domaines surveillés
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {DOMAINES.map((dom) => {
                  const active = selectedDomain === dom;
                  return (
                    <button
                      key={dom}
                      onClick={() =>
                        setSelectedDomain(active ? null : dom)
                      }
                      className={`flex items-center gap-2.5 px-4 py-3 rounded-lg border text-sm text-left transition ${
                        active
                          ? "bg-cyan-500/10 border-cyan-400 text-white"
                          : "bg-[#090d16] border-slate-800 text-slate-300 hover:border-slate-700"
                      }`}
                    >
                      <Shield className="w-4 h-4 text-cyan-400 shrink-0" />
                      <span>{dom}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* STATISTIQUES DES ALERTES */}
        <section className="bg-[#0f1420] border border-slate-800 rounded-xl p-6 space-y-6">
          <div className="flex items-start gap-3">
            <Activity className="w-5 h-5 text-cyan-400 mt-1" />
            <div>
              <h2 className="text-base font-bold text-white">
                Statistiques des alertes
              </h2>
              <p className="text-xs text-slate-400">
                Répartition de toutes les alertes collectées par niveau de gravité.
              </p>
            </div>
          </div>

          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-cyan-400">
              {globalStats.total}
            </span>
            <span className="text-xs text-slate-400">alertes au total</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {["Information", "Faible", "Moyenne", "Haute", "Critique"].map(
              (gravName) => {
                const g = GRAVITES.find((item) => item.id === gravName)!;
                const count = globalStats.bySeverity[gravName] || 0;
                const pct =
                  globalStats.total > 0
                    ? Math.round((count / globalStats.total) * 100)
                    : 0;
                return (
                  <div
                    key={gravName}
                    className="bg-[#090d16] border border-slate-800/90 rounded-lg p-4 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-white">
                        {gravName}
                      </span>
                      <span
                        className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${g.badge}`}
                      >
                        {count}
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full ${g.bar} rounded-full transition-all`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-slate-500">
                      {pct} % des alertes
                    </p>
                  </div>
                );
              }
            )}
          </div>
        </section>

        {/* RÉPARTITION PAR CATÉGORIE */}
        <section className="bg-[#0f1420] border border-slate-800 rounded-xl p-6 space-y-5">
          <div>
            <h2 className="text-base font-bold text-white">
              Répartition par catégorie
            </h2>
            <p className="text-xs text-slate-400">
              Nombre d&apos;alertes collectées dans chaque domaine de veille.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {CATEGORIES.map((cat) => {
              const count = globalStats.byCategory[cat.id] || 0;
              const pct =
                globalStats.total > 0
                  ? Math.round((count / globalStats.total) * 100)
                  : 0;
              return (
                <div key={cat.id} className="space-y-2">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300 font-medium">{cat.id}</span>
                    <span className="font-bold text-white">{count}</span>
                  </div>
                  <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${cat.barColor} rounded-full`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* SYNTHÈSE DE VEILLE CYBER */}
        <section className="bg-[#0c1622] border border-cyan-500/30 rounded-xl p-6 space-y-5">
          <div className="flex items-start gap-3">
            <FileText className="w-5 h-5 text-cyan-400 mt-0.5" />
            <div>
              <h2 className="text-base font-bold text-white">
                Synthèse de veille cyber
              </h2>
              <p className="text-xs text-slate-400">
                Générez un rapport des informations importantes.
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs text-slate-300">Période à analyser :</p>
            <div className="grid grid-cols-3 gap-3">
              {[7, 14, 30].map((d) => (
                <button
                  key={d}
                  onClick={() => setDays(d)}
                  className={`py-2.5 rounded-lg border text-xs font-semibold transition ${
                    days === d
                      ? "bg-cyan-500/10 border-cyan-400 text-white"
                      : "bg-[#090d16] border-slate-800 text-slate-400 hover:border-slate-700"
                  }`}
                >
                  {d} jours
                </button>
              ))}
            </div>
          </div>

          <button
            onClick={handleGenerateSynthese}
            disabled={loadingSynthese}
            className="w-full py-3 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-60 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition"
          >
            {loadingSynthese ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Génération de la synthèse en cours...
              </>
            ) : (
              <>
                <FileText className="w-4 h-4" />
                Créer une synthèse
              </>
            )}
          </button>

          {syntheseText && (
            <div className="bg-[#090d16] border border-slate-800 rounded-lg p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <span className="text-xs font-semibold text-cyan-400">
                  Rapport généré ({days} derniers jours)
                </span>
                <button
                  onClick={handleCopy}
                  className="flex items-center gap-1.5 text-xs text-slate-300 hover:text-white"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      Copié
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copier
                    </>
                  )}
                </button>
              </div>
              <div className="text-sm text-slate-200 whitespace-pre-wrap leading-relaxed">
                {syntheseText}
              </div>
            </div>
          )}
        </section>

        {/* ALERTES ET ACTUALITÉS COLLECTÉES */}
        <section className="space-y-5">
          <div className="flex items-center gap-2">
            <Activity className="w-5 h-5 text-cyan-400" />
            <h2 className="text-lg font-bold text-white">
              Alertes et actualités collectées
            </h2>
          </div>

          {/* Légende des niveaux de gravité */}
          <div className="bg-[#0f1420] border border-amber-500/30 rounded-xl p-4 space-y-3">
            <p className="text-xs font-bold text-amber-400">
              Comprendre les niveaux de gravité
            </p>
            <div className="flex flex-wrap gap-2.5">
              {GRAVITES.map((g) => (
                <div
                  key={g.id}
                  className="flex items-center gap-2 bg-[#090d16] border border-slate-800 rounded-lg px-3 py-2"
                >
                  <span className={`w-2.5 h-2.5 rounded-full ${g.dot}`} />
                  <div>
                    <p className="text-xs font-semibold text-white">{g.id}</p>
                    <p className="text-[10px] text-slate-400">{g.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Filtres par gravité */}
          <div className="space-y-2">
            <p className="text-xs text-slate-400">Filtrer par niveau de gravité</p>
            <div className="flex flex-wrap gap-2">
              {["Toutes", "Critique", "Haute", "Moyenne", "Faible", "Information"].map(
                (level) => {
                  const active = selectedSeverity === level;
                  const label =
                    level === "Toutes" ? "Toutes les gravités" : level;
                  return (
                    <button
                      key={level}
                      onClick={() => {
                        setSelectedSeverity(level);
                        setVisibleCount(20);
                      }}
                      className={`px-3.5 py-1.5 rounded-lg border text-xs font-medium transition ${
                        active
                          ? "bg-amber-400/10 border-amber-400 text-amber-400"
                          : "bg-[#0f1420] border-slate-800 text-slate-300 hover:border-slate-700"
                      }`}
                    >
                      {label}{" "}
                      <span className="text-slate-400">
                        ({severityCounts[level] ?? 0})
                      </span>
                    </button>
                  );
                }
              )}
            </div>
          </div>

          {/* Cartes d'alertes */}
          <div className="space-y-3">
            {filteredAlerts.length === 0 ? (
              <div className="bg-[#0f1420] border border-slate-800 rounded-xl p-8 text-center text-sm text-slate-400">
                Aucune alerte trouvée pour ces critères.
              </div>
            ) : (
              filteredAlerts.slice(0, visibleCount).map((alert) => {
                const g =
                  GRAVITES.find((item) => item.id === alert.gravite) ||
                  GRAVITES[4];
                return (
                  <article
                    key={alert.id}
                    className="bg-[#0f1420] border border-slate-800 hover:border-slate-700 rounded-xl p-5 space-y-2.5 transition"
                  >
                    <div className="flex flex-wrap items-center gap-2.5 text-xs">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md border font-bold uppercase ${g.badge}`}
                      >
                        <AlertTriangle className="w-3 h-3" />
                        {alert.gravite}
                      </span>
                      <span className="text-slate-400">
                        {formatDateFr(alert.date)}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                        {alert.source}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-400">
                        {alert.domaine}
                      </span>
                    </div>

                    <h3 className="text-base font-bold text-white">
                      <a
                        href={alert.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:text-cyan-400 inline-flex items-center gap-1.5"
                      >
                        {alert.titre}
                        <ExternalLink className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      </a>
                    </h3>

                    <p className="text-xs md:text-sm text-slate-400 leading-relaxed">
                      {alert.resume}
                    </p>
                  </article>
                );
              })
            )}
          </div>

          {visibleCount < filteredAlerts.length && (
            <div className="text-center pt-2">
              <button
                onClick={() => setVisibleCount((prev) => prev + 20)}
                className="px-5 py-2.5 rounded-lg bg-[#0f1420] border border-slate-700 hover:border-cyan-500 text-xs font-semibold text-slate-200"
              >
                Afficher plus d&apos;alertes ({filteredAlerts.length - visibleCount}{" "}
                restantes)
              </button>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
