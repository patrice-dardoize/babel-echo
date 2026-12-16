import { DEFAULT_TEMPLATES } from './db.js';

function makeDate(dayOffset, hour, minute = 0) {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + dayOffset, hour, minute, 0);
}

/**
 * Generates realistic demo data anchored to today's date so Tomorrow / 3 Days / Week
 * always contain immediately testable appointments, contacts across all 3 directories,
 * and an ambiguous homonym case ("Moreau").
 */
export function buildDemoDataset() {
  const calendars = [
    {
      id: 'demo-babel-echo',
      summary: 'Babel Echo',
      description: 'Agenda dédié aux rendez-vous Babel Echo',
      primary: false,
      backgroundColor: '#10b981',
      accessRole: 'owner',
      writable: true,
      isDedicated: true
    },
    {
      id: 'demo-pro',
      summary: 'Agenda Principal (Google)',
      description: 'Calendrier principal',
      primary: true,
      backgroundColor: '#38bdf8',
      accessRole: 'owner',
      writable: true,
      isDedicated: false
    }
  ];

  const appContacts = [
    {
      id: 'app_claire_moreau',
      civilite: 'Mme',
      prenom: 'Claire',
      nom: 'Moreau',
      phone: '+33761094218',
      email: 'claire.moreau@example.fr',
      note: 'Répertoire privé Babel Echo',
      source: 'app',
      updatedAt: Date.now()
    },
    {
      id: 'app_emilie_roux',
      civilite: 'Mme',
      prenom: 'Émilie',
      nom: 'Roux',
      phone: '+33782551340',
      email: '',
      note: 'Nouveau contact (Babel Echo)',
      source: 'app',
      updatedAt: Date.now()
    }
  ];

  const googleContactGroupsCache = [
    { id: 'contactGroups/demo-clients', name: 'Clients', groupType: 'USER_CONTACT_GROUP', memberCount: 3 },
    { id: 'contactGroups/demo-vip', name: 'Suivi prioritaire', groupType: 'USER_CONTACT_GROUP', memberCount: 2 },
    { id: 'contactGroups/demo-famille', name: 'Famille', groupType: 'USER_CONTACT_GROUP', memberCount: 1 }
  ];

  const googleContactsCache = [
    {
      id: 'google_sophie_laurent',
      civilite: 'Mme',
      prenom: 'Sophie',
      nom: 'Laurent',
      phone: '+33612457890',
      email: 'sophie.laurent@example.fr',
      note: 'Synchronisé Google Contacts',
      groupIds: ['contactGroups/demo-clients', 'contactGroups/demo-vip'],
      source: 'google',
      updatedAt: Date.now()
    },
    {
      id: 'google_julien_moreau',
      civilite: 'M.',
      prenom: 'Julien',
      nom: 'Moreau',
      phone: '+33654119032',
      email: 'julien.moreau@example.fr',
      note: 'Homonyme Moreau (Google)',
      groupIds: ['contactGroups/demo-clients'],
      source: 'google',
      updatedAt: Date.now()
    },
    {
      id: 'google_nadia_benali',
      civilite: 'Mme',
      prenom: 'Nadia',
      nom: 'Benali',
      phone: '+33677316429',
      email: 'nadia.benali@example.fr',
      note: '',
      groupIds: ['contactGroups/demo-clients', 'contactGroups/demo-vip'],
      source: 'google',
      updatedAt: Date.now()
    },
    {
      id: 'google_antoine_lefevre',
      civilite: 'M.',
      prenom: 'Antoine',
      nom: 'Lefèvre',
      phone: '+33643198870',
      email: '',
      note: '',
      groupIds: ['contactGroups/demo-famille'],
      source: 'google',
      updatedAt: Date.now()
    }
  ];

  const phoneContacts = [
    {
      id: 'phone_marc_delacroix',
      civilite: 'M.',
      prenom: 'Marc',
      nom: 'Delacroix',
      phone: '+33688231405',
      email: '',
      note: 'Importé du téléphone',
      source: 'phone',
      updatedAt: Date.now()
    },
    {
      id: 'phone_thomas_girard',
      civilite: 'M.',
      prenom: 'Thomas',
      nom: 'Girard',
      phone: '+33609842211',
      email: '',
      note: 'Importé du téléphone',
      source: 'phone',
      updatedAt: Date.now()
    }
  ];

  const localEvents = [
    {
      key: 'demo-babel-echo::evt1',
      id: 'evt1',
      calendarId: 'demo-babel-echo',
      calendarName: 'Babel Echo',
      calendarColor: '#10b981',
      isDedicatedCalendar: true,
      title: 'Bilan suivi — Sophie Laurent',
      motif: 'bilan de suivi',
      description: 'Contrôle semestriel',
      location: '14 rue des Lilas, Lyon',
      start: makeDate(1, 9, 30).toISOString(),
      end: makeDate(1, 10, 30).toISOString(),
      source: 'demo'
    },
    {
      key: 'demo-babel-echo::evt2',
      id: 'evt2',
      calendarId: 'demo-babel-echo',
      calendarName: 'Babel Echo',
      calendarColor: '#10b981',
      isDedicatedCalendar: true,
      title: 'RDV Marc Delacroix',
      motif: 'séance de suivi',
      description: '',
      location: '14 rue des Lilas, Lyon',
      start: makeDate(1, 11, 15).toISOString(),
      end: makeDate(1, 12, 0).toISOString(),
      source: 'demo'
    },
    {
      key: 'demo-babel-echo::evt3',
      id: 'evt3',
      calendarId: 'demo-babel-echo',
      calendarName: 'Babel Echo',
      calendarColor: '#10b981',
      isDedicatedCalendar: true,
      title: 'Premier entretien Moreau',
      motif: 'premier entretien',
      description: 'Interphone B12, 2e étage',
      location: 'Cabinet Bellecour, Lyon',
      start: makeDate(1, 14, 30).toISOString(),
      end: makeDate(1, 15, 30).toISOString(),
      source: 'demo'
    },
    {
      key: 'demo-babel-echo::evt4',
      id: 'evt4',
      calendarId: 'demo-babel-echo',
      calendarName: 'Babel Echo',
      calendarColor: '#10b981',
      isDedicatedCalendar: true,
      title: 'Nadia Benali — Point projet',
      motif: 'point projet',
      description: '',
      location: '14 rue des Lilas, Lyon',
      start: makeDate(1, 16, 45).toISOString(),
      end: makeDate(1, 17, 30).toISOString(),
      source: 'demo'
    },
    {
      key: 'demo-babel-echo::evt5',
      id: 'evt5',
      calendarId: 'demo-babel-echo',
      calendarName: 'Babel Echo',
      calendarColor: '#10b981',
      isDedicatedCalendar: true,
      title: 'Consultation Thomas Girard',
      motif: 'consultation',
      description: '',
      location: '14 rue des Lilas, Lyon',
      start: makeDate(2, 10, 0).toISOString(),
      end: makeDate(2, 11, 0).toISOString(),
      source: 'demo'
    },
    {
      key: 'demo-babel-echo::evt6',
      id: 'evt6',
      calendarId: 'demo-babel-echo',
      calendarName: 'Babel Echo',
      calendarColor: '#10b981',
      isDedicatedCalendar: true,
      title: 'Émilie Roux — 1er RDV',
      motif: 'premier rendez-vous',
      description: '',
      location: '14 rue des Lilas, Lyon',
      start: makeDate(4, 15, 0).toISOString(),
      end: makeDate(4, 16, 0).toISOString(),
      source: 'demo'
    }
  ];

  const reminderStates = {
    'demo-babel-echo::evt2': {
      status: 'sent',
      channel: 'sms',
      templateId: 'tpl-court',
      paymentStatus: 'transfer',
      sentAt: Date.now() - 3600000,
      updatedAt: Date.now() - 3600000
    },
    'demo-babel-echo::evt1': {
      status: 'prepared',
      templateId: 'tpl-rappel-j1',
      paymentStatus: 'cash',
      preparedAt: Date.now() - 1800000,
      updatedAt: Date.now() - 1800000
    },
    'demo-babel-echo::evt4': {
      status: 'to_prepare',
      paymentStatus: 'check',
      updatedAt: Date.now() - 900000
    }
  };

  return {
    version: 1,
    updatedAt: Date.now(),
    appContacts,
    phoneContacts,
    googleContactsCache,
    googleContactGroupsCache,
    templates: DEFAULT_TEMPLATES.map((t) => ({ ...t })),
    templatesUpdatedAt: Date.now(),
    eventContactLinks: {},
    learnedAliases: {},
    reminderStates,
    localEvents,
    googleEventsCache: [],
    calendarsCache: calendars
  };
}
