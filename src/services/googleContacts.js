import { normalizePhone, splitFullName } from '../core/contacts.js';
import { googleApiFetch } from './googleAuth.js';

const PEOPLE_API = 'https://people.googleapis.com/v1/people/me/connections';
const PEOPLE_CREATE_API = 'https://people.googleapis.com/v1/people:createContact';
const CONTACT_GROUPS_API = 'https://people.googleapis.com/v1/contactGroups';
const CONTACT_GROUPS_BATCH_API = 'https://people.googleapis.com/v1/contactGroups:batchGet';

const EXCLUDED_SYSTEM_GROUPS = new Set([
  'contactGroups/myContacts',
  'contactGroups/all',
  'contactGroups/blocked',
  'contactGroups/chatBuddies'
]);

const SYSTEM_GROUP_LABELS = {
  'contactGroups/starred': 'Favoris',
  'contactGroups/friends': 'Amis',
  'contactGroups/family': 'Famille',
  'contactGroups/coworkers': 'Collègues'
};

function formatGroupEntry(g) {
  if (!g?.resourceName) return null;
  if (g.metadata?.deleted) return null;
  if (EXCLUDED_SYSTEM_GROUPS.has(g.resourceName)) return null;
  const isSystem = g.groupType === 'SYSTEM_CONTACT_GROUP' || Boolean(SYSTEM_GROUP_LABELS[g.resourceName]);
  const fallbackName = SYSTEM_GROUP_LABELS[g.resourceName] || g.formattedName || g.name || 'Groupe';
  return {
    id: g.resourceName,
    name: SYSTEM_GROUP_LABELS[g.resourceName] || g.formattedName || g.name || fallbackName,
    groupType: g.groupType || (isSystem ? 'SYSTEM_CONTACT_GROUP' : 'USER_CONTACT_GROUP'),
    memberCount: Number(g.memberCount || 0),
    isSystem
  };
}

export async function fetchGoogleContactGroups() {
  const byId = new Map();
  let pageToken = '';
  let safety = 0;

  while (safety < 20) {
    safety++;
    const params = new URLSearchParams({
      pageSize: '1000'
    });
    if (pageToken) params.set('pageToken', pageToken);

    const res = await googleApiFetch(`${CONTACT_GROUPS_API}?${params.toString()}`);
    if (!res.ok) throw new Error(`Google Contact Groups fetch failed (${res.status})`);
    const data = await res.json();

    for (const g of data.contactGroups || []) {
      const entry = formatGroupEntry(g);
      if (!entry) continue;
      byId.set(entry.id, entry);
    }

    if (!data.nextPageToken) break;
    pageToken = data.nextPageToken;
  }

  return Array.from(byId.values())
    .filter((g) => !g.isSystem || g.memberCount > 0)
    .map(({ isSystem, ...rest }) => rest)
    .sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }));
}

/**
 * Ensures any non-excluded Google contact group referenced in contacts' memberships
 * (including system groups like Amis/Famille/Collègues/Favoris whose memberCount may be omitted)
 * is present and properly named.
 */
export async function reconcileGoogleContactGroups(groups = [], contacts = []) {
  const byId = new Map();
  for (const g of groups || []) {
    if (g?.id && !EXCLUDED_SYSTEM_GROUPS.has(g.id)) {
      byId.set(g.id, { ...g });
    }
  }

  const missingIds = new Set();
  for (const c of contacts || []) {
    for (const gid of c.groupIds || []) {
      if (!gid || EXCLUDED_SYSTEM_GROUPS.has(gid) || byId.has(gid)) continue;
      missingIds.add(gid);
    }
  }

  if (missingIds.size > 0) {
    const ids = Array.from(missingIds);
    for (let i = 0; i < ids.length; i += 200) {
      const chunk = ids.slice(i, i + 200);
      try {
        const params = new URLSearchParams();
        chunk.forEach((rn) => params.append('resourceNames', rn));
        const res = await googleApiFetch(`${CONTACT_GROUPS_BATCH_API}?${params.toString()}`);
        if (res.ok) {
          const data = await res.json();
          for (const item of data.responses || []) {
            const entry = formatGroupEntry(item?.contactGroup);
            if (!entry) continue;
            const { isSystem, ...rest } = entry;
            byId.set(rest.id, rest);
          }
        }
      } catch (err) {
        console.warn('Google Contact Groups batchGet warning:', err);
      }
    }

    // Fallback for any known system group still missing
    for (const gid of ids) {
      if (!byId.has(gid) && SYSTEM_GROUP_LABELS[gid]) {
        byId.set(gid, {
          id: gid,
          name: SYSTEM_GROUP_LABELS[gid],
          groupType: 'SYSTEM_CONTACT_GROUP',
          memberCount: 0
        });
      }
    }
  }

  return Array.from(byId.values()).sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }));
}

export async function fetchGoogleContacts(defaultCountryCode = '+33') {
  const results = [];
  let pageToken = '';
  let safety = 0;

  while (safety < 20) {
    safety++;
    const params = new URLSearchParams({
      personFields: 'names,phoneNumbers,emailAddresses,addresses,biographies,memberships',
      pageSize: '1000'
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
      const address = (person.addresses?.[0]?.formattedValue || '').replace(/\s*\n\s*/g, ', ').trim();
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
        address,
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

const NON_WRITABLE_SYSTEM_GROUPS = new Set([
  'contactGroups/myContacts',
  'contactGroups/all',
  'contactGroups/blocked',
  'contactGroups/chatBuddies',
  'contactGroups/friends',
  'contactGroups/family',
  'contactGroups/coworkers'
]);

/**
 * Creates a new contact directly in Google Contacts via People API.
 */
export async function createGoogleContact(
  { prenom = '', nom = '', phone = '', email = '', address = '', groupIds = [] },
  defaultCountryCode = '+33'
) {
  const normPhone = normalizePhone(phone, defaultCountryCode);
  const body = {
    names: [{ givenName: prenom.trim(), familyName: nom.trim() }],
    phoneNumbers: [{ value: normPhone || phone.trim(), type: 'mobile' }]
  };
  if (email.trim()) {
    body.emailAddresses = [{ value: email.trim() }];
  }
  if (address.trim()) {
    body.addresses = [{ formattedValue: address.trim() }];
  }
  const writableGroups = (groupIds || []).filter((gid) => gid && !NON_WRITABLE_SYSTEM_GROUPS.has(gid));
  if (writableGroups.length) {
    body.memberships = writableGroups.map((gid) => ({
      contactGroupMembership: { contactGroupResourceName: gid }
    }));
  }

  const params = new URLSearchParams({
    personFields: 'names,phoneNumbers,emailAddresses,addresses,biographies,memberships'
  });
  const res = await googleApiFetch(
    `${PEOPLE_CREATE_API}?${params.toString()}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    },
    { interactive: true }
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    const err = new Error(`Google Contact create failed (${res.status})${errText ? `: ${errText.slice(0, 140)}` : ''}`);
    err.status = res.status;
    throw err;
  }

  const person = await res.json();
  const resourceId = (person.resourceName || '').replace(/[^a-zA-Z0-9_-]/g, '_');
  const returnedGroups = Array.from(
    new Set(
      (person.memberships || [])
        .map((m) => m?.contactGroupMembership?.contactGroupResourceName)
        .filter(Boolean)
    )
  );
  return {
    id: `google_${resourceId || Date.now()}`,
    civilite: '',
    prenom: person.names?.[0]?.givenName || prenom.trim(),
    nom: person.names?.[0]?.familyName || nom.trim(),
    phone: normPhone || phone.trim(),
    email: person.emailAddresses?.[0]?.value || email.trim(),
    address: (person.addresses?.[0]?.formattedValue || address).replace(/\s*\n\s*/g, ', ').trim(),
    note: '',
    groupIds: returnedGroups.length ? returnedGroups : writableGroups,
    source: 'google',
    updatedAt: Date.now()
  };
}
