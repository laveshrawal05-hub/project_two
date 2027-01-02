import { test, expect } from "@playwright/test";

const firebaseAppStub = "\nexport function initializeApp(config) { return { options: config }; }\n";
const firebaseAuthStub = "\nconst auth = { currentUser: null };\nexport function getAuth() { return auth; }\nexport class GoogleAuthProvider { setCustomParameters() {} }\nexport function onAuthStateChanged(instance, callback) { globalThis.__testAuthListenerReady = true; return () => {}; }\nexport function signInWithPopup() { return Promise.resolve(null); }\nexport function signInWithRedirect() { return Promise.resolve(null); }\nexport function getRedirectResult() { return Promise.resolve(null); }\nexport function signOut(instance) { instance.currentUser = null; return Promise.resolve(); }\n";

async function openApp(page) {
  await page.route("https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js", route =>
    route.fulfill({ status: 200, headers: { "content-type": "text/javascript", "access-control-allow-origin": "*" }, body: firebaseAppStub }));
  await page.route("https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js", route =>
    route.fulfill({ status: 200, headers: { "content-type": "text/javascript", "access-control-allow-origin": "*" }, body: firebaseAuthStub }));
  await page.goto("/");
  await page.waitForFunction(() =>
    window.__testAuthListenerReady && Boolean(document.querySelector(".emoji-category-tabs .emoji-category-tab")));
  const diaryCover = page.locator("#tw-cover .tw-front");
  if (await diaryCover.count()) {
    await diaryCover.click();
    await expect(page.locator("#tw-cover")).toHaveCount(0, { timeout: 5000 });
  }
  await page.locator("#diary").evaluate(node => {
    node.classList.remove("hidden");
    node.classList.add("show");
    node.style.setProperty("display", "block", "important");
    node.style.setProperty("visibility", "visible", "important");
  });
  await page.locator("#activePair").evaluate(node => {
    node.classList.remove("hidden");
    node.style.setProperty("display", "block", "important");
    node.style.setProperty("visibility", "visible", "important");
  });
  await page.locator("#activePair .sticker-picker").evaluate(node => {
    let current = node;
    while (current && current !== document.body) {
      current.classList.remove("hidden");
      current.hidden = false;
      current.removeAttribute("hidden");
      current.style.setProperty("display", "block", "important");
      current.style.setProperty("visibility", "visible", "important");
      current.style.setProperty("opacity", "1", "important");
      current = current.parentElement;
    }
    node.open = true;
    document.body.classList.add("open-book");
  });
  await page.addStyleTag({ content:
    "#diary,#activePair,.book-screen,.book-spread,.book-page-left,.book-page-right,.sticker-picker,.letter-canvas{" +
    "display:block!important;visibility:visible!important;opacity:1!important;pointer-events:auto!important}" +
    "#activePair .tw-make{display:flex!important;visibility:visible!important;opacity:1!important}" +
    "#activePair .tw-make>button{display:inline-flex!important;visibility:visible!important;opacity:1!important;pointer-events:auto!important}" +
    "#activePair .letter-canvas{min-height:180px!important}" +
    "#activePair #records{display:block!important;visibility:visible!important;opacity:1!important}" +
    "#activePair .book-page .record-card.current-page{display:block!important;visibility:visible!important;opacity:1!important}"
  });
}

async function makeFixture(page) {
  return page.evaluate(async () => {
    const { encodeEntryDocument, groupEntriesByLocalDate } =
      await import(new URL("./src/diary-entry.js", location.href).href);
    const bodies = [
      encodeEntryDocument({
        v: 1,
        b: [{ a: "center", r: [{ t: "text", v: "First styled message", s: { f: "Georgia", z: 22, c: "#c34878", h: "#fff0a8", b: true } }] }],
        o: [{ t: "emoji", v: "💗", x: 850, y: 430, s: 72 }]
      }),
      encodeEntryDocument({
        v: 1,
        b: [{ a: "right", r: [
          { t: "text", v: "Second formatted note", s: { f: "Courier New", z: 18, c: "#2563eb", i: true } },
          { t: "sticker", n: "bear-bunny-heart" },
          { t: "photo", id: "123e4567-e89b-42d3-a456-426614174000", w: 150 }
        ] }],
        o: []
      }),
      encodeEntryDocument({
        v: 1,
        b: [{ a: "left", r: [{ t: "text", v: "Third highlight", s: { f: "Kalam", z: 26, c: "#0f766e", h: "#d7f5df", u: true } }] }],
        o: []
      }),
      "An older plain entry. [[sticker:bear-bunny-heart]]",
      encodeEntryDocument({
        v: 1,
        b: [{ a: "left", r: [{ t: "text", v: "Tomorrow's note", s: { f: "Arial", z: 16, c: "#493444" } }] }],
        o: []
      })
    ];
    const entries = [
      { id: "entry-1", authorUid: "person-a", createdAt: "2027-01-01T18:31:00.000Z", body: bodies[0] },
      { id: "entry-2", authorUid: "person-b", createdAt: "2027-01-01T19:30:00.000Z", body: bodies[1] },
      { id: "entry-3", authorUid: "person-a", createdAt: "2027-01-01T21:30:00.000Z", body: bodies[2] },
      { id: "entry-old", authorUid: "person-b", createdAt: "2027-01-01T22:30:00.000Z", body: bodies[3] },
      { id: "entry-next-day", authorUid: "person-a", createdAt: "2027-01-02T19:00:00.000Z", body: bodies[4] }
    ];
    const groups = groupEntriesByLocalDate(entries);
    const records = document.getElementById("records");
    records.replaceChildren(...groups.map((group, groupIndex) => {
      const day = document.createElement("article");
      day.className = "record-card record-day" + (groupIndex === 0 ? " current-page" : "");
      day.dataset.dayKey = group.key;
      const heading = document.createElement("h4");
      heading.className = "record-day-heading";
      heading.textContent = group.label;
      const messages = document.createElement("div");
      messages.className = "record-day-messages";
      for (const item of group.entries) {
        const message = document.createElement("article");
        message.className = "record-message";
        message.dataset.recordId = item.id;
        const meta = document.createElement("div");
        meta.className = "record-message-meta";
        const author = document.createElement("span");
        author.className = "record-message-author";
        author.textContent = item.authorUid;
        const time = document.createElement("time");
        time.textContent = new Date(item.createdAt).toLocaleTimeString();
        meta.append(author, time);
        const body = document.createElement("div");
        body.className = "record-entry-body";
        body.dataset.entryContent = item.id;
        message.append(meta, body);
        messages.append(message);
      }
      day.append(heading, messages);
      return day;
    }));
    document.dispatchEvent(new CustomEvent("tw:records-rendered", { detail: { entries } }));
    return {
      bodies,
      groups: groups.map(group => ({ key: group.key, ids: group.entries.map(entry => entry.id) }))
    };
  });
}

async function inspectRenderedEntry(page, entryId = "entry-1") {
  return page.locator("[data-entry-content='" + entryId + "']").evaluate(node => {
    const styled = node.querySelector("[data-entry-font]");
    const paragraph = node.querySelector(".entry-text-block");
    const positioned = node.querySelector(".placed-object");
    return {
      text: node.textContent,
      font: styled?.dataset.entryFont,
      size: styled?.dataset.entrySize,
      color: styled?.dataset.entryColor,
      highlight: styled?.dataset.entryHighlight,
      alignment: paragraph?.dataset.entryAlign,
      positioned: Boolean(positioned),
      bodyPosition: getComputedStyle(node).position,
      minHeight: parseFloat(getComputedStyle(node).minHeight || "0")
    };
  });
}

test.describe("mobile daily story rendering", () => {
  test.use({ viewport: { width: 390, height: 844 }, timezoneId: "Asia/Kolkata" });

  test("three differently styled messages share one local-day page and survive reload and partner rendering", async ({ page, browser }) => {
    await openApp(page);
    const fixture = await makeFixture(page);
    expect(fixture.groups).toHaveLength(2);
    expect(fixture.groups[0].key).toBe("2027-01-02");
    expect(fixture.groups[0].ids).toEqual(["entry-1", "entry-2", "entry-3", "entry-old"]);
    expect(fixture.groups[1].key).toBe("2027-01-03");
    await expect(page.locator(".record-day")).toHaveCount(2);
    await expect(page.locator(".record-day").first()).toBeVisible();
    await expect(page.locator(".record-day").first().locator(".record-message")).toHaveCount(4);
    await expect(page.locator('[data-entry-content="entry-old"]')).toContainText("An older plain entry.");
    await expect(page.locator('[data-entry-content="entry-old"] img.inline-sticker')).toHaveCount(1);

    const original = await inspectRenderedEntry(page);
    expect(original.font).toBe("Georgia");
    expect(original.size).toBe("22");
    expect(original.color).toBe("#c34878");
    expect(original.highlight).toBe("#fff0a8");
    expect(original.alignment).toBe("center");
    expect(original.positioned).toBe(true);
    expect(original.bodyPosition).toBe("relative");
    expect(original.minHeight).toBeGreaterThanOrEqual(526);

    await expect(page.locator('[data-entry-content="entry-2"] .deletable-inline-photo')).toHaveCount(1);
    await expect(page.locator('[data-entry-content="entry-2"] .inline-sticker')).toHaveCount(1);
    await expect(page.locator('[data-entry-content="entry-2"] .inline-photo')).toHaveCSS("object-fit", "contain");

    await page.reload();
    await openApp(page);
    await page.evaluate(entries => {
      const records = document.getElementById("records");
      records.replaceChildren(...entries.map(entry => {
        const day = document.createElement("article");
        day.className = "record-card record-day current-page";
        const message = document.createElement("article");
        message.className = "record-message";
        const body = document.createElement("div");
        body.className = "record-entry-body";
        body.dataset.entryContent = entry.id;
        message.append(body);
        day.append(message);
        return day;
      }));
      document.dispatchEvent(new CustomEvent("tw:records-rendered", { detail: { entries } }));
    }, [
      { id: "entry-1", body: fixture.bodies[0] },
      { id: "entry-2", body: fixture.bodies[1] },
      { id: "entry-3", body: fixture.bodies[2] },
      { id: "entry-old", body: fixture.bodies[3] }
    ]);
    expect((await inspectRenderedEntry(page)).color).toBe("#c34878");
    expect((await inspectRenderedEntry(page, "entry-2")).color).toBe("#2563eb");
    expect((await inspectRenderedEntry(page, "entry-3")).highlight).toBe("#d7f5df");
    await expect(page.locator('[data-entry-content="entry-old"]')).toContainText("An older plain entry.");

    const partnerContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
      timezoneId: "Asia/Kolkata"
    });
    try {
      const partnerPage = await partnerContext.newPage();
      await openApp(partnerPage);
      await partnerPage.evaluate(entries => {
        const records = document.getElementById("records");
        records.replaceChildren(...entries.map(entry => {
          const day = document.createElement("article");
          day.className = "record-card record-day current-page";
          const message = document.createElement("article");
          message.className = "record-message";
          const body = document.createElement("div");
          body.className = "record-entry-body";
          body.dataset.entryContent = entry.id;
          message.append(body);
          day.append(message);
          return day;
        }));
        document.dispatchEvent(new CustomEvent("tw:records-rendered", { detail: { entries } }));
      }, [
        { id: "entry-1", body: fixture.bodies[0] },
        { id: "entry-2", body: fixture.bodies[1] },
        { id: "entry-3", body: fixture.bodies[2] }
      ]);
      expect((await inspectRenderedEntry(partnerPage)).color).toBe("#c34878");
      expect((await inspectRenderedEntry(partnerPage, "entry-2")).color).toBe("#2563eb");
      expect((await inspectRenderedEntry(partnerPage, "entry-3")).highlight).toBe("#d7f5df");
      await expect(partnerPage.locator('[data-entry-content="entry-3"]')).toContainText("Third highlight");
    } finally {
      await partnerContext.close();
    }
  });
});
