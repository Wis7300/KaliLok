# KaliLok – mise en route (tout est gratuit)

## 1. Supabase
1. Créez un compte sur https://supabase.com puis **New project** (région UE, notez le mot de passe BDD).
2. **SQL Editor > New query** : collez tout `schema.sql` et cliquez **Run** (tables, politiques RLS, fonctions, temps réel).
3. **Project Settings > API** : copiez *Project URL* et la clé **anon public** dans `config.js`. (Ne mettez jamais la clé `service_role`.)
4. **Authentication > Providers > Email** : pour tester vite, désactivez « Confirm email » ; sinon chaque ami confirme son e-mail.
5. **Authentication > URL Configuration** : *Site URL* = `https://VOTRE-PSEUDO.github.io/kalilok/`.

## 2. GitHub + GitHub Pages
1. Créez un dépôt **public** `kalilok` sur github.com (le plan gratuit exige un dépôt public pour Pages).
2. Dans le dossier du projet :
   `git init && git add . && git commit -m "KaliLok" && git branch -M main`
   `git remote add origin https://github.com/VOTRE-PSEUDO/kalilok.git && git push -u origin main`
3. Dépôt > **Settings > Pages** > Source : *Deploy from a branch*, branche `main`, dossier `/ (root)` > Save.
4. Après ~1 min : `https://VOTRE-PSEUDO.github.io/kalilok/` (HTTPS, requis pour le GPS).

## 3. Utilisation
1. Ouvrez l'URL du site, créez un compte, puis dans l'onglet **Groupes** choisissez un pseudo et créez un groupe (ou rejoignez-en un avec son code).
2. Le code d'invitation s'affiche dans la liste (bouton 📋 pour le copier). Vos amis entrent ce code : ils apparaissent aussitôt dans l'onglet **Localisation**.
3. Vous pouvez être dans plusieurs groupes (liste déroulante dans « Localisation »). Le partage de position et le point de référence sont propres à chaque groupe.
4. Bouton 🚪 pour quitter un groupe (un groupe sans membre est supprimé).

## Limites
- Le navigateur n'envoie la position que si l'app est ouverte à l'écran (un verrou d'écran est demandé quand c'est possible). Pas de suivi en arrière-plan.
- Le GPS a une précision de 5 à 30 m : un rayon de 20 m peut donner des faux positifs/négatifs (la précision ± est affichée).
- Position plus vieille que 2 min = indisponible (`STALE_MS` dans `config.js`).

## Rôle des fichiers
index.html (structure) · style.css (design) · app.js (logique/UI : groupes, localisation) · auth.js (connexion) · database.js (Supabase) · geolocation.js (GPS, distance) · config.js (clés publiques, rayon) · schema.sql (base + sécurité ; à exécuter dans Supabase) · manifest.json / service-worker.js / icon-*.png (PWA)
