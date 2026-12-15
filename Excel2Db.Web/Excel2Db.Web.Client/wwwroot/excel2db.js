window.excel2db = {
    isNarrow: () => matchMedia("(max-width: 820px)").matches,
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
    // small messages in the corner; they go away by themselves
    toast: (text, kind) => {
        let stack = document.getElementById("toasts");
        if (!stack) {
            stack = document.createElement("div");
            stack.id = "toasts";
            stack.className = "toasts";
            stack.setAttribute("role", "status");
            stack.setAttribute("aria-live", "polite");
            document.body.appendChild(stack);
        }
        const item = document.createElement("div");
        item.className = "toast " + (kind || "ok");
        item.textContent = text;
        stack.appendChild(item);
        while (stack.children.length > 3) stack.firstElementChild.remove();
        setTimeout(() => { item.classList.add("out"); setTimeout(() => item.remove(), 300); }, 3200);
    },
    // moves focus into a dialog; Escape presses its cancel button
    focus: id => {
        const el = document.getElementById(id);
        if (!el) return;
        el.focus();
        const onKey = e => {
            if (!document.getElementById(id)) { removeEventListener("keydown", onKey); return; }
            if (e.key === "Escape") { removeEventListener("keydown", onKey); document.getElementById(id).click(); }
        };
        addEventListener("keydown", onKey);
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

// Highlights the sidebar link of the section in view, and tells the page when Export is reached.
// The current section is the last one whose top has passed a line just under the (sticky) header.
window.excel2dbSpy = (() => {
    let wired = false, frame = 0, current = "";
    function headerHeight() {
        const side = document.querySelector(".side");
        return side && getComputedStyle(side).position === "sticky" && side.getBoundingClientRect().width > innerWidth * 0.8
            ? side.getBoundingClientRect().height : 0;
    }
    function update() {
        frame = 0;
        const sections = [...document.querySelectorAll("[data-section]")];
        let at = "";
        if (sections.length) {
            const line = headerHeight() + innerHeight * 0.3;
            at = sections[0].id;
            for (const s of sections) if (s.getBoundingClientRect().top <= line) at = s.id;
            // at the very bottom the last section is the current one, even if it is short
            if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) at = sections[sections.length - 1].id;
        }
        document.documentElement.dataset.at = at;
        if (at === current) return;
        current = at;
        document.querySelectorAll("[data-spy]").forEach(a => {
            if (a.dataset.spy === at) {
                a.setAttribute("aria-current", "true");
                const nav = a.parentElement;           // keep the link visible in the mobile top bar
                if (nav && nav.scrollWidth > nav.clientWidth) nav.scrollTo({ left: a.offsetLeft - nav.clientWidth / 2 + a.offsetWidth / 2 });
            } else a.removeAttribute("aria-current");
        });
    }
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    return {
        watch: () => {
            if (!wired) { wired = true; addEventListener("scroll", schedule, { passive: true }); addEventListener("resize", schedule); }
            current = "";                              // a re-render may have replaced the links: mark them again
            schedule();
        }
    };
})();
