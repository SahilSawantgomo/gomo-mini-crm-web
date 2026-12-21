// Used by index.html (team sign-in) and admin.html (admin sign-in).
(() => {
  const { $, api } = CRM;
  const adminPage = document.body.dataset.portal === "admin";
  let challenge = "";
  const store = { get: () => { try { return localStorage.getItem("crm_device") || ""; } catch { return ""; } }, set: (v) => { try { localStorage.setItem("crm_device", v); } catch {} } };
  const label = () => { const u = navigator.userAgent; return `${/Edg\//.test(u) ? "Edge" : /Firefox/.test(u) ? "Firefox" : /Chrome/.test(u) ? "Chrome" : /Safari/.test(u) ? "Safari" : "A browser"} on ${/Windows/.test(u) ? "Windows" : /Android/.test(u) ? "Android" : /iPhone|iPad/.test(u) ? "iOS" : /Mac/.test(u) ? "Mac" : /Linux/.test(u) ? "Linux" : "a computer"}`; };
  // Opens the CRM once the person is fully signed in.
  async function finish(data) {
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
  }
  // Second step: the password (or Google) was right, now the person proves they own the email.
  function askCode(c) {
    challenge = c.challenge;
    $("form").innerHTML = `<img class="logo" src="assets/logo.svg" alt="GO MO Group"><div><div class="eye">Check your email</div><h1>Enter your code</h1></div>
      <p class="mut">We sent a 6-digit code to <b id="sentTo"></b>. It works for 10 minutes.</p>
      <label>Code<input id="code" inputmode="numeric" autocomplete="one-time-code" maxlength="7" required autofocus></label>
      <label class="check"><input type="checkbox" id="rem"> Remember this browser for 30 days, so I do not need a code here next time (only on your own device)</label>
      <button class="btn" id="go">Verify and sign in</button><button type="button" class="ghost" id="resend">Send a new code</button>
      <div class="warn" id="msg" role="alert"></div><button type="button" class="link" id="back">Back to sign in</button>`;
    $("sentTo").textContent = c.email;
    $("code").focus();
    $("back").addEventListener("click", () => location.reload());
    $("resend").addEventListener("click", async () => {
      $("msg").textContent = "";
      try { const n = await api("resendOtp", { challenge }); challenge = n.challenge; $("sentTo").textContent = n.email; $("msg").textContent = "A new code is on its way."; $("code").value = ""; }
      catch (err) { $("msg").textContent = err.message; }
    });
  }
  // Runs either kind of sign-in and opens the CRM.
  async function enter(action, input) {
    $("msg").textContent = "";
    $("go").disabled = true;
    try {
      const data = await api(action, { ...input, app: true, device: store.get() || undefined });
      if (data.otp) return askCode(data);
      await finish(data);
    } catch (err) {
      $("msg").textContent = err.message;
      $("go").disabled = false;
    }
  }
  async function verify() {
    $("msg").textContent = "";
    $("go").disabled = true;
    try {
      const data = await api("verifyOtp", { challenge, code: $("code").value.trim(), remember: $("rem").checked, label: label() });
      if (data.device) store.set(data.device);
      await finish(data);
    }
    catch (err) { $("msg").textContent = err.message; $("go").disabled = false; if (/expired|Too many/.test(err.message)) setTimeout(() => location.reload(), 2500); }
  }
  $("form").addEventListener("submit", (e) => {
    e.preventDefault();
    if (challenge) verify();
    else enter("login", { email: $("email").value.trim(), password: $("password").value });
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
