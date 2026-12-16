// Used by index.html (team sign-in) and admin.html (admin sign-in).
(() => {
  const { $, api } = CRM;
  const adminPage = document.body.dataset.portal === "admin";
  $("form").addEventListener("submit", async (e) => {
    e.preventDefault();
    $("msg").textContent = "";
    $("go").disabled = true;
    try {
      const data = await api("login", { email: $("email").value.trim(), password: $("password").value, app: true });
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
