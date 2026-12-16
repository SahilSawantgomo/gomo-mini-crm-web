// Used by index.html (team sign-in) and admin.html (admin sign-in).
(() => {
  const { $, api } = CRM;
  const adminPage = document.body.dataset.portal === "admin";
  // Runs either kind of sign-in and opens the CRM.
  async function enter(action, input) {
    $("msg").textContent = "";
    $("go").disabled = true;
    try {
      const data = await api(action, { ...input, app: true });
      sessionStorage.removeItem("crm_boot");
      sessionStorage.setItem("crm_token", data.token);
      if (adminPage && data.user.role !== "admin") {
        await api("signOut");
        sessionStorage.removeItem("crm_token");
        throw new Error("This account does not have admin access.");
      }
      // Keep what just arrived, so the next page opens without waiting for the server again.
      try { sessionStorage.setItem("crm_boot", JSON.stringify({ me: data.me, db: data.db })); } catch {}
      location.href = "app.html";
    } catch (err) {
      $("msg").textContent = err.message;
      $("go").disabled = false;
    }
  }
  $("form").addEventListener("submit", (e) => {
    e.preventDefault();
    enter("login", { email: $("email").value.trim(), password: $("password").value });
  });

  // The Google button appears only once an admin has set up a Google client id.
  api("loginConfig").then(({ google: clientId }) => {
    if (!clientId) return;
    const script = Object.assign(document.createElement("script"), { src: "https://accounts.google.com/gsi/client", async: true });
    script.onload = () => {
      window.google.accounts.id.initialize({ client_id: clientId, callback: (r) => enter("googleLogin", { credential: r.credential }) });
      $("gbox").hidden = false;
      window.google.accounts.id.renderButton($("gbtn"), { theme: "outline", size: "large", width: 320, text: "continue_with" });
    };
    document.head.appendChild(script);
  }).catch(() => {});

  $("ask")?.addEventListener("click", () => { $("request").hidden = !$("request").hidden; });
  $("request")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const button = e.submitter;
    button.disabled = true;
    try {
      await api("requestAccess", Object.fromEntries(new FormData(e.target)));
      e.target.innerHTML = "<p>Thank you. If approved, you will get an email with a link to set your password. You can then also sign in with Google, if it is switched on.</p>";
    } catch (err) { $("askMsg").textContent = err.message; button.disabled = false; }
  });
  $("forgot").addEventListener("click", async () => {
    const email = $("email").value.trim();
    if (!email) return ($("msg").textContent = "Type your email first, then press this again.");
    try {
      await api("forgot", { email });
      $("msg").textContent = "If that email has access, a reset link is on its way.";
    } catch (err) { $("msg").textContent = err.message; }
  });
})();
