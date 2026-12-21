// The public page where a visitor picks a free time. Times are shown in the visitor's own time zone.
(async () => {
  const { $, esc, api } = CRM;
  let info;
  try { info = await api("bookingInfo"); } catch (e) { $("box").innerHTML = `<div class="card empty"><h2>${esc(e.message)}</h2></div>`; return; }
  document.title = info.title;
  const day = (iso) => new Date(iso).toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" });
  const hour = (iso) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const days = [...new Set(info.slots.map(day))];
  let chosen = "";
  const draw = () => {
    $("box").innerHTML = `<div class="card"><h2>${esc(info.title)}</h2><p class="mut">${info.minutes} minutes${info.note ? ` · ${esc(info.note)}` : ""}</p>
      ${days.length ? days.map((d) => `<h3>${esc(d)}</h3><div class="bar">${info.slots.filter((s) => day(s) === d).map((s) => `<button type="button" class="${s === chosen ? "btn" : "btn ghost"}" data-at="${esc(s)}">${hour(s)}</button>`).join("")}</div>`).join("") : "<p>No free times right now. Please check back soon.</p>"}</div>
      ${chosen ? `<form class="card" id="bk"><h3>${esc(day(chosen))}, ${hour(chosen)}</h3>
        <label>Your name<input name="name" required maxlength="120"></label><label>Email<input name="email" type="email" required maxlength="200"></label>
        <label>Anything we should know? (optional)<textarea name="note" rows="3" maxlength="1000"></textarea></label>
        <label class="hp" aria-hidden="true">Leave this empty<input name="website" tabindex="-1" autocomplete="off"></label>
        <label class="check"><input type="checkbox" name="consent" required> I agree that my details are stored so that I can be contacted about this meeting.</label>
        <button class="btn">Book this time</button><div class="warn" id="msg" role="alert"></div></form>` : ""}`;
  };
  $("box").addEventListener("click", (e) => { const b = e.target.closest("[data-at]"); if (b) { chosen = b.dataset.at; draw(); $("bk")?.scrollIntoView({ block: "center" }); } });
  $("box").addEventListener("submit", async (e) => {
    e.preventDefault();
    const { consent, ...v } = Object.fromEntries(new FormData(e.target));
    e.submitter.disabled = true;
    try {
      await api("bookSlot", { ...v, at: chosen, consent: !!consent });
      $("box").innerHTML = `<div class="card empty"><h2>You are booked</h2><p>${esc(day(chosen))}, ${hour(chosen)}. A calendar invitation is on its way to your email.</p></div>`;
    } catch (err) { $("msg").textContent = err.message; e.submitter.disabled = false; }
  });
  draw();
})();
