// =====================================================================
// TubuT : point d'entrée de l'appli (étapes 1 à 4 du cahier des charges).
// Ici : passage d'un écran à l'autre, connexion à Spotify, appareil de lecture, bouton « jouer ».
// Le reste est rangé par sujet :
//   commun.js        outils partagés (écrans, journal, mémoire de l'appareil)
//   reglages.js      thèmes, joueurs, bloc « partie » de la préparation
//   papier.js        mode papier (écoute, correction, scores)
//   entrainement.js  entraînement
//   tirage.js        rassemblement des listes et tirage (sans Spotify)
//   spotify.js       tout ce qui parle à Spotify
// Attention : tous les imports portent le même « ?v=N » (sinon un fichier serait chargé deux fois).
// =====================================================================

import * as spotify from "./spotify.js?v=11";
import { $, montrerPage, noter, essayer } from "./commun.js?v=11";
import * as reglages from "./reglages.js?v=11";
import * as papier from "./papier.js?v=11";
import * as entrainement from "./entrainement.js?v=11";

// ===== Passage d'un écran à l'autre =====

// Retour à la préparation : met la série en pause si elle tourne (ex. changer d'appareil)
document.querySelectorAll(".retourPreparation").forEach((boutonRetour) => {
  boutonRetour.addEventListener("click", () => {
    papier.mettreEnPauseSiEcoute();
    reglages.afficherPreparation();
    $("revenirPartie").hidden = !papier.partieInachevee();
    montrerPage("preparation");
  });
});

$("revenirPartie").addEventListener("click", () => papier.revenirALaPartie());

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
  const choix = mode === "papier" ? reglages.verifierPapier() : null;
  if (mode === "papier" && !choix) return;
  // Une partie inachevée et une nouvelle se disputeraient la lecture Spotify : une seule à la fois
  if (papier.partieInachevee()) {
    if (!confirm("Une partie est en cours : l'abandonner ? Ses points seront perdus.")) return;
    papier.abandonnerPartie();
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
  const necessaires = choix.parametres.series * choix.parametres.parSerie;
  if (necessaires > morceaux.length) {
    alert(`Il faut ${necessaires} morceaux pour cette partie, les thèmes cochés n'en donnent que ${morceaux.length}.`);
    return;
  }
  papier.commencerPapier(choix, morceaux);
}));

// ===== Démarrage =====

reglages.afficherPreparation();
afficherConnexion();
await essayer(async () => {
  if (await spotify.terminerConnexion()) noter("connexion réussie");
});
afficherConnexion();
if (spotify.estConnecte()) await essayer(actualiserAppareils);
