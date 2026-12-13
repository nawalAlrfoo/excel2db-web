# excel2db web

A website for the [excel2db](https://github.com/nawalAlrfoo/excel2db) Python library: open an Excel or CSV file,
review the tables, keys and relationships it finds, and download SQL for MySQL, MariaDB, PostgreSQL,
SQL Server, Oracle or SQLite. English and Arabic.

The library runs inside the browser with [Pyodide](https://pyodide.org), so the file never leaves the computer.
There is no server and no build step: these are plain HTML, CSS and JavaScript files.

## How it uses the library

`app.js` loads a released version of the library from its GitHub repository through jsDelivr:

```js
const LIB_VERSION = "v0.2.0";
```

To use a newer library version, tag it in the library repository (`git tag v0.3.0 && git push --tags`)
and change that line.

## Run it locally

```bash
python -m http.server 8000 --bind 127.0.0.1
# open http://127.0.0.1:8000/
```

To try a local copy of the library instead of the released one, serve the library folder on another port
and open `http://127.0.0.1:8000/?lib=http://127.0.0.1:8001/src/excel2db/`.

## Publish

Deploy this repository as a static site (Vercel, Netlify or GitHub Pages). On Vercel choose
Framework Preset **Other**, with no build command.

## Files

| File | What it is |
| --- | --- |
| `index.html`, `style.css`, `app.js` | the app |
| `bridge.py` | small Python glue between the page and the library |
| `docs.html` | docs and commands, in English and Arabic |
| `samples/` | example files: university, store, library, clinic, employees.csv |
