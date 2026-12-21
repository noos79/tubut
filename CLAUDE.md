# TubuT (blind test) — consignes pour Claude Code

## Le projet

Application web de blind test, pour un usage privé (6 joueurs au plus), sur une **tablette posée au
centre de la table**. La musique vient de **Spotify** (compte Premium de l'organisateur), tirée au
hasard dans des listes de lecture regroupées par thèmes. Deux modes : **papier** (réponses écrites,
correction par le voisin, l'appli tient les scores) et **buzzer** (le plus rapide répond, V / X).

Le cahier des charges complet est dans `cahier-des-charges-TubuT.md` : s'y reporter avant chaque étape.

**Nom de l'application : TubuT.** Noms techniques en minuscules : `tubut` (dépôt GitHub et adresse
GitHub Pages, préfixe des clés de stockage `tubut.`).

Le propriétaire du projet (Niko) a des bases très légères en programmation. L'objectif est d'obtenir
rapidement une application qui fonctionne ; l'apprentissage se fait ailleurs. Mais chaque modification
doit rester compréhensible et maintenable par lui. Projet frère : **RepeR** (même esprit, charte différente depuis le 21/12/2026).

**Principe directeur : une application simple, utilisable autour d'une table** : gros boutons, peu de
choix pendant la partie, aucune réponse visible avant le moment prévu (l'organisateur joue aussi).

## Règles de travail

- **Langue** : tout en français — échanges, commentaires dans le code, noms de variables et de fonctions,
  messages affichés, messages de validation Git. Éviter les anglicismes.
- **Expliquer** chaque modification : ce qui change, dans quels fichiers, et pourquoi. Introduire les notions
  nouvelles en quelques phrases simples.
- **Faire exactement ce qui est demandé.** Si une amélioration supplémentaire semble utile, la proposer
  d'abord au lieu de la faire.
- **Signaler** les incohérences, les risques et les limites d'une solution, même si elles n'ont pas été
  demandées.
- **Demander avant de valider et d'envoyer** sur GitHub. Messages de validation courts et descriptifs.
- Le dépôt sera **public** : jamais de jeton Spotify, de secret ni de donnée personnelle dans le code.
  L'identifiant client Spotify (`ID_CLIENT`) n'est pas un secret et peut y figurer.

## Choix techniques (ne pas en changer sans le proposer)

- HTML, CSS et JavaScript simples, **sans cadriciel ni étape de compilation**. Modules ES (`type="module"`).
- Bibliothèques éventuelles depuis jsDelivr, **versions figées**. Aucune pour l'instant.
- Hébergement prévu : GitHub Pages (`https://<compte>.github.io/tubut/`), ajout à l'écran d'accueil.
- Tests en local avec l'extension VS Code Live Server, **toujours par `http://127.0.0.1:5500/`**
  (Spotify refuse `localhost`).
- Structure : `index.html`, `css/charte.css`, `css/style.css`, `js/app.js`, `js/spotify.js` (tout ce qui
  parle à Spotify), `js/tirage.js` (rassemblement des listes et tirage, sans Spotify), `polices/`.
- **Contournement du cache** : `index.html` charge `css/charte.css?v=N`, `css/style.css?v=N` et
  `js/app.js?v=N`, et `app.js` importe `./spotify.js?v=N` et `./tirage.js?v=N` (sinon le navigateur
  peut garder l'ancienne copie d'un module). Augmenter `N` partout à chaque modification du CSS ou du
  JS (un seul numéro commun). Version actuelle : **9**.
- Appareils cibles : **tablette Android (Chrome)** pour le jeu ; PC Windows pour les essais.

## Spotify (vérifié dans la documentation officielle le 20/12/2026)

Spotify modifie souvent son interface de programmation : **tout appel à Spotify passe par
`js/spotify.js`**, et chaque point d'accès est revérifié dans la documentation avant d'être utilisé.

- Application créée dans le tableau de bord Spotify, palier **« Personal »** (compte Premium obligatoire,
  5 utilisateurs autorisés au plus ; plus de case « Web API » à cocher depuis 2026).
- **Adresses de retour** inscrites dans le tableau de bord : l'adresse de la page sans `index.html`
  (`adresseRetour()`), avec la barre oblique finale ; correspondance exacte (sauf le port en local).
  Live Server : `http://127.0.0.1:5500/` ; GitHub Pages : à ajouter à la mise en ligne.
- **Connexion : Authorization Code avec PKCE**, sans serveur. Jetons dans `localStorage`
  (`tubut.spotify.jetons`) : accès 1 h, renouvelé automatiquement ; rafraîchissement 180 jours.
- Autorisations : `user-read-playback-state`, `user-modify-playback-state`, `playlist-read-private`.
- **Lecture** : l'appli pilote l'application Spotify (tablette, PC ou enceinte) ; elle ne joue pas le son.
  `PUT /me/player/play` (`uris`, `position_ms`, `device_id`), `PUT /me/player/pause`, reprise par
  `PUT /me/player/play` sans contenu, `GET /me/player/devices`, `GET /me/player/currently-playing`.
  L'ordre d'exécution de ces commandes n'est pas garanti par Spotify : retenir soi-même le morceau tiré
  plutôt que de le redemander juste après.
- Pause et reprise répondent parfois **200 avec un contenu qui n'est pas du JSON** : `appel()` ne lit le
  JSON que s'il en est vraiment.
- **Listes** : `GET /playlists/{id}/items` (100 par page, `next`), morceau sous `item` (anciennement
  `track`) ; `GET /playlists/{id}` : total sous `items.total` (anciennement `tracks.total`).
  **Vérifié le 20/12/2026 : le contenu des listes d'autres utilisateurs est lisible.** Les listes créées
  par Spotify lui-même (« This Is… ») sont **inutilisables** (testé le 20/12/2026 : ni contenu ni nombre
  de morceaux fournis) : à refuser avec un message clair à l'ajout d'une liste dans un thème.
  Plan de secours prêt si cela changeait : `lancerDansListe` (lecture par n° dans la liste, titre connu
  ensuite par `currently-playing`).

## Charte graphique

**Cyberpunk** (décision du 21/12/2026, inspirée d'une planche « chara design » de Niko) : fond noir,
cyan et jaune, **magenta au minimum**. Traits **nets, sans halo**. Valeurs dans `css/charte.css`
(variables CSS) ; `css/style.css` les utilise et n'écrit **jamais** une couleur, une police ou une
épaisseur de trait en dur. Les variables portent un **rôle** (`--fond`, `--encre`, `--accent`,
`--accent-2`, `--accent-rare`…) et non une couleur : une **version « plein soleil »** (prévue, couleurs
en gros inversées, à adapter) n'aura qu'à changer leurs valeurs.
- Polices dans `polices/` (licence SIL OFL), jamais chargées depuis un site extérieur : **Goldman**
  (400, 700 ; titres, étiquettes, boutons) et **Share Tech Mono** (texte). OCR A Extended, souhaitée
  pour le texte, appartient à Monotype : impossible à diffuser dans un dépôt public.
- Bandeau de titre jaune, texte noir en capitales précédé de « >> », coin inférieur droit coupé.
- Titres de section : texte jaune sous un trait fin jaune, segment épais jaune au départ.
- Boutons : **rectangles** (pas d'arrondi) cyan, **coin inférieur droit coupé** (à l'essai, 21/12/2026),
  texte noir, minuscules ; jaune au toucher. **Alignés à droite** (`.ligne`).
- Boutons, listes déroulantes et champs : **même hauteur** (`--hauteur-commande`).
- Champs : texte clair, trait gris dessous ou autour, cyan pendant la saisie.
- **Jamais de texte blanc sur une couleur vive** : texte noir (`--encre-sur-accent`).
- Couleurs propres au jeu : **vert vif pour V** (`--bonne-reponse`), **rouge vif pour X**
  (`--mauvaise-reponse`) ; **joueurs et buzzers** : palette « années 70 » (`--joueur-1` à `--joueur-6` :
  orange brûlé, avocat, denim, prune, saumon, puis **moutarde en dernier**, trop proche du jaune de la
  charte), texte noir dessus.

## État d'avancement

Fait :
1. **(20/12/2026)** Test de faisabilité (`index.html` actuel = page de test) : connexion PKCE, choix de
   l'appareil, lancer un morceau à une position, pause, reprise, lecture d'une liste (à soi et d'un autre
   utilisateur), tirage au hasard et révélation. Tout fonctionne sur PC (Firefox + application Spotify).
   Vérifié aussi sur la tablette Android (Chrome + application Spotify), depuis GitHub Pages.
2. **(20/12/2026, à tester)** Tirage (`js/tirage.js`, bloc « tirage » de la page de test) : plusieurs
   listes (un lien par ligne), listes créées par Spotify refusées (propriétaire `spotify`), doublons
   retirés (même adresse Spotify, ou même titre et même premier artiste une fois retirés accents,
   « - Remastered… », « (Live) », « […] »), puis paquet **mélangé une fois** et distribué dans l'ordre
   (sans remise sur toute la partie). Le morceau tiré est retenu par l'appli (« révéler » ne le
   redemande pas à Spotify). Position de départ : entre 15 s et 1 min avant la fin.
   **(21/12/2026)** Deux pages (`ecranPreparation`, `ecranJeu` : un seul `<main class="ecran">` visible,
   via `hidden`, `montrerPage`) : préparation (connexion, appareil, listes, essai d'un morceau, journal),
   puis « jouer » (actif une fois le tirage préparé) → jeu (morceau suivant, révéler, pause, reprise ;
   « préparation » pour revenir). « Morceau suivant » cache la réponse précédente (`masquerReponse`) :
   carré « ? » en Goldman à la place de la pochette, trait d'environ 15 caractères à la place du titre
   et des artistes, jusqu'à « révéler ».

3. **(21/12/2026, à tester)** **Mode papier** (cahier des charges §4) :
   - Préparation : bloc « joueurs » **provisoire** (un nom par ligne, 2 à 6, couleurs `--joueur-1`… dans
     l'ordre ; vrai écran Joueurs à l'étape 4) et bloc « partie » (séries × morceaux, durée d'écoute,
     temps d'écriture ; par défaut 2 × 10, 30 s, 5 s). Mémorisés dans `localStorage` (`tubut.joueurs`,
     `tubut.parametres`). « jouer » vérifie qu'il y a assez de morceaux ; chaque partie remélange le
     paquet. Une partie en cours : « revenir à la partie », ou « jouer » la recommence après confirmation.
   - Écoute (`vueEcoute`) : n° du morceau en grand, carré « ? », minuteur (cyan ; magenta pendant
     l'écriture). Fin du minuteur → pause, temps d'écriture, morceau suivant automatique. « pause » arrête
     minuteur et musique. **« réécouter » relance l'extrait depuis sa position de départ, le minuteur
     continue** (décision du 21/12/2026) ; grisé pendant l'écriture. Échec du lancement : tout reste en
     pause, « reprendre » réessaie. « préparation » met la série en pause.
   - Correction (`vueCorrection`) : réponses une par une (précédente / suivante, réécouter, pause),
     **grille joueurs × morceaux, barème 0 / 1 / 2** (décision du 21/12/2026 : 1 = artiste ou titre,
     2 = les deux ; un appui fait tourner 0 → 1 → 2 → 0), totaux de la série et de la partie, scores
     (rang, détail par série, total ; ex aequo = même rang). Points modifiables jusqu'à « série
     suivante » (confirmation). Dernière série : « terminer la partie » → classement final (`vueFin`).
   - **Écran maintenu allumé** (Wake Lock) pendant toute la partie, redemandé au retour au premier plan.
   - **Entraînement** (`vueEntrainement`, bouton à côté de « jouer », 21/12/2026) : comme l'ancienne page
     de test, sans joueurs, minuteur ni points. « morceau suivant » cache la réponse (carré « ? », trait
     d'environ 15 caractères à la place du titre et des artistes, `masque`) jusqu'à « révéler » ; pause,
     reprendre. Une partie inachevée est abandonnée (après confirmation) : les deux se disputeraient la
     lecture Spotify.
   - Limite : la partie n'est **pas encore sauvegardée** (étape 6) : recharger la page la perd.

À faire, dans l'ordre du cahier des charges (§11) :
4. Thèmes et joueurs, choix du mode en début de partie.
5. Mode buzzer : verrouillage, division V / X, exclusion après un X.
6. Fin de partie, sauvegarde de la partie en cours.
7. Finitions : annulation de la dernière action (charte et écran allumé : faits).

**Bandeau du titre joué (20/12/2026)** : Android affiche en haut de l'écran un bandeau avec le titre du
morceau joué par Spotify (on voit la réponse). **Constaté sur le téléphone, pas sur la tablette** (21/12/2026) :
sans conséquence pour le jeu sur la tablette. À surveiller si un autre appareil est utilisé ; pistes :
notifications de Spotify, mode « Ne pas déranger », plein écran, lecture sur un autre appareil.
