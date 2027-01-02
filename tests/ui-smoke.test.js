import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, writeFile, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import * as api from "../src/api-client.js";

const html = await readFile(new URL("../index.html", import.meta.url), "utf8");

test("every script-referenced element ID exists exactly once in the page", () => {
  const ids = [...html.matchAll(/\bid=["']([^"']+)["']/g)].map(match => match[1]);
  const idSet = new Set(ids);
  const duplicateIds = ids.filter((id, index) => ids.indexOf(id) !== index);
  const referencedIds = [...html.matchAll(/\$\(["']([^"']+)["']\)/g)].map(match => match[1]);
  const missingIds = [...new Set(referencedIds)].filter(id => !idSet.has(id));
  assert.deepEqual(duplicateIds, []);
  assert.deepEqual(missingIds, []);
});

test("pairing, recovery, export and deletion controls are present", () => {
  for (const id of [
    "acceptInvitePanel", "inviteRecoveryPassphrase", "inviteRecoveryConfirm",
    "acceptInvite", "createRecoveryPassphrase", "confirmCreateRecoveryPassphrase",
    "createSpaceStatus", "createSpace", "inviteLink", "revokeInvite", "activePair", "recordForm",
    "recoveryDetails", "recoveryFile", "recoveryPassphrase", "restoreAccountKey", "restoreKey", "recoveryStatus",
    "exportSpace", "deleteSpaceStatus", "deleteSpaceNow",
    "spaceSwitcherWrap", "spaceSwitcher", "createAdditionalSpace", "createAdditionalSpaceStatus",
    "additionalRecoveryPassphrase", "additionalRecoveryConfirm"
  ]) {
    assert.match(html, new RegExp('\\bid="' + id + '"'));
  }
  assert.doesNotMatch(html, /localStorage/);
  assert.doesNotMatch(html, /window\.prompt/);
  assert.match(html, /Secure your diary for a new device \(required\)/);
  assert.match(html, /<summary>Restore this diary on a new device<\/summary>/);
  assert.match(html, /recovery phrase of at least 12 characters/);
  assert.match(html, /Your encrypted key backup is saved to your account/);
  assert.match(html, /Set a recovery phrase of at least 12 characters/);
  assert.match(html, /if \(passphrase\.length < 12 \|\| passphrase\.length > 256\)/);
  assert.match(html, /tw_key_backup_" \+ currentUser\.uid \+ "_"/);
  assert.match(html, /tw_key_backup_synced_" \+ currentUser\.uid \+ "_"/);
  for (const id of ["inviteRecoveryPassphrase", "inviteRecoveryConfirm", "createRecoveryPassphrase",
    "confirmCreateRecoveryPassphrase", "additionalRecoveryPassphrase", "additionalRecoveryConfirm"]) {
    assert.match(html, new RegExp('id="' + id + '"[^>]*required'));
  }
  assert.match(html, /This is an encrypted diary data export, not a key backup/);
  assert.match(html, /Join our diary/);
  assert.match(html, /redeemPrivateSpaceInvite\(\s*currentUser,\s*pendingInvite\.inviteId,\s*pendingInvite\.inviteToken,\s*passphrase \|\| null/);
  assert.match(html, /createPrivateSpaceInvite\(\s*currentUser,\s*globalThis\.location\.href,\s*recoveryPassphrase \|\| null/);
  const exportButtonPosition = html.indexOf('id="exportSpace"');
  const exportDownloadPosition = html.indexOf('id="exportNotice"');
  assert.ok(exportButtonPosition >= 0 && exportDownloadPosition > exportButtonPosition,
    "the generated export download option must appear directly below the export control");
  assert.match(html, /id="exportNotice"[^>]*aria-live="polite"/);
});


test("both members can see and edit their encrypted shared display names", () => {
  for (const id of ["yourDisplayName", "partnerDisplayName", "pairDisplayName", "savePairDisplayName", "pairProfileStatus"]) {
    assert.ok(html.includes('id="' + id + '"'));
  }
  assert.ok(html.includes("Your name in this private space"));
  assert.ok(html.includes("savePrivateSpaceProfile(profileUser, profilePairId, name)"));
  assert.ok(html.includes("refreshPairProfiles(items)"));
});


test("shared diary cards identify the author and flag same-browser pairings", async () => {
  assert.ok(html.includes('className = "record-message-author"'));
  assert.ok(html.includes('className = "record-message-meta"'));
  assert.ok(html.includes('className = "record-message-time"'));
  assert.ok(html.includes("displayNamesByUid.get(item.authorUid)"));
  assert.ok(html.includes("author.textContent = authorName"));
  assert.ok(html.includes("pair.same_browser"));
  assert.ok(html.includes("both accounts first joined from this same browser profile"));
  const apiSource = await readFile(new URL("../src/api-client.js", import.meta.url), "utf8");
  const keyStoreSource = await readFile(new URL("../src/key-store.js", import.meta.url), "utf8");
  assert.ok(apiSource.includes('"x-tw-device-id": deviceId'));
  assert.ok(keyStoreSource.includes("export async function getOrCreateDeviceId()"));
  assert.ok(keyStoreSource.includes('indexedDB.open(DB_NAME, 2)'));
  assert.ok(!keyStoreSource.includes("localStorage"));
});

test("invitation URL fragment reads both independent one-time values", () => {
  const inviteId = "A".repeat(43);
  const inviteToken = "B".repeat(43);
  const parsed = api.takeInviteTokenFromUrl(
    "https://project-two-preview.pages.dev/#invite=" + inviteId + "&secret=" + inviteToken
  );
  assert.deepEqual(parsed, { inviteId, inviteToken });
});

test("a captured invitation remains visible during periodic private-space refresh", () => {
  assert.match(html, /async function showInviteAcceptance\(\)[\s\S]*?if \(!pendingInvite \|\| !currentUser\) return false;[\s\S]*?checkPrivateSpaceInvite[\s\S]*?acceptInvitePanel/);
  assert.match(html, /result\?\.reason === "same_account"/);
  assert.match(html, /result\?\.alreadyMember === true/);
  const refresh = html.slice(html.indexOf("async function refreshSpaces()"), html.indexOf("async function bootstrapForUser"));
  assert.match(refresh, /if \(await showInviteAcceptance\(\)\) return;/);
  const bootstrap = html.slice(html.indexOf("async function bootstrapForUser"), html.indexOf("async function renderRecords"));
  assert.match(bootstrap, /if \(await showInviteAcceptance\(\)\) return;/);
});

test("missing local keys show account recovery instead of PIN setup", async () => {
  assert.match(html, /await hasPairSecret\(pair\.pair_id\)/);
  assert.match(html, /dataset\.privacyLocked = "key-missing"/);
  assert.match(html, /tw:privacy-key-missing/);
  assert.match(html, /id="restoreAccountKey"/);
  assert.match(html, /getPrivateSpaceKeyBackup\(currentUser, pairId\)/);
  assert.match(html, /No encrypted key backup is saved to this account/);
  const book = await readFile(new URL("../src/diary-book.js", import.meta.url), "utf8");
  assert.match(book, /tw:privacy-key-missing/);
  assert.match(book, /pair\.dataset\.privacyLocked === "key-missing"/);
  assert.match(html, /savePrivateSpaceKeyBackup\(currentUser, recoveryPairId, backupText\)/);
});

test("all recovery passphrase fields have accessible show/hide controls", () => {
  for (const id of [
    "inviteRecoveryPassphrase", "inviteRecoveryConfirm",
    "createRecoveryPassphrase", "confirmCreateRecoveryPassphrase",
    "additionalRecoveryPassphrase", "additionalRecoveryConfirm", "recoveryPassphrase"
  ]) {
    assert.match(html, new RegExp('data-password-toggle="' + id + '"'));
    assert.match(html, new RegExp('id="' + id + '"[^>]*type="password"'));
  }
  assert.match(html, /button\.setAttribute\("aria-pressed", String\(reveal\)\)/);
});

test("the page's imported API surface exists and is callable", () => {
  for (const name of [
    "createPrivateSpaceInvite", "checkPrivateSpaceInvite", "redeemPrivateSpaceInvite", "listPrivateSpaces", "revokePrivateSpaceInvite",
    "addPrivateSpaceRecord", "listPrivateSpaceRecords", "uploadPrivateSpacePhoto",
    "listPrivateSpacePhotos", "downloadPrivateSpacePhoto", "deletePrivateSpacePhoto",
    "deletePrivateSpaceRecord", "exportPrivateSpaceArchive", "getPairDeletionRequest",
    "requestPairDeletion", "cancelPairDeletion", "declinePairDeletion",
    "confirmPairDeletion", "restorePrivateSpaceKey", "getPrivateSpaceKeyBackup",
    "savePrivateSpaceKeyBackup", "updatePrivateSpaceRecord",
    "savePrivateSpaceProfile"
  ]) {
    assert.equal(typeof api[name], "function", name + " must be exported");
  }
});


test("recipients see invitation context before Google sign-in", () => {
  assert.match(html, /id="authInviteNotice"/);
  assert.match(html, /Invitation detected/);
  assert.match(html, /Sign in with your Google account to join/);
  assert.match(html, /id="inviteSignedInEmail"/);
  assert.doesNotMatch(html, /recipientEmail/);
  assert.match(html, /result\?\.reason === "wrong_recipient"/);
  assert.match(html, /signInWithPopup\(auth, provider\)/);
});

test("invitation sharing reports clipboard success only after a confirmed write", () => {
  assert.match(html, /<textarea id="inviteLink"/);
  assert.match(html, /id="copyInvite"/);
  assert.match(html, /id="shareInvite"/);
  assert.match(html, /id="selectInvite"/);
  assert.match(html, /navigator\.share\(/);
  assert.match(html, /await navigator\.clipboard\.writeText\(value\)/);
  assert.match(html, /document\.execCommand\("copy"\)/);
  assert.match(html, /setSelectionRange\(0, field\.value\.length\)/);
  assert.doesNotMatch(html, /function legacyCopyInvitationLink\(value\)/);
});

test("recipients can paste an invitation link before or after signing in", () => {
  for (const id of ["authInviteUrl", "signedInInviteUrl", "continueAuthInvite", "continueSignedInInvite"]) {
    assert.match(html, new RegExp('id="' + id + '"'));
  }
  assert.match(html, /async function continueWithPastedInvite\(inputId, statusId\)/);
  assert.match(html, /takeInviteTokenFromUrl\(value\)/);
  assert.match(html, /sessionStorage\.setItem\(["']tw_pending_invite["']/);
  assert.match(html, /event\.key === "Enter"/);
  assert.match(html, /showInviteAcceptance\(\)/);
  assert.match(html, /<details class="fold invite-paste" id="signedInInviteEntry">[\s\S]*?<summary>Already have an invitation link\?/);
  assert.match(html, /\$\("signedInInviteEntry"\)\.open = true/);
});


test("pending invitation links are persisted beyond one browser tab", async () => {
  const keyStore = await import("../src/key-store.js");
  assert.equal(typeof keyStore.storePendingInvite, "function");
  assert.equal(typeof keyStore.getPendingInvite, "function");
  assert.match(html, /from "\.\/src\/key-store\.js"/);
  assert.match(html, /await getPendingInvite\(pair\.pair_id\)/);
  assert.match(html, /await storePendingInvite\(invite\.pairId, invite\.inviteUrl, invite\.expiresAt\)/);
  assert.match(await readFile(new URL("../src/key-store.js", import.meta.url), "utf8"), /inviteExpiresAt/);
});

test("lost invitation links have a safe cancel-and-recreate path", () => {
  assert.match(html, /id="lostInviteNotice"/);
  assert.match(html, /Cancel &amp; start over/);
  assert.match(html, /the service cannot reconstruct the one-time secret/i);
  assert.match(html, /Invite your person/);
});


test("refreshing a pending space trusts persistent invite storage, not the current tab", () => {
  const refresh = html.slice(html.indexOf("async function refreshSpaces()"), html.indexOf("async function bootstrapForUser"));
  assert.match(refresh, /await showPendingPair\(chosen\)/);
  assert.doesNotMatch(refresh, /sessionStorage\.getItem\(["']tw_invite_/);
  assert.match(html, /They set their own recovery phrase; an encrypted backup is saved privately to their account/);
});

test("invitation entry verifies account eligibility before presenting the join action", () => {
  assert.match(html, /id="inviteValidationNotice"/);
  assert.match(html, /id="openExistingSpace"/);
  assert.match(html, /id="switchInviteAccount"/);
  assert.match(html, /id="retryInviteCheck"/);
  assert.match(html, /Join our diary/);
  assert.match(html, /Opening your private space/);
  assert.match(html, /No space has been joined/);
  assert.match(html, /await checkPrivateSpaceInvite\(/);
});

test("recipient prepares the encrypted key and backup before one-time redemption", async () => {
  const source = await readFile(new URL("../src/api-client.js", import.meta.url), "utf8");
  assert.match(source, /function requireRecoveryPassphrase\(passphrase\)/);
  assert.equal((source.match(/requireRecoveryPassphrase\(backupPassphrase\)/g) || []).length, 2);
  assert.match(source, /const keyBackup = await createEncryptedKeyBackup\(pairId, pairSecret, backupPassphrase\)/);
  assert.match(source, /const keyBackup = await createEncryptedKeyBackup\(prepared\.pairId, pairSecret, backupPassphrase\)/);
  const start = source.indexOf("export async function redeemPrivateSpaceInvite(");
  const end = source.indexOf("\nexport async function listPrivateSpaces(", start);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  const flow = source.slice(start, end);
  const preflight = flow.indexOf("checkPrivateSpaceInvite(");
  const decrypt = flow.indexOf("decryptPairSecretFromInvite(");
  const backup = flow.indexOf("createEncryptedKeyBackup(");
  const store = flow.indexOf("storePairSecret(");
  const consume = flow.indexOf('/v1/invitations/redeem');
  assert.ok(preflight >= 0 && decrypt > preflight);
  assert.ok(backup > decrypt && store > backup);
  assert.ok(consume > store);
});

test("Google is the only interactive sign-in method", async () => {
  assert.match(html, /id="googleLogin"/);
  assert.match(html, /signInWithPopup\(auth, provider\)/);
  assert.match(html, /provider\.setCustomParameters\(\{ prompt: "select_account" \}\)/);
  for (const legacyControl of [
    "emailAuthForm", "authEmail", "authPassword", "emailSubmit",
    "emailModeToggle", "emailReset", "emailVerificationNotice"
  ]) {
    assert.doesNotMatch(html, new RegExp('id="' + legacyControl + '"'));
  }
  assert.doesNotMatch(html, /signInWithEmailAndPassword|createUserWithEmailAndPassword|sendPasswordResetEmail/);
  assert.doesNotMatch(html, /verification mail|No verification mail/);
  assert.doesNotMatch(html, /id="recipientEmail"/);
  const apiSource = await readFile(new URL("../src/api-client.js", import.meta.url), "utf8");
  const workerSource = await readFile(new URL("../workers/api/worker.js", import.meta.url), "utf8");
  assert.doesNotMatch(apiSource, /recipientEmail/);
  assert.match(workerSource, /Object\.keys\(body\)\.sort\(\)\.join\(","\) !== "inviteId,inviteProofHash,keyEnvelope,pairId"/);
  assert.match(workerSource, /recipient_email_hash IS NULL OR recipient_email_hash = \?/);
});

test("fixed recovery passphrases exist only in tests and each participant can use a different one", async () => {
  const tests = await readFile(new URL("./key-backup.test.js", import.meta.url), "utf8");
  assert.match(tests, /TEST_ONLY_SENDER_PHRASE/);
  assert.match(tests, /TEST_ONLY_RECIPIENT_PHRASE/);
  assert.match(tests, /different test-only recovery phrases/);
  assert.doesNotMatch(html, /TEST ONLY sender amber river 2026|TEST ONLY recipient silver sky 2026/);
});


test("the signed-in space is a two-page diary with structured entries and legacy inline stickers", async () => {
  const book = await readFile(new URL("../src/diary-book.js", import.meta.url), "utf8");
  assert.match(book, /const pairSummary = \$\("pairSummary"\)/);
  assert.match(book, /if \(pairSummary\) heading\.append\(pairSummary\)/);
  assert.match(book, /book-spread/);
  assert.match(book, /book-page-left/);
  assert.match(book, /book-page-right/);
  assert.match(book, /settings-screen/);
  assert.match(book, /settingsButton\.addEventListener\("click"/);
  assert.match(book, /backButton\.addEventListener\("click"/);
  assert.match(book, /signedInDiary/);
  assert.match(book, /observe\(\$\("diary"\)/);
  assert.match(book, /settingsScreen\.classList\.remove\("hidden"\)/);
  assert.match(book, /bookScreen\.classList\.remove\("hidden"\)/);
  assert.match(book, /mobile-page-nav/);
  assert.match(book, /function selectMobilePage\(side\)/);
  assert.match(book, /leftPageButton\.setAttribute\("aria-label", "Show memory pages"\)/);
  assert.match(book, /rightPageButton\.setAttribute\("aria-label", "Show writing page"\)/);
  assert.match(book, /record-pager/);
  assert.match(book, /function updateRecordPages\(reset = false\)/);
  assert.match(book, /recordPageLabel\.textContent/);
  assert.doesNotMatch(html, /function paginateRecordBody/);
  assert.match(html, /groupEntriesByLocalDate\(filtered\)/);
  assert.match(book, /recordPageGroups = days\.map/);
  assert.match(book, /recordPageHead\.append\(recordPageHeadCopy, refreshButton\)/);
  assert.match(book, /recordFormActions\.append\(saveRecordButton, cancelEditButton\)/);
  assert.match(book, /function syncHideButtonPlacement\(\)/);
  assert.match(book, /bookScreen\.append\(bookToolbar,\s*tabs,\s*mobilePageNav,\s*spread\)/);
  assert.ok(html.indexOf('id="backupNotice"') < html.indexOf('id="activePair"'));
  assert.match(book, /contenteditable/);
  assert.match(book, /insertSticker/);
  assert.match(book, /function serializeEditor\(\)/);
  assert.match(book, /return encodeEntryDocument\(\{ v: 1, b: blocks, o: objects \}\)/);
  assert.match(book, /pushRun\(runs, \{ t: "sticker", n: node\.dataset\.sticker \}\)/);
  assert.match(book, /ENTRY_STYLE_OPTIONS\.photoWidths\.includes\(width\)/);
  assert.match(book, /function parseLegacyEntry\(rawValue\)/);
  assert.match(book, /insertPhoto/);
  assert.match(book, /function parseLegacyEntry\(rawValue\)/);
  assert.match(book, /function renderEntry\(container, body, options = \{\}\)/);
  assert.match(book, /tw:upload-inline-photo/);
  assert.match(book, /tw:load-inline-photo/);
  assert.match(book, /form\.addEventListener\("submit", syncEditor, true\)/);
  assert.match(html, /tw:upload-inline-photo/);
  assert.match(html, /tw:load-inline-photo/);
  assert.match(html, /inlinePhotoObjectUrls/);
  assert.doesNotMatch(book, /Math\.round\(event\.clientY/);

  const path = join(tmpdir(), "project-two-diary-book-check-" + process.pid + ".mjs");
  try {
    await writeFile(path, book, "utf8");
    const checked = spawnSync(process.execPath, ["--check", path], { encoding: "utf8" });
    assert.equal(checked.status, 0, checked.stderr || checked.stdout);
  } finally {
    await unlink(path).catch(() => {});
  }
});

test("an already-accepted invitation opens the existing diary without an extra click", () => {
  const start = html.indexOf("async function showInviteAcceptance()");
  const end = html.indexOf("function showNoPair()", start);
  const flow = html.slice(start, end);
  assert.match(flow, /if \(result\?\.alreadyMember === true\)[\s\S]*?pendingInvite = null/);
  assert.match(flow, /sessionStorage\.removeItem\(["']tw_pending_invite["']\)/);
  assert.match(flow, /notice\.classList\.add\("hidden"\)/);
  assert.match(flow, /setStatus\("You are already a member\. Opening your private space…"\)/);
  assert.match(flow, /return false;/);
});

test("a missing local key explains how to unlock the diary instead of looking like an empty chat", () => {
  const start = html.indexOf("async function renderRecords(");
  const end = html.indexOf("function cancelRecordEdit()", start);
  const flow = html.slice(start, end);
  assert.match(flow, /This device does not have the private key for this diary/);
  assert.match(flow, /tw:open-settings/);
  assert.match(flow, /This device does not have the private key for this diary/);
  assert.match(flow, /Restore it from your encrypted backup in Settings/);
});


test("the device-local privacy PIN is separate from the shared encryption and recovery keys", async () => {
  const keyStore = await import("../src/key-store.js");
  for (const name of ["getPrivacyPinConfig", "setPrivacyPin", "verifyPrivacyPin", "clearPrivacyPin"]) {
    assert.equal(typeof keyStore[name], "function", name + " must be exported");
  }
  const pinModule = await readFile(new URL("../src/privacy-pin.js", import.meta.url), "utf8");
  assert.match(pinModule, /PBKDF2/);
  assert.match(pinModule, /600_000/);
  assert.match(pinModule, /isValidPrivacyPin/);
  assert.doesNotMatch(html, /localStorage/);
  assert.match(html, /tw:privacy-lock-request/);
  assert.match(html, /tw:privacy-unlock-request/);
  assert.match(html, /privacyLocked/);
});

test("new diary memories append in chronological order", async () => {
  const source = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const start = source.indexOf("async function renderRecords(");
  const end = source.indexOf("function cancelRecordEdit()", start);
  const flow = source.slice(start, end);
  assert.match(flow, /items\.filter\(item => \{/);
  assert.match(flow, /item\.type !== activeTab/);
  assert.doesNotMatch(flow, /\.reverse\(\)/);
});

test("the diary editor supports draggable, resizable stickers and emoji objects", async () => {
  const book = await readFile(new URL("../src/diary-book.js", import.meta.url), "utf8");
  assert.match(book, /object-resize-handle/);
  assert.match(book, /pointermove/);
  assert.match(book, /dataset\.x/);
  assert.match(book, /dataset\.y/);
  assert.match(book, /dataset\.size/);
  assert.match(book, /objects\.push\(\{ t: "emoji", v: node\.dataset\.emoji, x, y, s: size \}\)/);
  assert.match(book, /objects\.push\(\{ t: "sticker", n: node\.dataset\.sticker, x, y, s: size \}\)/);
  assert.match(book, /bear-bunny-hug/);
});
test("a forgotten device PIN can be reset only through the participant's encrypted key backup", async () => {
  const book = await readFile(new URL("../src/diary-book.js", import.meta.url), "utf8");
  assert.match(html, /tw:privacy-recovery-request/);
  assert.match(html, /restorePrivateSpaceKey\(backupText, passphrase, recoveryPairId\)/);
  assert.match(html, /Set a new device PIN below to open your diary/);
  assert.match(book, /Forgot PIN\? Restore with my recovery backup/);
});

test("diary navigation, page actions, local search and hide controls are connected", async () => {
  const book = await readFile(new URL("../src/diary-book.js", import.meta.url), "utf8");
  assert.match(html, /id="recordSearch"/);
  assert.match(book, /recordPager\.append\(previousRecordPage, recordPageLabel, nextRecordPage\)/);
  assert.match(book, /recordPageIndex/);
  assert.match(book, /recordSearch\.addEventListener\("input"/);
  assert.match(html, /data-edit-record/);
  assert.match(html, /data-delete-record/);
  assert.match(html, /updatePrivateSpaceRecord\(currentUser, pairId/);
  assert.match(html, /renderRecords\(true\)/);
  assert.match(book, /Previous memory page/);
  assert.match(book, /Next memory page/);
  assert.match(book, /recordFormActions\.append\(saveRecordButton, cancelEditButton\)/);
  assert.match(book, /function syncHideButtonPlacement\(\)/);
});

test("Our Story pagination uses one locally dated page with stacked message blocks", async () => {
  const book = await readFile(new URL("../src/diary-book.js", import.meta.url), "utf8");
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.match(book, /recordPageGroups = days\.map/);
  assert.match(book, /\.record-day-messages\{display:flex;flex-direction:column;gap:12px\}/);
  assert.match(book, /\.record-message\{position:relative/);
  assert.match(book, /\.record-entry-body\{position:relative/);
  assert.match(book, /const placementRoot = object\.closest\("\.letter-canvas,\.record-entry-body"\)/);
  assert.match(html, /groupEntriesByLocalDate\(filtered\)/);
  assert.match(html, /day\.className = "record-card record-day"/);
  assert.match(html, /className = "record-message"/);
  assert.match(html, /time\.className = "record-message-time"/);
  assert.match(html, /body\.dataset\.entryContent = String\(item\.id\)/);
  assert.doesNotMatch(html, /paginateRecordBody/);
  assert.match(book, /ResizeObserver/);
  assert.match(book, /\.book-page \.record-list\{display:flex;flex-direction:column;gap:4px/);
  assert.match(book, /overflow-y:auto;margin:8px 0 6px/);
  assert.match(book, /textContent: "Take a look inside"/);
  assert.match(book, /textContent = "Hide diary 🔒"/);
});

test("the inline application module parses as JavaScript", async () => {
  const match = html.match(/<script type="module">([\s\S]*?)<\/script>/);
  assert.ok(match, "application module must be present");
  const path = join(tmpdir(), "project-two-inline-module-check-" + process.pid + ".mjs");
  try {
    await writeFile(path, match[1], "utf8");
    const checked = spawnSync(process.execPath, ["--check", path], { encoding: "utf8" });
    assert.equal(checked.status, 0, checked.stderr || checked.stdout);
  } finally {
    await unlink(path).catch(() => {});
  }
});


test("signed-in welcome uses handwriting and a softly offset clipped-corner profile note", async () => {
  const book = await readFile(new URL("../src/diary-book.js", import.meta.url), "utf8");
  assert.match(html, /fonts\.googleapis\.com\/css2\?family=Kalam/);
  assert.match(book, /#hello\{text-align:left;font:clamp\(30px,4\.2vw,40px\)\/1\.12 Kalam,cursive/);
  assert.match(book, /#userProfile \.profile-label\{font:700 11px\/1\.2 Kalam,cursive/);
  assert.match(book, /#userProfile #userEmail\{font:15px\/1\.3 Kalam,cursive/);
  assert.match(book, /translateX\(5px\) rotate\(-1\.2deg\)/);
  assert.match(book, /clip-path:polygon\(0 0,calc\(100% - 18px\) 0,100% 18px,100% 100%,0 100%\)/);
  assert.match(book, /max-width:min\(440px,calc\(100% - 20px\)\)/);
});

test("emoji-only insertion leaves a usable caret for writing immediately afterwards", async () => {
  const book = await readFile(new URL("../src/diary-book.js", import.meta.url), "utf8");
  const start = book.indexOf("function placeCaretAfter(node, selection)");
  const end = book.indexOf("\n  function insertNode(node)", start);
  assert.notEqual(start, -1, "inserted objects need a helper that restores an editable caret");
  assert.notEqual(end, -1);
  const caret = book.slice(start, end);
  assert.match(caret, /node\.nextSibling/);
  assert.match(caret, /document\.createTextNode\("\\u200B"\)/);
  assert.match(caret, /range\.setStart\(caretNode, offset\)/);
  assert.match(book, /placeCaretAfter\(node, selection\)/);
  assert.match(book, /replace\(\/\\u200B\/g, ""\)/);
});

test("Hide stays reachable in the fixed toolbar on every screen size", async () => {
  const book = await readFile(new URL("../src/diary-book.js", import.meta.url), "utf8");
  assert.match(book, /function syncHideButtonPlacement\(\)/);
  assert.match(book, /hideMessagesButton\.parentNode !== bookToolbar/);
  assert.match(book, /bookToolbar\.append\(hideMessagesButton\)/);
  assert.doesNotMatch(book, /hidePlacementQuery\.matches\s*\?\s*mobilePageNav/);
  assert.match(book, /\.mobile-page-nav\{display:none!important\}/);
  assert.match(book, /\.book-toolbar #hideMessages/);
  assert.match(book, /"aria-label": "Diary pages"/);
});

test("emoji, stickers and inline photos have explicit remove controls in the editor", async () => {
  const book = await readFile(new URL("../src/diary-book.js", import.meta.url), "utf8");
  assert.match(book, /function attachDeleteControl\(object, label\)/);
  assert.ok(book.indexOf("function attachDeleteControl") < book.indexOf("function createPlacementObject"), "photo delete helper must be shared with inline-photo creation");
  assert.match(book, /className: "object-delete-handle"/);
  assert.match(book, /object\.remove\(\)/);
  assert.match(book, /function createEditablePhoto\(mediaId, width\)/);
  assert.match(book, /objectFit: "contain"/);
  assert.match(book, /delete node\.dataset\.stickerStyle/);
  assert.match(book, /className: "deletable-inline-photo"/);
  assert.match(book, /setAttribute\("role", readOnly \? "img" : "group"\)/);
  assert.match(book, /aria-label", "Inserted private photo"/);
  assert.match(book, /node\.classList\?\.contains\("deletable-inline-photo"\)/);
  assert.match(book, /function createEntryPhoto\(run, editable\)/);
  assert.match(book, /if \(photo\) loadEditablePhoto\(photo\)/);
  assert.match(book, /Remove this " \+ label/);
});

test("clearing search restores the reading page that was active before the search", async () => {
  const book = await readFile(new URL("../src/diary-book.js", import.meta.url), "utf8");
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.match(book, /let searchReturnPageIndex = null/);
  assert.match(book, /searchReturnPageIndex = recordPageIndex/);
  assert.match(book, /restorePageIndex = searchReturnPageIndex/);
  assert.match(book, /tw:records-restore-page/);
  assert.match(html, /pendingRestoreRecordPageIndex = restorePageIndex/);
  assert.match(html, /detail: \{ pageIndex \}/);
  assert.match(html, /if \(recordsLoading\) \{/);
  assert.match(html, /pendingRecordsRenderUseCache/);
});

test("the sticker shelf offers our own stickers and still renders old Noto entries", async () => {
  const book = await readFile(new URL("../src/diary-book.js", import.meta.url), "utf8");
  assert.match(book, /const ANIMATED_ITEMS = \[/);
  assert.doesNotMatch(book, /fonts\.gstatic\.com/);
  assert.doesNotMatch(book, /Animated emoji GIFs · Noto/);
  assert.match(book, /name: "us-miss"/);
  assert.match(book, /className: \"placed-emoji\", textContent: old\.emoji/);
  assert.doesNotMatch(book, /googlefonts\.github\.io\/noto-emoji-animation/);
  assert.match(book, /\[\.\.\.STICKER_ITEMS, \.\.\.ANIMATED_ITEMS\]/);
  assert.match(book, /function createStickerImage\(name, className = "", alt = ""\)/);
});;

test("temporary pairing refresh failures preserve the current invitation screen", () => {
  const refresh = html.slice(html.indexOf("async function refreshSpaces()"), html.indexOf("async function bootstrapForUser"));
  assert.match(refresh, /inviteCreationInProgress/);
  assert.match(refresh, /spacesRefreshInFlight/);
  assert.match(refresh, /refreshEpoch !== inviteCreationEpoch/);
  assert.match(refresh, /Your current screen and invitation link are still here/);
  const catchBlock = refresh.slice(refresh.indexOf("} catch (error) {"));
  assert.doesNotMatch(catchBlock, /showNoPair\(\)/);
  assert.match(refresh, /lastKnownPendingPair/);
});

test("invite screen offers quick share, WhatsApp and email actions", () => {
  for (const id of ["shareInvite", "whatsappInvite", "emailInvite", "copyInvite", "inviteTargetMessage"]) {
    assert.match(html, new RegExp('id="' + id + '"'));
  }
  assert.match(html, /https:\/\/wa\.me\/\?text=/);
  assert.match(html, /mailto:/);
  assert.match(html, /navigator\.share\(/);
  assert.match(html, /Send this private one-time link only to the person you want to invite/i);
});

test("diary and chat controls stay inside the connected two-person space", () => {
  assert.doesNotMatch(html, /id="startPrivateChat"/);
  assert.doesNotMatch(html, /id="invitePersonShortcut"|id="viewPendingInviteShortcut"|id="openDiaryBookShortcut"/);
  const noPair = html.slice(html.indexOf("function showNoPair()"), html.indexOf("async function showInviteAcceptance()"));
  assert.match(noPair, /hideSpacePanels\(\);[\s\S]*?\$\("noPair"\)\.classList.remove\("hidden"\)/);
  const pending = html.slice(html.indexOf("async function showPendingPair("), html.indexOf("async function showActivePair("));
  assert.match(pending, /hideSpacePanels\(\);[\s\S]*?\$\("pendingPair"\)\.classList.remove\("hidden"\)/);
  const active = html.slice(html.indexOf("async function showActivePair("), html.indexOf("async function deleteCurrentSpace("));
  assert.match(active, /\$\("activePair"\)\.classList.remove\("hidden"\)/);
  assert.match(active, /tw:privacy-lock-state/);
  assert.match(html, /id="diaryTab"/);
  assert.match(html, /id="chatTab"/);
});


test("either participant can delete one shared space after a clear confirmation", async () => {
  const apiClient = await readFile(new URL("../src/api-client.js", import.meta.url), "utf8");
  const worker = await readFile(new URL("../workers/api/worker.js", import.meta.url), "utf8");
  assert.match(html, /id="deleteSpaceNow"/);
  assert.match(html, /Either you or your partner can delete this space/);
  assert.match(html, /window\.confirm\([\s\S]*?Delete this shared space for both people/);
  assert.match(apiClient, /export async function deletePrivateSpace/);
  assert.match(worker, /action === "delete" && request\.method === "POST"/);
  assert.match(worker, /DELETE FROM entries WHERE pair_id = \?/);
  assert.match(worker, /DELETE FROM media WHERE pair_id = \?/);
  assert.match(worker, /DELETE FROM pairs WHERE pair_id = \?/);
  assert.match(html, /verifyActiveSpaceMembership\(\)/);
});

test("the diary book reconciles login state even when the privacy event fires before its script loads", async () => {
  const book = await readFile(new URL("../src/diary-book.js", import.meta.url), "utf8");
  const active = html.slice(html.indexOf("async function showActivePair("), html.indexOf("async function deleteCurrentSpace("));
  assert.match(active, /dataPrivacyLocked|dataset\.privacyLocked = "pending"/);
  assert.match(active, /dataset\.privacyLocked = privacyPinConfigured \? String\(privacyLocked\) : "pin-required"/);
  assert.match(book, /pair\.dataset\.privacyLocked === "true"/);
  assert.match(book, /pair\.dataset\.privacyLocked === "false"/);
  assert.match(book, /document\.addEventListener\("tw:open-diary-book", showDiaryBook\)/);
  assert.match(book, /if \(!pair\.classList\.contains\("hidden"\)\)/);
  assert.match(book, /pair\.dataset\.privacyLocked = "true"/);
  assert.match(book, /pair\.dataset\.privacyLocked = "false"/);
});


test("status updates remain safe and deletion reports completion or failure", () => {
  assert.match(html, /function setText\(id, value\)/);
  assert.match(html, /if \(node\) node\.textContent/);
  assert.match(html, /function setStatus\(message\) \{ setText\("appStatus"/);
  const deletion = html.slice(html.indexOf("async function deleteCurrentSpace()"), html.indexOf("async function verifyActiveSpaceMembership()"));
  assert.match(deletion, /setText\("deleteSpaceStatus"/);
  assert.match(deletion, /Could not delete this shared space/);
});

test("the shared diary opens as one simple writing-first page and chat stays hidden", async () => {
  const book = await readFile(new URL("../src/diary-book.js", import.meta.url), "utf8");
  assert.match(html, /<button id="chatTab"[^>]*hidden/);
  assert.match(html, /Title \(optional\)/);
  assert.match(html, /placeholder="Write a memory here…"/);
  assert.match(book, /\.book-spread\{display:flex;flex-direction:column/);
  assert.match(book, /\.book-page-right\{order:0/);
  assert.match(book, /#chatTab\{display:none!important\}/);
  assert.match(book, /Write in our diary/);
  assert.match(book, /bookToolbar\.append\(hideMessagesButton\)/);
  assert.match(book, /\.book-toolbar #hideMessages/);
  assert.match(book, /Your person can read it too/);
  assert.match(book, /Tap a starter or write your own/);
  assert.match(html, /Save to our diary ♡/);
});


test("an active diary can create another independent two-person space", () => {
  assert.match(html, /id="createAdditionalSpace"/);
  assert.match(html, /id="additionalSpaceSetup"/);
  assert.match(html, /id="confirmCreateAdditionalSpace"/);
  assert.match(html, /id="cancelCreateAdditionalSpace"/);
  assert.match(html, /keepCurrentSpace: true/);
  assert.match(html, /id="returnToCurrentSpace"/);
  assert.match(html, /Each space is still strictly for two people/);
  assert.doesNotMatch(html, /id="startPrivateChat"/);
  assert.doesNotMatch(html, /Start a group diary/);
});

test("space management is available after the first space and switching appears for multiple spaces", () => {
  assert.match(html, /id="spaceSwitcherWrap"/);
  assert.match(html, /id="spaceSwitcher"/);
  assert.match(html, /id="createAdditionalSpace"/);
  assert.match(html, /wrap\.classList\.toggle\("hidden", available\.length === 0\)/);
  assert.match(html, /select\.classList\.toggle\("hidden", !canSwitch\)/);
  assert.match(html, /setPreferredPairId\(joined\.pairId\)/);
  assert.match(html, /sessionStorage\.setItem\("tw_preferred_space"/);
});

test("invite creation errors stay visible instead of clearing the main status", () => {
  assert.match(html, /setStatus\("Invite link was not created: " \+ message\)/);
  const flowStart = html.indexOf("async function createInvitationFromScreen");
  const flowEnd = html.indexOf("function selectInvitationLink()", flowStart);
  const flow = html.slice(flowStart, flowEnd);
  assert.ok(flow.includes('setStatus("Invite link was not created: " + message)'));
});


test("first use requires a local privacy PIN before diary records can open", async () => {
  const start = html.indexOf("async function showActivePair(pair)");
  const end = html.indexOf("async function deleteCurrentSpace()", start);
  const flow = html.slice(start, end);
  assert.match(flow, /privacyPinConfigured \? String\(privacyLocked\) : "pin-required"/);
  assert.match(flow, /if \(!privacyPinConfigured\)[\s\S]*?tw:privacy-pin-required[\s\S]*?return;/);
  assert.match(html, /showPinResult\(true, "Your device PIN was created successfully/);
  assert.match(html, /tw:privacy-lock-state", \{ detail: \{ locked: false \} \}\)/);
  assert.match(html, /new Event\("tw:open-diary-book"\)/);
  assert.match(html, /Open or join a private space before setting its device PIN/);
  assert.match(html, /Saving your device PIN securely on this browser/);
  const book = await readFile(new URL("../src/diary-book.js", import.meta.url), "utf8");
  assert.match(book, /Before we open your memories/);
  assert.match(book, /Set PIN & open diary/);
  assert.match(book, /pair\.dataset\.privacyLocked === "pin-required"/);
});

test("private diary auto-locks when hidden and after two minutes without activity", () => {
  assert.match(html, /const PRIVACY_IDLE_LOCK_MS = 120_000/);
  assert.match(html, /function resetPrivacyIdleLock\(\)/);
  assert.match(html, /window\.addEventListener\("pagehide"/);
  const visibility = html.slice(html.indexOf('document.addEventListener("visibilitychange"'), html.indexOf("onAuthStateChanged(auth"));
  assert.match(visibility, /document\.visibilityState !== "visible"/);
  assert.match(visibility, /lockPrivateSpace\(\)/);
  assert.match(html, /\["pointerdown", "keydown", "touchstart", "scroll"\]/);
});

test("diary script cache key refreshes the writing-title prompt handler", () => {
  assert.ok(html.includes('src/diary-book.js?v=pic-6'));
});

test("social mobile UI loads after the diary book and preserves existing navigation controls", async () => {
  assert.match(html, /src\/social-ui\.css\?v=17/);
  assert.match(html, /src\/social-ui\.js\?v=12/);
  assert.ok(html.includes('id="diaryTab"'));
  assert.ok(html.includes('id="photosTab"'));
  assert.ok(html.includes('id="pairIdentityPanel"'));
  const book = await readFile(new URL("../src/diary-book.js", import.meta.url), "utf8");
  const ui = await readFile(new URL("../src/social-ui.js", import.meta.url), "utf8");
  assert.ok(html.indexOf('src="src/diary-book.js') < html.indexOf('src="src/social-ui.js'));
  assert.match(ui, /tw:open-diary-book/);
  assert.match(ui, /Show memory pages/);
  assert.match(ui, /Show writing page/);
  assert.match(ui, /tw:open-settings/);
  assert.match(ui, /tw_lang=hi/);
  assert.match(ui, /Need an idea\?/);
  assert.match(ui, /Edit names/);
  assert.ok(ui.includes("आपके साथी"));
  assert.match(book, /mobile-page-nav/);
});

test("social mobile styles provide a safe-area bottom bar and keep diary writing lines in the editor", async () => {
  const css = await readFile(new URL("../src/social-ui.css", import.meta.url), "utf8");
  assert.match(css, /env\(safe-area-inset-bottom\)/);
  assert.match(css, /sticker-picker>summary[^}]*color:#fff!important/);
  assert.doesNotMatch(css, /data-sticker-style="heart"|data-sticker-style="star"/);
  assert.match(css, /\.tw-nav\{transition:visibility 0s \.4s\}/);
  assert.doesNotMatch(css, /body:has\(:is\(textarea,input,\[contenteditable="true"\]\):focus\) \.tw-nav\{display:none!important\}/);
  assert.match(css, /body:has\(:is\(textarea,input,\[contenteditable="true"\]\):focus\) \.tw-nav\{visibility:hidden;transition-delay:0s\}/);
  const ui = await readFile(new URL("../src/social-ui.js", import.meta.url), "utf8");
  assert.match(ui, /b\.addEventListener\("pointerdown", event => event\.preventDefault\(\)\)/);
  assert.match(css, /grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
  assert.match(css, /\.writing-prompt-block:not\(\.open\)\{display:none\}/);
  assert.match(css, /repeating-linear-gradient\(#fffafd 0 31px,#f5d9e8 31px 32px\)/);
  assert.match(css, /\.mobile-page-nav\{display:none!important\}/);
  assert.match(css, /padding:12px 14px 108px/);
  assert.match(css, /#appStatus:empty,#backupNotice:empty,#exportNotice:empty/);
  assert.match(css, /\.letter-canvas\{cursor:url\("data:image\/svg\+xml,/);
  assert.ok(css.includes("M4 25C0 14 10 1 28 2"));
  assert.ok(ui.includes('class="quill" viewBox="0 0 32 32"'));
  assert.ok(ui.includes('fill="#e4c18a"'));
  assert.ok(ui.includes("M3 30Q15 17 28 2"));
  assert.doesNotMatch(css, /#auth>\\.line\\{display:none/);
});

test("signed-in dashboard card avoids notebook binding stripes and keeps a clean background", () => {
  assert.equal(html.includes("body{background:#fdf6f3 radial-gradient"), false);
  assert.equal(html.includes(".card{position:relative;overflow:visible;background:repeating-linear-gradient"), false);
  assert.equal(html.includes(".card::before{content:\"\";position:absolute;inset:24px auto 24px -7px"), false);
  assert.equal(html.includes(".card::after{content:\"\";position:absolute;inset:-6px 28px auto auto"), false);
  assert.ok(html.includes(".card{background:#ffffffd9;border:1px solid #fff;box-shadow:var(--shadow);border-radius:26px"));
});

test("diary writing inspirations include all six categories and 36 tappable prompts", async () => {
  assert.match(html, /className = "record-message-author"/);
  assert.match(html, /className = "record-message-meta"/);
  assert.match(html, /className = "record-message-time"/);
  const book = await readFile(new URL("../src/diary-book.js", import.meta.url), "utf8");
  assert.match(book, /record-author-line/);
  assert.match(book, /writing-prompt-block/);
  assert.match(book, /writing-prompt-categories/);
  assert.match(book, /writing-prompt-surprise/);
  assert.ok(book.includes("function renderPromptCategory(index)"));
  assert.ok(book.includes("promptCategories.flatMap"));
  assert.ok(book.includes('new CustomEvent("tw:writing-prompt"'));
  assert.match(book, /detail: \{ text: prompt \}/);
  assert.match(book, /titleInput\.value = text/);
  assert.match(book, /titleInput\.focus\(\{ preventScroll: true \}\)/);
  assert.match(book, /titleInput\.setSelectionRange\(text\.length, text\.length\)/);
  assert.doesNotMatch(book, /editor\.append\(textNode\)/);
  const categories = ["Little Moments", "For You ♡", "Our Memories", "Dreams & Tomorrow", "Just for Fun", "Secret Notes"];
  const prompts = [
    "A moment that made me smile", "The best part of today", "Something funny happened today",
    "A little thing I noticed", "Today felt different because...", "A moment I wish could last forever",
    "One thing I adore about you", "Just a little reminder...", "Something I want you to know",
    "Today, I missed you when...", "You make ordinary days special", "A thank-you from my heart",
    "Let's remember this day", "A memory that makes me smile", "Our little adventure",
    "My favourite moment with you", "A story worth keeping", "One day we'll laugh about this",
    "Something I want us to do", "Our next little adventure", "A place I'd love to visit with you",
    "One dream for our future", "Imagine us doing this...", "A promise for tomorrow",
    "Guess what happened today!", "Something silly to make you laugh", "If we could go anywhere...",
    "One question for you", "Let's make a little challenge", "A random thought about us",
    "Read this when you miss me", "A little note for later", "Something I've never told you",
    "Open this on a difficult day", "A tiny piece of my heart", "A message from another day"
  ];
  for (const category of categories) assert.ok(book.includes(JSON.stringify(category)), "Missing category: " + category);
  for (const prompt of prompts) assert.ok(book.includes(JSON.stringify(prompt)), "Missing prompt: " + prompt);
  assert.equal(prompts.length, 36);
});


test("daily story pages stack message blocks and size positioned decorations inside each message", async () => {
  const book = await readFile(new URL("../src/diary-book.js", import.meta.url), "utf8");
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.match(book, /\.record-day-messages\{display:flex;flex-direction:column;gap:12px\}/);
  assert.match(book, /\.record-message\{position:relative/);
  assert.match(book, /\.record-entry-body\{position:relative/);
  assert.match(book, /const placementRoot = object\.closest\("\.letter-canvas,\.record-entry-body"\)/);
  assert.match(book, /container\.style\.minHeight = maxPlacementBottom/);
  assert.match(html, /groupEntriesByLocalDate\(filtered\)/);
  assert.match(html, /className = "record-card record-day"/);
  assert.match(html, /body\.dataset\.entryContent = String\(item\.id\)/);
  assert.doesNotMatch(html, /paginateRecordBody/);
});



test("rich diary entry styles are versioned, allowlisted and shared by editor and story renderer", async () => {
  const book = await readFile(new URL("../src/diary-book.js", import.meta.url), "utf8");
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const helper = await readFile(new URL("../src/diary-entry.js", import.meta.url), "utf8");
  assert.match(book, /entry-format-toolbar/);
  assert.match(book, /function applyTextStyleToSpan/);
  assert.match(book, /function applyBlockAlignment/);
  assert.match(book, /function renderEntry\(container, body, options = \{\}\)/);
  assert.match(book, /document\.addEventListener\("tw:records-rendered"/);
  const renderer = book.slice(book.indexOf("function renderEntry("), book.indexOf("function loadEditorContent("));
  assert.match(renderer, /span\.textContent = run\.v/);
  assert.doesNotMatch(renderer, /innerHTML/);
  assert.match(helper, /ENTRY_DOCUMENT_PREFIX/);
  assert.match(helper, /normalizeEntryDocument/);
  assert.match(html, /import \{ entryBodyPlainText, groupEntriesByLocalDate \}/);
});

test("shared diary saves optimistically and syncs using compact server revisions", async () => {
  const api = await readFile(new URL("../src/api-client.js", import.meta.url), "utf8");
  const worker = await readFile(new URL("../workers/api/worker.js", import.meta.url), "utf8");
  assert.match(api, /export async function getPrivateSpaceRecordRevision/);
  assert.match(api, /return \{\s*id: result\.entryId,[\s\S]*?createdAt: result\.createdAt/);
  assert.match(worker, /SELECT record_revision FROM pairs/);
  assert.match(worker, /UPDATE pairs SET record_revision = record_revision \+ 1/);
  assert.match(html, /async function refreshSharedRecordsIfChanged\(\)/);
  assert.match(html, /const canUseCache = useCache && serverRevision !== null/);
  assert.match(html, /cachedRecordsRevision = previousRevision \+ 1/);
  assert.match(html, /remove\.title = "Delete your note"/);
  assert.match(html, /remove\.setAttribute\("aria-label", "Delete your note"\)/);
  assert.match(html, /refreshSharedRecordsIfChanged\(\)/);
  assert.match(html, /\}, 4_000\);/);
  assert.doesNotMatch(html, /\}, 15_000\);/);
  assert.doesNotMatch(html, /\}, 7000\);/);
});



test("pasting an invitation as an already-member account reopens that account's spaces", () => {
  assert.ok(html.includes("const acceptanceShown = await showInviteAcceptance();"));
  assert.ok(html.includes("if (!acceptanceShown) await refreshSpaces();"));
  const acceptance = html.slice(html.indexOf("async function showInviteAcceptance"), html.indexOf("async function refreshSpaces"));
  assert.ok(acceptance.includes("result?.alreadyMember === true"));
  assert.ok(acceptance.includes("pendingInvite = null"));
});

test("a deleted shared space is hidden and cleaned on the remaining member's device", () => {
  const start = html.indexOf("async function verifyActiveSpaceMembership");
  const end = html.indexOf("function readPreferredPairId", start);
  const membership = html.slice(start, end);
  assert.ok(membership.includes("hideSpacePanels();"));
  assert.ok(membership.includes("showNoPair();"));
  assert.ok(membership.includes("removePairSecret(pairId)"));
  assert.ok(membership.includes("privacyPinConfigured = false"));
  assert.ok(membership.includes("your Google account remains signed in"));
  assert.ok(html.includes("verifyActiveSpaceMembership(true);"));
});

test("the app supports per-space nicknames without changing the Google account profile", () => {
  assert.ok(html.includes("Your name in this private space"));
  assert.ok(html.includes("Type the name your partner should call you"));
  assert.ok(html.includes("your Google account name stays unchanged"));
  const start = html.indexOf("async function refreshPairProfiles");
  const end = html.indexOf("async function showActivePair", start);
  const profiles = html.slice(start, end);
  assert.ok(profiles.includes('setText("hello", "Hello, " + (own?.displayName || "friend"));'));
  assert.ok(html.includes('setText("hello", "Your little universe");'));
});


test("additional-space setup can be cancelled before creating an invitation", () => {
  assert.ok(html.includes('id="additionalSpaceSetup"'));
  assert.ok(html.includes('id="confirmCreateAdditionalSpace"'));
  assert.ok(html.includes('id="cancelCreateAdditionalSpace"'));
  const clickStart = html.indexOf('$("createAdditionalSpace").addEventListener("click"');
  const clickEnd = html.indexOf('$("confirmCreateAdditionalSpace").addEventListener', clickStart);
  const openHandler = html.slice(clickStart, clickEnd);
  assert.ok(openHandler.includes('additionalSpaceSetup'));
  assert.ok(!openHandler.includes('createInvitationFromScreen'));
  assert.ok(html.includes('Nothing was created. Your current diary is unchanged.'));
});

test("an additional invitation keeps the current diary open and can return to it", () => {
  assert.ok(html.includes('id="returnToCurrentSpace"'));
  assert.ok(html.includes('keepCurrentSpace: true'));
  assert.ok(html.includes('showPendingPair(pair, { keepActiveSpace: Boolean(returnToPairId) })'));
  const start = html.indexOf('async function showPendingPair(pair, options = {})');
  const end = html.indexOf('async function refreshPairProfiles', start);
  const pending = html.slice(start, end);
  assert.ok(pending.includes('const keepActiveSpace = options.keepActiveSpace === true && Boolean(activePair)'));
  assert.ok(pending.includes('$("returnToCurrentSpace").classList.remove("hidden")'));
  assert.ok(pending.includes('if (!keepActiveSpace)'));
  assert.ok(html.includes('Back in your current diary.'));
});

test("nickname editor remains outside the diary container replaced by the diary-book script", () => {
  const panel = html.indexOf('id="pairIdentityPanel"');
  const active = html.indexOf('id="activePair"');
  assert.ok(panel !== -1 && active !== -1 && panel < active);
  const activePanel = html.slice(active, html.indexOf('id="pendingPair"', active));
  assert.ok(!activePanel.includes('id="pairDisplayName"'));
  assert.ok(html.includes('id="savePairDisplayName"'));
  assert.ok(html.includes('Unlock this private space first, then save your nickname.'));
});




test("inline emoji decorations and natural-ratio photos retain their encrypted source media", async () => {
  const book = await readFile(new URL("../src/diary-book.js", import.meta.url), "utf8");
  const media = await readFile(new URL("../src/media.js", import.meta.url), "utf8");
  const api = await readFile(new URL("../src/api-client.js", import.meta.url), "utf8");
  const ui = await readFile(new URL("../src/social-ui.js", import.meta.url), "utf8");

  assert.ok(book.includes("insertNode(document.createTextNode(face))"));
  assert.ok(book.includes("function sizePhoto(node, image, width)"));
  assert.ok(book.includes("const allowedPhotoWidths = new Set([96, 150, 220, 300])"));
  assert.ok(book.includes("sizePhoto(wrapper, image, next)"));
  assert.ok(book.includes("{ t: \"photo\", id, w: width }"));
  assert.ok(book.includes("createEditablePhoto(run.id, run.w)"));
  assert.match(book, /objectFit: "contain"/);
  assert.match(ui, /context\.drawImage\(source, 0, 0, width, height\)/);
  assert.doesNotMatch(ui, /drawCover\(|ctx\.filter = "blur/);
  assert.match(media, /GIFs are not supported/);
  assert.ok(api.includes('const type = gif ? "image/gif" : png ? "image/png" : webp ? "image/webp" : "image/jpeg"'));
});
test("GIF uploads are rejected with a clear message", async () => {
  const { preparePhoto } = await import("../src/media.js");
  await assert.rejects(preparePhoto(new Blob([new Uint8Array(10)], { type: "image/gif" })), /GIFs are not supported/);
});

test("direct image URLs become encrypted photo stickers instead of diary URL text", async () => {
  const book = await readFile(new URL("../src/diary-book.js", import.meta.url), "utf8");
  const ui = await readFile(new URL("../src/social-ui.js", import.meta.url), "utf8");
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");

  assert.match(book, /tw:upload-inline-photo-url/);
  assert.match(book, /jpe\?g\|png\|webp\|avif/);
  assert.match(ui, /translations\.imageUrl = \["Image URL", "इमेज URL"\]/);
  assert.match(ui, /Paste a direct image URL/);
  assert.match(ui, /fetch\(url\.href/);
  assert.match(ui, /mode: "cors"/);
  assert.match(ui, /response\.blob\(\)/);
  assert.match(ui, /tw:upload-inline-photo/);
  assert.match(ui, /image host blocks direct access \(CORS\)/);
  assert.match(book, /ENTRY_STYLE_OPTIONS\.photoWidths\.includes\(width\)/);
  assert.match(book, /createEditablePhoto\(run\.id, run\.w\)/);
  assert.match(html, /uploadPrivateSpacePhoto\(photoUser, photoPairId, file\)/);
});

test("phone reading pages remain visible below the writing page", async () => {
  const book = await readFile(new URL("../src/diary-book.js", import.meta.url), "utf8");
  assert.ok(book.includes('@media(max-width:760px){.book-page{display:block;min-height:0;height:auto;overflow:visible}'));
  assert.ok(book.includes(".mobile-page-nav{display:none!important}"));
});

test("deleting a shared note asks for confirmation first", async () => {
  assert.ok(html.includes('if (!window.confirm("Delete this note for both of you? This cannot be undone.")) return;'));
});

test("button labels stay readable in interactive states and in-form actions are non-submit", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const css = await readFile(new URL("../src/social-ui.css", import.meta.url), "utf8");
  const ui = await readFile(new URL("../src/social-ui.js", import.meta.url), "utf8");
  const tags = [...html.matchAll(/<button\b[^>]*>/gs)].map(match => match[0]);
  assert.ok(tags.length > 0);
  assert.ok(tags.every(tag => /\btype\s*=/.test(tag)), "static buttons should declare button or submit explicitly");
  assert.match(ui, /b\.type = "button"/);
  assert.match(css, /button:is\(:hover,:focus,:active\).*?-webkit-text-fill-color:currentColor/s);
  assert.match(css, /\.tw-make>\.tw-photo-action:is\(:hover,:focus,:active\).*?color:#fff!important/s);
  assert.match(css, /sticker-picker>summary:is\(:hover,:focus,:active\).*?color:#fff!important/s);
  assert.match(css, /button:focus-visible.*?outline:3px solid/s);
});

test("legacy heart and star photo markers reopen as rectangular full photos", async () => {
  const book = await readFile(new URL("../src/diary-book.js", import.meta.url), "utf8");
  const css = await readFile(new URL("../src/social-ui.css", import.meta.url), "utf8");
  assert.match(book, /circle\|heart\|star\|polaroid\|washi/);
  assert.match(book, /delete node\.dataset\.stickerStyle/);
  assert.match(book, /delete image\.dataset\.stickerStyle/);
  assert.match(book, /objectFit: "contain"/);
  assert.match(book, /maxHeight: "none"/);
  assert.doesNotMatch(book, /PHOTO_STICKER_STYLES/);
  assert.doesNotMatch(css, /inline-photo\[data-sticker-style="heart"\]/);
  assert.doesNotMatch(css, /inline-photo\[data-sticker-style="star"\]/);
});
test("selfie sticker opens a live front camera, supports photo fallback and stops tracks", async () => {
  const ui = await readFile(new URL("../src/social-ui.js", import.meta.url), "utf8");
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.match(ui, /navigator\.mediaDevices\?\.getUserMedia/);
  assert.match(ui, /facingMode: \{ ideal: "user" \}/);
  assert.match(ui, /video\.srcObject = nextStream/);
  assert.match(ui, /await video\.play\(\)/);
  assert.match(ui, /video\.videoWidth/);
  assert.match(ui, /createImageBitmap\(video\)/);
  assert.match(ui, /nextStream\.getTracks\(\)\.forEach\(track => track\.stop\(\)\)/);
  assert.match(ui, /cameraStream\?\.getTracks\(\)\.forEach\(track => track\.stop\(\)/);
  assert.match(ui, /tw:auth-signed-out/);
  assert.match(ui, /fallbackInput\.type = "file"/);
  assert.match(ui, /photoFallbackButton\.addEventListener/);
  assert.match(html, /document\.dispatchEvent\(new Event\("tw:auth-signed-out"\)\)/);
  assert.match(html, /await signOut\(auth\);\s*showSignedOut\(\)/);
  assert.match(html, /window\.addEventListener\("pageshow"/);
});

test("transparent sticker bytes retain their image format in encrypted media downloads", async () => {
  const api = await readFile(new URL("../src/api-client.js", import.meta.url), "utf8");
  const media = await readFile(new URL("../src/media.js", import.meta.url), "utf8");
  assert.match(api, /preparePhoto\(file, options\)/);
  assert.match(api, /image\/png/);
  assert.match(api, /image\/webp/);
  assert.match(media, /canvasBlob\(canvas, quality, outputType\)/);
  assert.match(media, /canvasBlob\(canvas, quality, "image\/png"\)/);
});



test("explicit sign-out clears the opened-cover flag and rebuilds the closed diary cover", () => {
  const helperStart = html.indexOf("function reopenDiaryCoverAfterSignOut()");
  assert.notEqual(helperStart, -1);
  const helperEnd = html.indexOf("\n  function updateProfile", helperStart);
  const helper = html.slice(helperStart, helperEnd);
  assert.match(helper, /sessionStorage\.removeItem\(["']tw-opened["']\)/);
  assert.match(helper, /window\.location\.reload\(\)/);

  for (const id of ["logout", "switchInviteAccount"]) {
    const start = html.indexOf('$("' + id + '").addEventListener("click"');
    assert.notEqual(start, -1, id + " sign-out handler must exist");
    const end = html.indexOf("\n  });", start);
    const handler = html.slice(start, end);
    assert.match(handler, /await signOut\(auth\)/);
    assert.match(handler, /showSignedOut\(\)/);
    assert.match(handler, /reopenDiaryCoverAfterSignOut\(\)/);
  }
});


test("photo actions are separate from categorized diary emoji decorations", async () => {
  const ui = await readFile(new URL("../src/social-ui.js", import.meta.url), "utf8");
  const book = await readFile(new URL("../src/diary-book.js", import.meta.url), "utf8");
  const css = await readFile(new URL("../src/social-ui.css", import.meta.url), "utf8");
  assert.doesNotMatch(ui, /tw-sticker-controls|tw-sticker-style|Photo sticker shape|photo-sticker-style-change/);
  assert.match(ui, /tray\.prepend\(row, mine\)/);
  assert.match(ui, /button\("selfie",[\s\S]*?"tw-photo-action"/);
  assert.match(ui, /button\("gallery",[\s\S]*?"tw-photo-action"/);
  assert.match(ui, /button\("imageUrl",[\s\S]*?"tw-photo-action"/);
  assert.match(book, /const EMOJI_CATEGORIES = \[/);
  for (const category of ["Love & Kisses","Faces & Feelings","Flowers & Nature","Cute Animals","Celebrations & Christmas","Food & Dates","Travel & Adventures","Music & Hobbies","Little Symbols"]) {
    assert.ok(book.includes('name: "' + category + '"'), "Missing emoji category: " + category);
  }
  for (const face of ["🎈","🎁","💋","🎄","❄️","🧸","🍓","✈️","🎵"]) {
    assert.ok(book.includes(face), "Missing diary decoration: " + face);
  }
  assert.match(book, /emoji-category-tabs/);
  assert.match(book, /emojiChoices\.replaceChildren\(\)/);
  assert.match(book, /category\.emojis\.forEach/);
  assert.match(css, /\.tw-make>\.tw-photo-action[\s\S]*?border-radius:99px/);
});
test("photo action buttons keep separate handlers and pair-scoped sticker shelves", async () => {
  const ui = await readFile(new URL("../src/social-ui.js", import.meta.url), "utf8");
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.match(ui, /button\("selfie", "📸", openCamera, "tw-photo-action"\)/);
  assert.match(ui, /button\("gallery", "🖼️", \(\) => galleryInput\.click\(\), "tw-photo-action"\)/);
  assert.match(ui, /button\("imageUrl", "🔗", \(\) =>/);
  assert.match(ui, /activePairId = typeof event\.detail\?\.pairId === "string"/);
  assert.match(ui, /entry\.pairId !== activePairId/);
  assert.match(ui, /pairId: activePairId/);
  assert.match(html, /tw:active-pair-changed/);
});

test("space changes clear the composer and guard late saves, photo loads and uploads", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const book = await readFile(new URL("../src/diary-book.js", import.meta.url), "utf8");
  assert.match(html, /function resetSpaceComposer\(\)/);
  assert.match(html, /tw:clear-record-editor/);
  assert.match(html, /activeSpaceEpoch \+= 1/);
  assert.match(html, /activeSpaceEpoch !== saveEpoch/);
  assert.match(html, /activeSpaceEpoch !== uploadEpoch/);
  assert.match(html, /activeSpaceEpoch !== loadEpoch/);
  assert.match(book, /event\.detail\?\.pairId && event\.detail\.pairId !== pair\.dataset\.pairId/);
});

test("photo gallery uses cursor pagination and its own revision polling", async () => {
  const api = await readFile(new URL("../src/api-client.js", import.meta.url), "utf8");
  const worker = await readFile(new URL("../workers/api/worker.js", import.meta.url), "utf8");
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.match(api, /getPrivateSpacePhotoRevision/);
  assert.match(api, /nextCursor/);
  assert.match(api, /before=/);
  assert.match(worker, /LIMIT 41/);
  assert.match(worker, /Invalid photo cursor/);
  assert.match(html, /function refreshSharedPhotosIfChanged\(\)/);
  assert.match(html, /else refreshSharedPhotosIfChanged\(\)/);
});


test("uploaded photos stay rectangular, full-ratio and inline", async () => {
  const ui = await readFile(new URL("../src/social-ui.js", import.meta.url), "utf8");
  const book = await readFile(new URL("../src/diary-book.js", import.meta.url), "utf8");
  const css = await readFile(new URL("../src/social-ui.css", import.meta.url), "utf8");
  assert.match(ui, /send\("tw:upload-inline-photo", \{ file, sticker: true \}\)/);
  assert.match(ui, /context\.drawImage\(source, 0, 0, width, height\)/);
  assert.match(book, /objectFit: "contain"/);
  assert.match(book, /maxHeight: "none"/);
  assert.match(css, /\.letter-canvas \.deletable-inline-photo[\s\S]*?display:inline-block!important/);
  assert.match(css, /\.record-card \.deletable-inline-photo/);
  assert.doesNotMatch(css, /clip-path:polygon/);
  assert.doesNotMatch(ui, /tw-sticker-style|stylePicker/);
});
test("selfie camera is mounted as a centred page-level modal", async () => {
  const ui = await readFile(new URL("../src/social-ui.js", import.meta.url), "utf8");
  const css = await readFile(new URL("../src/social-ui.css", import.meta.url), "utf8");
  assert.match(ui, /document\.body\.append\(cameraPanel\)/);
  assert.match(ui, /cameraPanel\.focus\(\{ preventScroll: true \}\)/);
  assert.match(ui, /event\.key === "Escape" && !cameraPanel\.hidden/);
  assert.match(css, /body>\.tw-camera\{[\s\S]*?position:fixed;z-index:10000/);
  assert.match(css, /translate\(-50%,-50%\)/);
});


test("emoji categories keep all old emoji and add practical diary decorations", async () => {
  const book = await readFile(new URL("../src/diary-book.js", import.meta.url), "utf8");
  assert.match(book, /const EMOJI_CATEGORIES = \[/);
  assert.match(book, /const EMOJI = \[\.\.\.new Set\(EMOJI_CATEGORIES\.flatMap/);
  for (const face of ["💗","💌","🦋","🧸","🍎","🍉","🍇","🍕","🍔","🍟","🍜","🎮","🎬","📚","🚗","🏠","🌊","🔥","💯","👀","👏","🙏","🤝","👑","💍"]) {
    assert.ok(book.includes(face), "Existing emoji missing: " + face);
  }
  assert.match(book, /name: "Celebrations & Christmas"/);
  assert.match(book, /emojiCategoryTabs/);
});
