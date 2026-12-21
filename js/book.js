// Public booking page: pick a day on the calendar, pick a time, enter details, done. Times show in the visitor's own time zone.
(async () => {
  const { $, esc, api } = CRM;
  let info;
  try { info = await api("bookingInfo"); } catch (e) {
    $("box").innerHTML = `<div class="shell"><div class="right"><div class="empty"><div class="big">🗓️</div><h2>${esc(e.message)}</h2><p class="sub">Please check back a little later.</p></div></div></div>`; return;
  }
  document.title = info.title;
  const key = (d) => d.toLocaleDateString("en-CA");
  const byDay = {};
  info.slots.forEach((s) => { (byDay[key(new Date(s))] ||= []).push(s); });
  const dayKeys = Object.keys(byDay).sort();
  const todayKey = key(new Date());
  const first = dayKeys[0] ? new Date(dayKeys[0] + "T12:00:00") : new Date();
  const lastD = dayKeys.length ? new Date(dayKeys[dayKeys.length - 1] + "T12:00:00") : first;
  const s = { y: first.getFullYear(), m: first.getMonth(), date: dayKeys[0] || "", at: "", step: 1, h12: true, err: "" };
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || info.zone;
  const longDay = (k) => new Date(k + "T12:00:00").toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" });
  const hour = (iso) => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit", hour12: s.h12 });
  const initials = info.title.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "G";
  const monthMin = first.getFullYear() * 12 + first.getMonth(), monthMax = lastD.getFullYear() * 12 + lastD.getMonth();

  const calendar = () => {
    const first1 = new Date(s.y, s.m, 1), pad = (first1.getDay() + 6) % 7, days = new Date(s.y, s.m + 1, 0).getDate();
    const cur = s.y * 12 + s.m;
    let cells = ["M", "T", "W", "T", "F", "S", "S"].map((d) => `<div class="dw">${d}</div>`).join("") + '<span class="x"></span>'.repeat(pad);
    for (let d = 1; d <= days; d++) {
      const k = `${s.y}-${String(s.m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`, free = byDay[k];
      cells += free ? `<button type="button" class="free${k === s.date ? " sel" : ""}${k === todayKey ? " today" : ""}" data-day="${k}" title="${free.length} free time${free.length > 1 ? "s" : ""}">${d}</button>` : `<button type="button" disabled class="${k === todayKey ? "today" : ""}">${d}</button>`;
    }
    return `<div class="cal-h"><button type="button" data-mv="-1" aria-label="Previous month" ${cur <= monthMin ? "disabled" : ""}>‹</button><b>${new Date(s.y, s.m, 1).toLocaleDateString([], { month: "long", year: "numeric" })}</b><button type="button" data-mv="1" aria-label="Next month" ${cur >= monthMax ? "disabled" : ""}>›</button></div><div class="grid">${cells}</div>`;
  };
  const steps = () => ["Choose time", "Your info", "Confirmed"].map((t, i) => `<div class="step ${s.step === i + 1 ? "on" : s.step > i + 1 ? "done" : ""}"><i>${s.step > i + 1 ? "✓" : i + 1}</i>${t}</div>`).join("");
  const times = () => {
    const list = byDay[s.date] || [], part = (h) => (h < 12 ? "Morning" : h < 17 ? "Afternoon" : "Evening");
    let out = "", last = "", n = 0;
    list.forEach((t) => {
      const p = part(new Date(t).getHours());
      if (p !== last) { out += `<div class="part">${p}</div>`; last = p; }
      out += `<button type="button" data-at="${esc(t)}" class="${t === s.at ? "sel" : ""}" style="animation-delay:${Math.min(n++ * 25, 400)}ms">${hour(t)}</button>`;
    });
    return out;
  };
  const left = () => `<div class="left"><img class="logo" src="assets/logo.svg" alt="GO MO Group"><div class="host"><div class="av">${esc(initials)}</div><h1>${esc(info.title)}</h1></div>
    <div class="pills"><span class="pill">⏱ ${info.minutes} min</span><span class="pill">🎥 Calendar invite</span></div>${info.note ? `<p class="note">${esc(info.note)}</p>` : ""}
    ${calendar()}<div class="zone">🌍 Times shown in ${esc(zone)}</div>
    ${s.at ? `<div class="pick"><b>${esc(longDay(s.date))}</b>${hour(s.at)} · ${info.minutes} min</div>` : ""}</div>`;
  const right = () => {
    if (!dayKeys.length) return `<div class="empty"><div class="big">⏳</div><h2>No free times right now</h2><p class="sub">Please check back soon.</p></div>`;
    if (s.step === 2) return `<button class="back" type="button" data-back>← Change time</button><h2>Your details</h2><p class="sub">${esc(longDay(s.date))} at ${hour(s.at)}</p>
      <form class="fm" id="bk"><label>Your name<input name="name" required maxlength="120" autocomplete="name"></label><label>Email<input name="email" type="email" required maxlength="200" autocomplete="email"></label>
      <label>Anything we should know? (optional)<textarea name="note" rows="3" maxlength="1000"></textarea></label>
      <label class="hp" aria-hidden="true">Leave this empty<input name="website" tabindex="-1" autocomplete="off"></label>
      <label class="check"><input type="checkbox" name="consent" required><span>I agree that my details are stored so that I can be contacted about this meeting.</span></label>
      <div class="err" id="msg" role="alert">${esc(s.err)}</div><div><button class="btn">Book this time</button></div></form>`;
    return `<h2>What time works best?</h2><p class="sub">${esc(longDay(s.date))} · ${(byDay[s.date] || []).length} free</p>
      <div class="tools"><span>Clock</span><span class="seg"><button type="button" data-h="1" class="${s.h12 ? "on" : ""}">12h</button><button type="button" data-h="0" class="${s.h12 ? "" : "on"}">24h</button></span></div>
      <div class="times">${times()}</div><div class="go"><span class="sub" style="margin:0">${s.at ? "Selected " + hour(s.at) : "Pick a time to continue"}</span><button type="button" class="btn" data-next ${s.at ? "" : "disabled"}>Continue →</button></div>`;
  };
  const draw = () => {
    if (s.step === 3) return;
    const keepScroll = document.querySelector(".times")?.scrollTop || 0;
    $("box").innerHTML = `<div class="steps">${steps()}</div><div class="shell">${left()}<div class="right">${right()}</div></div>`;
    const t = document.querySelector(".times"); if (t) t.scrollTop = keepScroll;
  };
  const confetti = () => {
    const c = ["#0176d3", "#00deff", "#bd27f6", "#eeff41", "#16a34a", "#ff7a45"];
    for (let i = 0; i < 60; i++) { const e = document.createElement("i"); e.className = "cf"; e.style.cssText = `left:${Math.random() * 100}vw;background:${c[i % 6]};animation-duration:${1.8 + Math.random() * 1.6}s;animation-delay:${Math.random() * .5}s`; document.body.appendChild(e); setTimeout(() => e.remove(), 4500); }
  };
  const calLink = () => {
    const f = (d) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d+/, ""), a = new Date(s.at), b = new Date(a.getTime() + info.minutes * 60000);
    return "https://calendar.google.com/calendar/render?action=TEMPLATE&text=" + encodeURIComponent(info.title) + "&dates=" + f(a) + "/" + f(b);
  };
  $("box").addEventListener("click", (e) => {
    const t = e.target.closest("button"); if (!t) return;
    if (t.dataset.mv) { const n = s.y * 12 + s.m + Number(t.dataset.mv); s.y = Math.floor(n / 12); s.m = n % 12; draw(); }
    else if (t.dataset.day) { s.date = t.dataset.day; s.at = ""; s.step = 1; draw(); }
    else if (t.dataset.at) { s.at = t.dataset.at; draw(); }
    else if (t.dataset.h) { s.h12 = t.dataset.h === "1"; draw(); }
    else if (t.hasAttribute("data-next") && s.at) { s.step = 2; s.err = ""; draw(); document.querySelector("[name=name]")?.focus(); }
    else if (t.hasAttribute("data-back")) { s.step = 1; draw(); }
  });
  $("box").addEventListener("submit", async (e) => {
    e.preventDefault();
    const { consent, ...v } = Object.fromEntries(new FormData(e.target));
    e.submitter.disabled = true; e.submitter.textContent = "Booking…";
    try {
      await api("bookSlot", { ...v, at: s.at, consent: !!consent });
      s.step = 3;
      $("box").innerHTML = `<div class="steps">${steps()}</div><div class="shell">${left().replace(/<div class="cal-h">[\s\S]*?<div class="zone">/, '<div class="zone">')}<div class="right"><div class="done">
        <svg class="tick" viewBox="0 0 84 84"><circle cx="42" cy="42" r="40"/><path d="M24 44l12 12 24-28"/></svg><h2>You are booked!</h2>
        <div class="when"><b>${esc(longDay(s.date))}</b>${hour(s.at)} · ${info.minutes} min</div>
        <p class="sub">A calendar invitation is on its way to your email.</p><a class="btn" style="display:inline-block;text-decoration:none" target="_blank" rel="noopener noreferrer" href="${calLink()}">Add to my Google Calendar</a></div></div></div>`;
      confetti();
    } catch (err) { s.err = err.message; draw(); }
  });
  draw();
})();
