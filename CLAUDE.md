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
doit rester compréhensible et maintenable par lui. Projet frère : **RepeR** (même esprit, même charte).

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
- Structure : `index.html`, `css/charte.css`, `css/style.css`, `js/app.js`, `js/spotify.js`, `polices/`.
- **Contournement du cache** : `index.html` charge `css/charte.css?v=N`, `css/style.css?v=N` et
  `js/app.js?v=N`. Augmenter `N` à chaque modification du CSS ou du JS (un seul numéro commun).
  Version actuelle : **2**.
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

Reprise de RepeR : valeurs dans `css/charte.css` (variables CSS) ; `css/style.css` les utilise et
n'écrit **jamais** une couleur, une police ou une épaisseur de trait en dur.
- Fond blanc, encre noire ; polices **Roboto Condensed** (texte 400, titres 600) et **Dosis** (boutons,
  étiquettes), fichiers dans `polices/` (licence SIL OFL), jamais chargées depuis un site extérieur.
- Boutons : pastille noire, texte blanc, minuscules, couleurs inversées au toucher. Grand trait noir
  de 4 points sous l'en-tête. Texte un peu plus grand que RepeR (tablette sur la table).
- Exceptions propres au jeu : **couleurs des joueurs** (palette de 6, à définir), **vert pour V**
  (`--bonne-reponse`) et **rouge pour X** (`--mauvaise-reponse`).

## État d'avancement

Fait :
1. **(20/12/2026)** Test de faisabilité (`index.html` actuel = page de test) : connexion PKCE, choix de
   l'appareil, lancer un morceau à une position, pause, reprise, lecture d'une liste (à soi et d'un autre
   utilisateur), tirage au hasard et révélation. Tout fonctionne sur PC (Firefox + application Spotify).
   Le tirage de la page de test est **avec remise** (même morceau possible deux fois de suite).

À faire, dans l'ordre du cahier des charges (§11) :
2. Lecture des listes et tirage **sans remise sur toute la partie**, doublons retirés (§6).
3. Mode papier : série avec minuteur, correction, grille des points et totaux.
4. Thèmes et joueurs, choix du mode en début de partie.
5. Mode buzzer : verrouillage, division V / X, exclusion après un X.
6. Fin de partie, sauvegarde de la partie en cours.
7. Finitions : charte, écran maintenu allumé, annulation de la dernière action.

Reste à tester : la tablette Android (Chrome + application Spotify).
