// Versioned, structured diary content. This data is encrypted as the record body;
// it contains no HTML and can only render through the allowlisted DOM renderer.
export const ENTRY_DOCUMENT_PREFIX = "TW-ENTRY-DOC/1\n";

export const ENTRY_STYLE_OPTIONS = Object.freeze({
  fonts: Object.freeze(["Kalam", "Georgia", "Arial", "Trebuchet MS", "Courier New"]),
  sizes: Object.freeze([12, 14, 16, 18, 22, 26, 30]),
  colors: Object.freeze(["#493444", "#c34878", "#8b5cf6", "#2563eb", "#0f766e", "#b45309", "#1f2937"]),
  highlights: Object.freeze(["", "#fff0a8", "#ffd6e7", "#d7f5df", "#dceaff", "#e9ddff"]),
  alignments: Object.freeze(["left", "center", "right", "justify"]),
  photoWidths: Object.freeze([96, 150, 220, 300])
});

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const STICKER_RE = /^[a-z0-9-]{1,64}$/;
const MAX_ENTRY_TEXT = 20_000;
const MAX_BLOCKS = 1_500;
const MAX_RUNS = 5_000;
const MAX_OBJECTS = 300;

function plainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}

function normalizeStyle(value) {
  if (value === undefined || value === null) return undefined;
  if (!plainObject(value)) throw new Error("Invalid diary text style.");
  const allowed = new Set(["f", "z", "c", "h", "b", "i", "u"]);
  if (Object.keys(value).some(key => !allowed.has(key))) throw new Error("Unsupported diary text style.");
  const style = {};
  if (value.f !== undefined) {
    if (!ENTRY_STYLE_OPTIONS.fonts.includes(value.f)) throw new Error("Unsupported diary font.");
    style.f = value.f;
  }
  if (value.z !== undefined) {
    const size = Number(value.z);
    if (!ENTRY_STYLE_OPTIONS.sizes.includes(size)) throw new Error("Unsupported diary font size.");
    style.z = size;
  }
  if (value.c !== undefined) {
    if (!ENTRY_STYLE_OPTIONS.colors.includes(value.c)) throw new Error("Unsupported diary text colour.");
    style.c = value.c;
  }
  if (value.h !== undefined) {
    if (!ENTRY_STYLE_OPTIONS.highlights.includes(value.h)) throw new Error("Unsupported diary highlight.");
    if (value.h) style.h = value.h;
  }
  for (const key of ["b", "i", "u"]) {
    if (value[key] !== undefined) {
      if (typeof value[key] !== "boolean") throw new Error("Invalid diary text emphasis.");
      if (value[key]) style[key] = true;
    }
  }
  return Object.keys(style).length ? style : undefined;
}

export function normalizeEntryDocument(value) {
  if (!plainObject(value) || value.v !== 1 || !Array.isArray(value.b) || !Array.isArray(value.o)) {
    throw new Error("Unsupported diary entry format.");
  }
  if (Object.keys(value).some(key => !["v", "b", "o"].includes(key)) ||
      value.b.length > MAX_BLOCKS || value.o.length > MAX_OBJECTS) {
    throw new Error("The diary entry is too complex.");
  }
  let textLength = 0;
  let runCount = 0;
  const blocks = value.b.map(block => {
    if (!plainObject(block) || !ENTRY_STYLE_OPTIONS.alignments.includes(block.a) ||
        !Array.isArray(block.r) || Object.keys(block).some(key => !["a", "r"].includes(key))) {
      throw new Error("Invalid diary paragraph.");
    }
    const runs = block.r.map(run => {
      runCount += 1;
      if (runCount > MAX_RUNS || !plainObject(run) || typeof run.t !== "string") {
        throw new Error("The diary entry has too many content elements.");
      }
      if (run.t === "text") {
        if (Object.keys(run).some(key => !["t", "v", "s"].includes(key)) ||
            typeof run.v !== "string") throw new Error("Invalid diary text.");
        textLength += run.v.length;
        if (textLength > MAX_ENTRY_TEXT) throw new Error("This diary entry is too long.");
        const style = normalizeStyle(run.s);
        return style ? { t: "text", v: run.v, s: style } : { t: "text", v: run.v };
      }
      if (run.t === "photo") {
        if (Object.keys(run).some(key => !["t", "id", "w"].includes(key)) ||
            typeof run.id !== "string" || !UUID_RE.test(run.id)) throw new Error("Invalid private photo marker.");
        const width = Number(run.w);
        if (run.w !== undefined && !ENTRY_STYLE_OPTIONS.photoWidths.includes(width)) {
          throw new Error("Invalid private photo width.");
        }
        return run.w === undefined ? { t: "photo", id: run.id } : { t: "photo", id: run.id, w: width };
      }
      if (run.t === "sticker") {
        if (Object.keys(run).some(key => !["t", "n"].includes(key)) ||
            typeof run.n !== "string" || !STICKER_RE.test(run.n)) throw new Error("Invalid diary sticker.");
        return { t: "sticker", n: run.n };
      }
      throw new Error("Unsupported diary content element.");
    });
    return { a: block.a, r: runs };
  });
  const objects = value.o.map(object => {
    if (!plainObject(object) || Object.keys(object).some(key =>
      !["t", "n", "v", "x", "y", "s"].includes(key))) {
      throw new Error("Invalid positioned diary decoration.");
    }
    const x = Number(object.x), y = Number(object.y), size = Number(object.s);
    if (!Number.isInteger(x) || x < 0 || x > 1000 ||
        !Number.isInteger(y) || y < 0 || y > 10_000 ||
        !Number.isInteger(size) || size < 32 || size > 180) {
      throw new Error("Invalid diary decoration position.");
    }
    if (object.t === "sticker" && typeof object.n === "string" && STICKER_RE.test(object.n)) {
      return { t: "sticker", n: object.n, x, y, s: size };
    }
    if (object.t === "emoji" && typeof object.v === "string" && object.v.length > 0 &&
        object.v.length <= 24 && !/[\u0000-\u001f\u007f]/.test(object.v)) {
      return { t: "emoji", v: object.v, x, y, s: size };
    }
    throw new Error("Unsupported positioned diary decoration.");
  });
  return { v: 1, b: blocks, o: objects };
}

export function encodeEntryDocument(value) {
  return ENTRY_DOCUMENT_PREFIX + JSON.stringify(normalizeEntryDocument(value));
}

export function decodeEntryDocument(value) {
  if (typeof value !== "string" || !value.startsWith(ENTRY_DOCUMENT_PREFIX)) return null;
  let parsed;
  try {
    parsed = JSON.parse(value.slice(ENTRY_DOCUMENT_PREFIX.length));
  } catch {
    throw new Error("This saved diary entry has damaged formatting data.");
  }
  return normalizeEntryDocument(parsed);
}

export function entryBodyPlainText(value) {
  const document = decodeEntryDocument(value);
  if (document) {
    return document.b.map(block => block.r.map(run => {
      if (run.t === "text") return run.v;
      if (run.t === "sticker") return " ";
      return "";
    }).join("")).join("\n").toLocaleLowerCase();
  }
  return String(value || "").replace(/\[\[(?:sticker|photo|emoji):[^\]]+\]\]/gi, token => {
    const emoji = /^\[\[emoji:([^@\]]+)/i.exec(token);
    if (!emoji) return " ";
    try { return decodeURIComponent(emoji[1]); } catch { return " "; }
  }).toLocaleLowerCase();
}

function timestampMs(value) {
  if (value instanceof Date) return value.getTime();
  if (value && typeof value.toDate === "function") {
    const date = value.toDate();
    return date instanceof Date ? date.getTime() : NaN;
  }
  if (typeof value === "number" && Number.isFinite(value)) return value < 1e12 ? value * 1000 : value;
  if (typeof value === "string" && value.trim()) {
    const numeric = Number(value);
    if (Number.isFinite(numeric)) return numeric < 1e12 ? numeric * 1000 : numeric;
    return Date.parse(value);
  }
  return NaN;
}

export function groupEntriesByLocalDate(entries) {
  const sorted = [...(Array.isArray(entries) ? entries : [])].sort((a, b) => {
    const left = timestampMs(a?.createdAt);
    const right = timestampMs(b?.createdAt);
    const leftValue = Number.isFinite(left) ? left : Number.POSITIVE_INFINITY;
    const rightValue = Number.isFinite(right) ? right : Number.POSITIVE_INFINITY;
    return leftValue - rightValue || String(a?.id || "").localeCompare(String(b?.id || ""));
  });
  const groups = new Map();
  for (const entry of sorted) {
    const stamp = timestampMs(entry?.createdAt);
    const date = Number.isFinite(stamp) ? new Date(stamp) : null;
    const key = date
      ? [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-")
      : "unknown";
    let group = groups.get(key);
    if (!group) {
      group = {
        key,
        date,
        label: date
          ? date.toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" })
          : "Date unavailable",
        entries: []
      };
      groups.set(key, group);
    }
    group.entries.push(entry);
  }
  return [...groups.values()];
}
