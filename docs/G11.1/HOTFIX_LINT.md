# G11.1 Flutter lint hotfix

Fix two use_build_context_synchronously findings in packageUses and invoiceDetail. Explicit mounted guard after await, preserve active session/workspace check, use dialogContext for close. No API, database, native, or dependency changes. Installer payload and SHA256 synchronized. Analyzer infos now fatal in test-g111.ps1.

Back up any local edits to the five replaced files, extract into already installed G11.1 project. Run node --test scripts/install-g111.test.mjs, then powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g111.ps1 -SkipBackend -BuildAndroid. No need to rerun installer --apply. Flutter/Docker not available in packaging environment.
