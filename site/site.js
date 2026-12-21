// Menu button, sign-up and contact forms. Page text may be replaced by text saved in the CRM (data-k keys).
(() => {
  document.querySelector("[data-burger]")?.addEventListener("click", () => document.querySelector(".nav").classList.toggle("open"));
  document.querySelectorAll("form[data-form]").forEach((f) => f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const msg = f.querySelector(".msg"), b = f.querySelector("button"), v = Object.fromEntries(new FormData(f));
    msg.className = "msg"; msg.textContent = ""; b.disabled = true;
    try {
      await CRM.api("requestAccess", { full_name: v.full_name, email: v.email });
      f.reset(); msg.className = "msg ok";
      msg.textContent = f.dataset.form === "signup" ? "Thank you! We will email you when your workspace is ready." : "Thank you! We will be in touch soon.";
    } catch (err) { msg.className = "msg err"; msg.textContent = err.message; }
    b.disabled = false;
  }));
})();
