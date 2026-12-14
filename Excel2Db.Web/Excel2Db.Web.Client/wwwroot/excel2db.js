window.excel2db = {
    getLanguage: () => localStorage.getItem("excel2db-lang") || "en",
    setLanguage: language => {
        const value = language === "ar" ? "ar" : "en";
        document.documentElement.lang = value;
        document.documentElement.dir = value === "ar" ? "rtl" : "ltr";
        try { localStorage.setItem("excel2db-lang", value); } catch { }
    },
    download: (name, content, type) => {
        const url = URL.createObjectURL(new Blob([content], { type }));
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = name;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
    downloadSqlite: async (name, sql) => {
        const SQL = await initSqlJs();
        const db = new SQL.Database();
        try {
            db.run("PRAGMA foreign_keys = ON;");
            db.run(sql);
            const bytes = db.export();
            const url = URL.createObjectURL(new Blob([bytes], { type: "application/vnd.sqlite3" }));
            const anchor = document.createElement("a");
            anchor.href = url;
            anchor.download = name;
            document.body.appendChild(anchor);
            anchor.click();
            anchor.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        } finally {
            db.close();
        }
    }
};

// Highlights the sidebar link of the section in view, and tells the step bar when Export is reached.
window.excel2dbSpy = (() => {
    let observer = null, watched = "";
    const visible = new Map();
    function update() {
        let best = null;
        for (const [id, ratio] of visible) if (ratio > 0 && (!best || ratio > visible.get(best))) best = id;
        if (!best) return;
        document.querySelectorAll("[data-spy]").forEach(a => {
            const on = a.dataset.spy === best;
            a.classList.toggle("active", on);
            if (on) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current");
        });
        const steps = document.querySelector(".steps");
        if (steps) steps.dataset.at = best === "export" ? "export" : "review";
    }
    return {
        watch: () => {
            const sections = [...document.querySelectorAll("[data-section]")];
            const key = sections.map(s => s.id).join("|");
            if (key === watched) return;
            watched = key;
            observer?.disconnect();
            visible.clear();
            if (!sections.length) return;
            observer = new IntersectionObserver(entries => {
                for (const e of entries) visible.set(e.target.id, e.isIntersecting ? e.intersectionRatio : 0);
                update();
            }, { rootMargin: "-20% 0px -55% 0px", threshold: [0, 0.1, 0.25, 0.5, 0.75, 1] });
            sections.forEach(s => observer.observe(s));
        }
    };
})();
