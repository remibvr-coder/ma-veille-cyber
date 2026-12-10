"use client";

import React, { useState, useMemo } from "react";
import { jsPDF } from "jspdf";
import {
  Radar,
  Cpu,
  Flame,
  TrendingUp,
  Search,
  Sparkles,
  Download,
  Copy,
  Check,
  ExternalLink,
  Layers,
  Clock,
  ArrowUpRight,
  LayoutGrid,
  List,
  Loader2,
  ShieldAlert,
  Filter,
} from "lucide-react";
import alertsRaw from "../data/alerts.json";

interface AlertItem {
  id: string;
  titre: string;
  resume: string;
  url: string;
  source: string;
  date: string;
  categorie: string;
  domaine: string;
  gravite: string;
}

const alerts = alertsRaw as AlertItem[];

const AXES = [
  {
    id: "Infrastructure",
    label: "Sécurité Infrastructure",
    shortDesc: "Serveurs, réseaux, systèmes & cloud",
    icon: Cpu,
  },
  {
    id: "Attaques",
    label: "Typologie des Attaques",
    shortDesc: "Campagnes, ransomwares & vecteurs",
    icon: Flame,
  },
  {
    id: "Évolution cyber",
    label: "Évolution & Tendances",
    shortDesc: "IA, doctrine, droit & géopolitique",
    icon: TrendingUp,
  },
];

const DOMAINES = [
  "Serveurs et systèmes",
  "Réseaux et pare-feu",
  "Cloud et Active Directory",
  "Bonnes pratiques de sécurité",
];

const SEVERITY_STYLES: Record<
  string,
  { pill: string; bar: string; dot: string }
> = {
  Critique: {
    pill: "bg-rose-50 text-rose-700 border-rose-200",
    bar: "bg-rose-600",
    dot: "bg-rose-600",
  },
  Haute: {
    pill: "bg-amber-50 text-amber-800 border-amber-200",
    bar: "bg-amber-500",
    dot: "bg-amber-500",
  },
  Moyenne: {
    pill: "bg-sky-50 text-sky-700 border-sky-200",
    bar: "bg-sky-500",
    dot: "bg-sky-500",
  },
  Faible: {
    pill: "bg-zinc-100 text-zinc-700 border-zinc-200",
    bar: "bg-zinc-400",
    dot: "bg-zinc-400",
  },
  Information: {
    pill: "bg-emerald-50 text-emerald-700 border-emerald-200",
    bar: "bg-emerald-500",
    dot: "bg-emerald-500",
  },
};

function formatDateFr(dateStr: string) {
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export default function ObservatoireVeillePage() {
  const [activeAxe, setActiveAxe] = useState<string>("Infrastructure");
  const [selectedDomain, setSelectedDomain] = useState<string>("Tous");
  const [selectedSeverity, setSelectedSeverity] = useState<string>("Toutes");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const [visibleCount, setVisibleCount] = useState<number>(18);

  // Synthèse IA
  const [days, setDays] = useState<number>(7);
  const [loadingSynthese, setLoadingSynthese] = useState<boolean>(false);
  const [syntheseText, setSyntheseText] = useState<string>("");
  const [copied, setCopied] = useState<boolean>(false);

  // Statistiques globales
  const stats = useMemo(() => {
    const total = alerts.length;
    const bySeverity: Record<string, number> = {
      Critique: 0,
      Haute: 0,
      Moyenne: 0,
      Faible: 0,
      Information: 0,
    };
    const byAxe: Record<string, number> = {
      Infrastructure: 0,
      Attaques: 0,
      "Évolution cyber": 0,
    };
    const sourcesSet = new Set<string>();

    for (const item of alerts) {
      if (bySeverity[item.gravite] !== undefined) bySeverity[item.gravite]++;
      if (byAxe[item.categorie] !== undefined) byAxe[item.categorie]++;
      if (item.source) sourcesSet.add(item.source);
    }

    return {
      total,
      bySeverity,
      byAxe,
      sources: Array.from(sourcesSet),
    };
  }, []);

  // Alerte prioritaire à la une (la plus récente Critique ou Haute)
  const featuredAlert = useMemo(() => {
    return (
      alerts.find((a) => a.gravite === "Critique") ||
      alerts.find((a) => a.gravite === "Haute") ||
      alerts[0] ||
      null
    );
  }, []);

  // Filtrage par axe, domaine et recherche
  const axeFilteredAlerts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return alerts.filter((a) => {
      const matchAxe = a.categorie === activeAxe;
      const matchDom =
        activeAxe !== "Infrastructure" ||
        selectedDomain === "Tous" ||
        a.domaine === selectedDomain;
      const matchQuery =
        !q ||
        a.titre.toLowerCase().includes(q) ||
        a.resume.toLowerCase().includes(q) ||
        a.source.toLowerCase().includes(q);
      return matchAxe && matchDom && matchQuery;
    });
  }, [activeAxe, selectedDomain, searchQuery]);

  // Compteurs de gravité dans l'onglet actif
  const severityCounts = useMemo(() => {
    const counts: Record<string, number> = {
      Toutes: axeFilteredAlerts.length,
      Critique: 0,
      Haute: 0,
      Moyenne: 0,
      Faible: 0,
      Information: 0,
    };
    for (const a of axeFilteredAlerts) {
      if (counts[a.gravite] !== undefined) counts[a.gravite]++;
    }
    return counts;
  }, [axeFilteredAlerts]);

  // Liste finale affichée
  const displayedAlerts = useMemo(() => {
    if (selectedSeverity === "Toutes") return axeFilteredAlerts;
    return axeFilteredAlerts.filter((a) => a.gravite === selectedSeverity);
  }, [axeFilteredAlerts, selectedSeverity]);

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
      setSyntheseText(data.synthese || "Aucune synthèse générée.");
    } catch {
      setSyntheseText("Erreur lors de la génération de la synthèse.");
    } finally {
      setLoadingSynthese(false);
    }
  }

  function handleCopy() {
    navigator.clipboard.writeText(syntheseText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function handleDownloadPdf() {
    const doc = new jsPDF({ unit: "mm", format: "a4" });
    doc.setFont("helvetica", "bold");
    doc.setFontSize(15);
    doc.text("Observatoire Cyber - Synthese de veille", 15, 20);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.text(`Periode : ${days} derniers jours | Genere le ${new Date().toLocaleDateString("fr-FR")}`, 15, 27);
    doc.line(15, 31, 195, 31);
    const clean = syntheseText
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/œ/g, "oe")
      .replace(/Œ/g, "OE")
      .replace(/[^\x00-\xFF]/g, "");
    doc.setFontSize(10.5);
    const lines = doc.splitTextToSize(clean, 180);
    let y = 39;
    for (const line of lines) {
      if (y > 280) { doc.addPage(); y = 20; }
      doc.text(line, 15, y);
      y += 5.5;
    }
    doc.save(`synthese-veille-${days}j.pdf`);
  }

  return (
    <div className="min-h-screen bg-[#F4F5F7] text-zinc-900 font-sans">
      {/* BARRE SUPÉRIEURE FIXE */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-zinc-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-emerald-600 text-white flex items-center justify-center shadow-sm">
              <Radar className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold text-zinc-950 tracking-tight text-base block leading-none">
                Observatoire Cyber
              </span>
              <span className="text-[11px] text-zinc-500 font-medium">
                Veille Infrastructures & Menaces
              </span>
            </div>
          </div>

          {/* Recherche intégrée */}
          <div className="relative flex-1 max-w-md hidden sm:block">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filtrer par CVE, produit, éditeur..."
              className="w-full bg-zinc-100 focus:bg-white border border-transparent focus:border-emerald-500 rounded-lg pl-9 pr-3 py-1.5 text-sm text-zinc-900 placeholder:text-zinc-500 outline-none transition"
            />
          </div>

          <div className="flex items-center gap-2 text-xs font-semibold bg-zinc-100 text-zinc-700 px-3 py-1.5 rounded-full">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            {stats.total} alertes indexées
          </div>
        </div>

        {/* NAVIGATION PAR ONGLETS (3 AXES) */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex gap-1 overflow-x-auto border-t border-zinc-100">
          {AXES.map((axe) => {
            const Icon = axe.icon;
            const active = activeAxe === axe.id;
            const count = stats.byAxe[axe.id] || 0;
            return (
              <button
                key={axe.id}
                onClick={() => {
                  setActiveAxe(axe.id);
                  setSelectedDomain("Tous");
                  setSelectedSeverity("Toutes");
                  setVisibleCount(18);
                }}
                className={`flex items-center gap-2 px-4 py-3 text-sm font-semibold border-b-2 whitespace-nowrap transition ${
                  active
                    ? "border-emerald-600 text-emerald-700"
                    : "border-transparent text-zinc-500 hover:text-zinc-900"
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{axe.label}</span>
                <span
                  className={`text-xs px-2 py-0.5 rounded-full ${
                    active
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-zinc-100 text-zinc-600"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </header>

      {/* CONTENU PRINCIPAL EN 2 COLONNES */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Recherche mobile */}
        <div className="mb-6 sm:hidden relative">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filtrer par CVE, produit, éditeur..."
            className="w-full bg-white border border-zinc-200 rounded-lg pl-9 pr-3 py-2 text-sm outline-none"
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* COLONNE GAUCHE : FLUX DE VEILLE (8 colonnes) */}
          <div className="lg:col-span-8 space-y-6">
            {/* BANDEAU ALERTE PRIORITAIRE À LA UNE */}
            {featuredAlert && (
              <section className="bg-zinc-900 text-white rounded-2xl p-6 shadow-sm relative overflow-hidden">
                <div className="flex flex-wrap items-center gap-2 text-xs mb-3">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/30 font-semibold">
                    <ShieldAlert className="w-3.5 h-3.5" />
                    Point de vigilance prioritaire • {featuredAlert.gravite}
                  </span>
                  <span className="text-zinc-400">
                    {featuredAlert.source} • {formatDateFr(featuredAlert.date)}
                  </span>
                </div>
                <h2 className="text-lg sm:text-xl font-bold leading-snug mb-2">
                  {featuredAlert.titre}
                </h2>
                <p className="text-sm text-zinc-300 line-clamp-2 mb-4">
                  {featuredAlert.resume}
                </p>
                <a
                  href={featuredAlert.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400 hover:text-emerald-300"
                >
                  Consulter le bulletin complet
                  <ArrowUpRight className="w-4 h-4" />
                </a>
              </section>
            )}

            {/* BARRE D'OUTILS ET FILTRES */}
            <section className="bg-white border border-zinc-200 rounded-2xl p-4 space-y-4 shadow-xs">
              {/* Filtres sous-domaines (si onglet Infrastructure) */}
              {activeAxe === "Infrastructure" && (
                <div className="flex flex-wrap items-center gap-2 pb-3 border-b border-zinc-100">
                  <span className="text-xs font-semibold text-zinc-500 flex items-center gap-1 mr-1">
                    <Layers className="w-3.5 h-3.5" /> Périmètre :
                  </span>
                  {["Tous", ...DOMAINES].map((dom) => (
                    <button
                      key={dom}
                      onClick={() => setSelectedDomain(dom)}
                      className={`px-3 py-1 rounded-lg text-xs font-medium transition ${
                        selectedDomain === dom
                          ? "bg-zinc-900 text-white"
                          : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200/70"
                      }`}
                    >
                      {dom}
                    </button>
                  ))}
                </div>
              )}

              {/* Filtres de criticité + sélecteur de vue */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-semibold text-zinc-500 flex items-center gap-1 mr-1">
                    <Filter className="w-3.5 h-3.5" /> Criticité :
                  </span>
                  {[
                    "Toutes",
                    "Critique",
                    "Haute",
                    "Moyenne",
                    "Faible",
                    "Information",
                  ].map((sev) => {
                    const active = selectedSeverity === sev;
                    return (
                      <button
                        key={sev}
                        onClick={() => {
                          setSelectedSeverity(sev);
                          setVisibleCount(18);
                        }}
                        className={`px-2.5 py-1 rounded-md text-xs font-semibold border transition ${
                          active
                            ? "bg-emerald-600 text-white border-emerald-600"
                            : "bg-white text-zinc-600 border-zinc-200 hover:border-zinc-300"
                        }`}
                      >
                        {sev} ({severityCounts[sev] ?? 0})
                      </button>
                    );
                  })}
                </div>

                {/* Boutons Liste / Grille */}
                <div className="flex items-center bg-zinc-100 p-1 rounded-lg">
                  <button
                    onClick={() => setViewMode("list")}
                    title="Vue liste"
                    className={`p-1.5 rounded-md transition ${
                      viewMode === "list"
                        ? "bg-white text-zinc-900 shadow-xs"
                        : "text-zinc-500 hover:text-zinc-800"
                    }`}
                  >
                    <List className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setViewMode("grid")}
                    title="Vue grille"
                    className={`p-1.5 rounded-md transition ${
                      viewMode === "grid"
                        ? "bg-white text-zinc-900 shadow-xs"
                        : "text-zinc-500 hover:text-zinc-800"
                    }`}
                  >
                    <LayoutGrid className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </section>

            {/* FLUX D'ARTICLES / ALERTES */}
            {displayedAlerts.length === 0 ? (
              <div className="bg-white border border-zinc-200 rounded-2xl p-10 text-center text-sm text-zinc-500">
                Aucune alerte ne correspond aux filtres sélectionnés.
              </div>
            ) : (
              <div
                className={
                  viewMode === "grid"
                    ? "grid grid-cols-1 md:grid-cols-2 gap-4"
                    : "space-y-3"
                }
              >
                {displayedAlerts.slice(0, visibleCount).map((item) => {
                  const style =
                    SEVERITY_STYLES[item.gravite] ||
                    SEVERITY_STYLES.Information;
                  return (
                    <article
                      key={item.id}
                      className="bg-white border border-zinc-200 hover:border-emerald-400 rounded-xl p-5 transition flex flex-col justify-between shadow-2xs"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2.5">
                          <span
                            className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${style.pill}`}
                          >
                            {item.gravite}
                          </span>
                          <span className="text-xs text-zinc-400 flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {formatDateFr(item.date)}
                          </span>
                        </div>

                        <h3 className="font-bold text-zinc-950 text-base leading-snug mb-2">
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="hover:text-emerald-700 transition inline-flex items-start gap-1"
                          >
                            <span>{item.titre}</span>
                            <ExternalLink className="w-3.5 h-3.5 text-zinc-400 shrink-0 mt-1" />
                          </a>
                        </h3>

                        <p className="text-xs text-zinc-600 leading-relaxed mb-4">
                          {item.resume}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-zinc-100 flex items-center justify-between text-[11px] font-medium text-zinc-500">
                        <span>{item.domaine}</span>
                        <span className="px-2 py-0.5 rounded bg-zinc-100 text-zinc-700">
                          {item.source}
                        </span>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            {visibleCount < displayedAlerts.length && (
              <div className="text-center pt-2">
                <button
                  onClick={() => setVisibleCount((prev) => prev + 18)}
                  className="px-5 py-2.5 rounded-xl bg-white border border-zinc-300 hover:border-zinc-900 text-xs font-semibold text-zinc-800 transition"
                >
                  Charger davantage d&apos;alertes (
                  {displayedAlerts.length - visibleCount} restantes)
                </button>
              </div>
            )}
          </div>

          {/* COLONNE DROITE : OUTILS D'ANALYSE & SYNTHÈSE (4 colonnes) */}
          <aside className="lg:col-span-4 space-y-6 lg:sticky lg:top-32">
            {/* BLOC SYNTHÈSE IA */}
            <section className="bg-white border border-zinc-200 rounded-2xl p-5 shadow-xs space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-indigo-50 text-indigo-600">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="font-bold text-sm text-zinc-950">
                    Briefing & Synthèse IA
                  </h2>
                  <p className="text-xs text-zinc-500">
                    Extraction automatique des faits majeurs
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {[7, 14, 30].map((d) => (
                  <button
                    key={d}
                    onClick={() => setDays(d)}
                    className={`py-2 rounded-lg text-xs font-semibold border transition ${
                      days === d
                        ? "bg-indigo-600 text-white border-indigo-600"
                        : "bg-zinc-50 text-zinc-600 border-zinc-200 hover:bg-zinc-100"
                    }`}
                  >
                    {d} jours
                  </button>
                ))}
              </div>

              <button
                onClick={handleGenerateSynthese}
                disabled={loadingSynthese}
                className="w-full py-2.5 px-4 rounded-xl bg-zinc-900 hover:bg-zinc-800 disabled:opacity-50 text-white font-semibold text-xs flex items-center justify-center gap-2 transition"
              >
                {loadingSynthese ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Analyse en cours...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-emerald-400" />
                    Générer le rapport ({days}j)
                  </>
                )}
              </button>

              {syntheseText && (
                <div className="bg-zinc-50 border border-zinc-200 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between border-b border-zinc-200 pb-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600">
                      Rapport {days} jours
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={handleCopy}
                        className="text-xs text-zinc-600 hover:text-zinc-950 flex items-center gap-1"
                        title="Copier le texte"
                      >
                        {copied ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        onClick={handleDownloadPdf}
                        className="text-xs text-zinc-600 hover:text-zinc-950 flex items-center gap-1"
                        title="Télécharger en PDF"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="text-xs text-zinc-700 whitespace-pre-wrap leading-relaxed max-h-80 overflow-y-auto pr-1">
                    {syntheseText}
                  </div>
                </div>
              )}
            </section>

            {/* BLOC RÉPARTITION PAR CRITICITÉ */}
            <section className="bg-white border border-zinc-200 rounded-2xl p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-bold text-sm text-zinc-950">
                  Indice de criticité global
                </h2>
                <span className="text-xs font-semibold text-zinc-400">
                  {stats.total} total
                </span>
              </div>

              {/* Barre empilée unique */}
              <div className="w-full h-3 bg-zinc-100 rounded-full overflow-hidden flex">
                {["Critique", "Haute", "Moyenne", "Faible", "Information"].map(
                  (sev) => {
                    const count = stats.bySeverity[sev] || 0;
                    const pct =
                      stats.total > 0 ? (count / stats.total) * 100 : 0;
                    if (pct === 0) return null;
                    return (
                      <div
                        key={sev}
                        style={{ width: `${pct}%` }}
                        className={SEVERITY_STYLES[sev].bar}
                        title={`${sev} : ${count}`}
                      />
                    );
                  }
                )}
              </div>

              <div className="space-y-2 pt-1">
                {["Critique", "Haute", "Moyenne", "Faible", "Information"].map(
                  (sev) => {
                    const count = stats.bySeverity[sev] || 0;
                    const pct =
                      stats.total > 0
                        ? Math.round((count / stats.total) * 100)
                        : 0;
                    return (
                      <div
                        key={sev}
                        className="flex items-center justify-between text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-2.5 h-2.5 rounded-full ${SEVERITY_STYLES[sev].dot}`}
                          />
                          <span className="text-zinc-700 font-medium">
                            {sev}
                          </span>
                        </div>
                        <span className="text-zinc-500 font-semibold">
                          {count}{" "}
                          <span className="text-zinc-400 font-normal">
                            ({pct}%)
                          </span>
                        </span>
                      </div>
                    );
                  }
                )}
              </div>
            </section>

            {/* BLOC SOURCES ACTIVES */}
            <section className="bg-white border border-zinc-200 rounded-2xl p-5 shadow-xs space-y-3">
              <h2 className="font-bold text-sm text-zinc-950">
                Sources surveillées
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {stats.sources.map((src) => (
                  <span
                    key={src}
                    className="text-xs px-2.5 py-1 rounded-md bg-zinc-100 text-zinc-700 font-medium"
                  >
                    {src}
                  </span>
                ))}
              </div>
            </section>
          </aside>
        </div>
      </main>
    </div>
  );
}
