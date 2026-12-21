// MINI CRM website: menu, forms, the live pipeline demo and the product tour samples (all example data).
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const money = (n) => "$" + Math.round(n).toLocaleString("en-US");

  // menu
  const nav = $(".nav"), burger = $("[data-burger]");
  burger?.addEventListener("click", () => { const o = nav.classList.toggle("open"); burger.setAttribute("aria-expanded", o); });

  // sign-up and contact forms
  $$("form[data-form]").forEach((f) => f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const msg = $(".msg", f), b = $("button", f), v = Object.fromEntries(new FormData(f));
    msg.className = "msg"; msg.textContent = ""; b.disabled = true;
    try {
      await CRM.api("requestAccess", { full_name: v.full_name, email: v.email });
      f.reset(); msg.className = "msg ok";
      msg.textContent = f.dataset.form === "signup" ? "Request received. We will email you when your workspace is ready." : "Thanks. We will be in touch soon.";
    } catch (err) { msg.className = "msg err"; msg.textContent = err.message; }
    b.disabled = false;
  }));

  // ---------- hero: a pipeline you can drag ----------
  const demo = $("#demo");
  if (demo) {
    const STAGES = [["New", .1], ["Qualified", .25], ["Meeting", .4], ["Proposal", .6]];
    const deals = [
      { id: 1, n: "Lena Berg", c: "Northwind Freight", v: 18000, s: 0, sc: 82 }, { id: 2, n: "Omar Rahim", c: "Kite Cargo", v: 9500, s: 0, sc: 41 },
      { id: 3, n: "Mia Chen", c: "Brightloop", v: 24000, s: 1, sc: 67 }, { id: 4, n: "Jonas Ek", c: "Tidewater Marine", v: 12000, s: 1, sc: 33 },
      { id: 5, n: "Priya Nair", c: "Altra Energy", v: 31000, s: 2, sc: 74 }, { id: 6, n: "Tomas Lind", c: "Fjord Tech", v: 7200, s: 3, sc: 58 },
      { id: 7, n: "Sara Holm", c: "Ostra Group", v: 15500, s: 3, sc: 88 }];
    const cols = $("#cols"), kp = $("#kpi-p"), kf = $("#kpi-f"), kh = $("#kpi-h"), toasts = $("#toasts"), hint = $("#hint");
    const cur = { p: 0, f: 0, h: 0 };
    const tween = (el, key, to, fmt) => {
      if (calm) { el.textContent = fmt(to); cur[key] = to; return; }
      const from = cur[key], t0 = performance.now();
      const step = (t) => { const k = Math.min(1, (t - t0) / 450), v = from + (to - from) * (1 - Math.pow(1 - k, 3)); el.textContent = fmt(v); if (k < 1) requestAnimationFrame(step); else cur[key] = to; };
      requestAnimationFrame(step);
    };
    const cls = (sc) => (sc >= 70 ? "ho" : sc >= 40 ? "wa" : "");
    const render = (pulse) => {
      cols.innerHTML = STAGES.map(([name], i) => {
        const list = deals.filter((d) => d.s === i);
        return `<div class="col" data-col="${i}"><h4>${name}<span>${list.length}</span></h4>${list.map((d) => `<div class="deal${d.id === pulse ? " pulse" : ""}" data-id="${d.id}"><b>${d.n}</b><small>${d.c}</small><div class="dm"><span>${money(d.v)}</span><span class="sp ${cls(d.sc)}">${d.sc}</span></div></div>`).join("")}</div>`;
      }).join("");
      tween(kp, "p", deals.reduce((a, d) => a + d.v, 0), money);
      tween(kf, "f", deals.reduce((a, d) => a + d.v * STAGES[d.s][1], 0), money);
      tween(kh, "h", deals.filter((d) => d.sc >= 70).length, (n) => String(Math.round(n)));
    };
    const toast = (text) => {
      const t = document.createElement("div"); t.className = "toast"; t.innerHTML = "<u></u><span></span>"; t.lastChild.textContent = text;
      toasts.replaceChildren(t);
      setTimeout(() => { t.classList.add("out"); setTimeout(() => t.remove(), 400); }, 3800);
    };
    // dragging
    let drag = null;
    cols.addEventListener("pointerdown", (e) => {
      const el = e.target.closest(".deal"); if (!el) return;
      const r = el.getBoundingClientRect();
      drag = { el, id: +el.dataset.id, x: e.clientX, y: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, w: r.width, on: false };
      e.preventDefault();
    });
    window.addEventListener("pointermove", (e) => {
      if (!drag) return;
      if (!drag.on && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return;
      if (!drag.on) { drag.on = true; drag.el.classList.add("drag"); drag.el.style.width = drag.w + "px"; hint.textContent = "Drop it on a stage."; }
      drag.el.style.left = e.clientX - drag.dx + "px"; drag.el.style.top = e.clientY - drag.dy + "px";
      const over = document.elementsFromPoint(e.clientX, e.clientY).find((n) => n.classList?.contains("col"));
      $$(".col", cols).forEach((c) => c.classList.toggle("over", c === over));
    });
    window.addEventListener("pointerup", (e) => {
      if (!drag) return;
      const d = deals.find((x) => x.id === drag.id), was = drag.on;
      const over = document.elementsFromPoint(e.clientX, e.clientY).find((n) => n.classList?.contains("col"));
      drag = null; hint.textContent = "Drag a deal to another stage.";
      if (was && over && +over.dataset.col !== d.s) {
        d.s = +over.dataset.col; render(d.id);
        toast(`${d.n} moved to ${STAGES[d.s][0]}. Forecast updated.`);
      } else render();
    });
    // live events
    const EVENTS = [
      (d) => { d.sc = Math.min(99, d.sc + 4); return `${d.n} opened your email`; },
      (d) => { d.sc = Math.min(99, d.sc + 25); return `${d.n} replied. Their sequence stopped.`; },
      (d) => { d.sc = Math.min(99, d.sc + 30); if (d.s < 2) d.s = 2; return `${d.n} booked a meeting for Tuesday at 3:30 PM`; }];
    let n = 0, seen = true;
    new IntersectionObserver((en) => { seen = en[0].isIntersecting; }).observe(demo);
    const tick = () => {
      if (drag || !seen || document.hidden) return;
      const d = deals[Math.floor(Math.random() * deals.length)], text = EVENTS[n++ % 3 === 2 && Math.random() < .5 ? 2 : n % 2](d);
      render(d.id); toast(text);
    };
    render();
    if (!calm) setTimeout(() => { tick(); setInterval(tick, 5200); }, 2600);
  }

  // ---------- product tour ----------
  const tabs = $$("[data-tab]");
  if (tabs.length) {
    const lazy = {};
    const show = (k) => {
      tabs.forEach((t) => { const on = t.dataset.tab === k; t.setAttribute("aria-selected", on); t.tabIndex = on ? 0 : -1; $("#p-" + t.dataset.tab).hidden = !on; });
      lazy[k]?.(); lazy[k] = null;
    };
    tabs.forEach((t, i) => {
      t.addEventListener("click", () => show(t.dataset.tab));
      t.addEventListener("keydown", (e) => {
        const j = { ArrowDown: i + 1, ArrowRight: i + 1, ArrowUp: i - 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
        if (j === undefined) return; e.preventDefault(); const nx = tabs[(j + tabs.length) % tabs.length]; nx.focus(); show(nx.dataset.tab);
      });
    });

    // scoring
    const rf = $("#ringf"), scv = $("#scv"), sct = $("#sct"), boxes = $$("[data-pts]");
    const score = () => {
      const s = Math.min(100, boxes.reduce((a, b) => a + (b.checked ? +b.dataset.pts : 0), 0));
      rf.style.strokeDashoffset = 327 * (1 - s / 100); rf.style.stroke = s >= 70 ? "var(--hot)" : s >= 40 ? "var(--warm)" : "var(--cold)";
      scv.textContent = s; sct.textContent = s >= 70 ? "Hot lead" : s >= 40 ? "Warm lead" : "Cold lead";
    };
    boxes.forEach((b) => b.addEventListener("change", score)); setTimeout(score, 80);

    // sequence
    const items = $$("#seqsteps li"), msg = $("#seqmsg"), rep = $("#seqreply"), res = $("#seqreset");
    const seq = (replied) => {
      items.forEach((li, i) => {
        const s = i === 0 ? "sent" : replied ? "stopped" : "scheduled"; li.dataset.s = s;
        $("em", li).textContent = { sent: "Sent", stopped: "Stopped", scheduled: "Scheduled" }[s];
      });
      msg.textContent = replied ? "Omar replied. The other two emails were cancelled and his score went up by 25." : "Omar Rahim is on step 1 of 3.";
      rep.hidden = replied; res.hidden = !replied;
    };
    rep.addEventListener("click", () => seq(true)); res.addEventListener("click", () => seq(false)); seq(false);

    // booking
    const mg = $("#mg"), btd = $("#btd"), btl = $("#btl"), conf = $("#bconf");
    const free = (d) => d >= 22 && d !== 25 && (1 + d - 1) % 7 < 5; // 1 Dec 2026 is a Tuesday, column 2 of a Monday-first grid
    mg.innerHTML = ["M", "T", "W", "T", "F", "S", "S"].map((x) => `<span class="dw">${x}</span>`).join("") + "<span></span>" +
      Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (free(d) ? `<button type="button" class="free" data-d="${d}">${d}</button>` : `<span>${d}</span>`)).join("");
    let day = 0;
    mg.addEventListener("click", (e) => {
      const b = e.target.closest("[data-d]"); if (!b) return;
      $$(".sel", mg).forEach((x) => x.classList.remove("sel")); b.classList.add("sel"); day = +b.dataset.d; conf.hidden = true;
      btd.textContent = new Date(2026, 11, day).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
      btl.innerHTML = ["9:00 AM", "9:30 AM", "10:30 AM", "11:00 AM", "2:00 PM", "3:30 PM"].map((t) => `<button type="button">${t}</button>`).join("");
    });
    btl.addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      $("#bcm").textContent = `${btd.textContent} at ${b.textContent} with Mia Chen`; conf.hidden = false;
    });

    // forecast
    lazy.chart = () => {
      const data = [["Jul", 31000], ["Aug", 36000], ["Sep", 42000], ["Oct", 39000], ["Nov", 52000], ["Dec", 44000]], max = 70000, H = 170, tgt = 60000;
      const y = (v) => H - (v / max) * H + 10;
      $("#fcc").innerHTML = `<line class="tg" x1="0" x2="520" y1="${y(tgt)}" y2="${y(tgt)}"/><text x="520" y="${y(tgt) - 6}" text-anchor="end">Target ${money(tgt)}</text>` +
        data.map(([m, v], i) => `<rect class="bar" tabindex="0" x="${16 + i * 84}" y="${y(v)}" width="54" height="${H - y(v) + 10}" rx="4" data-m="${m}" data-v="${v}"/><text x="${43 + i * 84}" y="198" text-anchor="middle">${m}</text>`).join("");
      $("#fcw").textContent = money(44000); $("#fce").textContent = money(12500);
      const say = (e) => { const r = e.target.closest("rect"); if (r) $("#fct").textContent = `${r.dataset.m}: ${money(+r.dataset.v)} won, ${Math.round(r.dataset.v / tgt * 100)}% of target.`; };
      $("#fcc").addEventListener("mouseover", say); $("#fcc").addEventListener("focusin", say);
    };
    // agent
    lazy.bot = () => {
      const box = $("#agc"), add = (cls, html) => { const d = document.createElement("div"); d.className = "msg2 " + cls; d.innerHTML = html; box.appendChild(d); return d; };
      const typing = () => { const d = document.createElement("div"); d.className = "msg2 a typing"; d.innerHTML = "<i></i><i></i><i></i>"; box.appendChild(d); return d; };
      const wait = (ms) => new Promise((r) => setTimeout(r, calm ? 0 : ms));
      (async () => {
        await wait(300); add("u", "Follow up with everyone who opened my email but did not reply.");
        await wait(500); const t = typing(); await wait(1300); t.remove();
        const a = add("a", "I found 12 contacts. I wrote 12 short follow-ups and saved them as drafts. Nothing has been sent.<div class=\"acts\"><button class=\"btn sm\" data-ok>Review drafts</button><button class=\"btn ghost sm\" data-no>Not now</button></div>");
        a.addEventListener("click", async (e) => {
          const ok = e.target.closest("[data-ok]"), no = e.target.closest("[data-no]"); if (!ok && !no) return;
          $(".acts", a).remove(); add("u", ok ? "Review drafts" : "Not now"); await wait(500);
          add("a", ok ? "The drafts are waiting in Approvals. You choose which ones go out." : "Okay. The drafts stay saved if you change your mind.");
        });
      })();
    };
  }
})();
