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
    window.__testAuthListenerReady && Boolean(document.querySelector(".tw-sticker-controls .tw-sticker-style")));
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

test("shape selector changes a selected photo sticker and leaves action buttons unchanged", async ({ page }) => {
  await openApp(page);
  const selfie = page.locator("#activePair .tw-make > .tw-photo-action").nth(0);
  const shapePicker = page.locator("#activePair .tw-sticker-controls > .tw-sticker-style");
  const actionButtons = page.locator("#activePair .tw-make > .tw-photo-action");
  const initialRadius = await selfie.evaluate(node => getComputedStyle(node).borderRadius);
  const initialButtonMetrics = await actionButtons.evaluateAll(nodes => nodes.map(node => ({
    radius: getComputedStyle(node).borderRadius,
    fontSize: getComputedStyle(node).fontSize,
    color: getComputedStyle(node).color,
    labelColor: getComputedStyle(node.querySelectorAll("span")[1]).webkitTextFillColor
  })));

  await page.evaluate(() => {
    document.dispatchEvent(new CustomEvent("tw:inline-photo-uploaded", {
      detail: {
        mediaId: "123e4567-e89b-42d3-a456-426614174123",
        width: 96,
        stickerStyle: "circle"
      }
    }));
    const image = document.querySelector(".letter-canvas .deletable-inline-photo img");
    image.src = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='20' height='20'%3E%3Crect width='20' height='20' fill='%23f3a6c7'/%3E%3C/svg%3E";
  });

  const sticker = page.locator(".letter-canvas .deletable-inline-photo").first();
  await sticker.locator("img").click();
  await expect(shapePicker).toHaveValue("circle");
  expect(await shapePicker.evaluate(node => node.closest(".tw-make"))).toBeNull();
  expect(await actionButtons.count()).toBe(3);
  expect(initialRadius).toBe("99px");
  for (const shape of ["heart", "star", "polaroid", "washi"]) {
    await shapePicker.selectOption(shape);
    await expect(sticker).toHaveAttribute("data-sticker-style", shape);
    expect(await actionButtons.evaluateAll(nodes => nodes.map(node => ({
      radius: getComputedStyle(node).borderRadius,
      fontSize: getComputedStyle(node).fontSize,
      color: getComputedStyle(node).color,
      labelColor: getComputedStyle(node.querySelectorAll("span")[1]).webkitTextFillColor
    })))).toEqual(initialButtonMetrics);
  }
  expect(initialButtonMetrics.every(metrics => metrics.radius === "99px")).toBe(true);
  expect(initialButtonMetrics.every(metrics => metrics.fontSize === "16px")).toBe(true);
  expect(initialButtonMetrics.every(metrics => metrics.color === "rgb(255, 255, 255)")).toBe(true);
  expect(initialButtonMetrics.every(metrics => metrics.labelColor === "rgb(255, 255, 255)")).toBe(true);
  await shapePicker.selectOption("polaroid");
  await expect(sticker).toHaveAttribute("data-sticker-style", "polaroid");
  const caption = page.getByRole("textbox", { name: "Polaroid caption" });
  await caption.fill("Our first photo");
  await expect(sticker).toHaveAttribute("data-sticker-caption", "Our first photo");
  await expect(page.locator("#recordBody")).toHaveValue(/polaroid,Our%20first%20photo/);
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
  expect(await page.locator("#activePair .tw-sticker-controls .tw-photo-action").count()).toBe(0);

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
      wrapper.className = "deletable-inline-photo is-photo-sticker";
      wrapper.dataset.width = "96";
      wrapper.dataset.stickerStyle = "circle";
      const image = document.createElement("img");
      image.className = "inline-photo photo-sticker";
      image.dataset.stickerStyle = "circle";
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
