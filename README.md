# Babel Echo (PWA Windows 10/11 & Android)

Application web progressive (**PWA**) **Liquid Glass** de gestion des rendez-vous et de préparation de relances **SMS & WhatsApp**, construite sur les mêmes bases que **Babel Hub** et **Babel Flickr** : zéro compilation, 100 % côté client, hors-ligne (**IndexedDB**) et synchronisable entre **Windows** et **Android** via **Google Drive**.

- **URL de l'application (GitHub Pages)** : `https://patrice-dardoize.github.io/babel-echo/`

## Fonctionnalités clés

- **💬 Relances SMS & WhatsApp (flux Windows ⇄ Android)** :
  - Préparation sur **Windows** (filtre d'horizon *Aujourd'hui / Demain / 3 jours / Semaine / 14 jours*, modes *Cartes / Liste / Compacte*, personnalisation par RDV, validation *Prêt pour Android* en lot ou unitaire, QR code SMS).
  - Envoi gratuit sans passerelle payante sur **Android** en 1 tap via l'application **SMS native** (`sms:`) ou **WhatsApp** (`wa.me`), avec suivi des statuts (*À préparer / Prêt / Envoyé*) synchronisé sur Google Drive.
- **📅 Agendas Google + Agenda dédié « Babel Echo »** :
  - Crée un agenda secondaire **« Babel Echo »** dans votre compte Google : séparé de votre agenda personnel mais **100 % visible et modifiable dans Google Calendar**.
  - Permet également de lire et croiser vos autres agendas Google existants.
  - Création d'un nouveau rendez-vous directement depuis l'agenda **ou depuis la fiche d'un contact** (avec pré-remplissage et lien automatique).
- **👥 Répertoires unifiés (Téléphone · Google · Babel Echo)** :
  - **Google Contacts** (People API), **Répertoire Téléphone** (*Contact Picker* Android + import `.vcf`), et **Répertoire privé Babel Echo** (synchronisé sur Google Drive).
  - Priorité configurable en cas de doublon (`Babel Echo > Google > Téléphone`).
- **🔗 Appairage automatique intelligent** :
  - Associe automatiquement les rendez-vous aux contacts (métadonnée dédiée, numéro de téléphone dans le RDV, email participant, détection floue tolérant accents/casse/ordre Prénom-Nom) et signale les homonymes à confirmer en 1 clic.
- **📝 Modèles de SMS & Tags dynamiques** :
  - Éditeur de modèles avec tags cliquables (`{{prenom}}`, `{{nom}}`, `{{nom_complet}}`, `{{civilite}}`, `{{jour}}`, `{{date}}`, `{{heure}}`, `{{heure_fin}}`, `{{duree}}`, `{{adresse}}`, `{{motif}}`, `{{signature}}`), sélection auto par mots-clés, compteur SMS (GSM-7 / Unicode) et aperçu en direct.
- **⚙ Socle Babel complet** :
  - 12 fonds d'écran (dont Bing & image personnalisée), thème Auto/Sombre/Clair, langue FR/EN, menu latéral rétractable, biométrie (Windows Hello / Empreinte Android) + PIN SHA-256, sauvegarde/restauration `.json` et QR code d'installation Android.

## Configuration Google Cloud (une seule fois)

Dans la console **Google Cloud** associée à votre Client ID OAuth (`APP_CONFIG.googleClientId`) :
1. Activez les APIs : **Google Calendar API**, **Google People API** et **Google Drive API**.
2. Ajoutez les scopes dans l'écran de consentement OAuth :
   - `https://www.googleapis.com/auth/calendar`
   - `https://www.googleapis.com/auth/contacts.readonly`
   - `https://www.googleapis.com/auth/drive.appdata`
   - `https://www.googleapis.com/auth/userinfo.email`
3. Ajoutez l'origine GitHub Pages (ex. `https://patrice-dardoize.github.io`) et l'URI de redirection (ex. `https://patrice-dardoize.github.io/babel-echo/`).
