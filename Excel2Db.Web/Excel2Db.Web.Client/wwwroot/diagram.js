// excel2db diagrams: draws the schema in several styles and exports it as Mermaid, DBML, PlantUML, SVG or PNG.
// Called from Pages/Home.razor through JS interop. The plan comes from .NET (camelCase) or from the
// Python library (snake_case), so both spellings are read.
(() => {
  // muted header tones that sit on the beige surface; teal marks the selected table and its links
  const COLORS = ["#CFE5E2"];   // one header color for every table: the mint used across the page
  const INK = "#1E2627", PINK = "#0F5459", GREEN = "#7A5A12", PAPER = "#FAF8F4", LINE = "#D6CDBF";
  const MONO = "JetBrains Mono, Tajawal, monospace", SANS = "DM Sans, Tajawal, sans-serif";

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const cut = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

  // ---------- reading the plan ----------
  function model(plan) {
    const tables = plan.tables || plan.Tables || {};
    const names = Object.keys(tables);
    const info = {};
    for (const name of names) {
      const t = tables[name];
      const cols = t.columns || t.Columns || {};
      info[name] = { pk: t.primaryKey || t.primary_key || t.PrimaryKey || [], cols: Object.keys(cols), types: cols };
    }
    const rels = (plan.relationships || plan.Relationships || []).map((r) => {
      const ref = r.references || r.References || "";
      const dot = ref.indexOf(".");
      return { table: r.table || r.Table, column: r.column || r.Column, refTable: ref.slice(0, dot), refColumn: ref.slice(dot + 1), kind: r.kind || r.Kind || "one-to-many" };
    }).filter((r) => info[r.table] && info[r.refTable]);
    // a table whose key is exactly two Foreign Keys links two tables: many-to-many
    const junctions = {};
    for (const name of names) {
      const pk = info[name].pk;
      const out = rels.filter((r) => r.table === name && pk.includes(r.column));
      if (pk.length === 2 && out.length === 2) junctions[name] = [out[0].refTable, out[1].refTable];
    }
    return { names, info, rels, junctions };
  }

  function grid(names, w, gapX, perRow, heightOf, pad = 16, gapY = 46) {
    const pos = {};
    let y = pad, width = 0;
    for (let i = 0; i < names.length; i += perRow) {
      const row = names.slice(i, i + perRow);
      let h = 0;
      row.forEach((name, j) => {
        const bh = heightOf(name);
        pos[name] = { x: pad + j * (w + gapX), y, w, h: bh };
        h = Math.max(h, bh);
        width = Math.max(width, pad + (j + 1) * (w + gapX) - gapX + pad);
      });
      y += h + gapY;
    }
    return { pos, width, height: y - gapY + pad };
  }

  // parents on the left, the tables that point to them on the right: far fewer crossing lines than a grid
  function layered(m, names, w, gapX, heightOf, pad = 16, gapY = 46) {
    const set = new Set(names), rank = {}, busy = new Set();
    const rankOf = (n) => {
      if (rank[n] != null) return rank[n];
      if (busy.has(n)) return 0;                          // a cycle: stop here
      busy.add(n);
      const parents = m.rels.filter((r) => r.table === n && r.refTable !== n && set.has(r.refTable)).map((r) => r.refTable);
      rank[n] = parents.length ? 1 + Math.max(...parents.map(rankOf)) : 0;
      busy.delete(n);
      return rank[n];
    };
    names.forEach(rankOf);
    const cols = [];
    names.forEach((n) => { (cols[rank[n]] = cols[rank[n]] || []).push(n); });
    if (cols.length < 2) return null;                     // nothing is linked: a grid reads better
    // order each column by where its parents sit
    const row = {};
    cols.forEach((col, c) => {
      if (c > 0) {
        const score = (n) => {
          const ps = m.rels.filter((r) => r.table === n && row[r.refTable] != null).map((r) => row[r.refTable]);
          return ps.length ? ps.reduce((a, b) => a + b, 0) / ps.length : 1e9;
        };
        col.sort((a, b) => score(a) - score(b));
      }
      col.forEach((n, i) => { row[n] = i; });
    });
    const pos = {};
    let height = 0;
    cols.forEach((col, c) => {
      let y = pad;
      col.forEach((n) => { const h = heightOf(n); pos[n] = { x: pad + c * (w + gapX), y, w, h }; y += h + gapY; });
      height = Math.max(height, y - gapY + pad);
    });
    return { pos, width: pad * 2 + cols.length * w + (cols.length - 1) * gapX, height };
  }

  // a small force layout: linked tables pull together, all tables push apart. Deterministic, so the same file
  // always gives the same picture. Starts from the layered order so related tables begin near each other.
  function forceLayout(m, names, k, boxW, boxH, pad) {
    const n = names.length, idx = Object.fromEntries(names.map((x, i) => [x, i]));
    const edges = [];
    for (const r of m.rels) if (idx[r.table] != null && idx[r.refTable] != null && r.table !== r.refTable) edges.push([idx[r.table], idx[r.refTable]]);
    for (const [j, [a, b]] of Object.entries(m.junctions)) if (idx[a] != null && idx[b] != null && a !== b) edges.push([idx[a], idx[b]]);
    const order = (layered(m, names, 1, 1, () => 1) || { pos: {} }).pos;
    const start = names.slice().sort((a, b) => ((order[a]?.x ?? 0) - (order[b]?.x ?? 0)) || ((order[a]?.y ?? 0) - (order[b]?.y ?? 0)));
    const R = Math.max(k, (n * k) / (2 * Math.PI));
    const x = new Array(n), y = new Array(n);
    start.forEach((name, i) => { const a = (2 * Math.PI * i) / n; x[idx[name]] = R * Math.cos(a); y[idx[name]] = R * Math.sin(a) * 0.7; });
    for (let it = 0, temp = k; it < 600; it++, temp *= 0.992) {
      const dx = new Array(n).fill(0), dy = new Array(n).fill(0);
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        const ex = x[i] - x[j], ey = y[i] - y[j], d = Math.hypot(ex / 1.5, ey) || 0.01;   // boxes are wide: count side gaps as smaller
        const f = (k * k) / d;
        dx[i] += (ex / d) * f; dy[i] += (ey / d) * f; dx[j] -= (ex / d) * f; dy[j] -= (ey / d) * f;
      }
      for (const [a, b] of edges) {
        const ex = x[a] - x[b], ey = y[a] - y[b], d = Math.hypot(ex, ey) || 0.01, f = (d * d) / k;
        dx[a] -= (ex / d) * f; dy[a] -= (ey / d) * f; dx[b] += (ex / d) * f; dy[b] += (ey / d) * f;
      }
      for (let i = 0; i < n; i++) {
        dx[i] -= x[i] * 0.02; dy[i] -= y[i] * 0.02;                                     // keep it compact
        const d = Math.hypot(dx[i], dy[i]) || 0.01, step = Math.min(d, temp);
        x[i] += (dx[i] / d) * step; y[i] += (dy[i] / d) * step;
      }
    }
    // screens are wide: turn a tall picture on its side
    if (Math.max(...y) - Math.min(...y) > Math.max(...x) - Math.min(...x)) for (let i = 0; i < n; i++) [x[i], y[i]] = [y[i] * 1.4, x[i] / 1.4];
    // pull apart any boxes that still overlap
    for (let pass = 0; pass < 60; pass++) {
      let moved = false;
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        const ox = boxW + 40 - Math.abs(x[i] - x[j]), oy = boxH + 50 - Math.abs(y[i] - y[j]);
        if (ox > 0 && oy > 0) {
          moved = true;
          if (ox < oy) { const s = (x[i] < x[j] ? -1 : 1) * ox / 2; x[i] += s; x[j] -= s; }
          else { const s = (y[i] < y[j] ? -1 : 1) * oy / 2; y[i] += s; y[j] -= s; }
        }
      }
      if (!moved) break;
    }
    const minX = Math.min(...x), minY = Math.min(...y);
    const pos = {};
    names.forEach((name, i) => { pos[name] = { x: x[i] - minX + pad, y: y[i] - minY + pad, w: boxW, h: boxH }; });
    return { pos, width: Math.max(...x) - minX + boxW + 2 * pad, height: Math.max(...y) - minY + boxH + 2 * pad };
  }

  const perRowFor = (avail, w, gap, n) => Math.max(1, Math.min(n, Math.floor((avail + gap) / (w + gap))));
  const svg = (w, h, body, label) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}"><rect width="100%" height="100%" fill="#F3EEE7"/>${body}</svg>`;

  // a curved link from the side of box a (row y1) to the side of box b (row y2)
  function link(a, y1, b, y2) {
    if (a.x === b.x) {
      const x = a.x + a.w;
      return { d: `M${x},${y1} C${x + 60},${y1} ${x + 60},${y2} ${x},${y2}`, x1: x, x2: x, dir1: 1, dir2: 1 };
    }
    const right = a.x < b.x;
    const x1 = right ? a.x + a.w : a.x, x2 = right ? b.x : b.x + b.w;
    const c = Math.max(40, Math.abs(x2 - x1) / 2) * (right ? 1 : -1);
    return { d: `M${x1},${y1} C${x1 + c},${y1} ${x2 - c},${y2} ${x2},${y2}`, x1, x2, dir1: right ? 1 : -1, dir2: right ? -1 : 1 };
  }

  // crow's foot end marks, drawn at (x, y) pointing outward along dir (1 = right, -1 = left)
  function oneMark(x, y, dir) {
    const a = x + dir * 8, b = x + dir * 13;
    return `<path d="M${a},${y - 7}V${y + 7}M${b},${y - 7}V${y + 7}" stroke="${INK}" stroke-width="1.6"/>`;
  }
  function manyMark(x, y, dir) {
    const tip = x + dir * 14;
    return `<path d="M${x},${y - 8}L${tip},${y}L${x},${y + 8}M${tip},${y}H${x}" fill="none" stroke="${INK}" stroke-width="1.6"/>` +
      `<circle cx="${x + dir * 20}" cy="${y}" r="4.5" fill="#fff" stroke="${INK}" stroke-width="1.5"/>`;
  }

  // ---------- style 1: tables (cards with PK / FK) ----------
  function drawTables(m, avail, selected, withTypes) {
    const W = withTypes ? 250 : 210, ROW = 22, HEAD = 34, GAP = withTypes ? 90 : 70;
    const hOf = (n) => HEAD + m.info[n].cols.length * ROW + 8;
    const L = layered(m, m.names, W, GAP, hOf) || grid(m.names, W, GAP, perRowFor(avail, W, GAP, m.names.length), hOf);
    const colY = (p, name, col) => p.y + HEAD + m.info[name].cols.indexOf(col) * ROW + ROW / 2 + 2;
    let links = "";
    for (const r of m.rels) {
      const a = L.pos[r.table], b = L.pos[r.refTable];
      const y1 = colY(a, r.table, r.column), y2 = colY(b, r.refTable, r.refColumn);
      const k = link(a, y1, b, y2);
      const hot = selected && (r.table === selected || r.refTable === selected);
      links += `<path class="link${hot ? " hot" : ""}" d="${k.d}" fill="none" stroke="${hot ? PINK : INK}" stroke-width="${hot ? 2.4 : 1.6}" opacity="${selected && !hot ? 0.18 : 0.85}"/>`;
      if (withTypes) {
        // crow's foot: many (or one) at the Foreign Key side, exactly one at the referenced key
        links += (r.kind === "one-to-one" ? oneMark(k.x1, y1, k.dir1) : manyMark(k.x1, y1, k.dir1)) + oneMark(k.x2, y2, k.dir2);
      } else {
        links += `<circle cx="${k.x2}" cy="${y2}" r="4" fill="${INK}"/>`;
      }
    }
    let boxes = "";
    m.names.forEach((name, i) => {
      const p = L.pos[name], t = m.info[name];
      const fks = new Set(m.rels.filter((r) => r.table === name).map((r) => r.column));
      const on = name === selected;
      boxes += `<g class="tbl" data-table="${esc(name)}" style="cursor:pointer">` +
        `<rect x="${p.x + 3}" y="${p.y + 3}" width="${W}" height="${p.h}" rx="8" fill="${on ? PINK : INK}"/>` +
        `<rect x="${p.x}" y="${p.y}" width="${W}" height="${p.h}" rx="8" fill="${PAPER}" stroke="${on ? PINK : INK}" stroke-width="${on ? 2.5 : 1.6}"/>` +
        `<path d="M${p.x + 0.8},${p.y + 8}a7.2,7.2 0 0 1 7.2,-7.2h${W - 16}a7.2,7.2 0 0 1 7.2,7.2v${HEAD - 8.8}h-${W - 1.6}z" fill="${COLORS[i % COLORS.length]}"/>` +
        `<line x1="${p.x}" y1="${p.y + HEAD}" x2="${p.x + W}" y2="${p.y + HEAD}" stroke="${INK}" stroke-width="1.2"/>` +
        `<text x="${p.x + 12}" y="${p.y + 22}" font-family="${MONO}" font-size="13" font-weight="700" fill="${INK}">${esc(cut(name, 24))}</text>`;
      t.cols.forEach((col, j) => {
        const y = p.y + HEAD + j * ROW + 16;
        const mark = t.pk.includes(col) ? "PK" : fks.has(col) ? "FK" : "";
        const under = t.pk.includes(col) ? ` text-decoration="underline"` : "";
        boxes += `<text x="${p.x + 12}" y="${y}" font-family="${MONO}" font-size="11.5" fill="${INK}"${under}>${esc(cut(col, withTypes ? 16 : 20))}</text>`;
        if (withTypes) boxes += `<text x="${p.x + W - 40}" y="${y}" text-anchor="end" font-family="${MONO}" font-size="10" fill="#5A5852">${esc(cut(String(t.types[col] || ""), 14))}</text>`;
        if (mark) boxes += `<text x="${p.x + W - 12}" y="${y}" text-anchor="end" font-family="${SANS}" font-size="10" font-weight="700" fill="${mark === "PK" ? PINK : GREEN}">${mark}</text>`;
      });
      boxes += `</g>`;
    });
    return svg(L.width, L.height, links + boxes, "Database diagram");
  }

  // ---------- style 3: Chen notation (entities, relationship diamonds, 1 / N / M) ----------
  function drawChen(m, avail, selected) {
    const entities = m.names.filter((n) => !m.junctions[n]);
    const W = 150, H = 48, GAP = 190;
    const L = entities.length > 1 ? forceLayout(m, entities, 230, W, H, 70) : grid(entities, W, GAP, 1, () => H, 70, 150);
    const center = (n) => ({ x: L.pos[n].x + W / 2, y: L.pos[n].y + H / 2 });
    let body = "";
    const label = (x, y, text) => `<text x="${x}" y="${y}" text-anchor="middle" font-family="${SANS}" font-size="13" font-weight="700" fill="${PINK}">${text}</text>`;
    const diamond = (x, y, text, hot) => {
      const w = Math.max(70, text.length * 7 + 30), h = 40;
      return `<path d="M${x},${y - h / 2}L${x + w / 2},${y}L${x},${y + h / 2}L${x - w / 2},${y}Z" fill="#D9E8E6" stroke="${hot ? PINK : INK}" stroke-width="${hot ? 2.2 : 1.3}"/>` +
        `<text x="${x}" y="${y + 4}" text-anchor="middle" font-family="${MONO}" font-size="10.5" fill="${INK}">${esc(cut(text, 18))}</text>`;
    };
    const edge = (a, b, hot) => `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${hot ? PINK : INK}" stroke-width="${hot ? 2.2 : 1.3}"/>`;
    const near = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t - 8 });
    // put each diamond on its line where it does not sit on another diamond or a table
    const placed = [];
    const boxes = entities.map((n) => L.pos[n]);
    const freeSpot = (a, b) => {
      let best = null, bestScore = Infinity;
      for (const t of [0.5, 0.4, 0.6, 0.32, 0.68, 0.25, 0.75]) {
        const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
        let score = Math.abs(t - 0.5);
        for (const q of placed) if (Math.abs(q.x - p.x) < 95 && Math.abs(q.y - p.y) < 44) score += 10;
        for (const r of boxes) if (p.x > r.x - 45 && p.x < r.x + r.w + 45 && p.y > r.y - 50 && p.y < r.y + r.h + 22) score += 10;
        if (score < bestScore) { bestScore = score; best = p; }
      }
      placed.push(best);
      return best;
    };

    // one relationship diamond per Foreign Key (junction tables become one M:N diamond)
    for (const r of m.rels) {
      if (m.junctions[r.table]) continue;
      const a = center(r.table), b = center(r.refTable);
      const mid = r.table === r.refTable ? { x: a.x + W, y: a.y - 60 } : freeSpot(a, b);
      const hot = selected && (r.table === selected || r.refTable === selected);
      body += edge(a, mid, hot) + edge(mid, b, hot);
      const many = r.kind === "one-to-one" ? "1" : "N";
      const p1 = near(a, mid, 0.55), p2 = near(b, mid, 0.55);
      body += label(p1.x, p1.y, many) + label(p2.x, p2.y, "1");
      body += diamond(mid.x, mid.y, r.column.replace(/_id$/i, "") || r.column, hot);
    }
    for (const [name, [left, right]] of Object.entries(m.junctions)) {
      const a = center(left), b = center(right);
      const mid = freeSpot(a, b);
      const hot = selected && [name, left, right].includes(selected);
      body += edge(a, mid, hot) + edge(mid, b, hot);
      const p1 = near(a, mid, 0.55), p2 = near(b, mid, 0.55);
      body += label(p1.x, p1.y, "M") + label(p2.x, p2.y, "N");
      body += `<g class="tbl" data-table="${esc(name)}" style="cursor:pointer">${diamond(mid.x, mid.y, name, hot)}</g>`;
    }
    // entities, with their Primary Key as an underlined attribute above
    entities.forEach((name, i) => {
      const p = L.pos[name], on = name === selected, t = m.info[name];
      const key = t.pk.join(", ");
      if (key) {
        const cx = p.x + 34, cy = p.y - 30;   // off-centre, so a line arriving from above does not cross it
        body += `<line x1="${cx}" y1="${cy + 13}" x2="${cx}" y2="${p.y}" stroke="${INK}" stroke-width="1"/>` +
          `<ellipse cx="${cx}" cy="${cy}" rx="${Math.max(34, key.length * 4 + 18)}" ry="13" fill="${PAPER}" stroke="${INK}" stroke-width="1"/>` +
          `<text x="${cx}" y="${cy + 4}" text-anchor="middle" font-family="${MONO}" font-size="10.5" text-decoration="underline" fill="${INK}">${esc(cut(key, 18))}</text>`;
      }
      body += `<g class="tbl" data-table="${esc(name)}" style="cursor:pointer">` +
        `<rect x="${p.x}" y="${p.y}" width="${W}" height="${H}" fill="${COLORS[i % COLORS.length]}" stroke="${on ? PINK : INK}" stroke-width="${on ? 2.6 : 1.4}"/>` +
        `<text x="${p.x + W / 2}" y="${p.y + H / 2 + 5}" text-anchor="middle" font-family="${MONO}" font-size="13" font-weight="700" fill="${INK}">${esc(cut(name, 16))}</text></g>`;
    });
    return svg(L.width, L.height + 20, body, "Chen diagram");
  }

  // ---------- style 4: overview graph (tables only, around a circle) ----------
  function drawGraph(m, avail, selected, counts) {
    const F = forceLayout(m, m.names, 150, 110, 110, 20);
    const size = 0, pos = {};
    for (const name of m.names) pos[name] = { x: F.pos[name].x + 55, y: F.pos[name].y + 55 };
    let body = `<defs><marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0,0L10,5L0,10z" fill="${INK}"/></marker>` +
      `<marker id="arrhot" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0,0L10,5L0,10z" fill="${PINK}"/></marker></defs>`;
    // big enough for the name (12px mono is about 7.3px a letter) and growing a little with the rows
    const rOf = (name) => Math.max(34 + Math.min(18, Math.sqrt(counts?.[name] || 1)), Math.min(name.length, 14) * 3.9 + 10);
    for (const r of m.rels) {
      const a = pos[r.table], b = pos[r.refTable];
      if (r.table === r.refTable) continue;
      const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
      const ra = rOf(r.table), rb = rOf(r.refTable) + 4;
      const hot = selected && (r.table === selected || r.refTable === selected);
      body += `<line x1="${a.x + (dx / len) * ra}" y1="${a.y + (dy / len) * ra}" x2="${b.x - (dx / len) * rb}" y2="${b.y - (dy / len) * rb}" stroke="${hot ? PINK : INK}" stroke-width="${hot ? 2.4 : 1.5}" opacity="${selected && !hot ? 0.2 : 0.9}" marker-end="url(#${hot ? "arrhot" : "arr"})"/>`;
      // the label sits halfway along the visible part of the line, with a halo so crossing lines do not hide it
      const len2 = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      if (len2 - ra - rb > 70) {
        const t = (ra + (len2 - ra - rb) / 2) / len2;
        const mx = a.x + (b.x - a.x) * t, my = a.y + (b.y - a.y) * t;
        body += `<text x="${mx}" y="${my - 5}" text-anchor="middle" font-family="${MONO}" font-size="10" fill="${hot ? PINK : "#56544E"}" stroke="#F3EEE7" stroke-width="4" paint-order="stroke" opacity="${selected && !hot ? 0.35 : 1}">${esc(cut(r.column, 18))}</text>`;
      }
    }
    m.names.forEach((name, i) => {
      const p = pos[name], r = rOf(name), on = name === selected;
      const ring = m.junctions[name] ? ` stroke-dasharray="5 4"` : "";
      body += `<g class="tbl" data-table="${esc(name)}" style="cursor:pointer"><circle cx="${p.x}" cy="${p.y}" r="${r}" fill="${COLORS[i % COLORS.length]}" stroke="${on ? PINK : INK}" stroke-width="${on ? 3 : 1.4}"${ring}/>` +
        `<text x="${p.x}" y="${p.y + 1}" text-anchor="middle" font-family="${MONO}" font-size="12" font-weight="700" fill="${INK}">${esc(cut(name, 14))}</text>` +
        (counts?.[name] != null ? `<text x="${p.x}" y="${p.y + 16}" text-anchor="middle" font-family="${SANS}" font-size="10.5" fill="#3E3B35">${counts[name]} rows</text>` : "") + `</g>`;
    });
    return svg(F.width, F.height, body, "Overview of tables");
  }

  // ---------- text formats ----------
  const word = (s) => /^[\p{L}_][\p{L}\p{N}_]*$/u.test(s) ? s : `"${String(s).replace(/"/g, "'")}"`;

  function toMermaid(m) {
    const ident = (s) => String(s).replace(/[^\p{L}\p{N}_]/gu, "_");
    const type = (s) => (String(s || "TEXT").match(/^[A-Za-z_]+\d*/) || ["TEXT"])[0];
    let out = "erDiagram\n";
    for (const name of m.names) {
      const t = m.info[name];
      const fks = new Set(m.rels.filter((r) => r.table === name).map((r) => r.column));
      out += `  ${ident(name)} {\n`;
      for (const col of t.cols) {
        const keys = [t.pk.includes(col) ? "PK" : "", fks.has(col) ? "FK" : ""].filter(Boolean).join(", ");
        const full = String(t.types[col] || "");
        const note = full && full !== type(full) ? ` "${full.replace(/"/g, "'")}"` : "";
        out += `    ${type(full)} ${ident(col)}${keys ? " " + keys : ""}${note}\n`;
      }
      out += "  }\n";
    }
    for (const r of m.rels) {
      const card = r.kind === "one-to-one" ? "||--o|" : "||--o{";
      out += `  ${ident(r.refTable)} ${card} ${ident(r.table)} : "${r.column}"\n`;
    }
    return out;
  }

  function toDbml(m) {
    let out = "";
    for (const name of m.names) {
      const t = m.info[name];
      out += `Table ${word(name)} {\n`;
      for (const col of t.cols) {
        const ty = String(t.types[col] || "text");
        const settings = t.pk.length === 1 && t.pk[0] === col ? " [pk]" : "";
        out += `  ${word(col)} ${/^[\w()]+$/.test(ty) ? ty : `"${ty}"`}${settings}\n`;
      }
      if (t.pk.length > 1) out += `\n  indexes {\n    (${t.pk.map(word).join(", ")}) [pk]\n  }\n`;
      out += "}\n\n";
    }
    for (const r of m.rels) {
      out += `Ref: ${word(r.table)}.${word(r.column)} ${r.kind === "one-to-one" ? "-" : ">"} ${word(r.refTable)}.${word(r.refColumn)}\n`;
    }
    return out;
  }

  function toPlantUml(m) {
    const alias = (s) => String(s).replace(/[^\p{L}\p{N}_]/gu, "_");
    let out = "@startuml\nhide circle\nskinparam linetype ortho\n\n";
    for (const name of m.names) {
      const t = m.info[name];
      const fks = new Set(m.rels.filter((r) => r.table === name).map((r) => r.column));
      out += `entity "${name}" as ${alias(name)} {\n`;
      for (const col of t.cols.filter((c) => t.pk.includes(c))) out += `  * ${col} : ${t.types[col] || ""} <<PK>>${fks.has(col) ? " <<FK>>" : ""}\n`;
      out += "  --\n";
      for (const col of t.cols.filter((c) => !t.pk.includes(c))) out += `  ${col} : ${t.types[col] || ""}${fks.has(col) ? " <<FK>>" : ""}\n`;
      out += "}\n\n";
    }
    for (const r of m.rels) out += `${alias(r.refTable)} ||--${r.kind === "one-to-one" ? "o|" : "o{"} ${alias(r.table)}\n`;
    return out + "@enduml\n";
  }

  // ---------- public API ----------
  const state = {};
  function draw(elementId, plan, style, selected, counts, dotnet) {
    const el = document.getElementById(elementId);
    if (!el || !plan) return;
    const m = model(plan);
    if (!m.names.length) { el.innerHTML = ""; return; }
    const avail = Math.max(320, el.clientWidth - 36);
    const markup = style === "crow" ? drawTables(m, avail, selected, true)
      : style === "chen" ? drawChen(m, avail, selected)
      : style === "graph" ? drawGraph(m, avail, selected, counts)
      : drawTables(m, avail, selected, false);
    el.innerHTML = markup;
    state[elementId] = { plan, style, selected, counts, dotnet };
    if (!el.dataset.wired) {
      el.dataset.wired = "1";
      el.addEventListener("click", (e) => {
        const g = e.target.closest("[data-table]");
        const s = state[elementId];
        if (g && s?.dotnet) s.dotnet.invokeMethodAsync("SelectFromDiagram", g.dataset.table);
      });
      let timer, lastWidth = el.clientWidth;
      window.addEventListener("resize", () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          const s = state[elementId];
          if (!s || el.clientWidth === lastWidth) return;          // only a new width changes the layout
          lastWidth = el.clientWidth;
          draw(elementId, s.plan, s.style, s.selected, s.counts, s.dotnet);
        }, 150);
      });
    }
  }

  function text(plan, format) {
    const m = model(plan);
    return format === "dbml" ? toDbml(m) : format === "plantuml" ? toPlantUml(m) : toMermaid(m);
  }

  function save(name, blob) {
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement("a"), { href: url, download: name });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function downloadSvg(elementId, name) {
    const svgEl = document.querySelector(`#${elementId} svg`);
    if (svgEl) save(name, new Blob([svgEl.outerHTML], { type: "image/svg+xml" }));
  }

  function downloadPng(elementId, name) {
    const svgEl = document.querySelector(`#${elementId} svg`);
    if (!svgEl) return Promise.resolve();
    const w = +svgEl.getAttribute("width"), h = +svgEl.getAttribute("height"), scale = 2;
    const img = new Image();
    const url = URL.createObjectURL(new Blob([svgEl.outerHTML], { type: "image/svg+xml" }));
    return new Promise((resolve, reject) => {
      img.onload = () => {
        const canvas = Object.assign(document.createElement("canvas"), { width: w * scale, height: h * scale });
        const ctx = canvas.getContext("2d");
        ctx.scale(scale, scale);
        ctx.drawImage(img, 0, 0);
        URL.revokeObjectURL(url);
        canvas.toBlob((b) => { if (b) save(name, b); resolve(); }, "image/png");
      };
      img.onerror = (e) => { URL.revokeObjectURL(url); reject(e); };
      img.src = url;
    });
  }

  window.excel2dbDiagram = { draw, text, downloadSvg, downloadPng, model };
})();
