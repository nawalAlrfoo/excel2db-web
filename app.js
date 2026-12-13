// excel2db web: runs the real Python library in the browser with Pyodide.
(() => {
  // The website uses a released version of the excel2db library, straight from its GitHub repository.
  // To move to a new library version: tag it in the library repo (git tag v0.3.0), then change this line.
  const LIB_VERSION = "v0.2.0";
  // ?lib=<url of a src/excel2db/ folder> tries another copy, for example a local one while developing
  const LIB_URL = new URLSearchParams(location.search).get("lib")
    || `https://cdn.jsdelivr.net/gh/nawalAlrfoo/excel2db@${LIB_VERSION}/src/excel2db/`;
  const BADGE_COLORS = ["#F3D86E", "#F5B8D8", "#A7B46C", "#B8C9EE", "#EDE6D6", "#F2C9A0"];
  const SQL_EXT = { mysql: "mysql", mariadb: "mariadb", postgresql: "postgres", mssql: "sqlserver", oracle: "oracle", sqlite: "sqlite" };

  const T = {
    en: {
      general: "General", tools: "Tools", nav_overview: "Overview", nav_tables: "Tables", nav_relations: "Relationships",
      nav_diagram: "Diagram", nav_export: "Export", nav_docs: "Docs & commands", lang_switch: "العربية",
      privacy: "Your file stays in your browser. Nothing is uploaded.",
      step1: "Open a file", step2: "Review", step3: "Export",
      hello: "Turn your Excel file into a database",
      lead_empty: "Every sheet becomes a table. excel2db finds the Primary Key of each table and the relationships between them, then writes the SQL for you.",
      drop: "Drop an Excel or CSV file here", drop_sub: "or click to choose · .xlsx .xls .ods .csv", choose: "Choose a file", drop_here: "Drop the file to open it",
      try: "Or try an example",
      s_uni: "University", s_uni_d: "students, courses, enrollments", s_store: "Store", s_store_d: "products, orders, order items",
      s_lib: "Library", s_lib_d: "books, authors, members, loans", s_clinic: "Clinic", s_clinic_d: "doctors, patients, appointments",
      s_emp: "Employees", s_emp_d: "one CSV file, one table",
      how1: "Open", how1_d: "Each sheet becomes a table. Column names, empty rows and dates are cleaned.",
      how2: "Review", how2_d: "Check the Primary Keys and relationships found in your data, and change anything.",
      how3: "Export", how3_d: "Download SQL for MySQL, MariaDB, PostgreSQL, SQL Server, Oracle or SQLite.",
      private_t: "Private by design", private_d: "The library runs inside your browser with Python (Pyodide). Your file is read on your computer and never sent to a server.",
      read_docs: "Read the docs",
      new_file: "Open another file",
      lead_file: "{tables} table(s), {rels} relationship(s) and {rows} rows. Check them, change anything that looks wrong, then export.",
      stat_tables: "Tables", stat_rel: "Relationships", stat_rows: "Rows", stat_rows_sub: "ready to insert", stat_check: "Check",
      check_ok: "OK", check_ok_sub: "ready to export", check_bad_sub: "to fix before export",
      many_sub: "{n} many-to-many", tables_sub: "{n} with a Primary Key",
      tables: "Tables", details: "Table details", details_hint: "Edit a type or tick a Primary Key. Changes are checked at once.",
      diagram: "Diagram", diagram_hint: "Click a table to open it.", relations: "Relationships", export: "Export", database: "Database",
      col: "Column", type: "Type", pk: "Primary Key", fk: "Foreign Key", rows: "rows", cols: "columns", stats: "Values",
      unique_n: "{n} unique", missing_n: "{n} empty", preview: "First rows", no_pk: "no Primary Key", composite: "composite key",
      add_rel: "Add a relationship", add_from: "Column", add_to: "Points to", add: "Add", remove: "Remove",
      no_rels: "No relationships found. A column that ends in _id and matches another table's key is linked.",
      problems: "Fix these before exporting:", plan_ok: "Everything checks out. Ready to export.",
      dl_sql: "Download .sql", dl_db: "SQLite .db", dl_plan: "Plan .json", copy: "Copy", show_sql: "Show the SQL",
      undo: "Undo",
      t_removed: "Relationship removed", t_added: "Relationship added", t_copied: "SQL copied", t_saved: "{file} downloaded",
      t_pk: "Primary Key of {t} changed", t_type: "Type of {c} set to {v}",
      eng_loading: "Loading Python…", eng_pkgs: "Loading pandas…", eng_ready: "Ready", eng_err: "Could not load",
      reading: "Reading {file}…", need_pkg: "Loading support for {ext} files…",
      failed: "Could not read this file: {msg}", no_pkg: "Could not load support for {ext} files here. Save the file as .xlsx and try again.",
      py_failed: "The library could not load: {msg}. Check your internet connection and refresh with Ctrl+F5.",
      wait_engine: "Python is still loading. Your file opens as soon as it is ready.",
      made_by: "Made by Nawal Alrfoo", kind_mm: "many-to-many via {t}",
    },
    ar: {
      general: "عام", tools: "أدوات", nav_overview: "نظرة عامة", nav_tables: "الجداول", nav_relations: "العلاقات",
      nav_diagram: "المخطط", nav_export: "التصدير", nav_docs: "الشرح والأوامر", lang_switch: "English",
      privacy: "ملفك يبقى في متصفحك ولا يُرفع لأي مكان.",
      step1: "افتح ملفاً", step2: "راجع", step3: "صدّر",
      hello: "حوّل ملف Excel إلى قاعدة بيانات",
      lead_empty: "كل ورقة تصبح جدولاً. المكتبة تحدد Primary Key لكل جدول والعلاقات بين الجداول، ثم تكتب SQL جاهزاً.",
      drop: "اسحب ملف Excel أو CSV هنا", drop_sub: "أو اضغط لاختياره · ‎.xlsx .xls .ods .csv", choose: "اختر ملفاً", drop_here: "أفلت الملف لفتحه",
      try: "أو جرّب مثالاً جاهزاً",
      s_uni: "جامعة", s_uni_d: "طلاب، مواد، تسجيل", s_store: "متجر", s_store_d: "منتجات، طلبات، عناصر الطلب",
      s_lib: "مكتبة كتب", s_lib_d: "كتب، مؤلفون، أعضاء، إعارات", s_clinic: "عيادة", s_clinic_d: "أطباء، مراجعون، مواعيد",
      s_emp: "موظفون", s_emp_d: "ملف CSV واحد، جدول واحد",
      how1: "افتح", how1_d: "كل ورقة تصبح جدولاً، وتُنظَّف أسماء الأعمدة والصفوف الفارغة والتواريخ.",
      how2: "راجع", how2_d: "تحقق من Primary Key والعلاقات التي وُجدت في بياناتك، وعدّل ما تريد.",
      how3: "صدّر", how3_d: "نزّل SQL لـ MySQL أو MariaDB أو PostgreSQL أو SQL Server أو Oracle أو SQLite.",
      private_t: "خصوصيتك محفوظة", private_d: "المكتبة تعمل داخل متصفحك باستخدام Python ‏(Pyodide). ملفك يُقرأ على جهازك ولا يُرسل لأي سيرفر.",
      read_docs: "اقرأ الشرح",
      new_file: "افتح ملفاً آخر",
      lead_file: "عدد الجداول {tables}، والعلاقات {rels}، والصفوف {rows}. راجعها، وعدّل ما يحتاج تعديلاً، ثم صدّر.",
      stat_tables: "الجداول", stat_rel: "العلاقات", stat_rows: "الصفوف", stat_rows_sub: "جاهزة للإدخال", stat_check: "الفحص",
      check_ok: "سليم", check_ok_sub: "جاهز للتصدير", check_bad_sub: "تحتاج تصحيحاً قبل التصدير",
      many_sub: "{n} من نوع many-to-many", tables_sub: "{n} لها Primary Key",
      tables: "الجداول", details: "تفاصيل الجدول", details_hint: "عدّل النوع أو اختر Primary Key، والفحص يتم فوراً.",
      diagram: "المخطط", diagram_hint: "اضغط على جدول لفتحه.", relations: "العلاقات", export: "التصدير", database: "قاعدة البيانات",
      col: "العمود", type: "النوع", pk: "Primary Key", fk: "Foreign Key", rows: "صف", cols: "أعمدة", stats: "القيم",
      unique_n: "{n} مختلفة", missing_n: "{n} فارغة", preview: "أول الصفوف", no_pk: "بلا Primary Key", composite: "مفتاح مركّب",
      add_rel: "إضافة علاقة", add_from: "العمود", add_to: "يشير إلى", add: "أضف", remove: "حذف",
      no_rels: "لا توجد علاقات. العمود الذي ينتهي بـ _id ويطابق مفتاح جدول آخر يُربط تلقائياً.",
      problems: "صحّح هذه قبل التصدير:", plan_ok: "كل شيء سليم وجاهز للتصدير.",
      dl_sql: "تنزيل ‎.sql", dl_db: "قاعدة ‎.db", dl_plan: "الخطة ‎.json", copy: "نسخ", show_sql: "اعرض SQL",
      undo: "تراجع",
      t_removed: "حُذفت العلاقة", t_added: "أُضيفت العلاقة", t_copied: "تم نسخ SQL", t_saved: "تم تنزيل {file}",
      t_pk: "تغيّر Primary Key للجدول {t}", t_type: "صار نوع {c} هو {v}",
      eng_loading: "جارٍ تحميل Python…", eng_pkgs: "جارٍ تحميل pandas…", eng_ready: "جاهز", eng_err: "تعذّر التحميل",
      reading: "جارٍ قراءة {file}…", need_pkg: "جارٍ تحميل دعم ملفات {ext}…",
      failed: "تعذّرت قراءة الملف: {msg}", no_pkg: "تعذّر تحميل دعم ملفات {ext} هنا. احفظ الملف بصيغة xlsx وجرّب مرة ثانية.",
      py_failed: "تعذّر تحميل المكتبة: {msg}. تأكد من الإنترنت وحدّث الصفحة بـ Ctrl+F5.",
      wait_engine: "Python ما زال يُحمَّل. سيفتح ملفك فور جاهزيته.",
      made_by: "تصميم وتطوير نوال الرفوع", kind_mm: "many-to-many عبر {t}",
    },
  };

  const S = { lang: "en", plan: null, preview: null, profile: null, problems: [], selected: null, dialect: "mysql", file: "", sql: "", engine: "eng_loading", engineVars: {}, engineErr: false, busy: false };
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const t = (key, vars = {}) => (T[S.lang][key] ?? key).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "");
  const icon = (name, cls = "i") => `<svg class="${cls}"><use href="#i-${name}"/></svg>`;
  const clone = (o) => JSON.parse(JSON.stringify(o));

  // ---------- engine status ----------
  function engine(key, vars = {}, isErr = false) {
    S.engine = key; S.engineVars = vars; S.engineErr = isErr;
    const el = $("engine");
    $("engineText").textContent = t(key, vars);
    el.classList.toggle("ready", key === "eng_ready");
    el.classList.toggle("err", isErr);
    el.title = isErr ? t(key, vars) : "";
  }

  // ---------- toast with undo ----------
  let toastTimer, undoFn = null;
  function toast(text, undo = null) {
    undoFn = undo;
    $("toastText").textContent = text;
    $("toastUndo").hidden = !undo;
    $("toast").hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { $("toast").hidden = true; undoFn = null; }, undo ? 6000 : 2500);
  }
  $("toastUndo").addEventListener("click", () => { if (undoFn) undoFn(); $("toast").hidden = true; undoFn = null; });

  // ---------- language ----------
  function setLang(lang) {
    S.lang = lang;
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    document.querySelectorAll("[data-i18n]").forEach((el) => { el.textContent = t(el.dataset.i18n); });
    try { localStorage.setItem("excel2db-lang", lang); } catch (e) { /* storage may be blocked */ }
    engine(S.engine, S.engineVars, S.engineErr);
    render();
  }

  // ---------- python ----------
  let py = null, lib = null;
  const loadedExtras = new Set();
  const ready = (async () => {
    engine("eng_loading");
    if (typeof loadPyodide !== "function") throw new Error("Pyodide did not load");
    py = await loadPyodide();
    engine("eng_pkgs");
    await py.loadPackage(["pandas", "sqlite3", "micropip"]);
    // openpyxl is not built into Pyodide: micropip installs it from PyPI
    await py.pyimport("micropip").install("openpyxl");
    py.FS.mkdirTree("/lib/excel2db");
    // start from __init__.py and follow every "from .module import": no list of files to keep up to date
    const base = LIB_URL.endsWith("/") ? LIB_URL : LIB_URL + "/";
    const seen = new Set(), todo = ["__init__"];
    while (todo.length) {
      const mod = todo.pop();
      if (seen.has(mod)) continue;
      seen.add(mod);
      const res = await fetch(`${base}${mod}.py`);
      if (!res.ok) throw new Error(`could not load ${mod}.py from the excel2db library (${res.status})`);
      const text = await res.text();
      py.FS.writeFile(`/lib/excel2db/${mod}.py`, text);
      for (const m of text.matchAll(/^from \.(\w+) import/gm)) todo.push(m[1]);
    }
    py.FS.writeFile("/lib/bridge.py", await (await fetch("bridge.py")).text());
    py.runPython("import sys; sys.path.insert(0, '/lib')");
    lib = py.pyimport("bridge");
    engine("eng_ready");
    return py;
  })().catch((e) => {
    console.error(e);
    const msg = String(e.message || e).trim().split("\n").filter(Boolean).pop();
    engine("py_failed", { msg }, true);
    throw e;
  });
  const call = (fn, ...args) => lib[fn](...args);

  // ---------- opening files ----------
  async function openFile(name, getBytes) {
    if (S.busy) return;
    S.busy = true;
    $("drop").classList.add("busy");
    document.querySelectorAll("[data-sample]").forEach((b) => { b.disabled = true; });
    try {
      if (!lib) toast(t("wait_engine"));
      try { await ready; } catch (e) { return; }
      const bytes = await getBytes();
      const ext = (name.match(/\.[^.]+$/) || [".xlsx"])[0].toLowerCase();
      const extra = { ".xls": "xlrd", ".ods": "odfpy" }[ext];
      if (extra && !loadedExtras.has(extra)) {
        engine("need_pkg", { ext });
        try { await py.pyimport("micropip").install(extra); loadedExtras.add(extra); }
        catch (e) { console.error(e); engine("no_pkg", { ext }, true); return; }
      }
      engine("reading", { file: name });
      try {
        // keep the real file name: a CSV file's table is named after it
        const safe = name.replace(/[\\/:*?"<>|]/g, "_");
        py.FS.mkdirTree("/tmp/up");
        const path = "/tmp/up/" + safe;
        py.FS.writeFile(path, new Uint8Array(bytes));
        const data = JSON.parse(call("analyze", path));
        Object.assign(S, { plan: data.plan, preview: data.preview, profile: data.profile, file: name });
        S.selected = Object.keys(S.preview)[0] || null;
        engine("eng_ready");
        runCheck();
        $("top").scrollIntoView({ behavior: "smooth" });
      } catch (e) {
        console.error(e);
        engine("failed", { msg: String(e.message || e).trim().split("\n").filter(Boolean).pop() }, true);
      }
    } finally {
      S.busy = false;
      $("drop").classList.remove("busy");
      document.querySelectorAll("[data-sample]").forEach((b) => { b.disabled = false; });
    }
  }

  function runCheck() {
    if (!S.plan) return;
    S.problems = JSON.parse(call("check", JSON.stringify(S.plan)));
    S.sql = S.problems.length ? "" : call("sql", JSON.stringify(S.plan), S.dialect);
    render();
  }

  // change the plan, with an Undo in the toast
  function change(message, fn) {
    const before = clone(S.plan);
    fn();
    runCheck();
    toast(message, () => { S.plan = before; runCheck(); });
  }

  // ---------- rendering ----------
  function manyToMany() {
    const out = [];
    for (const [name, info] of Object.entries(S.plan.tables)) {
      const refs = S.plan.relationships.filter((r) => r.table === name && info.primary_key.includes(r.column)).map((r) => r.references.split(".")[0]);
      if (info.primary_key.length === 2 && refs.length === 2) out.push([refs[0], refs[1], name]);
    }
    return out;
  }

  function render() {
    const has = !!S.plan;
    $("welcome").hidden = has;
    $("workspace").hidden = !has;
    $("aside-empty").hidden = has;
    $("relations").hidden = !has;
    $("export").hidden = !has;
    document.querySelectorAll(".needs-file").forEach((a) => a.classList.toggle("off", !has));
    const ok = has && !S.problems.length;
    document.querySelectorAll("#steps li").forEach((li) => {
      const n = +li.dataset.step;
      const current = !has ? 1 : ok ? 3 : 2;
      li.classList.toggle("on", n === current);
      li.classList.toggle("done", n < current);
    });
    ["dlSql", "dlDb", "dlPlan", "copySql"].forEach((id) => { $(id).disabled = !ok; });
    if (!has) return;

    const names = Object.keys(S.plan.tables);
    const rels = S.plan.relationships;
    const mm = manyToMany();
    const rows = names.reduce((n, k) => n + (S.preview[k]?.count || 0), 0);
    const fmt = (n) => n.toLocaleString(S.lang === "ar" ? "ar" : "en");

    $("fileName").textContent = S.file;
    $("lead").textContent = t("lead_file", { tables: fmt(names.length), rels: fmt(rels.length), rows: fmt(rows) });
    $("sTables").textContent = fmt(names.length);
    $("sTablesSub").textContent = t("tables_sub", { n: fmt(names.filter((k) => S.plan.tables[k].primary_key.length).length) });
    $("sRel").textContent = fmt(rels.length);
    $("sRelSub").textContent = t("many_sub", { n: fmt(mm.length) });
    $("sRows").textContent = fmt(rows);
    $("sCheck").textContent = S.problems.length ? fmt(S.problems.length) : t("check_ok");
    $("sCheckSub").textContent = S.problems.length ? t("check_bad_sub") : t("check_ok_sub");
    $("checkCard").classList.toggle("bad", S.problems.length > 0);
    $("relCount").textContent = fmt(rels.length);

    renderTables(names);
    renderDetails();
    renderRelations(rels, mm);
    renderProblems();
    renderDiagram(names);
    $("sqlBox").textContent = S.sql;
  }

  function renderTables(names) {
    $("tlist").innerHTML = names.map((name, i) => {
      const info = S.plan.tables[name];
      const pk = info.primary_key.length ? `${t("pk")}: ${esc(info.primary_key.join(", "))}` : t("no_pk");
      return `<li><button type="button" class="${name === S.selected ? "on" : ""}" data-table="${esc(name)}" aria-pressed="${name === S.selected}">
        <span class="tbadge" style="background:${BADGE_COLORS[i % BADGE_COLORS.length]}">${esc(name.slice(0, 2).toUpperCase())}</span>
        <span><span class="tname">${esc(name)}</span><br><span class="tmeta ${info.primary_key.length ? "" : "warn"}">${pk}</span></span>
        <span class="tcount">${S.preview[name].count}</span></button></li>`;
    }).join("");
  }

  function renderDetails() {
    const name = S.selected;
    if (!name || !S.plan.tables[name]) { $("details").innerHTML = ""; return; }
    const info = S.plan.tables[name];
    const prev = S.preview[name];
    const fkOf = (col) => S.plan.relationships.find((r) => r.table === name && r.column === col);
    const kind = info.primary_key.length > 1 ? `<span class="tag">${t("composite")}</span>` : "";
    const cols = Object.entries(info.columns).map(([col, type]) => {
      const fk = fkOf(col);
      const pr = S.profile?.[name]?.columns?.[col];
      const stat = pr ? `${t("unique_n", { n: pr.unique })}${pr.missing ? " · " + t("missing_n", { n: pr.missing }) : ""}` : "";
      return `<tr><td>${esc(col)}</td>
        <td><input type="text" value="${esc(type)}" data-type-col="${esc(col)}" aria-label="${t("type")} ${esc(col)}" spellcheck="false"></td>
        <td><input type="checkbox" ${info.primary_key.includes(col) ? "checked" : ""} data-pk-col="${esc(col)}" aria-label="${t("pk")} ${esc(col)}"></td>
        <td>${fk ? `<span class="fk" dir="ltr">→ ${esc(fk.references)}</span>` : ""}</td>
        <td class="stat">${esc(stat)}</td></tr>`;
    }).join("");
    const head = prev.columns.map((c) => `<th>${esc(c)}</th>`).join("");
    const body = prev.rows.map((r) => `<tr>${r.map((v) => `<td>${esc(v)}</td>`).join("")}</tr>`).join("");
    $("details").innerHTML = `
      <div class="dhead"><b>${esc(name)}</b><span>${kind} <span class="tag">${prev.count} ${t("rows")}</span> <span class="tag">${prev.columns.length} ${t("cols")}</span></span></div>
      <table class="cols"><tr><th>${t("col")}</th><th>${t("type")}</th><th>${t("pk")}</th><th>${t("fk")}</th><th>${t("stats")}</th></tr>${cols}</table>
      <p class="prev-title">${t("preview")}</p>
      <div class="prev"><table><tr>${head}</tr>${body}</table></div>`;
  }

  function renderRelations(rels, mm) {
    if (!rels.length) {
      $("rlist").innerHTML = `<li class="empty">${t("no_rels")}</li>`;
    } else {
      const items = rels.map((r, i) => `<li class="rel">
          <span class="dot">${icon("link")}</span>
          <div><div class="what">${esc(r.table)}.${esc(r.column)}<br><span class="arrow">→</span> ${esc(r.references)}</div>
            <select data-kind="${i}" aria-label="kind">
              ${["one-to-many", "one-to-one"].map((k) => `<option ${k === r.kind ? "selected" : ""}>${k}</option>`).join("")}
            </select></div>
          <button type="button" class="x" data-remove="${i}" title="${t("remove")}" aria-label="${t("remove")}">${icon("x")}</button></li>`);
      const extra = mm.map(([a, b, via]) => `<li class="rel mm"><span class="dot">${icon("diagram")}</span>
          <div class="what">${esc(a)} ↔ ${esc(b)}<br><span style="font-family:var(--font)">${esc(t("kind_mm", { t: via }))}</span></div><span></span></li>`);
      $("rlist").innerHTML = items.concat(extra).join("");
    }
    const cols = [], keys = [];
    for (const [name, info] of Object.entries(S.plan.tables)) {
      Object.keys(info.columns).forEach((c) => cols.push(`${name}.${c}`));
      if (info.primary_key.length === 1) keys.push(`${name}.${info.primary_key[0]}`);
    }
    $("addFrom").innerHTML = cols.map((c) => `<option>${esc(c)}</option>`).join("");
    $("addTo").innerHTML = keys.map((c) => `<option>${esc(c)}</option>`).join("");
  }

  function renderProblems() {
    const box = $("problems");
    box.className = "problems " + (S.problems.length ? "bad" : "ok");
    box.innerHTML = S.problems.length
      ? `${icon("alert")}<div><b>${t("problems")}</b><ul>${S.problems.map((p) => {
          const table = p.split(/[:.\s]/)[0];
          return `<li dir="ltr"><button type="button" data-goto="${esc(table)}">${esc(p)}</button></li>`;
        }).join("")}</ul></div>`
      : `${icon("check")}<b>${t("plan_ok")}</b>`;
  }

  // ---------- diagram ----------
  function renderDiagram(names) {
    const W = 210, ROW = 22, HEAD = 34, GAP_X = 70, GAP_Y = 40, PAD = 10;
    const avail = Math.max(320, $("diagramBox").clientWidth - 36);
    const perRow = Math.max(1, Math.min(names.length, Math.floor((avail + GAP_X) / (W + GAP_X))));
    const boxes = {};
    let y = PAD, maxW = 0;
    for (let i = 0; i < names.length; i += perRow) {
      const line = names.slice(i, i + perRow);
      let rowH = 0;
      line.forEach((name, j) => {
        const cols = Object.keys(S.plan.tables[name].columns);
        const h = HEAD + cols.length * ROW + 8;
        boxes[name] = { x: PAD + j * (W + GAP_X), y, h, cols, idx: names.indexOf(name) };
        rowH = Math.max(rowH, h);
        maxW = Math.max(maxW, PAD + (j + 1) * (W + GAP_X) - GAP_X + PAD);
      });
      y += rowH + GAP_Y;
    }
    const H = y - GAP_Y + PAD;
    const colY = (b, col) => b.y + HEAD + b.cols.indexOf(col) * ROW + ROW / 2 + 2;
    let links = "";
    S.plan.relationships.forEach((r) => {
      const a = boxes[r.table], [rt, rc] = r.references.split(".");
      const b = boxes[rt];
      if (!a || !b) return;
      const y1 = colY(a, r.column), y2 = colY(b, rc);
      const hot = r.table === S.selected || rt === S.selected ? "hot" : "";
      let d, ex;
      if (a.x === b.x) {
        const x = a.x + W;
        d = `M${x},${y1} C${x + 60},${y1} ${x + 60},${y2} ${x},${y2}`; ex = x;
      } else {
        const right = a.x < b.x;
        const x1 = right ? a.x + W : a.x, x2 = right ? b.x : b.x + W;
        const c = Math.max(40, Math.abs(x2 - x1) / 2) * (right ? 1 : -1);
        d = `M${x1},${y1} C${x1 + c},${y1} ${x2 - c},${y2} ${x2},${y2}`; ex = x2;
      }
      links += `<path class="link ${hot}" d="${d}" fill="none" stroke="#161616" stroke-width="1.6"/><circle cx="${ex}" cy="${y2}" r="4" fill="#161616"/>`;
    });
    let tables = "";
    for (const [name, b] of Object.entries(boxes)) {
      const info = S.plan.tables[name];
      const fks = new Set(S.plan.relationships.filter((r) => r.table === name).map((r) => r.column));
      const color = BADGE_COLORS[b.idx % BADGE_COLORS.length];
      tables += `<g class="tbl ${name === S.selected ? "on" : ""}" data-table="${esc(name)}" tabindex="0" role="button" aria-label="${esc(name)}">
        <rect class="body" x="${b.x}" y="${b.y}" width="${W}" height="${b.h}" rx="14" fill="#FBF8F0" stroke="#d9d0bc" stroke-width="1.2"/>
        <path d="M${b.x},${b.y + 14} a14,14 0 0 1 14,-14 h${W - 28} a14,14 0 0 1 14,14 v${HEAD - 14} h-${W} z" fill="${color}"/>
        <text x="${b.x + 12}" y="${b.y + 22}" font-family="JetBrains Mono, Tajawal, monospace" font-size="13" font-weight="600" fill="#161616">${esc(name)}</text>`;
      b.cols.forEach((col, i) => {
        const yy = b.y + HEAD + i * ROW + 16;
        const mark = info.primary_key.includes(col) ? "PK" : fks.has(col) ? "FK" : "";
        tables += `<text x="${b.x + 12}" y="${yy}" font-family="JetBrains Mono, Tajawal, monospace" font-size="11.5" fill="#161616">${esc(col.length > 20 ? col.slice(0, 19) + "…" : col)}</text>`;
        if (mark) tables += `<text x="${b.x + W - 12}" y="${yy}" text-anchor="end" font-family="DM Sans, sans-serif" font-size="10" font-weight="700" fill="${mark === "PK" ? "#B8407D" : "#4d5a1f"}">${mark}</text>`;
      });
      tables += `</g>`;
    }
    const box = $("diagramBox");
    box.classList.toggle("focus", !!S.selected && S.plan.relationships.some((r) => r.table === S.selected || r.references.startsWith(S.selected + ".")));
    box.innerHTML = `<svg width="${maxW}" height="${H}" viewBox="0 0 ${maxW} ${H}" role="img" aria-label="Diagram of tables and relationships">${links}${tables}</svg>`;
  }

  function select(name, scroll = false) {
    S.selected = name;
    render();
    if (scroll) $("tables").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // ---------- downloads ----------
  function download(name, data, type) {
    const url = URL.createObjectURL(new Blob([data], { type }));
    const a = Object.assign(document.createElement("a"), { href: url, download: name });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(t("t_saved", { file: name }));
  }
  const base = () => (S.file || "excel2db").replace(/\.[^.]+$/, "").replace(/\s+/g, "_");

  // ---------- events ----------
  const pick = (file) => openFile(file.name, () => file.arrayBuffer());
  $("file").addEventListener("change", (e) => { const f = e.target.files[0]; if (f) pick(f); e.target.value = ""; });
  $("drop").addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); $("file").click(); } });
  $("newFile").addEventListener("click", () => $("file").click());

  // drop anywhere on the page
  let dragDepth = 0;
  window.addEventListener("dragenter", (e) => { if ([...e.dataTransfer.types].includes("Files")) { dragDepth++; $("dragCover").hidden = false; } });
  window.addEventListener("dragleave", () => { dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) $("dragCover").hidden = true; });
  window.addEventListener("dragover", (e) => e.preventDefault());
  window.addEventListener("drop", (e) => {
    e.preventDefault(); dragDepth = 0; $("dragCover").hidden = true;
    const f = e.dataTransfer.files[0];
    if (f) pick(f);
  });

  document.querySelectorAll("[data-sample]").forEach((b) => b.addEventListener("click", () => {
    const name = b.dataset.sample;
    openFile(name, async () => (await fetch(`samples/${name}`)).arrayBuffer());
  }));

  $("tlist").addEventListener("click", (e) => { const b = e.target.closest("[data-table]"); if (b) select(b.dataset.table); });
  $("diagramBox").addEventListener("click", (e) => { const g = e.target.closest("[data-table]"); if (g) select(g.dataset.table, true); });
  $("diagramBox").addEventListener("keydown", (e) => { const g = e.target.closest("[data-table]"); if (g && e.key === "Enter") select(g.dataset.table, true); });
  $("problems").addEventListener("click", (e) => { const b = e.target.closest("[data-goto]"); if (b && S.plan.tables[b.dataset.goto]) select(b.dataset.goto, true); });

  $("details").addEventListener("change", (e) => {
    const name = S.selected;
    if (e.target.dataset.typeCol) {
      const col = e.target.dataset.typeCol, value = e.target.value.trim() || "VARCHAR(255)";
      change(t("t_type", { c: col, v: value }), () => { S.plan.tables[name].columns[col] = value; });
    } else if (e.target.dataset.pkCol) {
      const col = e.target.dataset.pkCol, on = e.target.checked;
      change(t("t_pk", { t: name }), () => {
        const info = S.plan.tables[name];
        info.primary_key = on ? Object.keys(info.columns).filter((c) => c === col || info.primary_key.includes(c))
                              : info.primary_key.filter((c) => c !== col);
      });
    }
  });
  $("rlist").addEventListener("change", (e) => {
    if (e.target.dataset.kind) { S.plan.relationships[+e.target.dataset.kind].kind = e.target.value; runCheck(); }
  });
  $("rlist").addEventListener("click", (e) => {
    const b = e.target.closest("[data-remove]");
    if (b) change(t("t_removed"), () => { S.plan.relationships.splice(+b.dataset.remove, 1); });
  });
  $("addForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const [table, ...rest] = $("addFrom").value.split(".");
    const column = rest.join("."), references = $("addTo").value;
    if (!table || !references || references.startsWith(table + ".")) return;
    change(t("t_added"), () => {
      S.plan.relationships = S.plan.relationships.filter((r) => !(r.table === table && r.column === column));
      S.plan.relationships.push({ table, column, references, kind: $("addKind").value });
    });
    $("addBox").open = false;
  });
  $("dialects").addEventListener("click", (e) => {
    const b = e.target.closest("[data-dialect]");
    if (!b) return;
    S.dialect = b.dataset.dialect;
    document.querySelectorAll("[data-dialect]").forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-checked", x === b); });
    runCheck();
  });
  $("dlSql").addEventListener("click", () => download(`${base()}.${SQL_EXT[S.dialect]}.sql`, S.sql, "text/plain;charset=utf-8"));
  $("dlPlan").addEventListener("click", () => download(`${base()}.plan.json`, JSON.stringify(S.plan, null, 2), "application/json"));
  $("dlDb").addEventListener("click", () => {
    const path = call("sqlite", JSON.stringify(S.plan));
    download(`${base()}.db`, py.FS.readFile(path), "application/vnd.sqlite3");
  });
  $("copySql").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(S.sql); toast(t("t_copied")); } catch (e) { /* clipboard blocked */ }
  });
  $("langBtn").addEventListener("click", () => setLang(S.lang === "en" ? "ar" : "en"));

  // sidebar follows the section on screen
  const navLinks = [...document.querySelectorAll("#sideNav a")];
  const spy = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (!en.isIntersecting) return;
      const id = "#" + en.target.id;
      navLinks.forEach((a) => a.classList.toggle("active", a.getAttribute("href") === id));
    });
  }, { rootMargin: "-40% 0px -55% 0px" });
  // only the middle column scrolls past the band; the right column is always beside it
  ["top", "tables", "diagram"].forEach((id) => spy.observe($(id)));
  navLinks.forEach((a) => a.addEventListener("click", () => navLinks.forEach((x) => x.classList.toggle("active", x === a))));

  let resizeTimer;
  window.addEventListener("resize", () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { if (S.plan) renderDiagram(Object.keys(S.plan.tables)); }, 150); });

  let saved = "en";
  try { saved = localStorage.getItem("excel2db-lang") || "en"; } catch (e) { /* ignore */ }
  setLang(saved === "ar" ? "ar" : "en");
})();
