import pathlib
pathlib.Path('src/diary-book.js').write_text(r'''// Two-page diary with stickers. Only rearranges existing nodes; keys and encryption are untouched.
(() => {
const $ = id => document.getElementById(id);
const PICS = ["duo","together","waiting","inbox","oops"], EMOJI = ["💗","💌","🌸","🧸","🍓","✨","😘","🥺","😂","🫶"];
const el = (tag, props) => Object.assign(document.createElement(tag), props);
document.head.append(el("style", { textContent: `
@import url(https://fonts.googleapis.com/css2?family=Kalam:wght@400;700&display=swap);
body.open-book .intro{display:none} body.open-book main{display:block}
body.open-book .card{max-width:none;background:none;border:0;box-shadow:none;padding:0} body.open-book .shell{width:min(1120px,96vw)}
.book{display:grid;grid-template-columns:2fr 3fr;background:#6b2f55;padding:14px;border-radius:12px 22px 22px 12px;box-shadow:0 20px 50px #4b1f3a55}
.pg{position:relative;overflow:hidden;min-width:0;padding:24px 22px 60px;color:#432b39;background:repeating-linear-gradient(#0000 0 31px,#dbe7f8 31px 32px) #fffdfe;font-family:Kalam,cursive}
.pg input,.pg textarea,.pg button{font-family:inherit}
.pl{border-radius:6px 0 0 6px;box-shadow:inset -20px 0 22px -18px #6b2f5580}
.pr{border-radius:0 14px 14px 0;padding-left:42px;box-shadow:inset 20px 0 22px -18px #6b2f5580}
.pr::before{content:"";position:absolute;inset:0 auto 0 28px;width:2px;background:#f29bb4}
.tray{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}
.tray button{width:46px;height:46px;padding:2px;font-size:24px;background:#fff;border:1px dashed #c95a82;border-radius:10px} .tray img{width:100%}
.st{position:absolute;z-index:2;width:64px;font-size:40px;text-align:center;transform:translate(-50%,-50%) rotate(-6deg);filter:drop-shadow(0 2px 2px #0003)}
.placing .pg{cursor:copy;outline:2px dashed #c95a82;outline-offset:-6px}
.record-card[hidden]{display:none!important}
@media(max-width:800px){.book{grid-template-columns:1fr;padding:8px;gap:8px}.pr{order:-1}.pl,.pr{border-radius:10px;box-shadow:none}}
`}));
const pair = $("activePair"), records = $("records"), form = $("recordForm");
const L = el("div",{className:"pg pl"}), R = el("div",{className:"pg pr"}), book = el("div",{className:"book"});
const tray = el("details",{innerHTML:'<summary>🎀 Stickers: tap one, then tap the page</summary><div class="tray">' +
  PICS.map(s=>`<button type="button" data-s="${s}"><img src="assets/stickers/${s}.svg" alt="${s} sticker"></button>`).join("") +
  EMOJI.map(s=>`<button type="button" data-s="${s}">${s}</button>`).join("") + "</div>"});
R.append(pair.querySelector(".record-tabs"), tray, form, $("refreshRecords").closest(".action-row"), records, $("photoPanel"));
L.append(...pair.childNodes);
book.append(L, R); pair.append(book);

let armed = "";
function save(body) {
  const button = $("saveRecord"), title = $("recordTitle"), text = $("recordBody");
  if (button.disabled) return;
  const draft = [title.value, text.value];
  const putBack = () => { [title.value, text.value] = draft; };
  new MutationObserver((_, watch) => { if (!button.disabled) { watch.disconnect(); putBack(); } })
    .observe(button, { attributes: true });
  title.value = "Sticker"; text.value = body;
  form.requestSubmit();
  putBack();
}
book.addEventListener("click", event => {
  const pick = event.target.closest("[data-s]"), page = event.target.closest(".pg");
  if (pick) { armed = pick.dataset.s; book.classList.add("placing"); return; }
  if (!armed || !page) return;
  event.preventDefault(); event.stopPropagation();
  const box = page.getBoundingClientRect();
  save(\`::st|${armed}|${page === L ? "pl" : "pr"}|${Math.round((event.clientX - box.left) / box.width * 100)}|${Math.round(event.clientY - box.top)}\`);
  armed = ""; book.classList.remove("placing");
}, true);

function paint() {
  book.querySelectorAll(".st").forEach(node => node.remove());
  for (const card of records.querySelectorAll(".record-card")) {
    const match = /^::st\|([^|]+)\|(pl|pr)\|(\d{1,3})\|(\d{1,5})$/.exec(card.querySelector("p").textContent);
    if (!match) continue;
    card.hidden = true;
    const [, name, side, x, y] = match, pic = PICS.includes(name);
    if (!pic && !EMOJI.includes(name)) continue;
    const sticker = el(pic ? "img" : "span", pic ? { src:\`assets/stickers/${name}.svg\`, alt:name } : { textContent:name });
    sticker.className = "st";
    sticker.style.left = Math.min(+x, 100) + "%";
    sticker.style.top = Math.min(+y, (side === "pl" ? L : R).clientHeight || +y) + "px";
    const remove = card.querySelector("[data-delete-record]");
    if (remove) sticker.onclick = () => { if (confirm("Remove this sticker?")) remove.click(); };
    (side === "pl" ? L : R).append(sticker);
  }
}
new MutationObserver(paint).observe(records, { childList: true });
const open = () => document.body.classList.toggle("open-book", !pair.classList.contains("hidden"));
new MutationObserver(open).observe(pair, { attributes: true, attributeFilter: ["class"] });
open();
})();
''')
import pathlib
p = pathlib.Path("index.html"); s = p.read_text()
def sub(old, new):
    global s
    assert old in s, old
    s = s.replace(old, new)
sub('</body>', '<script src="src/diary-book.js" defer></script>\n</body>')
sub('await signInWithPopup(auth, provider);\n', 'await signInWithPopup(auth, provider);\n      $("googleLogin").disabled = false;\n')
sub('Use the same phrase as your partner.', 'Make your own phrase.')
sub('Enter the same phrase your partner made', 'Make your own recovery phrase')
sub('use the same phrase for their', 'make their own phrase for their')
sub('They use the same phrase and', 'They make their own phrase and')
p.write_text(s)
import pathlib
for f,pairs in {"index.html":[("✨ Make a phrase for us","✨ Make a phrase for me"),("Use one phrase for both of you. Send it to your partner yourself, never with the key file.","This phrase is only yours. Do not share it, and keep it away from your key file.")],
 "src/i18n.js":[("✨ Make a phrase for us\":\"✨ हमारे लिए गुप्त वाक्य बनाएँ","✨ Make a phrase for me\":\"✨ मेरे लिए गुप्त वाक्य बनाएँ"),("Use one phrase for both of you. Send it to your partner yourself, never with the key file.\":\"दोनों एक ही गुप्त वाक्य रखें। अपने साथी को खुद भेजें, की-फ़ाइल के साथ कभी नहीं।","This phrase is only yours. Do not share it, and keep it away from your key file.\":\"यह गुप्त वाक्य सिर्फ़ आपका है। किसी को न बताएँ, और की-फ़ाइल से अलग रखें।")]}.items():
    p=pathlib.Path(f); s=p.read_text()
    for a,b in pairs:
        assert a in s,a; s=s.replace(a,b)
    p.write_text(s)
