#!/usr/bin/env bash
# Builds the Blazor WebAssembly app on hosts that do not have .NET (for example Vercel).
set -euo pipefail
# build machines without ICU (such as Vercel) still run the .NET SDK this way
export DOTNET_SYSTEM_GLOBALIZATION_INVARIANT=1
export DOTNET_CLI_TELEMETRY_OPTOUT=1
if ! command -v dotnet >/dev/null 2>&1; then
  curl -sSL https://dot.net/v1/dotnet-install.sh -o dotnet-install.sh
  bash dotnet-install.sh --channel 10.0 --install-dir "$HOME/.dotnet"
  export PATH="$HOME/.dotnet:$PATH"
fi
dotnet publish Excel2Db.Web/Excel2Db.Web.Client/Excel2Db.Web.Client.csproj -c Release -o publish
touch publish/wwwroot/.nojekyll
