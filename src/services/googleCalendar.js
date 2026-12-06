import { APP_CONFIG } from '../config.js';
import { clearCachedGoogleToken, googleApiFetch } from './googleAuth.js';

const CAL_BASE = 'https://www.googleapis.com/calendar/v3';

async function parseGoogleCalendarError(res, fallbackPrefix) {
  let detail = '';
  let reason = '';
  try {
    const errJson = await res.json();
    detail = errJson?.error?.message || '';
    reason = errJson?.error?.errors?.[0]?.reason || errJson?.error?.status || '';
  } catch {
    // Non-JSON response
  }

  if (res.status === 403) {
    if (
      reason === 'accessNotConfigured' ||
      /has not been used in project|is disabled/i.test(detail)
    ) {
      return "API Google Calendar désactivée dans votre projet Google Cloud : activez « Google Calendar API » dans Google Cloud Console → API et services → Bibliothèque.";
    }
    if (
      reason === 'insufficientPermissions' ||
      /insufficient|scope/i.test(detail)
    ) {
      clearCachedGoogleToken();
      return "Autorisation Google Calendar non accordée : reconnectez Google en cochant l'accès à Google Calendar (et vérifiez que le scope calendar est autorisé dans votre écran de consentement Google Cloud).";
    }
  }

  return `${fallbackPrefix} (${res.status})${detail ? ` — ${detail}` : ''}`;
}

export async function listGoogleCalendars() {
  const res = await googleApiFetch(`${CAL_BASE}/users/me/calendarList?minAccessRole=reader`);
  if (!res.ok) throw new Error(await parseGoogleCalendarError(res, 'Google Calendar list failed'));
  const data = await res.json();
  return (data.items || []).map((cal) => ({
    id: cal.id,
    summary: cal.summaryOverride || cal.summary || cal.id,
    description: cal.description || '',
    primary: Boolean(cal.primary),
    backgroundColor: cal.backgroundColor || '#38bdf8',
    accessRole: cal.accessRole || 'reader',
    writable: cal.accessRole === 'owner' || cal.accessRole === 'writer',
    isDedicated: (cal.summary || '').trim().toLowerCase() === APP_CONFIG.dedicatedCalendarName.toLowerCase()
  }));
}

/**
 * Finds or creates the dedicated secondary Google Calendar ("Babel Echo").
 * It remains separate from the personal primary calendar while being 100% visible
 * and editable natively inside Google Calendar on Android & Web.
 */
export async function createNamedGoogleCalendar(summary, description = '') {
  const cleanName = String(summary || '').trim();
  if (!cleanName) throw new Error('Nom du calendrier requis');

  const res = await googleApiFetch(
    `${CAL_BASE}/calendars`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        summary: cleanName,
        description: description || `Calendrier créé depuis ${APP_CONFIG.appName}`,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Paris'
      })
    },
    { interactive: true }
  );
  if (!res.ok) throw new Error(await parseGoogleCalendarError(res, 'Création du calendrier échouée'));
  const created = await res.json();
  return {
    id: created.id,
    summary: created.summary,
    description: created.description || '',
    primary: false,
    backgroundColor: '#10b981',
    accessRole: 'owner',
    writable: true,
    isDedicated: cleanName.toLowerCase() === APP_CONFIG.dedicatedCalendarName.toLowerCase()
  };
}

export async function ensureDedicatedCalendar(existingCalendars = null) {
  const list = existingCalendars || (await listGoogleCalendars());
  const existing = list.find((c) => c.isDedicated && c.writable);
  if (existing) return existing;

  return await createNamedGoogleCalendar(
    APP_CONFIG.dedicatedCalendarName,
    APP_CONFIG.dedicatedCalendarDescription
  );
}

export async function fetchUpcomingGoogleEvents(calendars, { daysAhead = 15 } = {}) {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
  const endRange = new Date(startOfToday.getTime() + daysAhead * 86400000);

  const timeMin = encodeURIComponent(startOfToday.toISOString());
  const timeMax = encodeURIComponent(endRange.toISOString());

  const allEvents = [];
  for (const cal of calendars) {
    const calId = encodeURIComponent(cal.id);
    const url = `${CAL_BASE}/calendars/${calId}/events?singleEvents=true&orderBy=startTime&timeMin=${timeMin}&timeMax=${timeMax}&maxResults=250`;
    const res = await googleApiFetch(url);
    if (!res.ok) continue;
    const data = await res.json();

    for (const item of data.items || []) {
      if (item.status === 'cancelled') continue;
      const startIso = item.start?.dateTime || item.start?.date;
      const endIso = item.end?.dateTime || item.end?.date;
      if (!startIso) continue;
      const isAllDay = !item.start?.dateTime;
      const startDate = isAllDay ? new Date(`${startIso}T09:00:00`) : new Date(startIso);
      const endDate = endIso
        ? isAllDay
          ? new Date(`${startIso}T10:00:00`)
          : new Date(endIso)
        : new Date(startDate.getTime() + 60 * 60000);

      allEvents.push({
        key: `${cal.id}::${item.id}`,
        id: item.id,
        calendarId: cal.id,
        calendarName: cal.summary,
        calendarColor: cal.backgroundColor || '#38bdf8',
        isDedicatedCalendar: Boolean(cal.isDedicated),
        title: item.summary || '(Sans titre)',
        description: item.description || '',
        location: item.location || '',
        start: startDate.toISOString(),
        end: endDate.toISOString(),
        isAllDay,
        attendeeEmails: (item.attendees || []).map((a) => a.email).filter(Boolean),
        babelContactId: item.extendedProperties?.private?.babelContactId || null,
        babelMotif: item.extendedProperties?.private?.babelMotif || '',
        htmlLink: item.htmlLink || '',
        source: 'google'
      });
    }
  }

  return allEvents.sort((a, b) => new Date(a.start) - new Date(b.start));
}

export async function createGoogleCalendarEvent(calendarId, payload) {
  const calId = encodeURIComponent(calendarId);
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Paris';
  const body = {
    summary: payload.title,
    location: payload.location || '',
    description: payload.description || '',
    start: { dateTime: new Date(payload.start).toISOString(), timeZone },
    end: { dateTime: new Date(payload.end).toISOString(), timeZone },
    extendedProperties: {
      private: {
        babelEcho: '1',
        babelContactId: payload.contactId || '',
        babelMotif: payload.motif || ''
      }
    }
  };

  const res = await googleApiFetch(
    `${CAL_BASE}/calendars/${calId}/events`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    },
    { interactive: true }
  );

  if (!res.ok) {
    throw new Error(await parseGoogleCalendarError(res, 'Création RDV Google échouée'));
  }
  return await res.json();
}

export async function updateGoogleCalendarEvent(calendarId, eventId, payload, { newCalendarId = null } = {}) {
  let targetCalId = calendarId;

  // Move event between calendars if the user changed the target calendar
  if (newCalendarId && newCalendarId !== calendarId) {
    const moveUrl = `${CAL_BASE}/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}/move?destination=${encodeURIComponent(newCalendarId)}`;
    const moveRes = await googleApiFetch(moveUrl, { method: 'POST' }, { interactive: true });
    if (!moveRes.ok) {
      throw new Error(await parseGoogleCalendarError(moveRes, 'Déplacement du RDV échoué'));
    }
    targetCalId = newCalendarId;
  }

  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Paris';
  const body = {
    summary: payload.title,
    location: payload.location || '',
    description: payload.description || '',
    start: { dateTime: new Date(payload.start).toISOString(), timeZone },
    end: { dateTime: new Date(payload.end).toISOString(), timeZone },
    extendedProperties: {
      private: {
        babelEcho: '1',
        babelContactId: payload.contactId || '',
        babelMotif: payload.motif || ''
      }
    }
  };

  const url = `${CAL_BASE}/calendars/${encodeURIComponent(targetCalId)}/events/${encodeURIComponent(eventId)}`;
  const res = await googleApiFetch(
    url,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    },
    { interactive: true }
  );

  if (!res.ok) {
    throw new Error(await parseGoogleCalendarError(res, 'Modification RDV Google échouée'));
  }
  const updated = await res.json();
  return { ...updated, targetCalendarId: targetCalId };
}

export async function deleteGoogleCalendarEvent(calendarId, eventId) {
  const url = `${CAL_BASE}/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`;
  const res = await googleApiFetch(url, { method: 'DELETE' }, { interactive: true });
  if (res.status === 204 || res.status === 200 || res.status === 410) return true;
  throw new Error(await parseGoogleCalendarError(res, 'Suppression RDV Google échouée'));
}
