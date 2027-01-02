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

  // v8: finished, encrypted photo stickers with live selfie capture
  const tray = pair.querySelector(".sticker-tray");
  if (tray) {
    translations.selfie = ["Selfie sticker", "सेल्फ़ी स्टिकर"];
    translations.gallery = ["Photo sticker", "फ़ोटो स्टिकर"];
    translations.imageUrl = ["Image URL", "इमेज URL"];
    const row = document.createElement("div"), mine = document.createElement("div");
    row.className = "tw-make"; mine.className = "tw-mine";
    const send = (name, detail) => document.dispatchEvent(new CustomEvent(name, { detail }));
    const stylePicker = document.createElement("select");
    stylePicker.className = "tw-sticker-style";
    stylePicker.setAttribute("aria-label", "Photo sticker style");
    const styles = [
      ["circle", "Circle"],
      ["heart", "Heart"],
      ["star", "Star"],
      ["polaroid", "Polaroid"],
      ["washi", "Washi tape"]
    ];
    styles.forEach(([value, label]) => {
      const option = document.createElement("option");
      option.value = value; option.textContent = label; stylePicker.append(option);
    });
    const caption = document.createElement("input");
    caption.type = "text"; caption.className = "tw-polaroid-caption";
    caption.maxLength = 42; caption.placeholder = "Polaroid caption";
    caption.setAttribute("aria-label", "Polaroid caption");
    caption.hidden = true;
    stylePicker.addEventListener("change", () => {
      caption.hidden = stylePicker.value !== "polaroid";
    });

    function roundedRect(ctx, x, y, width, height, radius) {
      const r = Math.min(radius, width / 2, height / 2);
      ctx.beginPath();
      ctx.moveTo(x + r, y); ctx.lineTo(x + width - r, y);
      ctx.quadraticCurveTo(x + width, y, x + width, y + r);
      ctx.lineTo(x + width, y + height - r);
      ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
      ctx.lineTo(x + r, y + height);
      ctx.quadraticCurveTo(x, y + height, x, y + height - r);
      ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    }
    function shapePath(ctx, shape, c, r) {
      ctx.beginPath();
      if (shape === "heart") {
        ctx.moveTo(c, c + r * 0.9);
        ctx.bezierCurveTo(c - r * 1.6, c - r * 0.1, c - r * 0.7, c - r * 1.3, c, c - r * 0.45);
        ctx.bezierCurveTo(c + r * 0.7, c - r * 1.3, c + r * 1.6, c - r * 0.1, c, c + r * 0.9);
      } else if (shape === "star") {
        for (let i = 0; i < 10; i++) {
          const angle = -Math.PI / 2 + (i * Math.PI) / 5;
          const distance = i % 2 ? r * 0.6 : r;
          const x = c + distance * Math.cos(angle), y = c + distance * Math.sin(angle);
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
      } else {
        ctx.arc(c, c, r, 0, Math.PI * 2);
      }
      ctx.closePath();
    }
    function drawCover(ctx, bitmap, x, y, width, height) {
      const scale = Math.max(width / bitmap.width, height / bitmap.height);
      const sourceWidth = width / scale, sourceHeight = height / scale;
      const sourceX = (bitmap.width - sourceWidth) / 2, sourceY = (bitmap.height - sourceHeight) / 2;
      ctx.drawImage(bitmap, sourceX, sourceY, sourceWidth, sourceHeight, x, y, width, height);
    }
    function addTape(ctx, x, y, angle, color) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
      ctx.fillStyle = color; ctx.fillRect(-48, -13, 96, 26);
      ctx.strokeStyle = "rgba(255,255,255,.42)"; ctx.lineWidth = 2;
      ctx.setLineDash([4, 5]); ctx.beginPath(); ctx.moveTo(-42, 0); ctx.lineTo(42, 0); ctx.stroke();
      ctx.restore();
    }
    async function makeSticker(source, selectedStyle = stylePicker.value) {
      let bitmap;
      try {
        bitmap = await createImageBitmap(source);
        const size = 600, center = size / 2, canvas = document.createElement("canvas");
        canvas.width = canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Could not prepare this sticker.");
        const tilt = (Math.random() * 5 - 2.5) * Math.PI / 180;
        ctx.save(); ctx.translate(center, center); ctx.rotate(tilt); ctx.translate(-center, -center);

        if (["circle", "heart", "star"].includes(selectedStyle)) {
          const radius = 205;
          shapePath(ctx, selectedStyle, center, radius);
          ctx.save(); ctx.shadowColor = "rgba(48,24,42,.28)"; ctx.shadowBlur = 18;
          ctx.fillStyle = "#fff"; ctx.fill(); ctx.restore();
          shapePath(ctx, selectedStyle, center, radius);
          ctx.save(); ctx.clip();
          drawCover(ctx, bitmap, center - radius + 10, center - radius + 10, radius * 2 - 20, radius * 2 - 20);
          ctx.restore();
          shapePath(ctx, selectedStyle, center, radius);
          ctx.strokeStyle = "#fff"; ctx.lineWidth = 20; ctx.lineJoin = "round";
          ctx.shadowColor = "rgba(48,24,42,.25)"; ctx.shadowBlur = 12; ctx.stroke();
        } else if (selectedStyle === "polaroid") {
          ctx.save(); ctx.shadowColor = "rgba(48,24,42,.28)"; ctx.shadowBlur = 18;
          roundedRect(ctx, 82, 42, 436, 516, 9); ctx.fillStyle = "#fff"; ctx.fill(); ctx.restore();
          roundedRect(ctx, 112, 72, 376, 370, 2); ctx.save(); ctx.clip();
          drawCover(ctx, bitmap, 112, 72, 376, 370); ctx.restore();
          ctx.fillStyle = "#69475b"; ctx.textAlign = "center";
          ctx.font = "26px Kalam, cursive";
          const label = caption.value.trim().slice(0, 42) || "a little moment ♡";
          ctx.fillText(label, 300, 500, 390);
          ctx.font = "18px Kalam, cursive"; ctx.fillText("Two Worlds", 300, 535);
        } else {
          ctx.save(); ctx.shadowColor = "rgba(48,24,42,.25)"; ctx.shadowBlur = 16;
          roundedRect(ctx, 82, 82, 436, 436, 22); ctx.fillStyle = "#fff"; ctx.fill(); ctx.restore();
          roundedRect(ctx, 98, 98, 404, 404, 14); ctx.save(); ctx.clip();
          drawCover(ctx, bitmap, 98, 98, 404, 404); ctx.restore();
          ctx.strokeStyle = "#fff"; ctx.lineWidth = 12; roundedRect(ctx, 98, 98, 404, 404, 14); ctx.stroke();
          addTape(ctx, 135, 112, -.28, "rgba(246,190,211,.92)");
          addTape(ctx, 465, 112, .25, "rgba(231,208,155,.94)");
          addTape(ctx, 135, 488, .22, "rgba(210,198,237,.94)");
          addTape(ctx, 465, 488, -.24, "rgba(246,190,211,.92)");
        }
        ctx.restore();
        const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
        if (!blob) throw new Error("Could not prepare this sticker.");
        send("tw:upload-inline-photo", {
          file: new File([blob], "tw-sticker.png", { type: "image/png" }),
          preserveAlpha: true,
          stickerStyle: selectedStyle
        });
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

    const cameraPanel = document.createElement("section");
    cameraPanel.className = "tw-camera";
    cameraPanel.hidden = true;
    cameraPanel.setAttribute("role", "dialog");
    cameraPanel.setAttribute("aria-modal", "true");
    cameraPanel.setAttribute("aria-label", "Selfie sticker camera");
    const cameraTitle = document.createElement("strong");
    cameraTitle.textContent = "Take a selfie sticker";
    const video = document.createElement("video");
    video.autoplay = true; video.playsInline = true; video.muted = true;
    video.setAttribute("aria-label", "Front camera preview");
    const cameraMessage = document.createElement("p");
    cameraMessage.className = "tw-camera-message"; cameraMessage.setAttribute("role", "status"); cameraMessage.setAttribute("aria-live", "polite");
    const cameraActions = document.createElement("div"); cameraActions.className = "tw-camera-actions";
    const captureButton = document.createElement("button");
    captureButton.type = "button"; captureButton.className = "tw-camera-capture"; captureButton.textContent = "Capture";
    const photoFallbackButton = document.createElement("button");
    photoFallbackButton.type = "button"; photoFallbackButton.className = "tw-camera-fallback"; photoFallbackButton.textContent = "Use a photo instead";
    const fallbackInput = document.createElement("input");
    fallbackInput.type = "file"; fallbackInput.accept = "image/*"; fallbackInput.setAttribute("capture", "user"); fallbackInput.hidden = true;
    const cancelCameraButton = document.createElement("button");
    cancelCameraButton.type = "button"; cancelCameraButton.className = "tw-camera-cancel"; cancelCameraButton.textContent = "Cancel";
    cameraActions.append(captureButton, photoFallbackButton, cancelCameraButton);
    cameraPanel.append(cameraTitle, video, cameraMessage, cameraActions, fallbackInput);
    pair.append(cameraPanel);

    let cameraStream = null, cameraRequest = 0;
    function stopCamera() {
      cameraRequest++;
      cameraStream?.getTracks().forEach(track => track.stop());
      cameraStream = null;
      video.pause();
      video.srcObject = null;
      cameraPanel.hidden = true;
    }
    async function openCamera() {
      stopCamera();
      const requestId = cameraRequest;
      cameraPanel.hidden = false;
      video.hidden = false;
      cameraMessage.textContent = "";
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        video.hidden = true;
        cameraMessage.textContent = "Live camera needs HTTPS or localhost in a supported browser. Choose a photo instead.";
        return;
      }
      cameraMessage.textContent = "Starting your front camera…";
      try {
        const nextStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "user" } },
          audio: false
        });
        if (requestId !== cameraRequest) {
          nextStream.getTracks().forEach(track => track.stop());
          return;
        }
        cameraStream = nextStream;
        video.srcObject = nextStream;
        await video.play();
        cameraMessage.textContent = "Ready. Capture your moment ♡";
      } catch (error) {
        if (requestId === cameraRequest) {
          video.hidden = true;
          cameraMessage.textContent = "Camera unavailable (" + (error.name || "error") + "). Choose a photo instead.";
        }
      }
    }
    captureButton.addEventListener("click", async () => {
      if (!cameraStream || !video.videoWidth || !video.videoHeight) {
        cameraMessage.textContent = "The camera is not ready yet. Choose a photo instead.";
        return;
      }
      try {
        const snapshot = await createImageBitmap(video);
        stopCamera();
        await makeSticker(snapshot);
        snapshot.close?.();
      } catch (error) {
        stopCamera();
        $("appStatus").textContent = error.message || "Could not capture this selfie.";
      }
    });
    photoFallbackButton.addEventListener("click", () => {
      stopCamera();
      fallbackInput.click();
    });
    fallbackInput.addEventListener("change", () => {
      const file = fallbackInput.files?.[0];
      fallbackInput.value = "";
      if (file) makeSticker(file);
    });
    cancelCameraButton.addEventListener("click", stopCamera);
    document.addEventListener("tw:auth-signed-out", stopCamera);
    window.addEventListener("pagehide", stopCamera);

    const galleryInput = document.createElement("input");
    galleryInput.type = "file"; galleryInput.accept = "image/*"; galleryInput.hidden = true;
    galleryInput.addEventListener("change", () => {
      const file = galleryInput.files?.[0]; galleryInput.value = "";
      if (file) makeSticker(file);
    });
    row.append(button("selfie", "📸", openCamera), button("gallery", "🖼️", () => galleryInput.click()), galleryInput);
    row.append(stylePicker, caption);
    row.append(button("imageUrl", "🔗", () => {
      const url = window.prompt("Paste a direct image URL (JPG, PNG or WebP):");
      if (url?.trim()) send("tw:upload-inline-photo-url", { url: url.trim() });
    }));

    const storeKey = "tw_my_stickers";
    const saved = () => {
      try {
        const value = JSON.parse(localStorage.getItem(storeKey)) || [];
        return value.map(item => typeof item === "string"
          ? { mediaId: item, stickerStyle: "circle" }
          : item).filter(item => item && /^[0-9a-f-]{36}$/i.test(item.mediaId || ""));
      } catch { return []; }
    };
    function paintMine() {
      mine.replaceChildren(...saved().map(item => {
        const b = document.createElement("button"), img = document.createElement("img");
        b.type = "button"; b.setAttribute("aria-label", "My sticker"); img.alt = ""; img.dataset.stickerStyle = item.stickerStyle || "circle"; b.append(img);
        b.addEventListener("pointerdown", event => event.preventDefault());
        b.addEventListener("click", () => send("tw:inline-photo-uploaded", {
          mediaId: item.mediaId, width: 96, stickerStyle: item.stickerStyle
        }));
        send("tw:load-inline-photo", { image: img, mediaId: item.mediaId });
        return b;
      }));
    }
    document.addEventListener("tw:inline-photo-uploaded", event => {
      if (event.detail?.width !== 96) return;
      const item = { mediaId: event.detail.mediaId, stickerStyle: event.detail.stickerStyle || "circle" };
      try {
        const next = [item, ...saved().filter(existing => existing.mediaId !== item.mediaId)].slice(0, 8);
        localStorage.setItem(storeKey, JSON.stringify(next));
      } catch {}
      paintMine();
    });
    document.addEventListener("tw:auth-signed-out", () => {
      stopCamera();
      mine.replaceChildren();
    });
    tray.closest("details").addEventListener("toggle", event => { if (event.target.open) paintMine(); });
    tray.prepend(row, mine);
    paintLabels();
  }
})();