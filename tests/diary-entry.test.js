import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ENTRY_DOCUMENT_PREFIX,
  ENTRY_STYLE_OPTIONS,
  encodeEntryDocument,
  decodeEntryDocument,
  entryBodyPlainText,
  groupEntriesByLocalDate
} from "../src/diary-entry.js";
import { validatePrivatePayload } from "../src/record-validation.js";
import { generatePairSecret, encryptJson, decryptJson } from "../src/crypto.js";

test("versioned encrypted entry documents round-trip formatting, media and placements", () => {
  const source = {
    v: 1,
    b: [
      {
        a: "center",
        r: [
          { t: "text", v: "Pink headline", s: { f: "Georgia", z: 22, c: "#c34878", h: "#ffd6e7", b: true } },
          { t: "text", v: " softer follow-up", s: { f: "Kalam", z: 16, i: true, u: true } },
          { t: "photo", id: "123e4567-e89b-42d3-a456-426614174000", w: 150 },
          { t: "sticker", n: "heart" }
        ]
      },
      { a: "right", r: [{ t: "text", v: "A second paragraph", s: { c: "#2563eb" } }] }
    ],
    o: [
      { t: "emoji", v: "💗", x: 850, y: 430, s: 72 },
      { t: "sticker", n: "heart", x: 80, y: 72, s: 54 }
    ]
  };
  const encoded = encodeEntryDocument(source);
  assert.ok(encoded.startsWith(ENTRY_DOCUMENT_PREFIX));
  assert.deepEqual(decodeEntryDocument(encoded), source);
  assert.match(entryBodyPlainText(encoded), /pink headline/);
  assert.match(entryBodyPlainText(encoded), /second paragraph/);
  assert.equal(validatePrivatePayload("chat", { body: encoded }), true);
});

test("invalid fonts, colours, sizes, alignments and unsafe style keys are rejected", () => {
  const invalidDocuments = [
    { v: 1, b: [{ a: "left", r: [{ t: "text", v: "x", s: { f: "url(javascript:alert(1))" } }] }], o: [] },
    { v: 1, b: [{ a: "left", r: [{ t: "text", v: "x", s: { c: "red" } }] }], o: [] },
    { v: 1, b: [{ a: "left", r: [{ t: "text", v: "x", s: { z: 999 } }] }], o: [] },
    { v: 1, b: [{ a: "start", r: [{ t: "text", v: "x" }] }], o: [] },
    { v: 1, b: [{ a: "left", r: [{ t: "text", v: "x", s: { backgroundImage: "url(evil)" } }] }], o: [] }
  ];
  for (const document of invalidDocuments) assert.throws(() => encodeEntryDocument(document));
  assert.ok(ENTRY_STYLE_OPTIONS.fonts.includes("Kalam"));
  assert.throws(() => decodeEntryDocument(ENTRY_DOCUMENT_PREFIX + "{broken"));
});

test("plain historical entries remain plain and their old sticker/photo tokens are parsed outside HTML", () => {
  const legacy = "Our first day\n[[emoji:%F0%9F%92%97]] [[sticker:heart]] [[photo:123e4567-e89b-42d3-a456-426614174000@0,0,150]]";
  assert.equal(decodeEntryDocument(legacy), null);
  assert.match(entryBodyPlainText(legacy), /our first day/);
  assert.match(entryBodyPlainText(legacy), /💗/);
});

test("entries group by local calendar day and sort by created time", () => {
  process.env.TZ = "Asia/Kolkata";
  const values = [
    { id: "late", createdAt: "2027-01-01T20:30:00.000Z", body: "late" },
    { id: "next-day", createdAt: "2027-01-02T19:00:00.000Z", body: "next" },
    { id: "early", createdAt: "2027-01-01T19:00:00.000Z", body: "early" }
  ];
  const groups = groupEntriesByLocalDate(values);
  assert.deepEqual(groups.map(group => group.key), ["2027-01-02", "2027-01-03"]);
  assert.deepEqual(groups[0].entries.map(item => item.id), ["early", "late"]);
  assert.deepEqual(groups[1].entries.map(item => item.id), ["next-day"]);
});

test("structured bodies count their text content rather than JSON wrapper bytes", () => {
  const content = "x".repeat(20_000);
  const body = encodeEntryDocument({ v: 1, b: [{ a: "left", r: [{ t: "text", v: content }] }], o: [] });
  assert.ok(body.length > content.length);
  assert.equal(validatePrivatePayload("chat", { body }), true);
  assert.throws(() => validatePrivatePayload("chat", {
    body: encodeEntryDocument({ v: 1, b: [{ a: "left", r: [{ t: "text", v: content + "x" }] }], o: [] })
  }));
  assert.throws(() => validatePrivatePayload("chat", {
    body: encodeEntryDocument({ v: 1, b: [{ a: "left", r: [] }], o: [] })
  }));
});


test("styled diary data remains unchanged through the encrypted shared-record path", async () => {
  const body = encodeEntryDocument({
    v: 1,
    b: [{
      a: "right",
      r: [
        { t: "text", v: "Shared style survives", s: { f: "Georgia", z: 22, c: "#c34878", h: "#ffd6e7", b: true } },
        { t: "text", v: " and more", s: { f: "Kalam", z: 18, i: true } }
      ]
    }],
    o: [{ t: "emoji", v: "💗", x: 720, y: 210, s: 64 }]
  });
  const original = { type: "chat", payload: { body } };
  const secret = generatePairSecret();
  const encrypted = await encryptJson(original, secret, "pair-diary-style-test");
  const fromPartnerDevice = await decryptJson(encrypted, secret, "pair-diary-style-test");
  assert.deepEqual(fromPartnerDevice, original);
  assert.deepEqual(decodeEntryDocument(fromPartnerDevice.payload.body), decodeEntryDocument(body));
});
