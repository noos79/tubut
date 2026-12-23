// =====================================================================
// TubuT : point d'entrée de l'appli (étapes 1 à 6 du cahier des charges).
// Ici : passage d'un écran à l'autre, connexion à Spotify, appareil de lecture, bouton « jouer »,
// « rejouer », reprise d'une partie gardée sur l'appareil.
// Le reste est rangé par sujet :
//   commun.js        outils partagés (écrans, journal, mémoire de l'appareil)
//   reglages.js      thèmes, joueurs, bloc « partie » de la préparation
//   papier.js        mode papier (écoute, correction, scores)
//   buzzer.js        mode buzzer (plateau, buzzers, +1 / +2 / X)
//   minuteur.js      minuteur et écran allumé (papier et buzzer)
//   entrainement.js  entraînement
//   tirage.js        rassemblement des listes et tirage (sans Spotify)
//   spotify.js       tout ce qui parle à Spotify
// Attention : tous les imports portent le même « ?v=N » (sinon un fichier serait chargé deux fois).
// =====================================================================

import * as spotify from "./spotify.js?v=13";
import { $, montrerPage, noter, essayer, lirePartieSauvee, effacerPartieSauvee } from "./commun.js?v=13";
import * as reglages from "./reglages.js?v=13";
import * as papier from "./papier.js?v=13";
import * as buzzer from "./buzzer.js?v=13";
import * as entrainement from "./entrainement.js?v=13";

// Partie commencée et pas terminée (une seule à la fois) : le module de son mode, ou null
function partieEnCours() {
  return [papier, buzzer].find((mode) => mode.partieInachevee()) ?? null;
}

// Module du mode de la dernière partie lancée (terminée ou non), pour « rejouer »
let modeDerniere = null;

$("rejouer").addEventListener("click", () => modeDerniere?.rejouer());

// ===== Passage d'un écran à l'autre =====

// Retour à la préparation : met la série ou la manche en pause si elle tourne (ex. changer d'appareil)
document.querySelectorAll(".retourPreparation").forEach((boutonRetour) => {
  boutonRetour.addEventListener("click", () => {
    partieEnCours()?.mettreEnPauseSiEcoute();
    reglages.afficherPreparation();
    $("revenirPartie").hidden = !partieEnCours();
    montrerPage("preparation");
  });
});

$("revenirPartie").addEventListener("click", () => partieEnCours()?.revenirALaPartie());

$("allerThemes").addEventListener("click", () => {
  reglages.enregistrerParametres();
  reglages.dessinerThemes();
  montrerPage("themes");
});

$("allerJoueurs").addEventListener("click", () => {
  reglages.enregistrerParametres();
  reglages.dessinerJoueurs();
  montrerPage("joueurs");
});

// ===== Connexion =====

function afficherConnexion() {
  const connecte = spotify.estConnecte();
  $("etatConnexion").textContent = connecte
    ? "Connecté à Spotify."
    : `Pas connecté. Adresse de retour à inscrire chez Spotify : ${spotify.adresseRetour()}`;
  $("seConnecter").hidden = connecte;
  $("seDeconnecter").hidden = !connecte;
}

$("seConnecter").addEventListener("click", () => {
  if (spotify.ID_CLIENT === "A_REMPLIR") {
    alert("Remplir d'abord ID_CLIENT dans js/spotify.js (identifiant de l'application Spotify).");
    return;
  }
  spotify.seConnecter();
});

$("seDeconnecter").addEventListener("click", () => {
  spotify.seDeconnecter();
  afficherConnexion();
});

// ===== Appareils =====

async function actualiserAppareils() {
  const liste = await spotify.appareils();
  const choix = $("listeAppareils");
  choix.innerHTML = "";
  if (liste.length === 0) {
    choix.add(new Option("aucun appareil : ouvrir Spotify sur la tablette", ""));
    return;
  }
  for (const appareil of liste) {
    const texte = `${appareil.name} (${appareil.type})${appareil.is_active ? " · actif" : ""}`;
    // Option(texte, valeur, choisie par défaut, choisie maintenant)
    choix.add(new Option(texte, appareil.id, appareil.is_active, appareil.is_active));
  }
}

$("actualiserAppareils").addEventListener("click", () => essayer(actualiserAppareils));

// ===== « jouer » : lit les listes des thèmes cochés, puis lance le mode choisi =====

$("jouer").addEventListener("click", () => essayer(async () => {
  reglages.enregistrerParametres();
  const mode = reglages.modeChoisi();
  if (reglages.themesCoches().length === 0) {
    alert("Cocher au moins un thème.");
    return;
  }
  const verifier = { papier: reglages.verifierPapier, buzzer: reglages.verifierBuzzer }[mode];
  const choix = verifier ? verifier() : null;
  if (verifier && !choix) return;
  // Une partie inachevée et une nouvelle se disputeraient la lecture Spotify : une seule à la fois
  const enCours = partieEnCours();
  if (enCours) {
    if (!confirm("Une partie est en cours : l'abandonner ? Ses points seront perdus.")) return;
    enCours.abandonnerPartie();
  }
  if (!spotify.estConnecte()) {
    alert("Se connecter d'abord à Spotify.");
    return;
  }

  $("jouer").disabled = true;
  let morceaux;
  try {
    morceaux = await reglages.lireThemesCoches();
  } finally {
    $("jouer").disabled = false;
  }
  if (morceaux.length === 0) {
    alert("Aucun morceau jouable dans les thèmes cochés.");
    return;
  }

  if (mode === "entrainement") {
    entrainement.commencerEntrainement(morceaux);
    return;
  }
  const necessaires = mode === "papier"
    ? choix.parametres.series * choix.parametres.parSerie
    : choix.parametres.manches;
  if (necessaires > morceaux.length) {
    alert(`Il faut ${necessaires} morceaux pour cette partie, les thèmes cochés n'en donnent que ${morceaux.length}.`);
    return;
  }
  if (mode === "papier") {
    modeDerniere = papier;
    papier.commencerPapier(choix, morceaux);
  } else {
    modeDerniere = buzzer;
    buzzer.commencerBuzzer(choix, morceaux);
  }
}));

// ===== Partie gardée sur l'appareil (page rechargée en pleine partie, §8) =====
// Elle est remise en place, en pause ; la préparation propose « revenir à la partie »
// (le temps de vérifier la connexion et l'appareil).

function reprendrePartieSauvee() {
  const sauvee = lirePartieSauvee();
  if (!sauvee) return;
  const mode = { papier, buzzer }[sauvee.mode];
  try {
    mode.reprendrePartieSauvee(sauvee.partie);
  } catch (erreur) {
    // Sauvegarde illisible (ancienne version de l'appli, données abîmées) : on l'oublie
    noter(`⚠ partie sauvegardée illisible, effacée (${erreur.message})`);
    effacerPartieSauvee();
    return;
  }
  modeDerniere = mode;
  montrerPage("preparation");   // la reprise a pu afficher la vue du jeu en dessous
  $("revenirPartie").hidden = false;
  const heure = new Date(sauvee.le).toLocaleString("fr-BE", { dateStyle: "short", timeStyle: "short" });
  $("etatLecture").textContent = `Partie ${sauvee.mode} en cours (dernier enregistrement : ${heure}) : `
    + "« revenir à la partie », ou « jouer » pour l'abandonner et en commencer une autre.";
}

// ===== Démarrage =====

reglages.afficherPreparation();
reprendrePartieSauvee();
afficherConnexion();
await essayer(async () => {
  if (await spotify.terminerConnexion()) noter("connexion réussie");
});
afficherConnexion();
if (spotify.estConnecte()) await essayer(actualiserAppareils);
