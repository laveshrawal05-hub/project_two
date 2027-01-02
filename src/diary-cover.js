(() => {
  const auth = document.getElementById("auth");
  if (!auth) return;
  const el = (tag, cls, text = "") => { const n = document.createElement(tag); n.className = cls; n.textContent = text; return n; };
  const hour = new Date().getHours();
  const hello = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  auth.prepend(el("p", "tw-greet", `${hello} ♡ your diary missed you.`));
  const calm = matchMedia("(prefers-reduced-motion:reduce)").matches;
  auth.addEventListener("pointerdown", e => {
    if (calm || e.target.closest("button,input,textarea,summary,a,#tw-cover")) return;
    const d = el("span", "tw-doodle", ["♡", "✿", "✧"][Math.floor(Math.random() * 3)]);
    d.style.left = e.clientX - 10 + "px"; d.style.top = e.clientY - 20 + "px";
    document.body.append(d); setTimeout(() => d.remove(), 2000);
  });
  try { if (sessionStorage.getItem("tw-opened")) return; } catch {}
  const lines = ["Tell them the small thing. It is often the big thing.", "Someone is glad you exist today.", "Ink first, overthinking later.", "Save one moment before it slips away.", "Two hearts, one page, no hurry.", "Say thank you for something tiny.", "Write what you would whisper."];
  const cover = el("div", ""); cover.id = "tw-cover";
  const book = el("div", "tw-book");
  const front = el("button", "tw-front"); front.type = "button";
  const lock = el("i", "", "🔒");
  front.append(lock, el("b", "", "Two Worlds"), el("span", "", /invite/i.test(location.href) ? "A letter is waiting for you 💌" : "Tap to open our diary"));
  const ribbon = el("button", "tw-ribbon"); ribbon.type = "button"; ribbon.setAttribute("aria-label", "Pull the ribbon for today's note");
  const note = el("p", "tw-note", "Pull the ribbon ✨"); note.setAttribute("aria-live", "polite");
  ribbon.addEventListener("click", () => { note.textContent = lines[Math.floor(Date.now() / 864e5) % lines.length]; });
  front.addEventListener("click", () => {
    lock.textContent = "🔓";
    try { sessionStorage.setItem("tw-opened", "1"); } catch {}
    setTimeout(() => cover.classList.add("open"), calm ? 0 : 350);
    setTimeout(() => cover.remove(), calm ? 50 : 1600);
  }, { once: true });
  if (!calm) cover.addEventListener("pointermove", e => {
    book.style.setProperty("--ry", (e.clientX / innerWidth - 0.5) * 16 + "deg");
    book.style.setProperty("--rx", (0.5 - e.clientY / innerHeight) * 10 + "deg");
  });
  book.append(el("div", "tw-paper"), front, ribbon, note);
  cover.append(book); auth.append(cover);
})();
