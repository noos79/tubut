// =====================================================================
// TubuT : préparation de la partie et mode papier (étapes 1 à 3 du cahier des charges).
// Préparation : connexion à Spotify, appareil, listes (tirage sans remise), joueurs, réglages.
// Entraînement : morceau suivant, réponse cachée jusqu'à « révéler », sans joueurs ni minuteur.
// Mode papier (§4) : écoute d'une série avec minuteur, correction réponse par réponse,
// grille des points (0 / 1 / 2) et scores.
// =====================================================================

import * as spotify from "./spotify.js?v=9";
import * as tirage from "./tirage.js?v=9";

const $ = (id) => document.getElementById(id);

// Mémoire de l'appareil (localStorage) : clés préfixées « tubut. »
const CLE_JOUEURS = "tubut.joueurs";
const CLE_PARAMETRES = "tubut.parametres";
const PARAMETRES_PAR_DEFAUT = { series: 2, parSerie: 10, ecoute: 30, ecriture: 5 };
const JOUEURS_MAX = 6;   // autant que de couleurs dans la charte (--joueur-1 à --joueur-6)

// ===== Pages : préparation et jeu (une seule visible à la fois) =====

function montrerPage(page) {
  $("ecranPreparation").hidden = page !== "preparation";
  $("ecranJeu").hidden = page === "preparation";   // le jeu et l'entraînement partagent cette page
  $("titrePage").textContent = page === "preparation" ? "TubuT · préparation"
    : page === "entrainement" ? "TubuT · entraînement" : "TubuT · jeu";
  // « revenir à la partie » : seulement si une partie n'est pas terminée
  $("revenirPartie").hidden = !partie || partie.phase === "fin";
  window.scrollTo(0, 0);
}

// Revenir à la préparation pendant l'écoute met la série en pause (ex. changer d'appareil)
$("retourPreparation").addEventListener("click", () => {
  if (partie && (partie.phase === "ecoute" || partie.phase === "ecriture") && !minuteur.enPause) {
    mettreEcouteEnPause();
  }
  montrerPage("preparation");
});
$("revenirPartie").addEventListener("click", () => {
  montrerVue(partie.phase === "ecriture" ? "ecoute" : partie.phase);
  montrerPage("jeu");
});

// ===== Journal =====

function noter(texte) {
  const heure = new Date().toLocaleTimeString("fr-BE");
  $("journal").textContent = `${heure}  ${texte}\n` + $("journal").textContent;
}
spotify.surAppel(noter);

// Exécute une action ; en cas d'erreur, l'écrit dans le journal et l'affiche
async function essayer(action) {
  try {
    await action();
  } catch (erreur) {
    noter(`⚠ ${erreur.message}${erreur.raison ? ` (${erreur.raison})` : ""}`);
    alert(expliquer(erreur));
  }
}

// Message compréhensible pour les erreurs les plus probables
function expliquer(erreur) {
  if (erreur.raison === "NO_ACTIVE_DEVICE" || erreur.statut === 404) {
    return "Aucun appareil actif : ouvrir Spotify sur la tablette, puis « actualiser ».";
  }
  if (erreur.raison === "PREMIUM_REQUIRED") return "Spotify exige un compte Premium pour piloter la lecture.";
  if (erreur.statut === 403) return `Accès refusé par Spotify.\n\n${erreur.message}`;
  return erreur.message;
}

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

function appareilChoisi() {
  return $("listeAppareils").value || undefined;
}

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

// ===== Morceau seul =====

$("lancerMorceau").addEventListener("click", () => essayer(async () => {
  // Lien de partage https://open.spotify.com/track/<id>?si=… ou adresse spotify:track:<id>
  const trouve = $("lienMorceau").value.match(/track[/:]([A-Za-z0-9]+)/);
  if (!trouve) throw new Error("lien de morceau non reconnu");
  const departMs = Number($("departSecondes").value) * 1000;
  await spotify.lancerMorceau(`spotify:track:${trouve[1]}`, departMs, appareilChoisi());
}));


// ===== Listes : plusieurs listes, doublons retirés =====

let morceauxPrets = [];   // morceaux des listes, sans doublons ; chaque partie les mélange à nouveau

// Lit une liste. Renvoie ses morceaux, ou une liste vide en expliquant pourquoi dans « lignes »
async function lireUneListe(id, lignes) {
  let infos;
  try {
    infos = await spotify.infosListe(id);
  } catch (erreur) {
    lignes.push(`liste ${id} : illisible (${erreur.message})`);
    return [];
  }
  if (infos.creeeParSpotify) {
    lignes.push(`« ${infos.nom} » : refusée, liste créée par Spotify (contenu non fourni)`);
    return [];
  }
  const morceaux = await spotify.morceauxDeListe(id);
  lignes.push(`« ${infos.nom} » (${infos.proprietaire}) : ${morceaux.length} morceaux jouables`);
  return morceaux;
}

$("preparerTirage").addEventListener("click", () => essayer(async () => {
  morceauxPrets = [];
  $("allerAuJeu").disabled = true;
  $("allerEntrainement").disabled = true;
  $("etatListes").textContent = "lecture des listes…";

  // Un lien par ligne ; une liste collée deux fois n'est lue qu'une fois
  const lignes = [];
  const ids = new Set();
  for (const lien of $("liensListes").value.split("\n")) {
    if (!lien.trim()) continue;
    const id = spotify.extraireIdListe(lien);
    if (id) ids.add(id);
    else lignes.push(`lien non reconnu : ${lien.trim()}`);
  }

  const listes = [];
  for (const id of ids) listes.push(await lireUneListe(id, lignes));

  const { morceaux, doublons } = tirage.rassembler(listes);
  lignes.push(`Total : ${morceaux.length} morceaux différents` +
    (doublons ? ` (${doublons} doublons retirés)` : ""));
  $("etatListes").innerText = lignes.join("\n");

  morceauxPrets = morceaux;
  $("allerAuJeu").disabled = morceaux.length === 0;
  $("allerEntrainement").disabled = morceaux.length === 0;
}));

// ===== Joueurs et réglages (mémorisés sur l'appareil) =====

function lireMemoire(cle, valeurParDefaut) {
  try {
    return JSON.parse(localStorage.getItem(cle)) ?? valeurParDefaut;
  } catch {
    return valeurParDefaut;
  }
}

function afficherReglages() {
  $("nomsJoueurs").value = lireMemoire(CLE_JOUEURS, []).join("\n");
  const reglages = { ...PARAMETRES_PAR_DEFAUT, ...lireMemoire(CLE_PARAMETRES, {}) };
  $("nombreSeries").value = reglages.series;
  $("morceauxParSerie").value = reglages.parSerie;
  $("dureeEcoute").value = reglages.ecoute;
  $("dureeEcriture").value = reglages.ecriture;
}

// Lit et vérifie les joueurs et les réglages. Renvoie null (après un message) s'ils ne conviennent pas.
function lireReglages() {
  const noms = $("nomsJoueurs").value.split("\n").map((nom) => nom.trim()).filter(Boolean);
  if (noms.length < 2 || noms.length > JOUEURS_MAX) {
    alert(`Il faut de 2 à ${JOUEURS_MAX} joueurs (un nom par ligne).`);
    return null;
  }
  const entier = (id) => Math.round(Number($(id).value));
  const parametres = {
    series: entier("nombreSeries"),
    parSerie: entier("morceauxParSerie"),
    ecoute: entier("dureeEcoute"),
    ecriture: entier("dureeEcriture"),
  };
  if (!(parametres.series >= 1 && parametres.parSerie >= 1 &&
        parametres.ecoute >= 5 && parametres.ecriture >= 0)) {
    alert("Réglages incorrects : au moins 1 série d'1 morceau, 5 s d'écoute, 0 s d'écriture.");
    return null;
  }
  const necessaires = parametres.series * parametres.parSerie;
  if (necessaires > morceauxPrets.length) {
    alert(`Il faut ${necessaires} morceaux pour cette partie, les listes n'en donnent que ${morceauxPrets.length}.`);
    return null;
  }
  localStorage.setItem(CLE_JOUEURS, JSON.stringify(noms));
  localStorage.setItem(CLE_PARAMETRES, JSON.stringify(parametres));
  // Couleurs données dans l'ordre de la palette de la charte
  const joueurs = noms.map((nom, i) => ({ nom, couleur: `var(--joueur-${i + 1})` }));
  return { joueurs, parametres };
}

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

$("allerAuJeu").addEventListener("click", () => {
  if (partie && partie.phase !== "fin" &&
      !confirm("Une partie est en cours : la recommencer ? Ses points seront perdus.")) return;
  const reglages = lireReglages();
  if (!reglages) return;
  partie = {
    ...reglages,
    paquet: tirage.creerTirage(morceauxPrets),
    serie: -1,
    series: [],
    phase: "ecoute",
  };
  garderEcranAllume();
  montrerPage("jeu");
  commencerSerie();
});

function serieEnCours() {
  return partie.series[partie.serie];
}

function montrerVue(vue) {
  $("vueEcoute").hidden = vue !== "ecoute";
  $("vueCorrection").hidden = vue !== "correction";
  $("vueFin").hidden = vue !== "fin";
  $("vueEntrainement").hidden = vue !== "entrainement";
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

// Petit outil : crée un élément avec son texte et sa classe
function element(balise, texte = "", classe = "") {
  const el = document.createElement(balise);
  el.textContent = texte;
  if (classe) el.className = classe;
  return el;
}

// Pastille du joueur : sa couleur, texte noir
function etiquetteJoueur(joueur) {
  const el = element("span", joueur.nom, "joueur");
  el.style.background = joueur.couleur;
  return el;
}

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

// ===== Entraînement (comme la page de test d'avant) =====
// Morceau suivant : la réponse précédente est cachée (carré « ? », un trait à la place du titre
// et des artistes) jusqu'à « révéler ». Pas de joueurs, pas de minuteur, pas de points.

let paquetEntrainement = null;
let morceauEntrainement = null;   // morceau tiré, retenu ici : on ne le redemande pas à Spotify
let numeroEntrainement = 0;

$("allerEntrainement").addEventListener("click", () => {
  // Une partie inachevée et l'entraînement se disputeraient la lecture Spotify : un seul à la fois
  if (partie && partie.phase !== "fin") {
    if (!confirm("Une partie est en cours : l'abandonner pour s'entraîner ? Ses points seront perdus.")) return;
    arreterMinuteur();
    libererEcran();
    partie = null;
  }
  paquetEntrainement = tirage.creerTirage(morceauxPrets);
  morceauEntrainement = null;
  numeroEntrainement = 0;
  $("reponseEntrainement").hidden = true;
  $("reveler").disabled = true;
  $("morceauSuivant").disabled = false;
  $("compteur").textContent = `${morceauxPrets.length} morceaux dans le paquet`;
  montrerVue("entrainement");
  montrerPage("entrainement");
});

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

// ===== Démarrage =====

afficherReglages();
afficherConnexion();
await essayer(async () => {
  if (await spotify.terminerConnexion()) noter("connexion réussie");
});
afficherConnexion();
if (spotify.estConnecte()) await essayer(actualiserAppareils);
