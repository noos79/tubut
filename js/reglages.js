// =====================================================================
// RÉGLAGES (cahier des charges §3.2 à §3.4) : écrans Thèmes et Joueurs, et bloc « partie »
// de la préparation (mode, thèmes cochés, réglages des modes papier et buzzer). Tout est mémorisé
// sur l'appareil. Lit aussi le contenu des listes des thèmes cochés, à chaque « jouer ».
// =====================================================================

import * as spotify from "./spotify.js?v=12";
import * as tirage from "./tirage.js?v=12";
import { $, essayer, lireMemoire, ecrireMemoire, nouvelId, element, bouton } from "./commun.js?v=12";

// Mémoire de l'appareil (localStorage) : clés préfixées « tubut. »
const CLE_THEMES = "tubut.themes";
const CLE_JOUEURS = "tubut.joueurs";
const CLE_PARAMETRES = "tubut.parametres";
const PARAMETRES_PAR_DEFAUT = {
  mode: "papier", themes: [], series: 2, parSerie: 10, ecoute: 30, ecriture: 5, manches: 20,
};
const JOUEURS_MAX = 6;   // autant que de couleurs dans la charte (--joueur-1 à --joueur-6)

// ===== Thèmes : nom et listes de lecture (§3.2) =====
// tubut.themes = [ { id, nom, listes: [ { id, nom, proprietaire, morceaux } ] } ]
// « morceaux » = nombre de morceaux jouables lus à l'ajout (contrôle que la lecture fonctionne).
// Le contenu des listes, lui, est relu à chaque « jouer » (toujours à jour).

function lireThemes() {
  return lireMemoire(CLE_THEMES, []);
}

function nombreMorceaux(theme) {
  return theme.listes.reduce((somme, liste) => somme + liste.morceaux, 0);
}

export function dessinerThemes() {
  const zone = $("listeThemes");
  zone.innerHTML = "";
  const themes = lireThemes();
  if (themes.length === 0) {
    zone.append(element("p", "Aucun thème pour l'instant.", "info"));
  }
  for (const theme of themes) {
    const bloc = element("section", "", "bloc");
    bloc.append(element("h2", theme.nom, "etiquette"));
    for (const liste of theme.listes) {
      const ligne = element("div", "", "ligne");
      ligne.append(
        element("span", `${liste.nom} (${liste.proprietaire}) · ${liste.morceaux} morceaux`, "texteLigne"),
        bouton("retirer", () => retirerListe(theme.id, liste.id), "action"),
      );
      bloc.append(ligne);
    }
    const ajout = element("div", "", "ligne");
    const champ = element("input");
    champ.type = "text";
    champ.placeholder = "lien de partage d'une liste Spotify";
    ajout.append(champ, bouton("ajouter la liste", () => essayer(() => ajouterListe(theme.id, champ))));
    bloc.append(ajout);
    const actions = element("div", "", "ligne");
    actions.append(
      bouton("renommer", () => renommerTheme(theme.id), "action"),
      bouton("supprimer le thème", () => supprimerTheme(theme.id), "action"),
    );
    bloc.append(actions);
    zone.append(bloc);
  }
}

// Modifie un thème (ou la liste des thèmes), enregistre et redessine
function modifierThemes(modification) {
  const themes = lireThemes();
  modification(themes);
  ecrireMemoire(CLE_THEMES, themes);
  dessinerThemes();
}

$("nouveauTheme").addEventListener("click", () => {
  const nom = prompt("Nom du nouveau thème (ex. Rock) :")?.trim();
  if (!nom) return;
  if (lireThemes().some((theme) => theme.nom.toLowerCase() === nom.toLowerCase())) {
    alert(`Le thème « ${nom} » existe déjà.`);
    return;
  }
  modifierThemes((themes) => themes.push({ id: nouvelId(), nom, listes: [] }));
});

function renommerTheme(id) {
  const theme = lireThemes().find((t) => t.id === id);
  const nom = prompt("Nouveau nom du thème :", theme.nom)?.trim();
  if (!nom || nom === theme.nom) return;
  if (lireThemes().some((t) => t.id !== id && t.nom.toLowerCase() === nom.toLowerCase())) {
    alert(`Le thème « ${nom} » existe déjà.`);
    return;
  }
  modifierThemes((themes) => { themes.find((t) => t.id === id).nom = nom; });
}

function supprimerTheme(id) {
  const theme = lireThemes().find((t) => t.id === id);
  if (!confirm(`Supprimer le thème « ${theme.nom} » et ses ${theme.listes.length} listes ?`)) return;
  modifierThemes((themes) => themes.splice(themes.findIndex((t) => t.id === id), 1));
}

// Ajoute une liste : vérifiée et comptée tout de suite (il faut être connecté à Spotify)
async function ajouterListe(idTheme, champ) {
  const listeId = spotify.extraireIdListe(champ.value);
  if (!listeId) {
    alert("Lien non reconnu : coller le lien de partage d'une liste de lecture Spotify.");
    return;
  }
  if (!spotify.estConnecte()) {
    alert("Se connecter d'abord à Spotify (écran préparation).");
    return;
  }
  if (lireThemes().find((t) => t.id === idTheme).listes.some((l) => l.id === listeId)) {
    alert("Cette liste fait déjà partie du thème.");
    return;
  }
  champ.disabled = true;
  champ.value = "lecture de la liste…";
  try {
    const infos = await spotify.infosListe(listeId);
    if (infos.creeeParSpotify) {
      alert(`« ${infos.nom} » est une liste créée par Spotify : son contenu n'est pas fourni, elle est refusée.`);
      return;
    }
    const morceaux = await spotify.morceauxDeListe(listeId);
    if (morceaux.length === 0) {
      alert(`« ${infos.nom} » ne contient aucun morceau jouable : elle est refusée.`);
      return;
    }
    modifierThemes((themes) => {
      themes.find((t) => t.id === idTheme).listes.push({
        id: listeId, nom: infos.nom, proprietaire: infos.proprietaire, morceaux: morceaux.length,
      });
    });
  } finally {
    champ.disabled = false;
    champ.value = "";
  }
}

function retirerListe(idTheme, idListe) {
  modifierThemes((themes) => {
    const theme = themes.find((t) => t.id === idTheme);
    theme.listes = theme.listes.filter((l) => l.id !== idListe);
  });
}

// ===== Joueurs : de 2 à 6, nom et couleur (§3.3) =====
// tubut.joueurs = [ { id, nom, couleur (1 à 6 : --joueur-1…) } ], dans l'ordre autour de la table.

function lireJoueurs() {
  const joueurs = lireMemoire(CLE_JOUEURS, []);
  // Ancien format (étape 3 : une simple liste de noms) : converti et enregistré aussitôt,
  // sinon chaque lecture donnerait de nouveaux identifiants
  if (joueurs.some((joueur) => typeof joueur === "string")) {
    const convertis = joueurs.map((joueur, i) => typeof joueur === "string"
      ? { id: nouvelId(), nom: joueur, couleur: i + 1 } : joueur);
    ecrireMemoire(CLE_JOUEURS, convertis);
    return convertis;
  }
  return joueurs;
}

function couleurCss(numero) {
  return `var(--joueur-${numero})`;
}

// Pastille du joueur : sa couleur, texte noir
export function etiquetteJoueur(joueur) {
  const el = element("span", joueur.nom, "joueur");
  el.style.background = joueur.couleur;
  return el;
}

function modifierJoueurs(modification) {
  const joueurs = lireJoueurs();
  modification(joueurs);
  ecrireMemoire(CLE_JOUEURS, joueurs);
  dessinerJoueurs();
}

export function dessinerJoueurs() {
  const zone = $("listeJoueurs");
  zone.innerHTML = "";
  const joueurs = lireJoueurs();
  if (joueurs.length === 0) zone.append(element("p", "Aucun joueur pour l'instant.", "info"));
  joueurs.forEach((joueur, i) => {
    const bloc = element("div", "", "ficheJoueur");
    const nom = etiquetteJoueur({ nom: `${i + 1}. ${joueur.nom}`, couleur: couleurCss(joueur.couleur) });
    bloc.append(nom);
    // Les six couleurs : celle du joueur est marquée
    const palette = element("div", "", "palette");
    for (let c = 1; c <= JOUEURS_MAX; c++) {
      const pastille = bouton("", () => donnerCouleur(joueur.id, c), "couleur");
      pastille.style.background = couleurCss(c);
      pastille.setAttribute("aria-label", `couleur ${c}`);
      pastille.setAttribute("aria-pressed", String(joueur.couleur === c));
      palette.append(pastille);
    }
    bloc.append(palette);
    const actions = element("div", "", "ligne");
    if (i > 0) actions.append(bouton("monter", () => monterJoueur(joueur.id), "action"));
    actions.append(
      bouton("renommer", () => renommerJoueur(joueur.id), "action"),
      bouton("retirer", () => retirerJoueur(joueur.id), "action"),
    );
    bloc.append(actions);
    zone.append(bloc);
  });
  $("nouveauJoueur").disabled = joueurs.length >= JOUEURS_MAX;
}

$("nouveauJoueur").addEventListener("click", () => {
  const nom = prompt("Nom du joueur :")?.trim();
  if (!nom) return;
  modifierJoueurs((joueurs) => {
    // Première couleur libre
    let couleur = 1;
    while (joueurs.some((j) => j.couleur === couleur)) couleur++;
    joueurs.push({ id: nouvelId(), nom, couleur });
  });
});

function renommerJoueur(id) {
  const joueur = lireJoueurs().find((j) => j.id === id);
  const nom = prompt("Nouveau nom :", joueur.nom)?.trim();
  if (!nom) return;
  modifierJoueurs((joueurs) => { joueurs.find((j) => j.id === id).nom = nom; });
}

function retirerJoueur(id) {
  const joueur = lireJoueurs().find((j) => j.id === id);
  if (!confirm(`Retirer ${joueur.nom} ?`)) return;
  modifierJoueurs((joueurs) => joueurs.splice(joueurs.findIndex((j) => j.id === id), 1));
}

// Échange le joueur avec celui qui le précède (ordre autour de la table)
function monterJoueur(id) {
  modifierJoueurs((joueurs) => {
    const i = joueurs.findIndex((j) => j.id === id);
    [joueurs[i - 1], joueurs[i]] = [joueurs[i], joueurs[i - 1]];
  });
}

// Donne une couleur au joueur ; celui qui l'avait prend l'ancienne couleur du joueur
function donnerCouleur(id, couleur) {
  modifierJoueurs((joueurs) => {
    const joueur = joueurs.find((j) => j.id === id);
    const autre = joueurs.find((j) => j.couleur === couleur && j.id !== id);
    if (autre) autre.couleur = joueur.couleur;
    joueur.couleur = couleur;
  });
}

// ===== Préparation : mode, thèmes cochés, joueurs, réglages (§3.4) =====

function lireParametres() {
  return { ...PARAMETRES_PAR_DEFAUT, ...lireMemoire(CLE_PARAMETRES, {}) };
}

export function modeChoisi() {
  return document.querySelector("#choixMode [aria-pressed='true']").dataset.mode;
}

// Thèmes cochés : boutons enfoncés de la zone « thèmes »
export function themesCoches() {
  return [...document.querySelectorAll("#choixThemes [aria-pressed='true']")].map((b) => b.dataset.id);
}

// Remplit la préparation avec ce qui est mémorisé
export function afficherPreparation() {
  const parametres = lireParametres();
  document.querySelectorAll("#choixMode [data-mode]").forEach((b) => {
    b.setAttribute("aria-pressed", String(b.dataset.mode === parametres.mode));
  });

  const zone = $("choixThemes");
  zone.innerHTML = "";
  const themes = lireThemes();
  if (themes.length === 0) zone.append(element("span", "aucun thème : « gérer les thèmes »", "info"));
  for (const theme of themes) {
    const choix = bouton(`${theme.nom} · ${nombreMorceaux(theme)}`, () => {
      choix.setAttribute("aria-pressed", String(choix.getAttribute("aria-pressed") !== "true"));
      enregistrerParametres();
    }, "bouton choix");
    choix.dataset.id = theme.id;
    choix.setAttribute("aria-pressed", String(parametres.themes.includes(theme.id)));
    zone.append(choix);
  }

  const apercu = $("apercuJoueurs");
  apercu.innerHTML = "";
  const joueurs = lireJoueurs();
  if (joueurs.length === 0) apercu.append(element("span", "aucun joueur : « gérer les joueurs »", "info"));
  for (const joueur of joueurs) {
    apercu.append(etiquetteJoueur({ nom: joueur.nom, couleur: couleurCss(joueur.couleur) }));
  }

  $("nombreSeries").value = parametres.series;
  $("morceauxParSerie").value = parametres.parSerie;
  $("dureeEcoute").value = parametres.ecoute;
  $("dureeEcriture").value = parametres.ecriture;
  $("nombreManches").value = parametres.manches;
  afficherSelonMode();
}

// Seuls les réglages du mode choisi sont visibles (l'entraînement n'a ni joueurs ni réglages)
function afficherSelonMode() {
  const mode = modeChoisi();
  $("reglagesJoueurs").hidden = mode === "entrainement";
  $("reglagesPartie").hidden = mode === "entrainement";
  $("ligneSeries").hidden = mode !== "papier";
  $("champEcriture").hidden = mode !== "papier";
  $("ligneManches").hidden = mode !== "buzzer";
}

$("choixMode").addEventListener("click", (evenement) => {
  const choix = evenement.target.closest("[data-mode]");
  if (!choix || choix.disabled) return;
  document.querySelectorAll("#choixMode [data-mode]").forEach((b) => {
    b.setAttribute("aria-pressed", String(b === choix));
  });
  afficherSelonMode();
  enregistrerParametres();
});

// Mémorise le mode, les thèmes cochés et les réglages tels qu'ils sont à l'écran
export function enregistrerParametres() {
  const entier = (id) => Math.round(Number($(id).value));
  ecrireMemoire(CLE_PARAMETRES, {
    mode: modeChoisi(),
    themes: themesCoches(),
    series: entier("nombreSeries"),
    parSerie: entier("morceauxParSerie"),
    ecoute: entier("dureeEcoute"),
    ecriture: entier("dureeEcriture"),
    manches: entier("nombreManches"),
  });
}

["nombreSeries", "morceauxParSerie", "dureeEcoute", "dureeEcriture", "nombreManches"].forEach((id) => {
  $(id).addEventListener("change", enregistrerParametres);
});

// Joueurs de la partie, ou null (après un message) s'il y en a moins de 2
function joueursDeLaPartie() {
  const joueurs = lireJoueurs();
  if (joueurs.length < 2) {
    alert("Il faut au moins 2 joueurs : « gérer les joueurs ».");
    return null;
  }
  return joueurs.map((j) => ({ nom: j.nom, couleur: couleurCss(j.couleur) }));
}

// Vérifie joueurs et réglages du mode papier. Renvoie null (après un message) s'ils ne conviennent pas.
export function verifierPapier() {
  const joueurs = joueursDeLaPartie();
  if (!joueurs) return null;
  const { series, parSerie, ecoute, ecriture } = lireParametres();
  if (!(series >= 1 && parSerie >= 1 && ecoute >= 5 && ecriture >= 0)) {
    alert("Réglages incorrects : au moins 1 série d'1 morceau, 5 s d'écoute, 0 s d'écriture.");
    return null;
  }
  return { joueurs, parametres: { series, parSerie, ecoute, ecriture } };
}

// Vérifie joueurs et réglages du mode buzzer. Renvoie null (après un message) s'ils ne conviennent pas.
export function verifierBuzzer() {
  const joueurs = joueursDeLaPartie();
  if (!joueurs) return null;
  const { manches, ecoute } = lireParametres();
  if (!(manches >= 1 && ecoute >= 5)) {
    alert("Réglages incorrects : au moins 1 manche et 5 s d'écoute.");
    return null;
  }
  return { joueurs, parametres: { manches, ecoute } };
}

// ===== Lecture des listes des thèmes cochés (à chaque « jouer ») =====

// Lit une liste. Renvoie ses morceaux, ou une liste vide en expliquant pourquoi dans « lignes »
async function lireUneListe(liste, lignes) {
  try {
    return await spotify.morceauxDeListe(liste.id);
  } catch (erreur) {
    lignes.push(`« ${liste.nom} » : illisible (${erreur.message})`);
    return [];
  }
}

// Rassemble les morceaux des thèmes cochés, sans doublons. Une liste présente dans deux thèmes
// n'est lue qu'une fois. Renvoie la liste des morceaux (éventuellement vide).
export async function lireThemesCoches() {
  const idsCoches = themesCoches();
  const themes = lireThemes().filter((theme) => idsCoches.includes(theme.id));
  const listes = new Map();
  for (const theme of themes) for (const liste of theme.listes) listes.set(liste.id, liste);

  const lignes = [];
  const contenus = [];
  let lues = 0;
  for (const liste of listes.values()) {
    $("etatLecture").textContent = `lecture des listes… ${++lues} / ${listes.size}`;
    contenus.push(await lireUneListe(liste, lignes));
  }
  const { morceaux, doublons } = tirage.rassembler(contenus);
  lignes.push(`${morceaux.length} morceaux différents` + (doublons ? ` (${doublons} doublons retirés)` : ""));
  $("etatLecture").innerText = lignes.join("\n");
  return morceaux;
}
