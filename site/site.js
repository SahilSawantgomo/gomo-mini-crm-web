(function () {
  "use strict";
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  // mobile menu
  const bg = $("[data-burger]"), menu = $("#menu");
  if (bg) {
    const set = (o) => { menu.classList.toggle("open", o); bg.setAttribute("aria-expanded", String(o)); bg.setAttribute("aria-label", o ? "Close menu" : "Open menu"); };
    bg.addEventListener("click", () => set(!menu.classList.contains("open")));
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && menu.classList.contains("open")) { set(false); bg.focus(); } });
    $$("#menu a").forEach((a) => a.addEventListener("click", () => set(false)));
  }
  const st = $(".stick");
  if (st) { const t = () => st.classList.toggle("on", scrollY > 600); addEventListener("scroll", t, { passive: true }); t(); }
  // screenshots: show a skeleton until the picture has loaded
  $$(".frame img").forEach((im) => {
    const done = () => im.closest(".frame").classList.add("ld");
    im.complete && im.naturalWidth ? done() : (im.addEventListener("load", done), im.addEventListener("error", done));
  });
  // forms: sign-up and contact both file a request for the admin to review
  const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  $$("form[data-form]").forEach((f) => f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const msg = $(".msg", f), b = $("button", f), name = f.elements.full_name, mail = f.elements.email;
    msg.className = "msg"; msg.textContent = "";
    [name, mail].forEach((i) => i.removeAttribute("aria-invalid"));
    const bad = !name.value.trim() ? [name, "Add your name so we know who to reply to."] : !EMAIL.test(mail.value.trim()) ? [mail, "That email address does not look right. Check it and try again."] : !f.elements.consent.checked ? [f.elements.consent, "Tick the box so we may store your details."] : null;
    if (bad) { bad[0].setAttribute("aria-invalid", "true"); bad[0].focus(); msg.className = "msg err"; msg.textContent = bad[1]; return; }
    if (!window.CRM) { msg.className = "msg err"; msg.textContent = "The form could not load. Refresh the page and try again."; return; }
    b.disabled = true; f.classList.add("busy"); $(".bt", b).textContent = "Sending";
    try {
      await CRM.api("requestAccess", { full_name: name.value.trim(), email: mail.value.trim(), kind: f.dataset.form });
      f.reset(); msg.className = "msg ok";
      msg.textContent = f.dataset.form === "signup" ? "Request received. Check your inbox for a confirmation. We will email you again when you are approved." : "Thanks. We will be in touch soon.";
    } catch (err) { msg.className = "msg err"; msg.textContent = (err && err.message) || "Something went wrong. Try again in a minute."; }
    b.disabled = false; f.classList.remove("busy"); $(".bt", b).textContent = f.dataset.form === "contact" ? "Send" : "Request my free workspace";
  }));
})();
