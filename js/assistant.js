// The assistant. Common tasks work without any AI service; an optional AI handles other wording.
// It always asks before changing anything, and it never sends email by itself.
window.CRMAssistant = (app) => {
  const { $, esc } = CRM;
  const log = $("botLog");
  const pages = { home: "Home", leads: "Leads", forms: "Website forms", contacts: "Contacts", companies: "Companies", deals: "Deals", lists: "Lists", tasks: "Tasks", email: "Send email", templates: "Templates", connect: "Website connection", reports: "Reports", profile: "My profile", gmail: "Gmail connection", users: "Users & access", activity: "Activity log", automations: "Automations", agent: "Agent" };
  const ALIASES = [[/^(dash ?board|home|main|main page|start|front page)$/, "home"], [/^(leads?|enquir(y|ies)|new leads)$/, "leads"], [/^((website )?forms?|form builder)$/, "forms"], [/^(connect(ion)?|website connection|integrations?|wordpress|connector)$/, "connect"], [/^(contacts?|people|address book)$/, "contacts"], [/^(compan(y|ies)|accounts|organi[sz]ations?)$/, "companies"], [/^(deals?|pipeline|opportunit(y|ies)|sales)$/, "deals"], [/^(lists?|mailing lists?|segments?)$/, "lists"], [/^(tasks?|to.?dos?|follow.?ups?|my tasks)$/, "tasks"], [/^(send )?(e-?mails?|newsletters?|campaigns?|compose|mail)$/, "email"], [/^(e-?mail )?templates?$/, "templates"], [/^(reports?|analytics|insights|stats|statistics)$/, "reports"], [/^(my )?(profile|account|settings|my details)$/, "profile"], [/^(my )?gmail( connection)?$/, "gmail"], [/^(users?|team|users? (and|&) access|access|members)$/, "users"], [/^(automations?|workflows?|rules|automation rules)$/, "automations"], [/^((my |the |ai )?agent( inbox| section| page)?|agent inbox|approvals?)$/, "agent"], [/^(activity( log)?|audit( log)?|logs?|history)$/, "activity"]];
  const FUZZY = { automations: "automations", automation: "automations", workflows: "automations", dashboard: "home", home: "home", leads: "leads", forms: "forms", connection: "connect", contacts: "contacts", companies: "companies", deals: "deals", pipeline: "deals", lists: "lists", tasks: "tasks", email: "email", emails: "email", newsletter: "email", templates: "templates", reports: "reports", analytics: "reports", agent: "agent", profile: "profile", gmail: "gmail", users: "users", activity: "activity" };
  const dist = (a, b) => { const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; };
  const pageFor = (w) => {
    const x = String(w || "").toLowerCase().replace(/[^a-z0-9&' ]+/g, "").trim();
    if (pages[x]) return x;
    const hit = ALIASES.find(([re]) => re.test(x));
    if (hit) return hit[1];
    if (x.length < 4 || x.split(" ").length > 2) return "";
    const best = Object.entries(FUZZY).map(([k, v]) => [dist(x.replace(/ /g, ""), k), v]).sort((a, b) => a[0] - b[0])[0];
    return best && best[0] <= (x.length > 6 ? 2 : 1) ? best[1] : "";
  };
  const examples = ["My tasks", "Summary", "Move deal Kestrel to Won", "Add task Call Anna tomorrow"];
  const adminExamples = ["My tasks", "Show open deals", "Which tasks are overdue", "What is our win rate"];
  let pending = null, spokeLast = false;

  const say = (text, mine = false, buttons = []) => {
    const m = log.appendChild(Object.assign(document.createElement("div"), { className: "msg" + (mine ? " me" : ""), textContent: text }));
    if (!mine && text !== "Thinking…") speak(text + (buttons.some((b) => /^yes/i.test(b[0])) ? ". Tap Yes on the screen to confirm, or Cancel." : ""));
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
  // Shows what will happen and waits for a yes. One or several saves can follow a single yes.
  const confirmCalls = (summary, calls, page, finished) => {
    if (!app.canEdit) return say("You have view access only, so I cannot change records.");
    const ticket = (pending = {});
    say(summary, false, [["Yes, do it", async () => {
      if (pending !== ticket) return;
      pending = null;
      try {
        for (const [action, input] of calls) await app.api(action, input);
        await app.reload();
        say(finished || (calls.length > 1 ? `Done, all ${calls.length} changes are saved.` : "Done."), false, page ? [[`Open ${pages[page]}`, () => go(page)]] : []);
      } catch (e) { say(e.message); }
    }], ["Cancel", () => { if (pending === ticket) { pending = null; say("Cancelled."); } }]]);
  };
  const confirmThen = (summary, action, input, page) => confirmCalls(summary, [[action, input]], page);
  const teamBy = (words) => { const w = lower(words); if (!w) return null; if (["me", "myself", "my"].includes(w)) return { email: app.me.email, full_name: "you", self: true }; const t = app.db.team || []; return t.find((p) => lower(p.email) === w) || t.find((p) => lower(p.full_name) === w) || t.find((p) => lower(p.full_name).split(" ")[0] === w) || t.find((p) => lower(p.full_name).includes(w) || lower(p.email).split("@")[0] === w) || null; };
  const lower = (x) => String(x || "").trim().toLowerCase();
  const stageOf = (w) => app.db.stages.find((s) => lower(s) === lower(w));
  const statusOf = (w) => app.db.statuses.find((s) => lower(s) === lower(w));
  const pickBy = (rows, key, words) => {
    const w = lower(words);
    if (!w) return [];
    const exact = rows.filter((r) => lower(r[key]) === w);
    return exact.length ? exact : rows.filter((r) => lower(r[key]).includes(w));
  };
  const which = (what, rows, key) => ({ say: `Which ${what} do you mean? ${rows.slice(0, 5).map((r) => r[key]).join(", ")}. Say a bit more of the name.` });

  // Turns one action into what will be saved. Returns { summary, calls, page } or { say } when something is missing.
  function prepare(action, a = {}) {
    const db = app.db;
    if (action === "contact") {
      if (!a.email) return { say: "Which email address should the contact have?" };
      return { summary: `Add contact ${[a.first_name, a.last_name].filter(Boolean).join(" ")} <${a.email}>${a.company ? ` at ${a.company}` : ""}?`, calls: [["saveContact", { email: a.email, first_name: a.first_name, last_name: a.last_name, company: a.company, status: "Lead" }]], page: "contacts" };
    }
    if (action === "deal") {
      if (!a.title) return { say: "What should the deal be called?" };
      const c = person(a.contact), value = Number(a.value) || 0;
      return { summary: `Create deal "${a.title}" worth ${value.toLocaleString()}${c ? ` for ${app.name(c)}` : ""}?${a.contact && !c ? `\nI found no contact called "${a.contact}", so it will have none.` : ""}`, calls: [["saveDeal", { title: a.title, value, stage: "New", contact_id: c?.id || "" }]], page: "deals" };
    }
    if (action === "task") {
      if (!a.title) return { say: "What is the task?" };
      const c = person(a.contact), who = a.assignee ? teamBy(a.assignee) : { email: app.me.email, full_name: "you", self: true };
      if (a.assignee && !who) return { say: `I could not find a team member called "${a.assignee}". Your team: ${(app.db.team || []).map((p) => p.full_name).join(", ")}.` };
      return { summary: `Add task "${a.title}"${a.due ? ` due ${a.due}` : ""}${c ? ` for ${app.name(c)}` : ""}, assigned to ${who.self ? "you" : who.full_name}? ${who.self ? "You" : "They"} will get an email.`, calls: [["saveTask", { title: a.title, due: a.due || "", contact_id: c?.id || "", owner: who.email }]], page: "tasks",
        done: `Done. The task "${a.title}" is created and assigned to ${who.self ? "you" : who.full_name}. ${who.self ? "You" : "They"} will get an email about it.` };
    }
    if (action === "automation") {
      if (app.me.role !== "admin") return { say: "Only admins can create automations." };
      const trig = { lead_added: "a new lead is added", added_to_list: "a contact is added to a list", deal_created: "a deal is created", deal_stage: "a deal changes stage", form_submitted: "a website form is submitted" };
      if (!trig[a.trigger]) return { say: "What should start it? For example: a new lead is added, a deal is created, a deal changes stage, or a contact is added to a list." };
      let stage = "", list_id = "";
      if (a.trigger === "deal_stage" && a.stage) { stage = stageOf(a.stage); if (!stage) return { say: `Which stage? ${db.stages.join(", ")}.` }; }
      if (a.trigger === "added_to_list" && a.list) {
        const hits = pickBy(db.lists, "name", a.list);
        if (!hits.length) return { say: `I found no list called "${a.list}". Your lists: ${db.lists.map((l) => l.name).join(", ") || "none yet"}.` };
        if (hits.length > 1) return which("list", hits, "name");
        list_id = hits[0].id;
      }
      const lines = [], actions = [];
      for (const x of a.actions || []) {
        if (x.type === "notify") {
          const to = !x.to || /^admins?$/i.test(x.to) ? "admins" : /^owner$/i.test(x.to) ? "owner" : teamBy(x.to)?.email;
          if (!to) return { say: `I could not find a team member called "${x.to}". Your team: ${(db.team || []).map((p) => p.full_name).join(", ")}.` };
          actions.push({ type: "notify", to, note: x.note || "" });
          lines.push(`Email ${to === "admins" ? "all admins" : to === "owner" ? "the owner" : teamBy(to).full_name}${a.trigger.startsWith("deal") ? " with the deal amount and stage" : " with the details"}`);
        } else if (x.type === "email_contact") {
          const subject = x.subject || "Welcome, thank you for getting in touch", body = x.body || "Hi {first_name},\n\nThank you for getting in touch. We have received your message and will be in touch soon.\n\nBest regards";
          actions.push({ type: "email_contact", subject, body });
          lines.push(`Send the person a welcome email ("${subject}"), with an unsubscribe link`);
        } else if (x.type === "add_to_list") {
          const hits = pickBy(db.lists, "name", x.list);
          if (!hits.length) return { say: `I found no list called "${x.list || ""}". Your lists: ${db.lists.map((l) => l.name).join(", ") || "none yet"}.` };
          if (hits.length > 1) return which("list", hits, "name");
          actions.push({ type: "add_to_list", list_id: hits[0].id });
          lines.push(`Add the contact to the list "${hits[0].name}"`);
        } else if (x.type === "create_task") {
          const who = x.assignee ? teamBy(x.assignee) : null;
          if (x.assignee && !who && !/^owner$/i.test(x.assignee)) return { say: `I could not find a team member called "${x.assignee}". Your team: ${(db.team || []).map((p) => p.full_name).join(", ")}.` };
          actions.push({ type: "create_task", title: x.title || "Follow up {name}", days: Number(x.days) || 0, assignee: who ? who.email : "owner" });
          lines.push(`Create the task "${x.title || "Follow up {name}"}" for ${who ? (who.self ? "you" : who.full_name) : "the owner"}, who gets an email`);
        } else if (x.type === "set_status") {
          const st = statusOf(x.status);
          if (!st) return { say: `Which status? ${db.statuses.join(", ")}.` };
          actions.push({ type: "set_status", status: st });
          lines.push(`Set the contact's status to ${st}`);
        }
      }
      if (!actions.length) return { say: "What should it do? For example: email the admins, add the contact to a list, or create a task." };
      const name = a.name || `${trig[a.trigger][0].toUpperCase()}${trig[a.trigger].slice(1)}${stage ? ` to ${stage}` : ""}`;
      return { summary: `Create the automation "${name}"?\nWhen ${trig[a.trigger]}${stage ? ` and it moves to ${stage}` : ""}${list_id ? ` (list "${db.lists.find((l) => l.id === list_id).name}")` : ""}:\n${lines.map((l) => `- ${l}`).join("\n")}`,
        calls: [["saveWorkflow", { name, trigger: a.trigger, stage, list_id, actions, active: true }]], page: "automations", done: actions.some((x) => x.type === "email_contact") ? `Done. The automation "${name}" is created and switched on. Please review it on the page I opened: it emails people outside your team, so check the wording and switch it off if anything is not right.` : `Done. The automation "${name}" is created and switched on. You can see it under Settings, Automations.` };
    }
    if (action === "list") return a.name ? { summary: `Create a list called "${a.name}"?`, calls: [["saveList", { name: a.name }]], page: "lists" } : { say: "What should the list be called?" };
    if (action === "move_deal") {
      const st = stageOf(a.stage);
      if (!st) return { say: `Which stage should it move to? ${db.stages.join(", ")}.` };
      const hits = pickBy(db.deals, "title", a.deal);
      if (!hits.length) return { say: `I found no deal matching "${a.deal || ""}".` };
      if (hits.length > 1) return which("deal", hits, "title");
      const d = hits[0];
      return { summary: `Move deal "${d.title}" from ${d.stage} to ${st}?`, calls: [["saveDeal", { ...d, stage: st }]], page: "deals" };
    }
    if (action === "task_done") {
      const hits = pickBy(db.tasks.filter((x) => !x.done), "title", a.task);
      if (!hits.length) return { say: `I found no open task matching "${a.task || ""}".` };
      if (hits.length > 1) return which("task", hits, "title");
      return { summary: `Mark task "${hits[0].title}" as done?`, calls: [["saveTask", { ...hits[0], done: true }]], page: "tasks" };
    }
    if (action === "note") {
      const c = person(a.contact);
      if (!c) return { say: `I found no contact called "${a.contact || ""}".` };
      if (!String(a.text || "").trim()) return { say: "What should the note say?" };
      const kind = ["note", "call", "meeting"].includes(lower(a.kind)) ? lower(a.kind) : "note";
      return { summary: `Add a ${kind} to ${app.name(c)}: "${a.text}"?`, calls: [["saveNote", { contact_id: c.id, kind, text: String(a.text) }]], page: "contacts" };
    }
    if (action === "status") {
      const c = person(a.contact), st = statusOf(a.status);
      if (!c) return { say: `I found no contact called "${a.contact || ""}".` };
      if (!st) return { say: `Which status? ${db.statuses.join(", ")}.` };
      return { summary: `Change ${app.name(c)} from ${c.status} to ${st}?`, calls: [["saveContact", { ...c, status: st }]], page: "contacts" };
    }
    if (action === "add_to_list") {
      const l = pickBy(db.lists, "name", a.list);
      if (!l.length) return { say: `I found no list called "${a.list || ""}". You can say: create list ${a.list || "VIP"}.` };
      if (l.length > 1) return which("list", l, "name");
      const names = Array.isArray(a.contacts) ? a.contacts : [a.contacts];
      const found = names.map((n) => person(n)).filter(Boolean), missing = names.filter((n) => !person(n));
      if (!found.length) return { say: "I could not find those contacts." };
      return { summary: `Add ${found.map((c) => app.name(c)).join(", ")} to the list "${l[0].name}"?${missing.length ? `\nNot found: ${missing.join(", ")}.` : ""}`, calls: [["addToList", { list_id: l[0].id, contact_ids: found.map((c) => c.id) }]], page: "lists" };
    }
    return null;
  }

  const openPage = (key, reply = "") => {
    if ((key === "users" || key === "activity" || key === "automations") && app.me.role !== "admin") return say("Only admins can open that page.");
    go(key);
    say(reply || `Opened ${pages[key]}.`);
  };
  const run = (action, a = {}, reply = "") => {
    const pr = prepare(action, a);
    if (pr) return pr.say ? say(pr.say) : confirmCalls(pr.summary, pr.calls, pr.page, pr.done);
    if (action === "draft" && app.canEmail) {
      Object.assign(app.state.draft, { subject: String(a.subject || ""), body: String(a.body || "") });
      go("email");
      app.redraw();
      return say("I put a draft on the Send email page. Check it, choose a list and send it yourself.");
    }
    if (action === "open" && pageFor(a.page)) return openPage(pageFor(a.page), reply);
    return say(reply || "I did not get that. Try one of these.", false, offer());
  };
  // Several things in one sentence: one list, one yes.
  const runMany = (steps, reply) => {
    const real = steps.filter((x) => x && x.action && x.action !== "none");
    if (!real.length) return say(reply || "I did not get that. Try one of these.", false, offer());
    if (real.length === 1) return run(real[0].action, real[0].args || {}, reply);
    const plans = real.map((x) => prepare(x.action, x.args || {}));
    const bad = plans.find((x) => !x || x.say);
    if (bad) return say(bad ? bad.say : "I could not do one of those steps, so I did nothing. Try them one at a time.");
    confirmCalls(`${plans.length} steps:\n${plans.map((x, i) => `${i + 1}. ${x.summary}`).join("\n")}`, plans.flatMap((x) => x.calls), plans[0].page);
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

  const OFF_TOPIC = "Sorry, I cannot give information on this. I can only help with your CRM: contacts, leads, deals, tasks, lists, emails, forms and reports.";
  const offer = () => (app.me.role === "admin" ? adminExamples : examples).map((t) => [t, () => ask(t)]);
  const BASICS = {
    crm: "A CRM keeps your contacts, sales opportunities and follow-ups in one place, so the team knows who to contact and what to do next.",
    lead: "A lead is a person who has shown interest but is not a customer yet. They are listed on the Leads page.",
    contact: "A contact is any person saved in the CRM, with their email, company, status and history.",
    deal: "A deal is a sales opportunity with a value and a stage. You can drag it between stages on the Deals page.",
    pipeline: "The pipeline shows your deals by stage: New, Qualified, Meeting, Proposal, then Won or Lost.",
    list: "A list is a group of contacts that you can email together.",
    task: "A task is something to do, with a due date and a person assigned to it.",
    template: "A template is a saved email that you can reuse.",
    "win rate": "Win rate is the share of closed deals that were won.",
  };
  // Words that show a message is about the CRM. Anything without one is politely turned down.
  const CRM_WORDS = /\b(crm|contacts?|leads?|deals?|pipeline|tasks?|to.?dos?|follow.?ups?|overdue|lists?|e?-?mails?|newsletters?|templates?|forms?|website|reports?|compan(y|ies)|customers?|team|users?|colleagues?|admins?|access|invite|import|csv|sheet|tour|summary|overview|status|win rate|conversion|(our|my) revenue|profile|password|dashboard|automations?|workflows?|rules?)\b/i;

  // Greetings, thanks and the basic terms.
  function smallTalk(t) {
    const q = t.toLowerCase().replace(/[?!.,]+/g, "").trim();
    if (/^(hi+|hello+|hey+|hai|namaste|good (morning|afternoon|evening|day))( there| team| assistant)?$/.test(q)) return () => say(`${app.greeting()}! How can I help you with your CRM today?`, false, offer());
    if (/^how are (you|u)( today| doing)?$/.test(q)) return () => say("I am ready to help, thank you. What shall we work on in the CRM?", false, offer());
    if (/^(ok |okay |great |many )?(thanks|thank you|thankyou)( so much| a lot)?$/.test(q)) return () => say("You are welcome. Anything else in the CRM?");
    if (/^(ok|okay|cool|great|nice)$/.test(q)) return () => say("Tell me when you need something else in the CRM.");
    if (/^(bye|goodbye|see you)( later| soon)?$/.test(q)) return () => say("Goodbye, and have a good day.");
    if (/^(who are you|what can you do|help|help me)$/.test(q)) return () => say("I am your CRM assistant. I can show and update tasks, add contacts, deals and lists, give you a summary, find people and show you where things are.", false, offer());
    const m = q.match(/^(?:what is|what are|what's|explain|define) (?:a |an |the )?(crm|lead|contact|deal|pipeline|list|task|template|win rate)s?(?: in (?:a |the )?crm)?$/);
    return m ? () => say(BASICS[m[1]]) : null;
  }

  // Task updates: mark done or move the date, always after a yes.
  const byDue = (rows) => [...rows].sort((a, b) => String(a.due || "9").localeCompare(String(b.due || "9")));
  const askDone = (x) => confirmThen(`Mark task "${x.title}" as done?`, "saveTask", { ...x, done: true }, "tasks");
  function change(words, apply) {
    const w = words.trim().toLowerCase().replace(/^["']|["']$/g, "");
    const open = app.db.tasks.filter((x) => !x.done);
    const exact = open.filter((x) => x.title.toLowerCase() === w);
    const hits = exact.length ? exact : open.filter((x) => x.title.toLowerCase().includes(w));
    if (!hits.length) return say(`I found no open task matching "${words}".`, false, [["My tasks", () => ask("My tasks")]]);
    if (hits.length === 1) return apply(hits[0]);
    say("Which task do you mean?", false, byDue(hits).slice(0, 5).map((x) => [`${x.title}${x.due ? `, due ${x.due}` : ""}`, () => apply(x)]));
  }
  function tasks(t) {
    const q = t.toLowerCase().replace(/\?+$/, "");
    let m;
    if ((m = t.match(/^(?:mark|set) (?:the )?(?:task )?(.+?) (?:as )?(?:done|complete|completed)$/i)) || (m = t.match(/^(?:complete|finish|close) (?:the )?task (.+)$/i))) return () => change(m[1], askDone);
    if ((m = t.match(/^(?:move|change|reschedule|postpone|update) (?:the )?task (.+?) (?:to|due|on) (today|tomorrow|\d{4}-\d{2}-\d{2})$/i))) {
      const due = day(m[2]);
      return () => change(m[1], (x) => confirmThen(`Change the due date of "${x.title}" to ${due}?`, "saveTask", { ...x, due }, "tasks"));
    }
    if (!/\btasks?\b|to.?do|overdue|follow.?ups?/.test(q) || /^(add|create|new|how (do|can|to)|open|go to)\b/.test(q)) return null;
    return () => {
      const today = day("today"), mine = /\bmy\b/.test(q);
      const rows = byDue(app.db.tasks.filter((x) => !x.done && (!mine || x.owner === app.me.email) && (/overdue|late/.test(q) ? x.due && x.due < today : /today/.test(q) ? x.due === today : true)));
      if (!rows.length) return say(mine ? "You have no open tasks matching that." : "No tasks match that.");
      const done = app.canEdit ? rows.slice(0, 4).map((x) => [`Mark done: ${x.title}`, () => askDone(x)]) : [];
      say(`${rows.slice(0, 10).map((x) => `${x.title}${x.due ? `, due ${x.due}` : ""}`).join("\n")}${rows.length > 10 ? `\n…and ${rows.length - 10} more` : ""}`, false, [...done, ["Open Tasks", () => go("tasks")]]);
    };
  }


  // "Create an automation: when a deal changes stage, email the admins" is understood here, so it works without any AI.
  function automationFrom(t) {
    const s = t.toLowerCase().replace(/[.!]+$/, ""), db = app.db;
    const asks = /\b(automations?|workflows?|rules?)\b/.test(s) && /^(please |can you |could you )?(create|make|add|set up|setup|build|new|start|i want|i need)\b/.test(s);
    const when = /^(when ?ever|when|if|every ?time|each time|as soon as|once)\b/.test(s);
    if (!asks && !when) return null;
    let trigger = "";
    if (/\bforms?\b[^,]*\b(submitted|submits?|filled|completed|sent|received)\b|\b(submits?|fills? (?:in|out)|completes?) (?:a |an |the |our )?(?:website |web |contact )?forms?\b|form submissions?\b/.test(s)) trigger = "form_submitted";
    else if (/\bstage\b|deal[^,]*\b(moves?|moved|changes?|changed|won|lost)\b/.test(s)) trigger = "deal_stage";
    else if (/(deal)[^,]*(created|added|new)|new deal|deal is (created|added)/.test(s)) trigger = "deal_created";
    else if (/\badded to\b|\bjoins?\b|\bmoved to (the )?list\b/.test(s) && !/\bdeal\b/.test(s)) trigger = "added_to_list";
    else if (/\blead|\bsign ?ups?\b|enquir/.test(s)) trigger = "lead_added";
    if (!trigger) return null;
    const stage = trigger === "deal_stage" ? (s.match(/(?:to|is|becomes?|reaches|in|hits?) (new|qualified|meeting|proposal|won|lost)\b/) || [])[1] : "";
    const listWord = (re) => { const m = t.match(re); return m ? m[1].replace(/^["']|["']$/g, "").trim() : ""; };
    const actions = [];
    const welcome = /\b(welcome|thank[- ]?you|thanks|confirmation|auto-?repl\w+)\b[^,]*\b(e-?mails?|messages?)\b|\b(e-?mails?|messages?)\b[^,]*\b(welcome|thank[- ]?you)\b|\be-?mail (?:the )?(?:person|them|him|her|contact|customer|submitter|lead|visitor)\b/.test(s);
    if (welcome) actions.push({ type: "email_contact" });
    if (/\b(e-?mail|mail|notify|alert|inform|tell|message|send)\b/.test(s) && !/send(s)? (an? )?task/.test(s) && (!welcome || /\badmins?\b|\bowner\b/.test(s) || (db.team || []).some((p) => p.full_name.length > 2 && s.includes(p.full_name.toLowerCase().split(" ")[0])))) {
      const named = (db.team || []).find((p) => s.includes(p.full_name.toLowerCase().split(" ")[0]) && p.full_name.length > 2);
      actions.push({ type: "notify", to: /\bowner\b/.test(s) ? "owner" : named && !/\badmins?\b/.test(s) ? named.email : "admins" });
    }
    const addList = listWord(/(?:^|[\s,;])(?:also )?add (?:the |that |this )?(?:lead|contact|them|him|her|it|person)?\s*to (?:the )?(?:list )?(.+?)(?: list)?(?=\s+(?:then|and|,)|[,;]|$)/i);
    if (addList) actions.push({ type: "add_to_list", list: addList });
    const tk = t.match(/(?:create|add|make|assign)(?: a| the)? (?:new )?task(?: (?:called|named|to|for))? ?(.*?)(?:\s+(?:and )?(?:assign(?:ed)?(?: it)?(?: to)?|for) ([\w.@-]+))?$/i);
    if (tk && /\btask\b/.test(s)) actions.push({ type: "create_task", title: (tk[1] || "").replace(/^[:,"']|["',]$/g, "").trim() || "Follow up {name}", days: Number((s.match(/in (\d+) days?/) || [])[1]) || (/tomorrow/.test(s) ? 1 : 0), assignee: tk[2] || "" });
    if (!tk && /\b(?:create|add|make|assign|set up)(?: a| an| the)? (?:new )?follow[- ]?up(?: task)?\b|\bfollow[- ]?up tasks?\b/.test(s)) {
      const who = s.match(/\b(?:assign(?:ed)?(?: it)?(?: to)?|for) ([\w.@-]+)\s*$/);
      actions.push({ type: "create_task", title: "Follow up {name}", days: Number((s.match(/in (\d+) days?/) || [])[1]) || (/tomorrow/.test(s) ? 1 : 2), assignee: who && !/^(a|the|an|task)$/.test(who[1]) ? who[1] : "" });
    }
    const st = s.match(/status (?:to|as) (\w+(?: \w+)?)/);
    if (st) actions.push({ type: "set_status", status: st[1] });
    if (!actions.length) return null;
    const trigList = trigger === "added_to_list" ? listWord(/added to (?:the )?(?:list )?(.+?)(?: list)?(?=\s+(?:then|and|,)|[,;]|$)/i) : "";
    return { trigger, stage, list: trigList, actions };
  }

  // Common requests, understood here in the browser.
  function local(text) {
    const t = text.trim().replace(/[.!]+$/, "");
    let m;
    const db = app.db;
    if (/\btour\b/i.test(t)) return () => app.startTour();
    // "open dashboard for me", "take me to deals", "go to the reports page"
    if ((m = t.match(/^(?:(?:please|kindly|can you|could you|would you|will you|hey|ok|okay)\s+)*(open|go to|goto|take me to|bring me to|navigate to|switch to|launch|bring up|visit|show me|show)\s+(?:up\s+)?(?:to\s+)?(?:the |my |our |a )?(.+?)(?:\s+(?:page|tab|section|screen|view|menu))?(?:\s+(?:for me|please|now|again))*$/i))) {
      const key = pageFor(m[2]);
      const listy = /^show/i.test(m[1]) && ["contacts", "deals", "leads", "tasks", "lists", "companies"].includes(key) && app.me.role === "admin" && !/\bme\b/i.test(m[1]);
      if (key && !listy) return () => openPage(key);
    }
    if (/^(?:please |can you |could you )?(?:run|start|wake|activate|use) (?:up )?(?:the |my |our )?agent(?: now| for me)?$/i.test(t) && app.me.role === "admin") return () => confirmCalls("Run all agent jobs now? They prepare suggestions in the Agent inbox. Nothing is sent to customers.", [["agentRun", {}]], "agent", "The agent has finished. Open the Agent page to see what it prepared.");
    if (/^(?:what|anything)\b.*\b(?:needs? (?:my )?(?:attention|approval|yes)|waiting|pending|agent)\b/i.test(t) && (app.db.agent || {}).inbox) {
      const n = app.db.agent.inbox.filter((i) => i.status === "pending");
      return () => say(n.length ? `${n.length} thing(s) are waiting for your yes in the Agent inbox, for example: ${n.slice(0, 3).map((i) => i.title).join("; ")}.` : "Nothing is waiting. The agent inbox is empty.", false, [["Open Agent", () => go("agent")]]);
    }
    const auto = automationFrom(t);
    if (auto) return () => run("automation", auto);
    const basic = smallTalk(t) || tasks(t);
    if (basic) return basic;
    const known = db.contacts.some((c) => { const n = app.name(c).toLowerCase(); const firm = String(c.company || "").toLowerCase(); return t.toLowerCase().includes(c.email) || (n.length > 2 && t.toLowerCase().includes(n)) || (firm.length > 2 && t.toLowerCase().includes(firm)); });
    const command = /^(add|create|new|find|search)\b/i.test(t) || Object.values(pages).some((v) => t.toLowerCase().endsWith(v.toLowerCase()) && /^(open|go to|show)\b/i.test(t));
    if (!known && !command && !CRM_WORDS.test(t)) return () => say(OFF_TOPIC, false, offer());
    if (app.me.role === "admin" && !/^(move|set|change|mark|add|write|log|update)\b/i.test(t)) { const found = answer(t); if (found) return found; }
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
    if ((m = t.match(/^(?:add|create|new|make|assign) (?:a |the )?(?:new )?task (?:for|to) (.+?) (?:to |:|-)\s*(.+)$/i)) && teamBy(m[1])) {
      let title = m[2], due = "", dm = title.match(/^(.*?)(?: (?:on |due |by )?(today|tomorrow|\d{4}-\d{2}-\d{2}))$/i);
      if (dm) [, title, due] = dm;
      return () => run("task", { title, due: due ? day(due) : "", assignee: m[1] });
    }
    if ((m = t.match(/^(?:add|create|new|make) (?:a |the )?(?:new )?task (.+)$/i))) {
      let title = m[1], due = "", assignee = "", x;
      for (let i = 0; i < 2; i++) {
        if ((x = title.match(/^(.*?)(?: (?:on |due |by )?(today|tomorrow|\d{4}-\d{2}-\d{2}))$/i))) { title = x[1]; due = due || x[2]; }
        if (!assignee && (x = title.match(/^(.*?) (?:and )?(?:assign(?:ed)?(?: it)?(?: to)?|give(?: it)? to|for) (.+)$/i)) && teamBy(x[2])) { title = x[1]; assignee = x[2]; }
      }
      return () => run("task", { title, due: due ? day(due) : "", assignee });
    }
    if ((m = t.match(/^(?:add|create|new) (?:a )?list (?:called |named )?(.+)$/i))) return () => run("list", { name: m[1] });
    if ((m = t.match(/^(?:move|set|change|mark) (?:the )?deal (.+?) (?:to|as|stage) (\w+)$/i)) && stageOf(m[2])) return () => run("move_deal", { deal: m[1], stage: m[2] });
    if ((m = t.match(/^(?:add|write|log) (?:a )?(note|call|meeting)? ?(?:to|for|on) (.+?)\s*[:,-]\s+(.+)$/i))) return () => run("note", { contact: m[2], text: m[3], kind: m[1] });
    if ((m = t.match(/^(?:set|change|mark) (.+?)(?:'s)? status (?:to|as) (.+)$/i)) && statusOf(m[2])) return () => run("status", { contact: m[1], status: m[2] });
    if ((m = t.match(/^add (.+?) to (?:the )?(?:list )?(.+?)(?: list)?$/i)) && !/^(a |an )?(task|deal|contact|list)\b/i.test(m[1])) return () => run("add_to_list", { contacts: m[1].split(/\s*(?:,| and )\s*/), list: m[2] });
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
    if (!app.me.ai) return say("I did not understand that. Try one of these, or say for example: mark task Call Anna done.", false, offer());
    const wait = say("Thinking…");
    try {
      const r = await app.api("assistant", { text });
      wait.remove();
      runMany(Array.isArray(r.steps) ? r.steps : [{ action: r.action, args: r.args }], String(r.reply || ""));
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
    spokeLast = false;
    const text = $("botText").value.trim();
    $("botText").value = "";
    if (text) ask(text);
  });

  // ---------- Voice ----------
  // Free, built into the browser: speech recognition to listen, speech synthesis to talk. Nothing is recorded by this CRM.
  // Changes to records still need a tap on "Yes", because speech can be misheard.
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  const canSpeak = "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
  const mic = $("botMic"), talkBtn = $("botTalk"), setBtn = $("botVoice"), input = $("botText");
  const PH = "Type or speak, e.g. move Kestrel deal to Won";
  let prefs = { voice: "", rate: 1, always: false };
  try { Object.assign(prefs, JSON.parse(localStorage.getItem("crm_voice") || "{}")); } catch (e) { /* storage blocked */ }
  const savePrefs = () => { try { localStorage.setItem("crm_voice", JSON.stringify(prefs)); } catch (e) { /* storage blocked */ } };
  let mute = false, talking = false, rec = null, busy = 0, queued = 0, empties = 0, voices = [];
  const lang = () => navigator.language || "en-US";
  const loadVoices = () => { try { voices = speechSynthesis.getVoices() || []; } catch (e) { voices = []; } };
  if (canSpeak) { loadVoices(); speechSynthesis.addEventListener && speechSynthesis.addEventListener("voiceschanged", loadVoices); }
  // Prefers neural and "Natural" voices (Edge, Chrome, Apple), in the person's language.
  const score = (v) => {
    const n = `${v.name} ${v.voiceURI}`;
    let sc = 0;
    if (/natural|neural/i.test(n)) sc += 60;
    if (/online/i.test(n)) sc += 20;
    if (/premium|enhanced|siri/i.test(n)) sc += 40;
    if (/microsoft (aria|jenny|guy|sonia|ryan|libby|davis|emma|andrew|brian|ava)/i.test(n)) sc += 25;
    if (/google/i.test(n)) sc += 15;
    if (/samantha|ava|serena|daniel|karen|moira/i.test(n)) sc += 10;
    if (/espeak|compact|novelty|zarvox|bad news|bells|boing|cellos|good news|jester|organ|trinoids|whisper|wobble/i.test(n)) sc -= 80;
    if (v.lang && v.lang.toLowerCase() === lang().toLowerCase()) sc += 8;
    return sc;
  };
  const mine = () => { const pre = lang().slice(0, 2).toLowerCase(); return voices.filter((v) => String(v.lang).toLowerCase().startsWith(pre)); };
  const pick = () => {
    const list = mine();
    return list.find((v) => v.name === prefs.voice) || [...list].sort((a, b) => score(b) - score(a))[0] || null;
  };
  const status = (t) => { input.placeholder = t || PH; };
  const resume = () => { if (talking && !busy && !queued && !rec) setTimeout(() => talking && !busy && !queued && !rec && listen(), 250); };
  const stopSpeaking = () => { queued = 0; try { speechSynthesis.cancel(); } catch (e) { /* none */ } };
  const speak = (text) => {
    if (mute || !canSpeak || !(talking || spokeLast || prefs.always)) return;
    let t = String(text).replace(/\n+/g, ". ").replace(/[…]+/g, ".").replace(/\s+/g, " ").trim();
    if (!t) return;
    if (t.length > 420) { const cut = t.slice(0, 420); t = (cut.replace(/[^.!?]*$/, "") || cut) + " The rest is on screen."; }
    const v = pick();
    (t.match(/[^.!?]+[.!?]*/g) || [t]).forEach((chunk) => {
      const u = new SpeechSynthesisUtterance(chunk.trim());
      if (v) { u.voice = v; u.lang = v.lang; } else u.lang = lang();
      u.rate = Number(prefs.rate) || 1;
      queued++;
      const fin = () => { queued = Math.max(0, queued - 1); if (!queued) { status(talking ? "Listening…" : ""); resume(); } };
      u.onstart = () => status("Speaking… tap 🗣 to interrupt");
      u.onend = fin; u.onerror = fin;
      try { speechSynthesis.speak(u); } catch (e) { fin(); }
    });
  };
  const STOPWORDS = /^(stop|stop talking|stop listening|that'?s all|goodbye|bye|end conversation)$/i;
  const endTalk = (why) => {
    talking = false; stopSpeaking();
    if (rec) { try { rec.abort(); } catch (e) { /* idle */ } }
    talkBtn && talkBtn.classList.remove("on"); mic.classList.remove("on"); status("");
    if (why) say(why);
  };
  function listen() {
    if (!Rec) return;
    stopSpeaking();
    rec = new Rec();
    rec.lang = lang(); rec.interimResults = true; rec.maxAlternatives = 1;
    let finalText = "", failed = false;
    mic.classList.add("on"); status("Listening…");
    rec.onresult = (ev) => {
      const t = Array.from(ev.results).map((r) => r[0].transcript).join(" ");
      input.value = t;
      if (ev.results[ev.results.length - 1].isFinal) finalText = t;
    };
    rec.onerror = (ev) => {
      failed = true;
      if (ev.error === "not-allowed" || ev.error === "service-not-allowed") { endTalk("The microphone is blocked. Allow it in the address bar of your browser, then try again."); }
      else if (ev.error === "network") endTalk("The browser's speech service could not be reached. Check your internet connection and try again, or type instead.");
      else if (ev.error !== "no-speech" && ev.error !== "aborted") say("I could not hear that. Please try again.");
    };
    rec.onend = () => {
      rec = null; mic.classList.remove("on"); status("");
      const text = (finalText || input.value).trim();
      input.value = "";
      if (text) {
        empties = 0; spokeLast = true;
        if (talking && STOPWORDS.test(text.replace(/[.!?]+$/, ""))) return endTalk("Voice conversation ended.");
        status("Thinking…");
        busy++;
        Promise.resolve(ask(text)).finally(() => { busy--; status(talking && !queued ? "Listening…" : ""); resume(); });
      } else if (talking && !failed) {
        if (++empties >= 3) endTalk("I stopped listening because I heard nothing. Tap 🗣 to start again.");
        else resume();
      }
    };
    try { rec.start(); } catch (err) { rec = null; mic.classList.remove("on"); }
  }
  if (!Rec) { mic.hidden = true; if (talkBtn) talkBtn.hidden = true; }
  else {
    mic.addEventListener("click", (e) => { e.preventDefault(); if (rec) { rec.stop(); return; } listen(); });
    talkBtn.addEventListener("click", (e) => {
      e.preventDefault();
      if (talking) return endTalk("Voice conversation ended.");
      talking = true; empties = 0; talkBtn.classList.add("on");
      let first = false;
      try { first = !localStorage.getItem("crm_voice_note"); localStorage.setItem("crm_voice_note", "1"); } catch (err) { first = false; }
      if (first) { mute = true; say("Voice conversation is on. Your browser's speech service turns your voice into text (Chrome and Edge send the audio to Google or Microsoft for this). This CRM does not record or store audio. Say \"stop\" any time to end it. Anything that changes a record still needs a tap on Yes."); mute = false; }
      if (!queued) listen();
    });
  }
  if (!canSpeak && setBtn) setBtn.hidden = true;
  else if (setBtn) setBtn.addEventListener("click", (e) => {
    e.preventDefault(); loadVoices();
    const card = log.appendChild(document.createElement("div"));
    card.className = "msg voicecard";
    const list = mine(), best = pick();
    const opts = list.map((v) => `<option value="${esc(v.name)}"${best && v.name === best.name ? " selected" : ""}>${esc(v.name)}${/natural|neural/i.test(v.name) ? " ★" : ""}</option>`).join("");
    card.innerHTML = `<b>Voice settings</b><label>Voice<select data-v="voice">${opts || "<option value=''>No voices found for your language</option>"}</select></label><label>Speed<input type="range" data-v="rate" min="0.8" max="1.3" step="0.05" value="${Number(prefs.rate) || 1}"></label><label class="inl"><input type="checkbox" data-v="always"${prefs.always ? " checked" : ""}> Read replies aloud even when I type</label><button type="button" class="ghost" data-v="test">Test voice</button><small>★ marks natural-sounding voices. In Microsoft Edge the "Natural" voices sound the most human.</small>`;
    card.addEventListener("change", (ev) => {
      const k = ev.target.dataset.v;
      if (k === "voice") prefs.voice = ev.target.value;
      if (k === "rate") prefs.rate = Number(ev.target.value);
      if (k === "always") prefs.always = ev.target.checked;
      savePrefs();
    });
    card.querySelector("[data-v=test]").addEventListener("click", () => { stopSpeaking(); const was = prefs.always; prefs.always = true; speak("Hi, I am your CRM assistant. This is how I sound."); prefs.always = was; });
    log.scrollTop = log.scrollHeight;
  });
  app.resetAssistant = () => { reset(); show(false); };
  app.greet = () => show(true);
};
