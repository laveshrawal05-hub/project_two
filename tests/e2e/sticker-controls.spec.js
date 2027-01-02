import { test, expect } from "@playwright/test";

const firebaseAppStub = `
export function initializeApp(config) { return { options: config }; }
`;
const firebaseAuthStub = `
const auth = { currentUser: null };
export function getAuth() { return auth; }
export class GoogleAuthProvider { setCustomParameters() {} }
export function onAuthStateChanged(instance, callback) {
  globalThis.__testAuthListenerReady = true;
  return () => {};
}
export function signInWithPopup() { return Promise.resolve(null); }
export function signInWithRedirect() { return Promise.resolve(null); }
export function getRedirectResult() { return Promise.resolve(null); }
export function signOut(instance) {
  instance.currentUser = null;
  return Promise.resolve();
}
`;

async function openApp(page) {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.route("https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js", route =>
    route.fulfill({ status: 200, headers: { "content-type": "text/javascript", "access-control-allow-origin": "*" }, body: firebaseAppStub }));
  await page.route("https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js", route =>
    route.fulfill({ status: 200, headers: { "content-type": "text/javascript", "access-control-allow-origin": "*" }, body: firebaseAuthStub }));
  await page.goto("/");
  await page.waitForFunction(() =>
    window.__testAuthListenerReady && Boolean(document.querySelector(".emoji-category-tabs .emoji-category-tab")));
  // Open the real diary cover first; it intentionally blocks dashboard clicks until opened.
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
      current.style.setProperty("display", current.matches("details") ? "block" : "block", "important");
      current.style.setProperty("visibility", "visible", "important");
      current.style.setProperty("opacity", "1", "important");
      current = current.parentElement;
    }
    node.open = true;
    document.body.classList.add("open-book");
  });
  await page.addStyleTag({ content: `
    #diary,#activePair,.book-screen,.book-spread,.book-page-right,.sticker-picker,.letter-canvas{
      display:block!important;visibility:visible!important;opacity:1!important;pointer-events:auto!important
    }
    #activePair .tw-make{display:flex!important;visibility:visible!important;opacity:1!important}
    #activePair .tw-make>button{display:inline-flex!important;visibility:visible!important;opacity:1!important;pointer-events:auto!important}
    #activePair .letter-canvas{min-height:180px!important}
  ` });
}

test("emoji categories add balloons and flowers without a photo shape dropdown", async ({ page }) => {
  await openApp(page);
  await expect(page.locator(".tw-sticker-controls,.tw-sticker-style")).toHaveCount(0);
  const celebrations = page.getByRole("button", { name: "Celebrations & Christmas" });
  await celebrations.click();
  await expect(celebrations).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Insert 🎈 emoji" }).click();
  await expect(page.locator("#recordBody")).toHaveValue(/🎈/);
  const flowers = page.getByRole("button", { name: "Flowers & Nature" });
  await flowers.click();
  await page.getByRole("button", { name: "Insert 🌷 emoji" }).click();
  await expect(page.locator("#recordBody")).toHaveValue(/🎈[\s\S]*🌷/);
});
test("Selfie, Photo and Image URL controls run their own actions with readable labels", async ({ page }) => {
  await openApp(page);
  const actionButtons = page.locator("#activePair .tw-make > .tw-photo-action");
  const selfie = actionButtons.nth(0);
  const gallery = actionButtons.nth(1);
  const imageUrl = actionButtons.nth(2);

  for (const [index, button, expectedLabel] of [
    [0, selfie, "Selfie sticker"], [1, gallery, "Photo sticker"], [2, imageUrl, "Image URL"]
  ]) {
    expect(await button.getAttribute("aria-label")).toBe(expectedLabel);
    expect(await button.textContent()).toContain(expectedLabel);
    expect(await button.evaluate(node => getComputedStyle(node).color)).toBe("rgb(255, 255, 255)");
    expect(await button.locator("span").nth(1).evaluate(node =>
      getComputedStyle(node).webkitTextFillColor)).toBe("rgb(255, 255, 255)");
    expect(await button.evaluate(node => getComputedStyle(node).borderRadius)).toBe("99px");
    expect(await button.evaluate(node => getComputedStyle(node).fontSize)).toBe("16px");
  }
  expect(await page.locator("#activePair .tw-sticker-controls,#activePair .tw-sticker-style").count()).toBe(0);

  await selfie.click();
  await expect(page.locator("body > .tw-camera")).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.locator("body > .tw-camera")).toBeHidden();

  const chooser = page.waitForEvent("filechooser");
  await gallery.click();
  await chooser;

  let promptSeen = false;
  page.once("dialog", async dialog => {
    promptSeen = dialog.type() === "prompt";
    await dialog.dismiss();
  });
  await imageUrl.click();
  expect(promptSeen).toBe(true);
});


test("four small photo stickers flow across the writing page instead of taking full-width rows", async ({ page }) => {
  await openApp(page);
  await page.locator(".letter-canvas").evaluate(canvas => {
    canvas.replaceChildren();
    for (let index = 0; index < 4; index++) {
      const wrapper = document.createElement("span");
      wrapper.className = "deletable-inline-photo";
      wrapper.dataset.width = "96";
      const image = document.createElement("img");
      image.className = "inline-photo";
      image.alt = "Test photo " + (index + 1);
      image.style.width = "96px";
      image.style.maxWidth = "100%";
      image.style.height = "auto";
      wrapper.append(image);
      canvas.append(wrapper);
    }
  });
  const positions = await page.locator(".letter-canvas .deletable-inline-photo").evaluateAll(nodes =>
    nodes.map(node => {
      const rect = node.getBoundingClientRect();
      return { left: rect.left, top: rect.top };
    }));
  expect(positions).toHaveLength(4);
  const firstRow = positions.filter(position => Math.abs(position.top - positions[0].top) < 4);
  expect(firstRow.length).toBeGreaterThanOrEqual(3);
  expect(positions[1].left).toBeGreaterThan(positions[0].left);
});

test("selfie camera opens in a centred page-level modal", async ({ page }) => {
  await openApp(page);
  await page.locator("#activePair .tw-make > .tw-photo-action").nth(0).click();
  const camera = page.locator("body > .tw-camera");
  await expect(camera).toBeVisible();
  expect(await camera.evaluate(node => getComputedStyle(node).position)).toBe("fixed");
  expect(await camera.evaluate(node => getComputedStyle(node).zIndex)).toBe("10000");
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(camera).toBeHidden();
});


test("photos preserve rectangular contain framing without heart or star clipping", async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => {
    document.dispatchEvent(new CustomEvent("tw:inline-photo-uploaded", {
      detail: { mediaId: "123e4567-e89b-42d3-a456-426614174123", width: 96 }
    }));
  });
  const image = page.locator(".letter-canvas .deletable-inline-photo .inline-photo").first();
  await expect(image).toHaveCount(1);
  const style = await image.evaluate(node => {
    const computed = getComputedStyle(node);
    return {
      clipPath: computed.clipPath,
      objectFit: computed.objectFit,
      maxHeight: computed.maxHeight,
      height: computed.height,
      width: computed.width
    };
  });
  expect(style.clipPath).toBe("none");
  expect(style.objectFit).toBe("contain");
  expect(style.maxHeight).toBe("none");
  expect(style.height).not.toBe(style.width);
  expect(style.width).toBe("96px");
});
