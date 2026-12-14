# excel2db web

A Blazor WebAssembly app for reviewing Excel/CSV tables, primary keys and relationships, then exporting SQL
for MySQL, MariaDB, PostgreSQL, SQL Server, Oracle or SQLite. English and Arabic.

## Privacy

The app is static files only: there is no server code. File reading, analysis and SQL generation run in C#
inside the browser through .NET WebAssembly, so user files are never uploaded. File size is limited to 25 MB.

## Run locally

Install the .NET 10 SDK, then run:

```powershell
dotnet run --project .\Excel2Db.Web\Excel2Db.Web.Client\Excel2Db.Web.Client.csproj
```

It opens at `http://127.0.0.1:8001`.

## Build

```powershell
dotnet publish .\Excel2Db.Web\Excel2Db.Web.Client\Excel2Db.Web.Client.csproj -c Release -o .\publish
```

The site is the `publish\wwwroot` folder. Any static host can serve it.

## Publish

On Vercel, import this repository. `vercel.json` runs `build.sh`, which installs .NET 10 on the build machine,
publishes the app and serves `publish/wwwroot`. No settings need to be changed in Vercel.

Any other static host (Netlify, GitHub Pages, Cloudflare Pages) can serve the `publish/wwwroot` folder too.

## Project layout

- `Excel2Db.Web/Excel2Db.Web.Client`: the Blazor WebAssembly app.
  - `Core/`: C# spreadsheet reading, relationship detection and SQL generation.
  - `Pages/Home.razor`: the main page.
  - `wwwroot/`: `index.html`, styles, `docs.html`, `samples/` and `vendor/sql-wasm-inline.js`
    (pinned sql.js 1.17.0 for SQLite downloads; MIT license beside it).
- `legacy-static/`: the earlier static version that ran the Python library with Pyodide, kept for reference.
