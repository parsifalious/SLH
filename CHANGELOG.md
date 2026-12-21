# Release 2.5.0 — Portable exam edition

- Unified Python 3.12 launcher for Windows, macOS and Linux. Native Apple Silicon uses its own virtual environment; Windows and macOS entry points share the same backend. Existing dependencies are reused offline when possible.
- Separate sample-only demo launchers and databases, as before.
- Removed experimental AI functionality and inactive Outlook/To Do import code. AI is listed only as a future improvement. Manual workload estimates and linked Pomodoro remain available.
- Removed obsolete version notes and duplicate docs from this distribution; retained essential README, Teams instructions, exam walkthrough, license and contributor information.
- Added GitHub Actions test matrix, platform launcher tests, and ignore rules for databases/private config, machine-specific Python environments and generated archives.
- Core 2.4.9 student/parent/admin functionality, Teams extension, sync overrides, exclusions, grades and permissions remain.

Validation: local Linux startup check, mocked launcher tests for all three platform path layouts, API tests using disposable SQLite/mock external imports, and Node regression tests. Actual Windows/macOS installation and live Teams/Graph/browser visual verification still require testing on the target device. GitHub Actions has not run yet. Safari cannot load the Chromium extension. On a fresh machine, Python 3.12 and internet are needed for first-time dependency installation.
