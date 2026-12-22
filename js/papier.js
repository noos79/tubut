// =====================================================================
// MODE PAPIER (cahier des charges §4) : écoute d'une série avec minuteur et temps d'écriture,
// correction réponse par réponse, grille des points (0 / 1 / 2), scores et classement final.
// Garde aussi l'écran allumé pendant la partie.
// =====================================================================

import * as spotify from "./spotify.js?v=11";
import * as tirage from "./tirage.js?v=11";
import { $, montrerPage, montrerVue, noter, essayer, expliquer, appareilChoisi, element } from "./commun.js?v=11";
import { etiquetteJoueur } from "./reglages.js?v=11";

// ===== Écran allumé pendant la partie (Wake Lock) =====
// Sans cela, la tablette se met en veille pendant une série, où personne ne la touche.
// Le navigateur libère ce verrou quand la page passe à l'arrière-plan : on le redemande au retour.

let verrouEcran = null;

async function garderEcranAllume() {
  if (!("wakeLock" in navigator)) return;   // navigateur qui ne le connaît pas : tant pis
  try {
    verrouEcran = await navigator.wakeLock.request("screen");
  } catch (erreur) {
    noter(`écran allumé : refusé (${erreur.message})`);
  }
}

function libererEcran() {
  verrouEcran?.release();
  verrouEcran = null;
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && partie && partie.phase !== "fin") garderEcranAllume();
});

// ===== Minuteur =====
// Il compte à partir de l'heure de fin prévue (plus juste qu'un simple « moins une seconde »).

const minuteur = { fin: 0, resteMs: 0, enPause: true, intervalle: null, quandFini: null };

function demarrerMinuteur(secondes, quandFini) {
  clearInterval(minuteur.intervalle);
  minuteur.resteMs = secondes * 1000;
  minuteur.quandFini = quandFini;
  reprendreMinuteur();
}

function reprendreMinuteur() {
  minuteur.fin = Date.now() + minuteur.resteMs;
  minuteur.enPause = false;
  minuteur.intervalle = setInterval(battement, 200);
  battement();
}

function arreterMinuteur() {
  clearInterval(minuteur.intervalle);
  minuteur.resteMs = Math.max(0, minuteur.fin - Date.now());
  minuteur.enPause = true;
}

function battement() {
  const reste = Math.max(0, minuteur.fin - Date.now());
  $("minuteur").textContent = Math.ceil(reste / 1000);
  if (reste === 0) {
    clearInterval(minuteur.intervalle);
    minuteur.enPause = true;
    minuteur.quandFini();
  }
}

// ===== Partie en mode papier =====
// partie = {
//   joueurs: [{ nom, couleur }], parametres: { series, parSerie, ecoute, ecriture },
//   paquet (tirage.js), serie (0, 1…), rang (morceau dans la série : 0, 1…),
//   series: [ [ { morceau, positionMs, points: [0|1|2 par joueur] } par morceau ] par série ],
//   phase: "ecoute" | "ecriture" | "correction" | "fin",
//   lance (le morceau en cours a bien démarré chez Spotify), corrige (réponse affichée en correction)
// }

let partie = null;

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
  montrerVue("ecoute");
  $("titreEcoute").textContent = `série ${partie.serie + 1} / ${partie.parametres.series}`;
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
  $("numeroMorceau").textContent = `${partie.rang + 1} / ${partie.parametres.parSerie}`;
  partie.phase = "ecoute";
  partie.lance = false;
  $("reecouter").disabled = false;
  $("minuteur").classList.remove("ecriture");
  $("minuteur").textContent = partie.parametres.ecoute;
  lancerMorceauEcoute();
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
    minuteur.resteMs = partie.parametres.ecoute * 1000;
    minuteur.quandFini = finEcoute;
    mettreEcouteEnPause(false);
    return;
  }
  partie.lance = true;
  $("etatEcoute").textContent = "écoute…";
  $("pauseEcoute").textContent = "pause";
  demarrerMinuteur(partie.parametres.ecoute, finEcoute);
}

// Fin de l'écoute : la musique s'arrête, il reste le temps d'écrire
function finEcoute() {
  partie.phase = "ecriture";
  essayer(() => spotify.mettreEnPause(appareilChoisi()));
  $("reecouter").disabled = true;   // le minuteur continue : réécouter n'a plus de sens ici
  $("etatEcoute").textContent = "écrivez !";
  $("minuteur").classList.add("ecriture");
  demarrerMinuteur(partie.parametres.ecriture, finEcriture);
}

function finEcriture() {
  if (partie.rang + 1 < partie.parametres.parSerie) morceauSuivant();
  else commencerCorrection();
}

// Pause : arrête le minuteur et, pendant l'écoute, la musique
function mettreEcouteEnPause(arreterMusique = true) {
  if (!minuteur.enPause) arreterMinuteur();
  minuteur.enPause = true;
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
  reprendreMinuteur();
});

// Réécouter : même morceau, depuis sa position de départ ; le minuteur continue là où il en était
$("reecouter").addEventListener("click", () => essayer(async () => {
  const { morceau, positionMs } = serieEnCours()[partie.rang];
  await spotify.lancerMorceau(morceau.uri, positionMs, appareilChoisi());
  partie.lance = true;
  if (minuteur.enPause) {
    $("pauseEcoute").textContent = "pause";
    $("etatEcoute").textContent = "écoute…";
    reprendreMinuteur();
  }
}));

// ----- Correction de la série -----

function commencerCorrection() {
  partie.phase = "correction";
  montrerVue("correction");
  $("titreCorrection").textContent = `correction · série ${partie.serie + 1} / ${partie.parametres.series}`;
  $("serieSuivante").textContent =
    partie.serie + 1 < partie.parametres.series ? "série suivante" : "terminer la partie";
  afficherReponse(0);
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
  partie.phase = "fin";
  libererEcran();
  montrerVue("fin");
  dessinerScores($("scoresFinaux"));
});

// ===== Ce que le reste de l'appli peut demander à la partie =====

// Une partie est commencée et pas terminée
export function partieInachevee() {
  return partie !== null && partie.phase !== "fin";
}

// Abandonne la partie en cours (avant d'en commencer une autre ou de s'entraîner)
export function abandonnerPartie() {
  arreterMinuteur();
  libererEcran();
  partie = null;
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
