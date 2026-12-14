// excel2db SQL viewer: tabs (Schema / Data / All), syntax colors, line numbers, copy and download.
// Blazor renders an empty element and calls excel2dbCode.render(id, options) whenever the SQL changes;
// everything inside that element belongs to this script.
(() => {
  const KEYWORDS = new Set(("CREATE TABLE INSERT INTO VALUES PRIMARY KEY FOREIGN REFERENCES ALTER ADD UNIQUE INDEX ON WHERE IS NOT NULL " +
    "DEFAULT CHARSET SET BEGIN COMMIT TRANSACTION PRAGMA WITH CHECK CONSTRAINT NOCHECK ALL DEFERRABLE INITIALLY DEFERRED " +
    "TRUE FALSE AND OR SELECT FROM UNION DUAL INTO CONSTRAINTS IMMEDIATE SESSION").split(" "));
  const TYPES = new Set(("INTEGER INT BIGINT SMALLINT BOOLEAN BIT REAL FLOAT DOUBLE DECIMAL NUMERIC NUMBER DATE DATETIME DATETIME2 " +
    "TIMESTAMP TEXT CLOB NCLOB VARCHAR NVARCHAR VARCHAR2 NVARCHAR2 CHAR NCHAR PRECISION").split(" "));
  const TOKEN = /(--.*$)|('(?:[^']|'')*'?)|(`[^`]*`?|"[^"]*"?|\[[^\]]*\]?)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_][A-Za-z0-9_]*)|([^\sA-Za-z0-9_'"`\[]+)|(\s+)/g;

  const esc = (s) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));

  function highlight(line) {
    let out = "";
    for (const m of line.matchAll(TOKEN)) {
      const [t, comment, str, ident, num, word] = m;
      if (comment) out += `<span class="c">${esc(t)}</span>`;
      else if (str) out += `<span class="s">${esc(t)}</span>`;
      else if (ident) out += `<span class="id">${esc(t)}</span>`;
      else if (num) out += `<span class="n">${t}</span>`;
      else if (word) {
        const up = word.toUpperCase();
        out += TYPES.has(up) ? `<span class="t">${esc(t)}</span>` : KEYWORDS.has(up) ? `<span class="k">${esc(t)}</span>` : esc(t);
      } else out += esc(t);
    }
    return out;
  }

  // CREATE TABLE and the Foreign Keys are the schema; INSERTs and the lines that wrap them are the data.
  function split(sql) {
    const schema = [], data = [];
    for (const block of sql.replace(/\r/g, "").split(/\n{2,}/)) {
      const b = block.replace(/\n+$/, "");
      if (!b) continue;
      (/^CREATE\b/i.test(b) || /^ALTER TABLE\b.*\bADD FOREIGN KEY\b/i.test(b) ? schema : data).push(b);
    }
    return { schema: schema.join("\n\n"), data: data.join("\n\n") };
  }

  const LIMIT = 200;
  const views = {};

  function render(id, options) {
    const el = document.getElementById(id);
    if (!el) return;
    const prev = views[id];
    const parts = split(options.sql || "");
    const v = views[id] = {
      options, parts,
      tab: prev?.tab || "all",
      full: prev && prev.options.sql === options.sql ? prev.full : false,
    };
    draw(el, v);
  }

  function text(v) {
    return v.tab === "schema" ? v.parts.schema : v.tab === "data" ? v.parts.data
      : [v.parts.schema, v.parts.data].filter(Boolean).join("\n\n");
  }

  function draw(el, v) {
    const L = v.options.labels;
    const all = text(v);
    const lines = all ? all.split("\n") : [];
    // the schema is always shown whole; the data part is cut after LIMIT lines until asked
    const schemaLines = v.tab === "data" || !v.parts.schema ? 0 : v.parts.schema.split("\n").length + (v.tab === "all" && v.parts.data ? 1 : 0);
    const cap = v.full ? lines.length : Math.min(lines.length, schemaLines + LIMIT);
    const shown = lines.slice(0, cap);
    const nums = shown.map((_, i) => i + 1).join("\n");
    const code = shown.map(highlight).join("\n");
    const tabs = [["schema", L.schema], ["data", L.data], ["all", L.all]]
      .map(([k, label]) => `<button type="button" role="tab" aria-selected="${v.tab === k}" data-tab="${k}" class="${v.tab === k ? "on" : ""}">${esc(label)}</button>`).join("");
    const more = cap < lines.length
      ? `<div class="code-more"><button type="button" class="btn" data-act="more">${esc(L.showAll.replace("{0}", lines.length.toLocaleString("en-US")))}</button></div>` : "";
    const empty = !lines.length ? `<p class="code-empty">${esc(v.tab === "data" ? L.noData : L.empty)}</p>` : "";
    el.innerHTML =
      `<div class="code-bar">
        <div class="code-tabs" role="tablist" aria-label="${esc(L.part)}">${tabs}</div>
        <span class="code-meta">${esc(v.options.dialectLabel)} · ${esc(L.lines.replace("{0}", lines.length.toLocaleString("en-US")))}</span>
        <span class="code-actions">
          <button type="button" class="btn small" data-act="copy">${esc(L.copy)}</button>
          <button type="button" class="btn small dark" data-act="download">${esc(L.download)}</button>
        </span>
      </div>
      ${empty || `<div class="code-body" tabindex="0" aria-label="${esc(L.code)}"><pre class="gutter" aria-hidden="true">${nums}</pre><pre class="code"><code>${code}</code></pre></div>`}
      ${more}
      <p class="code-note"></p>`;
    if (!el.dataset.wired) {
      el.dataset.wired = "1";
      el.addEventListener("click", (e) => onClick(el, e));
      el.addEventListener("keydown", (e) => {     // arrow keys move between the tabs
        const tab = e.target.closest("[role=tab]");
        if (!tab || !["ArrowLeft", "ArrowRight"].includes(e.key)) return;
        const list = [...el.querySelectorAll("[role=tab]")];
        const rtl = getComputedStyle(el).direction === "rtl";
        const step = (e.key === "ArrowRight") !== rtl ? 1 : -1;
        const next = list[(list.indexOf(tab) + step + list.length) % list.length];
        select(el, next.dataset.tab, true);
      });
    }
  }

  function select(el, tab, focus) {
    const v = views[el.id];
    v.tab = tab; v.full = false;
    draw(el, v);
    if (focus) el.querySelector(`[data-tab="${tab}"]`)?.focus();
  }

  async function onClick(el, e) {
    const v = views[el.id];
    const b = e.target.closest("button");
    if (!b || !v) return;
    const note = (msg, kind) => window.excel2db.toast ? window.excel2db.toast(msg, kind) : (el.querySelector(".code-note").textContent = msg);
    if (b.dataset.tab) select(el, b.dataset.tab, false);
    else if (b.dataset.act === "more") { v.full = true; draw(el, v); }
    else if (b.dataset.act === "copy") {
      try { await navigator.clipboard.writeText(text(v)); note(v.options.labels.copied); }
      catch { note(v.options.labels.copyBlocked, "info"); }
    } else if (b.dataset.act === "download") {
      const suffix = v.tab === "all" ? "" : "." + v.tab;
      window.excel2db.download(`${v.options.fileBase}${suffix}.${v.options.dialect}.sql`, text(v), "text/plain;charset=utf-8");
    }
  }

  window.excel2dbCode = { render, highlight, split };
})();
