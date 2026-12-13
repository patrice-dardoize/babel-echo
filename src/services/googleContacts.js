import { normalizePhone, splitFullName } from '../core/contacts.js';
import { googleApiFetch } from './googleAuth.js';

const PEOPLE_API = 'https://people.googleapis.com/v1/people/me/connections';
const CONTACT_GROUPS_API = 'https://people.googleapis.com/v1/contactGroups';

export async function fetchGoogleContactGroups() {
  const groups = [];
  let pageToken = '';
  let safety = 0;

  while (safety < 5) {
    safety++;
    const params = new URLSearchParams({
      pageSize: '200',
      groupFields: 'name,groupType,memberCount'
    });
    if (pageToken) params.set('pageToken', pageToken);

    const res = await googleApiFetch(`${CONTACT_GROUPS_API}?${params.toString()}`);
    if (!res.ok) throw new Error(`Google Contact Groups fetch failed (${res.status})`);
    const data = await res.json();

    for (const g of data.contactGroups || []) {
      if (!g?.resourceName) continue;
      const isUserGroup = g.groupType === 'USER_CONTACT_GROUP';
      const isStarred = g.resourceName === 'contactGroups/starred' && Number(g.memberCount || 0) > 0;
      if (!isUserGroup && !isStarred) continue;

      groups.push({
        id: g.resourceName,
        name: isStarred ? 'Favoris' : g.formattedName || g.name || 'Groupe',
        groupType: g.groupType || 'USER_CONTACT_GROUP',
        memberCount: Number(g.memberCount || 0)
      });
    }

    if (!data.nextPageToken) break;
    pageToken = data.nextPageToken;
  }

  return groups.sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }));
}

export async function fetchGoogleContacts(defaultCountryCode = '+33') {
  const results = [];
  let pageToken = '';
  let safety = 0;

  while (safety < 10) {
    safety++;
    const params = new URLSearchParams({
      personFields: 'names,phoneNumbers,emailAddresses,biographies,memberships',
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
      const groupIds = Array.from(
        new Set(
          (person.memberships || [])
            .map((m) => m?.contactGroupMembership?.contactGroupResourceName)
            .filter(Boolean)
        )
      );
      const resourceId = (person.resourceName || '').replace(/[^a-zA-Z0-9_-]/g, '_');

      results.push({
        id: `google_${resourceId || Math.random().toString(36).slice(2, 10)}`,
        civilite,
        prenom: prenom || nameObj.displayName || 'Contact',
        nom,
        phone,
        email,
        note: note.slice(0, 120),
        groupIds,
        source: 'google',
        updatedAt: Date.now()
      });
    }

    if (!data.nextPageToken) break;
    pageToken = data.nextPageToken;
  }

  return results;
}
