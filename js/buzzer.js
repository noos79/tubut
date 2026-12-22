// =====================================================================
// MODE BUZZER (cahier des charges §5) : un buzzer par joueur sur la tablette, le plus rapide
// répond. Le buzzer appuyé se divise en +1 / +2 / X (barème du mode papier, décision du
// 22/12/2026) ; après un X, le joueur ne peut plus buzzer jusqu'à la fin de la manche.
// La partie se joue en un nombre de manches choisi dans la préparation.
// =====================================================================

import * as spotify from "./spotify.js?v=12";
import * as tirage from "./tirage.js?v=12";
import { $, montrerPage, montrerVue, noter, essayer, expliquer, appareilChoisi, element } from "./commun.js?v=12";
import { etiquetteJoueur } from "./reglages.js?v=12";
import { creerMinuteur, garderEcranAllume, libererEcran } from "./minuteur.js?v=12";

// Temps pendant lequel les choix +1 / +2 / X ignorent tout appui juste après un buzz
// (doigt qui rebondit), en millisecondes
const PROTECTION_APRES_BUZZ = 400;

// Minuteur de la manche : durée d'écoute maximale, arrêté pendant qu'un joueur répond
const minuteur = creerMinuteur("minuteurBuzzer");

// ===== Partie en mode buzzer =====
// partie = {
//   joueurs: [{ nom, couleur }], parametres: { manches, ecoute },
//   paquet (tirage.js), manche (0, 1…),
//   manches: [ { morceau, positionMs, gagnant (n° du joueur ou null), points (0, 1 ou 2), elimines: [n°] } ],
//   phase: "ecoute" | "reponse" | "finManche" | "fin",
//   repondant (n° du joueur qui a buzzé), heureBuzz, lance (le morceau a bien démarré chez Spotify)
// }

let partie = null;

export function commencerBuzzer(reglages, morceaux) {
  partie = {
    ...reglages,
    paquet: tirage.creerTirage(morceaux),
    manche: -1,
    manches: [],
    phase: "ecoute",
  };
  garderEcranAllume();
  montrerPage("buzzer");
  mancheSuivante();
}

function mancheEnCours() {
  return partie.manches[partie.manche];
}

function score(indexJoueur) {
  return partie.manches.reduce((somme, manche) =>
    somme + (manche.gagnant === indexJoueur ? manche.points : 0), 0);
}

// ----- Déroulement d'une manche -----

function mancheSuivante() {
  partie.manche++;
  const morceau = tirage.tirer(partie.paquet);
  partie.manches.push({
    morceau,
    positionMs: tirage.positionAuHasard(morceau.dureeMs),
    gagnant: null,
    points: 0,
    elimines: [],
  });
  partie.phase = "ecoute";
  partie.repondant = null;
  partie.lance = false;
  $("numeroManche").textContent = `manche ${partie.manche + 1} / ${partie.parametres.manches}`;
  $("reponseBuzzer").hidden = true;
  $("mancheSuivante").hidden = true;
  $("pauseBuzzer").hidden = false;
  minuteur.preparer(partie.parametres.ecoute, finManche);
  dessinerPlateau();
  lancerMorceauManche();
}

// Lance le morceau de la manche puis le minuteur. En cas d'échec : tout reste en pause,
// « reprendre » réessaie.
async function lancerMorceauManche() {
  const { morceau, positionMs } = mancheEnCours();
  ecrireEtat("lancement…");
  try {
    await spotify.lancerMorceau(morceau.uri, positionMs, appareilChoisi());
  } catch (erreur) {
    noter(`⚠ ${erreur.message}`);
    ecrireEtat(`Lecture impossible : ${expliquer(erreur)} Puis « reprendre ».`);
    $("pauseBuzzer").textContent = "reprendre";
    dessinerPlateau();
    return;
  }
  partie.lance = true;
  $("pauseBuzzer").textContent = "pause";
  minuteur.reprendre();
  ecrireEtat("à vos buzzers !");
  dessinerPlateau();
}

// Un buzzer peut-il être appuyé maintenant ?
function buzzerActif(indexJoueur) {
  return partie.phase === "ecoute" && partie.lance && !minuteur.enPause
    && !mancheEnCours().elimines.includes(indexJoueur);
}

// Buzz : le premier appui l'emporte. Tout se décide dans ce même traitement : un deuxième doigt
// posé au même moment arrive après, trouve la phase « reponse » et ne fait rien.
function buzzer(indexJoueur) {
  if (!buzzerActif(indexJoueur)) return;
  partie.phase = "reponse";
  partie.repondant = indexJoueur;
  partie.heureBuzz = Date.now();
  minuteur.arreter();
  essayer(() => spotify.mettreEnPause(appareilChoisi()));
  $("pauseBuzzer").hidden = true;
  ecrireEtat(`${partie.joueurs[indexJoueur].nom} répond…`);
  dessinerPlateau();
}

// Jugement de la table : points = 1 ou 2 (bonne réponse), 0 (X)
function juger(points) {
  if (partie.phase !== "reponse") return;
  if (Date.now() - partie.heureBuzz < PROTECTION_APRES_BUZZ) return;
  const manche = mancheEnCours();
  const j = partie.repondant;
  if (points > 0) {
    manche.gagnant = j;
    manche.points = points;
    finManche();
    return;
  }
  // X : le joueur est écarté jusqu'à la fin de la manche ; les autres peuvent buzzer à nouveau
  manche.elimines.push(j);
  partie.repondant = null;
  if (manche.elimines.length === partie.joueurs.length) {
    finManche();
    return;
  }
  partie.phase = "ecoute";
  $("pauseBuzzer").hidden = false;
  $("pauseBuzzer").textContent = "pause";
  essayer(() => spotify.reprendre(appareilChoisi()));
  minuteur.reprendre();
  ecrireEtat("à vos buzzers !");
  dessinerPlateau();
}

// Fin de manche : bonne réponse, tous écartés, ou temps écoulé. La réponse s'affiche.
function finManche() {
  const manche = mancheEnCours();
  const tempsEcoule = partie.phase === "ecoute";   // le minuteur est arrivé à zéro
  minuteur.arreter();
  if (tempsEcoule) essayer(() => spotify.mettreEnPause(appareilChoisi()));
  partie.phase = "finManche";
  partie.repondant = null;

  if (manche.gagnant !== null) {
    ecrireEtat(`${partie.joueurs[manche.gagnant].nom} +${manche.points}`);
  } else {
    ecrireEtat(tempsEcoule ? "temps écoulé : personne n'a trouvé" : "personne n'a trouvé");
  }
  const { morceau } = manche;
  $("titreBuzzer").textContent = morceau.titre;
  $("artistesBuzzer").textContent = morceau.artistes;
  $("pochetteBuzzer").src = morceau.pochette || "";
  $("pochetteBuzzer").hidden = !morceau.pochette;
  $("reponseBuzzer").hidden = false;
  $("pauseBuzzer").hidden = true;
  $("mancheSuivante").hidden = false;
  $("mancheSuivante").textContent =
    partie.manche + 1 < partie.parametres.manches ? "manche suivante" : "classement";
  dessinerPlateau();
}

$("mancheSuivante").addEventListener("click", () => {
  if (partie.manche + 1 < partie.parametres.manches) {
    mancheSuivante();
    return;
  }
  partie.phase = "fin";
  libererEcran();
  dessinerClassement($("scoresFinaux"));
  montrerVue("fin");
  montrerPage("jeu");
});

// Pause : arrête la musique et le minuteur ; les buzzers ne réagissent plus
function mettreEnPause() {
  minuteur.arreter();
  if (partie.lance) essayer(() => spotify.mettreEnPause(appareilChoisi()));
  $("pauseBuzzer").textContent = "reprendre";
  ecrireEtat("pause");
  dessinerPlateau();
}

$("pauseBuzzer").addEventListener("click", () => {
  if (partie.phase !== "ecoute") return;
  if (!minuteur.enPause) {
    mettreEnPause();
    return;
  }
  if (!partie.lance) {   // le morceau n'avait pas pu démarrer
    lancerMorceauManche();
    return;
  }
  essayer(() => spotify.reprendre(appareilChoisi()));
  $("pauseBuzzer").textContent = "pause";
  minuteur.reprendre();
  ecrireEtat("à vos buzzers !");
  dessinerPlateau();
});

function ecrireEtat(texte) {
  $("etatBuzzer").textContent = texte;
}

// ----- Dessin du plateau -----
// Les joueurs sont répartis sur les deux grands côtés, dans l'ordre autour de la table :
// la première moitié en bas (de gauche à droite), les autres en haut, rangée retournée
// (elle se lit donc de droite à gauche vue d'en bas, ce qui continue le tour de table).
// Nombre de joueurs impair : une case vide termine la rangée du haut, pour que tous les buzzers
// aient la même taille.

function dessinerPlateau() {
  const enBas = Math.ceil(partie.joueurs.length / 2);
  $("buzzersBas").innerHTML = "";
  $("buzzersHaut").innerHTML = "";
  partie.joueurs.forEach((joueur, j) => {
    $(j < enBas ? "buzzersBas" : "buzzersHaut").append(dessinerBuzzer(joueur, j));
  });
  if (partie.joueurs.length % 2 === 1) $("buzzersHaut").append(element("div", "", "buzzer vide"));
  dessinerScoresManche();
}

function dessinerBuzzer(joueur, j) {
  const zone = element("div", "", "buzzer");
  zone.style.background = joueur.couleur;
  const nom = element("div", joueur.nom, "nomBuzzer");
  zone.append(nom);

  if (partie.phase === "reponse" && partie.repondant === j) {
    // Le buzzer appuyé se divise : +1, +2, X
    zone.classList.add("repond");
    const choix = element("div", "", "choixBuzzer");
    choix.append(
      boutonJugement("+1", 1, "bonne"),
      boutonJugement("+2", 2, "bonne"),
      boutonJugement("X", 0, "mauvaise"),
    );
    zone.append(choix);
    return zone;
  }

  const manche = mancheEnCours();
  if (manche.elimines.includes(j)) zone.classList.add("elimine");
  else if (manche.gagnant === j) zone.classList.add("gagnant");
  else if (!buzzerActif(j)) zone.classList.add("verrouille");

  // « pointerdown » réagit dès que le doigt touche, sans attendre qu'il se lève
  zone.addEventListener("pointerdown", () => buzzer(j));
  return zone;
}

// Bouton +1 / +2 / X. Il n'obéit qu'à un appui commencé SUR lui : le doigt qui a buzzé
// (posé avant que le buzzer se divise) ne peut donc pas valider par erreur en se levant.
function boutonJugement(texte, points, classe) {
  const b = element("button", texte, `jugement ${classe}`);
  b.addEventListener("pointerdown", () => { b.dataset.appui = "oui"; });
  b.addEventListener("click", () => {
    if (b.dataset.appui === "oui") juger(points);
  });
  return b;
}

// Scores au centre : la pastille de chaque joueur avec ses points
function dessinerScoresManche() {
  const zone = $("scoresBuzzer");
  zone.innerHTML = "";
  partie.joueurs.forEach((joueur, j) => {
    zone.append(etiquetteJoueur({ nom: `${joueur.nom} · ${score(j)}`, couleur: joueur.couleur }));
  });
}

// Classement final : rang, joueur, points. Ex aequo = même rang.
function dessinerClassement(table) {
  table.innerHTML = "";
  const entete = table.insertRow();
  entete.append(element("th", "rang"), element("th", "joueur"), element("th", "points"));
  const lignes = partie.joueurs
    .map((joueur, j) => ({ joueur, total: score(j) }))
    .sort((a, b) => b.total - a.total);
  lignes.forEach((ligneScore, i) => {
    ligneScore.rang = i > 0 && ligneScore.total === lignes[i - 1].total ? lignes[i - 1].rang : i + 1;
    const ligne = table.insertRow();
    const nom = element("td");
    nom.append(etiquetteJoueur(ligneScore.joueur));
    ligne.append(element("td", ligneScore.rang, "total"), nom, element("td", ligneScore.total, "total"));
  });
}

// Pas de menu ni de loupe sur un appui long, pas de zoom ni de défilement sur le plateau
$("ecranBuzzer").addEventListener("contextmenu", (evenement) => evenement.preventDefault());

// ===== Ce que le reste de l'appli peut demander à la partie =====

export function partieInachevee() {
  return partie !== null && partie.phase !== "fin";
}

export function abandonnerPartie() {
  minuteur.arreter();
  libererEcran();
  partie = null;
}

// Met la manche en pause si elle tourne (en quittant le plateau)
export function mettreEnPauseSiEcoute() {
  if (partie && partie.phase === "ecoute" && !minuteur.enPause) mettreEnPause();
}

export function revenirALaPartie() {
  montrerPage("buzzer");
}
