import html
import json
import os
import re
from datetime import datetime
import feedparser

# Liste des flux RSS à surveiller (tu peux en ajouter d'autres ici)
FLUX_SOURCES = [
    {"nom": "CERT-FR", "url": "https://www.cert.ssi.gouv.fr/feed/"},
    {"nom": "BleepingComputer", "url": "https://www.bleepingcomputer.com/feed/"},
    {"nom": "IT-Connect", "url": "https://www.it-connect.fr/feed/"},
    {"nom": "Le Monde Informatique", "url": "https://www.lemondeinformatique.fr/flux-rss/thematique/securite/rss.xml"},
]

DATA_FILE = "data/alerts.json"

def nettoyer_texte(texte_brut: str) -> str:
    """Supprime les balises HTML et décode les caractères spéciaux."""
    sans_html = re.sub(r"<[^>]+>", " ", html.unescape(texte_brut or ""))
    return re.sub(r"\s+", " ", sans_html).strip()

def extraire_date_iso(entry) -> str:
    """Convertit la date RSS au format ISO-8601 pour faciliter le tri et les filtres."""
    if getattr(entry, "published_parsed", None):
        return datetime(*entry.published_parsed[:6]).isoformat()
    if getattr(entry, "updated_parsed", None):
        return datetime(*entry.updated_parsed[:6]).isoformat()
    return datetime.now().isoformat()

def classifier_alerte(titre: str, resume: str, source: str):
    """Déduit l'axe de veille, le sous-domaine et le niveau de gravité."""
    texte = f"{titre} {resume}".lower()

    # 1. Axe principal (3 catégories)
    if any(k in texte for k in [
        "ransomware", "rançongiciel", "phishing", "hameçonnage", "ddos",
        "campagne", "botnet", "espion", "wiper", "piratage", "fuite de données"
    ]):
        categorie = "Attaques"
    elif any(k in texte for k in [
        "ia ", "intelligence artificielle", "gpt", "llm", "réglementation",
        "anssi", "cjue", "loi", "directive", "nis2", "tendance", "géopolitique"
    ]):
        categorie = "Évolution cyber"
    else:
        categorie = "Infrastructure"

    # 2. Sous-domaine surveillé (4 domaines)
    if any(k in texte for k in [
        "pare-feu", "firewall", "vpn", "cisco", "fortinet", "sonicwall",
        "ivanti", "zyxel", "barracuda", "routeur", "commutateur", "réseau"
    ]):
        domaine = "Réseaux et pare-feu"
    elif any(k in texte for k in [
        "cloud", "azure", "aws", "active directory", "entra",
        "microsoft 365", "saml", "mfa", "authentification", "exchange", "outlook"
    ]):
        domaine = "Cloud et Active Directory"
    elif any(k in texte for k in [
        "recommandation", "guide", "bonnes pratiques", "durcissement", "hygiène"
    ]):
        domaine = "Bonnes pratiques de sécurité"
    else:
        domaine = "Serveurs et systèmes"

    # 3. Niveau de gravité (5 niveaux)
    if any(k in texte for k in [
        "alerte cert-fr", "critique", "critical", "zero-day", "0-day",
        "activement exploitée", "rce", "exécution de code à distance", "cvss 9", "cvss 10"
    ]):
        gravite = "Critique"
    elif any(k in texte for k in [
        "multiples vulnérabilités", "élévation de privilèges",
        "contournement", "high", "grave", "cve-202"
    ]):
        gravite = "Haute"
    elif any(k in texte for k in [
        "vulnérabilité", "déni de service", "correctif", "patch tuesday", "faille"
    ]):
        gravite = "Moyenne"
    elif any(k in texte for k in [
        "actualité", "cti", "ioc", "rapport", "étude", "conférence"
    ]):
        gravite = "Information"
    else:
        gravite = "Faible"

    return categorie, domaine, gravite

def main():
    os.makedirs("data", exist_ok=True)

    if os.path.exists(DATA_FILE):
        with open(DATA_FILE, "r", encoding="utf-8") as f:
            try:
                alertes_existantes = json.load(f)
            except json.JSONDecodeError:
                alertes_existantes = []
    else:
        alertes_existantes = []

    liens_connus = {a["url"] for a in alertes_existantes}
    nouvelles = []

    for src in FLUX_SOURCES:
        print(f"Lecture du flux : {src['nom']}...")
        flux = feedparser.parse(src["url"])
        for entry in flux.entries:
            lien = getattr(entry, "link", "")
            if not lien or lien in liens_connus:
                continue

            titre = nettoyer_texte(getattr(entry, "title", "Sans titre"))
            resume_complet = nettoyer_texte(getattr(entry, "summary", ""))
            resume = (resume_complet[:320] + "...") if len(resume_complet) > 320 else resume_complet
            date_iso = extraire_date_iso(entry)
            categorie, domaine, gravite = classifier_alerte(titre, resume_complet, src["nom"])

            nouvelles.append({
                "id": lien,
                "titre": titre,
                "resume": resume,
                "url": lien,
                "source": src["nom"],
                "date": date_iso,
                "categorie": categorie,
                "domaine": domaine,
                "gravite": gravite,
            })
            liens_connus.add(lien)

    toutes = nouvelles + alertes_existantes
    # Tri de la plus récente à la plus ancienne
    toutes.sort(key=lambda x: x.get("date", ""), reverse=True)

    with open(DATA_FILE, "w", encoding="utf-8") as f:
        json.dump(toutes, f, ensure_ascii=False, indent=2)

    print(f"Terminé : {len(nouvelles)} nouvelles alertes ajoutées (Total : {len(toutes)}).")

if __name__ == "__main__":
    main()
