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
