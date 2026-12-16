// Add to your own website to copy enquiries into the CRM. Mark the form with data-crm.
// Nothing is sent unless the form's "consent" checkbox is ticked.
(() => {
  const me = document.currentScript, { api, form } = me.dataset;
  document.addEventListener("submit", (e) => {
    const f = e.target;
    if (!f.matches("form[data-crm]") || !f.elements.consent?.checked) return;
    const values = {};
    ["email", "first_name", "last_name", "company", "phone", "message"].forEach((k) => { if (f.elements[k]) values[k] = f.elements[k].value; });
    // keepalive lets the request finish even while the page moves on
    fetch(api, { method: "POST", mode: "no-cors", keepalive: true, headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "submitForm", input: { id: form, values, consent: true } }) }).catch(() => {});
  }, true);
})();
