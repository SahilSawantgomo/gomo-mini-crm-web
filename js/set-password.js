// Opened from the invitation or password reset email.
(() => {
  const { $, api } = CRM;
  const invite = new URLSearchParams(location.hash.slice(1)).get("token");
  api("checkLink", { invite }).then((d) => { $("who").textContent = d.email; $("go").disabled = false; })
    .catch((e) => ($("msg").textContent = `${e.message}. Ask your admin for a new one, or use Forgot password.`));
  $("form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const password = $("password").value;
    if (password !== $("confirm").value) return ($("msg").textContent = "The passwords do not match.");
    try {
      await api("setPassword", { invite, password });
      $("form").innerHTML = '<h1>Password saved</h1><p>You can sign in now.</p><a class="btn" href="index.html">Go to sign in</a>';
    } catch (err) { $("msg").textContent = err.message; }
  });
})();
