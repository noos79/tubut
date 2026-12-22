// =====================================================================
// ENTRAÎNEMENT : morceau suivant, réponse cachée (carré « ? », traits) jusqu'à « révéler ».
// Pas de joueurs, pas de minuteur, pas de points.
// =====================================================================

import * as spotify from "./spotify.js?v=12";
import * as tirage from "./tirage.js?v=12";
import { $, montrerPage, montrerVue, essayer, appareilChoisi } from "./commun.js?v=12";

// ===== Entraînement (comme la page de test d'avant) =====
// Morceau suivant : la réponse précédente est cachée (carré « ? », un trait à la place du titre
// et des artistes) jusqu'à « révéler ». Pas de joueurs, pas de minuteur, pas de points.

let paquetEntrainement = null;
let morceauEntrainement = null;   // morceau tiré, retenu ici : on ne le redemande pas à Spotify
let numeroEntrainement = 0;

export function commencerEntrainement(morceaux) {
  paquetEntrainement = tirage.creerTirage(morceaux);
  morceauEntrainement = null;
  numeroEntrainement = 0;
  $("reponseEntrainement").hidden = true;
  $("reveler").disabled = true;
  $("morceauSuivant").disabled = false;
  $("compteur").textContent = `${morceaux.length} morceaux dans le paquet`;
  montrerVue("entrainement");
  montrerPage("entrainement");
}

function masquerReponseEntrainement() {
  $("pochetteEntrainement").hidden = true;
  $("mystereEntrainement").hidden = false;
  $("titreEntrainement").textContent = "";
  $("artistesEntrainement").textContent = "";
  $("titreEntrainement").classList.add("masque");
  $("artistesEntrainement").classList.add("masque");
  $("reponseEntrainement").hidden = false;
}

$("morceauSuivant").addEventListener("click", () => essayer(async () => {
  const morceau = tirage.tirer(paquetEntrainement);
  if (!morceau) {
    $("compteur").textContent = "Plus aucun morceau : tous ont été joués.";
    $("morceauSuivant").disabled = true;
    return;
  }
  masquerReponseEntrainement();
  $("reveler").disabled = true;   // tant que le nouveau morceau n'est pas lancé
  await spotify.lancerMorceau(morceau.uri, tirage.positionAuHasard(morceau.dureeMs), appareilChoisi());
  morceauEntrainement = morceau;
  numeroEntrainement++;
  $("reveler").disabled = false;
  $("compteur").textContent =
    `Morceau n° ${numeroEntrainement} · encore ${tirage.restants(paquetEntrainement)} dans le paquet`;
}));

$("reveler").addEventListener("click", () => {
  $("mystereEntrainement").hidden = true;
  $("titreEntrainement").classList.remove("masque");
  $("artistesEntrainement").classList.remove("masque");
  $("titreEntrainement").textContent = morceauEntrainement.titre;
  $("artistesEntrainement").textContent = morceauEntrainement.artistes;
  $("pochetteEntrainement").src = morceauEntrainement.pochette || "";
  $("pochetteEntrainement").hidden = !morceauEntrainement.pochette;
});

$("pauseEntrainement").addEventListener("click", () => essayer(() => spotify.mettreEnPause(appareilChoisi())));
$("reprendreEntrainement").addEventListener("click", () => essayer(() => spotify.reprendre(appareilChoisi())));
