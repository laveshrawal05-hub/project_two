// Dear Diary: a compact two-page letter book.
// The original encrypted form, API and key handling remain the source of truth.
(() => {
  const $ = id => document.getElementById(id);
  const PICS = ["duo", "together", "waiting", "inbox", "oops"];
  const EMOJI = ["💗", "💌", "🌸", "🧸", "🍓", "✨", "😘", "🥺", "😂", "🫶"];
  const el = (tag, props) => Object.assign(document.createElement(tag), props);

  const pair = $("activePair");
  const records = $("records");
  const form = $("recordForm");
  let bodyField = $("recordBody")?.closest(".field");
  const bodyInput = $("recordBody");
  const tabs = pair?.querySelector(".record-tabs");
  if (!pair || !records || !form || !bodyField || !bodyInput || !tabs || pair.dataset.bookReady) return;
  pair.dataset.bookReady = "true";

  const css = [
    "body.open-book{background:radial-gradient(ellipse at 50% 0%,#fffaf4 0,#f4e8e4 68%,#eadbd8 100%)}",
    "body.open-book .intro{display:none}body.open-book main{display:block;padding:8px 0 30px}",
    "body.open-book .card{width:100%;max-width:none;margin:0;padding:0;background:transparent;border:0;box-shadow:none;backdrop-filter:none}",
    "body.open-book .shell{width:min(1160px,96vw)}body.open-book .welcome{text-align:left}",
    "body.open-book #userProfile{justify-content:flex-start;margin:0 0 12px;max-width:max-content}",
    "body.open-book #hello{text-align:left;font:clamp(27px,4vw,38px)/1.15 Georgia,serif;margin:0 0 5px}",
    "body.open-book .welcome>.sub{text-align:left;margin:0 0 14px}body.open-book .welcome>.stk{display:none}",
    ".book-heading{display:flex;align-items:center;gap:14px;margin:12px 0 8px;text-align:left}",
    ".book-heading>.stk{width:54px;height:54px;object-fit:contain;margin:0}",
    ".book-heading .space-topline{display:block;min-width:0}.book-heading .space-topline strong{display:block;font:24px Georgia,serif}",
    ".book-heading #pairSummary{margin:4px 0 0;font-size:12px;line-height:1.5;color:#806574}",
    ".record-tabs{display:flex;gap:7px;padding:5px;background:#ead9dd;border:1px solid #dfcbd1;border-radius:14px;margin:12px 0 14px}",
    ".record-tabs button{flex:1;min-width:0;border:0;border-radius:10px;padding:11px 8px;background:transparent;color:#806574;font:600 13px Georgia,serif}",
    ".record-tabs button.active{background:#fffaf4;color:#9d476a;box-shadow:0 2px 8px #5a2e4014}",
    ".book-spread{position:relative;isolation:isolate;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:0;padding:12px;border-radius:16px 20px 20px 16px;background:linear-gradient(90deg,#5e3146,#75415a 49%,#4b2739 50%,#63364c);box-shadow:0 20px 46px #45253930}",
    ".book-spread:before{content:'';position:absolute;z-index:4;pointer-events:none;top:10px;bottom:10px;left:50%;width:20px;transform:translateX(-50%);background:linear-gradient(90deg,#42233888,#fff4 48%,#42233888);border-radius:50%}",
    ".mobile-page-nav{display:none;align-items:center;gap:8px;margin:6px 0 10px;padding:4px;background:#ead9dd;border:1px solid #dfcbd1;border-radius:12px}",
    ".mobile-page-nav button{flex:1;min-width:0;border:0;border-radius:9px;padding:10px 8px;background:transparent;color:#806574;font:600 12px Georgia,serif}",
    ".mobile-page-nav button.active{background:#fffaf4;color:#9d476a;box-shadow:0 2px 8px #5a2e4014}",
    ".book-page{position:relative;min-width:0;height:min(720px,calc(100vh - 245px));min-height:540px;overflow:auto;padding:32px clamp(16px,3vw,38px) 38px;color:#493444;background:repeating-linear-gradient(to bottom,transparent 0 31px,#dce5ed 31px 32px),#fffdf8;font-family:Kalam,'Segoe Print',cursive;scrollbar-color:#dfc0cb transparent}",
    ".book-page-left{border-radius:7px 0 0 7px;box-shadow:inset -16px 0 22px -19px #532e4480}",
    ".book-page-right{border-radius:0 12px 12px 0;padding-left:clamp(28px,4vw,50px);box-shadow:inset 16px 0 22px -19px #532e4480}",
    ".book-page:after{content:'';position:absolute;pointer-events:none;inset:0 18px 0 auto;width:1px;background:#f0d5dc66}",
    ".page-number{position:absolute;bottom:15px;left:0;right:0;text-align:center;color:#b79aa5;font:11px Georgia,serif;letter-spacing:2px}",
    ".page-title{margin:0 0 4px;font:clamp(22px,3vw,31px)/1.2 Kalam,cursive;color:#853e60}",
    ".page-subtitle{margin:0 0 18px;color:#a18490;font:12px/1.5 Georgia,serif}",
    ".book-page .record-list{display:grid;gap:12px;margin:18px 0 10px}",
    ".book-page .record-card{padding:9px 3px 14px;border:0;border-bottom:1px dashed #d9c6cc;border-radius:0;background:transparent;text-align:left}",
    ".book-page .record-card strong{font:20px Kalam,cursive;color:#6d4055}",
    ".book-page .record-card small{display:block;margin-top:3px;color:#a58c98;font:10px Georgia,serif}",
    ".book-page .record-card p{white-space:pre-wrap;overflow-wrap:anywhere;margin:8px 0 2px;color:#574252;font:16px/1.95 Kalam,cursive}",
    ".book-page .record-card .inline-sticker{display:inline-block;width:48px;height:48px;object-fit:contain;vertical-align:middle;margin:0 3px}",
    ".book-page .record-card .secondary{margin-top:8px}.book-page .action-row{margin-top:12px}",
    ".book-page .secondary{border-color:#e3cbd4;background:#fffaf5;color:#9d476a}",
    ".book-page .field{margin:10px 0 14px;text-align:left}.book-page .field>span{color:#967483;font:600 12px Georgia,serif}",
    ".book-page .field input{border:0;border-bottom:1px solid #e5ccd5;border-radius:0;background:#fffdf8;padding:9px 3px;color:#4b3443;font:17px Kalam,cursive;box-shadow:none}",
    ".book-page .field input:focus{border-color:#c56f90;box-shadow:0 1px 0 #c56f90}",
    ".book-page textarea.native-record-body{display:none!important}",
    ".letter-canvas{min-height:285px;width:100%;outline:none;white-space:pre-wrap;overflow-wrap:anywhere;padding:2px 3px 12px;background:transparent;color:#493444;font:17px/1.95 Kalam,cursive;caret-color:#c34878;cursor:text}",
    ".letter-canvas:empty:before{content:attr(data-placeholder);color:#b8a2ab;pointer-events:none}",
    ".letter-canvas img.inline-sticker{width:45px;height:45px;object-fit:contain;vertical-align:middle;margin:0 3px;user-select:none}",
    ".letter-canvas img.inline-photo{display:inline-block;max-width:150px;max-height:125px;object-fit:cover;vertical-align:middle;margin:4px;border:3px solid #fff;box-shadow:0 2px 7px #57364a25}",
    ".book-page .record-card .inline-photo{display:inline-block;max-width:180px;max-height:150px;object-fit:cover;vertical-align:middle;margin:4px;border:3px solid #fff;box-shadow:0 2px 7px #57364a25}",
    ".sticker-picker{margin:12px 0 6px;padding:9px 10px;border:1px dashed #dfc1cc;border-radius:11px;background:#fffaf5}",
    ".sticker-picker summary{cursor:pointer;color:#a14d70;font:600 12px Georgia,serif}",
    ".sticker-tray{display:flex;flex-wrap:wrap;gap:7px;margin-top:10px}",
    ".sticker-choice{width:40px;height:40px;display:grid;place-items:center;padding:3px;border:1px solid #ecd8df;border-radius:9px;background:#fff}",
    ".sticker-choice img{width:100%;height:100%;object-fit:contain}",
    ".emoji-choice{width:40px;height:40px;border:1px solid #ecd8df;border-radius:9px;background:#fff;font-size:20px}",
    ".page-write-note{margin:0 0 12px;color:#a18490;font:italic 12px Georgia,serif}",
    ".book-page .primary{border:0;font:700 14px Georgia,serif}",
    ".book-toolbar{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:10px 0 12px}",
    ".book-toolbar .book-help{flex:1;margin:0;border:1px solid #e8d8dd;border-radius:11px;background:#fffaf6;text-align:left}",
    ".book-help>summary{padding:10px 12px;cursor:pointer;color:#97617a;font:600 12px Georgia,serif}",
    ".book-help p,.book-help li{font-size:11px;line-height:1.65}",
    ".settings-screen{max-width:820px;margin:18px auto 8px;padding:clamp(18px,3vw,30px);border:1px solid #e6d4da;border-radius:18px;background:#fffaf6;box-shadow:0 14px 34px #57364a16;text-align:left}",
    ".settings-screen-head{display:flex;align-items:center;justify-content:space-between;gap:14px;margin-bottom:16px;padding-bottom:14px;border-bottom:1px solid #ead9df}",
    ".settings-screen-title{margin:0;color:#853e60;font:clamp(23px,3vw,30px) Georgia,serif}",
    ".settings-screen-subtitle{margin:5px 0 0;color:#8f7884;font:12px/1.6 Georgia,serif}",
    ".settings-screen .space-panel{margin:12px 0;border-color:#ead9df;background:#fffdf9}",
    ".settings-screen .key-note,.settings-screen .backup-guide{margin:10px 0}",
    ".settings-screen .space-panel p{color:#8f7884}",
    ".settings-screen .action-row{margin-top:12px}",
    ".book-page .photo-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.book-page .photo-card{border-color:#ead9df;background:#fffaf6}",
    "@media(max-width:760px){body.open-book .shell{width:96vw}.mobile-page-nav{display:flex}.book-spread{grid-template-columns:minmax(0,1fr);padding:8px}.book-spread:before{display:none}.book-page{display:none;height:min(72vh,640px);min-height:420px;padding:22px 16px 35px}.book-page.mobile-active{display:block;border-radius:10px;box-shadow:none}.book-page .record-card p,.letter-canvas{font-size:14px;line-height:1.85}.record-tabs button{font-size:11px;padding:10px 3px}.book-heading .space-topline strong{font-size:21px}.sticker-choice,.emoji-choice{width:34px;height:34px}}"
  ].join("\n");
  document.head.append(el("style", { textContent: css }));

  const hero = pair.querySelector(".stk");
  const topline = pair.querySelector(".space-topline");
  const pairSummary = $("pairSummary");
  const help = pair.querySelector(".help-details");
  const photoPanel = $("photoPanel");
  const refreshRow = $("refreshRecords")?.closest(".action-row");
  const keyNote = pair.querySelector(".key-note");
  const toolsPanel = pair.querySelector('[aria-labelledby="spaceToolsTitle"]');
  const deletePanel = pair.querySelector('[aria-labelledby="deleteSpaceTitle"]');
  const exportNotice = $("exportNotice");

  const heading = el("div", { className: "book-heading" });
  if (hero) heading.append(hero);
  if (topline) heading.append(topline);
  // Keep the status summary live: showActivePair updates this after revealing the book.
  if (pairSummary) heading.append(pairSummary);

  const left = el("section", { className: "book-page book-page-left", "aria-label": "Our story" });
  const leftTitle = el("h3", { className: "page-title", textContent: "Our story" });
  const leftSubtitle = el("p", { className: "page-subtitle", textContent: "The little things we want to remember." });
  left.append(leftTitle, leftSubtitle, records);
  if (refreshRow) left.append(refreshRow);
  left.append(el("div", { className: "page-number", textContent: "01" }));

  const right = el("section", { className: "book-page book-page-right", "aria-label": "Write a letter" });
  const rightTitle = el("h3", { className: "page-title", textContent: "Dear Diary" });
  const rightSubtitle = el("p", { className: "page-subtitle", textContent: "A page for the words you want to keep." });
  const pageNote = el("p", { className: "page-write-note", textContent: "Write freely. Add a little picture wherever your cursor is." });
  right.append(rightTitle, rightSubtitle, pageNote, form);
  if (photoPanel) right.append(photoPanel);
  right.append(el("div", { className: "page-number", textContent: "02" }));

  const spread = el("div", { className: "book-spread" });
  spread.append(left, right);

  // Phones show one readable page at a time; wider screens keep the full spread.
  const mobilePageNav = el("nav", { className: "mobile-page-nav", "aria-label": "Diary pages" });
  const leftPageButton = el("button", { type: "button", textContent: "Our story" });
  const rightPageButton = el("button", { type: "button", textContent: "Dear Diary" });
  mobilePageNav.append(leftPageButton, rightPageButton);
  function selectMobilePage(side) {
    const showLeft = side === "left";
    left.classList.toggle("mobile-active", showLeft);
    right.classList.toggle("mobile-active", !showLeft);
    leftPageButton.classList.toggle("active", showLeft);
    rightPageButton.classList.toggle("active", !showLeft);
    leftPageButton.setAttribute("aria-pressed", String(showLeft));
    rightPageButton.setAttribute("aria-pressed", String(!showLeft));
  }
  leftPageButton.addEventListener("click", () => selectMobilePage("left"));
  rightPageButton.addEventListener("click", () => selectMobilePage("right"));
  selectMobilePage("right");

  const bookScreen = el("div", { className: "book-screen" });
  const bookToolbar = el("div", { className: "book-toolbar" });
  const bookHelp = el("details", { className: "book-help" });
  bookHelp.append(el("summary", { textContent: "How to use your book" }));
  if (help) bookHelp.append(help);
  const settingsButton = el("button", { type: "button", className: "secondary", textContent: "Settings" });
  settingsButton.setAttribute("aria-label", "Open settings, backup and privacy");
  bookToolbar.append(bookHelp, settingsButton);

  const settingsScreen = el("section", { className: "settings-screen hidden", "aria-label": "Settings, backup and privacy" });
  const settingsHead = el("div", { className: "settings-screen-head" });
  const settingsHeadText = el("div");
  settingsHeadText.append(
    el("h3", { className: "settings-screen-title", textContent: "Settings, backup & privacy" }),
    el("p", { className: "settings-screen-subtitle", textContent: "Your keys, recovery and account controls. Your diary stays on its own pages." })
  );
  const backButton = el("button", { type: "button", className: "secondary", textContent: "← Back to diary" });
  settingsHead.append(settingsHeadText, backButton);
  const settingsContent = el("div", { className: "settings-screen-content" });
  if (keyNote) settingsContent.append(keyNote);
  if (toolsPanel) settingsContent.append(toolsPanel);
  if (deletePanel) settingsContent.append(deletePanel);
  if (exportNotice) settingsContent.append(exportNotice);
  settingsScreen.append(settingsHead, settingsContent);

  const tray = el("details", { className: "sticker-picker" });
  tray.append(el("summary", { textContent: "Add a little magic — stickers & emoji" }));
  const trayItems = el("div", { className: "sticker-tray" });
  for (const name of PICS) {
    const button = el("button", { type: "button", className: "sticker-choice", title: "Insert " + name });
    button.setAttribute("aria-label", "Insert " + name + " sticker");
    button.append(el("img", { src: "assets/stickers/" + name + ".svg", alt: "" }));
    trayItems.append(button);
    button.addEventListener("pointerdown", event => event.preventDefault());
    button.addEventListener("click", () => insertSticker(name));
  }
  for (const face of EMOJI) {
    const button = el("button", { type: "button", className: "emoji-choice", textContent: face });
    button.setAttribute("aria-label", "Insert " + face);
    trayItems.append(button);
    button.addEventListener("pointerdown", event => event.preventDefault());
    button.addEventListener("click", () => insertNode(document.createTextNode(face)));
  }
  const photoButton = el("button", { type: "button", className: "emoji-choice", textContent: "＋ Photo" });
  photoButton.style.width = "auto";
  photoButton.style.padding = "0 12px";
  photoButton.setAttribute("aria-label", "Insert an encrypted photo at the cursor");
  const photoPicker = el("input", { type: "file", accept: "image/*" });
  photoPicker.hidden = true;
  trayItems.append(photoButton);
  tray.append(trayItems, photoPicker);
  photoButton.addEventListener("pointerdown", event => event.preventDefault());
  photoButton.addEventListener("click", () => photoPicker.click());
  photoPicker.addEventListener("change", () => {
    const file = photoPicker.files?.[0];
    if (file) document.dispatchEvent(new CustomEvent("tw:upload-inline-photo", { detail: { file } }));
    photoPicker.value = "";
  });
  document.addEventListener("tw:inline-photo-uploaded", event => {
    const mediaId = event.detail?.mediaId;
    if (typeof mediaId === "string" && /^[0-9a-f-]{36}$/i.test(mediaId)) insertPhoto(mediaId);
  });

  const editor = el("div", { className: "letter-canvas" });
  editor.setAttribute("contenteditable", "true");
  editor.setAttribute("role", "textbox");
  editor.setAttribute("aria-multiline", "true");
  editor.setAttribute("aria-label", "Write your diary page or private letter");
  editor.setAttribute("spellcheck", "true");
  editor.dataset.placeholder = "Start writing here…";
  const bodyLabel = bodyField.querySelector("span");
  const editorField = el("div", { className: bodyField.className });
  bodyField.replaceWith(editorField);
  editorField.append(bodyLabel, bodyInput, editor, tray);
  bodyField = editorField;
  bodyInput.classList.add("native-record-body");
  bodyInput.required = false;

  let savedRange = null;
  function serializeEditor() {
    let value = "";
    function visit(node) {
      if (node.nodeType === Node.TEXT_NODE) {
        value += node.nodeValue || "";
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      if (node.tagName === "IMG" && node.dataset.sticker && PICS.includes(node.dataset.sticker)) {
        value += "[[sticker:" + node.dataset.sticker + "]]";
        return;
      }
      if (node.tagName === "IMG" && node.dataset.photoId && /^[0-9a-f-]{36}$/i.test(node.dataset.photoId)) {
        value += "[[photo:" + node.dataset.photoId + "]]";
        return;
      }
      if (node.tagName === "BR") {
        value += "\n";
        return;
      }
      const block = node !== editor && (node.tagName === "DIV" || node.tagName === "P");
      if (block && value && !value.endsWith("\n")) value += "\n";
      for (const child of node.childNodes) visit(child);
      if (block && node.nextSibling && !value.endsWith("\n")) value += "\n";
    }
    visit(editor);
    return value.replace(/\u00a0/g, " ").replace(/\n{3,}/g, "\n\n").trimEnd();
  }

  function syncEditor() {
    bodyInput.value = serializeEditor();
  }

  function rememberCaret() {
    const selection = window.getSelection();
    if (selection?.rangeCount) {
      const range = selection.getRangeAt(0);
      if (editor.contains(range.commonAncestorContainer)) savedRange = range.cloneRange();
    }
  }

  function insertNode(node) {
    editor.focus();
    const selection = window.getSelection();
    const range = savedRange && editor.contains(savedRange.commonAncestorContainer)
      ? savedRange.cloneRange()
      : selection?.rangeCount && editor.contains(selection.getRangeAt(0).commonAncestorContainer)
        ? selection.getRangeAt(0).cloneRange()
        : null;
    if (!range) {
      editor.append(node);
      savedRange = null;
    } else {
      range.deleteContents();
      range.insertNode(node);
      range.setStartAfter(node);
      range.collapse(true);
      selection.removeAllRanges();
      selection.addRange(range);
      savedRange = range.cloneRange();
    }
    syncEditor();
  }

  function insertSticker(name) {
    if (!PICS.includes(name)) return;
    const sticker = el("img", { src: "assets/stickers/" + name + ".svg", alt: name + " sticker", className: "inline-sticker" });
    sticker.dataset.sticker = name;
    sticker.setAttribute("contenteditable", "false");
    sticker.draggable = false;
    insertNode(sticker);
  }

  function insertPhoto(mediaId) {
    if (!/^[0-9a-f-]{36}$/i.test(mediaId)) return;
    const photo = el("img", { alt: "Private photo", className: "inline-photo" });
    photo.dataset.photoId = mediaId;
    photo.setAttribute("contenteditable", "false");
    photo.draggable = false;
    insertNode(photo);
    document.dispatchEvent(new CustomEvent("tw:load-inline-photo", { detail: { image: photo, mediaId } }));
  }

  editor.addEventListener("input", syncEditor);
  editor.addEventListener("keyup", rememberCaret);
  editor.addEventListener("pointerup", rememberCaret);
  editor.addEventListener("focus", rememberCaret);
  editor.addEventListener("blur", rememberCaret);
  editor.addEventListener("paste", event => {
    event.preventDefault();
    const plain = event.clipboardData?.getData("text/plain") || "";
    if (plain) insertNode(document.createTextNode(plain));
  });
  form.addEventListener("submit", syncEditor, true);
  form.addEventListener("reset", () => {
    queueMicrotask(() => {
      editor.replaceChildren();
      savedRange = null;
      syncEditor();
    });
  });

  function decorateRecords() {
    for (const card of records.querySelectorAll(".record-card")) {
      const paragraph = card.querySelector("p");
      if (!paragraph || paragraph.dataset.bookDecorated) continue;
      paragraph.dataset.bookDecorated = "1";
      const raw = paragraph.textContent || "";
      const legacy = /^::st\|([^|]+)\|(pl|pr)\|\d{1,3}\|\d{1,5}$/.exec(raw);
      if (legacy) {
        if (PICS.includes(legacy[1])) {
          const image = el("img", { src: "assets/stickers/" + legacy[1] + ".svg", alt: legacy[1] + " sticker", className: "inline-sticker" });
          paragraph.replaceChildren(image);
        } else if (EMOJI.includes(legacy[1])) {
          paragraph.textContent = legacy[1];
          paragraph.style.fontSize = "30px";
        }
        continue;
      }
      const token = /\[\[(?:sticker:(duo|together|waiting|inbox|oops)|photo:([0-9a-f-]{36}))\]\]/g;
      const fragment = document.createDocumentFragment();
      let start = 0, match;
      while ((match = token.exec(raw))) {
        if (match.index > start) fragment.append(document.createTextNode(raw.slice(start, match.index)));
        if (match[1]) {
          fragment.append(el("img", { src: "assets/stickers/" + match[1] + ".svg", alt: match[1] + " sticker", className: "inline-sticker" }));
        } else {
          const image = el("img", { alt: "Private photo", className: "inline-photo" });
          image.dataset.photoId = match[2];
          fragment.append(image);
          document.dispatchEvent(new CustomEvent("tw:load-inline-photo", { detail: { image, mediaId: match[2] } }));
        }
        start = match.index + match[0].length;
      }
      if (start < raw.length) fragment.append(document.createTextNode(raw.slice(start)));
      if (fragment.childNodes.length) paragraph.replaceChildren(fragment);
    }
  }
  new MutationObserver(decorateRecords).observe(records, { childList: true, subtree: true });
  decorateRecords();

  function updatePageLabels() {
    const active = tabs.querySelector(".active")?.id;
    if (active === "chatTab") {
      left.setAttribute("aria-label", "Letters we have shared");
      right.setAttribute("aria-label", "Write a private letter");
      leftTitle.textContent = "Our letters";
      leftSubtitle.textContent = "Words sent from one heart to another.";
      rightTitle.textContent = "A letter for you";
      rightSubtitle.textContent = "Write something only the two of you can read.";
      pageNote.textContent = "Your words stay encrypted when they leave this device.";
      if (bodyLabel) bodyLabel.textContent = "Your letter";
      editor.dataset.placeholder = "Dear you…";
      $("diaryTab").textContent = "Dear Diary";
      $("chatTab").textContent = "Letters";
      leftPageButton.textContent = "Our letters";
      rightPageButton.textContent = "A letter for you";
    } else if (active === "photosTab") {
      leftTitle.textContent = "Photo memories";
      leftSubtitle.textContent = "A few moments worth keeping close.";
      rightTitle.textContent = "Our little gallery";
      rightSubtitle.textContent = "Add a photograph to your shared story.";
      pageNote.textContent = "Photos are encrypted on this device before upload.";
      leftPageButton.textContent = "Photo memories";
      rightPageButton.textContent = "Our little gallery";
    } else {
      left.setAttribute("aria-label", "Our story");
      right.setAttribute("aria-label", "Write a diary page");
      leftTitle.textContent = "Our story";
      leftSubtitle.textContent = "The little things we want to remember.";
      rightTitle.textContent = "Dear Diary";
      rightSubtitle.textContent = "A page for the words you want to keep.";
      pageNote.textContent = "Write freely. Add a little picture wherever your cursor is.";
      if (bodyLabel) bodyLabel.textContent = "Your words";
      editor.dataset.placeholder = "Start writing here…";
      $("diaryTab").textContent = "Dear Diary";
      $("chatTab").textContent = "Letters";
      leftPageButton.textContent = "Our story";
      rightPageButton.textContent = "Dear Diary";
    }
  }
  tabs.addEventListener("click", () => setTimeout(updatePageLabels, 0));
  updatePageLabels();

  bookScreen.append(bookToolbar, tabs, mobilePageNav, spread);
  document.addEventListener("tw:open-settings", () => settingsButton.click());
  settingsButton.addEventListener("click", () => {
    bookScreen.classList.add("hidden");
    settingsScreen.classList.remove("hidden");
  });
  backButton.addEventListener("click", () => {
    settingsScreen.classList.add("hidden");
    bookScreen.classList.remove("hidden");
  });

  pair.replaceChildren(heading, bookScreen, settingsScreen);

  // The diary book, not the account settings, is the default signed-in screen.
  function syncOpenState() {
    const signedInDiary = $("diary")?.classList.contains("show");
    document.body.classList.toggle("open-book", Boolean(signedInDiary && !pair.classList.contains("hidden")));
  }
  new MutationObserver(syncOpenState).observe(pair, { attributes: true, attributeFilter: ["class"] });
  new MutationObserver(syncOpenState).observe($("diary"), { attributes: true, attributeFilter: ["class"] });
  syncOpenState();
})();