// The assistant. Common tasks work without any AI service; an optional AI handles other wording.
// It always asks before changing anything, and it never sends email by itself.
window.CRMAssistant = (app) => {
  const { $, esc } = CRM;
  const log = $("botLog");
  const pages = { home: "Home", leads: "Leads", forms: "Website forms", contacts: "Contacts", companies: "Companies", deals: "Deals", lists: "Lists", tasks: "Tasks", email: "Send email", templates: "Templates", connect: "Website connection", reports: "Reports" };
  const examples = ["Summary", "How do I import contacts?", "Create list VIP", "Add task Call Anna tomorrow"];
  const adminExamples = ["Show open deals", "Which tasks are overdue", "Show newest contacts", "What is our win rate"];
  let pending = null;

  const say = (text, mine = false, buttons = []) => {
    const m = log.appendChild(Object.assign(document.createElement("div"), { className: "msg" + (mine ? " me" : ""), textContent: text }));
    if (buttons.length) {
      const row = log.appendChild(Object.assign(document.createElement("div"), { className: "chips" }));
      buttons.forEach(([label, run]) => {
        const b = row.appendChild(Object.assign(document.createElement("button"), { type: "button", className: "ghost", textContent: label }));
        b.addEventListener("click", (e) => { e.stopPropagation(); run(); });
      });
    }
    log.scrollTop = log.scrollHeight;
    return m;
  };
  const go = (page) => { location.hash = page; };
  const day = (word) => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(word)) return word;
    const d = new Date();
    if (/tomorrow/i.test(word)) d.setDate(d.getDate() + 1);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  };
  const person = (words) => {
    const w = String(words || "").trim().toLowerCase();
    return w ? app.db.contacts.find((c) => c.email === w) || app.db.contacts.find((c) => app.name(c).toLowerCase().includes(w)) : null;
  };
  // Shows what will happen and waits for a yes.
  const confirmThen = (summary, action, input, page) => {
    if (!app.canEdit) return say("You have view access only, so I cannot change records.");
    const ticket = (pending = {});
    say(summary, false, [["Yes, do it", async () => {
      if (pending !== ticket) return;
      pending = null;
      try { await app.api(action, input); await app.reload(); say("Done.", false, [[`Open ${pages[page]}`, () => go(page)]]); }
      catch (e) { say(e.message); }
    }], ["Cancel", () => { if (pending === ticket) { pending = null; say("Cancelled."); } }]]);
  };
  const run = (action, a = {}, reply = "") => {
    if (action === "contact") {
      if (!a.email) return say("Which email address should the contact have?");
      return confirmThen(`Add contact ${[a.first_name, a.last_name].filter(Boolean).join(" ")} <${a.email}>${a.company ? ` at ${a.company}` : ""}?`, "saveContact", { email: a.email, first_name: a.first_name, last_name: a.last_name, company: a.company, status: "Lead" }, "contacts");
    }
    if (action === "deal") {
      if (!a.title) return say("What should the deal be called?");
      const c = person(a.contact), value = Number(a.value) || 0;
      return confirmThen(`Create deal "${a.title}" worth ${value.toLocaleString()}${c ? ` for ${app.name(c)}` : ""}?${a.contact && !c ? `\nI found no contact called "${a.contact}", so it will have none.` : ""}`, "saveDeal", { title: a.title, value, stage: "New", contact_id: c?.id || "" }, "deals");
    }
    if (action === "task") {
      if (!a.title) return say("What is the task?");
      const c = person(a.contact);
      return confirmThen(`Add task "${a.title}"${a.due ? ` due ${a.due}` : ""}?`, "saveTask", { title: a.title, due: a.due || "", contact_id: c?.id || "" }, "tasks");
    }
    if (action === "list") return a.name ? confirmThen(`Create a list called "${a.name}"?`, "saveList", { name: a.name }, "lists") : say("What should the list be called?");
    if (action === "draft" && app.canEmail) {
      Object.assign(app.state.draft, { subject: String(a.subject || ""), body: String(a.body || "") });
      go("email");
      app.redraw();
      return say("I put a draft on the Send email page. Check it, choose a list and send it yourself.");
    }
    if (action === "open" && pages[a.page]) { go(a.page); return say(reply || `Opened ${pages[a.page]}.`); }
    return say(reply || "I did not get that. Try one of these.", false, examples.map((t) => [t, () => ask(t)]));
  };

  // Admins can ask about anything in the CRM. These answers are worked out here, so no data leaves the browser.
  function answer(t) {
    const db = app.db, q = t.toLowerCase().replace(/\?+$/, "");
    const today = new Date().toISOString().slice(0, 10);
    const byId = (id) => db.contacts.find((c) => c.id === id);
    const list = (rows, empty, page) => () => say(rows.length ? `${rows.slice(0, 10).join("\n")}${rows.length > 10 ? `\n…and ${rows.length - 10} more` : ""}` : empty, false, page && rows.length ? [[`Open ${pages[page]}`, () => go(page)]] : []);
    const about = db.contacts.find((c) => q.includes(c.email)) || db.contacts.find((c) => { const n = app.name(c).toLowerCase(); return n.length > 2 && new RegExp(`(^|\\W)${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|\\W)`).test(q); });
    if (about && !/^(add|create|new|find|search)\b/.test(q)) {
      const deals = db.deals.filter((d) => d.contact_id === about.id), last = db.notes.find((n) => n.contact_id === about.id);
      return () => say([`${app.name(about)} (${about.status})`, `Email: ${about.email}`, about.phone && `Phone: ${about.phone}`, about.company && `Company: ${about.company}`, about.source && `Source: ${about.source}`,
        `Deals: ${deals.map((d) => `${d.title} (${d.stage}, ${app.money([d])})`).join("; ") || "none"}`, last && `Last activity: ${String(last.text).split("\n")[0]}`].filter(Boolean).join("\n"), false,
      [["Open contact", () => app.open(about.id)]]);
    }
    const stage = db.stages.find((s) => new RegExp(`\\b${s.toLowerCase()}\\b`).test(q));
    if (/\bdeals?\b|pipeline|revenue|value|win rate/.test(q) && !/^(add|create|new|how (do|can|to))\b/.test(q)) {
      const won = db.deals.filter((d) => d.stage === "Won").length, lost = db.deals.filter((d) => d.stage === "Lost").length;
      if (/win rate|conversion/.test(q)) return () => say(won + lost ? `Win rate: ${Math.round((won / (won + lost)) * 100)}% (${won} won, ${lost} lost)` : "No deals have been won or lost yet.");
      const rows = db.deals.filter((d) => (stage ? d.stage === stage : /open|pipeline/.test(q) ? !["Won", "Lost"].includes(d.stage) : true)).sort((a, b) => b.value - a.value);
      return () => say(rows.length ? `${rows.length} deal(s), total ${app.money(rows)}\n${rows.slice(0, 8).map((d) => `${d.title}: ${d.stage}, ${app.money([d])}${byId(d.contact_id) ? `, ${app.name(byId(d.contact_id))}` : ""}`).join("\n")}` : "No deals match that.", false, [["Open Deals", () => go("deals")]]);
    }
    if (/\btasks?\b|to.?do|overdue|follow.?ups?/.test(q) && !/^(add|create|new|how (do|can|to))\b/.test(q)) {
      const rows = db.tasks.filter((x) => !x.done && (/overdue|late/.test(q) ? x.due && x.due < today : /today/.test(q) ? x.due === today : true)).sort((a, b) => String(a.due || "9").localeCompare(String(b.due || "9")));
      return list(rows.map((x) => `${x.title}${x.due ? `, due ${x.due}` : ""}`), "No tasks match that.", "tasks");
    }
    if (/\b(team|users?|colleagues?|admins?)\b/.test(q) && /^(who|list|show)\b/.test(q)) return list(db.users.map((u) => `${u.full_name}, ${u.email} (${u.role}${u.active ? "" : ", disabled"})`), "No users.", "home");
    const status = db.statuses.find((s) => new RegExp(`\\b${s.toLowerCase()}s?\\b`).test(q));
    const company = (q.match(/\b(?:at|from) (.+)$/) || [])[1];
    if (/^(who|list|show|which|give)\b/.test(q) && (status || company || /contacts?|newest|latest|recent/.test(q))) {
      let rows = db.contacts.filter((c) => (status ? c.status === status : true) && (company ? String(c.company).toLowerCase().includes(company) : true));
      if (/newest|latest|recent/.test(q)) rows = [...rows].reverse().slice(0, 5);
      return list(rows.map((c) => `${app.name(c)}, ${c.email}${c.company ? `, ${c.company}` : ""}`), "No contacts match that.", "contacts");
    }
    if (/source|where.*leads?.*from/.test(q)) {
      const by = {};
      db.contacts.forEach((c) => (by[c.source || "Added by hand"] = (by[c.source || "Added by hand"] || 0) + 1));
      return list(Object.entries(by).map(([k, v]) => `${k}: ${v}`), "No contacts yet.");
    }
    return null;
  }

  // Common requests, understood here in the browser.
  function local(text) {
    const t = text.trim().replace(/[.!]+$/, "");
    let m;
    const db = app.db;
    if (/\btour\b/i.test(t)) return () => app.startTour();
    if (app.me.role === "admin") { const found = answer(t); if (found) return found; }
    if (/^(summary|overview|status|report)\b/i.test(t) || /how (many|much)/i.test(t)) {
      const open = db.deals.filter((d) => !["Won", "Lost"].includes(d.stage));
      return () => say(`Contacts: ${db.contacts.length} (${db.contacts.filter((c) => c.status === "Lead").length} leads)\nLists: ${db.lists.length}\nOpen deals: ${open.length}, value ${app.money(open)}\nWon deals: ${db.deals.filter((d) => d.stage === "Won").length}\nOpen tasks: ${db.tasks.filter((x) => !x.done).length}\nEmails sent: ${db.emails.length}`, false, [["Open Home", () => go("home")]]);
    }
    if (/^(how|where|help)\b|what can you/i.test(t)) {
      const help = [
        [/website|form|integrat|lead/i, "Open Website forms and press Create form. Then press Get code and paste it on your website. Enquiries arrive under Leads.", "forms"],
        [/import|upload|sheet|csv/i, "Open Contacts and press Import. Paste rows from your sheet, or upload a CSV, then match the columns. You can add them to a list at the same time.", "contacts"],
        [/list/i, "Open Lists and press Create list. To fill it, tick contacts on the Contacts page and press Add to list.", "lists"],
        [/deal|pipeline/i, "Open Deals and press Create deal. Drag a card to move it to another stage.", "deals"],
        [/email|send|mail|newsletter/i, "Open Send email, choose a list, write your message and send yourself a test first.", "email"],
        [/template/i, "Open Templates and press Create template. Use it on the Send email page.", "templates"],
        [/task|follow/i, "Open Tasks and press Create task.", "tasks"],
        [/user|invite|access|team/i, "An admin can invite people under Settings, then Users & access.", "home"],
      ].find(([re]) => re.test(t));
      return help ? () => say(help[1], false, [[`Take me there`, () => go(help[2])]]) : () => say("I can add contacts, deals, tasks and lists, give you a summary, find people and show you where things are.", false, examples.map((x) => [x, () => ask(x)]));
    }
    if ((m = t.match(/^(?:add|create|new) (?:a )?contact (.*?)\s*<?([^\s<>@]+@[^\s<>@]+\.[^\s<>@]+?)>?(?: (?:at|from) (.+))?$/i))) {
      const [first_name = "", ...rest] = m[1].split(" ").filter(Boolean);
      return () => run("contact", { email: m[2], first_name, last_name: rest.join(" "), company: m[3] });
    }
    if ((m = t.match(/^(?:add|create|new) (?:a )?deal (.+?)(?: for (.+?))?(?: (?:worth|value) ([\d\s,.]+))?$/i))) return () => run("deal", { title: m[1], contact: m[2], value: (m[3] || "").replace(/[\s,]/g, "") });
    if ((m = t.match(/^(?:add|create|new) (?:a )?task (.+?)(?: (?:on |due |by )?(today|tomorrow|\d{4}-\d{2}-\d{2}))?$/i))) return () => run("task", { title: m[1], due: m[2] ? day(m[2]) : "" });
    if ((m = t.match(/^(?:add|create|new) (?:a )?list (?:called |named )?(.+)$/i))) return () => run("list", { name: m[1] });
    if ((m = t.match(/^(?:find|search(?: for)?) (.+)$/i))) {
      const w = m[1].toLowerCase();
      const hits = db.contacts.filter((c) => `${app.name(c)} ${c.email} ${c.company}`.toLowerCase().includes(w)).slice(0, 5);
      return () => say(hits.length ? hits.map((c) => `${app.name(c)}, ${c.email}${c.company ? `, ${c.company}` : ""}`).join("\n") : "No contact matches that.");
    }
    if ((m = t.match(/^(?:open|go to|show)(?: me)?(?: the| my)? (.+)$/i))) {
      const hit = Object.entries(pages).find(([k, v]) => [k, v.toLowerCase()].includes(m[1].toLowerCase()));
      if (hit) return () => run("open", { page: hit[0] });
    }
    return null;
  }
  async function ask(text) {
    pending = null;
    say(text, true);
    const known = local(text);
    if (known) return known();
    if (!app.me.ai) {
      return app.me.role === "admin"
        ? say("I can answer questions about your contacts, deals, tasks, leads and team. To answer general questions too, add a free Google AI key: in Apps Script open Project Settings, then Script properties, and add GEMINI_API_KEY.", false, adminExamples.map((x) => [x, () => ask(x)]))
        : run("none");
    }
    const wait = say("Thinking…");
    try {
      const r = await app.api("assistant", { text });
      wait.remove();
      run(r.action, r.args || {}, String(r.reply || ""));
    } catch (e) { wait.remove(); say(e.message); }
  }

  const greet = () => say(`${app.greeting()}! I am your CRM assistant. What would you like to do?`, false, (app.me.role === "admin" ? adminExamples : examples).map((t) => [t, () => ask(t)]));
  const show = (open) => {
    $("bot").hidden = !open;
    $("botBtn").setAttribute("aria-expanded", open);
    if (open && !log.children.length) greet();
    if (open) $("botText").focus();
  };
  const reset = () => { pending = null; log.innerHTML = ""; };
  $("botNew").addEventListener("click", (e) => { e.stopPropagation(); reset(); greet(); $("botText").value = ""; $("botText").focus(); });
  $("botClear").addEventListener("click", (e) => { e.stopPropagation(); reset(); $("botText").focus(); });
  $("botBtn").addEventListener("click", () => show($("bot").hidden));
  $("botClose").addEventListener("click", () => show(false));
  $("botForm").addEventListener("submit", (e) => {
    e.preventDefault();
    e.stopPropagation();
    const text = $("botText").value.trim();
    $("botText").value = "";
    if (text) ask(text);
  });
  app.resetAssistant = () => { reset(); show(false); };
  app.greet = () => show(true);
};
