(() => {
  const $ = id => document.getElementById(id);
  const pair = $("activePair");
  const panel = $("pairIdentityPanel");
  if (!pair || !panel) return;

  const translations = {
    story: ["Our story", "हमारी कहानी"],
    write: ["Write", "लिखें"],
    photos: ["Photos", "फ़ोटो"],
    settings: ["Settings", "सेटिंग्स"],
    name: ["Edit names", "नाम बदलें"],
    idea: ["Need an idea?", "कोई आइडिया चाहिए?"]
  };
  const translatedLabels = [];
  function button(key, icon, onClick, className = "") {
    const b = document.createElement("button");
    const iconNode = document.createElement("span");
    const labelNode = document.createElement("span");
    b.type = "button";
    b.className = className;
    b.setAttribute("aria-label", translations[key][0]);
    iconNode.textContent = icon;
    iconNode.setAttribute("aria-hidden", "true");
    labelNode.textContent = translations[key][0];
    translatedLabels.push([b, labelNode, key]);
    b.append(iconNode, labelNode);
    b.addEventListener("click", onClick);
    return b;
  }
  function paintLabels() {
    const hindi = document.cookie.includes("tw_lang=hi");
    translatedLabels.forEach(([buttonNode, labelNode, key]) => {
      const label = translations[key][hindi ? 1 : 0];
      labelNode.textContent = label;
      buttonNode.setAttribute("aria-label", label);
    });
    const pairLabels = panel.querySelectorAll(".pair-person > span");
    if (pairLabels[0]) pairLabels[0].textContent = hindi ? "आप" : "YOU";
    if (pairLabels[1]) pairLabels[1].textContent = hindi ? "आपके साथी" : "YOUR PARTNER";
  }

  const nav = document.createElement("nav");
  nav.className = "tw-nav";
  nav.setAttribute("aria-label", "Diary navigation");
  const navButtons = {};
  function markActive(key) {
    Object.entries(navButtons).forEach(([name, node]) => {
      if (name === key) node.setAttribute("aria-current", "page");
      else node.removeAttribute("aria-current");
    });
  }
  function chooseMobilePage(side) {
    const label = side === "left" ? "Show memory pages" : "Show writing page";
    pair.querySelector(".mobile-page-nav button[aria-label=\"" + label + "\"]")?.click();
  }
  function go(target) {
    document.dispatchEvent(new Event("tw:open-diary-book"));
    if (target === "photos") $("photosTab")?.click();
    else $("diaryTab")?.click();

    // The existing diary book keeps one page active at a time on phones.
    chooseMobilePage(target === "story" ? "left" : "right");
    markActive(target);

    requestAnimationFrame(() => {
      const selector = target === "story" ? ".book-page-left" : ".book-page-right";
      pair.querySelector(selector)?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }
  navButtons.story = button("story", "💞", () => go("story"));
  navButtons.write = button("write", "✏️", () => go("write"));
  navButtons.photos = button("photos", "📷", () => go("photos"));
  navButtons.settings = button("settings", "⚙️", () => {
    markActive("settings");
    document.dispatchEvent(new Event("tw:open-settings"));
  });
  nav.append(navButtons.story, navButtons.write, navButtons.photos, navButtons.settings);
  document.body.append(nav);
  markActive("write");

  const editNamesButton = button("name", "✏️", () => {
    const editing = panel.classList.toggle("editing");
    editNamesButton.setAttribute("aria-expanded", String(editing));
  }, "tw-link");
  editNamesButton.setAttribute("aria-expanded", "false");
  panel.append(editNamesButton);

  const names = [$("yourDisplayName"), $("partnerDisplayName")].filter(Boolean);
  const placeholderNames = new Set([
    "Choose your name", "Loading your name…", "Waiting for your partner…", "Not shared yet",
    "अपना नाम चुनें", "आपका नाम लोड हो रहा है…", "अपने साथी की प्रतीक्षा है…", "अभी साझा नहीं किया गया"
  ]);
  const initials = () => names.forEach(node => {
    const value = node.textContent.trim();
    const placeholder = !value || placeholderNames.has(value) || value.includes("…");
    node.parentElement.dataset.initial = placeholder ? "♡" : Array.from(value)[0].toLocaleUpperCase();
  });
  names.forEach(node => {
    new MutationObserver(initials).observe(node, { childList: true, characterData: true, subtree: true });
  });
  initials();

  const prompts = pair.querySelector(".writing-prompt-block");
  if (prompts) {
    const ideaButton = button("idea", "✨", () => {
      const open = prompts.classList.toggle("open");
      ideaButton.setAttribute("aria-expanded", String(open));
    }, "tw-link");
    ideaButton.setAttribute("aria-expanded", "false");
    prompts.before(ideaButton);
    prompts.addEventListener("click", event => {
      if (event.target.closest(".writing-prompt-options button,.writing-prompt-surprise")) {
        prompts.classList.remove("open");
        ideaButton.setAttribute("aria-expanded", "false");
      }
    });
  }

  $("langBtn")?.addEventListener("click", paintLabels);
  paintLabels();

  // The Settings screen's Back button returns to the writing page.
  pair.addEventListener("click", event => {
    if (event.target.closest(".settings-screen-head button")) markActive("write");
  });

  // v6: write anywhere, mood chips, hearts
  const editor = pair.querySelector(".letter-canvas");
  if (editor) {
    let filler = null, added = "";
    const sync = () => editor.dispatchEvent(new Event("input", { bubbles: true }));
    const dropFiller = () => { if (filler?.isConnected && filler.data === added) { filler.remove(); sync(); } filler = null; };
    editor.addEventListener("click", e => {
      if (e.target !== editor || !e.detail) return;
      dropFiller();
      const box = editor.getBoundingClientRect(), css = getComputedStyle(editor);
      const all = document.createRange(); all.selectNodeContents(editor);
      const has = editor.textContent.length > 0;
      const bottom = has ? all.getBoundingClientRect().bottom : box.top + parseFloat(css.paddingTop);
      if (e.clientY <= bottom + 4) return;
      const ctx = document.createElement("canvas").getContext("2d"); ctx.font = css.font;
      const lines = Math.floor((e.clientY - bottom) / (parseFloat(css.lineHeight) || 32)) + (has ? 1 : 0);
      const spaces = Math.max(0, Math.floor((e.clientX - box.left - parseFloat(css.paddingLeft)) / ctx.measureText(" ").width) - 1);
      // Zero-width spaces survive trim() and give the new line its height.
      added = (has ? "" : "\u200B") + "\n".repeat(lines) + " ".repeat(spaces) + "\u200B";
      filler = document.createTextNode(added); editor.append(filler);
      getSelection().collapse(filler, added.length); sync();
    });
    pair.addEventListener("submit", dropFiller, true);
  }
  const faces = { "🥰": "Loved", "😊": "Happy", "🥺": "Missing you", "😴": "Sleepy", "😤": "Upset", "🤗": "Need a hug" };
  const mood = document.createElement("div"); mood.className = "tw-mood";
  const hint = document.createElement("p"); hint.className = "tw-mood-hint"; hint.setAttribute("aria-live", "polite");
  const title = $("recordTitle");
  const anyFace = Object.keys(faces).join("|");
  const bare = () => title.value.replace(new RegExp(`^(Mood (${anyFace})$|(${anyFace}) )`, "u"), "");
  let chosen = "";
  const apply = (face, write = true) => {
    const rest = bare(); chosen = face;
    if (write) title.value = !face ? rest : rest ? `${face} ${rest}` : `Mood ${face}`;
    for (const b of mood.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.face === face));
    hint.textContent = face ? `${faces[face]} ${face}: your person sees this after you tap Save.` : "Pick a mood. It is shared only when you Save.";
  };
  for (const [face, name] of Object.entries(faces)) {
    const b = document.createElement("button");
    b.type = "button"; b.dataset.face = face; b.textContent = face; b.title = name; b.setAttribute("aria-label", "Mood: " + name);
    b.addEventListener("click", () => apply(chosen === face ? "" : face));
    mood.append(b);
  }
  const guide = document.createElement("details"); guide.className = "tw-guide";
  guide.innerHTML = "<summary>What does each button do?</summary><ul><li><b>Mood faces</b> add your mood to the title. Tap again to remove it.</li><li><b>Surprise me</b> puts a writing idea in the title.</li><li><b>Stickers and emoji</b> decorate your page. Drag to move stickers, pull the pink corner to resize.</li><li><b>Photo</b> adds a picture where your cursor is.</li><li><b>Save</b> is the only button that shares your writing with your person.</li></ul>";
  $("recordForm")?.prepend(guide, mood, hint);
  if (title) {
    apply("", false);
    $("recordForm").addEventListener("reset", () => setTimeout(() => apply("", false)));
    document.addEventListener("tw:writing-prompt", () => apply(chosen));
  }
  const status = $("appStatus");
  if (status) new MutationObserver(() => {
    if (!/was encrypted and (saved|sent)|changes were saved/.test(status.textContent)) return;
    document.querySelector(".tw-toast")?.remove();
    const t = document.createElement("div"); t.className = "tw-toast"; t.setAttribute("role", "status");
    t.textContent = "Saved. Your person can read it now 💌";
    document.body.append(t); setTimeout(() => t.remove(), 3500);
  }).observe(status, { childList: true, characterData: true, subtree: true });
  if (editor && !matchMedia("(prefers-reduced-motion:reduce)").matches) {
    const pen = document.createElement("div"); pen.className = "tw-kalam"; pen.setAttribute("aria-hidden", "true");
    pen.innerHTML = '<svg class="pot" viewBox="0 0 30 26" width="30" height="26"><path d="M9 3h12v5c5 2 7 5 7 10 0 4-3 6-6 6H8c-3 0-6-2-6-6 0-5 2-8 7-10z" fill="#3b3560"/><path d="M8 3h14" stroke="#b98a4a" stroke-width="4"/></svg><svg class="quill" viewBox="0 0 32 32" width="32" height="32"><path d="M4 25C0 14 10 1 28 2C27 15 17 25 4 25Z" fill="#e4c18a" stroke="#704625" stroke-width="1.2"/><path d="M3 30Q15 17 28 2" fill="none" stroke="#704625" stroke-width="1.3"/><path d="M7 23L4 16M10 20L6 12M14 16L11 8M18 12L17 5M9 21L16 23M13 17L21 20M17 12L24 15M22 7L27 9" fill="none" stroke="#a46b38" stroke-width="1"/><path d="M2 30L5 25L7 29Z" fill="#29213d" stroke="#6b4423"/></svg>';
    document.body.append(pen);
    let idle;
    const place = () => {
      const sel = getSelection(), box = editor.getBoundingClientRect();
      let r = sel.rangeCount && editor.contains(sel.anchorNode) ? sel.getRangeAt(0).getClientRects()[0] : null;
      const x = r ? r.right : box.left + 14, y = r ? r.bottom : box.top + 34;
      pen.style.transform = `translate(${x}px,${y}px)`;
      pen.hidden = y < box.top || y > box.bottom + 8;
    };
    pen.hidden = true;
    editor.addEventListener("focus", () => { place(); pen.classList.remove("dip"); void pen.offsetWidth; pen.classList.add("dip"); });
    editor.addEventListener("blur", () => { pen.hidden = true; });
    editor.addEventListener("input", () => { place(); pen.classList.remove("dip"); pen.classList.add("writing"); clearTimeout(idle); idle = setTimeout(() => pen.classList.remove("writing"), 450); });
    for (const ev of ["keyup", "pointerup", "scroll"]) editor.addEventListener(ev, () => document.activeElement === editor && place());
    addEventListener("scroll", () => document.activeElement === editor && place(), true);
  }
  const still = matchMedia("(prefers-reduced-motion:reduce)").matches;
  document.addEventListener("click", e => {
    if (still || !e.target.closest?.(".tw-mood button,.sticker-choice,.emoji-choice,#saveRecord")) return;
    for (let i = 0; i < 6; i++) {
      const s = document.createElement("span");
      s.textContent = "💗"; s.style.cssText = `position:fixed;left:${e.clientX}px;top:${e.clientY}px;z-index:99;pointer-events:none`;
      document.body.append(s);
      s.animate([{ opacity: 1 }, { opacity: 0, transform: `translate(${(i - 2.5) * 22}px,${-60 - (i % 3) * 22}px) scale(1.4)` }], { duration: 800 }).onfinish = () => s.remove();
    }
  }, true);
  if (!still) ["💗","✨","🌸","💌","🎀","💕","⭐","🦋"].forEach((face, i) => {
    const s = document.createElement("span");
    s.className = "tw-float"; s.textContent = face; s.setAttribute("aria-hidden", "true");
    s.style.left = 4 + i * 12 + "%"; s.style.animationDelay = -i * 1.7 + "s";
    $("auth")?.append(s);
  });

  // v7: make a sticker from your own picture
  const tray = pair.querySelector(".sticker-tray");
  if (tray) {
    translations.selfie = ["Selfie sticker", "सेल्फ़ी स्टिकर"];
    translations.gallery = ["Photo sticker", "फ़ोटो स्टिकर"];
    translations.imageUrl = ["Image URL", "इमेज URL"];
    const row = document.createElement("div"), mine = document.createElement("div");
    row.className = "tw-make"; mine.className = "tw-mine";
    const send = (name, detail) => document.dispatchEvent(new CustomEvent(name, { detail }));
    async function makeSticker(source) {
      let bitmap;
      try {
        bitmap = await createImageBitmap(source);
        const side = Math.min(bitmap.width, bitmap.height), canvas = document.createElement("canvas");
        canvas.width = canvas.height = 480;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Could not prepare this sticker.");
        ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, 480, 480);
        ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 480, 480);
        const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", 0.85));
        if (!blob) throw new Error("Could not prepare this sticker.");
        send("tw:upload-inline-photo",
          { file: new File([blob], "tw-sticker.jpg", { type: "image/jpeg" }) });
      } catch (error) {
        $("appStatus").textContent = error.message || "Could not read this photo.";
      } finally {
        bitmap?.close?.();
      }
    }

    async function makeStickerFromUrl(rawUrl) {
      let url;
      try { url = new URL(rawUrl); } catch {
        $("appStatus").textContent = "Paste a valid direct image URL.";
        return;
      }
      if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
        $("appStatus").textContent = "Use a public HTTPS or HTTP image URL.";
        return;
      }
      try {
        const response = await fetch(url.href, {
          mode: "cors",
          credentials: "omit",
          referrerPolicy: "no-referrer"
        });
        if (!response.ok) throw new Error("Could not fetch that image URL.");
        const contentType = (response.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
        if (!contentType.startsWith("image/") || contentType === "image/gif" || contentType === "image/svg+xml") {
          throw new Error("Use a direct JPG, PNG or WebP image URL (not a webpage or GIF).");
        }
        const length = Number(response.headers.get("content-length") || 0);
        if (length > 20 * 1024 * 1024) throw new Error("Choose an image smaller than 20 MB.");
        const blob = await response.blob();
        if (blob.size > 20 * 1024 * 1024) throw new Error("Choose an image smaller than 20 MB.");
        if (!blob.type.toLowerCase().startsWith("image/")) {
          throw new Error("That link did not return an image. Use a direct image URL.");
        }
        await makeSticker(blob);
      } catch (error) {
        $("appStatus").textContent = error instanceof TypeError
          ? "This image host blocks direct access (CORS). Download the image, then use Photo sticker."
          : (error.message || "Could not load that image URL.");
      }
    }

    document.addEventListener("tw:upload-inline-photo-url", event => {
      const url = typeof event.detail?.url === "string" ? event.detail.url.trim() : "";
      if (url) makeStickerFromUrl(url);
    });
    for (const [key, icon, capture] of [["selfie", "📸", true], ["gallery", "🖼️", false]]) {
      const input = Object.assign(document.createElement("input"), { type: "file", accept: "image/*", hidden: true });
      if (capture) input.setAttribute("capture", "user");
      input.addEventListener("change", () => { const file = input.files?.[0]; input.value = ""; if (file) makeSticker(file); });
      row.append(button(key, icon, () => input.click()), input);
    }
    row.append(button("imageUrl", "🔗", () => {
      const url = window.prompt("Paste a direct image URL (JPG, PNG or WebP):");
      if (url?.trim()) send("tw:upload-inline-photo-url", { url: url.trim() });
    }));
    const storeKey = "tw_my_stickers";
    const saved = () => { try { return JSON.parse(localStorage.getItem(storeKey)) || []; } catch { return []; } };
    function paintMine() {
      mine.replaceChildren(...saved().map(mediaId => {
        const b = document.createElement("button"), img = document.createElement("img");
        b.type = "button"; b.setAttribute("aria-label", "My sticker"); img.alt = ""; b.append(img);
        b.addEventListener("pointerdown", event => event.preventDefault());
        b.addEventListener("click", () => send("tw:inline-photo-uploaded", { mediaId, width: 96 }));
        send("tw:load-inline-photo", { image: img, mediaId });
        return b;
      }));
    }
    document.addEventListener("tw:inline-photo-uploaded", event => {
      if (event.detail?.width !== 96) return;
      try { localStorage.setItem(storeKey, JSON.stringify([...new Set([event.detail.mediaId, ...saved()])].slice(0, 8))); } catch {}
      paintMine();
    });
    tray.closest("details").addEventListener("toggle", event => { if (event.target.open) paintMine(); });
    tray.prepend(row, mine);
    paintLabels();
  }
})();