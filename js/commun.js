// =====================================================================
// OUTILS COMMUNS à tous les fichiers de l'appli : raccourcis, écrans, journal,
// mémoire de l'appareil, appareil de lecture choisi.
// =====================================================================

import * as spotify from "./spotify.js?v=12";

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
