/**
 * Public OAuth Client ID & app metadata for Babel Echo.
 * Note: OAuth Client IDs for browser SPAs are public identifiers (no client secret).
 */
export const APP_CONFIG = {
  appName: 'Babel Echo',
  appVersion: '1.8.47',
  buildTag: 'babel-echo-v1.8.47',
  babelAssetsUrl: 'https://patrice-dardoize.github.io/babel-assets',
  dedicatedCalendarName: 'Babel Echo',
  dedicatedCalendarDescription: 'Agenda dédié aux rendez-vous et relances SMS gérés par Babel Echo.',
  googleClientId: '143236483055-oai0uodjs5e1air5fuf8kgbetrb3fck1.apps.googleusercontent.com',
  oneDriveClientId: '94622ed9-a434-4405-815b-77cc8e253dca',
  googleScopes: [
    'https://www.googleapis.com/auth/calendar',
    'https://www.googleapis.com/auth/contacts',
    'https://www.googleapis.com/auth/drive.appdata',
    'https://www.googleapis.com/auth/userinfo.email'
  ].join(' ')
};
