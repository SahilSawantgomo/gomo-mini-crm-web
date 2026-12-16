// The practice tour. The person does each step for real, on sample data held only in this page.
window.CRMTour = (app) => {
  const { $ } = CRM;
  const one = (selector) => document.querySelector(selector);

  function practiceBackend() {
    let n = 0;
    const id = () => "practice" + ++n, now = () => new Date().toISOString();
    const db = {
      contacts: [["Maria", "Berg", "Nordic AB"], ["Johan", "Lind", "Lind Studio"]].map(([first_name, last_name, company]) => ({ id: id(), email: `${first_name.toLowerCase()}@sample.test`, first_name, last_name, company, phone: "", status: "Lead", owner: "", created_at: now(), do_not_email: false })),
      lists: [], members: [], deals: [], tasks: [], templates: [], forms: [], notes: [], requests: [], team: [], scheduled: [], currencies: ["SEK", "EUR", "USD"], emails: [], users: [], log: [],
      stages: app.db.stages, statuses: app.db.statuses, gmail: app.db.gmail, quota: app.db.quota,
    };
    const save = (rows, input, extra = {}) => {
      const old = rows.find((r) => r.id === input.id);
      if (old) return Object.assign(old, input), { id: old.id };
      const row = { ...extra, ...input, id: id() };
      rows.push(row);
      return { id: row.id };
    };
    const drop = (name, test) => (db[name] = db[name].filter((r) => !test(r)));
    const join = (list_id, ids) => ids.filter((contact_id) => !db.members.some((m) => m.list_id === list_id && m.contact_id === contact_id)).map((contact_id) => db.members.push({ list_id, contact_id })).length;
    const does = {
      data: () => db,
      saveContact: (i) => save(db.contacts, i, { created_at: now(), do_not_email: false }),
      saveList: (i) => save(db.lists, i, { created_at: now() }),
      saveDeal: (i) => save(db.deals, { ...i, value: Number(i.value) || 0 }),
      saveTask: (i) => save(db.tasks, i, { done: false }),
      saveTemplate: (i) => save(db.templates, i),
      addToList: (i) => ({ added: join(i.list_id, i.contact_ids) }),
      removeFromList: (i) => drop("members", (m) => m.list_id === i.list_id && m.contact_id === i.contact_id),
      deleteList: (i) => (drop("members", (m) => m.list_id === i.id), drop("lists", (r) => r.id === i.id)),
      deleteDeal: (i) => drop("deals", (r) => r.id === i.id),
      deleteTask: (i) => drop("tasks", (r) => r.id === i.id),
      deleteTemplate: (i) => drop("templates", (r) => r.id === i.id),
      import: (i) => {
        const ids = i.rows.filter((r) => r.email).map((r) => save(db.contacts, r, { status: "Lead", phone: "", created_at: now(), do_not_email: false }).id);
        const listId = i.list_id || (i.list_name ? does.saveList({ name: i.list_name }).id : "");
        if (listId) join(listId, ids);
        return { added: ids.length, updated: 0, skipped: i.rows.length - ids.length };
      },
      send: (i) => {
        if (i.test) return { sent: 1, left: 0, skipped: 0 };
        const to = i.contact_id ? [{ contact_id: i.contact_id }] : db.members.filter((m) => m.list_id === i.list_id);
        to.forEach((m) => db.emails.unshift({ id: id(), contact_id: m.contact_id, subject: i.subject, sent_at: now() }));
        return { sent: to.length, left: 0, skipped: 0 };
      },
    };
    return async (action, input = {}) => {
      if (!does[action]) throw new Error("This is switched off during the practice tour");
      return does[action](structuredClone(input)) || {};
    };
  }

  // Points at the menu icon first, then at the page inside the menu.
  const nav = (group, label, page, text) => ({
    title: `Open ${label}`, text: () => (one("#fly").hidden ? `Click the highlighted icon in the left menu. ${text}` : `Now click ${label}.`),
    target: () => (one("#fly").hidden || one("#fly").dataset.group !== group ? one(`#rail [data-group=${group}]`) : one(`#fly a[href="#${page}"]`)),
    done: () => app.page() === page,
  });
  // Fills a pop-up form with sample words, once, so the person only has to press the button.
  const fill = (form, values) => {
    const f = one(`#modal [data-form=${form}]`);
    if (!f || f.dataset.filled) return;
    f.dataset.filled = "1";
    Object.entries(values).forEach(([k, v]) => { const field = f.elements[k]; if (field) field.value = typeof v === "function" ? v(field) : v; });
  };
  const submitOf = (form, fallback) => () => one(`#modal [data-form=${form}] button.btn`) || one(fallback);

  const steps = [
    { title: "Welcome to GO MO CRM", text: () => "This short tour lets you try everything with sample data. Nothing is saved or sent. This is your Home page: a summary of contacts, deals, emails and tasks.", target: () => one("#view .grid") },
    { title: "The logo takes you home", text: () => "Click the GO MO logo from any page to come back here.", target: () => one(".page > header a") },
    nav("crm", "Contacts", "contacts", "CRM holds your contacts, companies, deals, lists and tasks."),
    { title: "Create a contact", text: () => (one("#modal form") ? "I filled in a sample person. Press Save." : "Click Create contact. (Import next to it brings in a whole sheet.)"), tick: () => fill("saveContact", { email: "anna@sample.test", first_name: "Anna", last_name: "Sample", company: "Sample AB" }), target: submitOf("saveContact", "#actions [data-act=contact]"), done: () => app.db.contacts.length > 2 },
    nav("crm", "Lists", "lists", "Lists group the people you want to email."),
    { title: "Create a list", text: () => (one("#modal form") ? "Press Save." : "Click Create list."), tick: () => fill("saveList", { name: "My first list" }), target: submitOf("saveList", "#actions [data-act=list]"), done: () => app.db.lists.length > 0 },
    nav("crm", "Contacts", "contacts", "Next, put people in your list."),
    { title: "Add people to the list", text: () => (!app.state.picked.size ? "Tick one or more contacts." : !one("#bulkList")?.value ? "Choose your list." : "Press Add to list."), target: () => (!app.state.picked.size ? one("[data-pick]") : !one("#bulkList")?.value ? one("#bulkList") : one("[data-act=bulk]")), done: () => app.db.members.length > 0 },
    nav("crm", "Deals", "deals", "Deals track possible sales."),
    { title: "Create a deal", text: () => (one("#modal form") ? "Press Save." : "Click Create deal."), tick: () => fill("saveDeal", { title: "Website project", value: "25000", contact_id: (select) => select.options[1]?.value || "" }), target: submitOf("saveDeal", "#actions [data-act=deal]"), done: () => app.db.deals.length > 0 },
    { title: "Move the deal", text: () => "Drag the card to another stage, for example Meeting. On a phone, tap the card, change Stage and save.", target: () => one(".deal"), done: () => app.db.deals.some((d) => d.stage !== "New") },
    nav("marketing", "Send email", "email", "Marketing holds email and templates."),
    { title: "Email your list", text: () => (!app.state.draft.list_id ? "Choose your list under Send to list." : "A sample message is ready. Press the blue Send button. In practice mode no email goes out."), tick: () => {
        const form = one('[data-form="send"]');
        if (form && !app.state.draft.subject) Object.entries({ subject: "Hello {first_name}", body: "Hi {first_name},\n\nNice to meet you." }).forEach(([k, v]) => { app.state.draft[k] = form.elements[k].value = v; });
      }, target: () => (!app.state.draft.list_id ? one('[name="list_id"]') : one('[data-form="send"] .btn')), done: () => app.db.emails.length > 0 },
    { title: "Meet your assistant", text: () => "Click Ask assistant. It can add contacts, deals and tasks for you, and it asks before changing anything.", target: () => one("#botBtn"), done: () => !one("#bot").hidden },
    { title: "You are ready", text: () => "Press Finish to clear the practice data and open your real CRM. You can take the tour again from the Home page.", target: () => one("#botBtn") },
  ];

  let at = 0, timer, ring, coach, shown = "";
  function draw() {
    const step = steps[at];
    step.tick?.();
    if (step.done?.()) return next();
    const target = step.target();
    ring.hidden = !target;
    if (target) {
      const r = target.getBoundingClientRect();
      Object.assign(ring.style, { left: r.left - 4 + "px", top: r.top - 4 + "px", width: r.width + 8 + "px", height: r.height + 8 + "px" });
      coach.className = r.top + r.height / 2 > innerHeight / 2 ? "high" : "low";
    }
    const text = step.text(), last = at === steps.length - 1, key = at + text;
    if (key === shown) return;
    shown = key;
    target?.scrollIntoView({ block: "nearest", inline: "nearest" });
    coach.innerHTML = `<div class="eye">Step ${at + 1} of ${steps.length}</div><h3></h3><p style="margin:0"></p><div class="bar" style="margin:0"><button type="button" class="btn sm" data-tour="next">${last ? "Finish" : step.done ? "Skip this step" : "Next"}</button><button type="button" class="ghost sm" data-tour="exit">Exit tour</button></div>`;
    coach.querySelector("h3").textContent = step.title;
    coach.querySelector("p").textContent = text;
  }
  function next() {
    app.closeFly();
    if (++at >= steps.length) return stop();
    shown = "";
  }
  async function start() {
    if (timer) return;
    app.resetAssistant();
    app.setSandbox(practiceBackend());
    location.hash = "home";
    await app.reload();
    $("practice").hidden = false;
    ring = document.body.appendChild(Object.assign(document.createElement("div"), { id: "ring" }));
    coach = document.body.appendChild(Object.assign(document.createElement("div"), { id: "coach" }));
    // Clicks on the tour card must not close the menu or a form behind it.
    coach.addEventListener("click", (e) => {
      e.stopPropagation();
      const what = e.target.dataset.tour;
      if (what === "next") next();
      if (what === "exit") stop();
    });
    at = 0; shown = "";
    timer = setInterval(draw, 250);
    draw();
  }
  async function stop() {
    if (!timer) return;
    clearInterval(timer);
    timer = null;
    ring.remove();
    coach.remove();
    $("practice").hidden = true;
    app.resetAssistant();
    app.setSandbox(null);
    app.me.toured = true;
    location.hash = "home";
    app.redraw();
    app.greet();
    try { await app.server("tourDone"); } catch (e) { app.toast(e.message); }
  }
  $("exitTour").addEventListener("click", stop);
  app.startTour = start;
  return { start, stop };
};
