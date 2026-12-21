// =====================================================================
// TubuT : page de test (étapes 1 et 2 du cahier des charges).
// Étape 1 : connexion à Spotify, appareil, lancer un morceau, pause, reprise.
// Étape 2 : rassembler plusieurs listes, retirer les doublons, tirer sans remise.
// =====================================================================

import * as spotify from "./spotify.js?v=6";
import * as tirage from "./tirage.js?v=6";

const $ = (id) => document.getElementById(id);

// ===== Pages : préparation et jeu (une seule visible à la fois) =====

function montrerPage(page) {
  $("ecranPreparation").hidden = page !== "preparation";
  $("ecranJeu").hidden = page !== "jeu";
  $("titrePage").textContent = page === "jeu" ? "TubuT · jeu" : "TubuT · préparation";
  window.scrollTo(0, 0);
}

$("allerAuJeu").addEventListener("click", () => montrerPage("jeu"));
$("retourPreparation").addEventListener("click", () => montrerPage("preparation"));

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

$("pause").addEventListener("click", () => essayer(() => spotify.mettreEnPause(appareilChoisi())));
$("reprendre").addEventListener("click", () => essayer(() => spotify.reprendre(appareilChoisi())));

// ===== Tirage (étape 2) : plusieurs listes, doublons retirés, sans remise =====

let tirageEnCours = null;   // paquet mélangé (voir tirage.js)
let morceauJoue = null;     // morceau tiré, retenu ici : on ne le redemande pas à Spotify
let numero = 0;             // n° du morceau dans la partie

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
  tirageEnCours = null;
  morceauJoue = null;
  numero = 0;
  $("morceauSuivant").disabled = true;
  $("reveler").disabled = true;
  $("allerAuJeu").disabled = true;
  $("reponse").hidden = true;
  $("compteur").textContent = "";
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

  if (morceaux.length === 0) return;
  tirageEnCours = tirage.creerTirage(morceaux);
  $("morceauSuivant").disabled = false;
  $("allerAuJeu").disabled = false;
}));

$("morceauSuivant").addEventListener("click", () => essayer(async () => {
  const morceau = tirage.tirer(tirageEnCours);
  if (!morceau) {
    $("compteur").textContent = "Plus aucun morceau : tous ont été joués.";
    $("morceauSuivant").disabled = true;
    return;
  }
  masquerReponse();
  $("reveler").disabled = true;   // tant que le nouveau morceau n'est pas lancé
  await spotify.lancerMorceau(morceau.uri, tirage.positionAuHasard(morceau.dureeMs), appareilChoisi());
  morceauJoue = morceau;
  numero++;
  $("reveler").disabled = false;
  $("compteur").textContent =
    `Morceau n° ${numero} · encore ${tirage.restants(tirageEnCours)} dans le paquet`;
}));

// Cache la réponse précédente : carré « ? » à la place de la pochette,
// un trait à la place du titre et des artistes (classe « masque »)
function masquerReponse() {
  $("pochette").hidden = true;
  $("pochetteMystere").hidden = false;
  $("titreReponse").textContent = "";
  $("artistesReponse").textContent = "";
  $("titreReponse").classList.add("masque");
  $("artistesReponse").classList.add("masque");
  $("reponse").hidden = false;
}

// Montre le morceau tiré (connu de l'appli, sans attendre Spotify)
$("reveler").addEventListener("click", () => {
  $("pochetteMystere").hidden = true;
  $("titreReponse").classList.remove("masque");
  $("artistesReponse").classList.remove("masque");
  $("titreReponse").textContent = morceauJoue.titre;
  $("artistesReponse").textContent = morceauJoue.artistes;
  $("pochette").src = morceauJoue.pochette || "";
  $("pochette").hidden = !morceauJoue.pochette;
  $("reponse").hidden = false;
});

// ===== Démarrage =====

afficherConnexion();
await essayer(async () => {
  if (await spotify.terminerConnexion()) noter("connexion réussie");
});
afficherConnexion();
if (spotify.estConnecte()) await essayer(actualiserAppareils);
