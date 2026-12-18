/* Demo: the deconstructed dashboard. Static demo data only; no network calls. */
(function () {
  "use strict";

  const stage = document.getElementById("demoStage");
  if (!stage) return;

  /* City values mirror src/data/city-toolkit/countries.ts and src/data/cities.ts */
  const CITIES = {
    "new-york": {
      name: "New York", region: "NY, United States", tz: "America/New_York",
      hello: "Hello", lang: "English", currency: "US Dollar (USD)", plugs: "A, B", emergency: "911",
      widgets: [["Uber", "Rideshare"], ["Uber Eats", "Food Delivery"], ["Uber Eats", "Grocery"], ["Airalo", "eSIM"], ["NordVPN", "VPN"], ["SafetyWing", "Travel Insurance"]],
      preferred: [
        { cat: "Hotel", items: [["Budget", "CityNest New York"], ["Premium", "PUBLIC Hotel NYC"], ["Luxury", "The New York EDITION"]] },
        { cat: "Coffee", items: [["Workspace", "Qahwah Valley"], ["Experiential", "Moon Coffee Lab"]] },
        { cat: "Gym", items: [["Budget", "Synergy Fitness"], ["Premium", "Life Time"]] }
      ],
      credit: ["Diane Picchiottino", "https://unsplash.com/@diane_soko"],
      flight: 412, night: 289
    },
    "barcelona": {
      name: "Barcelona", region: "Catalonia, Spain", tz: "Europe/Madrid",
      hello: "Hola", lang: "Spanish", currency: "Euro (EUR)", plugs: "C, F", emergency: "112",
      widgets: [["Uber", "Rideshare"], ["Glovo", "Food Delivery"], ["Glovo", "Grocery"], ["Airalo", "eSIM"], ["NordVPN", "VPN"], ["SafetyWing", "Travel Insurance"]],
      preferred: [
        { cat: "Hotel", items: [["Budget", "The Social Hub Barcelona Poblenou"], ["Premium", "Yurbban Ramblas Boutique Hotel"], ["Luxury", "Seventy Barcelona"]] },
        { cat: "Coffee", items: [["Workspace", "Three Marks Coffee"], ["Experiential", "Nomad Coffee Bar"]] },
        { cat: "Gym", items: [["Budget", "VivaGym"], ["Premium", "Workshop Fitness BCN"]] }
      ],
      credit: ["Logan Armstrong", "https://unsplash.com/@loganstrongarms"],
      flight: 548, night: 164
    },
    "medellin": {
      name: "Medell\u00edn", region: "Antioquia, Colombia", tz: "America/Bogota",
      hello: "Hola", lang: "Spanish", currency: "Colombian Peso (COP)", plugs: "A, B", emergency: "123",
      widgets: [["Uber", "Rideshare"], ["Rappi", "Food Delivery"], ["Rappi", "Grocery"], ["Airalo", "eSIM"], ["NordVPN", "VPN"], ["SafetyWing", "Travel Insurance"]],
      preferred: [
        { cat: "Hotel", items: [["Budget", "Rango Boutique Hostal"], ["Premium", "Factory Lofts + Coworking"], ["Luxury", "Elcielo Hotel"]] },
        { cat: "Coffee", items: [["Workspace", "PERGAMINO Coffee"], ["Experiential", "Hija M\u00eda | Coffee"]] },
        { cat: "Gym", items: [["Budget", "Athletic Gym"], ["Premium", "Crew Wellness Club"]] }
      ],
      credit: ["Carlos Felipe Ram\u00edrez Mesa", "https://unsplash.com/@cafera13"],
      flight: 389, night: 78
    },
    "da-nang": {
      name: "Da Nang", region: "Da Nang, Vietnam", tz: "Asia/Ho_Chi_Minh",
      hello: "Ch\u00e0o", lang: "Vietnamese", currency: "Vietnamese Dong (VND)", plugs: "A, C", emergency: "115",
      widgets: [["Grab", "Rideshare"], ["GrabFood", "Food Delivery"], ["GrabMart", "Grocery"], ["Airalo", "eSIM"], ["NordVPN", "VPN"], ["SafetyWing", "Travel Insurance"]],
      preferred: [
        { cat: "Hotel", items: [["Budget", "The Glomad Boutique Danang"], ["Premium", "Chicland Danang Beach Hotel"], ["Luxury", "TIA Wellness Resort"]] },
        { cat: "Coffee", items: [["Workspace", "HI4 COFFEE & WORKSPACE"], ["Experiential", "XLIII Specialty Coffee"]] },
        { cat: "Gym", items: [["Budget", "Alpha Fitness"], ["Premium", "TamTay Gym"]] }
      ],
      credit: ["Vincent Yap", "https://unsplash.com/@chonky_films"],
      flight: 902, night: 62
    }
  };
  const ORDER = ["new-york", "barcelona", "medellin", "da-nang"];

  const CAPTIONS = {
    city: "Your dashboard re-skins itself the moment you land. Local rides, food, groceries, and connectivity, picked for where you are, not where you were.",
    inbox: "Connect Google or Outlook once and your inbox and calendar live beside your work.",
    pipeline: "See who you have reached out to, what is in motion, and what has closed, without a spreadsheet. Drag a card, or tap its button.",
    concierge: "Any AI can suggest a destination. dimad books it: self-service when you are in a hurry, a real travel agent when you want it handled.",
    loyalty: "Clock in and start earning DIM points simply for building inside the workspace, then redeem them for perks across the platform.",
    ai: "The point is cohesion. One assistant that works across your entire dashboard. Reorganized so nothing ever is lost inside a giant chat thread."
  };

  const PERKS = [
    { id: "ai", name: "More AI Usage", cost: 15000, desc: "Add room to your monthly dimad AI limit before you run into it." },
    { id: "onward", name: "Onward Flight Ticket", cost: 35000, desc: "A verified onward reservation for visa checks and border transit." },
    { id: "addon", name: "Monthly Creator Add-On", cost: 50000, desc: "AI photo and video generation, added to your plan each month." }
  ];

  /* Demo-only conversion for the concierge "taken off" line. Never shown to visitors. */
  const RATE = 1600;
  const GOAL = 50000;
  const STEP = 5000;
  const num = (x) => Math.round(x).toLocaleString("en-US");
  const usd2 = (x) => "$" + x.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const dimValue = (d) => Math.round((d / RATE) * 100) / 100;

  const state = {
    city: "new-york", module: "city", dim: 62750, streak: 12, earned: {}, redeemed: {},
    clockedIn: false, clockSecs: 0, pipeNewId: null,
    pipe: [
      { id: 1, brand: "Northline Outdoor", deal: "Sponsored reel", val: 1800, col: 0 },
      { id: 2, brand: "Halo Coffee", deal: "Affiliate partnership", val: 600, col: 0 },
      { id: 3, brand: "Atlas Packs", deal: "Product seeding", val: 400, col: 0 },
      { id: 4, brand: "Lumen Travel", deal: "Newsletter ad", val: 900, col: 0 },
      { id: 5, brand: "Fieldnote Studio", deal: "Brand video", val: 3200, col: 1 },
      { id: 6, brand: "Orbit Gear", deal: "3-post bundle", val: 2400, col: 1 },
      { id: 7, brand: "Roam Mobile", deal: "YouTube integration", val: 1500, col: 2 },
      { id: 8, brand: "Paperkite", deal: "Podcast ad", val: 800, col: 2 },
      { id: 9, brand: "Loom & Co", deal: "Affiliate", val: 420, col: 2 }
    ],
    mail: { provider: "google", sel: null, synced: false },
    con: { mode: "self", dest: null, flight: 0, hotel: 0, dimUse: 0, booked: false, humanDone: false, humanBooked: false, humanView: "chat", finalDone: false, final: null },
    ai: { pct: 87, busy: false, thread: [] }
  };

  const $ = (s, r) => (r || stage).querySelector(s);
  const $$ = (s, r) => Array.prototype.slice.call((r || stage).querySelectorAll(s));
  const usd = (n) => "$" + Math.round(n).toLocaleString("en-US");
  const city = () => CITIES[state.city];
  const dest = () => {
    if (!state.con.dest || state.con.dest === state.city) {
      state.con.dest = ORDER[(ORDER.indexOf(state.city) + 1) % ORDER.length];
    }
    return state.con.dest;
  };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  /* ---------- shared HUD state ---------- */
  let toastTimer = null;
  function toast(msg) {
    const t = $("#demoToast");
    if (!t) return;
    t.textContent = msg;
    t.classList.remove("is-on");
    void t.offsetWidth;
    t.classList.add("is-on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("is-on"), 2600);
  }

  function syncDim() {
    $$("[data-demo-dim]").forEach((el) => { el.textContent = num(state.dim); });
    $$("[data-loyalty-bar]").forEach((el) => { el.style.width = Math.min(100, (state.dim / GOAL) * 100) + "%"; });
    $$("[data-streak]").forEach((el) => { el.textContent = state.streak; });
    const hud = $(".demo-hud__dim");
    if (hud) { hud.classList.remove("is-bump"); void hud.offsetWidth; hud.classList.add("is-bump"); }
  }

  function addDim(n) { state.dim = Math.max(0, state.dim + n); syncDim(); }

  function earn(key, amt, label, max, quiet) {
    state.earned[key] = state.earned[key] || 0;
    if (state.earned[key] >= (max || 1)) return false;
    state.earned[key]++;
    addDim(amt);
    if (!quiet) toast("+" + num(amt) + " DIM \u00b7 " + label);
    return true;
  }

  /* ---------- city ---------- */
  function timeIn(tz, withDay) {
    try {
      const o = { timeZone: tz, hour: "numeric", minute: "2-digit" };
      if (withDay) o.weekday = "short";
      return new Intl.DateTimeFormat("en-US", o).format(new Date());
    } catch (e) { return ""; }
  }

  function tickTime() {
    const c = city();
    $$("[data-demo-city-time]").forEach((el) => { el.textContent = timeIn(c.tz, false); });
    $$("[data-city-time]").forEach((el) => { el.textContent = timeIn(c.tz, true); });
  }

  function renderCity() {
    const c = city();
    stage.setAttribute("data-city", state.city);
    $$(".demo-bg").forEach((img) => img.classList.toggle("is-active", img.getAttribute("data-bg") === state.city));
    $$("[data-city-chip]").forEach((b) => {
      const on = b.getAttribute("data-city-chip") === state.city;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
    $$("[data-demo-city-name]").forEach((el) => { el.textContent = c.name; });

    const pills = $("[data-demo-city-pills]");
    if (pills) {
      pills.innerHTML = "";
      const seen = {};
      c.widgets.forEach((w) => {
        if (seen[w[0]] || Object.keys(seen).length >= 3) return;
        seen[w[0]] = true;
        const b = document.createElement("b");
        b.textContent = w[0];
        pills.appendChild(b);
      });
    }

    const set = (sel, v) => { const el = $(sel); if (el) el.textContent = v; };
    set("[data-city-hello]", c.hello);
    set("[data-city-name]", c.name);
    set("[data-city-name-inline]", c.name);
    set("[data-city-region]", c.region);
    set("[data-city-lang]", c.lang);
    set("[data-city-currency]", c.currency);
    set("[data-city-plugs]", c.plugs);
    set("[data-city-emergency]", c.emergency);
    set("[data-city-credit]", c.credit[0]);
    const link = $("[data-city-credit-link]");
    if (link) link.setAttribute("href", c.credit[1]);

    const grid = $("[data-city-widgets]");
    if (grid) {
      grid.innerHTML = "";
      c.widgets.forEach((w, i) => {
        const d = document.createElement("div");
        d.className = "demo-widget";
        d.style.setProperty("--i", i);
        d.innerHTML = "<b>" + esc(w[0]) + "</b><span>" + esc(w[1]) + "</span>";
        grid.appendChild(d);
      });
    }

    const prefWrap = $("[data-city-preferred-wrap]");
    const prefGrid = $("[data-city-preferred]");
    if (prefWrap && prefGrid) {
      const prefs = c.preferred || [];
      prefWrap.hidden = !prefs.length;
      prefGrid.innerHTML = "";
      prefs.forEach((col) => {
        const card = document.createElement("div");
        card.className = "demo-pref";
        let rows = "";
        col.items.forEach((it) => {
          rows += "<div><b>" + esc(it[1]) + "</b><span>" + esc(it[0]) + "</span></div>";
        });
        card.innerHTML = "<small>" + esc(col.cat) + "</small>" + rows;
        prefGrid.appendChild(card);
      });
    }
    tickTime();
  }

  /* ---------- 02 inbox + calendar ---------- */
  function mailData() {
    const c = city();
    const d = CITIES[dest()];
    return [
      { id: "m1", from: "Northline Outdoor", subj: "Re: sponsored reel, rates attached", time: "9:41 AM", unread: true,
        body: "Hi Alex, loved the concept. Rates for the reel and two stories are attached. Can we hop on a call Monday at 10 to lock the timeline?" },
      { id: "m2", from: "Stripe", subj: "Your payout of $2,480 is on its way", time: "8:02 AM", unread: false,
        body: "A payout of $2,480.00 was sent to your bank account ending in 4821. It should arrive within 2 business days." },
      { id: "m3", from: "Flight confirmation", subj: "Your flight to " + d.name + " is confirmed", time: "Yesterday", unread: true, flight: true,
        body: "You're booked. Departing Saturday from " + c.name + " to " + d.name + ". Your boarding pass will be available 24 hours before departure." },
      { id: "m4", from: "Halo Coffee", subj: "Loved your pitch", time: "Yesterday", unread: false,
        body: "Hi Alex, the team thinks you'd be a great fit for our affiliate program. Sending the agreement over shortly." },
      { id: "m5", from: "Fieldnote Studio", subj: "Invoice #1042 received", time: "Mon", unread: false,
        body: "Thanks Alex, invoice #1042 for $3,200 has been received. Our accounting team will process it this week." },
      { id: "m6", from: "Workspace " + c.name, subj: "Your day pass receipt", time: "Mon", unread: false,
        body: "Thanks for working from us today. Your receipt for one day pass is attached." }
    ];
  }

  const WEEK = [
    { d: "Mon", n: 13, ev: [{ t: "10:00", x: "Brand call, Northline" }] },
    { d: "Tue", n: 14, ev: [] },
    { d: "Wed", n: 15, ev: [{ t: "2:00", x: "Content shoot" }] },
    { d: "Thu", n: 16, ev: [] },
    { d: "Fri", n: 17, ev: [{ t: "11:00", x: "Invoice review" }, { t: "12:00", x: "Lunch with Northline" }] },
    { d: "Sat", n: 18, ev: [] },
    { d: "Sun", n: 19, ev: [] }
  ];

  function renderInbox() {
    const root = $('[data-module="inbox"]');
    const mails = mailData();
    const sel = mails.filter((m) => m.id === state.mail.sel)[0] || null;
    const prov = state.mail.provider;
    const acct = prov === "google" ? "alex@gmail.com" : "alex@outlook.com";
    const d = CITIES[dest()];

    let list = "";
    mails.forEach((m) => {
      list += '<button type="button" class="mail-row' + (m.unread ? " is-unread" : "") + (sel && sel.id === m.id ? " is-open" : "") +
        '" data-act="mail-open" data-id="' + m.id + '"><b>' + esc(m.from) + "</b><span>" + esc(m.subj) + "</span><em>" + esc(m.time) + "</em></button>";
    });

    let reading = '<p class="mail-empty">Select an email. Try the flight confirmation.</p>';
    if (sel) {
      reading = "<h5>" + esc(sel.subj) + "</h5><small>" + esc(sel.from) + " &middot; " + esc(sel.time) + "</small><p>" + esc(sel.body) + "</p>";
      if (sel.flight) {
        reading += '<p class="mail-sync' + (state.mail.synced ? " is-on" : "") + '">' +
          (state.mail.synced ? "Synced to your calendar" : "Syncing to your calendar...") + "</p>";
      }
    }

    let week = "";
    WEEK.forEach((day) => {
      let evs = "";
      day.ev.forEach((e) => { evs += '<span class="cal-ev"><i>' + e.t + "</i>" + esc(e.x) + "</span>"; });
      if (day.d === "Sat" && state.mail.synced) {
        evs += '<span class="cal-ev cal-ev--new"><i>7:40</i>Flight to ' + esc(d.name) + "</span>";
      }
      week += '<div class="cal-day"><header><small>' + day.d + "</small><b>" + day.n + "</b></header>" + evs + "</div>";
    });

    root.innerHTML =
      '<div class="mail-top"><div class="demo-seg" role="group" aria-label="Email provider">' +
      '<button type="button" class="' + (prov === "google" ? "on" : "") + '" data-act="mail-provider" data-p="google">Google</button>' +
      '<button type="button" class="' + (prov === "outlook" ? "on" : "") + '" data-act="mail-provider" data-p="outlook">Outlook</button></div>' +
      '<p class="mail-conn mail-conn--' + prov + '"><i></i>Connected &middot; ' + acct + "</p></div>" +
      mailApp(prov, list, reading, sel) +
      '<div class="cal-col"><p class="demo-city-label">Week of Apr 13 \u00b7 ' + (prov === "google" ? "Google Calendar" : "Outlook Calendar") + '</p><div class="cal-week">' + week + "</div></div>";
  }

  /* Google: two panels (labels + inbox, a message replaces the list). Outlook: three panels (folders, list, reading pane). */
  function mailApp(prov, list, reading, sel) {
    const unread = mailData().filter((m) => m.unread).length;
    const folders = prov === "google" ? ["Inbox", "Starred", "Sent", "Drafts"] : ["Inbox", "Sent Items", "Drafts", "Archive"];
    let nav = '<aside class="mailapp__nav"><span class="mailapp__new">' + (prov === "google" ? "Compose" : "New mail") + "</span><ul>";
    folders.forEach((f, i) => {
      nav += "<li" + (i === 0 ? ' class="is-on"' : "") + "><span>" + f + "</span>" + (i === 0 ? "<em>" + unread + "</em>" : "") + "</li>";
    });
    nav += "</ul></aside>";
    if (prov === "google") {
      const main = sel
        ? '<button type="button" class="mailapp__back" data-act="mail-back">\u2190 Back to inbox</button><div class="mail-read mail-read--full">' + reading + "</div>"
        : '<div class="mail-list">' + list + "</div>";
      return '<div class="mailapp mailapp--google">' + nav + '<section class="mailapp__main">' + main + "</section></div>";
    }
    return '<div class="mailapp mailapp--outlook">' + nav + '<section class="mailapp__list"><div class="mail-list">' + list + "</div></section>" +
      '<section class="mailapp__read"><div class="mail-read">' + reading + "</div></section></div>";
  }

  function openMail(id) {
    state.mail.sel = id;
    const flight = mailData().filter((m) => m.id === id)[0];
    if (flight && flight.flight && !state.mail.synced) {
      renderInbox();
      setTimeout(() => {
        state.mail.synced = true;
        renderInbox();
      }, 700);
      return;
    }
    renderInbox();
  }

  /* ---------- 03 pipeline ---------- */
  const COLS = ["Reached out", "Active", "Closed"];

  function closedTotal() {
    return state.pipe.filter((p) => p.col === 2).reduce((s, p) => s + p.val, 0);
  }

  let shownClosed = null;
  function renderPipeline() {
    const root = $('[data-module="pipeline"]');
    const total = closedTotal();
    const from = shownClosed === null ? total : shownClosed;
    shownClosed = total;
    let cols = "";
    COLS.forEach((name, ci) => {
      const cards = state.pipe.filter((p) => p.col === ci);
      let inner = "";
      cards.forEach((p) => {
        inner += '<article class="pipe-card' + (p.id === state.pipeNewId ? " is-new" : "") + '" draggable="true" data-id="' + p.id + '"><b>' + esc(p.brand) + "</b><span>" + esc(p.deal) + "</span>" +
          (p.status ? '<i class="pipe-tag">' + esc(p.status) + "</i>" : "") + "<em>" + usd(p.val) + "</em>" +
          (ci < 2 ? '<button type="button" data-act="pipe-move" data-id="' + p.id + '">Move to ' + COLS[ci + 1] + "</button>" : "") + "</article>";
      });
      cols += '<div class="pipe-col" data-col="' + ci + '"><header><b>' + name + "</b><span>" + cards.length + "</span></header>" +
        (inner || '<p class="pipe-empty">Nothing here yet</p>') + "</div>";
    });
    root.innerHTML =
      '<div class="pipe-stats"><div><small>In motion</small><b>' + usd(state.pipe.filter((p) => p.col < 2).reduce((s, p) => s + p.val, 0)) +
      '</b></div><div><small>Closed this quarter</small><b data-closed-total>' + usd(from) + "</b></div>" +
      '<button type="button" class="demo-btn demo-btn--gold pipe-new" data-act="pipe-new">+ Create New Outreach</button></div>' +
      '<div class="pipe-board">' + cols + "</div>";
    if (from !== total) countTo($("[data-closed-total]", root), from, total);
    if (state.pipeNewId !== null) { const id = state.pipeNewId; setTimeout(() => { if (state.pipeNewId === id) state.pipeNewId = null; }, 1800); }
  }

  /* ---- Create New Outreach: mirrors the dashboard's business record form ---- */
  const STATUSES = ["Target", "Pitched", "Negotiating", "Active Collab", "Paid", "Closed"];
  const statusCol = (s) => (s === "Active Collab" ? 1 : (s === "Paid" || s === "Closed" ? 2 : 0));
  const DRAFTS = [
    { name: "Lumen Skincare", status: "Pitched", sector: "Beauty / Skincare", contact: "creators@lumenskin.com", profit: "$1,400", site: "https://lumenskin.com/creators", origin: "we",
      desc: "Three-part morning routine series featuring the new vitamin C serum, plus link-in-bio placement." },
    { name: "Trailhead Outfitters", status: "Negotiating", sector: "Outdoor / Travel", contact: "partnerships@trailheadgear.com", profit: "$2,200", site: "https://trailheadgear.com/ambassadors", origin: "them",
      desc: "They reached out for a travel gear review and a packing video from the next trip." },
    { name: "Kettle & Co.", status: "Target", sector: "Food / Beverage", contact: "hello@kettleandco.com", profit: "$650", site: "", origin: "we",
      desc: "Pitching a day-in-the-life coworking coffee series with a discount code for the audience." },
    { name: "Pixel Forge", status: "Pitched", sector: "Tech / Software", contact: "@pixelforge", profit: "$1,800", site: "https://pixelforge.app/partners", origin: "we",
      desc: "Sponsored walkthrough of the design tool inside a real client project, with a pinned comment." }
  ];
  const SAMPLE_FILES = ["Hero reel (30s).mp4", "Brand moodboard.pdf", "Product shots (12).zip"];
  let draftI = 0;

  function dateIn(days) {
    const d = new Date();
    d.setDate(d.getDate() + days);
    const m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + "-" + (m < 10 ? "0" : "") + m + "-" + (day < 10 ? "0" : "") + day;
  }

  function closeOutreach() {
    const m = document.getElementById("demoOutreach");
    if (m) m.remove();
    document.body.style.overflow = "";
  }

  function openOutreach() {
    closeOutreach();
    const f = DRAFTS[draftI++ % DRAFTS.length];
    const media = [];
    const dates = { pitch: dateIn(0), start: dateIn(7), end: dateIn(45), due: dateIn(21) };
    let statusOpts = "";
    STATUSES.forEach((s) => { statusOpts += '<option value="' + s + '"' + (s === f.status ? " selected" : "") + ">" + s + "</option>"; });
    const field = (label, inner, wide) => '<label class="dm-f' + (wide ? " dm-wide" : "") + '"><span>' + label + "</span>" + inner + "</label>";
    const ov = document.createElement("div");
    ov.className = "dm-modal";
    ov.id = "demoOutreach";
    ov.setAttribute("role", "dialog");
    ov.setAttribute("aria-modal", "true");
    ov.setAttribute("aria-label", "New outreach");
    ov.innerHTML =
      '<div class="dm-card"><div class="dm-head"><h3>New outreach</h3><button type="button" class="dm-x" data-dm="close" aria-label="Close">\u2715</button></div>' +
      '<form class="dm-form"><div class="dm-grid">' +
      field("Business name", '<input name="name" type="text" required value="' + esc(f.name) + '">', true) +
      field("Status", '<select name="status">' + statusOpts + "</select>") +
      field("Company sector", '<input name="sector" type="text" placeholder="Beauty, Tech, Fitness" value="' + esc(f.sector) + '">') +
      field("Contact info", '<input name="contact" type="text" placeholder="name@brand.com / @handle" value="' + esc(f.contact) + '">') +
      field("Profit", '<input name="profit" type="text" placeholder="$1,000" value="' + esc(f.profit) + '">') +
      field("Website pitch", '<input name="site" type="text" placeholder="https://brand.com/creators or landing page pitched" value="' + esc(f.site) + '">', true) +
      field("Who pitched", '<select name="origin"><option value="we"' + (f.origin === "we" ? " selected" : "") + '>We pitched them</option><option value="them"' + (f.origin === "them" ? " selected" : "") + ">They pitched us</option></select>", true) +
      field("Pitch description", '<textarea name="desc" rows="3" placeholder="What was pitched, deliverables, talking points\u2026">' + esc(f.desc) + "</textarea>", true) +
      field("Pitch date", '<input name="pitch" type="date" value="' + dates.pitch + '">') +
      field("Start date", '<input name="start" type="date" value="' + dates.start + '">') +
      field("End date", '<input name="end" type="date" value="' + dates.end + '">') +
      field("Due date", '<input name="due" type="date" value="' + dates.due + '">') +
      '<div class="dm-f dm-wide dm-media"><span>Deliverables from Media</span><div class="dm-chips" data-dm-chips></div>' +
      '<div class="dm-media-btns"><button type="button" class="dm-pill dm-pill--gold" data-dm="media">From Media</button>' +
      '<button type="button" class="dm-pill" data-dm="kit">Attach press kit</button></div>' +
      '<small>Demo files. In your workspace this opens your Media library.</small></div>' +
      '</div><div class="dm-foot"><button type="button" class="dm-cancel" data-dm="close">Cancel</button><button type="submit" class="demo-btn demo-btn--gold">Create outreach</button></div></form></div>';
    document.body.appendChild(ov);
    document.body.style.overflow = "hidden";

    const chips = ov.querySelector("[data-dm-chips]");
    function drawChips() {
      chips.innerHTML = "";
      media.forEach((name, i) => {
        const c = document.createElement("button");
        c.type = "button";
        c.className = "dm-chip";
        c.textContent = name + " \u2715";
        c.addEventListener("click", () => { media.splice(i, 1); drawChips(); });
        chips.appendChild(c);
      });
    }
    ov.addEventListener("click", (e) => {
      const t = e.target;
      if (t === ov) return closeOutreach();
      const a = t.closest("[data-dm]");
      if (!a) return;
      const k = a.getAttribute("data-dm");
      if (k === "close") closeOutreach();
      if (k === "media") {
        const next = SAMPLE_FILES.filter((n) => media.indexOf(n) < 0)[0];
        if (next) { media.push(next); drawChips(); }
      }
      if (k === "kit" && media.indexOf("Alex press kit.pdf") < 0) { media.push("Alex press kit.pdf"); drawChips(); }
    });
    ov.addEventListener("keydown", (e) => { if (e.key === "Escape") closeOutreach(); });
    ov.querySelector("form").addEventListener("submit", (e) => {
      e.preventDefault();
      const v = (n) => (ov.querySelector('[name="' + n + '"]').value || "").trim();
      const status = v("status");
      const val = parseFloat(v("profit").replace(/[^0-9.]/g, "")) || 0;
      const id = state.pipe.reduce((m, p) => Math.max(m, p.id), 0) + 1;
      state.pipe.unshift({
        id, brand: v("name") || "New outreach", deal: v("sector") || v("desc").slice(0, 40) || "New outreach",
        val, col: statusCol(status), status, media: media.slice()
      });
      state.pipeNewId = id;
      closeOutreach();
      renderPipeline();
    });
    const first = ov.querySelector('[name="name"]');
    if (first) { first.focus(); first.select(); }
  }

  function countTo(el, from, to) {
    const t0 = performance.now();
    const dur = 600;
    function step(t) {
      const k = Math.min(1, (t - t0) / dur);
      el.textContent = usd(from + (to - from) * k);
      if (k < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function movePipe(id, col) {
    const card = state.pipe.filter((p) => String(p.id) === String(id))[0];
    if (!card || card.col === col) return;
    card.col = col;
    renderPipeline();
  }

  /* ---------- 04 concierge ---------- */
  let conTimers = [];
  function clearCon() { conTimers.forEach(clearTimeout); conTimers = []; }

  function conPrices() {
    const d = CITIES[dest()];
    return {
      flights: [
        { label: "Nonstop \u00b7 morning", price: d.flight },
        { label: "1 stop \u00b7 midday", price: d.flight - 60 },
        { label: "Nonstop \u00b7 evening", price: d.flight + 95 }
      ],
      hotels: [
        { label: "Near coworking \u00b7 7 nights", price: d.night * 7 },
        { label: "Boutique stay \u00b7 7 nights", price: Math.round(d.night * 1.35) * 7 }
      ]
    };
  }

  function dimMax() { return Math.floor(state.dim / STEP) * STEP; }
  function dimUse() {
    if (state.con.dimUse > dimMax()) state.con.dimUse = dimMax();
    return state.con.dimUse;
  }
  function money(v, cents) { return cents ? usd2(v) : usd(v); }

  function dimPicker() {
    const use = dimUse();
    let opts = '<option value="0"' + (use === 0 ? " selected" : "") + ">Don\u2019t use DIM</option>";
    for (let v = STEP; v <= dimMax(); v += STEP) {
      opts += '<option value="' + v + '"' + (use === v ? " selected" : "") + ">" + num(v) + " DIM</option>";
    }
    return '<div class="con-dim"><label for="demoDimSel">Use DIM on this trip</label>' +
      "<small>Your balance: " + num(state.dim) + " DIM</small>" +
      '<select id="demoDimSel" data-act="con-dim">' + opts + "</select>" +
      (use ? '<p class="con-dim__off">Taking <b>' + usd2(dimValue(use)) + "</b> off your flight with " + num(use) + " DIM.</p>" : "") + "</div>";
  }

  function conTotals() {
    const p = conPrices();
    const sub = p.flights[state.con.flight].price + p.hotels[state.con.hotel].price;
    const off = dimValue(dimUse());
    return { p, sub, off, total: sub - off };
  }

  function renderConcierge() {
    clearCon();
    const root = $('[data-module="concierge"]');
    const from = city();
    const to = CITIES[dest()];
    let chips = "";
    ORDER.forEach((k) => {
      if (k === state.city) return;
      chips += '<button type="button" class="demo-chip demo-chip--sm' + (dest() === k ? " is-active" : "") + '" data-act="con-dest" data-dest="' + k + '">' + esc(CITIES[k].name) + "</button>";
    });
    root.innerHTML =
      '<div class="con-head"><div class="demo-seg" role="group" aria-label="Booking style">' +
      '<button type="button" class="' + (state.con.mode === "self" ? "on" : "") + '" data-act="con-mode" data-mode="self">Self-service</button>' +
      '<button type="button" class="' + (state.con.mode === "human" ? "on" : "") + '" data-act="con-mode" data-mode="human">Human concierge</button></div>' +
      '<p class="con-route"><b>' + esc(from.name) + "</b> to " + chips + "</p></div>" +
      '<div class="con-body" data-con-body></div>';
    if (state.con.mode === "self") renderSelf(); else renderHuman();
  }

  function renderSelf() {
    const body = $("[data-con-body]");
    const to = CITIES[dest()];
    const t = conTotals();
    let fl = "", ho = "";
    t.p.flights.forEach((f, i) => {
      fl += '<button type="button" class="con-opt' + (state.con.flight === i ? " is-on" : "") + '" data-act="con-flight" data-i="' + i + '"><span>' + esc(f.label) + "</span><b>" + usd(f.price) + "</b></button>";
    });
    t.p.hotels.forEach((h, i) => {
      ho += '<button type="button" class="con-opt' + (state.con.hotel === i ? " is-on" : "") + '" data-act="con-hotel" data-i="' + i + '"><span>' + esc(h.label) + "</span><b>" + usd(h.price) + "</b></button>";
    });
    if (state.con.booked) {
      body.innerHTML = '<div class="con-done"><b>Booked.</b><p>' + esc(city().name) + " to " + esc(to.name) + ", Apr 12\u201319. A confirmation is on its way to Alex\u2019s inbox.</p>" +
        '<button type="button" class="demo-btn" data-act="con-reset">Plan another</button></div>';
      return;
    }
    body.innerHTML =
      '<div class="con-self"><div><p class="demo-city-label">Flights \u00b7 Apr 12</p><div class="con-opts">' + fl +
      '</div><p class="demo-city-label">Stays \u00b7 Apr 12\u201319</p><div class="con-opts">' + ho + "</div></div>" +
      '<aside class="con-sum"><p class="demo-city-label">Your trip to ' + esc(to.name) + "</p>" +
      '<div class="con-line"><span>Flight</span><b>' + usd(t.p.flights[state.con.flight].price) + "</b></div>" +
      '<div class="con-line"><span>Stay</span><b>' + usd(t.p.hotels[state.con.hotel].price) + "</b></div>" +
      dimPicker() +
      (t.off ? '<div class="con-line con-line--gold"><span>DIM points applied</span><b>\u2212' + usd2(t.off) + "</b></div>" : "") +
      '<div class="con-line con-line--total"><span>Total</span><b>' + money(t.total, t.off > 0) + "</b></div>" +
      '<button type="button" class="demo-btn demo-btn--gold" data-act="con-book">Book it</button></aside></div>';
  }

  /* ---- Human concierge: Maya, a video call, and an itinerary for review ---- */
  const AIRPORT = { "new-york": "JFK", "barcelona": "BCN", "medellin": "MDE", "da-nang": "DAD" };
  const HOTELS = {
    "new-york": { name: "The Alder Street Hotel", area: "SoHo, Manhattan" },
    "barcelona": { name: "Hotel Casa Mirador", area: "Eixample, Barcelona" },
    "medellin": { name: "Hotel Alma Poblado", area: "El Poblado, Medell\u00edn" },
    "da-nang": { name: "Sunline Beach Hotel", area: "My Khe Beach, Da Nang" }
  };
  const EXTRAS = { "new-york": { pass: 45, xfer: 70 }, "barcelona": { pass: 22, xfer: 55 }, "medellin": { pass: 12, xfer: 30 }, "da-nang": { pass: 10, xfer: 18 } };
  const AIRLINE = "Meridian Atlantic Airways";

  function resetHuman() {
    state.con.humanDone = false;
    state.con.humanBooked = false;
    state.con.humanView = "chat";
    state.con.finalDone = false;
    state.con.final = null;
  }

  function tripPlan() {
    const k = dest(), d = CITIES[k], h = HOTELS[k], x = EXTRAS[k];
    const flight = d.flight, hotel = d.night * 3, passes = x.pass * 2, xfer = x.xfer;
    const sub = flight + hotel + passes + xfer;
    const off = dimValue(dimUse());
    return { k, d, h, x, flight, hotel, passes, xfer, sub, off, total: sub - off };
  }

  function reviewSheet(p) {
    const from = city();
    const days = [
      ["Day 1 \u00b7 Apr 12", "Land in " + p.d.name + ", transfer to the hotel, and check in. An easy first evening nearby."],
      ["Day 2 \u00b7 Apr 13", "A focused work day at the coworking space, a four-minute walk from the hotel, with the evening free to explore."],
      ["Day 3 \u00b7 Apr 14", "A slow morning, time for your content shoot, and a farewell dinner. Late check-out is requested."]
    ];
    let dayHtml = "";
    days.forEach((d) => { dayHtml += '<div class="rev-day"><b>' + esc(d[0]) + "</b><span>" + esc(d[1]) + "</span></div>"; });
    return '<div class="rev">' +
      '<div class="rev-top"><button type="button" class="demo-link" data-act="con-chat">&larr; Back to chat</button><small>Itinerary for review &middot; prepared by Maya</small></div>' +
      '<h4 class="rev-title">3 nights in ' + esc(p.d.name) + "</h4>" +
      '<p class="rev-sub">Apr 12\u201315 &middot; ' + esc(from.name) + " (" + AIRPORT[state.city] + ") to " + esc(p.d.name) + " (" + AIRPORT[p.k] + ") &middot; 1 traveler</p>" +
      '<div class="rev-grid"><div>' +
      '<p class="demo-city-label">Flights</p>' +
      '<div class="rev-card"><b>' + AIRLINE + '</b><span>Outbound \u00b7 MA 214 \u00b7 Apr 12 \u00b7 departs 7:40 AM</span><span>Return \u00b7 MA 215 \u00b7 Apr 15 \u00b7 departs 6:15 PM</span><span>Economy, 1 checked bag</span></div>' +
      '<p class="demo-city-label">Hotel</p>' +
      '<div class="rev-card"><b>' + esc(p.h.name) + "</b><span>" + esc(p.h.area) + " \u00b7 3 nights \u00b7 " + usd(p.d.night) + " per night</span><span>Breakfast included \u00b7 fast Wi-Fi \u00b7 coworking four minutes away</span></div>" +
      '<p class="demo-city-label">Your three days</p><div class="rev-days">' + dayHtml + "</div></div>" +
      '<aside class="rev-price"><p class="demo-city-label">Estimated pricing</p>' +
      '<div class="con-line"><span>Round-trip flight</span><b>' + usd(p.flight) + "</b></div>" +
      '<div class="con-line"><span>Hotel \u00b7 3 nights</span><b>' + usd(p.hotel) + "</b></div>" +
      '<div class="con-line"><span>Coworking day passes (2)</span><b>' + usd(p.passes) + "</b></div>" +
      '<div class="con-line"><span>Airport transfers</span><b>' + usd(p.xfer) + "</b></div>" +
      dimPicker() +
      (p.off ? '<div class="con-line con-line--gold"><span>DIM points applied</span><b>\u2212' + usd2(p.off) + "</b></div>" : "") +
      '<div class="con-line con-line--total"><span>Estimated total</span><b>' + money(p.total, p.off > 0) + "</b></div>" +
      '<button type="button" class="demo-btn demo-btn--gold" data-act="con-accept">Accept Itinerary</button>' +
      '<p class="rev-note">Estimates only. Final prices are confirmed when you accept.</p></aside></div></div>';
  }

  function finalCard(f) {
    const k = f.k, d = CITIES[k], h = HOTELS[k];
    return '<div class="con-itin con-final"><p class="demo-city-label">Final itinerary \u00b7 Confirmed</p>' +
      '<div class="con-line"><span>Confirmation</span><b>DM-4K7Q2X</b></div>' +
      '<div class="con-line"><span>' + AIRLINE + "</span><b>MA 214 \u00b7 Apr 12, 7:40 AM</b></div>" +
      '<div class="con-line"><span>Return</span><b>MA 215 \u00b7 Apr 15, 6:15 PM</b></div>' +
      '<div class="con-line"><span>' + esc(h.name) + "</span><b>Apr 12\u201315 \u00b7 3 nights</b></div>" +
      (f.off ? '<div class="con-line con-line--gold"><span>DIM points applied</span><b>\u2212' + usd2(f.off) + "</b></div>" : "") +
      '<div class="con-line con-line--total"><span>Total</span><b>' + money(f.total, f.off > 0) + "</b></div>" +
      '<div class="con-itin__actions"><button type="button" class="demo-link" data-act="con-replay">Replay this demo</button></div></div>';
  }

  function renderHuman() {
    clearCon();
    const body = $("[data-con-body]");
    const to = CITIES[dest()];

    if (state.con.humanView === "review" && state.con.humanDone && !state.con.humanBooked) {
      body.innerHTML = reviewSheet(tripPlan());
      return;
    }

    body.innerHTML = '<div class="chat" data-chat></div>';
    const chat = $("[data-chat]");
    const scroll = () => { chat.scrollIntoView({ block: "nearest" }); };

    const intro = [
      { t: "call" },
      { t: "msg", who: "alex", text: "Thanks for the call, Maya! I\u2019m excited to see what you put together." },
      { t: "msg", who: "agent", text: "Of course, Alex! Based on our call, I put together a 3-night stay in " + to.name + ": a quiet hotel near a coworking space, flights that fit your schedule, and room for your content shoot.", typing: true },
      { t: "review", typing: true }
    ];
    const after = [];
    if (state.con.humanBooked) {
      after.push(
        { t: "sys", text: "Your booking has been accepted." },
        { t: "msg", who: "agent", text: "Wonderful, Alex! Everything is booked and the confirmations are in your inbox. Here\u2019s your final itinerary. I hope you have a wonderful stay in " + to.name + "!", typing: true },
        { t: "final" }
      );
    }

    function node(it) {
      let d = document.createElement("div");
      if (it.t === "call") {
        d.className = "chat-call";
        d.innerHTML = "<b>Video consultation call</b><span>18 min &middot; with Maya, Travel Agent</span>";
      } else if (it.t === "msg") {
        d.className = "chat-msg chat-msg--" + it.who;
        d.textContent = it.text;
      } else if (it.t === "review") {
        d.className = "chat-msg chat-msg--agent chat-msg--action";
        d.innerHTML = "<span>Your itinerary is ready for you to look over.</span>" +
          '<button type="button" class="demo-btn demo-btn--gold" data-act="con-review"' + (state.con.humanBooked ? " disabled" : "") + ">Itinerary For Review</button>";
      } else if (it.t === "sys") {
        d.className = "chat-sys";
        d.textContent = it.text;
      } else if (it.t === "final") {
        d.innerHTML = finalCard(state.con.final || tripPlan());
        d = d.firstChild;
      }
      return d;
    }

    function play(list, animate, done) {
      if (!animate) { list.forEach((it) => chat.appendChild(node(it))); if (done) done(); return; }
      let delay = 300;
      list.forEach((it, i) => {
        conTimers.push(setTimeout(() => {
          let t = null;
          if (it.typing) {
            t = document.createElement("div");
            t.className = "chat-msg chat-msg--agent chat-typing";
            t.innerHTML = "<i></i><i></i><i></i>";
            chat.appendChild(t);
          }
          conTimers.push(setTimeout(() => {
            if (t) t.remove();
            chat.appendChild(node(it));
            scroll();
            if (i === list.length - 1 && done) done();
          }, t ? 1000 : 0));
        }, delay));
        delay += it.typing ? 1500 : 800;
      });
    }

    const introAnimate = !state.con.humanDone;
    play(intro, introAnimate, () => {
      state.con.humanDone = true;
    });
    if (state.con.humanBooked) {
      const animate = !state.con.finalDone;
      if (animate) {
        // the post-accept messages follow the instant intro
        play(after, true, () => { state.con.finalDone = true; });
      } else {
        play(after, false);
      }
    }
  }
  /* ---------- 05 loyalty ---------- */
  function fmtClock(s) {
    const m = Math.floor(s / 60);
    return (m < 10 ? "0" : "") + m + ":" + (s % 60 < 10 ? "0" : "") + (s % 60);
  }

  function renderLoyalty() {
    const root = $('[data-module="loyalty"]');
    let perks = "";
    PERKS.forEach((p) => {
      const done = state.redeemed[p.id];
      const can = state.dim >= p.cost;
      let usage = "";
      if (p.id === "ai") {
        const pct = state.ai.pct;
        usage = '<div class="perk__usage"><div class="meter"><i style="width:' + pct + '%"></i></div><small>' +
          (done ? "Limit raised. " + pct + "% of this month used." : pct + "% of this month\u2019s AI usage used. You\u2019re close to your limit.") + "</small></div>";
      }
      perks += '<div class="perk' + (done ? " is-done" : "") + '"><div><b>' + esc(p.name) + "</b><span>" + esc(p.desc) + '</span></div><div class="perk__buy"><em>' + num(p.cost) + " DIM</em>" +
        (done ? "<strong>Redeemed</strong>" : '<button type="button" class="demo-btn' + (can ? " demo-btn--gold" : "") + '" data-act="redeem" data-perk="' + p.id + '"' + (can ? "" : " disabled") + ">" +
        (can ? "Redeem" : "Need " + num(p.cost - state.dim) + " more") + "</button>") + "</div>" + usage + "</div>";
    });
    root.innerHTML =
      '<div class="loy-top"><div class="loy-clock"><small>Today</small>' +
      '<button type="button" class="demo-btn demo-btn--gold demo-btn--lg" data-act="clock">' + (state.clockedIn ? "Clock out" : "Clock in") + "</button>" +
      '<p data-clock-line>' + clockLine() + "</p></div>" +
      '<div class="loy-bal"><small>DIM wallet</small><strong><span data-demo-dim>' + num(state.dim) + "</span> DIM</strong><p>Ready to redeem across your workspace.</p>" +
      '<div class="demo-mini-bar"><i data-loyalty-bar style="width:' + Math.min(100, (state.dim / GOAL) * 100) + '%"></i></div><p class="loy-goal">Perks unlock at 15,000, 35,000 and 50,000 DIM.</p></div></div>' +
      '<div class="loy-earn"><div><b>Clock in</b><span>Start your session and earn right away.</span></div>' +
      "<div><b>Hours built</b><span>Points keep adding up while you work.</span></div>" +
      "<div><b>Milestones</b><span>Streaks and goals unlock bonuses.</span></div></div>" +
      '<p class="demo-city-label">Redeem for perks</p><div class="loy-shelf">' + perks +
      '<div class="perk"><div><b>Redeem DIM for Flights and Accommodations</b></div><div class="perk__buy">' +
      '<button type="button" class="demo-btn demo-btn--gold" data-act="perk-book">Book</button></div></div></div>';
  }

  function clockLine() {
    return state.clockedIn
      ? 'Building now \u00b7 <span data-clock-time>' + fmtClock(state.clockSecs) + "</span> \u00b7 " + state.streak + " day streak"
      : "Clocked out \u00b7 " + state.streak + " day streak";
  }

  let clockTimer = null;
  function toggleClock() {
    if (!state.clockedIn) {
      state.clockedIn = true;
      state.clockSecs = 0;
      if (!state.earned.clock) { state.streak++; }
      earn("clock", 500, "Clocked in", 1);
      clockTimer = setInterval(() => {
        state.clockSecs++;
        const el = $("[data-clock-time]");
        if (el) el.textContent = fmtClock(state.clockSecs);
        if (state.clockSecs % 8 === 0 && earn("tick", 25, "Hours built", 15, true)) {
          const perk = $('[data-module="loyalty"]:not([hidden])');
          if (perk) renderLoyalty();
        }
      }, 1000);
    } else {
      state.clockedIn = false;
      clearInterval(clockTimer);
    }
    syncDim();
    renderLoyalty();
  }

  /* ---------- 06 dimad AI ---------- */
  function aiPrompts() {
    const c = city(), d = CITIES[dest()];
    return [
      { q: "Analyze my P&L", a: "I read your Stripe account and Plaid to calculate your profit. Over the last 90 days you brought in $24,860 and spent $9,420, so your profit is $15,440, a 62% margin. It\u2019s up 50% since the start of the period, led by sponsorships, while expenses stayed nearly flat. The one thing creeping up is software subscriptions, about $310 a month more than in the first 30 days.",
        pl: true },
      { q: "Chase unpaid invoices", a: "Two invoices need attention: Fieldnote Studio for $3,200 is 7 days overdue, and Orbit Gear for $1,200 is due Friday. I drafted a friendly reminder for each, using the tone from your past emails. Copy them below and send whenever you\u2019re ready.", inv: true },
      { label: "Instagram Marketing", q: "I\u2019m working remotely from " + d.name + " for a week and want my next Instagram post to be a carousel about what it really costs. Can you suggest a concept with an informative hook?",
        a: "Great topic. Here\u2019s a carousel concept for your week in " + d.name + ". Informative hooks tend to get saved and shared, so it opens with a real number and promises the full breakdown. I drafted the slides and a caption below.",
        ig: { to: d.name } },
      { q: "Book me a trip to " + d.name, a: "I just scanned live fares from " + c.name + " to " + d.name + " for Apr 12 and found a nonstop in the morning. Fares can change by the minute, so this price may not hold. Your flight is ready below.",
        flight: { dest: dest(), from: c.name, to: d.name, price: d.flight } }
    ];
  }

  function aiCats() {
    const cats = [["Writing and content", 38], ["Inbox and calendar", 27], ["Trip planning", 20], ["Pipeline and outreach", 15]];
    let h = '<ul class="ai-cats">';
    cats.forEach((c) => {
      h += "<li><div><span>" + c[0] + "</span><b>" + c[1] + '%</b></div><div class="meter meter--sm"><i style="width:' + c[1] + '%"></i></div></li>';
    });
    return h + "</ul>";
  }

  function aiPLCard() {
    const months = [["Days 1\u201330", 4150], ["Days 31\u201360", 5080], ["Days 61\u201390", 6210]];
    const top = 6210;
    let bars = "";
    months.forEach((m) => {
      bars += '<div class="ai-pl__bar"><i style="height:' + (Math.round((m[1] / top) * 36) / 10) + 'rem"></i><b>' + usd(m[1]) + "</b><span>" + m[0] + "</span></div>";
    });
    const picks = [
      "Send reminders on 2 open invoices ($4,400)",
      "Review 3 software subscriptions (about $310 a month)",
      "Set aside 25% of profit for taxes ($3,860)",
      "Follow up with Northline Outdoor on the $1,800 reel"
    ];
    let list = "";
    picks.forEach((t) => { list += '<li><button type="button" data-act="ai-choice"><span>' + esc(t) + "</span><em>Do it</em></button></li>"; });
    return '<div class="ai-pl"><div class="ai-pl__top"><div><small>Profit \u00b7 last 90 days</small><strong>$15,440</strong></div><em>\u2191 50% trend</em></div>' +
      '<div class="ai-pl__split"><span>Revenue <b>$24,860</b></span><span>Expenses <b>$9,420</b></span><span>Margin <b>62%</b></span></div>' +
      '<div class="ai-pl__bars">' + bars + "</div>" +
      '<p class="ai-pl__src">Read from Stripe and Plaid</p>' +
      '<p class="ai-pl__h">What do you want to do?</p><ul class="ai-pl__list">' + list + "</ul></div>";
  }

  function aiDraftCard() {
    const drafts = [
      { to: "Fieldnote Studio", subj: "Quick reminder: brand video invoice",
        body: "Hi Fieldnote team,\n\nHope your week is going well! A quick reminder that the invoice for the brand video ($3,200) was due 7 days ago. If it\u2019s already on its way, thank you, and please ignore this note. If you need anything from me to get it processed, just let me know.\n\nThanks so much,\nAlex" },
      { to: "Orbit Gear", subj: "Friendly heads-up: invoice due Friday",
        body: "Hi Orbit Gear team,\n\nJust a friendly heads-up that the invoice for the 3-post bundle ($1,200) is due this Friday. Let me know if you need anything from my side to get it processed.\n\nThanks so much,\nAlex" }
    ];
    let h = '<div class="ai-draft">';
    drafts.forEach((d) => {
      h += '<div class="ai-draft__item"><div class="ai-draft__head"><div><small>To: ' + esc(d.to) + "</small><b>" + esc(d.subj) + '</b></div>' +
        '<button type="button" class="ai-draft__copy" data-act="ai-copy">Copy</button></div>' +
        '<p class="ai-draft__body">' + esc(d.body) + "</p></div>";
    });
    return h + '<button type="button" class="demo-btn demo-btn--gold" data-act="ai-inbox">Open Email Inbox</button></div>';
  }

  function aiIgCard(ig) {
    const slides = [
      "Hook: I worked from " + ig.to + " for 7 days. Here\u2019s what it really cost.",
      "The setup: flight, stay, and where I worked from",
      "The breakdown: where every dollar went",
      "The surprise: what cost less than I expected",
      "A real day: my work schedule across time zones",
      "The tools that kept my business running",
      "Save this for your next trip, and follow for more"
    ];
    let ol = "";
    slides.forEach((s) => { ol += "<li>" + esc(s) + "</li>"; });
    const caption = "Working remotely from " + ig.to + " costs less than you think. Swipe for the full breakdown, and save this for when you\u2019re planning your next trip.\n\n#digitalnomad #creatorlife #remotework #" + ig.to.replace(/[^A-Za-z]/g, "").toLowerCase();
    return '<div class="ai-draft"><div class="ai-draft__item"><div class="ai-draft__head"><div><small>Instagram \u00b7 Carousel \u00b7 7 slides</small><b>Informative hook, then the full breakdown</b></div></div>' +
      '<ol class="ai-ig__slides">' + ol + "</ol></div>" +
      '<div class="ai-draft__item"><div class="ai-draft__head"><div><small>Caption</small></div><button type="button" class="ai-draft__copy" data-act="ai-copy">Copy</button></div>' +
      '<p class="ai-draft__body">' + esc(caption) + "</p></div></div>";
  }

  function aiExtra(m) { return m.flight ? aiFlightCard(m.flight) : (m.pl ? aiPLCard() : (m.inv ? aiDraftCard() : (m.ig ? aiIgCard(m.ig) : ""))); }

  function aiFlightCard(f) {
    return '<div class="ai-flight"><div class="ai-flight__top"><div><small>Live fare \u00b7 Apr 12</small><b>' + esc(f.from) + " \u2192 " + esc(f.to) +
      "</b><span>Nonstop \u00b7 morning</span></div><strong>" + usd(f.price) + "</strong></div>" +
      '<p>Pricing is subject to change by the minute.</p>' +
      '<button type="button" class="demo-btn demo-btn--gold" data-act="ai-book" data-dest="' + esc(f.dest) + '">Book this flight</button></div>';
  }

  function renderAI() {
    const root = $('[data-module="ai"]');
    const prompts = aiPrompts();
    let chips = "";
    prompts.forEach((p, i) => {
      chips += '<button type="button" class="ai-chip" data-act="ai-ask" data-i="' + i + '"' + (state.ai.busy ? " disabled" : "") + ">" + esc(p.label || p.q) + "</button>";
    });
    let thread = "";
    state.ai.thread.forEach((m) => {
      thread += '<div class="chat-msg chat-msg--' + m.who + '">' + esc(m.text) + "</div>" + aiExtra(m);
    });
    root.innerHTML =
      '<div class="ai-hero"><h4>The AI that never rations you.</h4>' +
      "<p>One assistant that syncs everything from where you are to what you\u2019re building.</p></div>" +
      '<div class="ai-grid"><div class="ai-chat">' +
      '<div class="ai-know"><span>Syncs</span><b>Gmail</b><b>Calendar</b><b>Stripe</b><b>Pipeline</b><b>Trips</b></div>' +
      '<div class="ai-chips">' + chips + '</div><div class="ai-thread" data-ai-thread>' + thread + "</div>" +
      '<p class="ai-note">Preview of what\u2019s coming. Responses here are scripted.</p></div>' +
      '<aside class="ai-meter"><small>dimad AI \u00b7 this month</small>' +
      '<div class="meter"><i data-ai-fill style="width:' + state.ai.pct + '%"></i></div>' +
      '<p class="ai-pct"><b data-ai-pct>' + state.ai.pct + "%</b> used.</p>" +
      '<div class="ai-vs"><span>Where your usage goes</span>' + aiCats() +
      "<em>We show you exactly where your usage is going, so there\u2019s never any guesswork.</em></div>" +
      '<p class="ai-goal">We\u2019re building to lead the industry in AI usage, because we\u2019re tired of platforms that nickel-and-dime you.</p></aside></div>';
    const th = $("[data-ai-thread]", root);
    if (th) th.scrollTop = th.scrollHeight;
  }

  function askAI(i) {
    if (state.ai.busy) return;
    const p = aiPrompts()[i];
    state.ai.busy = true;
    state.ai.thread = [{ who: "alex", text: p.q }];
    renderAI();
    const th = $("[data-ai-thread]");
    const bubble = document.createElement("div");
    bubble.className = "chat-msg chat-msg--agent";
    th.appendChild(bubble);
    const words = p.a.split(" ");
    let n = 0;
    const timer = setInterval(() => {
      n++;
      bubble.textContent = words.slice(0, n).join(" ");
      if (n >= words.length) {
        clearInterval(timer);
        state.ai.thread.push({ who: "agent", text: p.a, flight: p.flight, pl: p.pl, inv: p.inv, ig: p.ig });
        const extra = aiExtra(p);
        if (extra) {
          th.insertAdjacentHTML("beforeend", extra);
          th.scrollTop = 0;
        }
        state.ai.busy = false;
        state.ai.pct = Math.min(95, state.ai.pct + 1);
        $$("[data-ai-fill]").forEach((el) => { el.style.width = state.ai.pct + "%"; });
        const pct = $("[data-ai-pct]");
        if (pct) pct.textContent = state.ai.pct + "%";
        $$("[data-ai-tile-fill]").forEach((el) => { el.style.width = state.ai.pct + "%"; });
        $$("[data-ai-tile-pct]").forEach((el) => { el.textContent = state.ai.pct + "%"; });
        $$(".ai-chip").forEach((b) => { b.disabled = false; });
      }
    }, 28);
  }

  /* ---------- modules + navigation ---------- */
  const MODS = {
    inbox: { render: renderInbox }, pipeline: { render: renderPipeline },
    concierge: { render: renderConcierge }, loyalty: { render: renderLoyalty }, ai: { render: renderAI }
  };

  function showModule(id) {
    state.module = id;
    $$(".demo-module").forEach((m) => { m.hidden = m.getAttribute("data-module") !== id; });
    $$("[data-rail]").forEach((b) => {
      const on = b.getAttribute("data-rail") === id;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-selected", on ? "true" : "false");
    });
    const cap = $("[data-caption]");
    if (cap) cap.textContent = CAPTIONS[id] || "";
    if (MODS[id]) {
      if (id === "pipeline") shownClosed = null;
      MODS[id].render();
    }
    syncDim();
  }

  function openFocus(id) {
    $("#demoSpread").hidden = true;
    $("#demoFocus").hidden = false;
    stage.setAttribute("data-view", "focus");
    showModule(id);
    if (stage.getBoundingClientRect().top < 0) stage.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function closeFocus() {
    clearCon();
    $("#demoFocus").hidden = true;
    $("#demoSpread").hidden = false;
    stage.setAttribute("data-view", "spread");
  }

  function onCityChange() {
    renderCity();
    state.con.dest = null;
    resetHuman();
    state.con.booked = false;
    state.mail.synced = false;
    state.mail.sel = null;
    if (MODS[state.module] && stage.getAttribute("data-view") === "focus") showModule(state.module);
  }

  /* Spend the chosen DIM at booking, then grant the booking reward */
  function spendDim() {
    const use = dimUse();
    const off = dimValue(use);
    if (use > 0) {
      addDim(-use);
      toast("\u2212" + num(use) + " DIM \u00b7 " + usd2(off) + " off your flight");
    }
    state.con.dimUse = 0;
  }

  /* ---------- events ---------- */
  const ACTIONS = {
    "mail-provider": (t) => { state.mail.provider = t.getAttribute("data-p"); renderInbox(); },
    "mail-open": (t) => openMail(t.getAttribute("data-id")),
    "mail-back": () => { state.mail.sel = null; renderInbox(); },
    "pipe-new": () => openOutreach(),
    "pipe-move": (t) => {
      const card = state.pipe.filter((p) => String(p.id) === t.getAttribute("data-id"))[0];
      if (card) movePipe(card.id, card.col + 1);
    },
    "con-mode": (t) => { state.con.mode = t.getAttribute("data-mode"); renderConcierge(); },
    "con-dest": (t) => { state.con.dest = t.getAttribute("data-dest"); resetHuman(); state.con.booked = false; renderConcierge(); },
    "con-flight": (t) => { state.con.flight = +t.getAttribute("data-i"); renderSelf(); },
    "con-hotel": (t) => { state.con.hotel = +t.getAttribute("data-i"); renderSelf(); },
    "con-dim": (t) => {
      state.con.dimUse = +t.value;
      if (state.con.mode === "self") renderSelf(); else renderHuman();
    },
    "con-book": () => { spendDim(); state.con.booked = true; renderSelf(); },
    "con-reset": () => { state.con.booked = false; state.con.dimUse = 0; renderSelf(); },
    "con-review": () => { state.con.humanView = "review"; renderHuman(); },
    "con-chat": () => { state.con.humanView = "chat"; renderHuman(); },
    "con-accept": () => {
      const p = tripPlan();
      state.con.final = { k: p.k, total: p.total, off: p.off };
      spendDim();
      state.con.humanBooked = true;
      state.con.humanView = "chat";
      state.con.finalDone = false;
      renderHuman();
    },
    "con-replay": () => { resetHuman(); renderConcierge(); },
    "clock": () => toggleClock(),
    "redeem": (t) => {
      const perk = PERKS.filter((p) => p.id === t.getAttribute("data-perk"))[0];
      if (!perk || state.redeemed[perk.id] || state.dim < perk.cost) return;
      state.redeemed[perk.id] = true;
      addDim(-perk.cost);
      if (perk.id === "ai") {
        state.ai.pct = 44;
        $$("[data-ai-tile-fill]").forEach((el) => { el.style.width = "44%"; });
        $$("[data-ai-tile-pct]").forEach((el) => { el.textContent = "44%"; });
      }
      toast("Redeemed \u00b7 " + perk.name);
      renderLoyalty();
    },
    "perk-book": () => {
      showModule("concierge");
      if (stage.getBoundingClientRect().top < 0) stage.scrollIntoView({ behavior: "smooth", block: "start" });
    },
    "ai-ask": (t) => askAI(+t.getAttribute("data-i")),
    "ai-copy": (t) => {
      const body = t.closest(".ai-draft__item").querySelector(".ai-draft__body");
      const text = body.textContent;
      const done = () => { t.textContent = "Copied"; setTimeout(() => { t.textContent = "Copy"; }, 1800); };
      const fallback = () => {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.cssText = "position:fixed;opacity:0";
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand("copy"); } catch (err) { /* ignore */ }
        ta.remove();
        done();
      };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback);
      else fallback();
    },
    "ai-inbox": () => showModule("inbox"),
    "ai-choice": (t) => {
      if (t.classList.contains("is-done")) return;
      t.classList.add("is-done");
      const em = t.querySelector("em");
      if (em) em.textContent = "Queued";
      toast("Queued \u00b7 " + t.querySelector("span").textContent);
    },
    "ai-book": (t) => {
      state.con.dest = t.getAttribute("data-dest");
      state.con.mode = "self";
      state.con.flight = 0;
      state.con.booked = false;
      showModule("concierge");
    }
  };

  const panel = $("#demoPanel");
  panel.addEventListener("click", (e) => {
    const t = e.target.closest("[data-act]");
    if (!t || t.tagName === "INPUT" || t.tagName === "SELECT") return;
    const fn = ACTIONS[t.getAttribute("data-act")];
    if (fn) fn(t, e);
  });
  panel.addEventListener("change", (e) => {
    const t = e.target.closest("[data-act]");
    if (t && (t.tagName === "INPUT" || t.tagName === "SELECT") && ACTIONS[t.getAttribute("data-act")]) ACTIONS[t.getAttribute("data-act")](t, e);
  });

  /* pipeline drag and drop (buttons cover touch) */
  let dragId = null;
  panel.addEventListener("dragstart", (e) => {
    const c = e.target.closest(".pipe-card");
    if (!c) return;
    dragId = c.getAttribute("data-id");
    c.classList.add("is-drag");
    if (e.dataTransfer) { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", dragId); }
  });
  panel.addEventListener("dragend", () => { $$(".pipe-card.is-drag").forEach((c) => c.classList.remove("is-drag")); $$(".pipe-col.is-over").forEach((c) => c.classList.remove("is-over")); });
  panel.addEventListener("dragover", (e) => {
    const col = e.target.closest(".pipe-col");
    if (!col) return;
    e.preventDefault();
    $$(".pipe-col.is-over").forEach((c) => { if (c !== col) c.classList.remove("is-over"); });
    col.classList.add("is-over");
  });
  panel.addEventListener("drop", (e) => {
    const col = e.target.closest(".pipe-col");
    if (!col || dragId === null) return;
    e.preventDefault();
    movePipe(dragId, +col.getAttribute("data-col"));
    dragId = null;
  });

  $$("[data-city-chip]").forEach((b) => b.addEventListener("click", () => {
    state.city = b.getAttribute("data-city-chip");
    onCityChange();
  }));
  $$("[data-open]").forEach((t) => t.addEventListener("click", () => openFocus(t.getAttribute("data-open"))));
  $$("[data-rail]").forEach((b) => b.addEventListener("click", () => showModule(b.getAttribute("data-rail"))));
  $("#demoBack").addEventListener("click", closeFocus);
  window.demoOpen = openFocus;
  stage.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && stage.getAttribute("data-view") === "focus") closeFocus();
  });

  renderCity();
  showModule("city");
  $("#demoFocus").hidden = true;
  setInterval(tickTime, 30000);
})();
