// =====================================================================
// SPOTIFY : tout ce qui parle à Spotify est ici, et nulle part ailleurs.
// Spotify modifie souvent son interface de programmation : en cas de panne,
// c'est le seul fichier à corriger. Points d'accès vérifiés le 20/12/2026
// dans la documentation officielle (developer.spotify.com).
// =====================================================================

// Identifiant de l'application, à copier depuis le tableau de bord Spotify
// (developer.spotify.com → Dashboard → l'application → Settings → Client ID).
// Ce n'est pas un secret : il peut figurer dans un dépôt public.
export const ID_CLIENT = "48e6b2301a904f7d9afe53367597b5e8";

// Autorisations demandées à l'utilisateur
const AUTORISATIONS = [
  "user-read-playback-state",    // voir les appareils et le morceau en cours
  "user-modify-playback-state",  // lancer, mettre en pause, reprendre
  "playlist-read-private",       // lire les listes de lecture
].join(" ");

const ADRESSE_AUTORISATION = "https://accounts.spotify.com/authorize";
const ADRESSE_JETON = "https://accounts.spotify.com/api/token";
const ADRESSE_API = "https://api.spotify.com/v1";

// Clé de rangement des jetons dans le navigateur (localStorage)
const CLE_JETONS = "tubut.spotify.jetons";
const CLE_VERIFICATEUR = "tubut.spotify.verificateur";
const CLE_ETAT = "tubut.spotify.etat";

// Adresse de retour après la connexion : l'adresse de l'appli elle-même, sans « index.html ».
// Elle doit être inscrite telle quelle dans le tableau de bord Spotify (Redirect URIs) :
//   - en local (Live Server) : http://127.0.0.1:5500/   (jamais « localhost », refusé par Spotify)
//   - sur GitHub Pages       : https://<compte>.github.io/tubut/
export function adresseRetour() {
  return location.origin + location.pathname.replace(/index\.html$/, "");
}

// ===== Connexion (méthode « Authorization Code avec PKCE ») =====
// Principe : l'appli invente un code secret (le « vérificateur »), envoie à Spotify seulement
// son empreinte, puis prouve qu'elle le connaît au moment de recevoir les jetons.
// Cela remplace le mot de passe d'application qu'un serveur garderait : ici, il n'y a pas de serveur.

function texteAuHasard(longueur) {
  const lettres = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const octets = crypto.getRandomValues(new Uint8Array(longueur));
  return Array.from(octets, (o) => lettres[o % lettres.length]).join("");
}

// Empreinte SHA-256, écrite en « base64url » (sans =, avec - et _), comme le veut Spotify
async function empreinte(texte) {
  const resultat = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texte));
  return btoa(String.fromCharCode(...new Uint8Array(resultat)))
    .replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
}

// Envoie l'utilisateur sur la page de connexion de Spotify (on quitte l'appli, puis on y revient)
export async function seConnecter() {
  const verificateur = texteAuHasard(64);
  const etat = texteAuHasard(16);   // vérifié au retour, contre les retours forgés
  localStorage.setItem(CLE_VERIFICATEUR, verificateur);
  localStorage.setItem(CLE_ETAT, etat);

  const parametres = new URLSearchParams({
    client_id: ID_CLIENT,
    response_type: "code",
    redirect_uri: adresseRetour(),
    scope: AUTORISATIONS,
    state: etat,
    code_challenge_method: "S256",
    code_challenge: await empreinte(verificateur),
  });
  location.href = `${ADRESSE_AUTORISATION}?${parametres}`;
}

// Au retour de Spotify, l'adresse contient « ?code=… » : on l'échange contre les jetons.
// Renvoie true si une connexion vient d'aboutir. Lance une erreur si Spotify a refusé.
export async function terminerConnexion() {
  const parametres = new URLSearchParams(location.search);
  const code = parametres.get("code");
  const erreur = parametres.get("error");
  if (!code && !erreur) return false;

  // On retire « ?code=… » de l'adresse, pour ne pas le réutiliser en rechargeant la page
  history.replaceState(null, "", adresseRetour());

  if (erreur) throw new Error(`connexion refusée par Spotify (${erreur})`);
  if (parametres.get("state") !== localStorage.getItem(CLE_ETAT)) {
    throw new Error("retour de connexion inattendu (état différent) : recommencer");
  }

  const reponse = await fetch(ADRESSE_JETON, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: adresseRetour(),
      client_id: ID_CLIENT,
      code_verifier: localStorage.getItem(CLE_VERIFICATEUR),
    }),
  });
  localStorage.removeItem(CLE_VERIFICATEUR);
  localStorage.removeItem(CLE_ETAT);
  if (!reponse.ok) throw new Error(`échec de la connexion (${reponse.status}) ${await reponse.text()}`);
  enregistrerJetons(await reponse.json());
  return true;
}

// Jeton d'accès : valable 1 heure. Jeton de rafraîchissement : en obtient un nouveau sans
// redemander la connexion (valable 180 jours depuis la connexion, selon Spotify).
function enregistrerJetons(donnees) {
  const anciens = lireJetons();
  localStorage.setItem(CLE_JETONS, JSON.stringify({
    acces: donnees.access_token,
    // Spotify ne renvoie pas toujours un nouveau jeton de rafraîchissement : on garde l'ancien
    rafraichissement: donnees.refresh_token ?? anciens?.rafraichissement,
    // Fin de validité, avec une minute de marge
    expireLe: Date.now() + (donnees.expires_in - 60) * 1000,
  }));
}

function lireJetons() {
  return JSON.parse(localStorage.getItem(CLE_JETONS) || "null");
}

export function estConnecte() {
  return lireJetons() !== null;
}

export function seDeconnecter() {
  localStorage.removeItem(CLE_JETONS);
}

async function rafraichir() {
  const jetons = lireJetons();
  const reponse = await fetch(ADRESSE_JETON, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: jetons.rafraichissement,
      client_id: ID_CLIENT,
    }),
  });
  if (!reponse.ok) {
    // Jeton refusé (expiré ou retiré) : il faut se reconnecter
    seDeconnecter();
    throw new Error("connexion Spotify expirée : se reconnecter");
  }
  enregistrerJetons(await reponse.json());
}

async function jetonValide() {
  const jetons = lireJetons();
  if (!jetons) throw new Error("pas connecté à Spotify");
  if (Date.now() > jetons.expireLe) await rafraichir();
  return lireJetons().acces;
}

// ===== Appel générique à l'interface de Spotify =====

// Fonction appelée à chaque appel, pour le journal de la page de test (facultatif)
let journaliser = () => {};
export function surAppel(fonction) { journaliser = fonction; }

async function appel(methode, chemin, corps) {
  const options = {
    method: methode,
    headers: { Authorization: `Bearer ${await jetonValide()}` },
  };
  if (corps !== undefined) {
    options.headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(corps);
  }
  const reponse = await fetch(ADRESSE_API + chemin, options);
  journaliser(`${methode} ${chemin} → ${reponse.status}`);

  // 204 = réussi, sans contenu (cas des commandes de lecture)
  if (reponse.status === 204) return null;
  // Certaines commandes (pause, reprise) répondent « 200 » avec un contenu qui n'est pas du JSON :
  // on ne le lit comme du JSON que s'il en est vraiment
  const texte = await reponse.text();
  let donnees = null;
  try {
    donnees = texte ? JSON.parse(texte) : null;
  } catch {
    if (!reponse.ok) donnees = { error: { message: texte } };
  }
  if (!reponse.ok) {
    const message = donnees?.error?.message || reponse.statusText;
    const erreur = new Error(`Spotify ${reponse.status} : ${message}`);
    erreur.statut = reponse.status;
    erreur.raison = donnees?.error?.reason;   // ex. NO_ACTIVE_DEVICE, PREMIUM_REQUIRED
    throw erreur;
  }
  return donnees;
}

// ===== Appareils de lecture =====

// Liste des appareils où Spotify est ouvert : { id, name, type, is_active… }
export async function appareils() {
  const donnees = await appel("GET", "/me/player/devices");
  return donnees.devices;
}

// ===== Commandes de lecture (compte Premium obligatoire) =====

function suffixeAppareil(appareilId) {
  return appareilId ? `?device_id=${encodeURIComponent(appareilId)}` : "";
}

// Lance un morceau (uri « spotify:track:… ») à une position donnée, en millisecondes
export function lancerMorceau(uri, positionMs, appareilId) {
  return appel("PUT", "/me/player/play" + suffixeAppareil(appareilId),
    { uris: [uri], position_ms: Math.round(positionMs) });
}

// Lance le morceau n° rang (compté à partir de 0) d'une liste de lecture, à une position donnée.
// Sert quand Spotify refuse de donner le contenu de la liste (liste d'un autre utilisateur).
export function lancerDansListe(listeId, rang, positionMs, appareilId) {
  return appel("PUT", "/me/player/play" + suffixeAppareil(appareilId), {
    context_uri: `spotify:playlist:${listeId}`,
    offset: { position: rang },
    position_ms: Math.round(positionMs),
  });
}

export function mettreEnPause(appareilId) {
  return appel("PUT", "/me/player/pause" + suffixeAppareil(appareilId));
}

// Sans précision de morceau, « play » reprend là où la lecture s'était arrêtée
export function reprendre(appareilId) {
  return appel("PUT", "/me/player/play" + suffixeAppareil(appareilId));
}

// Morceau en cours : { item: { name, artists, album, duration_ms… }, progress_ms, is_playing } ou null
export function morceauEnCours() {
  return appel("GET", "/me/player/currently-playing");
}

// ===== Listes de lecture =====

// Extrait l'identifiant d'un lien de partage (https://open.spotify.com/playlist/<id>?si=…)
// ou d'une adresse « spotify:playlist:<id> ». Renvoie null si rien n'est reconnu.
export function extraireIdListe(lien) {
  const trouve = lien.trim().match(/playlist[/:]([A-Za-z0-9]+)/);
  return trouve ? trouve[1] : null;
}

// Description de la liste (nom, propriétaire, nombre d'éléments)
export async function infosListe(listeId) {
  const donnees = await appel("GET", `/playlists/${listeId}`);
  return {
    nom: donnees.name,
    proprietaire: donnees.owner?.display_name,
    // « spotify » : liste créée par Spotify lui-même (« This Is… »), dont le contenu n'est pas fourni
    creeeParSpotify: donnees.owner?.id === "spotify",
    // Spotify a renommé « tracks » en « items » en février 2026 : on accepte les deux
    total: donnees.items?.total ?? donnees.tracks?.total ?? null,
  };
}

// Tous les morceaux d'une liste, par paquets de 100 (le maximum permis).
// On écarte les épisodes de podcast, les fichiers locaux et les morceaux indisponibles.
export async function morceauxDeListe(listeId) {
  const morceaux = [];
  let chemin = `/playlists/${listeId}/items?limit=100&market=from_token`;
  while (chemin) {
    const page = await appel("GET", chemin);
    for (const element of page.items) {
      // Le morceau est rangé sous « item » depuis février 2026 (anciennement « track »)
      const m = element.item ?? element.track;
      if (!m || m.type !== "track" || element.is_local || m.is_playable === false) continue;
      morceaux.push({
        uri: m.uri,
        titre: m.name,
        artistes: m.artists.map((a) => a.name).join(", "),
        dureeMs: m.duration_ms,
        pochette: m.album?.images?.[0]?.url,
        lien: m.external_urls?.spotify,
      });
    }
    // « next » est l'adresse complète de la page suivante : on n'en garde que le chemin
    chemin = page.next ? page.next.replace(ADRESSE_API, "") : null;
  }
  return morceaux;
}
