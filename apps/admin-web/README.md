# G13A Admin Web – local operations console

Run `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g13.ps1 -LaunchDemo` from the project root after the G13 update. Requires Docker and the existing audited API lockfile. It creates a new synthetic database, checks restricted reader access, then starts the console on http://127.0.0.1:3080. Use the generated local token printed in that terminal. Stop with Ctrl+C; the script only removes its own synthetic volume on success. If interrupted and cleanup does not run, inspect its exact project name before removing its containers. No production launch is supported.

See `docs/G13A/README.md` for explicit development provisioning, security limits and acceptance steps. No new package dependencies, no change to the existing API or Flutter source.
