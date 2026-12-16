// The public enquiry form that can be linked to or shown inside any website.
(async () => {
  const { $, esc, api } = CRM;
  const id = new URLSearchParams(location.hash.slice(1)).get("f");
  const labels = { first_name: "First name", last_name: "Last name", company: "Company", phone: "Phone", message: "Message" };
  const limits = { first_name: 80, last_name: 80, company: 120, phone: 40, message: 1000 };
  let info;
  try { info = await api("formInfo", { id }); } catch (e) { $("box").innerHTML = `<div class="card empty">${esc(e.message)}</div>`; return; }
  document.title = info.name;
  $("box").innerHTML = `<form class="card" id="lead"><h2>${esc(info.name)}</h2>
    <label>Email<input name="email" type="email" required maxlength="200"></label>
    ${info.fields.filter((k) => labels[k]).map((k) => `<label>${labels[k]}${k === "message" ? `<textarea name="${k}" rows="4" maxlength="${limits[k]}"></textarea>` : `<input name="${k}" maxlength="${limits[k]}">`}</label>`).join("")}
    <label class="hp" aria-hidden="true">Leave this empty<input name="website" tabindex="-1" autocomplete="off"></label>
    <label class="check"><input type="checkbox" name="consent" required> I agree that my details are stored so that I can be contacted.</label>
    <button class="btn">Send</button><div class="warn" id="msg" role="alert"></div></form>`;
  $("lead").addEventListener("submit", async (e) => {
    e.preventDefault();
    const { consent, website, ...values } = Object.fromEntries(new FormData(e.target));
    e.submitter.disabled = true;
    try {
      const r = await api("submitForm", { id, values, consent: !!consent, website });
      $("box").innerHTML = `<div class="card empty"><h2>${esc(r.thanks)}</h2></div>`;
    } catch (err) { $("msg").textContent = err.message; e.submitter.disabled = false; }
  });
})();
