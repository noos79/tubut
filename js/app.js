// =====================================================================
// TubuT : page de test de faisabilité (étape 1 du cahier des charges).
// Vérifie qu'on peut se connecter à Spotify, choisir l'appareil de lecture,
// lancer un morceau à une position donnée, mettre en pause et reprendre,
// et lire le contenu d'une liste de lecture.
// =====================================================================

import * as spotify from "./spotify.js";

const $ = (id) => document.getElementById(id);

// Durées en millisecondes : début et fin de morceau à éviter au tirage (cahier des charges §3.4)
const EVITER_DEBUT = 15_000;
const EVITER_FIN = 60_000;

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

// ===== Liste de lecture =====

// Ce qu'on sait de la liste lue : ses morceaux (si Spotify les donne) ou seulement leur nombre
let liste = null;

function positionAuHasard(dureeMs) {
  // Entre 15 s après le début et 1 min avant la fin ; morceau trop court : au début
  const marge = dureeMs - EVITER_DEBUT - EVITER_FIN;
  return marge > 0 ? EVITER_DEBUT + Math.random() * marge : 0;
}

$("lireListe").addEventListener("click", () => essayer(async () => {
  const id = spotify.extraireIdListe($("lienListe").value);
  if (!id) throw new Error("lien de liste non reconnu");
  liste = null;
  $("tirerAuHasard").disabled = true;
  $("etatListe").textContent = "lecture…";

  const infos = await spotify.infosListe(id);
  noter(`liste « ${infos.nom} » de ${infos.proprietaire}, ${infos.total ?? "?"} éléments annoncés`);

  // Contenu de la liste. Depuis février 2026, Spotify pourrait le refuser pour la liste
  // d'un autre utilisateur : c'est justement ce que ce test doit établir.
  let morceaux = [];
  try {
    morceaux = await spotify.morceauxDeListe(id);
  } catch (erreur) {
    noter(`contenu refusé : ${erreur.message}`);
  }

  if (morceaux.length > 0) {
    liste = { id, morceaux };
    $("etatListe").textContent =
      `« ${infos.nom} » : ${morceaux.length} morceaux jouables (contenu lisible).`;
  } else if (infos.total) {
    // Plan B : on ne voit pas les morceaux, mais on peut lancer le n° X de la liste
    liste = { id, total: infos.total };
    $("etatListe").textContent =
      `« ${infos.nom} » : contenu non fourni par Spotify. Tirage par n° dans la liste (1 à ${infos.total}).`;
  } else {
    $("etatListe").textContent = `« ${infos.nom} » : ni contenu ni nombre de morceaux fournis.`;
    return;
  }
  $("tirerAuHasard").disabled = false;
}));

$("tirerAuHasard").addEventListener("click", () => essayer(async () => {
  $("reponse").textContent = "";
  if (liste.morceaux) {
    const m = liste.morceaux[Math.floor(Math.random() * liste.morceaux.length)];
    await spotify.lancerMorceau(m.uri, positionAuHasard(m.dureeMs), appareilChoisi());
  } else {
    // Durée inconnue d'avance : départ à 30 s, sans garantie d'éviter la fin
    const rang = Math.floor(Math.random() * liste.total);
    await spotify.lancerDansListe(liste.id, rang, 30_000, appareilChoisi());
  }
  noter("morceau tiré (titre caché)");
}));

// Montre le morceau en cours de lecture : titre, artistes, position
$("reveler").addEventListener("click", () => essayer(async () => {
  const enCours = await spotify.morceauEnCours();
  if (!enCours?.item) {
    $("reponse").textContent = "Aucun morceau en cours.";
    return;
  }
  const m = enCours.item;
  const secondes = Math.round(enCours.progress_ms / 1000);
  $("reponse").textContent =
    `${m.name} — ${m.artists.map((a) => a.name).join(", ")} (à ${secondes} s sur ${Math.round(m.duration_ms / 1000)} s)`;
}));

// ===== Démarrage =====

afficherConnexion();
await essayer(async () => {
  if (await spotify.terminerConnexion()) noter("connexion réussie");
});
afficherConnexion();
if (spotify.estConnecte()) await essayer(actualiserAppareils);
