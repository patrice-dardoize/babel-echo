import { normalizePhone, splitFullName } from '../core/contacts.js';
import { googleApiFetch } from './googleAuth.js';

const PEOPLE_API = 'https://people.googleapis.com/v1/people/me/connections';

export async function fetchGoogleContacts(defaultCountryCode = '+33') {
  const results = [];
  let pageToken = '';
  let safety = 0;

  while (safety < 10) {
    safety++;
    const params = new URLSearchParams({
      personFields: 'names,phoneNumbers,emailAddresses,biographies',
      pageSize: '500'
    });
    if (pageToken) params.set('pageToken', pageToken);

    const res = await googleApiFetch(`${PEOPLE_API}?${params.toString()}`);
    if (!res.ok) throw new Error(`Google Contacts fetch failed (${res.status})`);
    const data = await res.json();

    for (const person of data.connections || []) {
      const phones = person.phoneNumbers || [];
      if (!phones.length) continue;

      const primaryPhoneObj =
        phones.find((p) => (p.type || '').toLowerCase() === 'mobile') ||
        phones.find((p) => p.metadata?.primary) ||
        phones[0];
      const phone = normalizePhone(primaryPhoneObj?.canonicalForm || primaryPhoneObj?.value || '', defaultCountryCode);
      if (!phone) continue;

      const nameObj = person.names?.[0] || {};
      let civilite = nameObj.honorificPrefix || '';
      let prenom = nameObj.givenName || '';
      let nom = nameObj.familyName || '';
      if (!prenom && !nom && nameObj.displayName) {
        ({ civilite, prenom, nom } = splitFullName(nameObj.displayName));
      }

      const email = person.emailAddresses?.[0]?.value || '';
      const note = person.biographies?.[0]?.value || '';
      const resourceId = (person.resourceName || '').replace(/[^a-zA-Z0-9_-]/g, '_');

      results.push({
        id: `google_${resourceId || Math.random().toString(36).slice(2, 10)}`,
        civilite,
        prenom: prenom || nameObj.displayName || 'Contact',
        nom,
        phone,
        email,
        note: note.slice(0, 120),
        source: 'google',
        updatedAt: Date.now()
      });
    }

    if (!data.nextPageToken) break;
    pageToken = data.nextPageToken;
  }

  return results;
}
