// Dear Diary: a compact two-page letter book.
import { ENTRY_STYLE_OPTIONS, encodeEntryDocument, decodeEntryDocument } from "./diary-entry.js";
// The original encrypted form, API and key handling remain the source of truth.
(() => {
  const $ = id => document.getElementById(id);
  const STICKER_ITEMS = [
    { name: "us-miss", label: "Miss you" },
    { name: "us-love", label: "Love you" },
    { name: "us-hug", label: "Big hug" },
    { name: "us-sorry", label: "Sorry" },
    { name: "us-night", label: "Good night" },
    { name: "us-morning", label: "Good morning" },
    { name: "us-proud", label: "Proud of you" },
    { name: "us-kiss", label: "Kissie" },
    { name: "duo", label: "Our little duo" },
    { name: "together", label: "Together" },
    { name: "waiting", label: "Waiting for you" },
    { name: "inbox", label: "Love note" },
    { name: "oops", label: "Oops!" },
    { name: "bear-bunny-hug", label: "Bear & bunny hug" },
    { name: "bear-bunny-kiss", label: "A little kiss" },
    { name: "bear-bunny-heart", label: "Heart for us" },
    { name: "tea-date", label: "Tea date" },
    { name: "sleepy-duo", label: "Sleepy together" },
    { name: "love-letter", label: "A love letter" },
    { name: "flower-bouquet", label: "Flowers for you" },
    { name: "strawberry-pair", label: "Sweet pair" },
    { name: "sparkle-heart", label: "Sparkly heart" }
  ];
  const ANIMATED_ITEMS = [
    { name: "noto-smiling-hearts", label: "Smiling face with hearts", emoji: "🥰" },
    { name: "noto-kiss", label: "Face blowing a kiss", emoji: "😘" },
    { name: "noto-heart-eyes", label: "Heart eyes", emoji: "😍" },
    { name: "noto-party", label: "Party face", emoji: "🥳" },
    { name: "noto-joy", label: "Face with tears of joy", emoji: "😂" },
    { name: "noto-sobbing", label: "Loudly crying face", emoji: "😭" },
    { name: "noto-mind-blown", label: "Mind blown", emoji: "🤯" },
    { name: "noto-thumbs-up", label: "Thumbs up", emoji: "👍" },
    { name: "noto-party-popper", label: "Party popper", emoji: "🎉" }
  ];
  const PICS = [...STICKER_ITEMS, ...ANIMATED_ITEMS].map(item => item.name);
  const allowedPhotoWidths = new Set([96, 150, 220, 300]);
  const EMOJI_CATEGORIES = [
    { name: "Love & Kisses", emojis: ["💗","💖","💘","💝","💕","💞","💓","❤️","🩷","🤍","🩵","💜","🧡","💛","💚","💙","🖤","💟","❤️‍🔥","💋","😘","🥰","😍","😚","🫶","💌","🫂"] },
    { name: "Faces & Feelings", emojis: ["😀","😁","😅","🤣","😂","😊","😇","🙂","😉","😌","😋","😜","🤪","🤭","🤫","🤔","😏","🙄","🥹","🥺","🥲","😔","😢","😭","😤","😠","🤒","🥵","🥶","😱","😳","🤩","😎","🤓","🫠","😴","🤗","🙈","👀","👍","👏","🙏"] },
    { name: "Flowers & Nature", emojis: ["🌸","🌷","🌹","🌻","🌼","🪷","🪻","🌺","💐","🍀","🌿","🪴","🌱","🌳","🌲","🍁","🍂","🦋","🫧","🌈","☀️","🌤️","🌅","🌙","⭐","🌟","✨","💫","🌊","🔥","☁️","⚡","🪐"] },
    { name: "Cute Animals", emojis: ["🧸","🐻","🐰","🐱","🐼","🐶","🐭","🐹","🦊","🐨","🐯","🦁","🐮","🐷","🐸","🐵","🐧","🐤","🐣","🦄","🐝","🐢","🐙","🐬","🦌"] },
    { name: "Celebrations & Christmas", emojis: ["🎉","🎊","🎈","🎁","🥳","🎂","🧁","🎀","🎄","🎅","🤶","🧑‍🎄","❄️","☃️","⛄","🛷","🔔","🕯️","🪅","🎇","🎆","🏆","🥇","💍"] },
    { name: "Food & Dates", emojis: ["🍓","🍒","🍑","🍎","🍉","🍇","🍍","🍰","🧋","☕","🥐","🥞","🍕","🍔","🍟","🍜","🍫","🍭","🍦","🍩","🍪","🍵"] },
    { name: "Travel & Adventures", emojis: ["✈️","🚗","🚲","🚆","🚀","🏠","🏡","🏖️","🏝️","⛰️","🏕️","🌍","🌎","🗺️","🧭","📍","🧳","🎡"] },
    { name: "Music & Hobbies", emojis: ["🎵","🎶","🎧","🎤","🎸","🎹","🥁","🎮","🎬","📚","🎨","📷","⚽","🏀","🧩","✏️"] },
    { name: "Little Symbols", emojis: ["🪄","💯","🤝","👑","💎","🔑","🗝️","💭","📝","📅","🛸"] }
  ];
  const EMOJI = [...new Set(EMOJI_CATEGORIES.flatMap(category => category.emojis))];
  const el = (tag, props) => Object.assign(document.createElement(tag), props);
  const findSticker = name => [...STICKER_ITEMS, ...ANIMATED_ITEMS].find(item => item.name === name);
  const stickerSource = name => findSticker(name)?.src || "assets/stickers/" + name + ".svg";
  function createStickerImage(name, className = "", alt = "") {
    const old = findSticker(name);
    // Old GIF entries now show as plain emoji; nothing loads from outside.
    if (old?.emoji) return el("span", { className: "placed-emoji", textContent: old.emoji });
    const image = el("img", { src: stickerSource(name), alt, draggable: false });
    if (className) image.className = className;
    image.loading = "lazy";
    image.decoding = "async";
    return image;
  }

  const pair = $("activePair");
  const records = $("records");
  const form = $("recordForm");
  let bodyField = $("recordBody")?.closest(".field");
  const bodyInput = $("recordBody");
  const tabs = pair?.querySelector(".record-tabs");
  const chatTabButton = $("chatTab");
  if (!pair || !records || !form || !bodyField || !bodyInput || !tabs || pair.dataset.bookReady) return;
  if (chatTabButton) {
    chatTabButton.hidden = true;
    chatTabButton.setAttribute("aria-hidden", "true");
    chatTabButton.tabIndex = -1;
  }
  pair.dataset.bookReady = "true";

  const css = [
    "body.open-book{background:radial-gradient(ellipse at 50% 0%,#fffaf4 0,#f4e8e4 68%,#eadbd8 100%)}",
    "body.open-book .intro{display:none}body.open-book main{display:block;padding:8px 0 30px}",
    "body.open-book .card{width:100%;max-width:none;margin:0;padding:0;background:transparent;border:0;box-shadow:none;backdrop-filter:none}",
    "body.open-book .shell{width:min(1160px,96vw)}body.open-book .welcome{text-align:left}",
    "body.open-book #userProfile{position:relative;justify-content:flex-start;margin:4px 0 16px clamp(14px,2.5vw,30px);max-width:min(440px,calc(100% - 20px));padding:11px 22px 11px 12px;transform:translateX(5px) rotate(-1.2deg);transform-origin:left center;border:1px solid #eed6de;border-radius:8px 18px 8px 10px;background:linear-gradient(110deg,#fff8fa,#fffdf9);box-shadow:0 7px 15px #8c496018;clip-path:polygon(0 0,calc(100% - 18px) 0,100% 18px,100% 100%,0 100%)}",
    "body.open-book #userProfile .profile-label{font:700 11px/1.2 Kalam,cursive;letter-spacing:1.1px;color:#a56c83}",
    "body.open-book #userProfile #userEmail{font:15px/1.3 Kalam,cursive;color:#765566;overflow-wrap:anywhere}",
    "body.open-book #hello{text-align:left;font:clamp(30px,4.2vw,40px)/1.12 Kalam,cursive;color:#853e60;margin:0 0 4px clamp(16px,2.5vw,28px);max-width:calc(100% - clamp(16px,2.5vw,28px));padding-right:12px;overflow-wrap:anywhere;letter-spacing:.1px}",
    "body.open-book .welcome>.sub{text-align:left;margin:0 0 14px clamp(16px,2.5vw,28px);max-width:calc(100% - clamp(16px,2.5vw,28px));padding-right:12px;overflow-wrap:anywhere;font:16px/1.55 Kalam,cursive;color:#896d7b}",
    "body.open-book .welcome .space-state{font:15px/1.5 Kalam,cursive;color:#a14d70;margin-left:clamp(16px,2.5vw,28px);margin-right:12px;padding:0 8px;max-width:calc(100% - clamp(16px,2.5vw,28px) - 12px);overflow-wrap:anywhere}",
    "body.open-book .welcome>.stk{display:none}",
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
    ".letter-canvas{position:relative;min-height:360px;width:100%;outline:none;white-space:pre-wrap;overflow-wrap:anywhere;padding:2px 3px 12px;background:transparent;color:#493444;font:17px/1.95 Kalam,cursive;caret-color:#c34878;cursor:text}",
    ".placed-object{position:absolute;z-index:3;display:grid;place-items:center;box-sizing:border-box;touch-action:none;user-select:none;-webkit-user-select:none;cursor:grab;line-height:1;transform:translateZ(0)}",
    ".placed-object:active,.placed-object.is-selected{cursor:grabbing;outline:1px dashed #cf7b9b;outline-offset:3px;border-radius:8px}",
    ".placed-object>img{display:block;width:100%;height:100%;object-fit:contain;pointer-events:none}",
    ".placed-emoji{display:grid;place-items:center;width:100%;height:100%;font-family:system-ui,sans-serif;line-height:1;pointer-events:none}",
    ".object-resize-handle{position:absolute;right:-12px;bottom:-12px;width:28px;height:28px;display:grid;place-items:center;border:1px solid #fff;border-radius:50%;background:#ca7193;color:#fff;font:700 10px/1 system-ui;cursor:nwse-resize;box-shadow:0 1px 4px #55304455}",
    ".object-delete-handle{position:absolute;top:-12px;right:-12px;z-index:5;width:28px;height:28px;min-width:28px;min-height:28px;display:grid;place-items:center;padding:0;border:2px solid #fff;border-radius:50%;background:#a94870;color:#fff;font:700 19px/1 system-ui;cursor:pointer;touch-action:manipulation;box-shadow:0 2px 6px #55304455}",
    ".deletable-inline-photo{position:relative;display:inline-block;vertical-align:middle;margin:4px 9px 8px 3px;line-height:0}",
    ".deletable-inline-photo .inline-photo{display:block;margin:0}",
    ".deletable-inline-photo .object-delete-handle{top:-10px;right:-10px}",
    ".saved-placement{pointer-events:none;cursor:default}.saved-placement .object-resize-handle{display:none}",
    ".sticker-tray{display:grid;grid-template-columns:repeat(auto-fill,minmax(40px,1fr));gap:7px;margin-top:10px}",
    ".sticker-category{grid-column:1/-1;flex:0 0 100%;width:100%;margin:7px 0 0;color:#987181;font:600 11px Georgia,serif}",
    ".emoji-category-tabs{display:flex;flex:0 0 100%;width:100%;gap:6px;overflow-x:auto;flex-wrap:nowrap;padding:4px 0 7px;scrollbar-width:thin}",
    ".emoji-category-tab{flex:0 0 auto;min-height:34px;padding:7px 10px;border:1px solid #ead3dc;border-radius:999px;background:#fffaf7;color:#927181;font:11px Georgia,serif;white-space:nowrap;cursor:pointer}",
    ".emoji-category-tab.active,.emoji-category-tab[aria-pressed='true']{border-color:#d89ab0;background:#fcebf1;color:#914b69;box-shadow:0 2px 7px #a04d6f16}",
    ".emoji-choices{display:flex;flex:0 0 100%;flex-wrap:wrap;gap:7px;width:100%}",
    ".sticker-choice,.emoji-choice{width:100%;height:43px;display:grid;place-items:center;padding:4px;border:1px solid #ecd8df;border-radius:10px;background:#fff;cursor:pointer}",
    ".sticker-choice img{width:100%;height:100%;object-fit:contain}.emoji-choice{font-size:22px}",
    ".sticker-choice.animated-sticker-choice img{object-fit:contain}",
    ".sticker-credit{grid-column:1/-1;margin:2px 0 4px;color:#9a7b89;font:10px/1.5 Georgia,serif}",
    ".privacy-panel{padding:16px;border:1px solid #ead1db;border-radius:14px;background:#fff8fa;margin:12px 0}",
    ".privacy-panel h4{margin:0 0 7px;color:#853e60;font:18px Georgia,serif}",
    ".privacy-panel p{font-size:12px;line-height:1.65;color:#806574}",
    ".privacy-pin-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;align-items:end}",
    ".privacy-pin-form .field{margin:5px 0}.privacy-pin-form .secondary{align-self:end;min-height:42px}",
    ".privacy-status{min-height:18px;margin:8px 0 0;color:#a14d70;font-size:11px}",
    ".privacy-lock-screen{max-width:460px;margin:clamp(48px,12vh,120px) auto;padding:30px 24px;text-align:center;border:1px solid #e6ccd6;border-radius:20px;background:linear-gradient(150deg,#fffdf9,#fff4f7);box-shadow:0 20px 55px #57364a22}",
    ".privacy-lock-mark{font-size:42px}.privacy-lock-screen h3{margin:8px 0;color:#853e60;font:27px Georgia,serif}",
    ".privacy-lock-screen p{color:#8d7180;font-size:12px;line-height:1.7}",
    ".privacy-lock-screen input{width:100%;margin:12px 0 8px;padding:14px;border:1px solid #e3cbd4;border-radius:12px;background:#fff;text-align:center;letter-spacing:8px;font-size:22px}",
    ".privacy-lock-screen .primary{margin-top:5px}.privacy-lock-error{min-height:20px;color:#b34f72;font-size:12px}",
    "@media(max-width:540px){.privacy-pin-form{grid-template-columns:1fr}.privacy-lock-screen{margin:50px 10px;padding:24px 18px}.sticker-choice,.emoji-choice{height:38px}}",
    ".letter-canvas:empty:before{content:attr(data-placeholder);color:#b8a2ab;pointer-events:none}",
    ".letter-canvas img.inline-sticker{width:45px;height:45px;object-fit:contain;vertical-align:middle;margin:0 3px;user-select:none}",
    ".letter-canvas img.inline-photo{display:inline-block;max-width:min(220px,100%);max-height:none;height:auto;object-fit:contain;vertical-align:middle;margin:4px;border:3px solid #fff;border-radius:10px;box-shadow:0 2px 7px #57364a25}",
    ".book-page .record-card .inline-photo{display:inline-block;max-width:min(220px,100%);max-height:none;height:auto;object-fit:contain;vertical-align:middle;margin:4px;border:3px solid #fff;border-radius:10px;box-shadow:0 2px 7px #57364a25}",
    ".sticker-picker{margin:12px 0 6px;padding:9px 10px;border:1px dashed #dfc1cc;border-radius:11px;background:#fffaf5}",
    ".sticker-picker summary{cursor:pointer;color:#a14d70;font:600 12px Georgia,serif}",
    ".sticker-tray{display:flex;flex-wrap:wrap;gap:7px;margin-top:10px}",
    ".sticker-choice{width:40px;height:40px;display:grid;place-items:center;padding:3px;border:1px solid #ecd8df;border-radius:9px;background:#fff}",
    ".sticker-choice img{width:100%;height:100%;object-fit:contain}",
    ".emoji-choice{width:40px;height:40px;border:1px solid #ecd8df;border-radius:9px;background:#fff;font-size:20px}",
    ".page-write-note{margin:0 0 12px;color:#a18490;font:italic 12px Georgia,serif}",
    ".book-page .primary{border:0;font:700 14px Georgia,serif}",
    ".book-toolbar{display:flex;align-items:center;justify-content:flex-end;gap:10px;margin:10px 0 12px}",
    ".book-toolbar .book-help{order:2;flex:0 1 auto;width:max-content;max-width:100%;margin:0;border:1px solid #e8d8dd;border-radius:11px;background:#fffaf6;text-align:left}",
    ".book-help>summary{display:block;padding:10px 12px;white-space:nowrap;cursor:pointer;color:#97617a;font:600 12px Georgia,serif}",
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
    "@media(max-width:760px){body.open-book .shell{width:96vw}.mobile-page-nav{display:flex}.book-spread{grid-template-columns:minmax(0,1fr);padding:8px}.book-spread:before{display:none}.book-page{display:none;height:min(72vh,640px);min-height:420px;padding:22px 16px 35px}.book-page.mobile-active{display:block;border-radius:10px;box-shadow:none}.book-page .record-card p,.letter-canvas{font-size:14px;line-height:1.85}.record-tabs button{font-size:11px;padding:10px 3px}.book-heading .space-topline strong{font-size:21px}.sticker-choice,.emoji-choice{width:34px;height:34px}}",
    ".record-page-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;margin:0 0 10px}",
    ".record-page-head-copy{flex:1;min-width:0}",
    ".record-page-head .page-title{margin-bottom:2px}",
    ".record-page-head .page-subtitle{margin:0}",
    ".book-page #refreshRecords,.record-card-actions button,.record-pager button{display:inline-grid;place-items:center;width:34px;height:34px;min-width:34px;min-height:34px;padding:0;border:1px solid #e8cbd6;border-radius:50%;background:#fff8fa;color:#a14d70;font:20px/1 Georgia,serif;box-shadow:0 2px 6px #75415a12}",
    ".book-page #refreshRecords{flex:0 0 34px;margin:2px 0 0}",
    ".book-page .record-search-row{margin:0 0 9px}",
    ".book-page #recordSearch{width:100%;box-sizing:border-box;padding:8px 11px;border:1px solid #ead6de;border-radius:10px;background:#fffdf9;color:#65475a;font:14px Kalam,cursive;outline:none}",
    ".book-page #recordSearch::placeholder{color:#b79eaa}",
    ".book-page .record-list{display:flex;flex-direction:column;gap:4px;height:clamp(280px,calc(100vh - 510px),440px);min-height:250px;overflow-y:auto;margin:8px 0 6px;padding-right:4px}",
    ".book-page .record-list.measuring-cards .record-card{display:block!important}",
    ".book-page .record-card{display:none;box-sizing:border-box;height:auto;min-height:0;flex:0 0 auto;overflow:visible;padding:6px 3px 8px;border:0;border-bottom:1px dashed #d9c6cc;border-radius:0;background:transparent;text-align:left}",
    ".book-page .record-card.current-page{display:block}.book-page .record-card.empty-record.current-page{display:flex}",
    ".book-page .record-card-top{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;padding-bottom:8px;border-bottom:1px dashed #e4d2d8}",
    ".book-page .record-card-heading{flex:1;min-width:0}",
    ".book-page .record-card strong{display:block;font:18px/1.2 Kalam,cursive;color:#6d4055;overflow-wrap:anywhere}",
    ".book-page .record-card small{display:block;margin-top:3px;color:#a58c98;font:9px Georgia,serif}",
    ".book-page .record-card-actions{display:flex;align-items:center;gap:6px;flex:0 0 auto}",
    ".book-page .record-card-actions button{width:30px;height:30px;min-width:30px;min-height:30px;font-size:16px;cursor:pointer}",
    ".book-page .record-card-actions button:hover,.book-page #refreshRecords:hover,.record-pager button:not(:disabled):hover{background:#fcebf1;border-color:#d9a9bc}",
    ".book-page .record-card p{flex:none;white-space:pre-wrap;overflow-wrap:anywhere;margin:8px 0 2px;padding-left:10px;border-left:2px solid #edc3d1;color:#574252;font:13px/1.6 Kalam,cursive}",
    ".book-page .record-card{transition:background .18s ease,border-color .18s ease}",
    ".book-page .record-card:hover{background:#fffaf66b}",
    ".book-page .record-author-line{display:flex;align-items:center;gap:7px;flex-wrap:wrap;margin-top:6px}",
    ".book-page .record-author-avatar{display:grid;place-items:center;flex:0 0 24px;width:24px;height:24px;border:1px solid #efcfda;border-radius:50%;background:linear-gradient(145deg,#f8dce5,#fff6f8);color:#98536f;font:700 9px/1 Georgia,serif;box-shadow:0 2px 5px #8c496015}",
    ".book-page .record-author-meta{display:inline-flex;align-items:baseline;gap:4px;min-width:0}",
    ".book-page .record-author-prefix{color:#aa8b98;font:10px Georgia,serif}",
    ".book-page .record-author-name{color:#894966;font:700 11px Georgia,serif;overflow-wrap:anywhere}",
    ".book-page .record-date{margin-left:auto;max-width:100%;padding:4px 7px;border:1px solid #f1dce4;border-radius:999px;background:#fff3f6;color:#a37989;font:9px Georgia,serif;white-space:nowrap}",
    ".book-page .record-card-actions button:focus-visible,.writing-prompt-chip:focus-visible{outline:2px solid #cc7b9a;outline-offset:2px}",
    ".writing-prompt-block{display:grid;gap:7px;margin:0 0 12px}",
    ".writing-prompt-label{color:#9f8290;font:12px Georgia,serif}",
    ".writing-prompt-options{display:flex;flex-wrap:wrap;gap:6px}",
    ".writing-prompt-chip{border:1px solid #ecd4dd;border-radius:999px;padding:7px 10px;background:#fff8fa;color:#995775;font:11px Kalam,cursive;cursor:pointer;transition:background .18s ease,border-color .18s ease,transform .18s ease}",
    ".writing-prompt-chip:hover{background:#fcebf1;border-color:#d9a9bc;transform:translateY(-1px)}",
    ".pin-setup-guide{margin:12px 0;padding:14px;border:1px solid #efd4de;border-radius:14px;background:linear-gradient(135deg,#fff4f7,#fffdf9);color:#765d6b;font-size:12px;line-height:1.65}",
    ".pin-setup-guide>strong{display:block;margin-bottom:7px;color:#864761;font:19px Kalam,cursive}",
    ".pin-setup-steps{display:grid;gap:6px;margin:8px 0;padding-left:20px}",
    ".pin-setup-guide p{margin:8px 0 0;color:#927989;font-size:11px;line-height:1.6}",
    ".privacy-pin-form .primary{width:100%}",
    ".book-page .record-card.empty-record.current-page{display:flex;align-items:center;justify-content:center;text-align:center;color:#a18490;font:16px/1.7 Kalam,cursive}",
    ".record-pager{display:flex;align-items:center;justify-content:center;gap:14px;margin:7px auto 0}",
    ".record-pager[hidden]{display:none!important}",
    ".record-pager button{font-size:21px;cursor:pointer}",
    ".record-pager button:disabled{opacity:.35;cursor:default;box-shadow:none}",
    ".record-pager-label{min-width:78px;text-align:center;color:#a18490;font:11px Georgia,serif;letter-spacing:.5px}",
    ".book-page .record-form-actions{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:nowrap;margin:10px 0}",
    ".book-page .record-form-actions #saveRecord{flex:1 1 auto;min-width:0;width:auto;min-height:48px;padding:12px 10px;margin:0}",
    ".book-page .record-form-actions #hideMessages{flex:0 0 auto;width:auto;height:48px;min-width:94px;min-height:48px;padding:0 13px;border:0;border-radius:13px;display:inline-flex;align-items:center;justify-content:center;font-size:14px;font-weight:800;line-height:1;white-space:nowrap;background:linear-gradient(120deg,#e99ab2,#cf6d91);color:white;box-shadow:0 7px 16px #d77d9b36}.book-page .record-form-actions #hideMessages:focus-visible{outline:3px solid #bd6285;outline-offset:3px}.book-page .record-form-actions #cancelEditRecord{flex:0 0 42px;width:42px;height:42px;min-width:42px;min-height:42px;padding:0;border-radius:50%;display:inline-grid;place-items:center;font-size:16px;line-height:1}",
    ".book-page .record-form-actions #cancelEditRecord[hidden]{display:none!important}",
    ".mobile-page-nav{justify-content:center;gap:12px;padding:4px 10px}",
    ".mobile-page-nav button{flex:0 0 42px;width:42px;height:38px;padding:0;border:1px solid #e4cbd5;border-radius:50%;background:#fff9f5;color:#9d476a;font:25px/1 Georgia,serif}",
    ".mobile-page-nav button.active{background:#fff0f5;box-shadow:0 2px 8px #5a2e4014}",
    ".mobile-page-nav .mobile-page-label{min-width:74px;text-align:center;color:#8e687b;font:11px Georgia,serif}",
    ".mobile-page-nav #hideMessages{flex:0 0 auto;width:auto;min-width:88px;min-height:38px;height:38px;padding:0 9px;border:0;border-radius:10px;background:linear-gradient(120deg,#e99ab2,#cf6d91);color:#fff;font:700 11px/1 Georgia,serif;white-space:nowrap;box-shadow:0 4px 10px #d77d9b36}",
    "@media(max-width:760px){.book-page .record-list{height:clamp(250px,calc(72vh - 190px),430px);min-height:250px}.book-page .record-card p{font-size:13px;line-height:1.5}.book-page .record-pager{margin-top:6px}.book-page-right .record-form-actions{position:sticky;bottom:0;z-index:6;background:linear-gradient(180deg,#fffdf8e8,#fffdf8 30%);padding:9px 0 max(9px,env(safe-area-inset-bottom));margin:8px 0 0;border-top:1px solid #ead9df}.book-toolbar .book-help{max-width:calc(100vw - 145px)}}",
    /* One clear writing flow: write first, read previous memories below. */,
    ".book-spread{display:flex;flex-direction:column;gap:12px;padding:0;background:transparent;box-shadow:none;border-radius:0}",
    ".book-toolbar{display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap}",
    ".book-toolbar #hideMessages{min-height:40px;padding:0 13px;border:0;border-radius:11px;background:linear-gradient(120deg,#e99ab2,#cf6d91);color:white;font-weight:700;box-shadow:0 4px 12px #d77d9b36}",
    ".book-spread:before{display:none}",
    ".book-page{height:auto;min-height:0;max-height:none;overflow:visible;padding:24px clamp(16px,3vw,28px) 30px}",
    ".book-page-right{order:0;border-radius:16px;box-shadow:0 9px 28px #65415318;padding-left:clamp(16px,3vw,28px)}",
    ".book-page-left{order:1;border-radius:16px;box-shadow:0 9px 28px #65415312}",
    ".mobile-page-nav{display:none!important}",
    "#chatTab{display:none!important}",
    ".book-page-right .page-title{font-size:30px}",
    ".book-page-right .page-subtitle{font:15px/1.55 Kalam,cursive;color:#896d7b}",
    ".book-page-right .page-write-note{padding:9px 12px;border-radius:10px;background:#fff3f6;color:#94677a;font:13px/1.55 Kalam,cursive}",
    ".book-page-right .letter-canvas{min-height:210px;padding:14px 13px;border:1px solid #e9d5dd;border-radius:12px;background:#fffefb;font:16px/1.8 Kalam,cursive;outline:none}",
    ".book-page-right .letter-canvas:focus{border-color:#d99bb2;box-shadow:0 0 0 3px #e88ca91c}",
    ".book-page-right .letter-canvas:empty:before{color:#b69aa6;content:attr(data-placeholder);pointer-events:none}",
    ".book-page-right .field>span{font-size:13px}",
    ".book-page-right .record-form-actions{display:flex;gap:8px;flex-wrap:wrap}",
    "@media(max-width:760px){.book-page{display:block;min-height:0;height:auto;overflow:visible}.book-page .record-list{height:auto;max-height:440px;min-height:120px}.book-page-right .record-form-actions{position:static}}",
    /* Compact reading rhythm: fit more short notes without shrinking their text. */
    ".book-page .record-list{gap:2px;margin-top:6px}",
    ".book-page .record-card{padding:3px 3px 4px}",
    ".book-page .record-card-top{padding-bottom:4px}",
    ".book-page .record-card strong{font-size:16px;line-height:1.15}",
    ".book-page .record-card small{margin-top:0}",
    ".book-page .record-author-line{gap:5px;margin-top:3px}",
    ".book-page .record-author-avatar{flex-basis:19px;width:19px;height:19px;font-size:8px}",
    ".book-page .record-author-prefix{font-size:9px}",
    ".book-page .record-author-name{font-size:10px}",
    ".book-page .record-date{padding:2px 6px;font-size:8px}",
    ".book-page .record-card-actions{gap:4px}",
    ".book-page .record-card-actions button{width:24px;height:24px;min-width:24px;min-height:24px;font-size:15px}",
    ".book-page .record-card p{margin:4px 0 0;padding-left:7px;font-size:13px;line-height:1.38}",
    "@media(max-width:760px){.book-page .record-card p{font-size:13px;line-height:1.38}}",
    ".writing-prompt-block{padding:12px;border:1px solid #efd9e2;border-radius:13px;background:linear-gradient(135deg,#fff8fa,#fffdf8)}",
    ".writing-prompt-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}",
    ".writing-prompt-label{font:13px Georgia,serif;color:#8e6478}",
    ".writing-prompt-surprise{border:1px solid #e9c9d5;border-radius:999px;padding:7px 10px;background:#fff0f5;color:#984d6e;font:700 11px Georgia,serif;cursor:pointer}",
    ".writing-prompt-categories{display:flex;flex-wrap:wrap;gap:6px;margin-top:3px}",
    ".writing-prompt-category{border:1px solid #ead3dc;border-radius:999px;padding:7px 10px;background:#fffaf7;color:#927181;font:11px Georgia,serif;cursor:pointer}",
    ".writing-prompt-category.active,.writing-prompt-category[aria-pressed='true']{border-color:#d89ab0;background:#fcebf1;color:#914b69;box-shadow:0 2px 7px #a04d6f16}",
    ".writing-prompt-active-category{display:block;margin-top:3px;color:#a17a8b;font:italic 11px Georgia,serif}",
    ".writing-prompt-options{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}",
    ".writing-prompt-chip{min-height:38px;padding:8px 10px;border:1px solid #ecd4dd;border-radius:10px;background:#fff;color:#995775;font:12px/1.35 Kalam,cursive;text-align:left;white-space:normal;cursor:pointer;transition:background .18s ease,border-color .18s ease,transform .18s ease}",
    ".writing-prompt-chip:hover{background:#fcebf1;border-color:#d9a9bc;transform:translateY(-1px)}",
    ".writing-prompt-surprise:focus-visible,.writing-prompt-category:focus-visible,.writing-prompt-chip:focus-visible{outline:2px solid #cc7b9a;outline-offset:2px}",
    "@media(max-width:520px){.writing-prompt-head{align-items:flex-start}.writing-prompt-options{grid-template-columns:1fr}.writing-prompt-category{padding:7px 9px;font-size:10px}}",
    ".entry-format-toolbar{display:flex;align-items:end;gap:6px;flex-wrap:wrap;margin:8px 0;padding:8px;border:1px solid #ead4dc;border-radius:11px;background:#fff9f8}",
    ".entry-format-toolbar label{display:grid;gap:3px;min-width:76px;color:#987181;font:10px Georgia,serif}",
    ".entry-format-toolbar select{max-width:140px;min-width:0;height:34px;padding:4px 7px;border:1px solid #e7cbd5;border-radius:8px;background:#fff;color:#67495a;font:12px system-ui}",
    ".entry-format-toolbar button{min-width:34px;height:34px;padding:4px 8px;border:1px solid #e7cbd5;border-radius:8px;background:#fff;color:#8c4c68;font:600 12px Georgia,serif}",
    ".entry-format-toolbar button[aria-pressed=\"true\"]{background:#fceaf1;border-color:#cf91aa}",
    ".entry-format-toolbar .format-separator{width:1px;height:26px;background:#ead4dc;margin:0 2px}",
    ".entry-format-toolbar .format-align{min-width:32px;padding:4px}",
    ".book-page .record-day{display:block;min-width:0;flex:0 0 auto;height:auto;min-height:0;padding:8px 3px 12px;overflow:visible;border:0;border-bottom:1px dashed #d9c6cc;border-radius:0;background:transparent}",
    ".record-day-heading{margin:0 0 10px;color:#9e6f82;font:600 12px Georgia,serif;letter-spacing:.2px}",
    ".record-day-messages{display:flex;flex-direction:column;gap:12px}",
    ".record-message{position:relative;min-width:0;padding:8px 3px 12px;border-bottom:1px dashed #e4d2d8;background:transparent}",
    ".record-message:last-child{border-bottom:0}",
    ".record-message-title{display:block;margin:0 0 3px;color:#6d4055;font:15px/1.3 Georgia,serif;overflow-wrap:anywhere}",
    ".record-message-meta{display:flex;align-items:center;flex-wrap:wrap;gap:5px;color:#a58c98;font:10px/1.4 Georgia,serif}",
    ".record-message-author{color:#a14d70;font-weight:700}",
    ".record-entry-body{position:relative;min-width:0;min-height:1.5em;margin:7px 0 0;color:#574252;white-space:normal;overflow:visible;overflow-wrap:anywhere}",
    ".entry-text-block{min-height:1.35em;margin:4px 0;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.6}",
    ".entry-text-block:empty{min-height:1.35em}",
    ".record-entry-body .placed-object{position:absolute}",
    ".entry-format-toolbar+.letter-canvas{margin-top:6px}",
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
  const refreshButton = $("refreshRecords");
  const recordSearch = $("recordSearch");
  const recordPageHead = el("div", { className: "record-page-head" });
  const recordPageHeadCopy = el("div", { className: "record-page-head-copy" });
  recordPageHeadCopy.append(leftTitle, leftSubtitle);
  if (refreshButton) {
    refreshButton.textContent = "↻";
    refreshButton.classList.add("round-icon-button");
    refreshButton.title = "Refresh memories";
    refreshButton.setAttribute("aria-label", "Refresh memories");
    recordPageHead.append(recordPageHeadCopy, refreshButton);
  } else {
    recordPageHead.append(recordPageHeadCopy);
  }
  const recordPager = el("nav", { className: "record-pager", "aria-label": "Memory pages" });
  const previousRecordPage = el("button", { type: "button", textContent: "‹", title: "Previous page" });
  previousRecordPage.setAttribute("aria-label", "Previous memory page");
  const recordPageLabel = el("span", { className: "record-pager-label", textContent: "Page 1 of 1" });
  const nextRecordPage = el("button", { type: "button", textContent: "›", title: "Next page" });
  nextRecordPage.setAttribute("aria-label", "Next memory page");
  recordPager.append(previousRecordPage, recordPageLabel, nextRecordPage);
  let recordPageGroups = [];
  let recordPageIndex = 0;
  let previousRecordSearch = "";
  let searchReturnPageIndex = null;
  function updateRecordPages(reset = false) {
    const days = [...records.querySelectorAll(".record-day")];
    if (reset) recordPageIndex = 0;
    // One story page represents one local calendar date, regardless of message height.
    recordPageGroups = days.map((_, index) => [index]);
    if (!recordPageGroups.length) recordPageGroups.push([]);
    recordPageIndex = Math.max(0, Math.min(recordPageIndex, recordPageGroups.length - 1));
    const visible = new Set(recordPageGroups[recordPageIndex] || []);
    days.forEach((day, index) => day.classList.toggle("current-page", visible.has(index)));
    recordPageLabel.textContent = "Page " + (days.length ? recordPageIndex + 1 : 0) + " of " + recordPageGroups.length;
    previousRecordPage.disabled = recordPageGroups.length < 2 || recordPageIndex === 0;
    nextRecordPage.disabled = recordPageGroups.length < 2 || recordPageIndex >= recordPageGroups.length - 1;
    recordPager.hidden = recordPageGroups.length < 2;
    delete records.dataset.pageLayoutPending;
    const footerNumber = left.querySelector(".page-number");
    if (footerNumber) footerNumber.textContent = recordPageGroups.length > 1
      ? "01 · " + (recordPageIndex + 1) + " / " + recordPageGroups.length
      : "01";
  }
  previousRecordPage.addEventListener("click", () => {
    recordPageIndex = Math.max(0, recordPageIndex - 1);
    updateRecordPages();
    records.scrollTop = 0;
  });
  nextRecordPage.addEventListener("click", () => {
    recordPageIndex += 1;
    updateRecordPages();
    records.scrollTop = 0;
  });
  if (recordSearch) {
    recordSearch.addEventListener("input", () => {
      const query = recordSearch.value.trim();
      let restorePageIndex = null;
      if (!previousRecordSearch && query) {
        searchReturnPageIndex = recordPageIndex;
      } else if (previousRecordSearch && !query) {
        restorePageIndex = searchReturnPageIndex;
        searchReturnPageIndex = null;
      }
      previousRecordSearch = query;
      document.dispatchEvent(new CustomEvent("tw:records-search", {
        detail: { query, restorePageIndex }
      }));
    });
  }
  const leftPageNumber = el("div", { className: "page-number", textContent: "01" });
  left.append(recordPageHead);
  if (recordSearch) left.append(recordSearch);
  left.append(records, recordPager, leftPageNumber);
  if (refreshRow) refreshRow.remove();
  new MutationObserver(() => updateRecordPages()).observe(records, { childList: true });
  if (typeof ResizeObserver !== "undefined") {
    const recordLayoutObserver = new ResizeObserver(() => updateRecordPages());
    recordLayoutObserver.observe(records);
  }
  window.addEventListener("resize", () => requestAnimationFrame(() => updateRecordPages()));
  document.addEventListener("tw:records-reset-page", () => {
    if (!recordSearch?.value.trim()) {
      previousRecordSearch = "";
      searchReturnPageIndex = null;
    }
    updateRecordPages(true);
  });
  document.addEventListener("tw:records-restore-page", event => {
    const requestedPage = Number(event.detail?.pageIndex);
    if (!Number.isInteger(requestedPage) || requestedPage < 0) return;
    requestAnimationFrame(() => {
      recordPageIndex = Math.min(requestedPage, Math.max(0, recordPageGroups.length - 1));
      updateRecordPages();
      records.scrollTop = 0;
    });
  });

  const right = el("section", { className: "book-page book-page-right", "aria-label": "Write a letter" });
  const rightTitle = el("h3", { className: "page-title", textContent: "Write in our diary" });
  const rightSubtitle = el("p", { className: "page-subtitle", textContent: "Write a memory. Your person can read it too." });
  const pageNote = el("p", { className: "page-write-note", textContent: "Tap a starter or write your own. Save whenever it feels right. ♡" });
  const promptCategories = [
    {
      "name": "Little Moments",
      "prompts": [
        "A moment that made me smile",
        "The best part of today",
        "Something funny happened today",
        "A little thing I noticed",
        "Today felt different because...",
        "A moment I wish could last forever"
      ]
    },
    {
      "name": "For You ♡",
      "prompts": [
        "One thing I adore about you",
        "Just a little reminder...",
        "Something I want you to know",
        "Today, I missed you when...",
        "You make ordinary days special",
        "A thank-you from my heart"
      ]
    },
    {
      "name": "Our Memories",
      "prompts": [
        "Let's remember this day",
        "A memory that makes me smile",
        "Our little adventure",
        "My favourite moment with you",
        "A story worth keeping",
        "One day we'll laugh about this"
      ]
    },
    {
      "name": "Dreams & Tomorrow",
      "prompts": [
        "Something I want us to do",
        "Our next little adventure",
        "A place I'd love to visit with you",
        "One dream for our future",
        "Imagine us doing this...",
        "A promise for tomorrow"
      ]
    },
    {
      "name": "Just for Fun",
      "prompts": [
        "Guess what happened today!",
        "Something silly to make you laugh",
        "If we could go anywhere...",
        "One question for you",
        "Let's make a little challenge",
        "A random thought about us"
      ]
    },
    {
      "name": "Secret Notes",
      "prompts": [
        "Read this when you miss me",
        "A little note for later",
        "Something I've never told you",
        "Open this on a difficult day",
        "A tiny piece of my heart",
        "A message from another day"
      ]
    }
  ];
  const promptBlock = el("div", { className: "writing-prompt-block" });
  const promptHead = el("div", { className: "writing-prompt-head" });
  promptHead.append(el("span", { className: "writing-prompt-label", textContent: "Need a little inspiration? ♡" }));
  const surprisePromptButton = el("button", {
    type: "button",
    className: "writing-prompt-surprise",
    textContent: "Surprise me ✨"
  });
  surprisePromptButton.setAttribute("aria-label", "Choose a random writing prompt");
  promptHead.append(surprisePromptButton);

  const promptCategoryBar = el("div", {
    className: "writing-prompt-categories",
    role: "group",
    "aria-label": "Choose a writing prompt category"
  });
  const activePromptCategory = el("span", { className: "writing-prompt-active-category" });
  const promptOptions = el("div", {
    className: "writing-prompt-options",
    role: "group",
    "aria-label": "Writing prompts"
  });
  const promptCategoryButtons = promptCategories.map((category, index) => {
    const button = el("button", {
      type: "button",
      className: "writing-prompt-category",
      textContent: category.name
    });
    button.setAttribute("aria-pressed", String(index === 0));
    button.addEventListener("click", () => renderPromptCategory(index));
    promptCategoryBar.append(button);
    return button;
  });

  function startWritingPrompt(prompt) {
    document.dispatchEvent(new CustomEvent("tw:writing-prompt", {
      detail: { text: prompt }
    }));
  }

  function renderPromptCategory(index) {
    const category = promptCategories[index];
    if (!category) return;
    activePromptCategory.textContent = category.name;
    promptOptions.setAttribute("aria-label", "Choose a prompt from " + category.name);
    promptCategoryButtons.forEach((button, buttonIndex) => {
      const selected = buttonIndex === index;
      button.classList.toggle("active", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
    promptOptions.replaceChildren();
    category.prompts.forEach(prompt => {
      const button = el("button", {
        type: "button",
        className: "writing-prompt-chip",
        textContent: prompt
      });
      button.setAttribute("aria-label", "Start writing: " + prompt);
      button.addEventListener("click", () => startWritingPrompt(prompt));
      promptOptions.append(button);
    });
  }

  surprisePromptButton.addEventListener("click", () => {
    const choices = promptCategories.flatMap((category, categoryIndex) =>
      category.prompts.map(prompt => ({ categoryIndex, prompt }))
    );
    const choice = choices[Math.floor(Math.random() * choices.length)];
    if (!choice) return;
    renderPromptCategory(choice.categoryIndex);
    startWritingPrompt(choice.prompt);
  });

  promptBlock.append(promptHead, promptCategoryBar, activePromptCategory, promptOptions);
  renderPromptCategory(0);
  right.append(rightTitle, rightSubtitle, pageNote, promptBlock, form);
  if (photoPanel) right.append(photoPanel);
  right.append(el("div", { className: "page-number", textContent: "02" }));

  const spread = el("div", { className: "book-spread" });
  spread.append(left, right);

  // Phones show one readable page at a time; wider screens keep the full spread.
  const mobilePageNav = el("nav", { className: "mobile-page-nav", "aria-label": "Diary pages" });
  const leftPageButton = el("button", { type: "button", textContent: "‹", title: "Previous diary page" });
  leftPageButton.setAttribute("aria-label", "Show memory pages");
  const mobilePageLabel = el("span", { className: "mobile-page-label", textContent: "Page 2 of 2" });
  const rightPageButton = el("button", { type: "button", textContent: "›", title: "Next diary page" });
  rightPageButton.setAttribute("aria-label", "Show writing page");
  mobilePageNav.append(leftPageButton, mobilePageLabel, rightPageButton);
  function selectMobilePage(side) {
    const showLeft = side === "left";
    left.classList.toggle("mobile-active", showLeft);
    right.classList.toggle("mobile-active", !showLeft);
    leftPageButton.classList.toggle("active", showLeft);
    rightPageButton.classList.toggle("active", !showLeft);
    if (showLeft) requestAnimationFrame(() => updateRecordPages());
    leftPageButton.setAttribute("aria-pressed", String(showLeft));
    rightPageButton.setAttribute("aria-pressed", String(!showLeft));
    mobilePageLabel.textContent = showLeft ? "Page 1 of 2" : "Page 2 of 2";
  }
  leftPageButton.addEventListener("click", () => selectMobilePage("left"));
  rightPageButton.addEventListener("click", () => selectMobilePage("right"));
  selectMobilePage("right");

  const bookScreen = el("div", { className: "book-screen" });
  const bookToolbar = el("div", { className: "book-toolbar" });
  const bookHelp = el("details", { className: "book-help" });
  bookHelp.append(el("summary", { textContent: "Take a look inside" }));
  if (help) bookHelp.append(help);
  const hideMessagesButton = el("button", { type: "button", className: "secondary", textContent: "Hide diary 🔒" });
  hideMessagesButton.id = "hideMessages";
  hideMessagesButton.textContent = "Hide diary 🔒";
  hideMessagesButton.title = "Hide the diary on this device";
  hideMessagesButton.setAttribute("aria-label", "Hide diary and lock it with the device privacy PIN");
  const cancelEditButton = el("button", { type: "button", className: "secondary", textContent: "×" });
  cancelEditButton.id = "cancelEditRecord";
  cancelEditButton.title = "Cancel editing";
  cancelEditButton.setAttribute("aria-label", "Cancel editing this memory");
  cancelEditButton.hidden = true;
  const recordFormActions = el("div", { className: "record-form-actions" });
  const saveRecordButton = $("saveRecord");
  if (saveRecordButton) {
    saveRecordButton.parentNode.insertBefore(recordFormActions, saveRecordButton);
    recordFormActions.append(saveRecordButton, cancelEditButton);
  }
  // On narrow screens the story page can hide the writing page. Keep Hide in
  // the always-visible page navigation there; on wider screens keep it by Save.
  const hidePlacementQuery = window.matchMedia("(max-width:760px)");
  function syncHideButtonPlacement() {
    if (hideMessagesButton.parentNode !== bookToolbar) bookToolbar.append(hideMessagesButton);
  }
  syncHideButtonPlacement();
  window.addEventListener("resize", syncHideButtonPlacement);
  if (hidePlacementQuery.addEventListener) hidePlacementQuery.addEventListener("change", syncHideButtonPlacement);
  const settingsButton = el("button", { type: "button", className: "secondary", textContent: "Settings" });
  settingsButton.setAttribute("aria-label", "Open settings, backup and privacy");
  bookToolbar.append(bookHelp, settingsButton);

  const settingsScreen = el("section", { className: "settings-screen hidden", "aria-label": "Settings, backup and privacy" });
  const lockScreen = el("section", { className: "privacy-lock-screen hidden", "aria-label": "Unlock your private diary" });
  const lockForm = el("form", { className: "privacy-lock-form" });
  const unlockPin = el("input", { type: "password", inputMode: "numeric", pattern: "[0-9]{4,6}", minLength: 4, maxLength: 6, autocomplete: "current-password", placeholder: "••••••", required: true });
  const unlockButton = el("button", { type: "submit", className: "primary", textContent: "Unlock our memories ♡" });
  const unlockStatus = el("div", { className: "privacy-lock-error", role: "status", "aria-live": "polite" });
  lockScreen.append(
    el("div", { className: "privacy-lock-mark", textContent: "🔒💗" }),
    el("h3", { textContent: "Our memories are tucked away" }),
    el("p", { textContent: "Enter your private device PIN to open the diary, letters and photos." })
  );
  const unlockField = el("label", { className: "field" });
  unlockField.append(el("span", { textContent: "Your 4–6 digit PIN" }), unlockPin);
  lockForm.append(unlockField, unlockButton, unlockStatus);
  lockScreen.append(lockForm);
  const recoveryShortcut = el("button", { type: "button", className: "text-action", textContent: "Forgot PIN? Restore with my recovery backup" });
  lockScreen.append(recoveryShortcut);
  recoveryShortcut.addEventListener("click", () => document.dispatchEvent(new Event("tw:privacy-recovery-request")));
  const settingsHead = el("div", { className: "settings-screen-head" });
  const settingsHeadText = el("div");
  settingsHeadText.append(
    el("h3", { className: "settings-screen-title", textContent: "Settings, backup & privacy" }),
    el("p", { className: "settings-screen-subtitle", textContent: "Your keys, recovery and account controls. Your diary stays on its own pages." })
  );
  const backButton = el("button", { type: "button", className: "secondary", textContent: "← Back to diary" });
  settingsHead.append(settingsHeadText, backButton);
  const settingsContent = el("div", { className: "settings-screen-content" });
  const privacyPanel = el("section", { className: "privacy-panel", "aria-label": "Hide diary with a device PIN" });
  privacyPanel.append(
    el("h4", { textContent: "A little privacy lock 🔒" }),
    el("p", { textContent: "Keep your shared diary, letters and photos tucked away behind a private PIN on this device." })
  );
  const pinGuide = el("div", { className: "pin-setup-guide hidden" });
  pinGuide.append(el("strong", { textContent: "Before we open your memories ♡" }));
  const pinGuideSteps = el("ol", { className: "pin-setup-steps" });
  [
    "Choose a 6-digit PIN that is hard to guess.",
    "Enter the same PIN again to confirm it.",
    "Your diary opens after setup. Tap Hide diary 🔒 before handing over your phone; it also locks when you switch apps or after 2 minutes without activity."
  ].forEach(step => pinGuideSteps.append(el("li", { textContent: step })));
  pinGuide.append(pinGuideSteps,
    el("p", { textContent: "This PIN belongs to this browser only; your partner sets one on their own device. On a new device, restore your encrypted key backup first. The PIN is a quick privacy screen, not a replacement for your phone’s own screen lock." })
  );
  privacyPanel.append(pinGuide);
  const pinSetupForm = el("form", { className: "privacy-pin-form" });
  const setupPin = el("input", { type: "password", inputMode: "numeric", pattern: "[0-9]{4,6}", minLength: 4, maxLength: 6, autocomplete: "new-password", placeholder: "4–6 digits", required: true });
  const confirmPin = el("input", { type: "password", inputMode: "numeric", pattern: "[0-9]{4,6}", minLength: 4, maxLength: 6, autocomplete: "new-password", placeholder: "Repeat PIN", required: true });
  const setupField = el("label", { className: "field" });
  setupField.append(el("span", { textContent: "Create PIN" }), setupPin);
  const confirmField = el("label", { className: "field" });
  confirmField.append(el("span", { textContent: "Confirm PIN" }), confirmPin);
  const savePinButton = el("button", { type: "submit", className: "primary", textContent: "Save privacy PIN" });
  pinSetupForm.append(setupField, confirmField, savePinButton);
  const removePinForm = el("form", { className: "privacy-pin-form" });
  const currentPin = el("input", { type: "password", inputMode: "numeric", pattern: "[0-9]{4,6}", minLength: 4, maxLength: 6, autocomplete: "current-password", placeholder: "Current PIN", required: true });
  const currentPinField = el("label", { className: "field" });
  currentPinField.append(el("span", { textContent: "Remove PIN (enter current PIN)" }), currentPin);
  const removePinButton = el("button", { type: "submit", className: "secondary", textContent: "Remove privacy PIN" });
  removePinForm.append(currentPinField, removePinButton);
  const pinStatus = el("div", { className: "privacy-status", role: "status", "aria-live": "polite" });
  privacyPanel.append(pinSetupForm, removePinForm, pinStatus,
    el("p", { textContent: "The PIN is stored only in this browser's local key store. It is a quick screen lock against casual viewing, not a replacement for your phone's own lock or the diary's end-to-end encryption. Keep your recovery backup and phrase safe." })
  );
  settingsContent.append(privacyPanel);
  if (keyNote) settingsContent.append(keyNote);
  if (toolsPanel) settingsContent.append(toolsPanel);
  if (deletePanel) settingsContent.append(deletePanel);
  if (exportNotice) settingsContent.append(exportNotice);
  settingsScreen.append(settingsHead, settingsContent);

  const tray = el("details", { className: "sticker-picker" });
  tray.append(el("summary", { textContent: "Decorate your page — stickers & emoji" }));
  tray.append(el("p", { className: "page-write-note", textContent: "Choose a category, tap an emoji to add it, or drag a little sticker onto your page. Add photos separately so every face stays clear." }));
  const trayItems = el("div", { className: "sticker-tray" });
  trayItems.append(el("div", { className: "sticker-category", textContent: "Little couple stickers" }));
  for (const item of STICKER_ITEMS) {
    const button = el("button", { type: "button", className: "sticker-choice", title: item.label });
    button.setAttribute("aria-label", "Insert " + item.label + " sticker");
    button.append(createStickerImage(item.name));
    trayItems.append(button);
    button.addEventListener("pointerdown", event => event.preventDefault());
    button.addEventListener("click", () => insertSticker(item.name));
  }
  trayItems.append(el("div", { className: "sticker-category", textContent: "Diary decorations" }));
  const emojiCategoryTabs = el("div", {
    className: "emoji-category-tabs",
    role: "group",
    "aria-label": "Choose a diary decoration category"
  });
  const emojiChoices = el("div", {
    className: "emoji-choices",
    role: "group",
    "aria-label": "Diary emoji decorations"
  });
  function renderEmojiCategory(index) {
    const category = EMOJI_CATEGORIES[index];
    if (!category) return;
    emojiCategoryTabs.querySelectorAll("button").forEach((button, buttonIndex) => {
      const selected = buttonIndex === index;
      button.classList.toggle("active", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
    emojiChoices.replaceChildren();
    category.emojis.forEach(face => {
      const button = el("button", { type: "button", className: "emoji-choice", textContent: face });
      button.setAttribute("aria-label", "Insert " + face + " emoji");
      button.title = "Insert " + face;
      button.addEventListener("pointerdown", event => event.preventDefault());
      button.addEventListener("click", () => insertEmoji(face));
      emojiChoices.append(button);
    });
  }
  EMOJI_CATEGORIES.forEach((category, index) => {
    const button = el("button", { type: "button", className: "emoji-category-tab", textContent: category.name });
    button.setAttribute("aria-pressed", String(index === 0));
    button.addEventListener("click", () => renderEmojiCategory(index));
    emojiCategoryTabs.append(button);
  });
  trayItems.append(emojiCategoryTabs, emojiChoices);
  renderEmojiCategory(0);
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
    if (event.detail?.pairId && event.detail.pairId !== pair.dataset.pairId) return;
    if (typeof mediaId === "string" && /^[0-9a-f-]{36}$/i.test(mediaId)) {
      insertPhoto(mediaId, event.detail.width);
    }
  });

  const editor = el("div", { className: "letter-canvas" });
  editor.setAttribute("contenteditable", "true");
  editor.setAttribute("role", "textbox");
  editor.setAttribute("aria-multiline", "true");
  editor.setAttribute("aria-label", "Write your diary page or private letter");
  editor.setAttribute("spellcheck", "true");
  editor.dataset.placeholder = "Write something you would like to remember…";
  const bodyLabel = bodyField.querySelector("span");
  const editorField = el("div", { className: bodyField.className });
  bodyField.replaceWith(editorField);
  const formattingToolbar = el("div", {
    className: "entry-format-toolbar",
    role: "toolbar",
    "aria-label": "Diary text formatting"
  });
  function makeFormatSelect(label, options, onChange) {
    const wrapper = el("label");
    wrapper.append(el("span", { textContent: label }));
    const select = el("select");
    options.forEach(option => select.append(el("option", { value: option.value, textContent: option.label })));
    select.addEventListener("pointerdown", rememberCaret);
    select.addEventListener("change", () => onChange(select.value));
    wrapper.append(select);
    formattingToolbar.append(wrapper);
    return select;
  }
  makeFormatSelect("Font", ENTRY_STYLE_OPTIONS.fonts.map(value => ({ value, label: value })), value => applyTextStyle("f", value));
  makeFormatSelect("Size", ENTRY_STYLE_OPTIONS.sizes.map(value => ({ value: String(value), label: value + " px" })), value => applyTextStyle("z", Number(value)));
  makeFormatSelect("Text colour", ENTRY_STYLE_OPTIONS.colors.map(value => ({ value, label: value.toUpperCase() })), value => applyTextStyle("c", value));
  makeFormatSelect("Highlight", ENTRY_STYLE_OPTIONS.highlights.map(value => ({ value, label: value ? value.toUpperCase() : "None" })), value => applyTextStyle("h", value));
  function formatButton(label, value, onClick, extraClass = "") {
    const button = el("button", { type: "button", className: extraClass, textContent: value });
    button.setAttribute("aria-label", label);
    button.title = label;
    button.addEventListener("pointerdown", event => event.preventDefault());
    button.addEventListener("click", onClick);
    formattingToolbar.append(button);
    return button;
  }
  formattingToolbar.append(el("span", { className: "format-separator", "aria-hidden": "true" }));
  formatButton("Bold", "B", () => toggleTextStyle("b"), "format-emphasis");
  formatButton("Italic", "I", () => toggleTextStyle("i"), "format-emphasis");
  formatButton("Underline", "U", () => toggleTextStyle("u"), "format-emphasis");
  formattingToolbar.append(el("span", { className: "format-separator", "aria-hidden": "true" }));
  [
    ["left", "≡", "Align left"],
    ["center", "☷", "Align centre"],
    ["right", "≡", "Align right"],
    ["justify", "☰", "Justify"]
  ].forEach(([align, glyph, label]) => formatButton(label, glyph, () => applyBlockAlignment(align), "format-align"));
  editorField.append(bodyLabel, bodyInput, formattingToolbar, editor, tray);
  bodyField = editorField;
  bodyInput.classList.add("native-record-body");
  bodyInput.required = false;

  let savedRange = null;
  let selectedPhotoSticker = null;
  let activePlacement = null;
  let placementPointer = null;
  function styleForElement(node) {
    const style = {};
    if (node.dataset.entryFont) style.f = node.dataset.entryFont;
    if (node.dataset.entrySize) style.z = Number(node.dataset.entrySize);
    if (node.dataset.entryColor) style.c = node.dataset.entryColor;
    if (node.dataset.entryHighlight) style.h = node.dataset.entryHighlight;
    if (node.dataset.entryBold === "true") style.b = true;
    if (node.dataset.entryItalic === "true") style.i = true;
    if (node.dataset.entryUnderline === "true") style.u = true;
    return style;
  }
  function collectInheritedStyle(node) {
    const chain = [];
    for (let current = node; current && current !== editor; current = current.parentElement) chain.unshift(current);
    return chain.reduce((style, current) => ({ ...style, ...styleForElement(current) }), {});
  }
  function applyTextStyleToSpan(span, style) {
    const allowed = {};
    for (const [key, value] of Object.entries(style || {})) {
      if (key === "f" && ENTRY_STYLE_OPTIONS.fonts.includes(value)) allowed.f = value;
      else if (key === "z" && ENTRY_STYLE_OPTIONS.sizes.includes(Number(value))) allowed.z = Number(value);
      else if (key === "c" && ENTRY_STYLE_OPTIONS.colors.includes(value)) allowed.c = value;
      else if (key === "h" && ENTRY_STYLE_OPTIONS.highlights.includes(value) && value) allowed.h = value;
      else if (["b", "i", "u"].includes(key) && value === true) allowed[key] = true;
    }
    if (allowed.f) { span.dataset.entryFont = allowed.f; span.style.fontFamily = allowed.f; }
    if (allowed.z) { span.dataset.entrySize = String(allowed.z); span.style.fontSize = allowed.z + "px"; }
    if (allowed.c) { span.dataset.entryColor = allowed.c; span.style.color = allowed.c; }
    if (allowed.h) { span.dataset.entryHighlight = allowed.h; span.style.backgroundColor = allowed.h; }
    if (allowed.b) { span.dataset.entryBold = "true"; span.style.fontWeight = "700"; }
    if (allowed.i) { span.dataset.entryItalic = "true"; span.style.fontStyle = "italic"; }
    if (allowed.u) { span.dataset.entryUnderline = "true"; span.style.textDecoration = "underline"; }
  }
  function currentRange() {
    const selection = window.getSelection();
    if (savedRange && editor.contains(savedRange.commonAncestorContainer)) return savedRange.cloneRange();
    if (selection?.rangeCount && editor.contains(selection.getRangeAt(0).commonAncestorContainer)) {
      return selection.getRangeAt(0).cloneRange();
    }
    return null;
  }
  function wrapSelectedText(styleKey, value) {
    const range = currentRange();
    if (!range || range.collapsed) {
      document.dispatchEvent(new CustomEvent("tw:diary-format-status", { detail: { message: "Select some text first to apply formatting." } }));
      return;
    }
    const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
    const textNodes = [];
    let node;
    while ((node = walker.nextNode())) {
      if (!node.nodeValue || !node.nodeValue.length || node.parentElement?.closest(".placed-object,.deletable-inline-photo")) continue;
      try { if (range.intersectsNode(node)) textNodes.push(node); } catch {}
    }
    const parts = textNodes.map(textNode => ({
      textNode,
      start: textNode === range.startContainer ? range.startOffset : 0,
      end: textNode === range.endContainer ? range.endOffset : textNode.length
    })).filter(part => part.end > part.start);
    let first = null, last = null;
    for (const part of parts.reverse()) {
      const selected = part.textNode.splitText(part.start);
      selected.splitText(part.end - part.start);
      const nextStyle = collectInheritedStyle(selected.parentElement);
      if (value === "" && styleKey === "h") delete nextStyle.h;
      else if (["b", "i", "u"].includes(styleKey)) {
        if (value === false) delete nextStyle[styleKey];
        else nextStyle[styleKey] = true;
      } else nextStyle[styleKey] = value;
      const wrapper = el("span");
      applyTextStyleToSpan(wrapper, nextStyle);
      selected.parentNode.insertBefore(wrapper, selected);
      wrapper.append(selected);
      first = selected;
      if (!last) last = selected;
    }
    if (parts.length) {
      const nextRange = document.createRange();
      nextRange.setStartBefore(first);
      nextRange.setEndAfter(last);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(nextRange);
      savedRange = nextRange.cloneRange();
      syncEditor();
    }
  }
  function applyTextStyle(key, value) { wrapSelectedText(key, value); }
  function toggleTextStyle(key) {
    const range = currentRange();
    const textNode = range?.startContainer?.nodeType === Node.TEXT_NODE ? range.startContainer : null;
    const ancestors = textNode ? collectInheritedStyle(textNode.parentElement) : {};
    wrapSelectedText(key, ancestors[key] ? false : true);
  }
  function applyBlockAlignment(value) {
    if (!ENTRY_STYLE_OPTIONS.alignments.includes(value)) return;
    const range = currentRange();
    let block = range?.startContainer?.nodeType === Node.ELEMENT_NODE
      ? range.startContainer : range?.startContainer?.parentElement;
    while (block && block !== editor && !["P", "DIV"].includes(block.tagName)) block = block.parentElement;
    block = block && block !== editor ? block : editor;
    block.dataset.entryAlign = value;
    block.style.textAlign = value;
    syncEditor();
  }
  function serializeEditor() {
    const blocks = [];
    const objects = [];
    const pushRun = (runs, run) => {
      if (run.t === "text" && !run.v) return;
      const previous = runs[runs.length - 1];
      if (run.t === "text" && previous?.t === "text" &&
          JSON.stringify(previous.s || {}) === JSON.stringify(run.s || {})) previous.v += run.v;
      else runs.push(run);
    };
    function visitInline(node, inheritedStyle, runs) {
      if (node.nodeType === Node.TEXT_NODE) {
        const text = (node.nodeValue || "").replace(/\u200B/g, "").replace(/\u00a0/g, " ");
        if (text) {
          const style = { ...inheritedStyle };
          pushRun(runs, Object.keys(style).length ? { t: "text", v: text, s: style } : { t: "text", v: text });
        }
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      if (node.classList?.contains("deletable-inline-photo")) {
        const id = node.dataset.photoId || "";
        if (/^[0-9a-f-]{36}$/i.test(id)) {
          const width = Number(node.dataset.width);
          pushRun(runs, ENTRY_STYLE_OPTIONS.photoWidths.includes(width) ? { t: "photo", id, w: width } : { t: "photo", id });
        }
        return;
      }
      if (node.classList?.contains("placed-object")) {
        const x = Math.max(0, Math.min(1000, Number(node.dataset.x) || 0));
        const y = Math.max(0, Math.min(10_000, Number(node.dataset.y) || 0));
        const size = Math.max(32, Math.min(180, Number(node.dataset.size) || 58));
        if (node.dataset.sticker && PICS.includes(node.dataset.sticker)) objects.push({ t: "sticker", n: node.dataset.sticker, x, y, s: size });
        else if (node.dataset.emoji && EMOJI.includes(node.dataset.emoji)) objects.push({ t: "emoji", v: node.dataset.emoji, x, y, s: size });
        return;
      }
      if (node.dataset.sticker && PICS.includes(node.dataset.sticker)) {
        pushRun(runs, { t: "sticker", n: node.dataset.sticker });
        return;
      }
      if (node.tagName === "BR") { pushRun(runs, { t: "text", v: "\n" }); return; }
      const nextStyle = { ...inheritedStyle, ...styleForElement(node) };
      for (const child of node.childNodes) visitInline(child, nextStyle, runs);
    }
    const blockNodes = [...editor.children].filter(node =>
      ["P", "DIV"].includes(node.tagName) && !node.classList.contains("placed-object"));
    if (blockNodes.length) {
      for (const block of blockNodes) {
        const runs = [];
        const align = ENTRY_STYLE_OPTIONS.alignments.includes(block.dataset.entryAlign)
          ? block.dataset.entryAlign : "left";
        for (const child of block.childNodes) visitInline(child, {}, runs);
        blocks.push({ a: align, r: runs });
      }
      const otherNodes = [...editor.childNodes].filter(node => !blockNodes.includes(node));
      if (otherNodes.length) {
        const runs = [];
        otherNodes.forEach(child => visitInline(child, {}, runs));
        if (runs.length) blocks.push({
          a: ENTRY_STYLE_OPTIONS.alignments.includes(editor.dataset.entryAlign) ? editor.dataset.entryAlign : "left",
          r: runs
        });
      }
    } else {
      const runs = [];
      for (const child of editor.childNodes) visitInline(child, {}, runs);
      blocks.push({
        a: ENTRY_STYLE_OPTIONS.alignments.includes(editor.dataset.entryAlign) ? editor.dataset.entryAlign : "left",
        r: runs
      });
    }
    return encodeEntryDocument({ v: 1, b: blocks, o: objects });
  }
  function syncEditor() {
    bodyInput.value = serializeEditor();
  }

  document.addEventListener("tw:writing-prompt", event => {
    const text = typeof event.detail?.text === "string" ? event.detail.text.trim() : "";
    if (!text) return;
    // A selected inspiration is the diary entry title; the user writes the response below.
    const titleInput = $("recordTitle");
    if (!titleInput) return;
    titleInput.value = text;
    titleInput.focus({ preventScroll: true });
    titleInput.setSelectionRange(text.length, text.length);
  });

  function placementAtCaret() {
    const bounds = editor.getBoundingClientRect();
    let left = 18;
    let top = 18 + editor.scrollTop;
    const range = savedRange && editor.contains(savedRange.commonAncestorContainer) ? savedRange : null;
    if (range) {
      const caret = range.getBoundingClientRect();
      if (caret.width || caret.height) {
        left = caret.left - bounds.left + editor.scrollLeft;
        top = caret.top - bounds.top + editor.scrollTop;
      }
    }
    const x = bounds.width > 0 ? Math.max(0, Math.min(950, Math.round((left / bounds.width) * 1000))) : 80;
    return { x, y: Math.max(8, Math.round(top)), size: 48 };
  }

  function applyPlacementStyle(object) {
    const x = Math.max(0, Math.min(1000, Number(object.dataset.x) || 0));
    const y = Math.max(0, Math.min(10_000, Number(object.dataset.y) || 0));
    const size = Math.max(32, Math.min(180, Number(object.dataset.size) || 58));
    object.dataset.x = String(x);
    object.dataset.y = String(y);
    object.dataset.size = String(size);
    object.style.left = "clamp(0px, " + (x / 10) + "%, calc(100% - " + size + "px))";
    object.style.top = y + "px";
    object.style.width = size + "px";
    object.style.height = size + "px";
    const placementRoot = object.closest(".letter-canvas,.record-entry-body");
    if (placementRoot && !object.classList.contains("saved-placement")) {
      placementRoot.style.minHeight = Math.max(360, y + size + 24) + "px";
    }
    const emoji = object.querySelector(".placed-emoji");
    if (emoji) emoji.style.fontSize = Math.round(size * 0.78) + "px";
  }

  function attachDeleteControl(object, label) {
    const removeButton = el("button", { type: "button", className: "object-delete-handle", textContent: "×" });
    removeButton.setAttribute("aria-label", "Remove this " + label);
    removeButton.title = "Remove this " + label;
    removeButton.addEventListener("pointerdown", event => event.stopPropagation());
    removeButton.addEventListener("click", event => {
      event.preventDefault();
      event.stopPropagation();
      if (activePlacement === object) {
        activePlacement = null;
        placementPointer = null;
      }
      object.remove();
      syncEditor();
    });
    object.append(removeButton);
  }

  function createPlacementObject(kind, value, position, readOnly = false) {
    if (kind === "sticker" && !PICS.includes(value)) return null;
    if (kind === "emoji" && !EMOJI.includes(value)) return null;
    const object = el("span", { className: "placed-object" + (readOnly ? " saved-placement" : "") });
    object.setAttribute("contenteditable", "false");
    object.setAttribute("role", readOnly ? "img" : "group");
    object.setAttribute("aria-label", kind === "sticker" ? value + " sticker" : value);
    object.dataset.x = String(position?.x ?? 80);
    object.dataset.y = String(position?.y ?? 18);
    object.dataset.size = String(position?.size ?? 58);
    if (kind === "sticker") {
      object.dataset.sticker = value;
      object.append(createStickerImage(value));
    } else {
      object.dataset.emoji = value;
      object.append(el("span", { className: "placed-emoji", textContent: value }));
    }
    if (!readOnly) {
      const handle = el("span", { className: "object-resize-handle", textContent: "↘" });
      handle.setAttribute("aria-label", "Resize this sticker or emoji");
      object.append(handle);
      attachDeleteControl(object, kind === "sticker" ? "sticker" : "emoji");
    }
    applyPlacementStyle(object);
    return object;
  }

  function rememberCaret() {
    const selection = window.getSelection();
    if (selection?.rangeCount) {
      const range = selection.getRangeAt(0);
      if (editor.contains(range.commonAncestorContainer)) savedRange = range.cloneRange();
    }
  }

  function placeCaretAfter(node, selection) {
    let caretNode = node.nextSibling;
    let offset = 0;
    if (!caretNode || caretNode.nodeType !== Node.TEXT_NODE) {
      caretNode = document.createTextNode("\u200B");
      node.parentNode.insertBefore(caretNode, node.nextSibling);
      offset = caretNode.data.length;
    }
    const range = document.createRange();
    range.setStart(caretNode, offset);
    range.collapse(true);
    if (selection) {
      selection.removeAllRanges();
      selection.addRange(range);
    }
    savedRange = range.cloneRange();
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
    } else {
      range.deleteContents();
      range.insertNode(node);
    }
    placeCaretAfter(node, selection);
    syncEditor();
  }

  function insertSticker(name) {
    if (!PICS.includes(name)) return;
    const sticker = createPlacementObject("sticker", name, placementAtCaret());
    if (sticker) insertNode(sticker);
  }

  function insertEmoji(face) {
    if (!EMOJI.includes(face)) return;
    insertNode(document.createTextNode(face));
  }

  function sizePhoto(node, image, width) {
    const selectedWidth = Number(width);
    const hasWidth = allowedPhotoWidths.has(selectedWidth);
    if (hasWidth) node.dataset.width = String(selectedWidth);
    else delete node.dataset.width;

    // Old entries may contain a shape token. Ignore it and preserve the entire photo.
    delete node.dataset.stickerStyle;
    delete node.dataset.stickerCaption;
    delete image.dataset.stickerStyle;
    node.classList?.remove("is-photo-sticker");
    image.classList?.remove("photo-sticker");
    Object.assign(image.style, {
      width: hasWidth ? selectedWidth + "px" : "",
      maxWidth: "",
      maxHeight: "none",
      height: "auto",
      objectFit: "contain",
      padding: "",
      boxSizing: "",
      background: "",
      clipPath: "none",
      borderRadius: "10px"
    });
  }

  function selectPhotoSticker(wrapper) {
    editor.querySelectorAll(".deletable-inline-photo.is-selected").forEach(item => {
      item.classList.remove("is-selected");
    });
    selectedPhotoSticker = wrapper && editor.contains(wrapper) ? wrapper : null;
    selectedPhotoSticker?.classList.add("is-selected");
  }

  function createEditablePhoto(mediaId, width) {
    if (!/^[0-9a-f-]{36}$/i.test(mediaId)) return null;
    const wrapper = el("span", { className: "deletable-inline-photo" });
    wrapper.dataset.photoId = mediaId;
    wrapper.setAttribute("contenteditable", "false");
    wrapper.setAttribute("role", "group");
    wrapper.setAttribute("aria-label", "Inserted private photo");
    const image = el("img", { alt: "Private photo", className: "inline-photo" });
    image.draggable = false;
    wrapper.append(image);
    sizePhoto(wrapper, image, width);
    image.addEventListener("click", event => {
      event.preventDefault();
      event.stopPropagation();
      selectPhotoSticker(wrapper);
      const currentWidth = Number(wrapper.dataset.width) || 150;
      const next = { 96: 150, 150: 220, 220: 300, 300: 150 }[currentWidth] || 150;
      sizePhoto(wrapper, image, next);
      syncEditor();
    });
    attachDeleteControl(wrapper, "photo");
    return { wrapper, image, mediaId };
  }

  function loadEditablePhoto(photo) {
    document.dispatchEvent(new CustomEvent("tw:load-inline-photo", {
      detail: { image: photo.image, mediaId: photo.mediaId }
    }));
  }

  function insertPhoto(mediaId, width) {
    const photo = createEditablePhoto(mediaId, width);
    if (!photo) return;
    insertNode(photo.wrapper);
    loadEditablePhoto(photo);
  }

  function parseLegacyEntry(rawValue) {
    const raw = typeof rawValue === "string" ? rawValue : "";
    const oldSingleSticker = /^::st\|([^|]+)\|(pl|pr)\|\d{1,3}\|\d{1,5}$/.exec(raw);
    if (oldSingleSticker) {
      const name = oldSingleSticker[1];
      const runs = PICS.includes(name) ? [{ t: "sticker", n: name }]
        : EMOJI.includes(name) ? [{ t: "text", v: name }]
          : [{ t: "text", v: raw }];
      return { v: 1, b: [{ a: oldSingleSticker[2] === "pr" ? "right" : "left", r: runs }], o: [] };
    }
    const documentValue = { v: 1, b: [], o: [] };
    let runs = [];
    const pushText = text => {
      const paragraphs = String(text).split("\n");
      paragraphs.forEach((part, index) => {
        if (part) runs.push({ t: "text", v: part });
        if (index < paragraphs.length - 1) {
          documentValue.b.push({ a: "left", r: runs });
          runs = [];
        }
      });
    };
    const token = /\[\[(?:(?:sticker:([a-z0-9-]+))|(?:emoji:([A-Za-z0-9%._~-]+))|(?:photo:([0-9a-f-]{36})))(?:@([0-9]{1,4}),([0-9]{1,5}),([0-9]{1,3})(?:,(circle|heart|star|polaroid|washi)(?:,([A-Za-z0-9%._~-]{1,512}))?)?)?\]\]/gi;
    let start = 0, match;
    while ((match = token.exec(raw))) {
      pushText(raw.slice(start, match.index));
      const positioned = match[4] !== undefined;
      const position = {
        x: Math.max(0, Math.min(1000, Number(match[4]) || 0)),
        y: Math.max(0, Math.min(10_000, Number(match[5]) || 0)),
        s: Math.max(32, Math.min(180, Number(match[6]) || 58))
      };
      if (match[1] && PICS.includes(match[1])) {
        if (positioned) documentValue.o.push({ t: "sticker", n: match[1], ...position });
        else runs.push({ t: "sticker", n: match[1] });
      } else if (match[2]) {
        let face = "";
        try { face = decodeURIComponent(match[2]); } catch {}
        if (face && !positioned) runs.push({ t: "text", v: face });
        else if (face && positioned) documentValue.o.push({ t: "emoji", v: face, ...position });
        else pushText(match[0]);
      } else if (match[3]) {
        const width = Number(match[6]);
        runs.push(ENTRY_STYLE_OPTIONS.photoWidths.includes(width)
          ? { t: "photo", id: match[3], w: width }
          : { t: "photo", id: match[3] });
      } else pushText(match[0]);
      start = match.index + match[0].length;
    }
    pushText(raw.slice(start));
    documentValue.b.push({ a: "left", r: runs });
    return documentValue;
  }
  function applyBlockStyle(block, alignment) {
    const safeAlignment = ENTRY_STYLE_OPTIONS.alignments.includes(alignment) ? alignment : "left";
    block.dataset.entryAlign = safeAlignment;
    block.style.textAlign = safeAlignment;
  }
  function createEntryPhoto(run, editable) {
    if (editable) {
      const photo = createEditablePhoto(run.id, run.w);
      if (photo) loadEditablePhoto(photo);
      return photo?.wrapper || null;
    }
    const wrapper = el("span", { className: "deletable-inline-photo saved-photo-sticker" });
    wrapper.dataset.photoId = run.id;
    wrapper.setAttribute("role", "img");
    wrapper.setAttribute("aria-label", "Private photo");
    wrapper.setAttribute("contenteditable", "false");
    const image = el("img", { alt: "Private photo", className: "inline-photo" });
    image.draggable = false;
    sizePhoto(wrapper, image, run.w);
    wrapper.append(image);
    document.dispatchEvent(new CustomEvent("tw:load-inline-photo", { detail: { image, mediaId: run.id } }));
    return wrapper;
  }
  function renderEntry(container, body, options = {}) {
    const editable = options.editable === true;
    const documentValue = decodeEntryDocument(body) || parseLegacyEntry(body);
    container.replaceChildren();
    container.classList.add("entry-render-root");
    container.dataset.entryRendered = "true";
    container.style.position = "relative";
    for (const blockValue of documentValue.b) {
      const block = el("p", { className: "entry-text-block" });
      applyBlockStyle(block, blockValue.a);
      for (const run of blockValue.r) {
        if (run.t === "text") {
          if (run.s && Object.keys(run.s).length) {
            const span = el("span");
            applyTextStyleToSpan(span, run.s);
            span.textContent = run.v;
            block.append(span);
          } else block.append(document.createTextNode(run.v));
        } else if (run.t === "sticker" && PICS.includes(run.n)) {
          const sticker = createStickerImage(run.n, "inline-sticker", run.n + " sticker");
          sticker.dataset.sticker = run.n;
          block.append(sticker);
        } else if (run.t === "photo" && /^[0-9a-f-]{36}$/i.test(run.id || "")) {
          const photo = createEntryPhoto(run, editable);
          if (photo) block.append(photo);
        }
      }
      container.append(block);
    }
    if (!documentValue.b.length) container.append(el("p", { className: "entry-text-block" }));
    let maxPlacementBottom = 0;
    for (const position of documentValue.o) {
      const kind = position.t;
      const value = kind === "sticker" ? position.n : position.v;
      const object = createPlacementObject(kind, value, {
        x: position.x, y: position.y, size: position.s
      }, !editable);
      if (object) {
        container.append(object);
        maxPlacementBottom = Math.max(maxPlacementBottom, position.y + position.s + 24);
      }
    }
    container.style.minHeight = maxPlacementBottom
      ? Math.max(editable ? 360 : 0, maxPlacementBottom) + "px"
      : editable ? "360px" : "";
    if (editable) {
      const first = container.querySelector(".entry-text-block");
      if (first && !first.firstChild) first.append(document.createTextNode("\u200B"));
      bodyInput.value = typeof body === "string" ? body : "";
      savedRange = null;
      editor.style.minHeight = Math.max(360, maxPlacementBottom) + "px";
    }
    return container;
  }
  function loadEditorContent(value) {
    selectedPhotoSticker = null;
    renderEntry(editor, value, { editable: true });
    bodyInput.value = typeof value === "string" ? value : "";
    savedRange = null;
  }

  document.addEventListener("tw:edit-record-content", event => {
    const detail = event.detail || {};
    if ($("recordTitle")) $("recordTitle").value = typeof detail.title === "string" ? detail.title : "";
    loadEditorContent(detail.body);
    editor.focus({ preventScroll: true });
  });
  document.addEventListener("tw:clear-record-editor", () => {
    selectedPhotoSticker = null;
    editor.replaceChildren();
    editor.style.minHeight = "";
    bodyInput.value = "";
    if ($("recordTitle")) $("recordTitle").value = "";
    savedRange = null;
  });
  document.addEventListener("tw:records-rendered", event => {
    const entries = Array.isArray(event.detail?.entries) ? event.detail.entries : [];
    const byId = new Map(entries.map(item => [String(item.id), item]));
    records.querySelectorAll("[data-entry-content]").forEach(container => {
      const entry = byId.get(container.dataset.entryContent);
      if (entry) renderEntry(container, entry.body || "", { editable: false });
    });
  });

  editor.addEventListener("pointerdown", event => {
    if (event.target.closest?.(".object-delete-handle")) return;
    const object = event.target.closest?.(".placed-object:not(.saved-placement)");
    if (!object || !editor.contains(object) || event.button !== 0) return;
    event.preventDefault();
    activePlacement = object;
    placementPointer = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      x: Number(object.dataset.x) || 0,
      y: Number(object.dataset.y) || 0,
      size: Number(object.dataset.size) || 58,
      resizing: Boolean(event.target.closest(".object-resize-handle"))
    };
    records.querySelectorAll(".placed-object.is-selected").forEach(item => item.classList.remove("is-selected"));
    object.classList.add("is-selected");
    editor.focus({ preventScroll: true });
    editor.setPointerCapture(event.pointerId);
  });
  editor.addEventListener("pointermove", event => {
    if (!activePlacement || !placementPointer || placementPointer.pointerId !== event.pointerId) return;
    const dx = event.clientX - placementPointer.startX;
    const dy = event.clientY - placementPointer.startY;
    if (placementPointer.resizing) {
      const size = Math.max(32, Math.min(180, placementPointer.size + Math.round((dx + dy) / 2)));
      activePlacement.dataset.size = String(size);
    } else {
      const width = Math.max(1, editor.clientWidth);
      const x = Math.max(0, Math.min(1000, Math.round(placementPointer.x + (dx / width) * 1000)));
      const y = Math.max(0, Math.min(10_000, Math.round(placementPointer.y + dy)));
      activePlacement.dataset.x = String(x);
      activePlacement.dataset.y = String(y);
    }
    applyPlacementStyle(activePlacement);
  });
  function finishPlacement(event) {
    if (!activePlacement || !placementPointer || placementPointer.pointerId !== event.pointerId) return;
    if (editor.hasPointerCapture(event.pointerId)) editor.releasePointerCapture(event.pointerId);
    activePlacement.classList.remove("is-selected");
    activePlacement = null;
    placementPointer = null;
    syncEditor();
  }
  editor.addEventListener("pointerup", finishPlacement);
  editor.addEventListener("pointercancel", finishPlacement);
  editor.addEventListener("keydown", event => {
    if ((event.key === "Delete" || event.key === "Backspace") && activePlacement) {
      event.preventDefault();
      activePlacement.remove();
      activePlacement = null;
      placementPointer = null;
      syncEditor();
    }
  });
  editor.addEventListener("dragstart", event => {
    if (event.target.closest?.(".placed-object")) event.preventDefault();
  });
  editor.addEventListener("input", syncEditor);
  editor.addEventListener("keyup", rememberCaret);
  editor.addEventListener("pointerup", rememberCaret);
  editor.addEventListener("focus", rememberCaret);
  editor.addEventListener("blur", rememberCaret);
  editor.addEventListener("paste", event => {
    const plain = event.clipboardData?.getData("text/plain") || "";
    const pastedUrl = plain.trim();
    if (/^https?:\/\/[^\s]+\.(?:jpe?g|png|webp|avif)(?:[?#][^\s]*)?$/i.test(pastedUrl)) {
      event.preventDefault();
      rememberCaret();
      document.dispatchEvent(new CustomEvent("tw:upload-inline-photo-url", { detail: { url: pastedUrl } }));
      return;
    }
    event.preventDefault();
    if (plain) insertNode(document.createTextNode(plain));
  });
  form.addEventListener("submit", syncEditor, true);
  form.addEventListener("reset", () => {
    queueMicrotask(() => {
      editor.replaceChildren();
      editor.style.minHeight = "";
      savedRange = null;
      syncEditor();
    });
  });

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
      if ($("diaryTab")) $("diaryTab").textContent = "Our diary";
      if ($("chatTab")) $("chatTab").textContent = "Letters";


    } else if (active === "photosTab") {
      leftTitle.textContent = "Photo memories";
      leftSubtitle.textContent = "A few moments worth keeping close.";
      rightTitle.textContent = "Our little gallery";
      rightSubtitle.textContent = "Add a photograph to your shared story.";
      pageNote.textContent = "Photos are encrypted on this device before upload.";


    } else {
      left.setAttribute("aria-label", "Our story");
      right.setAttribute("aria-label", "Write a diary page");
      leftTitle.textContent = "Our story";
      leftSubtitle.textContent = "The little things we want to remember.";
      rightTitle.textContent = "Write in our diary";
      rightSubtitle.textContent = "Write a memory. Your person can read it too.";
      pageNote.textContent = "Just write below and tap Save. It will appear in your shared diary.";
      if (bodyLabel) bodyLabel.textContent = "What would you like to remember?";
      editor.dataset.placeholder = "Start writing here…";
      $("diaryTab").textContent = "Dear Diary";
      $("chatTab").textContent = "Letters";


    }
  }
  tabs.addEventListener("click", () => setTimeout(updatePageLabels, 0));
  tabs.addEventListener("click", () => setTimeout(syncHideButtonPlacement, 0));
  updatePageLabels();

  bookScreen.append(bookToolbar, tabs, mobilePageNav, spread);
  hideMessagesButton.addEventListener("click", () => document.dispatchEvent(new Event("tw:privacy-lock-request")));
  cancelEditButton.addEventListener("click", () => document.dispatchEvent(new Event("tw:cancel-record-edit")));
  updateRecordPages();
  pinSetupForm.addEventListener("submit", event => {
    event.preventDefault();
    const pin = setupPin.value;
    const confirmation = confirmPin.value;
    document.dispatchEvent(new CustomEvent("tw:privacy-pin-set", { detail: { pin, confirmation } }));
  });
  removePinForm.addEventListener("submit", event => {
    event.preventDefault();
    const pin = currentPin.value;
    currentPin.value = "";
    document.dispatchEvent(new CustomEvent("tw:privacy-pin-remove", { detail: { pin } }));
  });
  lockForm.addEventListener("submit", event => {
    event.preventDefault();
    const pin = unlockPin.value;
    unlockPin.value = "";
    document.dispatchEvent(new CustomEvent("tw:privacy-unlock-request", { detail: { pin } }));
  });
  document.addEventListener("tw:privacy-pin-required", () => {
    heading.classList.remove("hidden");
    bookScreen.classList.add("hidden");
    lockScreen.classList.add("hidden");
    settingsScreen.classList.remove("hidden");
    pinGuide.classList.remove("hidden");
    pinSetupForm.classList.remove("hidden");
    removePinForm.classList.add("hidden");
    savePinButton.textContent = "Set PIN & open diary ♡";
    backButton.hidden = true;
    pinStatus.textContent = "Set your device PIN first. Your private memories will stay hidden until setup is complete.";
  });
  document.addEventListener("tw:privacy-key-missing", () => {
    heading.classList.add("hidden");
    bookScreen.classList.add("hidden");
    lockScreen.classList.add("hidden");
    settingsScreen.classList.remove("hidden");
    pinGuide.classList.add("hidden");
    pinSetupForm.classList.add("hidden");
    removePinForm.classList.add("hidden");
    backButton.hidden = true;
    pinStatus.textContent = "Restore the private key first. A device PIN can be set after recovery.";
    $("recoveryDetails")?.scrollIntoView({ behavior: "smooth", block: "center" });
  });
  document.addEventListener("tw:privacy-lock-show", () => {
    pair.dataset.privacyLocked = "true";
    heading.classList.add("hidden");
    bookScreen.classList.add("hidden");
    settingsScreen.classList.add("hidden");
    lockScreen.classList.remove("hidden");
    unlockStatus.textContent = "";
    unlockPin.value = "";
    records.replaceChildren();
    editor.replaceChildren();
    editor.style.minHeight = "";
    bodyInput.value = "";
    selectedPhotoSticker = null;
    $("photoGrid")?.replaceChildren();
    activePlacement = null;
    placementPointer = null;
    savedRange = null;
    unlockPin.focus({ preventScroll: true });
  });
  document.addEventListener("tw:privacy-lock-state", event => {
    if (event.detail?.locked) {
      pair.dataset.privacyLocked = "true";
      document.dispatchEvent(new Event("tw:privacy-lock-show"));
    } else {
      pair.dataset.privacyLocked = "false";
      lockScreen.classList.add("hidden");
      heading.classList.remove("hidden");
      settingsScreen.classList.add("hidden");
      bookScreen.classList.remove("hidden");
      pinGuide.classList.add("hidden");
      removePinForm.classList.remove("hidden");
      savePinButton.textContent = "Save privacy PIN";
      backButton.hidden = false;
    }
  });
  document.addEventListener("tw:privacy-unlock-result", event => {
    if (event.detail?.ok) {
      pair.dataset.privacyLocked = "false";
      lockScreen.classList.add("hidden");
      heading.classList.remove("hidden");
      bookScreen.classList.remove("hidden");
      settingsScreen.classList.add("hidden");
      unlockStatus.textContent = "";
    } else {
      unlockStatus.textContent = event.detail?.message || "That PIN did not match. Try again.";
      unlockPin.focus({ preventScroll: true });
    }
  });
  document.addEventListener("tw:privacy-pin-result", event => {
    pinStatus.textContent = event.detail?.message || (event.detail?.ok ? "Privacy PIN updated." : "The PIN could not be updated.");
    if (event.detail?.action === "set" && event.detail?.ok) {
      setupPin.value = "";
      confirmPin.value = "";
    }
    if (event.detail?.action === "remove" && event.detail?.ok) {
      currentPin.value = "";
    }
  });
  function showDiaryBook() {
    if (pair.classList.contains("hidden")) return;
    settingsScreen.classList.add("hidden");
    if (pair.dataset.privacyLocked === "true") {
      document.dispatchEvent(new Event("tw:privacy-lock-show"));
      return;
    }
    if (pair.dataset.privacyLocked === "pin-required") {
      document.dispatchEvent(new Event("tw:privacy-pin-required"));
      return;
    }
    if (pair.dataset.privacyLocked === "key-missing") {
      document.dispatchEvent(new Event("tw:privacy-key-missing"));
      return;
    }
    // Do not reveal the book until the local privacy state has been checked.
    if (pair.dataset.privacyLocked !== "false") return;
    lockScreen.classList.add("hidden");
    heading.classList.remove("hidden");
    bookScreen.classList.remove("hidden");
    bookScreen.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  document.addEventListener("tw:open-diary-book", showDiaryBook);
  document.addEventListener("tw:open-settings", () => settingsButton.click());
  settingsButton.addEventListener("click", () => {
    bookScreen.classList.add("hidden");
    lockScreen.classList.add("hidden");
    settingsScreen.classList.remove("hidden");
  });
  backButton.addEventListener("click", () => {
    settingsScreen.classList.add("hidden");
    bookScreen.classList.remove("hidden");
  });

  pair.replaceChildren(heading, bookScreen, settingsScreen, lockScreen);

  // Auth may finish before this deferred script has attached its listeners.
  // Reconcile from the explicit state written by showActivePair instead of
  // depending on a one-time event that could already have fired.
  if (!pair.classList.contains("hidden")) {
    if (pair.dataset.privacyLocked === "true") {
      document.dispatchEvent(new Event("tw:privacy-lock-show"));
    } else if (pair.dataset.privacyLocked === "false") {
      showDiaryBook();
    } else if (pair.dataset.privacyLocked === "pin-required") {
      document.dispatchEvent(new Event("tw:privacy-pin-required"));
    } else if (pair.dataset.privacyLocked === "key-missing") {
      document.dispatchEvent(new Event("tw:privacy-key-missing"));
    } else {
      heading.classList.add("hidden");
      bookScreen.classList.add("hidden");
      lockScreen.classList.add("hidden");
    }
  }

  // The diary book, not the account settings, is the default signed-in screen.
  function syncOpenState() {
    const signedInDiary = $("diary")?.classList.contains("show");
    document.body.classList.toggle("open-book", Boolean(signedInDiary && !pair.classList.contains("hidden")));
  }
  new MutationObserver(syncOpenState).observe(pair, { attributes: true, attributeFilter: ["class"] });
  new MutationObserver(syncOpenState).observe($("diary"), { attributes: true, attributeFilter: ["class"] });
  syncOpenState();
})();