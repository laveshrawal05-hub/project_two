import { generatePairSecret, encryptJson, decryptJson, encryptBytes, decryptBytes } from "./crypto.js";
import { preparePhoto } from "./media.js?v=photo-alpha-2";
import { generateInviteToken, generateInviteId, deriveInviteProof, deriveInviteProofHash, encryptPairSecretForInvite, decryptPairSecretFromInvite } from "./invitations.js";
import { storePairSecret, getPairSecretKey, ensureKeyStoreAvailable, removePairSecret, getOrCreateDeviceId } from "./key-store.js";
import { createEncryptedKeyBackup, restoreEncryptedKeyBackup } from "./key-backup.js";
import { validatePrivatePayload } from "./record-validation.js";

export const API_BASE_URL = "https://project-two-api.twoworlds.workers.dev";

function requireRecoveryPassphrase(passphrase) {
  if (typeof passphrase !== "string" || passphrase.length < 12 || passphrase.length > 256) {
    throw new Error("Set a recovery phrase between 12 and 256 characters.");
  }
}

async function apiRequest(user, path, options = {}) {
  if (!user || typeof user.getIdToken !== "function") throw new Error("Sign in is required.");
  const idToken = await user.getIdToken();
  const deviceId = await getOrCreateDeviceId().catch(() => null);
  const response = await fetch(API_BASE_URL + path, {
    method: options.method || "GET",
    headers: {
      authorization: "Bearer " + idToken,
      ...(deviceId ? { "x-tw-device-id": deviceId } : {}),
      ...(options.body ? { "content-type": "application/json" } : {})
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
    cache: "no-store"
  });
  let result;
  try { result = await response.json(); }
  catch { throw new Error("The private service returned an invalid response."); }
  if (!response.ok) throw new Error(result?.error || "The private service request failed.");
  return result;
}

export async function createPrivateSpaceInvite(user, pageUrl = globalThis.location?.href, backupPassphrase = null) {
  requireRecoveryPassphrase(backupPassphrase);
  const pairId = crypto.randomUUID();
  const pairSecret = generatePairSecret();
  const inviteToken = generateInviteToken();
  const inviteId = generateInviteId();
  const keyBackup = await createEncryptedKeyBackup(pairId, pairSecret, backupPassphrase);
  const keyEnvelope = await encryptPairSecretForInvite(pairSecret, inviteToken, pairId);
  const inviteProofHash = await deriveInviteProofHash(inviteToken);
  await storePairSecret(pairId, pairSecret);
  try {
    const result = await apiRequest(user, "/v1/invitations", {
      method: "POST",
      body: { pairId, inviteId, inviteProofHash, keyEnvelope }
    });
    let keyBackupSynced = false;
    if (keyBackup) {
      try {
        await savePrivateSpaceKeyBackup(user, pairId, keyBackup);
        keyBackupSynced = true;
      } catch {
        // Keep the local download available if the account backup cannot be saved.
      }
    }
    const inviteUrl = new URL(pageUrl);
    inviteUrl.hash = new URLSearchParams({ invite: inviteId, secret: inviteToken }).toString();
    return { pairId, inviteUrl: inviteUrl.toString(), expiresAt: result.expiresAt, keyBackup, keyBackupSynced };
  } catch (error) {
    // Remove a local key if server-side invitation creation did not complete.
    await removePairSecret(pairId).catch(() => {});
    throw error;
  }
}

export async function checkPrivateSpaceInvite(user, inviteId, inviteToken) {
  if (typeof inviteId !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(inviteId)) {
    throw new Error("This invitation link is invalid.");
  }
  const inviteProof = await deriveInviteProof(inviteToken);
  return apiRequest(user, "/v1/invitations/check", {
    method: "POST",
    body: { inviteId, inviteProof }
  });
}

export async function redeemPrivateSpaceInvite(user, inviteId, inviteToken, backupPassphrase = null) {
  requireRecoveryPassphrase(backupPassphrase);
  // Finish all local cryptographic work before consuming the one-time link.
  // A bad passphrase, unsupported browser crypto, or damaged key envelope must
  // not burn an invitation that the recipient has not successfully joined with.
  await ensureKeyStoreAvailable();
  const prepared = await checkPrivateSpaceInvite(user, inviteId, inviteToken);
  if (prepared?.valid !== true || typeof prepared.pairId !== "string" || !prepared.keyEnvelope) {
    if (prepared?.reason === "same_account") {
      throw new Error("Sign out and use the recipient's different Google account.");
    }
    if (prepared?.reason === "already_paired") {
      throw new Error("This Google account is already linked to another private space. Both people must agree to end that space before joining another.");
    }
    if (prepared?.alreadyMember) {
      throw new Error("This account has already joined. Refresh your private spaces to open it.");
    }
    throw new Error("This invitation is no longer available. Ask the sender for a fresh link.");
  }

  const pairSecret = await decryptPairSecretFromInvite(
    prepared.keyEnvelope, inviteToken, prepared.pairId
  );
  const keyBackup = await createEncryptedKeyBackup(prepared.pairId, pairSecret, backupPassphrase);

  // Persist the already-prepared key before the irreversible server-side
  // redemption. If the response is lost after the server commits, the local key
  // is still present and the membership check below can safely confirm success.
  await storePairSecret(prepared.pairId, pairSecret);

  try {
    const result = await apiRequest(user, "/v1/invitations/redeem", {
      method: "POST",
      body: { inviteId, inviteProof: await deriveInviteProof(inviteToken) }
    });
    if (result.pairId !== prepared.pairId) {
      throw new Error("The accepted invitation did not match the prepared private key.");
    }
    let keyBackupSynced = false;
    if (keyBackup) {
      try {
        await savePrivateSpaceKeyBackup(user, prepared.pairId, keyBackup);
        keyBackupSynced = true;
      } catch {
        // Keep the local download available if the account backup cannot be saved.
      }
    }
    return { pairId: result.pairId, ownerUid: result.ownerUid, keyBackup, keyBackupSynced };
  } catch (error) {
    // A network failure can happen after the Worker committed the redemption.
    // Confirm membership before deciding whether to keep the prepared local key.
    let spaces = null;
    try { spaces = await listPrivateSpaces(user); } catch {
      // Outcome is ambiguous; retain the local key rather than risk losing access.
    }
    const active = spaces?.find(pair =>
      pair.pair_id === prepared.pairId &&
      pair.status === "active" &&
      (pair.owner_uid === user.uid || pair.partner_uid === user.uid)
    );
    if (active) {
      let keyBackupSynced = false;
      if (keyBackup) {
        try {
          await savePrivateSpaceKeyBackup(user, prepared.pairId, keyBackup);
          keyBackupSynced = true;
        } catch {
          // The invitation committed; keep the available local backup if sync is offline.
        }
      }
      return { pairId: prepared.pairId, ownerUid: active.owner_uid, keyBackup, keyBackupSynced };
    }
    if (spaces) await removePairSecret(prepared.pairId).catch(() => {});
    throw error;
  }
}

export async function listPrivateSpaces(user) {
  return (await apiRequest(user, "/v1/pairs")).pairs;
}

// The Worker stores only the already-encrypted recovery envelope, scoped to the
// signed-in member. The passphrase is never sent to the API.
export async function savePrivateSpaceKeyBackup(user, pairId, backupText) {
  let backup = backupText;
  if (typeof backupText === "string") {
    try { backup = JSON.parse(backupText); }
    catch { throw new Error("The encrypted key backup is not valid JSON."); }
  }
  if (!backup || typeof backup !== "object" || backup.pairId !== pairId) {
    throw new Error("This encrypted key backup belongs to a different private space.");
  }
  return apiRequest(user, "/v1/pairs/" + encodeURIComponent(pairId) + "/key-backup", {
    method: "PUT",
    body: backup
  });
}

export async function getPrivateSpaceKeyBackup(user, pairId) {
  const result = await apiRequest(user,
    "/v1/pairs/" + encodeURIComponent(pairId) + "/key-backup");
  return result.backup || null;
}

export async function revokePrivateSpaceInvite(user, pairId) {
  return apiRequest(user, "/v1/pairs/" + encodeURIComponent(pairId) + "/invitation", { method: "DELETE" });
}

export async function addPrivateSpaceRecord(user, pairId, type, payload) {
  validatePrivatePayload(type, payload);
  const key = await getPairSecretKey(pairId);
  const encrypted = await encryptJson({ type, payload }, key, pairId);
  const result = await apiRequest(user, "/v1/pairs/" + encodeURIComponent(pairId) + "/entries", {
    method: "POST",
    body: encrypted
  });
  return {
    id: result.entryId,
    authorUid: result.authorUid,
    createdAt: result.createdAt
  };
}

export async function savePrivateSpaceProfile(user, pairId, displayName) {
  const normalized = String(displayName || "").trim().replace(/\s+/g, " ");
  if (!normalized || normalized.length > 40 || /[\u0000-\u001f\u007f]/.test(normalized)) {
    throw new Error("Choose a display name between 1 and 40 characters.");
  }
  const records = await listPrivateSpaceRecords(user, pairId);
  const existing = records.find(record =>
    record.type === "profile" && record.authorUid === user.uid
  );
  if (existing) {
    await updatePrivateSpaceRecord(user, pairId, existing.id, "profile", { displayName: normalized });
    return { id: existing.id, displayName: normalized };
  }
  const created = await addPrivateSpaceRecord(user, pairId, "profile", { displayName: normalized });
  return { id: created.id, displayName: normalized };
}

export async function getPrivateSpaceRecordRevision(user, pairId) {
  const path = "/v1/pairs/" + encodeURIComponent(pairId) + "/entries?summary=1";
  const result = await apiRequest(user, path);
  const revision = Number(result.revision);
  if (!Number.isSafeInteger(revision) || revision < 0) {
    throw new Error("The shared diary sync status is unavailable.");
  }
  return revision;
}

export async function listPrivateSpaceRecords(user, pairId) {
  const key = await getPairSecretKey(pairId);
  const encryptedItems = [];
  let cursor = null;
  do {
    const base = "/v1/pairs/" + encodeURIComponent(pairId) + "/entries";
    const path = cursor ? base + "?before=" + encodeURIComponent(cursor) : base;
    const result = await apiRequest(user, path);
    encryptedItems.push(...(result.entries || []));
    cursor = typeof result.nextCursor === "string" && result.nextCursor ? result.nextCursor : null;
  } while (cursor);

  // The Worker returns each keyset page oldest-to-newest within that page,
  // but subsequent pages are older. Sort the combined history before display.
  encryptedItems.sort((a, b) => Number(a.created_at) - Number(b.created_at) ||
    String(a.entry_id).localeCompare(String(b.entry_id)));

  return Promise.all(encryptedItems.map(async item => {
    const decrypted = await decryptJson({
      version: item.version,
      salt: item.salt,
      iv: item.iv,
      ciphertext: item.ciphertext
    }, key, pairId);
    validatePrivatePayload(decrypted.type, decrypted.payload);
    return {
      id: item.entry_id,
      authorUid: item.author_uid,
      createdAt: item.created_at,
      type: decrypted.type,
      ...decrypted.payload
    };
  }));
}

export function takeInviteTokenFromUrl(urlString = globalThis.location?.href) {
  const url = new URL(urlString);
  const params = new URLSearchParams(url.hash.replace(/^#/, ""));
  const inviteId = params.get("invite");
  const inviteToken = params.get("secret");
  if (!inviteId && !inviteToken) return null;
  if (!/^[A-Za-z0-9_-]{43}$/.test(inviteId || "") ||
      !/^[A-Za-z0-9_-]{43}$/.test(inviteToken || "")) {
    throw new Error("This invitation link is invalid.");
  }
  return { inviteId, inviteToken };
}

export function clearInviteTokenFromUrl(urlString = globalThis.location?.href) {
  const url = new URL(urlString);
  url.hash = "";
  globalThis.history?.replaceState?.(null, "", url.pathname + url.search);
}

export async function uploadPrivateSpacePhoto(user, pairId, file, options = {}) {
  const key = await getPairSecretKey(pairId);
  const compressed = await preparePhoto(file, options);
  const envelope = await encryptBytes(compressed, key, pairId);
  const result = await apiRequest(user, "/v1/pairs/" + encodeURIComponent(pairId) + "/media", {
    method: "POST",
    body: envelope
  });
  return result.mediaId;
}

export async function getPrivateSpacePhotoRevision(user, pairId) {
  const result = await apiRequest(user,
    "/v1/pairs/" + encodeURIComponent(pairId) + "/media?summary=1");
  if (typeof result.revision !== "string" || !/^\d+:\d+$/.test(result.revision)) {
    throw new Error("The shared photo sync status is unavailable.");
  }
  return result.revision;
}

export async function listPrivateSpacePhotos(user, pairId) {
  const photos = [];
  let cursor = null;
  do {
    const base = "/v1/pairs/" + encodeURIComponent(pairId) + "/media";
    const path = cursor ? base + "?before=" + encodeURIComponent(cursor) : base;
    const result = await apiRequest(user, path);
    photos.push(...(result.photos || []));
    cursor = typeof result.nextCursor === "string" && result.nextCursor ? result.nextCursor : null;
  } while (cursor);
  return photos;
}

export async function downloadPrivateSpacePhoto(user, pairId, mediaId) {
  const key = await getPairSecretKey(pairId);
  const result = await apiRequest(user,
    "/v1/pairs/" + encodeURIComponent(pairId) + "/media/" + encodeURIComponent(mediaId));
  const bytes = await decryptBytes(result.photo, key, pairId);
  const gif = bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46;
  const png = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  const webp = bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
  const type = gif ? "image/gif" : png ? "image/png" : webp ? "image/webp" : "image/jpeg";
  return new Blob([bytes], { type });
}

export async function deletePrivateSpacePhoto(user, pairId, mediaId) {
  return apiRequest(user,
    "/v1/pairs/" + encodeURIComponent(pairId) + "/media/" + encodeURIComponent(mediaId),
    { method: "DELETE" });
}

export async function restorePrivateSpaceKey(backupText, passphrase, expectedPairId) {
  const restored = await restoreEncryptedKeyBackup(backupText, passphrase, expectedPairId);
  await storePairSecret(restored.pairId, restored.pairSecret);
  return { pairId: restored.pairId };
}

export async function updatePrivateSpaceRecord(user, pairId, entryId, type, payload) {
  validatePrivatePayload(type, payload);
  const key = await getPairSecretKey(pairId);
  const encrypted = await encryptJson({ type, payload }, key, pairId);
  return apiRequest(user,
    "/v1/pairs/" + encodeURIComponent(pairId) + "/entries/" + encodeURIComponent(entryId),
    { method: "PUT", body: encrypted });
}

export async function deletePrivateSpaceRecord(user, pairId, entryId) {
  return apiRequest(user,
    "/v1/pairs/" + encodeURIComponent(pairId) + "/entries/" + encodeURIComponent(entryId),
    { method: "DELETE" });
}

export async function exportPrivateSpaceArchive(user, pairId) {
  return apiRequest(user, "/v1/pairs/" + encodeURIComponent(pairId) + "/export");
}

export async function getPairDeletionRequest(user, pairId) {
  return (await apiRequest(user, "/v1/pairs/" + encodeURIComponent(pairId) + "/deletion")).deletion;
}

export async function requestPairDeletion(user, pairId) {
  return apiRequest(user, "/v1/pairs/" + encodeURIComponent(pairId) + "/deletion/request", { method: "POST" });
}

export async function cancelPairDeletion(user, pairId) {
  return apiRequest(user, "/v1/pairs/" + encodeURIComponent(pairId) + "/deletion/cancel", { method: "POST" });
}

export async function declinePairDeletion(user, pairId) {
  return apiRequest(user, "/v1/pairs/" + encodeURIComponent(pairId) + "/deletion/decline", { method: "POST" });
}

export async function confirmPairDeletion(user, pairId) {
  return apiRequest(user, "/v1/pairs/" + encodeURIComponent(pairId) + "/deletion/confirm", { method: "POST" });
}


export async function deletePrivateSpace(user, pairId) {
  return apiRequest(user, "/v1/pairs/" + encodeURIComponent(pairId) + "/deletion/delete", {
    method: "POST"
  });
}
