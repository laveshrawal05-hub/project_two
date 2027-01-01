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
})();