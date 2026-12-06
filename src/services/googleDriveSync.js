import { googleApiFetch } from './googleAuth.js';

const DRIVE_FILES_API = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3/files';
const FILE_NAME = 'babel-echo-data.json';

async function findAppDataFileId() {
  const query = encodeURIComponent(`name='${FILE_NAME}' and trashed=false`);
  const res = await googleApiFetch(
    `${DRIVE_FILES_API}?spaces=appDataFolder&q=${query}&fields=files(id,name,modifiedTime)`
  );
  if (!res.ok) throw new Error(`Google Drive list failed (${res.status})`);
  const data = await res.json();
  return data.files?.[0]?.id || null;
}

export async function readEchoStateFromDrive() {
  const fileId = await findAppDataFileId();
  if (!fileId) return null;
  const res = await googleApiFetch(`${DRIVE_FILES_API}/${fileId}?alt=media`);
  if (!res.ok) throw new Error(`Google Drive read failed (${res.status})`);
  return await res.json();
}

export async function writeEchoStateToDrive(payload) {
  const existingId = await findAppDataFileId();
  const metadata = existingId
    ? { name: FILE_NAME }
    : { name: FILE_NAME, parents: ['appDataFolder'] };

  const boundary = 'babelecho_boundary_' + Date.now();
  const body =
    `--${boundary}\r\n` +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    `${JSON.stringify(payload, null, 2)}\r\n` +
    `--${boundary}--`;

  const url = existingId
    ? `${DRIVE_UPLOAD_API}/${existingId}?uploadType=multipart`
    : `${DRIVE_UPLOAD_API}?uploadType=multipart`;

  const res = await googleApiFetch(url, {
    method: existingId ? 'PATCH' : 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
    body
  });
  if (!res.ok) throw new Error(`Google Drive write failed (${res.status})`);
}

/**
 * Smart per-record merge (latest `updatedAt` wins) so preparing SMS on Windows
 * and sending SMS on Android never overwrite each other's changes.
 */
export function mergeSyncedPayloads(local, remote) {
  if (!remote || typeof remote !== 'object') return local;
  if (!local || typeof local !== 'object') return remote;

  const mergeById = (arrA = [], arrB = []) => {
    const map = new Map();
    for (const item of [...arrA, ...arrB]) {
      if (!item?.id) continue;
      const prev = map.get(item.id);
      if (!prev || (item.updatedAt || 0) >= (prev.updatedAt || 0)) {
        map.set(item.id, item);
      }
    }
    return Array.from(map.values());
  };

  const mergeMapByTimestamp = (mapA = {}, mapB = {}) => {
    const out = { ...mapA };
    for (const [k, v] of Object.entries(mapB || {})) {
      const prev = out[k];
      if (!prev || (v?.updatedAt || 0) >= (prev?.updatedAt || 0)) {
        out[k] = v;
      }
    }
    return out;
  };

  const remoteTplTs = remote.templatesUpdatedAt || 0;
  const localTplTs = local.templatesUpdatedAt || 0;
  const useRemoteTemplates =
    Array.isArray(remote.templates) &&
    remote.templates.length > 0 &&
    (remoteTplTs > localTplTs || (remoteTplTs === localTplTs && localTplTs === 0));

  const remotePrefsTs = remote.sharedPrefs?.updatedAt || 0;
  const localPrefsTs = local.sharedPrefs?.updatedAt || 0;
  const useRemotePrefs =
    Boolean(remote.sharedPrefs) &&
    (remotePrefsTs > localPrefsTs || (remotePrefsTs === localPrefsTs && localPrefsTs === 0));

  return {
    version: 1,
    updatedAt: Math.max(local.updatedAt || 0, remote.updatedAt || 0),
    appContacts: mergeById(local.appContacts, remote.appContacts),
    phoneContacts: mergeById(local.phoneContacts, remote.phoneContacts),
    templates: useRemoteTemplates
      ? remote.templates
      : local.templates?.length
        ? local.templates
        : remote.templates || [],
    templatesUpdatedAt: Math.max(localTplTs, remoteTplTs),
    eventContactLinks: mergeMapByTimestamp(local.eventContactLinks, remote.eventContactLinks),
    learnedAliases: mergeMapByTimestamp(local.learnedAliases, remote.learnedAliases),
    reminderStates: mergeMapByTimestamp(local.reminderStates, remote.reminderStates),
    sharedPrefs: useRemotePrefs
      ? remote.sharedPrefs
      : local.sharedPrefs || remote.sharedPrefs || {}
  };
}
