// =====================================================================
// TIRAGE DES MORCEAUX (cahier des charges §6)
// Rassembler les morceaux de plusieurs listes, retirer les doublons,
// puis tirer au hasard SANS REMISE : un morceau joué ne revient plus
// avant la fin de la partie. Ce fichier ne parle pas à Spotify.
// =====================================================================

// Début et fin de morceau à éviter pour la position de départ (§3.4), en millisecondes
const EVITER_DEBUT = 15_000;
const EVITER_FIN = 60_000;

// Clé qui sert à reconnaître deux fois « le même morceau », même s'il vient de deux albums
// (l'original et une compilation ont deux adresses Spotify différentes) :
// minuscules, sans accents, sans ce qui suit « - » ni ce qui est entre parenthèses ou crochets
// (« - Remastered 2011 », « (Live) », « [Radio Edit] »…), plus le premier artiste.
function cleDeComparaison(morceau) {
  const simplifier = (texte) => texte
    .toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")   // retire les accents
    .replace(/\s-\s.*$/, "")                           // retire « - Remastered… »
    .replace(/[([].*?[)\]]/g, "")                      // retire (…) et […]
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  const premierArtiste = morceau.artistes.split(",")[0];
  return `${simplifier(morceau.titre)}|${simplifier(premierArtiste)}`;
}

// Réunit les morceaux de plusieurs listes en retirant les doublons.
// Renvoie { morceaux, doublons } : doublons = nombre de morceaux écartés.
export function rassembler(listesDeMorceaux) {
  const dejaVus = new Set();
  const morceaux = [];
  let doublons = 0;
  for (const liste of listesDeMorceaux) {
    for (const morceau of liste) {
      const cle = cleDeComparaison(morceau);
      if (dejaVus.has(morceau.uri) || dejaVus.has(cle)) {
        doublons++;
        continue;
      }
      dejaVus.add(morceau.uri);
      dejaVus.add(cle);
      morceaux.push(morceau);
    }
  }
  return { morceaux, doublons };
}

// Mélange une copie de la liste (méthode de Fisher-Yates : chaque ordre a la même chance)
function melanger(liste) {
  const copie = [...liste];
  for (let i = copie.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copie[i], copie[j]] = [copie[j], copie[i]];
  }
  return copie;
}

// Prépare un tirage : les morceaux sont mélangés une fois pour toutes, puis distribués
// dans cet ordre, comme un paquet de cartes. Objet simple, facile à sauvegarder plus tard (étape 6).
export function creerTirage(morceaux) {
  return { ordre: melanger(morceaux), suivant: 0 };
}

// Morceau suivant du paquet, ou null s'il n'en reste plus
export function tirer(tirage) {
  if (tirage.suivant >= tirage.ordre.length) return null;
  return tirage.ordre[tirage.suivant++];
}

export function restants(tirage) {
  return tirage.ordre.length - tirage.suivant;
}

// Position de départ au hasard : entre 15 s après le début et 1 min avant la fin.
// Morceau trop court pour cela : départ au début.
export function positionAuHasard(dureeMs) {
  const marge = dureeMs - EVITER_DEBUT - EVITER_FIN;
  return marge > 0 ? EVITER_DEBUT + Math.random() * marge : 0;
}
