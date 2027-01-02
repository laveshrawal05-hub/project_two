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
  const mood = document.createElement("div");
  mood.className = "tw-mood";
  for (const face of ["🥰", "😊", "🥺", "😴", "😤", "🤗"]) {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = face; b.setAttribute("aria-label", "Mood " + face);
    b.addEventListener("click", () => { const t = $("recordTitle"); if (!t.value || t.value.startsWith("Mood ")) t.value = "Mood " + face; });
    mood.append(b);
  }
  $("recordForm")?.prepend(mood);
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
})();