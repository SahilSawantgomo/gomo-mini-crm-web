// The CRM: menu, pages, forms and actions.
(async () => {
  const { $, esc, toast, api: server } = CRM;
  let sandbox = null; // set during the practice tour, so nothing reaches the real CRM
  const MOTTOS = ["Who is one lead you can follow up today?", "Small follow-ups win big deals. Which one will you send now?", "What is the one task that would make today a good day?", "Every no brings you closer to a yes. Who will you ask next?", "Which customer would love to hear from you this week?", "Progress beats perfection. What can you finish in the next 15 minutes?", "Who on the team could use your help today?", "A kind, clear email opens doors. Whose door will you knock on?", "What did you learn from your last meeting that helps the next one?", "Great teams share wins. What is yours today?", "Which deal can move one stage forward before you log off?", "Consistency is a superpower. What will you repeat today?", "Listen first. What does your lead really need?", "One honest conversation can change a pipeline. Who will you call?", "What would make a customer say: that was easy?", "Start with the hardest task. Which one is it?", "Thank someone today. Who made your work easier?", "Momentum starts with one click. What will yours be?", "Curiosity closes more than pressure. What will you ask?", "Done today is a gift to tomorrow. What can you tick off?", "Which quiet lead deserves a second chance?", "Good notes today save a deal next month. Are yours up to date?", "Aim a little higher. What is your stretch goal this week?", "You do not need a perfect day, just a focused hour. When is yours?"];
  const motto = () => MOTTOS[Math.floor(Date.now() / 150000) % MOTTOS.length]; // a new one every 2.5 minutes
  const api = (action, input) => (sandbox ? sandbox(action, input) : server(action, input));
  const bye = () => { sessionStorage.removeItem("crm_token"); sessionStorage.removeItem("crm_boot"); location.replace("index.html"); };
  if (!sessionStorage.getItem("crm_token")) return bye();
  // Open with the data from last time (kept only in this tab), then refresh it behind the screen.
  let saved = null;
  try { saved = JSON.parse(sessionStorage.getItem("crm_boot")); } catch {}
  let start = saved;
  if (!start) {
    document.getElementById("view").innerHTML = '<div class="card empty">Loading your CRM…</div>';
    try { start = await server("boot"); } catch (e) {
      if (e.message !== "Could not reach the server") return bye();
      document.getElementById("view").innerHTML = '<div class="card empty">Could not reach the server. Refresh the page to try again.</div>';
      return;
    }
  }
  const me = start.me;
  let db = start.db, real = null, version = 0;
  const keep = () => { if (!sandbox) try { sessionStorage.setItem("crm_boot", JSON.stringify({ me, db })); } catch {} };
  const admin = me.role === "admin";
  const canEdit = admin || me.can_edit, canEmail = admin || me.can_email;
  const state = { q: "", list: "", record: "", picked: new Set(), draft: { list_id: "", subject: "", body: "" }, note: { kind: "note", text: "" }, imp: null,
    company: "", formId: "", filter: { status: "", owner: "", tag: "", source: "", sort: "new" }, dealOwner: "", taskView: "open" };

  const icons = {
    home: '<path d="M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10"/>',
    crm: '<rect x="5" y="3" width="15" height="18" rx="2"/><circle cx="12.5" cy="10" r="2.5"/><path d="M9 17c1-3 6-3 7 0M3 7h3M3 12h3M3 17h3"/>',
    marketing: '<path d="M3 11v3h4l9 5V6l-9 5H3zM19 9v6"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
  };
  const menu = {
    crm: ["CRM", { leads: "Leads", contacts: "Contacts", companies: "Companies", deals: "Deals", lists: "Lists", tasks: "Tasks", agent: "Agent", reports: "Reports", scoring: "Lead scoring", sequences: "Sequences", forecast: "Forecast" }],
    marketing: ["Marketing", { connect: "Website connection", forms: "Website forms", email: "Send email", templates: "Templates" }],
    settings: ["Settings", admin ? { profile: "My profile", gmail: "Gmail connection", safety: "Safety & backups", booking: "Meeting booking", users: "Users & access", automations: "Automations", activity: "Activity log" } : { profile: "My profile", gmail: "Gmail connection", safety: "Safety & backups", booking: "Meeting booking" }],
  };
  const titles = Object.assign({ home: "Home", record: "Contact", company: "Company" }, ...Object.values(menu).map(([, pages]) => pages));
  const page = () => (titles[location.hash.slice(1)] ? location.hash.slice(1) : "home");

  /* ---------- small builders ---------- */
  const name = (c) => (c ? `${c.first_name} ${c.last_name}`.trim() || c.email : "");
  const contact = (id) => db.contacts.find((c) => c.id === id);
  // Lead score: a number from 0 to 100 with the reasons, worked out by the server.
  const opened = (id) => (db.opens || []).includes(id);
  const grade = (n) => { const c = db.score_cfg || { hot: 70, warm: 40 }; return n >= c.hot ? ["hot", "Hot"] : n >= c.warm ? ["warm", "Warm"] : ["cold", "Cold"]; };
  const scoreOf = (c) => db.scores?.[c.id];
  const scoreBadge = (c) => { const x = scoreOf(c); if (!x) return ""; const [cls, word] = grade(x[0]); return ` <span class="pill ${cls}" title="${esc(x[1])}">${word} ${x[0]}</span>`; };
  const found = (...parts) => parts.join(" ").toLowerCase().includes(state.q.toLowerCase());
  const members = (listId) => db.members.filter((m) => m.list_id === listId).map((m) => contact(m.contact_id)).filter(Boolean);
  const when = (iso) => (iso ? new Date(iso).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "");
  const btn = (label, act, id = "", cls = "btn") => `<button type="button" class="${cls}" data-act="${act}" data-id="${esc(id)}">${label}</button>`;
  const input = (label, key, value = "", extra = "") => `<label>${label}<input name="${key}" value="${esc(value)}" ${extra}></label>`;
  const options = (items, selected, blank) => (blank === undefined ? "" : `<option value="">${blank}</option>`) + items.map((i) => {
    const [v, t] = Array.isArray(i) ? i : [i, i];
    return `<option value="${esc(v)}"${v === selected ? " selected" : ""}>${esc(t)}</option>`;
  }).join("");
  const select = (label, key, items, selected, blank) => `<label>${label}<select name="${key}">${options(items, selected, blank)}</select></label>`;
  const table = (head, rows, empty) => (rows.length
    ? `<div class="card scroll"><table><thead><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.slice(0, 200).join("")}</tbody></table></div><p class="mut">Showing ${Math.min(200, rows.length)} of ${rows.length}.</p>`
    : `<div class="card empty">${empty}</div>`);
  const contactChoices = () => db.contacts.map((c) => [c.id, `${name(c)} (${c.email})`]);
  const listChoices = () => db.lists.map((l) => [l.id, `${l.name} (${members(l.id).length})`]);

  const greeting = () => { const h = new Date().getHours(); return `${h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"}, ${me.full_name.split(" ")[0]}`; };
  const fieldNames = { first_name: "First name", last_name: "Last name", company: "Company", phone: "Phone", message: "Message" };
  const siteUrl = () => new URL(".", location.href).href;

  const team = () => db.team || [];
  const person = (email) => team().find((p) => p.email === email)?.full_name || email || "";
  // Keeps an older typed owner selectable, so editing a record never drops it.
  const ownerSelect = (label, value) => select(label, "owner", [...team().map((p) => [p.email, p.full_name]), ...(value && !team().some((p) => p.email === value) ? [[value, value]] : [])], value, "Nobody");
  // Amounts in different currencies are never added together.
  const money = (deals) => {
    const by = {};
    deals.forEach((d) => (by[d.currency || "SEK"] = (by[d.currency || "SEK"] || 0) + d.value));
    return Object.entries(by).map(([c, v]) => `${v.toLocaleString()} ${c}`).join(" + ") || "0";
  };
  const tagsOf = (c) => String(c.tags || "").split(",").map((t) => t.trim()).filter(Boolean);
  const today = () => new Date().toISOString().slice(0, 10);
  const open_ = (d) => !["Won", "Lost"].includes(d.stage);
  const unique = (list) => [...new Set(list.filter(Boolean))].sort();
  const views = () => { try { return JSON.parse(localStorage.getItem(`crm_views_${me.id}`)) || []; } catch { return []; } };
  const saveViews = (list) => { try { localStorage.setItem(`crm_views_${me.id}`, JSON.stringify(list)); } catch {} };
  function filtered() {
    const f = state.filter;
    const rows = db.contacts.filter((c) => (!f.status || c.status === f.status) && (!f.owner || c.owner === f.owner) && (!f.tag || tagsOf(c).includes(f.tag)) && (!f.source || c.source === f.source));
    if (f.sort === "name") return [...rows].sort((a, b) => name(a).localeCompare(name(b)));
    if (f.sort === "company") return [...rows].sort((a, b) => String(a.company).localeCompare(String(b.company)));
    return [...rows].reverse();
  }
  const filterBar = () => {
    const f = state.filter, pick = (key, items, blank) => `<select data-filter="${key}" aria-label="${blank || "Sort"}">${options(items, f[key], blank)}</select>`;
    return `<div class="card bar filters">${pick("status", db.statuses, "Any status")}${pick("owner", team().map((p) => [p.email, p.full_name]), "Any owner")}${pick("tag", unique(db.contacts.flatMap(tagsOf)), "Any tag")}${pick("source", unique(db.contacts.map((c) => c.source)), "Any source")}${pick("sort", [["new", "Newest first"], ["name", "Name A to Z"], ["company", "Company A to Z"]])}
      ${btn("Save view", "saveView", "", "ghost sm")}${views().map((v, i) => `<span class="chips">${btn(esc(v.name), "view", i, "ghost sm")}${btn("×", "dropView", i, "ghost sm")}</span>`).join("")}${f.status || f.owner || f.tag || f.source ? btn("Clear filters", "clearFilter", "", "link") : ""}</div>`;
  };
  // Possible duplicates: the same full name at the same company, or the same phone number.
  const digits = (p) => String(p || "").replace(/\D/g, "");
  const alike = (a, b) => {
    const full = (c) => `${c.first_name || ""} ${c.last_name || ""}`.trim().toLowerCase();
    return (full(a).includes(" ") && full(a) === full(b) && String(a.company || "").toLowerCase() === String(b.company || "").toLowerCase()) || (digits(a.phone).length > 6 && digits(a.phone) === digits(b.phone));
  };
  const duplicates = () => db.contacts.flatMap((a, i) => db.contacts.slice(i + 1).filter((b) => alike(a, b)).map((b) => [a, b]));
  function download(file, text, type) {
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([text], { type })), download: file });
    a.click();
    URL.revokeObjectURL(a.href);
  }
  // Cells that start like a formula are quoted, so opening the file in a spreadsheet runs nothing.
  const csv = (head, rows) => "\ufeff" + [head, ...rows].map((r) => r.map((v) => `"${String(v ?? "").replace(/^([=+\-@\t\r])/, "'$1").replace(/"/g, '""')}"`).join(",")).join("\r\n");
  const calendarLink = (t) => {
    const day = (d) => d.toISOString().slice(0, 10).replace(/-/g, ""), from = new Date(`${t.due}T12:00:00Z`);
    return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(t.title)}&dates=${day(from)}/${day(new Date(from.getTime() + 86400000))}`;
  };
  const codeBlock = (label, code) => `<label>${label}<textarea readonly rows="${code.length > 120 ? 3 : 2}">${esc(code)}</textarea></label><div>${btn("Copy", "copy", "", "ghost sm")}</div>`;
  const siteCodes = (id) => {
    const link = `${siteUrl()}form.html#f=${id}`;
    return codeBlock("Link to share", link) + codeBlock("Show the form inside any web page", `<iframe src="${link}" width="100%" height="640" style="border:0" title="Contact form"></iframe>`)
      + codeBlock("Or connect a form you already have (add data-crm to it)", `<script src="${siteUrl()}js/capture.js" data-api="${window.CRM_CONFIG.api}" data-form="${id}"><\/script>`)
      + '<span class="mut">For your own form, name the fields email, first_name, last_name, company, phone and message, and include a checkbox named consent. Enquiries are only sent when it is ticked.</span>';
  };

  /* ---------- saving without waiting ---------- */
  // The screen changes at once. Saves then go to the server one after another, in the order they were made.
  let pending = 0, chain = Promise.resolve();
  const upsert = (rows, i, extra) => {
    const old = rows.find((r) => r.id === i.id);
    if (old) Object.assign(old, i, { id: old.id });
    else rows.push({ ...extra, ...i, id: i.new_id });
  };
  const drop = (key, test) => { db[key] = db[key].filter((r) => !test(r)); };
  const now = () => new Date().toISOString();
  const appliers = {
    saveContact: (i) => upsert(db.contacts, i, { created_at: now(), do_not_email: false, source: "" }),
    saveList: (i) => upsert(db.lists, i, { created_at: now() }),
    saveDeal: (i) => upsert(db.deals, { ...i, value: Number(i.value) || 0 }, {}),
    saveTask: (i) => upsert(db.tasks, i, { done: false }),
    saveTemplate: (i) => upsert(db.templates, i, {}),
    saveWorkflow: (i) => upsert((db.workflows ||= []), { ...i }, { runs: 0, active: true }),
    deleteWorkflow: (i) => drop("workflows", (r) => r.id === i.id),
    saveForm: (i) => upsert(db.forms, { ...i, fields: i.fields.join(",") }, { active: true }),
    saveNote: (i) => db.notes.unshift({ ...i, id: i.new_id, by: me.email, at: now() }),
    saveProfile: (i) => { Object.assign(me, i); who(); },
    addToList: (i) => i.contact_ids.forEach((id) => db.members.some((m) => m.list_id === i.list_id && m.contact_id === id) || db.members.push({ list_id: i.list_id, contact_id: id })),
    removeFromList: (i) => drop("members", (m) => m.list_id === i.list_id && m.contact_id === i.contact_id),
    deleteList: (i) => { drop("members", (m) => m.list_id === i.id); drop("lists", (r) => r.id === i.id); },
    deleteDeal: (i) => drop("deals", (r) => r.id === i.id),
    deleteTask: (i) => drop("tasks", (r) => r.id === i.id),
    deleteTemplate: (i) => drop("templates", (r) => r.id === i.id),
    deleteForm: (i) => drop("forms", (r) => r.id === i.id),
  };
  // Redraws after a background update, unless the person is in the middle of typing on the page.
  const softRender = () => {
    if (document.activeElement?.matches("#view textarea, #view input:not([type=checkbox]), #view select")) return;
    const left = document.querySelector(".board")?.scrollLeft;
    render();
    if (left) document.querySelector(".board").scrollLeft = left;
  };
  function later(action, input, done) {
    if (action.startsWith("save") && action !== "saveProfile" && !input.id) input = { ...input, new_id: crypto.randomUUID() };
    const canUndo = ["deleteList", "deleteDeal", "deleteTask"].includes(action);
    if (canUndo) input = { ...input, trash_id: crypto.randomUUID() };
    // The practice tour answers instantly, so there is nothing to show early.
    if (sandbox) return act(() => api(action, input), done);
    appliers[action](input);
    version++;
    keep();
    render();
    // Undo waits for the delete to reach the server first.
    if (done) toast(done, canUndo ? ["Undo", () => { chain = chain.then(() => act(() => server("undo", { id: input.trash_id }), "Restored")); }] : undefined);
    pending++;
    chain = chain.then(async () => {
      try { await server(action, input); } catch (e) { toast(`Not saved: ${e.message}`); CRM.fresh = null; }
      const fresh = CRM.fresh;
      CRM.fresh = null;
      if (--pending) return;
      const data = fresh || await server("data");
      if (pending) return;
      if (sandbox) { real = data; return; }
      db = data;
      version++;
      keep();
      softRender();
    }).catch((e) => toast(e.message));
    return Promise.resolve(true);
  }
  addEventListener("beforeunload", (e) => { if (pending) e.preventDefault(); });

  /* ---------- pages ---------- */
  const actions = {
    home: () => btn("Take the tour", "tour", "", "ghost") + (canEdit ? btn("Create contact", "contact") + btn("Create deal", "deal") : ""),
    leads: () => (canEdit ? btn("Website forms", "forms", "", "ghost") + btn("Create lead", "contact") : ""),
    forms: () => (canEdit ? btn("Create form", "form") : ""),
    contacts: () => (canEdit ? btn("Duplicates", "duplicates", "", "ghost") + btn("Import", "import", "", "ghost") + btn("Create contact", "contact") : ""),
    connect: () => (canEdit ? btn("Create form", "form", "", "ghost") : ""),
    lists: () => (canEdit ? btn("Create list", "list") : ""),
    deals: () => (canEdit ? btn("Create deal", "deal") : ""),
    tasks: () => (canEdit ? btn("Create task", "task") : ""),
    templates: () => (canEmail ? btn("Create template", "template") : ""),
    automations: () => btn("Create automation", "workflow"),
    agent: () => (admin ? btn("Run all jobs now", "agentRunAll", "", "ghost") : ""),
  };
  const contactRows = (list, listId) => list.filter((c) => found(name(c), c.email, c.company)).map((c) => `<tr>
    <td>${canEdit && !listId ? `<input type="checkbox" data-pick="${c.id}" aria-label="Select ${esc(name(c))}"${state.picked.has(c.id) ? " checked" : ""}> ` : ""}${btn(esc(name(c)), "open", c.id, "link")}</td>
    <td>${esc(c.email)}${c.do_not_email ? ' <span class="pill no">opted out</span>' : ""}</td><td>${esc(c.company)}</td><td>${esc(c.phone)}</td><td><span class="pill">${esc(c.status)}</span>${scoreBadge(c)}</td>
    ${listId && canEdit ? `<td>${btn("Remove", "unlist", c.id, "ghost sm")}</td>` : ""}</tr>`);
  const stamp = (n) => `${when(n.at)}${n.by && n.by !== "website" ? ` · ${esc(n.by)}` : ""}`;
  function record() {
    const c = contact(state.record);
    if (!c) return '<div class="card empty"><h3>Contact not found</h3><a href="#contacts">Back to contacts</a></div>';
    const mine = (rows) => rows.filter((r) => r.contact_id === c.id);
    const deals = mine(db.deals), tasks = mine(db.tasks);
    const kinds = { note: "Note", call: "Call", meeting: "Meeting", form: "Website form", email: "Email sent", reply: "Replied", bounce: "Email bounced" };
    const timeline = [...mine(db.notes), ...mine(db.emails).map((m) => ({ kind: "email", text: m.subject + (opened(m.id) ? " · opened" : ""), at: m.sent_at }))].sort((a, b) => String(b.at).localeCompare(String(a.at)));
    const at = db.statuses.indexOf(c.status);
    const fact = (label, value) => `<div><div class="eye">${label}</div><div>${value || '<span class="mut">Not set</span>'}</div></div>`;
    const actions = (canEdit ? btn("Edit", "edit", c.id, "ghost") + btn(c.status === "Lead" ? "Convert to deal" : "New deal", c.status === "Lead" ? "convert" : "dealFor", c.id) + btn("Add task", "taskFor", c.id, "ghost") : "")
      + (canEmail && !c.do_not_email ? btn("Email", "mailOne", c.id, "ghost") : "") + (canEdit ? btn("Merge", "merge", c.id, "ghost") : "") + (me.owner && c.email ? btn("Gmail history", "gmailHist", c.id, "ghost") + btn("Add to sequence", "seqFor", c.id, "ghost") : "") + (admin ? btn("Export data", "export", c.id, "ghost") + btn("Erase", "erase", c.id, "ghost") : "");
    return `<div class="card highlight"><div class="who-row"><span class="avatar">${esc((c.first_name?.[0] || c.email[0]).toUpperCase())}${esc((c.last_name?.[0] || "").toUpperCase())}</span><div><h2>${esc(name(c))}</h2><span class="mut">${esc(c.company)}</span></div><div class="bar">${actions}</div></div>
        <div class="facts">${fact("Email", esc(c.email) + (c.do_not_email ? ' <span class="pill no">opted out</span>' : ""))}${fact("Phone", esc(c.phone))}${fact("Source", esc(c.source))}${scoreOf(c) ? fact("Lead score", `${scoreBadge(c).trim()}<div class="mut">${esc(scoreOf(c)[1])}</div>`) : ""}${fact("Owner", esc(person(c.owner)))}${fact("Tags", tagsOf(c).map((t) => `<span class="pill">${esc(t)}</span>`).join(" "))}${fact("Added", when(c.created_at))}</div></div>
      <div class="path" role="group" aria-label="Status">${db.statuses.map((s, i) => `<button type="button" data-act="status" data-id="${esc(s)}" class="${s === c.status ? "now" : i < at && c.status !== "Not interested" ? "past" : ""}"${canEdit ? "" : " disabled"}>${s}</button>`).join("")}</div>
      <div class="split"><div class="card"><h2>Activity</h2>
        ${canEdit ? `<form data-form="note"><div class="two">${select("Type", "kind", [["note", "Note"], ["call", "Call"], ["meeting", "Meeting"]], state.note.kind)}</div><label>What happened?<textarea name="text" rows="3" maxlength="2000" required>${esc(state.note.text)}</textarea></label><div><button class="btn sm">Log activity</button></div></form>` : ""}
        <ul class="timeline">${timeline.map((n) => `<li class="${esc(n.kind)}"><b>${kinds[n.kind] || "Note"}</b> <span class="mut">${stamp(n)}</span><div>${esc(n.text)}</div></li>`).join("") || '<li class="mut">Nothing logged yet.</li>'}</ul></div>
        <div class="side"><div class="card"><h2>Deals (${deals.length})</h2>${deals.map((d) => `<div class="line">${btn(esc(d.title), "deal", d.id, "link")}<span class="mut">${d.stage} · ${money([d])}</span></div>`).join("") || '<p class="mut">None</p>'}</div>
        <div class="card"><h2>Tasks (${tasks.length})</h2>${tasks.map((t) => `<div class="line"><span><input type="checkbox" data-task="${t.id}" aria-label="Done"${t.done ? " checked" : ""}${canEdit ? "" : " disabled"}> ${esc(t.title)}</span><span class="mut">${esc(t.due)}</span></div>`).join("") || '<p class="mut">None</p>'}</div>
        <div class="card"><h2>Lists</h2><p>${mine(db.members).map((m) => `<span class="pill">${esc(db.lists.find((l) => l.id === m.list_id)?.name)}</span>`).join(" ") || '<span class="mut">None</span>'}</p></div></div></div>`;
  }
  const readable = (detail) => String(detail).replace(/(contact|deal) ([0-9a-f-]{36})/g, (all, kind, id) => {
    const r = (kind === "contact" ? db.contacts : db.deals).find((x) => x.id === id);
    return r ? `${kind} ${kind === "contact" ? name(r) : r.title}` : `${kind} (deleted)`;
  });
  const face = (p, size = "") => (/^data:image\/jpeg;base64,/.test(p.photo || "") ? `<img class="avatar ${size}" src="${esc(p.photo)}" alt="">` : `<span class="avatar ${size}">${esc(p.full_name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase())}</span>`);
  const who = () => { $("who").innerHTML = `${face(me, "small")}<span>${esc(me.full_name)} · ${me.role}</span>`; $("who").title = "My profile"; };
  const pages = {
    record,
    company: () => {
      const people = db.contacts.filter((c) => c.company === state.company), ids = people.map((c) => c.id);
      if (!people.length) return '<div class="card empty"><h3>Company not found</h3><a href="#companies">Back to companies</a></div>';
      const deals = db.deals.filter((d) => ids.includes(d.contact_id)), tasks = db.tasks.filter((t) => ids.includes(t.contact_id) && !t.done);
      const history = db.notes.filter((n) => ids.includes(n.contact_id)).sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 20);
      return `<div class="card highlight"><h2>${esc(state.company)}</h2><div class="facts"><div><div class="eye">People</div>${people.length}</div><div><div class="eye">Open deals</div>${money(deals.filter(open_))}</div><div><div class="eye">Won</div>${money(deals.filter((d) => d.stage === "Won"))}</div></div></div>
        <div class="split"><div>${table(["Name", "Email", "Company", "Phone", "Status"], contactRows(people), "")}<div class="card"><h2>Activity</h2><ul class="timeline">${history.map((n) => `<li class="${esc(n.kind)}"><b>${esc(name(contact(n.contact_id)))}</b> <span class="mut">${stamp(n)}</span><div>${esc(n.text)}</div></li>`).join("") || '<li class="mut">Nothing logged yet.</li>'}</ul></div></div>
        <div class="side"><div class="card"><h2>Deals (${deals.length})</h2>${deals.map((d) => `<div class="line">${btn(esc(d.title), "deal", d.id, "link")}<span class="mut">${d.stage} · ${money([d])}</span></div>`).join("") || '<p class="mut">None</p>'}</div>
        <div class="card"><h2>Open tasks (${tasks.length})</h2>${tasks.map((t) => `<div class="line"><span>${esc(t.title)}</span><span class="mut">${esc(t.due)}</span></div>`).join("") || '<p class="mut">None</p>'}</div></div></div>`;
    },
    connect: () => {
      const live = db.forms.filter((f) => f.active);
      if (!live.some((f) => f.id === state.formId)) state.formId = live[0]?.id || "";
      const id = state.formId, last = db.notes.find((n) => n.ref === id);
      const choose = id
        ? `<label>Which form?<select id="connectForm">${options(live.map((f) => [f.id, f.name]), id)}</select></label><p class="mut">${last ? `Last enquiry received ${when(last.at)}` : "No enquiry received through this form yet."}</p><a class="ghost" href="${siteUrl()}form.html#f=${id}" target="_blank" rel="noopener">Open and test the form</a>`
        : `<p>${canEdit ? "First create a form. It decides which questions your website asks." : "Ask someone with edit access to create a form first."}</p>${canEdit ? btn("Create form", "form") : ""}`;
      return `<div class="card highlight"><h2>1. Choose a form</h2>${choose}</div>
        <div class="card"><h2>2. WordPress</h2><ol class="steps"><li><a class="btn sm" href="downloads/gomo-crm-connector.zip" download>Download the WordPress plugin</a></li><li>In your website's WordPress dashboard (your address followed by <b>/wp-admin</b>), open <b>Plugins</b>, then <b>Add New</b>, then <b>Upload Plugin</b>.</li><li>Choose the downloaded zip, click <b>Install Now</b>, then <b>Activate</b>.</li><li>Edit a page, add a <b>Shortcode</b> block, paste the code below and publish.</li></ol>
        ${id ? codeBlock("Shortcode", `[gomo_crm_form id="${id}"]`) + `<p class="mut">Already using Contact Form 7? Add <b>[acceptance consent] I agree to be contacted. [/acceptance]</b> to that form, then in WordPress open Settings, GO MO CRM and enter this form id:</p>${codeBlock("Form id", id)}` : '<p class="mut">The shortcode appears once you have a form.</p>'}</div>
        <div class="card"><h2>3. Any other website</h2>${id ? siteCodes(id) : '<p class="mut">The code appears once you have a form.</p>'}</div>`;
    },
    reports: () => {
      const won = db.deals.filter((d) => d.stage === "Won"), lost = db.deals.filter((d) => d.stage === "Lost");
      const count = (rows, key) => { const m = {}; rows.forEach((r) => (m[key(r)] = (m[key(r)] || 0) + 1)); return Object.entries(m).sort((a, b) => b[1] - a[1]); };
      const bars = (title, items, empty) => { const max = Math.max(1, ...items.map(([, n]) => n)); return `<div class="card"><h2>${title}</h2>${items.map(([label, n]) => `<div class="row"><span>${esc(label)}</span><span><div class="fill" style="width:${(n / max) * 100}%"></div></span><span>${n}</span></div>`).join("") || `<p class="mut">${empty}</p>`}</div>`; };
      const month = (iso) => String(iso).slice(0, 7);
      const months = (rows, key) => count(rows.filter((r) => r[key]), (r) => month(r[key])).sort((a, b) => a[0].localeCompare(b[0])).slice(-6);
      return `<div class="grid"><div class="card kpi"><div class="eye">Win rate</div><b>${won.length + lost.length ? `${Math.round((won.length / (won.length + lost.length)) * 100)}%` : "n/a"}</b><span class="mut">${won.length} won, ${lost.length} lost</span></div><div class="card kpi"><div class="eye">Open pipeline</div><b class="small">${money(db.deals.filter(open_))}</b></div><div class="card kpi"><div class="eye">Won</div><b class="small">${money(won)}</b></div></div>
        ${table(["Stage", "Deals", "Value"], db.stages.map((s) => { const rows = db.deals.filter((d) => d.stage === s); return `<tr><td>${s}</td><td>${rows.length}</td><td>${money(rows)}</td></tr>`; }), "")}
        <div class="grid wide">${bars("Leads by source", count(db.contacts, (c) => c.source || "Added by hand"), "No contacts yet.")}${bars("Why deals were lost", count(lost, (d) => d.lost_reason || "No reason given"), "Nothing lost yet.")}
        ${bars("Deals by owner", count(db.deals, (d) => person(d.owner) || "Nobody"), "No deals yet.")}${bars("Open tasks by person", count(db.tasks.filter((t) => !t.done), (t) => person(t.owner) || "Nobody"), "No open tasks.")}
        ${bars("Contacts added by month", months(db.contacts, "created_at"), "No contacts yet.")}${bars("Emails sent by month", months(db.emails, "sent_at"), "Nothing sent yet.")}</div>
        <div class="card"><h2>Download</h2><div class="bar">${btn("Contacts (CSV)", "csvContacts", "", "ghost")}${btn("Deals (CSV)", "csvDeals", "", "ghost")}${admin ? btn("Full backup (JSON)", "backup", "", "ghost") : ""}</div>${admin ? '<p class="mut">To go back to an earlier state, open the database Google Sheet and choose File, then Version history.</p>' : ""}</div>`;
    },
    leads: () => table(["Name", "Email", "Company", "Source", "Received", ""], db.contacts.filter((c) => c.status === "Lead" && found(name(c), c.email, c.company, c.source)).reverse().sort((a, b) => (scoreOf(b)?.[0] || 0) - (scoreOf(a)?.[0] || 0)).map((c) => `<tr><td>${btn(esc(name(c)), "open", c.id, "link")}${scoreBadge(c)}</td><td>${esc(c.email)}</td><td>${esc(c.company)}</td><td>${esc(c.source)}</td><td>${when(c.created_at)}</td><td>${canEdit ? btn("Convert", "convert", c.id, "btn sm") : ""}</td></tr>`),
      `<h3>No leads yet</h3><span class="mut">Add a form to your website and new enquiries appear here.</span>${canEdit ? btn("Set up a website form", "forms") : ""}`),
    forms: () => table(["Form", "Adds to list", "Received", "Status", ""], db.forms.filter((f) => found(f.name)).map((f) => `<tr><td>${btn(esc(f.name), "form", f.id, "link")}</td><td>${esc(db.lists.find((l) => l.id === f.list_id)?.name)}</td><td>${db.notes.filter((n) => n.ref === f.id).length}</td><td><span class="pill ${f.active ? "good" : "no"}">${f.active ? "Live" : "Off"}</span></td><td>${btn("Get code", "code", f.id, "btn sm")} ${canEdit ? btn("Delete", "delForm", f.id, "ghost sm") : ""}</td></tr>`),
      `<h3>No website forms yet</h3><span class="mut">Create a form, paste its code on your website, and every enquiry arrives here as a lead.</span>${canEdit ? btn("Create form", "form") : ""}`),
    profile: () => `<form class="card highlight" data-form="profile">
        <div class="who-row">${face(me, "big")}<div><h2>${esc(me.full_name)}</h2><span class="mut">${esc([me.job_title, me.department].filter(Boolean).join(" · ") || "Add your job title")}</span><div class="mut">${esc(me.email)} · ${me.role}</div></div>
        <div class="bar">${btn("Upload photo", "photo", "", "ghost")}${me.photo ? btn("Remove photo", "noPhoto", "", "ghost") : ""}</div></div>
        <div class="two">${input("Full name", "full_name", me.full_name, 'required maxlength="80"')}${input("Job title", "job_title", me.job_title, 'maxlength="80"')}${input("Department", "department", me.department, 'maxlength="80"')}${input("Phone", "phone", me.phone, 'maxlength="40"')}${input("Location", "location", me.location, 'maxlength="80"')}${input("LinkedIn", "linkedin", me.linkedin, 'maxlength="200" placeholder="https://www.linkedin.com/in/..."')}</div>
        <label>About me<textarea name="bio" rows="3" maxlength="600">${esc(me.bio)}</textarea></label>
        <label>Email signature (added to the emails you send)<textarea name="signature" rows="4" maxlength="500">${esc(me.signature)}</textarea></label>
        <label class="check"><input type="checkbox" name="alerts_leads"${me.alerts_leads ? " checked" : ""}> Email me when a website lead arrives</label><label class="check"><input type="checkbox" name="alerts_tasks"${me.alerts_tasks ? " checked" : ""}> Email me each morning about my due tasks</label>
        <div><button class="btn">Save profile</button></div></form><p></p>
      <form class="card" data-form="password"><h2>Change password</h2><div class="two">${input("Current password", "current", "", 'type="password" autocomplete="current-password" required')}${input("New password (12+, upper, lower, number)", "password", "", 'type="password" autocomplete="new-password" minlength="12" required')}</div><div><button class="ghost">Change password</button></div></form>`,
    contacts: () => (state.picked.size ? `<div class="card bar"><b>${state.picked.size} selected</b><select id="bulkList">${options(listChoices(), "", "Choose a list")}</select>${btn("Add to list", "bulk", "", "btn sm")}</div>` : "") +
      filterBar() + table(["Name", "Email", "Company", "Phone", "Status"], contactRows(filtered()), db.contacts.length ? "<h3>No contact matches these filters</h3>" : `<h3>No contacts yet</h3><span class="mut">Import a sheet or create your first contact.</span>${canEdit ? btn("Import contacts", "import") : ""}`),
    companies: () => {
      const by = {};
      db.contacts.forEach((c) => c.company && (by[c.company] ||= []).push(c));
      return table(["Company", "Contacts", "Open deals"], Object.keys(by).sort().filter((n) => found(n)).map((n) => {
        const ids = by[n].map((c) => c.id);
        return `<tr><td>${btn(`<b>${esc(n)}</b>`, "openCompany", n, "link")}</td><td>${by[n].map((c) => btn(esc(name(c)), "open", c.id, "link")).join(", ")}</td><td>${db.deals.filter((d) => ids.includes(d.contact_id) && !["Won", "Lost"].includes(d.stage)).length}</td></tr>`;
      }), "<h3>No companies yet</h3><span class=\"mut\">Companies appear from the company field of your contacts.</span>");
    },
    lists: () => {
      const open = db.lists.find((l) => l.id === state.list);
      if (open) return `<div class="bar">${btn("← All lists", "back", "", "ghost")}${canEmail ? btn("Email this list", "mailList", open.id) : ""}${canEdit ? btn("Rename", "list", open.id, "ghost") + btn("Delete list", "delList", open.id, "ghost") : ""}</div><h3>${esc(open.name)}</h3>` +
        table(["Name", "Email", "Company", "Phone", "Status", ""], contactRows(members(open.id), open.id), "<h3>This list is empty</h3><span class=\"mut\">Select contacts on the Contacts page and add them here.</span>");
      return table(["List", "Contacts", "Created"], db.lists.filter((l) => found(l.name)).map((l) => `<tr><td>${btn(esc(l.name), "openList", l.id, "link")}</td><td>${members(l.id).length}</td><td>${when(l.created_at)}</td></tr>`), "<h3>No lists yet</h3><span class=\"mut\">Create a list, or name one while importing.</span>");
    },
    deals: () => `<div class="bar filters"><select id="dealOwner" aria-label="Owner">${options(team().map((p) => [p.email, p.full_name]), state.dealOwner, "Everyone's deals")}</select></div><div class="board">${db.stages.map((s) => {
      const list = db.deals.filter((d) => d.stage === s && (!state.dealOwner || d.owner === state.dealOwner) && found(d.title, name(contact(d.contact_id))));
      return `<div class="col" data-stage="${s}"><div class="eye">${s} · ${list.length} · ${money(list)}</div>${list.map((d) => `<button class="deal" draggable="${canEdit}" data-act="deal" data-id="${d.id}"><b>${esc(d.title)}</b><div class="mut">${esc(name(contact(d.contact_id)))}${d.owner ? ` · ${esc(person(d.owner))}` : ""}</div><span class="pill">${money([d])}</span></button>`).join("")}</div>`;
    }).join("")}</div>`,
    tasks: () => {
      const view = state.taskView;
      const rows = db.tasks.filter((t) => found(t.title) && (view === "all" || (view === "done" ? t.done : !t.done)) && (view !== "mine" || t.owner === me.email))
        .sort((a, b) => a.done - b.done || String(a.due || "9").localeCompare(String(b.due || "9")) || (a.priority === "High" ? -1 : b.priority === "High" ? 1 : 0));
      return `<div class="bar filters">${[["open", "Open"], ["mine", "My tasks"], ["done", "Done"], ["all", "All"]].map(([k, v]) => btn(v, "taskView", k, view === k ? "btn sm" : "ghost sm")).join("")}</div>` +
        table(["Done", "Task", "Type", "Priority", "Assigned to", "Contact", "Due", ""], rows.map((t) => `<tr>
          <td><input type="checkbox" data-task="${t.id}" aria-label="Done"${t.done ? " checked" : ""}${canEdit ? "" : " disabled"}></td><td>${canEdit ? btn(esc(t.title), "editTask", t.id, "link") : esc(t.title)}</td><td>${esc(t.type || "To-do")}</td>
          <td><span class="pill${t.priority === "High" ? " no" : ""}">${esc(t.priority || "Normal")}</span></td><td>${esc(person(t.owner))}</td><td>${esc(name(contact(t.contact_id)))}</td>
          <td${!t.done && t.due && t.due < today() ? ' class="warn"' : ""}>${esc(t.due)}${t.due ? ` <a href="${calendarLink(t)}" target="_blank" rel="noopener" title="Add to Google Calendar">+ Calendar</a>` : ""}</td><td>${canEdit ? btn("Delete", "delTask", t.id, "ghost sm") : ""}</td></tr>`), "<h3>No tasks here</h3><span class=\"mut\">Add follow-ups so nothing is missed.</span>");
    },
    email: () => {
      if (!canEmail) return '<div class="card">You do not have email permission.</div>';
      const d = state.draft, list = d.list_id ? members(d.list_id) : [];
      return `<form class="card" data-form="send"><div><a href="#templates">Browse ready-made templates</a></div><div class="mut">${ownMail() ? `Sends from <b>your own Gmail, ${esc(me.email)}</b> · ${CRM.gmail.valid() ? "connected" : "you will be asked to connect it when you press Send"}` : `Sends from <b>${esc(db.gmail)}</b> · ${db.quota} emails left today`}</div>
        <div class="two">${select("Send to list", "list_id", listChoices(), d.list_id, "Choose a list")}${select("Start from a template", "template", db.templates.map((t) => [t.id, t.name]), "", "None")}</div>
        ${input("Subject", "subject", d.subject, 'maxlength="200" required')}
        <label>Message<textarea name="body" rows="9" maxlength="10000" required>${esc(d.body)}</textarea></label>
        <span class="mut">Use {first_name}, {last_name} or {company}. An unsubscribe link is added. Up to 50 per click; click again for the next 50.</span>
        <div class="bar"><button class="ghost" name="test" value="1">Send test to me</button><button class="btn">Send to ${list.filter((c) => !c.do_not_email).length} contacts</button></div>
        ${ownMail() ? '<span class="mut">Emails go from your own Gmail. Scheduling is only available to the CRM owner.</span>' : '<div class="bar"><label>Or send later<input type="datetime-local" name="at"></label><button class="ghost" name="schedule" value="1">Schedule</button></div><span class="mut">Scheduled emails go out within an hour of the time you pick, in batches of 50 per hour.</span>'}</form>
        ${(db.scheduled || []).length ? `<div class="card"><h2>Scheduled</h2>${db.scheduled.map((x) => `<div class="line"><span>${esc(x.subject)} · ${esc(db.lists.find((l) => l.id === x.list_id)?.name)}</span><span><span class="mut">${when(x.at)} · ${x.sent} sent</span> ${btn("Cancel", "cancelMail", x.id, "ghost sm")}</span></div>`).join("")}</div>` : ""}`;
    },
    templates: () => `<h2>My templates</h2>${table(["Template", "Subject", ""], db.templates.filter((t) => found(t.name, t.subject)).map((t) => `<tr><td>${btn(esc(t.name), "template", t.id, "link")}</td><td>${esc(t.subject)}</td><td>${canEmail ? btn("Delete", "delTemplate", t.id, "ghost sm") : ""}</td></tr>`), "<h3>No templates</h3><span class=\"mut\">Save emails you send often.</span>")}
      <h2>Ready-made templates</h2><p class="mut">Click one to read it, then use it or save your own copy. Replace the words in [brackets] before sending.</p>
      <div class="grid wide">${CRM_STARTERS.filter((t) => found(t.name, t.subject, t.group)).map((t) => `<button type="button" class="card starter" data-act="preview" data-id="${t.id}"><span class="pill">${t.group}</span><b>${esc(t.name)}</b><span class="mut">${esc(t.subject)}</span></button>`).join("")}</div>`,
    home: () => {
      const today = new Date().toISOString().slice(0, 10);
      const open = db.deals.filter((d) => !["Won", "Lost"].includes(d.stage)), won = db.deals.filter((d) => d.stage === "Won");
      const sum = money;
      const count = (status) => db.contacts.filter((c) => c.status === status).length;
      const due = db.tasks.filter((t) => !t.done).sort((a, b) => String(a.due || "9").localeCompare(String(b.due || "9")));
      const companies = new Set(db.contacts.map((c) => c.company).filter(Boolean)).size;
      const kpi = (label, value, note, to) => `<a class="card kpi" href="#${to}"><div class="eye">${label}</div><b>${value}</b><span class="mut">${note}</span></a>`;
      const chart = (title, items) => { const max = Math.max(1, ...items.map(([, n]) => n)); return `<div class="card"><h2>${title}</h2>${items.map(([label, n]) => `<div class="row"><span>${label}</span><span>${n ? `<div class="fill" style="width:${(n / max) * 100}%"></div>` : ""}</span><span>${n}</span></div>`).join("")}</div>`; };
      const block = (title, rows, empty) => `<div class="card"><h2>${title}</h2>${rows.join("") || `<p class="mut">${empty}</p>`}</div>`;
      const line = (left, right) => `<div class="line"><span>${left}</span><span class="mut">${right}</span></div>`;
      return `<h2>${esc(greeting())}</h2><p class="mut">Here is everything in your CRM today.</p><div class="card motto"><div class="eye">Team motivation</div><p id="motto">${esc(motto())}</p></div>${db.requests?.length ? `<div class="card bar"><b>${db.requests.length} person(s) asked for access</b><a class="btn sm" href="#users">Review</a></div>` : ""}${(db.agent?.inbox || []).filter((i) => i.status === "pending").length ? `<div class="card bar highlight"><b>Your agent has ${db.agent.inbox.filter((i) => i.status === "pending").length} thing(s) ready for your yes</b><a class="btn sm" href="#agent">Open agent</a></div>` : ""}
        <div class="grid">${kpi("Contacts", db.contacts.length, `${companies} companies`, "contacts")}${kpi("Leads", count("Lead"), `${count("Customer")} customers`, "leads")}${kpi("Open deals", open.length, `value ${sum(open)}`, "deals")}${kpi("Won deals", won.length, `value ${sum(won)}`, "deals")}${kpi("Lists", db.lists.length, "for email", "lists")}${kpi("Emails sent", db.emails.length, `${db.quota} left today`, "email")}${kpi("Tasks due", due.filter((t) => t.due && t.due <= today).length, `${due.length} open in total`, "tasks")}</div>
        <div class="grid wide">${chart("Deals by stage", db.stages.map((s) => [s, db.deals.filter((d) => d.stage === s).length]))}${chart("Contacts by status", db.statuses.map((s) => [s, count(s)]))}
        ${block("Hottest leads", db.contacts.filter((c) => c.status !== "Customer" && (scoreOf(c)?.[0] || 0) >= 40).sort((a, b) => scoreOf(b)[0] - scoreOf(a)[0]).slice(0, 5).map((c) => line(btn(esc(name(c)), "open", c.id, "link") + scoreBadge(c), esc(c.company))), "No warm leads yet. Scores rise when someone is interested, has a deal or you talk to them.")}
        ${block("Next tasks", due.slice(0, 5).map((t) => line(esc(t.title), esc(t.due || "no date"))), "No open tasks.")}
        ${block("Newest contacts", db.contacts.slice(-5).reverse().map((c) => line(btn(esc(name(c)), "open", c.id, "link"), esc(c.company))), "No contacts yet. Import a sheet to begin.")}
        ${block("Recent emails", db.emails.slice(0, 5).map((m) => line(esc(m.subject), esc(name(contact(m.contact_id))))), "Nothing sent yet.")}</div>`;
    },
    sequences: () => {
      const seqs = db.sequences || [], enr = db.enrollments || [], own = me.owner, ed = state.seq;
      const last = db.reply_scan ? when(Number(db.reply_scan)) : "";
      const editor = ed ? `<div class="card highlight"><h2>${ed.id ? "Edit sequence" : "New sequence"}</h2>
        <label>Name<input data-seq="name" value="${esc(ed.name)}" maxlength="80"></label>
        ${ed.steps.map((x, i) => `<div class="card"><h3>Step ${i + 1}</h3><div class="two"><label>${i ? "Send this many days after the step before" : "Send after (days, 0 = right away)"}<input type="number" min="${i ? 1 : 0}" max="60" data-seq="days" data-i="${i}" value="${x.days}"></label></div>
          <label>Subject<input data-seq="subject" data-i="${i}" value="${esc(x.subject)}" maxlength="200"></label><label>Message<textarea data-seq="body" data-i="${i}" rows="4" maxlength="5000">${esc(x.body)}</textarea></label>
          ${ed.steps.length > 1 ? btn("Remove step", "seqDelStep", String(i), "ghost sm") : ""}</div>`).join("")}
        <p class="mut">Use {first_name}, {last_name} and {company}. An unsubscribe link is added to every email. When the person replies, the sequence stops by itself.</p>
        <div class="bar">${ed.steps.length < 6 ? btn("Add a step", "seqAddStep", "", "ghost") : ""}${btn("Save sequence", "seqSave")}${btn("Cancel", "seqCancel", "", "ghost")}</div></div>` : "";
      const lists = db.lists.map((l) => [l.id, l.name]);
      const card = (q) => `<div class="card"><div class="line"><span><b>${esc(q.name)}</b> ${q.active ? "" : '<span class="pill">paused</span>'}<div class="mut">${q.steps.length} step(s): ${q.steps.map((x, i) => `${i ? "+" : "day "}${x.days}d`).join(", ")}</div></span>
        <span class="mut">${q.counts.active} running · ${q.counts.replied} replied · ${q.counts.done} finished${q.counts.bounced ? ` · ${q.counts.bounced} bounced` : ""}</span></div>
        ${own ? `<div class="bar"><select data-seqlist="${q.id}" aria-label="List">${options(lists, "", "Choose a list")}</select>${btn("Start for this list", "seqStart", q.id)}${btn("Edit", "seqEdit", q.id, "ghost")}${btn(q.active ? "Pause" : "Resume", "seqPause", q.id, "ghost")}${btn("Delete", "seqDelete", q.id, "ghost")}</div>` : ""}</div>`;
      return `<div class="card highlight"><h2>Sequences</h2><p>Write a short series of follow-up emails once. The CRM sends each step on schedule and stops the moment the person replies, bounces or unsubscribes. Sequences send from the owner's mailbox, at most 100 a day.</p>
        ${own ? `<div class="bar">${btn("New sequence", "seqNew")}${admin ? btn("Check replies now", "scanReplies", "", "ghost") : ""}</div>` : '<p class="mut">Only the CRM owner can create and start sequences, because they send from the owner\'s mailbox.</p>'}
        <p class="mut">${last ? `Replies and bounces last checked ${last}. This happens every hour.` : "Replies have not been checked yet. If this stays empty, the owner still needs to approve Gmail access once (the setup steps are in the Meeting booking page)."}</p></div>
        ${editor}${seqs.map(card).join("") || '<div class="card empty"><h3>No sequences yet</h3></div>'}
        ${enr.length ? `<div class="card"><h3>Who is in a sequence</h3>${table(["Contact", "Sequence", "Step", "Next email", "Status", ""], enr.slice().reverse().slice(0, 100).map((e) => `<tr><td>${btn(esc(name(contact(e.contact_id))), "open", e.contact_id, "link")}</td><td>${esc(seqs.find((q) => q.id === e.seq_id)?.name || "(deleted)")}</td><td>${e.step + (e.status === "done" ? 0 : 1)} of ${seqs.find((q) => q.id === e.seq_id)?.steps.length || "?"}</td><td>${e.status === "active" ? when(e.next_at) : ""}</td><td><span class="pill ${e.status === "replied" ? "good" : e.status === "active" ? "" : "no"}">${e.status}</span></td><td>${own && e.status === "active" ? btn("Stop", "seqStop", e.id, "ghost sm") : ""}</td></tr>`), "")}</div>` : ""}`;
    },
    booking: () => {
      const b = db.booking || {}, own = me.owner, ro = own ? "" : " disabled", dn = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
      return `<div class="card highlight"><h2>Meeting booking</h2><p>Give leads a link where they pick a free time. The meeting lands in your Google Calendar, the person becomes a contact, and you get a task. Only times when your calendar is free are offered.</p>
        ${own ? "" : '<p class="mut">Only the CRM owner can change this, because it uses the owner calendar.</p>'}
        <div class="line"><span>Share this link</span><span><a href="${esc(b.url)}" target="_blank" rel="noopener">${esc(b.url)}</a></span></div></div>
        <div class="card"><label style="display:flex;gap:10px;align-items:center"><input type="checkbox" id="bkOn"${b.on ? " checked" : ""}${ro}> Booking is open</label>
          <div class="two"><label>Meeting name<input id="bkTitle" value="${esc(b.title)}" maxlength="80"${ro}></label><label>Length<select id="bkMin"${ro}>${options([15, 20, 30, 45, 60].map((n) => [n, `${n} minutes`]), b.minutes)}</select></label></div>
          <div class="two"><label>From hour<input type="number" id="bkStart" min="0" max="23" value="${b.start}"${ro}></label><label>Until hour<input type="number" id="bkEnd" min="1" max="24" value="${b.end}"${ro}></label></div>
          <div class="two"><label>Days ahead people can book<input type="number" id="bkHor" min="1" max="60" value="${b.horizon}"${ro}></label><label>Minimum notice (hours)<input type="number" id="bkNot" min="0" max="168" value="${b.notice}"${ro}></label></div>
          <div class="bar">${dn.map((d, i) => `<label style="display:flex;gap:4px;align-items:center"><input type="checkbox" data-bkday="${i + 1}"${(b.days || []).includes(i + 1) ? " checked" : ""}${ro}>${d}</label>`).join("")}</div>
          <label>Short note on the page<input id="bkNote" value="${esc(b.note)}" maxlength="300"${ro}></label>
          ${own ? `<div class="bar">${btn("Save booking settings", "saveBooking")}</div>` : ""}</div>
        <div class="card"><h3>Booked meetings</h3>${(b.list || []).map((x) => `<div class="line"><span>${btn(esc(x.name), "open", x.contact_id, "link")} <span class="mut">${esc(x.email)}</span></span><span>${when(x.at)} ${own ? btn("Cancel", "cancelBooking", x.id, "ghost sm") : ""}</span></div>`).join("") || '<p class="mut">No meetings yet.</p>'}</div>
        ${own ? `<div class="card"><h3>One-time setup</h3><p class="mut">Booking, reply detection and Gmail history need the script to use your Gmail and Calendar. In the Apps Script editor choose the function <b>authorize</b>, press Run, and approve the permissions with your own Google account. You only do this once.</p></div>` : ""}`;
    },
    forecast: () => {
      const weight = { New: 0.1, Qualified: 0.25, Meeting: 0.4, Proposal: 0.6 };
      const month = new Date().toISOString().slice(0, 7), tg = db.goals || {};
      const val = (d) => Number(d.value) || 0, own = (d) => d.owner || "";
      const people = team().filter((p) => tg[p.email] || db.deals.some((d) => own(d) === p.email));
      const rows = people.map((p) => {
        const mine = db.deals.filter((d) => own(d) === p.email);
        const won = mine.filter((d) => d.stage === "Won" && String(d.close_date || "").startsWith(month)).reduce((a, d) => a + val(d), 0);
        const open = mine.filter((d) => weight[d.stage]).reduce((a, d) => a + val(d) * weight[d.stage], 0);
        const t = tg[p.email] || 0;
        return `<tr><td>${esc(p.full_name)}</td><td>${admin ? `<input type="number" min="0" data-target="${esc(p.email)}" value="${t}" style="width:130px" aria-label="Target">` : t || ""}</td><td>${won.toLocaleString()}</td><td>${Math.round(open).toLocaleString()}</td><td>${t ? `<div class="bar-track" title="${Math.round((100 * won) / t)}%"><div class="bar-fill" style="width:${Math.min(100, Math.round((100 * won) / t))}%"></div></div> ${Math.round((100 * won) / t)}%` : ""}</td></tr>`;
      });
      const stages = Object.keys(weight).map((st) => { const ds = db.deals.filter((d) => d.stage === st); return `<tr><td>${st}</td><td>${ds.length}</td><td>${ds.reduce((a, d) => a + val(d), 0).toLocaleString()}</td><td>${Math.round(weight[st] * 100)}%</td><td>${Math.round(ds.reduce((a, d) => a + val(d), 0) * weight[st]).toLocaleString()}</td></tr>`; });
      const total = db.deals.filter((d) => weight[d.stage]).reduce((a, d) => a + val(d) * weight[d.stage], 0);
      const wonMonth = db.deals.filter((d) => d.stage === "Won" && String(d.close_date || "").startsWith(month)).reduce((a, d) => a + val(d), 0);
      return `<div class="card highlight"><h2>Forecast for ${month}</h2><div class="grid wide"><div class="stat-callout"><div class="label">Won this month</div><div class="num">${wonMonth.toLocaleString()}</div></div><div class="stat-callout"><div class="label">Expected from open deals</div><div class="num">${Math.round(total).toLocaleString()}</div></div></div>
        <p class="mut">Expected value counts each open deal at the chance usual for its stage. It is an estimate, not a promise.</p></div>
        <div class="card"><h3>By stage</h3>${table(["Stage", "Deals", "Value", "Chance", "Expected"], stages, "")}</div>
        <div class="card"><h3>By person and monthly target</h3>${table(["Person", "Monthly target", "Won this month", "Expected open", "Progress"], rows, "No deals yet.")}${admin ? `<div class="bar">${btn("Save targets", "saveGoals")}</div>` : ""}</div>`;
    },
    scoring: () => {
      const rules = db.score_rules || [], cfg = db.score_cfg || {}, st = db.open_stats || { sent: 0, opened: 0 };
      const ro = admin ? "" : " disabled";
      const byKey = Object.fromEntries(rules.map((r) => [r.key, r]));
      const groups = [...new Set(rules.filter((r) => r.group).map((r) => r.group))];
      const row = (r) => `<div class="line"><span style="flex:1"><label style="display:flex;gap:10px;align-items:center"><input type="checkbox" data-r="${r.key}" data-f="on"${r.on ? " checked" : ""}${ro}> ${esc(r.label)}</label>${r.key === "region" ? `<input data-r="${r.key}" data-f="param" value="${esc(r.param)}" placeholder="+46,+47,+45" aria-label="Country codes" style="margin-top:6px;max-width:320px"${ro}>` : ""}</span>
        <input type="number" min="-100" max="100" data-r="${r.key}" data-f="points" value="${r.points}" aria-label="Points" style="width:90px"${ro}></div>`;
      const soon = [["Clicked a link in an email", "Needs a link-tracking address of your own domain."], ["Visited the website", "Needs a small tracking script on the website."]];
      return `<div class="card highlight"><h2>How the score works</h2><p>Every contact gets a score from 0 to 100. Switch a rule on or off and choose its points. The reasons show when you hover over the score. ${admin ? "" : "Only an admin can change these."}</p>
        <div class="bar"><label>Hot from <input type="number" min="1" max="100" id="hotAt" value="${cfg.hot}" style="width:80px"${ro}></label><label>Warm from <input type="number" min="1" max="99" id="warmAt" value="${cfg.warm}" style="width:80px"${ro}></label></div></div>
        ${groups.map((g) => `<div class="card"><h3>${g}</h3>${rules.filter((r) => r.group === g).map(row).join("")}</div>`).join("")}
        <div class="card"><h3>Email tracking</h3><label style="display:flex;gap:10px;align-items:center"><input type="checkbox" id="trackOn"${cfg.track_opens ? " checked" : ""}${ro}> Record when an email is opened (the email says so in its footer)</label>
          <p class="mut">Last 30 days: ${st.sent} sent from the CRM, ${st.opened} opened (${st.sent ? Math.round((100 * st.opened) / st.sent) : 0}%). Apple Mail and some privacy tools open emails for the reader, so an open is a hint, not a promise. Emails you type directly in Gmail are not tracked.</p></div>
        ${admin ? `<div class="bar">${btn("Save scoring", "saveScoring")}${btn("Back to defaults", "resetScoring", "", "ghost")}</div>` : ""}
        <div class="card"><h3>Not available yet</h3>${soon.map(([a, b]) => `<div class="line"><span>${a}</span><span class="mut">${b}</span></div>`).join("")}</div>`;
    },
    safety: () => {
      const kinds = { deal: "Deal", task: "Task", list: "List", merge: "Merge" };
      const devs = db.devices || [];
      return `<div class="card highlight"><h2>Sign-in safety</h2><p>Every sign-in needs your password and a code sent to your email. You can let a browser you trust skip the code for 30 days. Changing your password removes all of them.</p>
        ${devs.length ? devs.map((d) => `<div class="line"><span><b>${esc(d.label)}</b></span><span class="mut">trusted ${when(d.created_at)} · last used ${when(d.last_used)}</span></div>`).join("") + `<div class="bar">${btn("Remove all my trusted browsers", "forgetDevices", "", "ghost")}</div>` : '<p class="mut">No browser is trusted right now. Tick "Remember this browser" on the code screen to add one.</p>'}</div>
        ${canEdit ? `<div class="card"><h2>Recently deleted (kept 30 days)</h2><p class="mut">Deleted deals, tasks and lists, and merges, can be brought back. Contacts erased on a privacy request can never be restored.</p>
          ${(db.trash || []).map((t) => `<div class="line"><span><span class="pill">${kinds[t.kind] || t.kind}</span> ${esc(t.label)}<div class="mut">by ${esc(person(t.by))} · ${when(t.at)}</div></span><span>${btn("Undo", "undo", t.id, "btn sm")}</span></div>`).join("") || '<p class="mut">Nothing deleted recently.</p>'}</div>` : ""}
        ${admin ? `<div class="card"><h2>Data quality</h2><p class="mut">Finds contacts with wrong emails or phone numbers and tidies spaces and capital letters in names. Nothing is changed until you say yes.</p><div class="bar">${btn("Check my data", "cleanCheck")}</div></div>` : ""}
        ${admin ? `<div class="card"><h2>Backups</h2><p class="mut">A full copy of the database is made to your Google Drive every night. The 10 newest are kept; older copies are emptied so old personal data does not linger. To restore, open a backup and copy its data back, or ask for help.</p>
          <div class="bar">${btn("Back up now", "backupNow")}</div>
          ${(db.backups || []).map((b) => `<div class="line"><span>${b.url ? `<a href="${esc(b.url)}" target="_blank" rel="noopener">${esc(b.name)}</a>` : esc(b.name)}</span><span class="mut">${b.status === "ok" ? "kept" : b.status === "expired" ? "emptied" : "failed"} · ${when(b.at)}</span></div>`).join("") || '<p class="mut">No backup yet. The first one runs tonight.</p>'}</div>` : ""}`;
    },
    gmail: () => (ownMail()
      ? `<div class="card"><span class="pill ${CRM.gmail.valid() ? "good" : "no"}">${CRM.gmail.valid() ? "Connected" : "Not connected"}</span><h3>${esc(me.email)}</h3><p>Your emails are sent from <b>your own Gmail</b>, never from anyone else's. Press Connect, sign in to Google with this address and allow the CRM to send email. Replies come straight to your inbox.</p><p class="mut">The CRM can only send email on your behalf. It cannot read your inbox. The connection lasts until you close this tab or sign out.</p>
        ${canEmail ? `<div class="bar">${CRM.gmail.valid() ? btn("Send me a test email", "testMail") + btn("Disconnect", "disconnectGmail", "", "ghost") : btn("Connect my Gmail", "connectGmail")}</div>` : '<p class="mut">You do not have email permission. Ask an admin.</p>'}</div>`
      : `<div class="card"><span class="pill good">Owner mailbox</span><h3>${esc(db.gmail)}</h3><p>This mailbox belongs to you, the CRM owner. <b>Nobody else can send from it.</b> Every other person connects their own Gmail before they can send email, and their emails go from their own address.</p><p class="mut">System messages (invitations, password resets, task and automation notices, the agent's briefings) are sent by the CRM from this account. ${db.quota} emails left today.</p>${canEmail ? btn("Send me a test email", "testMail") : ""}</div>`),
    users: () => (db.requests?.length ? `<div class="card highlight"><h2>Access requests (${db.requests.length})</h2>${db.requests.map((r) => `<div class="line"><span>${esc(r.full_name)} · ${esc(r.email)}</span><span>${btn("Approve", "approve", r.id, "btn sm")} ${btn("Dismiss", "dismiss", r.id, "ghost sm")}</span></div>`).join("")}</div>` : "") + `<form class="card" data-form="invite"><div class="eye">Invite someone</div><div class="two">${input("Name", "full_name", "", "required")}${input("Email", "email", "", 'type="email" required')}${select("Role", "role", [["user", "User"], ["admin", "Admin"]], "user")}</div><label class="check"><input type="checkbox" name="can_edit"> Can add and edit</label><label class="check"><input type="checkbox" name="can_email"> Can send email</label><button class="btn">Send invitation</button></form><p></p>` +
      table(["Person", "Role", "Can edit", "Can email", "Active", ""], db.users.map((p) => (p.id === me.id ? `<tr><td>${esc(p.full_name)} (you)<div class="mut">${esc(p.email)}</div></td><td>${p.role}</td><td colspan="4" class="mut">Another admin can change your access</td></tr>` : `<tr><td>${esc(p.full_name)}<div class="mut">${esc(p.email)}</div></td>
        <td><select data-u="role">${options(["user", "admin"], p.role)}</select></td><td><input type="checkbox" data-u="can_edit"${p.can_edit ? " checked" : ""}></td><td><input type="checkbox" data-u="can_email"${p.can_email ? " checked" : ""}></td><td><input type="checkbox" data-u="active"${p.active ? " checked" : ""}></td>
        <td>${btn("Save", "saveUser", p.id, "btn sm")} ${btn("Remove", "delUser", p.id, "ghost sm")}</td></tr>`)), ""),
    agent: () => {
      const ag = db.agent || { jobs: [], inbox: [] };
      const pending = ag.inbox.filter((i) => i.status === "pending");
      const past = ag.inbox.filter((i) => i.status !== "pending").slice(0, 25);
      const kinds = { followup: "Follow-up", task: "Task", assign: "Lead owner", merge: "Merge duplicates" };
      const person2 = (e) => (e ? person(e) : "everyone");
      const item = (i) => `<div class="line agent-item"><span><span class="pill">${kinds[i.kind] || i.kind}</span> <b>${esc(i.title)}</b><div class="mut">${esc(i.detail)}${i.detail ? " · " : ""}for ${esc(person2(i.for_email))} · ${when(i.created_at)}</div></span>
        <span>${canEdit ? btn(i.kind === "merge" ? "Merge" : i.draft && canEmail ? "Create task and write email" : "Approve", "agentApprove", i.id, "btn sm") : ""} ${btn("Dismiss", "agentDismiss", i.id, "ghost sm")}</span></div>`;
      const done = (i) => `<div class="line"><span>${esc(i.title)}</span><span class="mut">${i.status === "dismissed" ? "Dismissed" : /autopilot/.test(i.by) ? "Done by the agent (autopilot)" : `Approved by ${esc(person2(i.by))}`} · ${when(i.at || i.created_at)}</span></div>`;
      const batch = pending.filter((i) => i.kind !== "merge" && !i.draft).length;
      const inbox = `<div class="card"><h2>Inbox${pending.length ? ` (${pending.length})` : ""}</h2><p class="mut">What the agent prepared and wants your yes on. Nothing here has been sent to a customer.</p>
        ${pending.map(item).join("") || '<p class="mut">All clear. The agent has nothing waiting for you.</p>'}
        ${canEdit && batch > 1 ? `<div class="bar">${btn(`Approve all ${batch} tasks and owners`, "agentApproveAll", "", "ghost")}</div>` : ""}</div>`;
      const mode = (j) => (!j.active ? "off" : j.auto ? "auto" : "ask");
      const jobs = admin ? `<div class="card"><h2>Jobs</h2><p class="mut">Off, Ask first (suggestions wait in the Inbox) or Autopilot (the agent just does it). Autopilot only does internal work: tasks, owners, briefings. Emails to customers always wait for you.</p>
        <div class="scroll"><table><thead><tr><th>Job</th><th>Mode</th><th>Setting</th><th>Last run</th><th></th></tr></thead><tbody>${ag.jobs.map((j) => `<tr><td><b>${esc(j.title)}</b><div class="mut">${esc(j.about)}</div></td>
          <td><select data-j="mode" style="min-width:8.5rem">${options([["off", "Off"], ["ask", "Ask first"], ...(j.canAuto ? [["auto", "Autopilot"]] : [])], mode(j))}</select></td>
          <td>${j.unit ? `<input data-j="param" type="number" min="0" max="365" value="${esc(j.param)}" style="width:5rem"> <span class="mut">${esc(j.unit)}</span>` : '<span class="mut">none</span>'}</td>
          <td>${j.last_run ? `${when(j.last_run)}<div class="mut">${esc(j.last_result)}</div>` : '<span class="mut">never</span>'}</td>
          <td>${btn("Save", "agentSave", j.job, "btn sm")} ${btn("Run now", "agentRunJob", j.job, "ghost sm")}</td></tr>`).join("")}</tbody></table></div></div>` : "";
      return `<div class="card highlight"><h2>Your agent</h2><p class="mut">It works in the background every hour: it finds leads without an owner, deals that went quiet or past their date, duplicates, and emails you a daily briefing and a weekly report. It never emails customers or deletes anything on its own.</p>
        ${admin ? `<div class="bar">${btn("Full autopilot", "agentFull")}${btn("Run all jobs now", "agentRunAll", "", "ghost")}</div><span class="mut">Full autopilot turns every job on, lets the safe ones act by themselves, and keeps duplicate merges and customer emails for your approval.</span>` : ""}</div>
        ${ag.speed ? `<div class="card"><h2>Speed to lead</h2><p>${ag.speed.median_hours === null ? "No website lead has been contacted yet in the last 30 days." : `Website leads get their first contact after a median of <b>${ag.speed.median_hours} hours</b> (${ag.speed.answered} contacted in the last 30 days).`} ${ag.speed.waiting ? `<b>${ag.speed.waiting}</b> still waiting for a first contact.` : "Nobody is waiting."}</p></div>` : ""}
        ${inbox}${jobs}${past.length ? `<div class="card"><h2>What the agent did</h2>${past.map(done).join("")}</div>` : ""}`;
    },
    automations: () => {
      const names = { lead_added: "A new lead is added", added_to_list: "A contact is added to a list", deal_created: "A deal is created", deal_stage: "A deal changes stage", form_submitted: "A website form is submitted" };
      const who = (v) => (v === "admins" ? "all admins" : v === "owner" ? "the owner" : person(v));
      const describe = (a) => (a.type === "add_to_list" ? `Add to the list "${esc(db.lists.find((l) => l.id === a.list_id)?.name || "(deleted list)")}"` : a.type === "notify" ? `Email ${esc(who(a.to))}` : a.type === "email_contact" ? `Email the person: "${esc(a.subject)}"` : a.type === "create_task" ? `Create task "${esc(a.title)}" for ${esc(who(a.assignee))}${Number(a.days) ? `, due in ${a.days} day(s)` : ""}` : `Set status to ${esc(a.status)}`);
      const rows = (db.workflows || []).filter((w) => found(w.name)).map((w) => `<tr><td>${btn(esc(w.name), "workflow", w.id, "link")}</td>
        <td>${names[w.trigger]}${w.trigger === "deal_stage" && w.stage ? ` to <b>${esc(w.stage)}</b>` : ""}${w.trigger === "form_submitted" ? ` (${w.list_id ? esc(db.forms.find((f) => f.id === w.list_id)?.name || "deleted form") : "any form"})` : ""}${w.trigger === "added_to_list" ? ` ${w.list_id ? `(${esc(db.lists.find((l) => l.id === w.list_id)?.name || "deleted list")})` : "(any list)"}` : ""}</td>
        <td>${(w.actions || []).map((a) => `<div>${describe(a)}</div>`).join("")}</td><td>${w.runs || 0}${w.last_run ? `<div class="mut">${when(w.last_run)}</div>` : ""}</td>
        <td><span class="pill ${w.active ? "good" : "no"}">${w.active ? "On" : "Off"}</span></td><td>${btn(w.active ? "Turn off" : "Turn on", "flipWorkflow", w.id, "ghost sm")} ${btn("Delete", "delWorkflow", w.id, "ghost sm")}</td></tr>`);
      return `<div class="card highlight"><h2>Automations</h2><p class="mut">Choose what starts it and what should happen. For example: when a deal moves to Won, email the admins the amount and stage. Emails go from the CRM's Gmail. Each run is written to the Activity log.</p></div>` +
        table(["Name", "When", "Then", "Runs", "Status", ""], rows, `<h3>No automations yet</h3><span class="mut">Create one to add new leads to a list, tell the admins when a deal changes stage, or create tasks automatically.</span>${btn("Create automation", "workflow")}`);
    },
    activity: () => table(["When", "Who", "What", "Detail"], db.log.filter((l) => found(l.actor_email, l.action, l.detail)).map((l) => `<tr><td>${when(l.at)}</td><td>${esc(l.actor_email)}</td><td>${esc(l.action)}</td><td>${esc(readable(l.detail))}</td></tr>`), "<h3>Nothing yet</h3>"),
  };

  /* ---------- pop-up forms ---------- */
  const close = () => { $("modal").hidden = true; $("modal").innerHTML = ""; state.imp = null; };
  const popup = (title, fields, form, id = "", extra = "") => {
    $("modal").hidden = false;
    $("modal").innerHTML = `<form data-form="${form}" data-id="${id}"><h3>${title}</h3>${fields}<div class="bar"><button class="btn">Save</button>${btn("Cancel", "close", "", "ghost")}${extra}</div></form>`;
    $("modal").querySelector("input,select,textarea")?.focus();
  };
  const forms = {
    form: (id) => {
      const f = db.forms.find((x) => x.id === id) || { fields: "first_name,last_name,company,message", active: true, thanks: "Thank you. We will be in touch." };
      const on = String(f.fields).split(",");
      popup(id ? "Edit form" : "Create website form", `${input("Form name", "name", f.name, 'required maxlength="80" placeholder="Contact us"')}${select("Add new enquiries to a list", "list_id", listChoices(), f.list_id, "No list")}
        <div class="eye">Questions (email and consent are always asked)</div><div class="bar">${Object.entries(fieldNames).map(([k, label]) => `<label class="check"><input type="checkbox" name="field_${k}"${on.includes(k) ? " checked" : ""}> ${label}</label>`).join("")}</div>
        ${input("Message shown after sending", "thanks", f.thanks, 'maxlength="200"')}<label class="check"><input type="checkbox" name="active"${f.active ? " checked" : ""}> Form is live</label>`, "saveForm", id);
    },
    code: (id) => {
      $("modal").hidden = false;
      $("modal").innerHTML = `<div><h3>Connect to your website</h3>${siteCodes(id)}
        <div class="bar">${btn("WordPress plugin and steps", "toConnect", id)}<a class="ghost" href="${siteUrl()}form.html#f=${id}" target="_blank" rel="noopener">Open the form</a>${btn("Close", "close", "", "ghost")}</div></div>`;
    },
    contact: (id) => {
      const c = contact(id) || { status: "Lead" };
      popup(id ? "Edit contact" : "Create contact", `<div class="two">${input("Email", "email", c.email, 'type="email" required')}${input("First name", "first_name", c.first_name)}${input("Last name", "last_name", c.last_name)}${input("Company", "company", c.company)}${input("Phone", "phone", c.phone)}${select("Status", "status", db.statuses, c.status)}${ownerSelect("Owner", c.owner)}${input("Tags, separated by commas", "tags", c.tags, 'maxlength="300"')}</div>`, "saveContact", id);
    },
    workflow: (id) => {
      const w = (db.workflows || []).find((x) => x.id === id) || { trigger: "deal_stage", stage: "Won", active: true, actions: [{ type: "notify", to: "admins" }] };
      const act = (t) => (w.actions || []).find((a) => a.type === t);
      const L = act("add_to_list"), N = act("notify"), T = act("create_task"), S = act("set_status"), E = act("email_contact");
      const people = [["admins", "All admins"], ["owner", "The owner of the deal or contact"], ...team().map((p) => [p.email, p.full_name])];
      popup(id ? "Edit automation" : "Create automation", `${input("Name", "name", w.name, 'required maxlength="80" placeholder="Tell admins when a deal is won"')}
        <div class="eye">When this happens</div>
        ${select("Trigger", "trigger", [["lead_added", "A new lead is added"], ["added_to_list", "A contact is added to a list"], ["deal_created", "A deal is created"], ["deal_stage", "A deal changes stage"], ["form_submitted", "A website form is submitted"]], w.trigger)}
        <div data-only="deal_stage">${select("Only when the deal moves to", "stage", db.stages, w.stage, "Any stage")}</div>
        <div data-only="added_to_list">${select("Only for this list", "list_id", listChoices(), w.list_id, "Any list")}</div>
        <div data-only="form_submitted">${select("Only for this form", "form_id", db.forms.map((f) => [f.id, f.name]), w.list_id, "Any form")}</div>
        <div class="eye">Then do this</div>
        <div class="card"><label class="check"><input type="checkbox" name="a_mail"${E ? " checked" : ""}> Send an email to the person (for example a welcome email)</label>${input("Subject", "m_subject", E?.subject || "Welcome, thank you for getting in touch", 'maxlength="200"')}<label>Message<textarea name="m_body" rows="5" maxlength="5000">${esc(E?.body || "Hi {first_name},\n\nThank you for getting in touch. We have received your message and will be in touch soon.\n\nBest regards")}</textarea></label><span class="mut">Goes to the person who triggered it. Never to people who unsubscribed, and a link to unsubscribe is added.</span></div>
        <div class="card"><label class="check"><input type="checkbox" name="a_list"${L ? " checked" : ""}> Add the contact to a list</label>${select("List", "a_list_id", listChoices(), L?.list_id, "Choose a list")}</div>
        <div class="card"><label class="check"><input type="checkbox" name="a_notify"${N ? " checked" : ""}> Send an email with the details (deal amount and stage, or lead details)</label>${select("Send it to", "n_to", people, N?.to || "admins")}${input("Extra note (optional)", "n_note", N?.note, 'maxlength="500"')}</div>
        <div class="card"><label class="check"><input type="checkbox" name="a_task"${T ? " checked" : ""}> Create a task</label>${input("Task", "t_title", T?.title || "Follow up {name}", 'maxlength="200"')}<div class="two">${input("Due in days", "t_days", T?.days ?? 2, 'type="number" min="0" max="365"')}${select("Assign to", "t_who", people.filter(([v]) => v !== "admins"), T?.assignee || "owner")}</div></div>
        <div class="card"><label class="check"><input type="checkbox" name="a_status"${S ? " checked" : ""}> Change the contact's status</label>${select("New status", "s_status", db.statuses, S?.status || "Contacted")}</div>
        <span class="mut">You can use {deal}, {amount}, {stage}, {name}, {company} and {list} in the task title and note.</span>
        <label class="check"><input type="checkbox" name="active"${w.active ? " checked" : ""}> Automation is on</label>`, "saveWorkflow", id);
      const m = $("modal"), sync = () => m.querySelectorAll("[data-only]").forEach((el) => (el.hidden = el.dataset.only !== m.querySelector("[name=trigger]").value));
      m.querySelector("[name=trigger]").addEventListener("change", sync);
      sync();
    },
    list: (id) => popup(id ? "Rename list" : "Create list", input("List name", "name", db.lists.find((l) => l.id === id)?.name, 'required maxlength="80"'), "saveList", id),
    deal: (id, contactId = "", title = "") => {
      const d = db.deals.find((x) => x.id === id) || { stage: "New", contact_id: contactId, value: 0, title, owner: me.email };
      popup(id ? "Edit deal" : "Create deal", `${input("Deal name", "title", d.title, "required")}<div class="two">${select("Contact", "contact_id", contactChoices(), d.contact_id, "No contact")}${select("Stage", "stage", db.stages, d.stage)}${input("Value", "value", d.value, 'type="number" min="0" step="0.01"')}${select("Currency", "currency", db.currencies || ["SEK"], d.currency || "SEK")}${input("Close date", "close_date", d.close_date, 'type="date"')}${ownerSelect("Owner", d.owner)}${input("Lost reason (for lost deals)", "lost_reason", d.lost_reason, 'maxlength="200"')}</div><label>Note<textarea name="note" rows="3">${esc(d.note)}</textarea></label>`, "saveDeal", id, id && canEdit ? btn("Delete deal", "delDeal", id, "ghost") : "");
    },
    task: (contactId = "", id = "") => {
      const t = db.tasks.find((x) => x.id === id) || { contact_id: contactId, owner: me.email, priority: "Normal", type: "To-do" };
      popup(id ? "Edit task" : "Create task", `${input("Task", "title", t.title, "required")}<div class="two">${input("Due date", "due", t.due, 'type="date"')}${select("Contact", "contact_id", contactChoices(), t.contact_id, "No contact")}${ownerSelect("Assigned to", t.owner)}${select("Priority", "priority", ["Normal", "High", "Low"], t.priority || "Normal")}${select("Type", "type", ["To-do", "Call", "Email", "Meeting"], t.type || "To-do")}</div>`, "saveTask", id);
    },
    template: (id) => {
      const t = db.templates.find((x) => x.id === id) || {};
      popup(id ? "Edit template" : "Create template", `${input("Template name", "name", t.name, "required")}${input("Subject", "subject", t.subject, "required")}<label>Message<textarea name="body" rows="8" required>${esc(t.body)}</textarea></label><span class="mut">Use {first_name}, {last_name} or {company}.</span>`, "saveTemplate", id);
    },
  };

  /* ---------- import ---------- */
  const fields = { email: "Email", first_name: "First name", last_name: "Last name", company: "Company", phone: "Phone" };
  const guesses = { email: /e-?mail|e-?post/i, first_name: /first|förnamn|^name$|full name|^namn$/i, last_name: /last|surname|efternamn/i, company: /company|organi[sz]ation|account|företag/i, phone: /phone|mobile|telefon/i };
  // Reads comma, semicolon or tab separated text, including quoted cells.
  function parse(text) {
    text = text.replace(/^﻿/, "");
    const first = text.split("\n")[0];
    const sep = ["\t", ";", ","].sort((a, b) => first.split(b).length - first.split(a).length)[0];
    const rows = [[]];
    let cell = "", quoted = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (quoted) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') quoted = false; else cell += ch; }
      else if (ch === '"' && !cell) quoted = true;
      else if (ch === sep) { rows.at(-1).push(cell); cell = ""; }
      else if (ch === "\n") { rows.at(-1).push(cell); cell = ""; rows.push([]); }
      else if (ch !== "\r") cell += ch;
    }
    rows.at(-1).push(cell);
    return rows.filter((r) => r.some((v) => v.trim()));
  }
  function importStart() {
    $("modal").hidden = false;
    $("modal").innerHTML = `<div><h3>Import contacts</h3>
      ${admin ? `<form data-form="sheet" class="card"><label>Google Sheet link<input name="url" type="url" placeholder="https://docs.google.com/spreadsheets/d/..." required></label><button class="btn sm">Read sheet</button></form>` : ""}
      <div class="card"><div class="eye">Or upload a CSV file</div><p>${btn("Choose file", "file", "", "ghost")}</p></div>
      <form data-form="paste" class="card"><label>Or paste rows copied from a sheet, with the header row<textarea name="text" rows="4" required></textarea></label><button class="btn sm">Preview</button></form>
      <div>${btn("Cancel", "close", "", "ghost")}</div></div>`;
  }
  function importMap(values, source = "") {
    if (values.length < 2) return toast("Need a header row and at least one contact");
    const head = values[0].map((h) => String(h).trim());
    state.imp = { head, rows: values.slice(1) };
    const columns = head.map((h, i) => [String(i), h || `Column ${i + 1}`]);
    $("modal").hidden = false;
    $("modal").innerHTML = `<form data-form="import"><h3>Match your columns</h3>${source}<div class="mut">${state.imp.rows.length} rows found</div>
      <div class="two">${Object.entries(fields).map(([k, label]) => select(label, k, columns, String(head.findIndex((h) => guesses[k].test(h))), "Skip")).join("")}</div>
      <div class="two">${select("Add to a list", "list_id", listChoices(), "", "No list")}${input("Or create a new list", "list_name", "", 'maxlength="80"')}</div>
      <div class="card scroll"><table><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${state.imp.rows.slice(0, 3).map((r) => `<tr>${head.map((_, i) => `<td>${esc(r[i])}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
      <div class="bar"><button class="btn">Import</button>${btn("Cancel", "close", "", "ghost")}</div></form>`;
  }

  /* ---------- drawing ---------- */
  function render() {
    const p = page();
    const group = Object.keys(menu).find((k) => p in menu[k][1]);
    $("rail").innerHTML = `<a href="#home" title="Home" aria-label="Home" aria-current="${p === "home"}"><svg viewBox="0 0 24 24">${icons.home}</svg></a>` + Object.entries(menu).map(([k, [label]]) => `<button type="button" data-group="${k}" aria-current="${k === group}" title="${label}" aria-label="${label}"><svg viewBox="0 0 24 24">${icons[k]}</svg></button>`).join("");
    $("title").textContent = titles[p];
    $("actions").innerHTML = actions[p]?.() || "";
    $("view").innerHTML = pages[p]();
  }
  let closing, opening;
  function flyout(group) {
    const [label, items] = menu[group], fly = $("fly");
    clearTimeout(closing);
    fly.classList.remove("closing");
    if (!fly.hidden && fly.dataset.group === group) return;
    fly.dataset.group = group;
    fly.innerHTML = `<h3>${label}</h3>${Object.entries(items).map(([k, v]) => `<a href="#${k}"${k === page() ? ' aria-current="page"' : ""}>${v}</a>`).join("")}`;
    fly.hidden = false;
    fly.style.animation = "none";
    fly.offsetWidth; // restarts the slide when moving from one menu icon to another
    fly.style.animation = "";
  }
  const closeFly = (wait = 0) => {
    clearTimeout(opening);
    clearTimeout(closing);
    closing = setTimeout(() => {
      $("fly").classList.add("closing");
      closing = setTimeout(() => { $("fly").hidden = true; $("fly").classList.remove("closing"); }, 160);
    }, wait);
  };
  const hover = matchMedia("(hover: hover)").matches;
  if (hover) {
    $("rail").addEventListener("pointerover", (e) => {
      const g = e.target.closest("[data-group]")?.dataset.group;
      clearTimeout(opening);
      if (g) opening = setTimeout(() => flyout(g), $("fly").hidden ? 60 : 0);
      else if (e.target.closest("a")) closeFly();
    });
    const inside = () => { clearTimeout(closing); $("fly").classList.remove("closing"); };
    [$("rail"), $("fly")].forEach((el) => { el.addEventListener("pointerenter", inside); el.addEventListener("pointerleave", () => closeFly(280)); });
  }
  async function load() {
    const fresh = !sandbox && CRM.fresh;
    CRM.fresh = null;
    db = fresh || await api("data");
    version++;
    keep();
  }
  const undoMerge = (r) => r?.trash_id && ["Undo", () => act(() => api("undo", { id: r.trash_id }), "Merge undone")];
  /** Runs an action, reloads and redraws. */
  async function act(work, done, undo) {
    try {
      const result = await work();
      await load();
      render();
      if (done) toast(typeof done === "function" ? done(result) : done, undo?.(result));
      return true;
    } catch (e) {
      toast(e.message);
      return false;
    }
  }
  /** Everyone except the CRM owner sends from their own Gmail, in their own browser. */
  const ownMail = () => !sandbox && !me.owner;
  if (ownMail()) CRM.gmail.warm().catch(() => {});
  const fromAddr = () => (ownMail() ? me.email : db.gmail);
  async function sendOwn({ list_id, contact_id, subject, body, test }) {
    await CRM.gmail.ensure(me.email); // opens Google's window first, while the click is fresh
    const plan = await api("prepareSend", { list_id, contact_id, subject, body, test });
    if (!plan.messages.length) throw new Error("Nobody to email");
    const r = await CRM.gmail.send(plan.messages);
    const ids = r.sent.filter(Boolean), eids = Object.fromEntries(plan.messages.filter((m) => m.email_id).map((m) => [m.contact_id, m.email_id]));
    if (ids.length || (test && r.sent.length)) await api("recordSent", { contact_ids: ids, ids: eids, subject, test: !!test });
    if (r.error) throw new Error(r.sent.length ? `Sent ${r.sent.length}, then stopped: ${r.error}` : r.error);
    return { sent: r.sent.length, left: plan.left, skipped: plan.skipped };
  }
  const sent = (r) => `Sent ${r.sent}${r.left ? `, ${r.left} still to send` : ""}${r.skipped ? `, ${r.skipped} skipped` : ""}`;

  /* ---------- events ---------- */
  document.addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target, kind = f.dataset.form, id = f.dataset.id || "", button = e.submitter;
    const v = Object.fromEntries(new FormData(f));
    if (kind === "paste") return importMap(parse(v.text));
    if (kind === "seqFor") { if (await act(() => api("enroll", { id: v.seq, contact_ids: [id] }), (r) => (r.enrolled ? "Added to the sequence" : "Not added: already in it, opted out or a customer"))) close(); return; }
    if (kind === "view") { saveViews([...views(), { name: v.name, filter: { ...state.filter } }].slice(-6)); close(); return render(); }
    if (kind === "merge") {
      if (v.remove_id && confirm("Merge these two contacts? You can undo it for 30 days.") && await act(() => api("mergeContacts", { keep_id: id, remove_id: v.remove_id }), "Contacts merged", undoMerge)) close();
      return;
    }
    // Warn before adding someone who looks like a contact you already have.
    if (kind === "saveContact" && !id) {
      const same = db.contacts.find((c) => alike(c, v));
      if (same && !confirm(`This looks like ${name(same)} (${same.email}). Create a new contact anyway?`)) return;
    }
    if (button) button.disabled = true;
    if (kind === "sheet") {
      try {
        const r = await api("readSheet", { url: v.url });
        state.url = v.url;
        importMap(r.values, `<label>Tab<select id="tab">${options(r.tabs, r.tab)}</select></label>`);
      } catch (err) { toast(err.message); }
    } else if (kind === "import") {
      const rows = state.imp.rows.map((r) => {
        const row = Object.fromEntries(Object.keys(fields).map((k) => [k, v[k] === "" ? "" : String(r[v[k]] ?? "").trim()]));
        // One "name" column: split it into first and last name.
        if (!row.last_name && row.first_name.includes(" ")) [row.first_name, row.last_name] = [row.first_name.split(" ")[0], row.first_name.split(" ").slice(1).join(" ")];
        return row;
      });
      if (await act(() => api("import", { rows, list_id: v.list_id, list_name: v.list_name }), (r) => `${r.added} added, ${r.updated} already there, ${r.skipped} skipped`)) close();
    } else if (kind === "send") {
      const test = button?.name === "test";
      const n = members(v.list_id).filter((c) => !c.do_not_email).length;
      if (button?.name === "schedule" && ownMail()) { toast("Scheduling uses the owner's mailbox. Press Send to send now from your own Gmail."); button.disabled = false; return; }
      if (button?.name === "schedule") {
        const at = v.at ? new Date(v.at) : null;
        if (!v.list_id) toast("Choose a list first");
        else if (!at || at <= new Date()) toast("Pick a time in the future");
        else if (sandbox || confirm(`Schedule this email to ${n} contact(s) for ${when(at)}?`)) await act(() => api("scheduleSend", { list_id: v.list_id, subject: v.subject, body: v.body, at: at.toISOString() }), "Email scheduled");
        button.disabled = false;
        return;
      }
      if (test && ownMail()) await act(() => sendOwn({ test: true, subject: v.subject, body: v.body }), "Test email sent to you");
      else if (ownMail() && v.list_id) { if (confirm(`Send this email to ${Math.min(n, 50)} contact(s) from ${me.email}?`)) await act(() => sendOwn({ list_id: v.list_id, subject: v.subject, body: v.body }), sent); }
      else if (test) await act(() => api("send", { test: true, subject: v.subject, body: v.body }), "Test email sent to you");
      else if (!v.list_id) toast("Choose a list first");
      else if (sandbox || confirm(`Send this email to ${Math.min(n, 50)} contact(s) from ${fromAddr()}?`)) await act(() => api("send", { list_id: v.list_id, subject: v.subject, body: v.body }), sent);
    } else if (kind === "one") {
      if (await act(() => (ownMail() ? sendOwn({ contact_id: id, subject: v.subject, body: v.body }) : api("send", { contact_id: id, subject: v.subject, body: v.body })), sent)) close();
    } else if (kind === "note") {
      state.note.text = "";
      document.activeElement?.blur();
      await later("saveNote", { contact_id: state.record, kind: v.kind, text: v.text }, "Activity logged");
    } else if (kind === "profile") {
      document.activeElement?.blur();
      await later("saveProfile", { ...v, full_name: v.full_name.trim(), alerts_leads: !!v.alerts_leads, alerts_tasks: !!v.alerts_tasks }, "Profile saved");
    } else if (kind === "password") {
      try { await api("changePassword", v); f.reset(); toast("Password changed"); } catch (err) { toast(err.message); }
    } else if (kind === "approve") {
      if (await act(() => api("admin-users", { action: "invite", ...v, can_edit: !!v.can_edit, can_email: !!v.can_email }), "Invitation sent")) close();
    } else if (kind === "saveContact" && db.contacts.some((c) => c.email === v.email.trim().toLowerCase() && c.id !== id)) {
      toast("A contact with this email already exists");
    } else if (kind === "saveWorkflow") {
      const actions = [];
      if (v.a_mail) actions.push({ type: "email_contact", subject: v.m_subject, body: v.m_body });
      if (v.a_list) actions.push({ type: "add_to_list", list_id: v.a_list_id });
      if (v.a_notify) actions.push({ type: "notify", to: v.n_to, note: v.n_note });
      if (v.a_task) actions.push({ type: "create_task", title: v.t_title, days: Number(v.t_days) || 0, assignee: v.t_who });
      if (v.a_status) actions.push({ type: "set_status", status: v.s_status });
      if (!actions.length) toast("Tick at least one thing to do");
      else if (v.a_list && !v.a_list_id) toast("Choose the list");
      else {
        close();
        await later("saveWorkflow", { id, name: v.name, trigger: v.trigger, stage: v.trigger === "deal_stage" ? v.stage : "", list_id: v.trigger === "added_to_list" ? v.list_id : v.trigger === "form_submitted" ? v.form_id : "", active: !!v.active, actions }, "Automation saved");
      }
    } else if (kind === "saveForm") {
      const fields = Object.keys(fieldNames).filter((k) => v[`field_${k}`]);
      close();
      await later("saveForm", { id, name: v.name, list_id: v.list_id, thanks: v.thanks, active: !!v.active, fields }, "Form saved");
    } else if (kind === "invite") {
      await act(() => api("admin-users", { action: "invite", ...v, can_edit: !!v.can_edit, can_email: !!v.can_email }), "Invitation sent");
    } else if (kind) {
      if (kind === "saveTask" && id) v.done = !!db.tasks.find((x) => x.id === id)?.done; // editing must not reopen it
      const convert = f.dataset.convert;
      if (v.email) v.email = v.email.trim().toLowerCase();
      close();
      await later(kind, { ...v, id }, "Saved");
      const c = convert && contact(convert);
      if (c) await later("saveContact", { ...c, status: "Interested" }, "Lead converted to a deal");
    }
    if (button) button.disabled = false;
  });

  // Crops to a square and shrinks, so the photo stays small enough to keep in the sheet.
  async function setPhoto(file) {
    try {
      const img = await createImageBitmap(file), side = Math.min(img.width, img.height);
      const c = Object.assign(document.createElement("canvas"), { width: 160, height: 160 });
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, 160, 160);
      ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 160, 160);
      later("saveProfile", { full_name: me.full_name, photo: c.toDataURL("image/jpeg", 0.82) }, "Photo saved");
    } catch { toast("That file is not a picture I can read"); }
  }
  const clicks = {
    photo: () => $("photoFile").click(),
    noPhoto: () => later("saveProfile", { full_name: me.full_name, photo: "" }, "Photo removed"),
    preview: (id) => {
      const t = CRM_STARTERS.find((x) => x.id === id);
      $("modal").hidden = false;
      $("modal").innerHTML = `<div><h3>${esc(t.name)}</h3><div><b>Subject:</b> ${esc(t.subject)}</div><div class="card preview">${esc(t.body)}</div><div class="bar">${canEmail ? btn("Use this email", "useStarter", id) + btn("Save to my templates", "keepStarter", id, "ghost") : ""}${btn("Close", "close", "", "ghost")}</div></div>`;
    },
    useStarter: (id) => { const t = CRM_STARTERS.find((x) => x.id === id); Object.assign(state.draft, { subject: t.subject, body: t.body }); close(); location.hash = "email"; },
    keepStarter: (id) => { const t = CRM_STARTERS.find((x) => x.id === id); close(); later("saveTemplate", { name: t.name, subject: t.subject, body: t.body }, "Saved to my templates"); },
    approve: (id) => {
      const r = db.requests.find((x) => x.id === id);
      popup("Approve access", `<div class="two">${input("Name", "full_name", r.full_name, "required")}${input("Email", "email", r.email, 'type="email" required readonly')}${select("Role", "role", [["user", "User"], ["admin", "Admin"]], "user")}</div><label class="check"><input type="checkbox" name="can_edit"> Can add and edit</label><label class="check"><input type="checkbox" name="can_email"> Can send email</label><span class="mut">Check you know this person before approving.</span>`, "approve");
      $("modal").querySelector(".btn").textContent = "Approve and invite";
    },
    dismiss: (id) => act(() => api("admin-users", { action: "dismiss", id }), "Request dismissed"),
    tour: () => tour.start(),
    close, import: importStart, file: () => $("file").click(),
    openCompany: (n) => { state.company = n; location.hash = "company"; },
    taskView: (v) => { state.taskView = v; render(); },
    editTask: (id) => forms.task("", id),
    toConnect: (id) => { state.formId = id; close(); location.hash = "connect"; },
    view: (i) => { state.filter = { ...views()[i].filter }; render(); },
    dropView: (i) => { saveViews(views().filter((_, n) => n !== Number(i))); render(); },
    clearFilter: () => { state.filter = { status: "", owner: "", tag: "", source: "", sort: state.filter.sort }; render(); },
    saveView: () => popup("Save this view", input("Name", "name", "", 'required maxlength="30"'), "view"),
    duplicates: () => {
      const pairs = duplicates().slice(0, 30);
      $("modal").hidden = false;
      $("modal").innerHTML = `<div><h3>Possible duplicates</h3>${pairs.map(([a, b]) => `<div class="card"><div class="line"><span><b>${esc(name(a))}</b> ${esc(a.email)}</span>${btn("Keep this one", "keep", `${a.id}|${b.id}`, "btn sm")}</div><div class="line"><span><b>${esc(name(b))}</b> ${esc(b.email)}</span>${btn("Keep this one", "keep", `${b.id}|${a.id}`, "btn sm")}</div></div>`).join("") || "<p>No likely duplicates found.</p>"}<div>${btn("Close", "close", "", "ghost")}</div></div>`;
    },
    merge: (id) => {
      const c = contact(id);
      popup(`Merge into ${esc(name(c))}`, `<span class="mut">The contact you choose is removed. Its deals, tasks, notes, emails and lists move to ${esc(c.email)}.</span>${select("Duplicate to remove", "remove_id", contactChoices().filter(([x]) => x !== id), "", "Choose a contact")}`, "merge", id);
      $("modal").querySelector(".btn").textContent = "Merge";
    },
    keep: (ids) => {
      const [keep_id, remove_id] = ids.split("|");
      if (confirm(`Merge ${contact(remove_id).email} into ${contact(keep_id).email}? You can undo it for 30 days.`)) act(() => api("mergeContacts", { keep_id, remove_id }), "Contacts merged", undoMerge).then((ok) => ok && close());
    },
    cancelMail: (id) => act(() => api("cancelScheduled", { id }), "Scheduled email cancelled"),
    csvContacts: () => download("contacts.csv", csv(["Email", "First name", "Last name", "Company", "Phone", "Status", "Owner", "Source", "Tags", "Opted out"], db.contacts.map((c) => [c.email, c.first_name, c.last_name, c.company, c.phone, c.status, c.owner, c.source, c.tags, c.do_not_email ? "yes" : ""])), "text/csv"),
    csvDeals: () => download("deals.csv", csv(["Deal", "Contact", "Stage", "Value", "Currency", "Owner", "Close date", "Lost reason"], db.deals.map((d) => [d.title, contact(d.contact_id)?.email, d.stage, d.value, d.currency || "SEK", d.owner, d.close_date, d.lost_reason])), "text/csv"),
    backup: () => download(`crm-backup-${today()}.json`, JSON.stringify({ saved: now(), contacts: db.contacts, lists: db.lists, members: db.members, deals: db.deals, tasks: db.tasks, templates: db.templates, forms: db.forms, notes: db.notes, emails: db.emails }, null, 2), "application/json"),
    contact: () => forms.contact(""), edit: (id) => forms.contact(id),
    open: (id) => { state.record = id; state.note = { kind: "note", text: "" }; close(); if (page() === "record") render(); else location.hash = "record"; },
    status: (s) => { const c = contact(state.record); if (c && c.status !== s) later("saveContact", { ...c, status: s }); },
    convert: (id) => {
      const c = contact(id);
      forms.deal("", id, `${c.company || name(c)} opportunity`);
      $("modal").querySelector("form").dataset.convert = id;
    },
    forms: () => { location.hash = "forms"; },
    form: (id) => forms.form(id), code: (id) => forms.code(id),
    copy: async (_, el) => {
      const box = el.parentElement.previousElementSibling.querySelector("textarea");
      try { await navigator.clipboard.writeText(box.value); toast("Copied"); } catch { box.select(); toast("Press Ctrl+C or Cmd+C to copy"); }
    },
    agentApprove: async (id) => {
      const it = (db.agent?.inbox || []).find((x) => x.id === id);
      const ok = await act(() => api("agentDecide", { id, decision: "approve" }), it?.kind === "merge" ? "Merged" : "Done");
      if (ok && it?.draft && canEmail) {
        const c = contact(it.draft.contact_id);
        if (c) {
          popup(`Email ${esc(name(c))}`, `<div class="mut">From ${esc(fromAddr())} to ${esc(c.email)}. Read it, change it, then press Send.</div>${input("Subject", "subject", it.draft.subject, "required")}<label>Message<textarea name="body" rows="8" required>${esc(it.draft.body)}</textarea></label>`, "one", c.id);
          $("modal").querySelector(".btn").textContent = "Send";
        }
      }
    },
    agentDismiss: (id) => act(() => api("agentDecide", { id, decision: "dismiss" }), "Dismissed"),
    agentApproveAll: async () => {
      const items = (db.agent?.inbox || []).filter((i) => i.status === "pending" && i.kind !== "merge" && !i.draft);
      if (!confirm(`Approve ${items.length} tasks and lead owners? Nothing is emailed to customers.`)) return;
      let n = 0;
      await act(async () => { for (const i of items) { await api("agentDecide", { id: i.id, decision: "approve" }); n++; } }, () => `${n} approved`);
    },
    agentSave: (job, el) => {
      const row = el.closest("tr"), mode = row.querySelector('[data-j="mode"]').value, param = row.querySelector('[data-j="param"]');
      act(() => api("agentJob", { job, active: mode !== "off", auto: mode === "auto", ...(param ? { param: Number(param.value) } : {}) }), "Saved");
    },
    agentRunJob: (job) => act(() => api("agentRun", { job }), (r) => `Done: ${r.results[job] ?? 0} item(s)`),
    agentRunAll: () => act(() => api("agentRun", {}), (r) => `Agent finished: ${Object.values(r.results).reduce((a, b) => a + b, 0)} new item(s)`),
    undo: (id) => act(() => api("undo", { id }), "Restored"),
    forgetDevices: () => act(() => api("forgetDevices"), "Trusted browsers removed"),
    backupNow: () => act(() => api("backupNow"), "Backup made"),
    seqNew: () => { state.seq = { id: "", name: "", steps: [{ days: 0, subject: "", body: "" }] }; render(); },
    seqEdit: (id) => { const q = db.sequences.find((x) => x.id === id); state.seq = { id, name: q.name, steps: q.steps.map((x) => ({ ...x })) }; render(); },
    seqCancel: () => { state.seq = null; render(); },
    seqAddStep: () => { state.seq.steps.push({ days: 3, subject: "", body: "" }); render(); },
    seqDelStep: (i) => { state.seq.steps.splice(Number(i), 1); render(); },
    seqSave: async () => { const q = state.seq; if (await act(() => api("saveSequence", { id: q.id || undefined, name: q.name, steps: q.steps.map((x) => ({ ...x, days: Number(x.days) })), active: true }), "Sequence saved")) { state.seq = null; render(); } },
    seqPause: (id) => { const q = db.sequences.find((x) => x.id === id); return act(() => api("saveSequence", { id, name: q.name, steps: q.steps, active: !q.active }), q.active ? "Paused" : "Resumed"); },
    seqDelete: (id) => { if (confirm("Delete this sequence? People still in it will stop receiving it.")) act(() => api("deleteSequence", { id }), "Sequence deleted"); },
    seqStart: (id) => {
      const list = document.querySelector(`[data-seqlist="${id}"]`)?.value;
      if (!list) return toast("Choose a list first");
      const n = members(list).filter((c) => !c.do_not_email).length;
      if (confirm(`Start this sequence for about ${n} contact(s)? The first emails go out from your mailbox.`)) act(() => api("enroll", { id, list_id: list }), (r) => `${r.enrolled} started, ${r.skipped} skipped${r.sent ? `, ${r.sent} sent now` : ""}`);
    },
    seqStop: (id) => act(() => api("stopEnrollment", { id }), "Stopped"),
    seqFor: (id) => {
      if (!db.sequences?.length) return toast("Create a sequence first");
      popup("Add to a sequence", select("Sequence", "seq", db.sequences.filter((q) => q.active).map((q) => [q.id, q.name])), "seqFor", id);
    },
    scanReplies: () => act(() => api("scanReplies"), (r) => `Checked. ${r.found} new reply or bounce`),
    gmailHist: async (id) => {
      try {
        const r = await api("gmailHistory", { contact_id: id });
        $("modal").hidden = false;
        $("modal").innerHTML = `<div class="card"><h3>Gmail history</h3>${r.items.map((m) => `<div class="line"><span><b>${esc(m.subject)}</b><div class="mut">${m.mine ? "You wrote last" : "They wrote last"} · ${m.count} message(s) · ${esc(m.snippet)}</div></span><span class="mut">${when(m.at)}</span></div>`).join("") || '<p class="mut">No emails found with this address.</p>'}<div class="bar">${btn("Close", "close", "", "ghost")}</div></div>`;
      } catch (err) { toast(err.message); }
    },
    saveBooking: () => {
      const v = (i) => $(i).value;
      return act(() => api("saveBooking", { on: $("bkOn").checked, title: v("bkTitle"), minutes: Number(v("bkMin")), start: Number(v("bkStart")), end: Number(v("bkEnd")), horizon: Number(v("bkHor")), notice: Number(v("bkNot")), note: v("bkNote"), days: [...document.querySelectorAll("[data-bkday]:checked")].map((x) => Number(x.dataset.bkday)) }), "Booking settings saved");
    },
    cancelBooking: (id) => { if (confirm("Cancel this meeting and remove it from your calendar?")) act(() => api("cancelBooking", { id }), "Meeting cancelled"); },
    saveGoals: () => act(() => api("saveGoals", { targets: Object.fromEntries([...document.querySelectorAll("[data-target]")].map((x) => [x.dataset.target, Number(x.value) || 0])) }), "Targets saved"),
    cleanCheck: async () => {
      try {
        const r = await api("cleanData", {});
        const msg = `${r.fixed} contact(s) can be tidied (spaces, capital letters).\n${r.total_problems} look wrong (email or phone).\n${r.duplicate_emails} email address(es) appear twice.`;
        if (r.fixed && confirm(msg + "\n\nTidy the first group now?")) await act(() => api("cleanData", { apply: true }), "Contacts tidied");
        else if (!r.fixed) toast(msg.replace(/\n/g, " "));
      } catch (err) { toast(err.message); }
    },
    go: (id) => { close(); location.hash = id; },
    saveScoring: () => {
      const rules = db.score_rules.map((r) => {
        const q = (f) => document.querySelector(`[data-r="${r.key}"][data-f="${f}"]`);
        const out = { key: r.key, points: Number(q("points")?.value ?? r.points), on: q("on") ? q("on").checked : r.on, param: q("param") ? q("param").value : r.param };
        if (r.key === "hot_at") out.points = Number($("hotAt").value);
        if (r.key === "warm_at") out.points = Number($("warmAt").value);
        if (r.key === "track_opens") out.on = $("trackOn").checked;
        return out;
      });
      return act(() => api("saveScoreRules", { rules }), "Scoring saved");
    },
    resetScoring: () => { if (confirm("Go back to the default scoring?")) act(() => api("saveScoreRules", { reset: true }), "Defaults restored"); },
    agentFull: async () => {
      if (!confirm("Turn on every agent job? Safe jobs will act by themselves (tasks, lead owners, briefings, reports). Duplicate merges and customer emails always wait for you.")) return;
      await act(async () => {
        for (const j of db.agent.jobs) await api("agentJob", { job: j.job, active: true, auto: j.canAuto });
        await api("agentRun", {});
      }, "Full autopilot is on");
    },
    workflow: (id) => forms.workflow(id),
    flipWorkflow: (id) => { const w = db.workflows.find((x) => x.id === id); later("saveWorkflow", { ...w, active: !w.active }, w.active ? "Automation turned off" : "Automation turned on"); },
    delWorkflow: (id) => confirm("Delete this automation?") && later("deleteWorkflow", { id }, "Automation deleted"),
    delForm: (id) => confirm("Delete this form? It stops working on your website.") && later("deleteForm", { id }, "Form deleted"),
    list: (id) => forms.list(id), deal: (id) => forms.deal(id), task: () => forms.task(), template: (id) => forms.template(id),
    dealFor: (id) => forms.deal("", id), taskFor: (id) => forms.task(id),
    openList: (id) => { state.list = id; render(); }, back: () => { state.list = ""; render(); },
    mailList: (id) => { state.draft.list_id = id; location.hash = "email"; },
    mailOne: (id) => {
      const c = contact(id);
      popup(`Email ${esc(name(c))}`, `<div class="mut">From ${esc(fromAddr())} to ${esc(c.email)}</div>${input("Subject", "subject", "", "required")}<label>Message<textarea name="body" rows="8" required></textarea></label>`, "one", id);
      $("modal").querySelector(".btn").textContent = "Send";
    },
    unlist: (id) => later("removeFromList", { list_id: state.list, contact_id: id }, "Removed from list"),
    bulk: () => {
      const list_id = $("bulkList").value, contact_ids = [...state.picked];
      if (!list_id) return toast("Choose a list");
      state.picked.clear();
      later("addToList", { list_id, contact_ids }, `${contact_ids.filter((id) => !db.members.some((m) => m.list_id === list_id && m.contact_id === id)).length} added to the list`);
    },
    delList: (id) => { if (confirm("Delete this list? The contacts stay.")) { state.list = ""; later("deleteList", { id }, "List deleted"); } },
    delDeal: (id) => { if (confirm("Delete this deal?")) { close(); later("deleteDeal", { id }, "Deal deleted"); } },
    delTask: (id) => later("deleteTask", { id }, "Task deleted"),
    delTemplate: (id) => confirm("Delete this template?") && later("deleteTemplate", { id }, "Template deleted"),
    testMail: () => act(() => (ownMail() ? sendOwn({ test: true, subject: "GO MO CRM test", body: "Hi {first_name},\n\nYour Gmail connection works." }) : api("send", { test: true, subject: "GO MO CRM test", body: "Hi {first_name},\n\nYour Gmail connection works." })), "Test email sent to you"),
    connectGmail: async () => { try { await CRM.gmail.connect(me.email); toast("Gmail connected"); render(); } catch (e) { toast(e.message); } },
    disconnectGmail: () => { CRM.gmail.forget(); toast("Gmail disconnected"); render(); },
    saveUser: (id, el) => {
      const row = el.closest("tr"), get = (k) => row.querySelector(`[data-u="${k}"]`);
      act(() => api("admin-users", { action: "update", id, role: get("role").value, can_edit: get("can_edit").checked, can_email: get("can_email").checked, active: get("active").checked }), "Access updated");
    },
    delUser: (id) => confirm("Remove this person's access?") && act(() => api("admin-users", { action: "delete", id }), "User removed"),
    erase: (id) => confirm("Permanently erase this person, with their deals, tasks and email history?") && act(() => api("eraseContact", { id }), "Contact erased").then((ok) => { if (ok) location.hash = "contacts"; }),
    export: async (id) => {
      try {
        const data = await api("exportContact", { id });
        const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" })), download: "contact-data.json" });
        a.click();
        URL.revokeObjectURL(a.href);
      } catch (e) { toast(e.message); }
    },
  };
  document.addEventListener("click", async (e) => {
    const group = e.target.closest("[data-group]");
    if (group?.closest("#rail")) { const g = group.dataset.group; return hover || $("fly").hidden || $("fly").dataset.group !== g ? flyout(g) : ($("fly").hidden = true); }
    if (!e.target.closest("#fly") || e.target.closest("a")) $("fly").hidden = true;
    const el = e.target.closest("[data-act]");
    if (el) clicks[el.dataset.act](el.dataset.id, el);
    else if (e.target.closest("#out")) { try { await server("signOut"); } finally { bye(); } }
  });
  document.addEventListener("change", async (e) => {
    const t = e.target;
    if (t.dataset.pick) { t.checked ? state.picked.add(t.dataset.pick) : state.picked.delete(t.dataset.pick); render(); }
    else if (t.dataset.task) {
      later("saveTask", { ...db.tasks.find((x) => x.id === t.dataset.task), done: t.checked });
    }
    else if (t.dataset.filter) { state.filter[t.dataset.filter] = t.value; render(); }
    else if (t.id === "dealOwner") { state.dealOwner = t.value; render(); }
    else if (t.id === "connectForm") { state.formId = t.value; render(); }
    else if (t.id === "photoFile" && t.files[0]) { const file = t.files[0]; t.value = ""; setPhoto(file); }
    else if (t.id === "file" && t.files[0]) { const text = await t.files[0].text(); t.value = ""; importMap(parse(text)); }
    else if (t.id === "tab") {
      try { const r = await api("readSheet", { url: state.url, tab: t.value }); importMap(r.values, `<label>Tab<select id="tab">${options(r.tabs, r.tab)}</select></label>`); } catch (err) { toast(err.message); }
    } else if (t.name === "template") {
      const tpl = db.templates.find((x) => x.id === t.value);
      if (tpl) { Object.assign(state.draft, { subject: tpl.subject, body: tpl.body }); render(); }
    } else if (t.name === "list_id" && t.closest('[data-form="send"]')) { state.draft.list_id = t.value; render(); }
  });
  document.addEventListener("input", (e) => {
    if (e.target.dataset.seq && state.seq) { const t = e.target; if (t.dataset.i === undefined) state.seq[t.dataset.seq] = t.value; else state.seq.steps[Number(t.dataset.i)][t.dataset.seq] = t.value; return; }
    if (e.target.closest('[data-form="note"]')) state.note[e.target.name] = e.target.value;
    else if (e.target.id === "search") { state.q = e.target.value; render(); }
    else if (e.target.closest('[data-form="send"]') && ["subject", "body"].includes(e.target.name)) state.draft[e.target.name] = e.target.value;
  });
  /* ---------- Ctrl+K: jump to anything ---------- */
  const palette = () => {
    $("modal").hidden = false;
    $("modal").innerHTML = '<div class="card"><input id="pk" placeholder="Jump to a page, contact or deal…" autocomplete="off" aria-label="Jump to"><div id="pkr"></div></div>';
    $("pk").focus();
    const draw = () => {
      const q = $("pk").value.trim().toLowerCase();
      const pg = Object.entries(titles).filter(([, t]) => !q || t.toLowerCase().includes(q)).slice(0, q ? 5 : 8).map(([k, t]) => btn(`Go to ${esc(t)}`, "go", k, "ghost sm"));
      const cs = q ? db.contacts.filter((c) => `${name(c)} ${c.email} ${c.company}`.toLowerCase().includes(q)).slice(0, 6).map((c) => btn(`${esc(name(c))} · ${esc(c.email)}`, "open", c.id, "ghost sm")) : [];
      const ds = q ? db.deals.filter((d) => d.title.toLowerCase().includes(q)).slice(0, 4).map((d) => btn(`Deal: ${esc(d.title)}`, "deal", d.id, "ghost sm")) : [];
      $("pkr").innerHTML = [...cs, ...ds, ...pg].map((x) => `<div class="line">${x}</div>`).join("") || '<p class="mut">Nothing found.</p>';
    };
    $("pk").addEventListener("input", draw);
    $("pk").addEventListener("keydown", (e) => { if (e.key === "Enter") $("pkr").querySelector("button")?.click(); });
    draw();
  };
  document.addEventListener("keydown", (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k" && db) { e.preventDefault(); palette(); } });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") { close(); $("fly").hidden = true; } });
  document.addEventListener("dragstart", (e) => e.target.classList?.contains("deal") && e.dataTransfer.setData("text/plain", e.target.dataset.id));
  document.addEventListener("dragover", (e) => e.target.closest?.(".col") && canEdit && e.preventDefault());
  document.addEventListener("drop", (e) => {
    const col = e.target.closest?.(".col"), d = db.deals.find((x) => x.id === e.dataTransfer.getData("text/plain"));
    if (col && d && canEdit) { e.preventDefault(); const moved = { ...d, stage: col.dataset.stage };
      if (moved.stage === "Lost" && d.stage !== "Lost" && !sandbox) moved.lost_reason = prompt("Why was this deal lost? (optional)") || "";
      later("saveDeal", moved, "Deal moved"); }
  });
  addEventListener("hashchange", () => { close(); state.q = $("search").value = ""; state.list = ""; render(); });

  // Sign out after 30 idle minutes.
  let idle;
  const touch = () => { clearTimeout(idle); idle = setTimeout(async () => { try { await server("signOut"); } finally { bye(); } }, 30 * 60 * 1000); };
  ["click", "keydown", "mousemove"].forEach((n) => addEventListener(n, touch, { passive: true }));
  touch();

  const app = {
    me, canEdit, canEmail, name, page, toast, server,
    get db() { return db; }, state,
    api: (action, input) => api(action, input),
    reload: async () => { await load(); render(); },
    redraw: () => { render(); keep(); },
    open: (id) => clicks.open(id),
    greeting, money,
    setSandbox: (fake) => { if (fake) real = db; else if (real) { db = real; real = null; } sandbox = fake; state.q = $("search").value = ""; state.list = ""; state.picked.clear(); state.draft = { list_id: "", subject: "", body: "" }; close(); },
    closeFly: () => ($("fly").hidden = true),
  };
  // The line changes by the clock, so the whole team sees the same one.
  setInterval(() => { const el = $("motto"); if (el && el.textContent !== motto()) el.textContent = motto(); }, 5000);
  const tour = CRMTour(app);
  CRMAssistant(app, tour);

  let fetched = Date.now();
  const refresh = async (age) => {
    if (sandbox || pending || document.hidden || !$("modal").hidden || Date.now() - fetched < age) return;
    fetched = Date.now();
    const before = version;
    try {
      const data = await server("data");
      CRM.fresh = null;
      if (version !== before || sandbox || pending || JSON.stringify(data) === JSON.stringify(db)) return;
      db = data;
      keep();
      softRender();
    } catch {}
  };
  addEventListener("focus", () => refresh(30000));
  setInterval(() => refresh(120000), 30000);
  who();
  $("who").addEventListener("click", () => { location.hash = "profile"; });
  keep();
  render();
  if (!me.toured) tour.start();
  if (saved) {
    const before = version;
    server("boot").then((now) => {
      if (now.me.role !== me.role || now.me.can_edit !== me.can_edit || now.me.can_email !== me.can_email) {
        sessionStorage.setItem("crm_boot", JSON.stringify(now));
        return location.reload();
      }
      if (version !== before) return; // something was saved meanwhile, and that answer is newer
      Object.assign(me, now.me, { toured: me.toured || now.me.toured });
      if (sandbox) { real = now.db; return; }
      const changed = JSON.stringify(db) !== JSON.stringify(now.db);
      db = now.db;
      keep();
      if (changed) render();
    }).catch((e) => (e.message === "Please sign in again" ? bye() : toast(e.message)));
  }
})();
