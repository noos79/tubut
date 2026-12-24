// =====================================================================
// OUTILS COMMUNS à tous les fichiers de l'appli : raccourcis, écrans, journal,
// mémoire de l'appareil, appareil de lecture choisi.
// =====================================================================

import * as spotify from "./spotify.js?v=14";

export const $ = (id) => document.getElementById(id);

// ===== Écrans : un seul visible à la fois =====

const TITRES = {
  preparation: "TubuT · préparation",
  themes: "TubuT · thèmes",
  joueurs: "TubuT · joueurs",
  jeu: "TubuT · jeu",
  entrainement: "TubuT · entraînement",
  buzzer: "TubuT · buzzer",
};

export function montrerPage(page) {
  $("ecranPreparation").hidden = page !== "preparation";
  $("ecranThemes").hidden = page !== "themes";
  $("ecranJoueurs").hidden = page !== "joueurs";
  $("ecranJeu").hidden = page !== "jeu" && page !== "entrainement";   // ils partagent cet écran
  $("ecranBuzzer").hidden = page !== "buzzer";   // plateau du mode buzzer : tout l'écran
  $("titrePage").textContent = TITRES[page];
  window.scrollTo(0, 0);
}

// Vues de l'écran de jeu : une seule visible à la fois
export function montrerVue(vue) {
  $("vueEcoute").hidden = vue !== "ecoute";
  $("vueCorrection").hidden = vue !== "correction";
  $("vueFin").hidden = vue !== "fin";
  $("vueEntrainement").hidden = vue !== "entrainement";
}

// ===== Journal =====

export function noter(texte) {
  const heure = new Date().toLocaleTimeString("fr-BE");
  $("journal").textContent = `${heure}  ${texte}\n` + $("journal").textContent;
}
spotify.surAppel(noter);

// Exécute une action ; en cas d'erreur, l'écrit dans le journal et l'affiche
export async function essayer(action) {
  try {
    await action();
  } catch (erreur) {
    noter(`⚠ ${erreur.message}${erreur.raison ? ` (${erreur.raison})` : ""}`);
    alert(expliquer(erreur));
  }
}

// Message compréhensible pour les erreurs les plus probables
export function expliquer(erreur) {
  if (erreur.raison === "NO_ACTIVE_DEVICE" || erreur.statut === 404) {
    return "Aucun appareil actif : ouvrir Spotify sur la tablette, puis « actualiser ».";
  }
  if (erreur.raison === "PREMIUM_REQUIRED") return "Spotify exige un compte Premium pour piloter la lecture.";
  if (erreur.statut === 403) return `Accès refusé par Spotify.\n\n${erreur.message}`;
  return erreur.message;
}

// ===== Appareil de lecture =====

// Appareil choisi dans la préparation (sinon : l'appareil actif de Spotify)
export function appareilChoisi() {
  return $("listeAppareils").value || undefined;
}

// ===== Mémoire de l'appareil =====

export function lireMemoire(cle, valeurParDefaut) {
  try {
    return JSON.parse(localStorage.getItem(cle)) ?? valeurParDefaut;
  } catch {
    return valeurParDefaut;
  }
}

export function ecrireMemoire(cle, valeur) {
  localStorage.setItem(cle, JSON.stringify(valeur));
}

// ===== Partie en cours, gardée sur l'appareil (§8) =====
// Écrite à chaque morceau, manche ou point, pour pouvoir reprendre si la page se recharge.
// tubut.partie = { mode: "papier" | "buzzer", partie (objet de papier.js ou buzzer.js), le (date) }
// Effacée quand la partie se termine ou est abandonnée.

const CLE_PARTIE = "tubut.partie";

export function sauverPartie(mode, partie) {
  try {
    ecrireMemoire(CLE_PARTIE, { mode, partie, le: new Date().toISOString() });
  } catch (erreur) {
    // Mémoire de l'appareil pleine (paquet énorme) : la partie continue, sans sauvegarde
    noter(`⚠ partie non sauvegardée (${erreur.message})`);
  }
}

export function lirePartieSauvee() {
  return lireMemoire(CLE_PARTIE, null);
}

export function effacerPartieSauvee() {
  localStorage.removeItem(CLE_PARTIE);
}

// ===== Morceaux joués (fin de partie, §3.6) =====

// Adresse du morceau sur le site de Spotify (qui ouvre l'application Spotify sur la tablette) :
// « spotify:track:ID » → « https://open.spotify.com/track/ID »
function adresseSpotify(uri) {
  const [, type, id] = uri.split(":");
  return `https://open.spotify.com/${type}/${id}`;
}

// Liste des morceaux joués, une ligne par morceau : repère (« 1 · 3 », « manche 4 »), titre,
// artistes, lien vers Spotify, et un complément éventuel (ex. pastille du gagnant en buzzer).
// lignes = [ { repere, morceau, complement (élément ou null) } ]
export function dessinerMorceauxJoues(lignes) {
  const table = $("morceauxJoues");
  table.innerHTML = "";
  for (const { repere, morceau, complement } of lignes) {
    const ligne = table.insertRow();
    const texte = element("td");
    texte.append(element("div", morceau.titre, "titreJoue"), element("div", morceau.artistes));
    const lien = element("a", "spotify", "action");
    lien.href = adresseSpotify(morceau.uri);
    lien.target = "_blank";
    lien.rel = "noopener";
    const cellLien = element("td");
    cellLien.append(lien);
    const cellComplement = element("td");
    if (complement) cellComplement.append(complement);
    ligne.append(element("td", repere, "repere"), texte, cellComplement, cellLien);
  }
}

// Identifiant unique d'un thème ou d'un joueur (l'heure en base 36, plus un peu de hasard)
export function nouvelId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

// Petit outil : crée un élément avec son texte et sa classe
export function element(balise, texte = "", classe = "") {
  const el = document.createElement(balise);
  el.textContent = texte;
  if (classe) el.className = classe;
  return el;
}

// Petit outil : bouton de la charte
export function bouton(texte, action, classe = "bouton") {
  const b = element("button", texte, classe);
  b.addEventListener("click", action);
  return b;
}
