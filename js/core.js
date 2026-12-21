// Shared helpers and the connection to the backend. The session token is cleared when the tab closes.
window.CRM = (() => {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  // An optional action, such as ["Undo", fn], shows as a button and keeps the message up a little longer.
  const toast = (message, action) => {
    $("toast")?.remove();
    const t = document.body.appendChild(Object.assign(document.createElement("div"), { id: "toast", textContent: message }));
    t.setAttribute("role", "status");
    if (action) {
      const b = Object.assign(document.createElement("button"), { type: "button", textContent: action[0], className: "toast-act" });
      b.addEventListener("click", () => { t.remove(); action[1](); });
      t.append(" ", b);
    }
    setTimeout(() => t.remove(), action ? 9000 : 4500);
  };
  let waiting = 0;
  const busy = (n) => { waiting += n; document.documentElement.classList.toggle("busy", waiting > 0); };
  // CRM.fresh holds the up-to-date data that arrives with the answer to a save.
  const crm = { $, esc, toast, api, fresh: null };
  async function api(action, input = {}) {
    let out;
    busy(1);
    try {
      // text/plain keeps this a "simple" request, which Apps Script can answer across domains.
      const res = await fetch(window.CRM_CONFIG.api, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ action, token: sessionStorage.getItem("crm_token"), input, reload: true }) });
      out = await res.json();
    } catch {
      throw new Error("Could not reach the server");
    } finally {
      busy(-1);
    }
    crm.fresh = out.db || null;
    if (out.error) throw new Error(out.error);
    return out.data;
  }
  return crm;
})();
