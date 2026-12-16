// Shared helpers and the connection to the backend. The session token is cleared when the tab closes.
window.CRM = (() => {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const toast = (message) => {
    $("toast")?.remove();
    const t = document.body.appendChild(Object.assign(document.createElement("div"), { id: "toast", textContent: message }));
    t.setAttribute("role", "status");
    setTimeout(() => t.remove(), 4500);
  };
  async function api(action, input = {}) {
    let out;
    try {
      // text/plain keeps this a "simple" request, which Apps Script can answer across domains.
      const res = await fetch(window.CRM_CONFIG.api, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ action, token: sessionStorage.getItem("crm_token"), input }) });
      out = await res.json();
    } catch {
      throw new Error("Could not reach the server");
    }
    if (out.error) throw new Error(out.error);
    return out.data;
  }
  return { $, esc, toast, api };
})();
