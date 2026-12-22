# Cahier des charges — TubuT (appli de blind test)

> Usage privé, 6 joueurs maximum, développement dans VS Code.

---

## 1. Objet

Une appli de blind test qui tourne sur une **tablette posée au centre de la table**. La musique vient de **Spotify** (compte Premium de l'organisateur) et elle est tirée au hasard dans des listes de lecture regroupées par **thèmes** (rock, métal, chanson française…).

On choisit l'un des **deux modes de jeu** au début de la partie :

- **Mode papier** (mode classique, par défaut) : l'appli lance les morceaux et gère le minuteur. Les joueurs écrivent leurs réponses sur une feuille, et chaque feuille est corrigée par le joueur suivant. L'appli tient le tableau des scores et fait les totaux.
- **Mode buzzer** : chaque joueur a un buzzer sur la tablette, et c'est le plus rapide qui répond. Ce mode est fait pour les listes de morceaux très connus, où au moins une personne autour de la table peut valider la réponse.

L'organisateur joue aussi : aucun écran ne montre la réponse avant le moment prévu pour la correction.

---

## 2. Architecture

Même esprit que RepeR :

- **Page web statique**, en HTML / CSS / JavaScript purs, sans cadriciel ni compilation.
- Fichiers : `index.html`, `css/charte.css`, `css/style.css`, `js/app.js` (plus `js/spotify.js` pour isoler tout ce qui touche à Spotify).
- **Hébergement sur GitHub Pages**, avec ajout à l'écran d'accueil de la tablette.
- **Données stockées sur l'appareil** (localStorage ou Dexie) : thèmes, joueurs, paramètres, scores. Rien n'est envoyé ailleurs que vers Spotify.
- Bibliothèques éventuelles en version figée via jsDelivr.

### 2.1 Spotify

- Compte développeur Spotify avec une application en **« Personal tier »** (anciennement « Development Mode »). Il faut un compte Premium, un seul identifiant client par développeur et 5 utilisateurs autorisés au maximum. Seul le compte de l'organisateur se connecte, donc ces limites ne gênent pas.
- **Authentification : Authorization Code avec PKCE**. Ce flux fonctionne entièrement dans le navigateur, sans serveur. L'adresse de redirection est l'adresse GitHub Pages de l'appli.
- Autorisations demandées : `user-read-playback-state`, `user-modify-playback-state`, `playlist-read-private`.
- **Lecture** : l'appli ne lit pas l'audio elle-même. Elle **pilote l'application Spotify** installée sur la tablette, ou une enceinte connectée, via l'interface de programmation « Player » : lancer un morceau à une position donnée, mettre en pause, reprendre. Le lecteur intégré au navigateur n'est pas utilisable sur mobile.
- **Lecture des listes** : `GET /playlists/{id}/items`, avec pagination (100 éléments par requête).
- ⚠️ Spotify modifie régulièrement son interface de programmation. Il faut vérifier chaque point d'accès dans la documentation « Personal » avant de coder, et regrouper tous les appels dans `spotify.js` pour pouvoir les corriger facilement.

---

## 3. Écrans

### 3.1 Connexion
- Bouton « Se connecter à Spotify ».
- Une fois connecté, l'écran indique l'appareil de lecture actif. Si aucun appareil n'est actif, un message invite à ouvrir Spotify sur la tablette.

### 3.2 Thèmes (configuration, faite une fois)
- Liste des thèmes, chacun avec :
  - un nom (ex. « Rock ») ;
  - une ou plusieurs adresses de listes de lecture Spotify (on colle le lien de partage, l'appli en extrait l'identifiant).
- Actions : ajouter, renommer, supprimer un thème, et ajouter ou retirer une liste.
- Une fois une liste ajoutée, l'appli affiche le nombre de morceaux trouvés, ce qui permet de contrôler que la lecture fonctionne.
- Conseil, rappelé à l'écran : utiliser de grandes listes créées par d'autres utilisateurs, pour que l'organisateur ne connaisse pas leur contenu.

### 3.3 Joueurs
- De 2 à 6 joueurs.
- Pour chaque joueur, un nom et une couleur, choisie dans une palette de 6 couleurs bien distinctes.
- Les joueurs sont mémorisés d'une partie à l'autre, mais on peut les modifier.

### 3.4 Paramètres de la partie
- **Mode de jeu : Papier ou Buzzer**, à choisir en premier.
- Thèmes cochés pour cette partie (un ou plusieurs).
- Nombre de morceaux : en mode papier, nombre de séries et nombre de morceaux par série (ex. 2 séries de 10) ; en mode buzzer, nombre de manches (ex. 10 / 20 / 30) ; le « score à atteindre » est écarté (décision du 22/12/2026).
- Durée d'écoute par morceau (ex. 30 s), avec un minuteur affiché à l'écran.
- Démarrage du morceau : position aléatoire, en évitant les 15 premières secondes et la dernière minute.

### 3.5 Jeu (écran principal) — voir §4 (mode papier) et §5 (mode buzzer)
### 3.6 Fin de partie
- Classement final.
- Liste des morceaux joués (titre, artiste), avec lien vers Spotify.
- Boutons « Rejouer » (mêmes joueurs, mêmes thèmes) et « Accueil ».

---

## 4. Mode papier

### 4.1 Écoute d'une série
1. L'appli tire le morceau n° 1 et lance la lecture. L'écran affiche en grand le **numéro du morceau** (pour que chacun sache sur quelle ligne de sa feuille écrire) et le **minuteur**.
2. Quand le minuteur arrive à zéro, la musique se met en pause, et un court temps (ex. 5 s) est laissé pour finir d'écrire.
3. L'appli passe automatiquement au morceau suivant.
4. Pendant toute la série, on dispose des boutons **Pause** (ex. pour une interruption) et **Réécouter** (relance le même morceau, sans le révéler).
5. Aucun titre ni artiste n'est affiché pendant la série.

### 4.2 Correction de la série
1. À la fin de la série, chaque joueur passe sa feuille à son voisin.
2. L'appli affiche les réponses **une par une** : numéro, titre, artiste, pochette. On peut réécouter un extrait de chaque morceau.
3. Pour chaque morceau, le correcteur entre les points de la feuille qu'il corrige, dans une **grille joueurs × morceaux** :
   - par défaut, de simples cases « 0 / 1 », un appui sur la case suffisant pour changer la valeur ;
   - le barème (artiste et titre comptés séparément ou non) reste à trancher, voir §9, point 2.
4. Les **totaux sont calculés automatiquement**, pour la série et pour la partie.
5. Les points restent modifiables jusqu'à ce qu'on lance la série suivante.

### 4.3 Tableau des scores
- Il est accessible à tout moment, sauf pendant l'écoute.
- On y voit le classement, le total par joueur et le détail par série.

---

## 5. Mode buzzer

### 5.1 Disposition de l'écran de jeu
- Les **buzzers des joueurs** sont répartis sur les bords de l'écran : de grandes zones colorées avec le nom du joueur, orientées vers sa place autour de la table.
- Au centre : numéro de la manche, thème (affiché ou non, voir §9), temps restant, scores.
- Aucun titre ni artiste n'est affiché pendant la manche.

### 5.2 Séquence

1. **Lancement** : l'appli tire un morceau, puis lance la lecture à une position aléatoire. Les buzzers sont **actifs**.
2. **Buzz** : un joueur appuie sur son buzzer.
   - La **musique se met en pause**.
   - Le buzzer appuyé passe **en surbrillance**. Tous les autres sont **verrouillés**.
   - Le buzzer activé **se divise en deux** : **V** (bonne réponse) à gauche, **X** (mauvaise réponse) à droite.
3. Le joueur donne sa réponse à voix haute, puis la table appuie sur **V** ou **X**.
4. **V — bonne réponse** :
   - le joueur gagne **1 point** ;
   - la réponse s'affiche (titre, artiste, pochette) ;
   - la manche est terminée, et un bouton « Manche suivante » apparaît.
5. **X — mauvaise réponse** :
   - la **chanson reprend** là où elle s'était arrêtée ;
   - le buzzer de ce joueur devient **inactif** (grisé) jusqu'à la fin de la manche ;
   - les buzzers des autres joueurs encore en jeu redeviennent actifs.
6. **Fin de manche sans gagnant**, dans deux cas :
   - tous les joueurs ont été éliminés (X) ;
   - la durée d'écoute maximale est atteinte (ou le morceau se termine).
   Dans ces deux cas, la réponse s'affiche, personne ne marque de point, et le bouton « Manche suivante » apparaît.

### 5.3 Règles techniques des buzzers
- **Le premier contact l'emporte** : on utilise l'événement `pointerdown`, et dès le premier, tous les autres buzzers sont verrouillés dans le même traitement. Il faut tester avec plusieurs doigts posés en même temps.
- On empêche le zoom et le défilement de la page, ainsi que le menu ouvert par un appui long.
- Quand un buzzer se divise en V / X, il faut ignorer l'appui qui l'a activé, pour éviter un « V » déclenché par erreur.
- **Retour visuel** immédiat sur le buzzer. On pourra ajouter un son court plus tard (voir §9).
- Garder l'écran allumé pendant la partie (Wake Lock API).

### 5.4 Règles de score

| Événement | Effet |
|---|---|
| V | +1 point pour le joueur (depuis le 22/12/2026 : +1 pour l'artiste ou le titre, +2 pour les deux) |
| X | Le joueur ne peut plus buzzer jusqu'à la fin de la manche, sans perdre de point |
| Personne ne trouve | Aucun point |

Une petite option « Annuler la dernière action » sur l'écran de jeu serait utile, pour corriger un appui sur V ou X fait par erreur.

---

## 6. Tirage des morceaux (les deux modes)
- On rassemble les morceaux de toutes les listes des thèmes cochés, en supprimant les doublons.
- Le tirage est aléatoire, **sans remise sur toute la partie**.
- On écarte les éléments qui ne sont pas des morceaux (épisodes de podcast) ainsi que les morceaux non disponibles.

---

## 7. Charte graphique

Reprendre la charte de RepeR : polices **Roboto** et **Dosis**, interface en noir et blanc, titres en blanc sur fond noir.

Exceptions, propres à ce jeu :
- les **couleurs des joueurs** sur les buzzers ;
- le **vert pour V** et le **rouge pour X**.

---

## 8. Données stockées sur l'appareil

- `themes` : identifiant, nom, liste des identifiants de listes de lecture.
- `joueurs` : identifiant, nom, couleur.
- `parametres` : dernières valeurs utilisées.
- `partie_en_cours` : mode, morceaux tirés, grille des points ; sauvegardée après chaque morceau, pour pouvoir reprendre si la page se recharge.
- Jeton Spotify : jeton d'accès et jeton de rafraîchissement.

---

## 9. Points ouverts (à trancher)

1. ~~Qui juge la réponse ?~~ **Tranché** : en cas de doute, on joue en mode papier (§4). Le mode buzzer est réservé aux listes de morceaux très connus, où la table peut valider elle-même.
2. **Mode papier tranché (21/12/2026)** : barème 0 / 1 / 2 (1 = artiste ou titre, 2 = les deux). **Mode buzzer tranché (22/12/2026)** : même barème, le buzzer appuyé se divise en +1 / +2 / X. Question d'origine : **Que faut-il trouver ?** Le titre, l'artiste, ou les deux ? Faut-il un barème à 2 niveaux (1 point pour l'artiste, 2 pour le titre et l'artiste) ? En mode papier, la grille de correction passerait de « 0 / 1 » à « 0 / 1 / 2 ». En mode buzzer, le V se diviserait en « V1 » et « V2 ».
3. ~~Afficher le thème de la manche pendant l'écoute ?~~ **Tranché (22/12/2026)** : non.
4. **Son de buzzer** : oui ou non. Attention : il ne doit pas se mélanger avec la musique Spotify.
5. **Pénalité en cas de X** : actuellement aucune, en dehors de l'exclusion pour la manche.

---

## 10. En réserve — Mode cartes à QR code (façon Hitster)

Non prévu pour la première version.

- Cartes imprimées : au recto, un QR code ; au verso, la catégorie ou l'année pour ranger la carte.
- Le QR code ouvre l'appli avec l'identifiant du morceau (ex. `…/index.html#t=<id_spotify>`), et l'appli lance la lecture sans rien afficher.
- Limite identifiée : celui qui fabrique les cartes connaît leur contenu.
- Si on y revient : l'année fournie par Spotify est souvent celle d'une réédition. Il faudra soigner la liste de départ ou recouper avec MusicBrainz.

---

## 11. Étapes de développement proposées

1. Connexion Spotify (PKCE), puis lancer, mettre en pause et reprendre un morceau à une position donnée. **C'est le test de faisabilité à faire en premier.**
2. Lecture d'une liste de lecture, puis tirage aléatoire.
3. **Mode papier** : série avec minuteur, phase de correction, grille des points avec totaux automatiques.
4. Gestion des thèmes et des joueurs, choix du mode en début de partie.
5. **Mode buzzer** : verrouillage, division V / X, exclusion après un X.
6. Fin de partie, sauvegarde de la partie en cours.
7. Finitions : charte, maintien de l'écran allumé, annulation de la dernière action.
