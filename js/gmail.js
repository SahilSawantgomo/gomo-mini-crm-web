// Sends email from the signed-in person's OWN Gmail, straight from their browser.
// The CRM owner's mailbox is never used for anyone else. The access token stays in memory only,
// is limited to "send email" (the CRM cannot read the inbox), and is checked to belong to the person's own address.
CRM.gmail = (() => {
  const SCOPE = "https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/userinfo.email";
  const state = { token: "", expires: 0, account: "" };
  let clientId = "";
  const loadScript = () => new Promise((ok, no) => {
    if (window.google?.accounts?.oauth2) return ok();
    const s = Object.assign(document.createElement("script"), { src: "https://accounts.google.com/gsi/client", async: true });
    s.onload = ok;
    s.onerror = () => no(new Error("Could not load Google sign-in. Check your connection and try again."));
    document.head.appendChild(s);
  });
  const utf8 = (s) => { let bin = ""; new TextEncoder().encode(s).forEach((b) => (bin += String.fromCharCode(b))); return btoa(bin); };
  const header = (s) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${utf8(s)}?=`);
  /** The message as Gmail's API wants it: base64url of the raw email. */
  function raw(to, subject, body, html) {
    const wrap = (t) => utf8(String(t).replace(/\r?\n/g, "\r\n")).replace(/.{1,76}/g, "$&\r\n");
    const head = [`To: ${to}`, `Subject: ${header(String(subject).replace(/[\r\n]+/g, " "))}`, "MIME-Version: 1.0"];
    let lines;
    if (html) { // plain text and HTML together, so the email works everywhere and can record an open
      const b = "gomo_" + Math.random().toString(36).slice(2);
      lines = [...head, `Content-Type: multipart/alternative; boundary="${b}"`, "", `--${b}`, 'Content-Type: text/plain; charset="UTF-8"', "Content-Transfer-Encoding: base64", "", wrap(body),
        `--${b}`, 'Content-Type: text/html; charset="UTF-8"', "Content-Transfer-Encoding: base64", "", wrap(html), `--${b}--`];
    } else lines = [...head, 'Content-Type: text/plain; charset="UTF-8"', "Content-Transfer-Encoding: base64", "", wrap(body)];
    return btoa(lines.join("\r\n")).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  async function warm() { // get everything ready so the Google window opens at once when the person presses Send
    if (!clientId) clientId = (await CRM.api("loginConfig")).google || "";
    if (clientId) await loadScript();
  }
  const valid = () => state.token && Date.now() < state.expires;
  /** Opens Google's own window once, so the person signs in with their own Gmail. */
  async function connect(expected) {
    if (!clientId) {
      clientId = (await CRM.api("loginConfig")).google || "";
      if (!clientId) throw new Error("Google sign-in is not set up for this CRM yet. Ask the CRM owner.");
    }
    await loadScript();
    const grant = await new Promise((ok, no) => {
      window.google.accounts.oauth2.initTokenClient({
        client_id: clientId, scope: SCOPE, login_hint: expected,
        callback: (r) => (r.error ? no(new Error(r.error === "access_denied" ? "Gmail was not allowed. Press Connect again and tick the box that lets the CRM send email." : `Google said: ${r.error}`)) : ok(r)),
        error_callback: () => no(new Error("The Google window was closed before Gmail was connected.")),
      }).requestAccessToken({ prompt: state.account ? "" : "consent" });
    });
    if (!window.google.accounts.oauth2.hasGrantedAllScopes(grant, ...SCOPE.split(" "))) throw new Error("Please allow both boxes, so the CRM can send email as you.");
    const who = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", { headers: { Authorization: `Bearer ${grant.access_token}` } }).then((r) => r.json()).catch(() => ({}));
    const email = String(who.email || "").toLowerCase();
    if (!email || (expected && email !== String(expected).toLowerCase())) {
      window.google.accounts.oauth2.revoke(grant.access_token, () => {});
      throw new Error(`That was ${email || "another account"}. Sign in with your own address, ${expected}.`);
    }
    Object.assign(state, { token: grant.access_token, expires: Date.now() + (Number(grant.expires_in) - 90) * 1000, account: email });
    return email;
  }
  /** Sends one at a time and stops at the first problem; returns who was sent to. */
  async function send(messages) {
    const sent = [];
    for (const m of messages) {
      let res;
      try {
        res = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", { method: "POST", headers: { Authorization: `Bearer ${state.token}`, "Content-Type": "application/json" }, body: JSON.stringify({ raw: raw(m.to, m.subject, m.body, m.html) }) });
      } catch { return { sent, error: "Could not reach Gmail" }; }
      if (!res.ok) {
        const e = (await res.json().catch(() => ({}))).error || {};
        if (res.status === 401) Object.assign(state, { token: "", expires: 0 });
        const text = res.status === 401 ? "Your Gmail connection ended. Press Connect again." : /has not been used|disabled/i.test(e.message || "") ? "The Gmail API is not switched on for this CRM yet. Ask the CRM owner." : e.message || `Gmail refused (${res.status})`;
        return { sent, error: text };
      }
      sent.push(m.contact_id || "");
    }
    return { sent };
  }
  return { connect, send, valid, warm, account: () => (valid() ? state.account : ""), forget: () => { if (state.token) window.google?.accounts.oauth2.revoke(state.token, () => {}); Object.assign(state, { token: "", expires: 0, account: "" }); },
    ensure: async (expected) => { if (!valid()) await connect(expected); } };
})();
