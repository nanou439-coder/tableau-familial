# Notre maison

PWA familiale sans framework ni dépendance front-end. Profils **Eliott**,
**Lucie** et **Maman**, routines individuelles, portraits illustrés issus
de la maquette et optimisés pour le cache, listes fixes et sauvegarde sur la
tablette. Les listes peuvent, en option, être gérées depuis **Google Tasks**
(voir plus bas). Google Keep n'est pas utilisé : son API est réservée aux
comptes Google Workspace.

## Utilisation et déploiement

1. Le site est publié par **GitHub Pages** depuis la branche `main` du
   dépôt `nanou439-coder/tableau-familial` : chaque `git push` met en ligne
   la nouvelle version sur <https://nanou439-coder.github.io/tableau-familial/>
   (en une à deux minutes) via le workflow
   [pages.yml](./.github/workflows/pages.yml), qui donne automatiquement une
   nouvelle version au cache hors ligne (`CACHE` dans [sw.js](./sw.js)).
   Le dépôt est public : ne jamais y mettre la clé Google Tasks.
2. Ouvrir l'adresse sur la tablette avec une connexion active. Attendre
   « Prêt hors ligne », puis vérifier en mode avion après rechargement.
3. Utiliser « Installer l'application » dans un navigateur compatible,
   ou « Ajouter à l'écran d'accueil » sur iPad. Les menus varient selon
   le système et sa version.

Ne pas ouvrir simplement le fichier HTML par double-clic : `file://` ne
permet pas l'installation et le cache du service worker. HTTP sur une
adresse réseau locale ne suffit pas non plus ; l'exception localhost
ne concerne que la machine qui ouvre l'application.

Aucune compilation nécessaire. Pour tester sur un ordinateur disposant de
Python, exécuter `python -m http.server 8080` dans ce dossier et ouvrir
`http://localhost:8080`. Ne pas installer Python pour utiliser la PWA :
c'est seulement une option de serveur de développement.

## Configuration

Modifier [config.js](./config.js) pour les libellés ou les exemples des
listes parent. Garder les identifiants `id` stables pour conserver les
coches. Pour changer les enfants, leurs identifiants sont également
utilisés dans [state.js](./state.js) : cette version est prévue pour
Eliott et Lucie, pas pour un nombre arbitraire de profils.
L'identifiant interne `elliot` est conservé pour ne pas perdre les coches
existantes ; seul le prénom affiché est corrigé.

Les routines sont réinitialisées au changement de **date locale de la
tablette**, à la reprise et au chargement. Si la page reste visible, la
vérification se fait toutes les 30 secondes et à chaque interaction.
Régler correctement la date et le fuseau de la tablette.
La réinitialisation manuelle, après confirmation, ne touche que l'enfant
actif. Les coches de Maman restent jusqu'à décochage.

Le suivi utilise `localStorage` : sans Google Tasks, pas de compte, pas de
serveur de données, pas de synchronisation entre appareils. Effacer les données du site
efface les coches. Le mode privé peut limiter ou supprimer la persistance.
Une erreur de stockage est affichée : une coche visible ne garantit pas
la sauvegarde si cet avertissement est présent.

## Google Tasks (optionnel)

Les tâches se modifient depuis l'application Google Tasks (téléphone,
Gmail, Agenda) et s'affichent sur le tableau. Un petit script Google Apps
Script, exécuté sous votre compte, sert de pont : la tablette n'a pas besoin
de se connecter à Google.

| Liste Google Tasks | Section du tableau | Coches |
| --- | --- | --- |
| Eliott – Matin / Soir / Autres tâches | Routines d'Eliott | Locales, remises à zéro chaque jour |
| Lucie – Matin / Soir / Autres tâches | Routines de Lucie | Locales, remises à zéro chaque jour |
| Maman – Ménage / Courses / À faire | Coin de Maman | Synchronisées avec Google Tasks |

Pour les enfants, Google Tasks fournit seulement la liste des tâches ; une
tâche cochée dans Google Tasks disparaît du tableau. Pour Maman, cocher sur
le tableau ou dans Google Tasks revient au même. Les tâches terminées
restent visibles (barrées) jusqu'à la fin de la journée.

Installation :

1. Ouvrir <https://script.google.com>, créer un projet, puis coller le
   contenu de [google-apps-script/Code.gs](./google-apps-script/Code.gs).
2. Remplacer `REMPLACER-PAR-UNE-CLE-SECRETE` par une longue phrase
   aléatoire.
3. Dans « Services », ajouter **Google Tasks API**. Si le bouton ne
   réagit pas : « Paramètres du projet » › cocher « Afficher le fichier
   manifeste appsscript.json », puis remplacer ce fichier par
   [google-apps-script/appsscript.json](./google-apps-script/appsscript.json).
4. « Déployer » › « Nouveau déploiement » › type **Application Web** :
   exécuter en tant que **Moi**, accès **Tout le monde**. Autoriser
   l'accès (Google affiche « application non vérifiée » : c'est votre
   propre script, choisir « Paramètres avancés » puis continuer).
5. Copier l'URL se terminant par `/exec` dans `googleTasks.url` de
   [config.js](./config.js), puis publier.
6. Sur la tablette, appuyer sur « Connecter Google Tasks » et saisir la
   clé. Elle est enregistrée uniquement sur cet appareil, jamais dans le
   site publié. Le bouton réapparaît si la clé est refusée.

À la première synchronisation, les neuf listes sont créées dans Google
Tasks avec les tâches par défaut. Les listes existantes sont reconnues
par leur titre exact : ne pas les renommer. La synchronisation se fait au
chargement, chaque minute tant que l'écran est affiché, à la reprise de la tablette et avec le
bouton « Synchroniser ». Hors ligne, la dernière version reçue reste
affichée et les coches de Maman sont envoyées au retour du réseau.
Après une modification de `Code.gs`, utiliser « Gérer les déploiements »
› modifier › « Nouvelle version » pour conserver la même URL.

Limites à connaître :

- Les échanges avec Google sont chiffrés (HTTPS). L'adresse du script
  seule ne suffit pas : sans la clé, il refuse toute demande. Quelqu'un
  ayant accès à la tablette déverrouillée peut en revanche voir les
  listes. Pour révoquer la clé, la changer dans `Code.gs`, déployer une
  nouvelle version et la ressaisir sur la tablette.
- Google Tasks ne permet pas de partager une liste avec un autre compte.
- Les coches locales de Maman faites avant la connexion ne sont pas
  reprises.

## Mode kiosque

Le bouton « Plein écran » est proposé si le navigateur expose cette
fonction. Le manifeste demande un affichage sans barre de navigation
(`standalone`) lorsque l'application est installée. Cela **ne verrouille
pas la tablette**.

- Android : utiliser l'épinglage d'application, si disponible dans les
  réglages de sécurité. Le nom et la procédure dépendent du fabricant.
- iPad : activer l'Accès guidé dans Accessibilité, ouvrir l'application,
  puis démarrer une session avec le raccourci prévu par le système.
- Un véritable kiosque administré peut demander un outil dédié.

Le profil de Maman est accessible librement : il ne s'agit pas d'une séparation
sécurisée. Aucun maintien forcé de l'écran allumé ni verrouillage du système
n'est implémenté. Ajuster la veille selon les réglages de la tablette.

## Mises à jour

Publier par `git push` : la publication remplace `CACHE` dans
[sw.js](./sw.js) par l'identifiant du commit. Pour un autre hébergement,
incrémenter `CACHE` à la main et publier tous les fichiers ensemble.
Servir `sw.js` avec revalidation (`Cache-Control: no-cache` recommandé).
Une mise à jour attend l'appui sur « Installer la mise à jour » ou la
fermeture des anciennes fenêtres. Les coches locales sont conservées.
Ne pas héberger plusieurs copies de cette application sur la même origine :
leur clé de stockage et leur préfixe de cache sont communs.

## Vérifications

Ouvrir [tests/runner.html](./tests/runner.html) via le serveur local dans
un **profil de navigateur réservé aux tests** : les tests modifient
les coches de cette origine. La page vérifie l'état, les tâches,
les interactions, les dimensions tactiles et le cache. L'application y est
chargée avec `?local`, qui désactive Google Tasks pour ne pas modifier les
vraies listes.

Budget du socle : au plus 200 Ko non compressés, icônes incluses (hors
documentation et tests). Pas de CDN, police distante ni traceur ; seul le script Google Tasks optionnel est contacté.
La mise en page est prévue pour portrait et paysage, avec cibles de
56 px minimum. La tablette exacte reste inconnue : installation,
plein écran et fluidité doivent être confirmés sur le matériel réel.
Un navigateur sans service worker peut utiliser la page en ligne, mais
pas le cache hors ligne. Un navigateur ne prenant pas en charge les
API JavaScript nécessaires devra être mis à jour si possible.
