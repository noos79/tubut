// =====================================================================
// MODE PAPIER (cahier des charges §4) : écoute d'une série avec minuteur et temps d'écriture,
// correction réponse par réponse, grille des points (0 / 1 / 2), scores et classement final.
// L'écran reste allumé pendant la partie (minuteur.js).
// =====================================================================

import * as spotify from "./spotify.js?v=14";
import * as tirage from "./tirage.js?v=14";
import {
  $, montrerPage, montrerVue, noter, essayer, expliquer, appareilChoisi, element,
  sauverPartie, effacerPartieSauvee, dessinerMorceauxJoues,
} from "./commun.js?v=14";
import { etiquetteJoueur } from "./reglages.js?v=14";
import { creerMinuteur, garderEcranAllume, libererEcran } from "./minuteur.js?v=14";

// Minuteur de l'écoute et du temps d'écriture (minuteur.js)
const minuteur = creerMinuteur("minuteur");

// ===== Partie en mode papier =====
// partie = {
//   joueurs: [{ nom, couleur }], parametres: { series, parSerie, ecoute, ecriture },
//   paquet (tirage.js), serie (0, 1…), rang (morceau dans la série : 0, 1…),
//   series: [ [ { morceau, positionMs, points: [0|1|2 par joueur] } par morceau ] par série ],
//   phase: "ecoute" | "ecriture" | "correction" | "fin",
//   lance (le morceau en cours a bien démarré chez Spotify), corrige (réponse affichée en correction)
// }

let partie = null;

// Garde la partie sur l'appareil (commun.js), à chaque morceau et à chaque point
function sauver() {
  sauverPartie("papier", partie);
}

export function commencerPapier(reglages, morceaux) {
  partie = {
    ...reglages,
    paquet: tirage.creerTirage(morceaux),
    serie: -1,
    series: [],
    phase: "ecoute",
  };
  garderEcranAllume();
  montrerPage("jeu");
  commencerSerie();
}

function serieEnCours() {
  return partie.series[partie.serie];
}

// ----- Écoute d'une série -----

function commencerSerie() {
  partie.serie++;
  partie.series.push([]);
  partie.rang = -1;
  morceauSuivant();
}

function morceauSuivant() {
  partie.rang++;
  const morceau = tirage.tirer(partie.paquet);
  serieEnCours().push({
    morceau,
    positionMs: tirage.positionAuHasard(morceau.dureeMs),
    points: partie.joueurs.map(() => 0),
  });
  partie.phase = "ecoute";
  partie.lance = false;
  sauver();
  afficherEcoute();
  lancerMorceauEcoute();
}

// Vue de l'écoute pour le morceau en cours, minuteur plein
function afficherEcoute() {
  montrerVue("ecoute");
  $("titreEcoute").textContent = `série ${partie.serie + 1} / ${partie.parametres.series}`;
  $("numeroMorceau").textContent = `${partie.rang + 1} / ${partie.parametres.parSerie}`;
  $("reecouter").disabled = false;
  $("minuteur").classList.remove("ecriture");
  $("minuteur").textContent = partie.parametres.ecoute;
}

// Lance le morceau en cours à sa position de départ, puis le minuteur.
// En cas d'échec : tout reste en pause, « reprendre » réessaiera.
async function lancerMorceauEcoute() {
  const { morceau, positionMs } = serieEnCours()[partie.rang];
  $("etatEcoute").textContent = "lancement…";
  try {
    await spotify.lancerMorceau(morceau.uri, positionMs, appareilChoisi());
  } catch (erreur) {
    noter(`⚠ ${erreur.message}`);
    $("etatEcoute").textContent = `Lecture impossible : ${expliquer(erreur)} Puis « reprendre ».`;
    minuteur.preparer(partie.parametres.ecoute, finEcoute);
    mettreEcouteEnPause(false);
    return;
  }
  partie.lance = true;
  $("etatEcoute").textContent = "écoute…";
  $("pauseEcoute").textContent = "pause";
  minuteur.demarrer(partie.parametres.ecoute, finEcoute);
}

// Fin de l'écoute : la musique s'arrête, il reste le temps d'écrire
function finEcoute() {
  partie.phase = "ecriture";
  essayer(() => spotify.mettreEnPause(appareilChoisi()));
  $("reecouter").disabled = true;   // le minuteur continue : réécouter n'a plus de sens ici
  $("etatEcoute").textContent = "écrivez !";
  $("minuteur").classList.add("ecriture");
  minuteur.demarrer(partie.parametres.ecriture, finEcriture);
}

function finEcriture() {
  if (partie.rang + 1 < partie.parametres.parSerie) morceauSuivant();
  else commencerCorrection();
}

// Pause : arrête le minuteur et, pendant l'écoute, la musique
function mettreEcouteEnPause(arreterMusique = true) {
  minuteur.arreter();
  if (arreterMusique && partie.phase === "ecoute" && partie.lance) {
    essayer(() => spotify.mettreEnPause(appareilChoisi()));
  }
  $("pauseEcoute").textContent = "reprendre";
  if (arreterMusique) $("etatEcoute").textContent = "pause";
}

$("pauseEcoute").addEventListener("click", () => {
  if (!minuteur.enPause) {
    mettreEcouteEnPause();
    return;
  }
  // Reprendre
  if (partie.phase === "ecoute" && !partie.lance) {   // le morceau n'avait pas pu démarrer
    lancerMorceauEcoute();
    return;
  }
  if (partie.phase === "ecoute") essayer(() => spotify.reprendre(appareilChoisi()));
  $("pauseEcoute").textContent = "pause";
  $("etatEcoute").textContent = partie.phase === "ecoute" ? "écoute…" : "écrivez !";
  minuteur.reprendre();
});

// Réécouter : même morceau, depuis sa position de départ ; le minuteur continue là où il en était
$("reecouter").addEventListener("click", () => essayer(async () => {
  const { morceau, positionMs } = serieEnCours()[partie.rang];
  await spotify.lancerMorceau(morceau.uri, positionMs, appareilChoisi());
  partie.lance = true;
  if (minuteur.enPause) {
    $("pauseEcoute").textContent = "pause";
    $("etatEcoute").textContent = "écoute…";
    minuteur.reprendre();
  }
}));

// ----- Correction de la série -----

function commencerCorrection() {
  partie.phase = "correction";
  partie.corrige = 0;
  sauver();
  afficherCorrection();
}

function afficherCorrection() {
  montrerVue("correction");
  $("titreCorrection").textContent = `correction · série ${partie.serie + 1} / ${partie.parametres.series}`;
  $("serieSuivante").textContent =
    partie.serie + 1 < partie.parametres.series ? "série suivante" : "terminer la partie";
  afficherReponse(partie.corrige);
  dessinerGrille();
  dessinerScores($("scores"));
}

function afficherReponse(rang) {
  partie.corrige = rang;
  const { morceau } = serieEnCours()[rang];
  const nombre = serieEnCours().length;
  $("numeroCorrection").textContent = `morceau ${rang + 1} / ${nombre}`;
  $("titreReponse").textContent = morceau.titre;
  $("artistesReponse").textContent = morceau.artistes;
  $("pochette").src = morceau.pochette || "";
  $("pochette").hidden = !morceau.pochette;
  $("reponsePrecedente").disabled = rang === 0;
  $("reponseSuivante").disabled = rang === nombre - 1;
  // Colonne de la réponse affichée mise en évidence dans la grille
  document.querySelectorAll("#grille [data-rang]").forEach((cellule) => {
    cellule.classList.toggle("actuelle", Number(cellule.dataset.rang) === rang);
  });
}

// Changer de réponse arrête l'extrait en cours (s'il y en a un)
let extraitEnCours = false;

function changerDeReponse(rang) {
  if (extraitEnCours) {
    essayer(() => spotify.mettreEnPause(appareilChoisi()));
    extraitEnCours = false;
  }
  afficherReponse(rang);
}

$("reponsePrecedente").addEventListener("click", () => changerDeReponse(partie.corrige - 1));
$("reponseSuivante").addEventListener("click", () => changerDeReponse(partie.corrige + 1));

$("ecouterExtrait").addEventListener("click", () => essayer(async () => {
  const { morceau, positionMs } = serieEnCours()[partie.corrige];
  await spotify.lancerMorceau(morceau.uri, positionMs, appareilChoisi());
  extraitEnCours = true;
}));

$("pauseExtrait").addEventListener("click", () => essayer(async () => {
  await spotify.mettreEnPause(appareilChoisi());
  extraitEnCours = false;
}));

function totalSerie(serie, indexJoueur) {
  return serie.reduce((somme, ligne) => somme + ligne.points[indexJoueur], 0);
}

function totalPartie(indexJoueur) {
  return partie.series.reduce((somme, serie) => somme + totalSerie(serie, indexJoueur), 0);
}

// Grille joueurs × morceaux de la série : une case par feuille et par morceau
function dessinerGrille() {
  const table = $("grille");
  table.innerHTML = "";
  const serie = serieEnCours();

  const entete = table.insertRow();
  entete.append(element("th"));
  serie.forEach((_, rang) => {
    const th = element("th");
    th.dataset.rang = rang;
    const bouton = element("button", rang + 1, "numeroColonne");
    bouton.addEventListener("click", () => changerDeReponse(rang));
    th.append(bouton);
    entete.append(th);
  });
  entete.append(element("th", "série"), element("th", "total"));

  partie.joueurs.forEach((joueur, j) => {
    const ligne = table.insertRow();
    const nom = element("th");
    nom.append(etiquetteJoueur(joueur));
    ligne.append(nom);
    serie.forEach((morceauJoue, rang) => {
      const td = element("td");
      td.dataset.rang = rang;
      const caseNote = element("button", morceauJoue.points[j], `case points${morceauJoue.points[j]}`);
      caseNote.addEventListener("click", () => {
        morceauJoue.points[j] = (morceauJoue.points[j] + 1) % 3;   // 0 → 1 → 2 → 0
        caseNote.textContent = morceauJoue.points[j];
        caseNote.className = `case points${morceauJoue.points[j]}`;
        totalS.textContent = totalSerie(serie, j);
        totalP.textContent = totalPartie(j);
        dessinerScores($("scores"));
        sauver();
      });
      td.append(caseNote);
      ligne.append(td);
    });
    const totalS = element("td", totalSerie(serie, j), "total");
    const totalP = element("td", totalPartie(j), "total");
    ligne.append(totalS, totalP);
  });
  afficherReponse(partie.corrige);   // remet la colonne en évidence
}

// Classement : rang, joueur, points de chaque série, total. Ex aequo = même rang.
function dessinerScores(table) {
  table.innerHTML = "";
  const entete = table.insertRow();
  entete.append(element("th", "rang"), element("th", "joueur"));
  partie.series.forEach((_, s) => entete.append(element("th", `s${s + 1}`)));
  entete.append(element("th", "total"));

  const lignes = partie.joueurs
    .map((joueur, j) => ({ joueur, j, total: totalPartie(j) }))
    .sort((a, b) => b.total - a.total);
  lignes.forEach((ligneScore, i) => {
    const rang = i > 0 && ligneScore.total === lignes[i - 1].total
      ? lignes[i - 1].rang : i + 1;
    ligneScore.rang = rang;
    const ligne = table.insertRow();
    const nom = element("td");
    nom.append(etiquetteJoueur(ligneScore.joueur));
    ligne.append(element("td", rang, "total"), nom);
    partie.series.forEach((serie) => ligne.append(element("td", totalSerie(serie, ligneScore.j))));
    ligne.append(element("td", ligneScore.total, "total"));
  });
}

// Série suivante (les points de la série corrigée ne sont plus modifiables), ou fin de partie
$("serieSuivante").addEventListener("click", () => {
  if (extraitEnCours) {
    essayer(() => spotify.mettreEnPause(appareilChoisi()));
    extraitEnCours = false;
  }
  if (partie.serie + 1 < partie.parametres.series) {
    if (!confirm("Lancer la série suivante ? Les points de cette série ne seront plus modifiables.")) return;
    commencerSerie();
    return;
  }
  if (!confirm("Terminer la partie ? Les points ne seront plus modifiables.")) return;
  terminerPartie();
});

// ----- Fin de partie (§3.6) : classement, morceaux joués, « rejouer » -----

function terminerPartie() {
  partie.phase = "fin";
  libererEcran();
  effacerPartieSauvee();   // une partie terminée n'a plus à être reprise
  montrerVue("fin");
  dessinerScores($("scoresFinaux"));
  // Morceaux joués : repère « série · n° »
  const lignes = [];
  partie.series.forEach((serie, s) => serie.forEach(({ morceau }, rang) => {
    lignes.push({ repere: `${s + 1} · ${rang + 1}`, morceau, complement: null });
  }));
  dessinerMorceauxJoues(lignes);
  const restants = tirage.restants(partie.paquet);
  $("infoRejouer").textContent = `« rejouer » : mêmes joueurs et réglages, avec les ${restants} morceaux pas encore joués.`;
}

// Nouvelle partie avec les morceaux restants du paquet, remélangés (décision du 23/12/2026 :
// aucun morceau ne revient dans la soirée, et pas besoin de relire les listes)
export function rejouer() {
  const necessaires = partie.parametres.series * partie.parametres.parSerie;
  const restants = partie.paquet.ordre.slice(partie.paquet.suivant);
  if (necessaires > restants.length) {
    alert(`Il ne reste que ${restants.length} morceaux pas encore joués, il en faut ${necessaires}. `
      + "Changer les réglages, ou « préparation » puis « jouer » pour reprendre tous les morceaux.");
    return;
  }
  commencerPapier({ joueurs: partie.joueurs, parametres: partie.parametres }, restants);
}

// ===== Ce que le reste de l'appli peut demander à la partie =====

// Une partie est commencée et pas terminée
export function partieInachevee() {
  return partie !== null && partie.phase !== "fin";
}

// Abandonne la partie en cours (avant d'en commencer une autre ou de s'entraîner)
export function abandonnerPartie() {
  minuteur.arreter();
  libererEcran();
  effacerPartieSauvee();
  partie = null;
}

// Reprend une partie gardée sur l'appareil (page rechargée), sans rien lancer : on la retrouve
// par « revenir à la partie ». Écoute ou écriture : le morceau en cours recommence du début de
// son extrait, minuteur plein, en pause (« reprendre » le lance). Correction : là où on en était.
export function reprendrePartieSauvee(sauvee) {
  partie = sauvee;
  garderEcranAllume();
  if (partie.phase === "correction") {
    afficherCorrection();
    return;
  }
  partie.phase = "ecoute";
  partie.lance = false;
  afficherEcoute();
  minuteur.preparer(partie.parametres.ecoute, finEcoute);
  $("pauseEcoute").textContent = "reprendre";
  $("etatEcoute").textContent = `Partie reprise : « reprendre » relance le morceau ${partie.rang + 1}.`;
}

// Met la série en pause si elle tourne (en quittant l'écran de jeu)
export function mettreEnPauseSiEcoute() {
  if (partie && (partie.phase === "ecoute" || partie.phase === "ecriture") && !minuteur.enPause) {
    mettreEcouteEnPause();
  }
}

// Remontre la vue où en est la partie (« revenir à la partie »)
export function revenirALaPartie() {
  montrerVue(partie.phase === "ecriture" ? "ecoute" : partie.phase);
  montrerPage("jeu");
}
