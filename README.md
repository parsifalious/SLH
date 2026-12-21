# Student Life Helper 2.5.0

A local, open-source study planner for students, parents and administrators. Built with Python/FastAPI, SQLite, and a browser UI. A Teams extension imports assignment lists and available materials into the planner. Microsoft Graph is an optional, independent read-only synchronization path; it requires genuine organization approval.

## Install and update

1. Install Python 3.12 for your OS and CPU (on an Apple Silicon Mac, use a native arm64/universal installer). Extract the ZIP into a new folder.
2. For an update or transfer, **stop the old server and copy its student-teams.db into the new folder**. Keep an untouched backup. Supported schema additions are applied automatically. Do not copy the old virtual environment.
3. Start the project using one of the following:

| OS | Normal startup | Offline sample mode |
| --- | --- | --- |
| Windows | `START_WINDOWS.bat` | `DEMO_WINDOWS.bat` |
| macOS (Apple Silicon or Intel) | Double-click `START_MAC.command`, or run `bash START_MAC.command` in Terminal | `bash DEMO_START.sh` |
| Linux | `bash start.sh` | `bash DEMO_START.sh` |

All scripts use `launch.py`. The launcher creates an environment specific to the operating system and CPU architecture, installs dependencies on first use, and reuses them on subsequent launches. Python 3.12 is required. There is no Ollama dependency. For a platform check without installing packages, run `python3.12 launch.py --check` (or `py -3.12 launch.py --check` on Windows).

4. Open http://localhost:8000 in Chrome or Edge. On macOS the app attempts to open installed Chrome or Edge before falling back to the default browser.
5. In Chrome or Edge, enable Developer mode on the extensions page, select Load unpacked, and select the extracted `extension` folder. Disable the old extension. Safari is not supported by this Chromium extension.

Only the first setup needs internet to install Python dependencies. Local planning and offline sample mode then work without internet. Microsoft sign-in, Teams, and external educational links require connectivity. Browser-local theme, language, Pomodoro history and extension settings/cache are not stored in the SQLite file and do not automatically transfer between devices.

Do not expose the local HTTP server to a public network. Do not commit credentials, tokens, virtual environments, local databases or setup codes. A GitHub Actions matrix is configured for Windows, macOS and Linux; it has not been executed on GitHub yet.

## Accounts

- **Student:** Continue with Microsoft, using the university account. No ordinary password registration for students.
- **Parent:** Register as a parent. The student must explicitly grant access in Parents using the parent's username. Parent sees only course titles, task titles, deadlines, completion and returned grades. Student may revoke access. Parent cannot edit assignments or read private notes/files.
- **Administrator:** Register as administrator with the one-time setup code printed in the server terminal (first private admin only). Subsequent admins can be created by an existing admin. Admin console shows counts, search/filter, CRUD for local parent/admin users, block/unblock (revokes sessions), and an audit log of account-management actions. Microsoft-linked accounts remain students, cannot be assigned local passwords and cannot silently change their external identity. Deletion with dependent academic data is rejected; block instead.

## Student features

Assignments, three status filters, custom deadlines, course management, timetable, materials, returned Teams grades, search over tasks/courses/materials, YouTube/Google query links, light/dark theme, Night Study Time, Pomodoro linked to tasks, manual planned time and actual session comparison. Pomodoro history stays in the current browser.

- Information from Teams never submits work or changes data in Teams.
- Locally edited imported deadlines/statuses are preserved on subsequent sync. Use **Reset to Teams data** on the task to discard local overrides.
- Deleted imported tasks/courses are excluded from future import. **Allow re-import from Teams** on Dashboard clears the exclusions; the next sync can recreate imported items, but lost local edits cannot be restored.
- Completed list date groups are not real assignment deadlines. Missing deadlines remain unknown until the assignment detail or Graph supplies one.

## Teams connection

See `TEAMS.md`. Sign in to SLH and open the same university Teams account. The extension uses visible assignment data and stable teacher-provided links, never downloads files automatically. Verify the preview before importing. A first full import can still need to open cards or online viewers, depending on what Teams exposes. Repeated sync uses cache and incremental processing. The site cannot independently verify the account identity in all Teams UI layouts; confirm that both accounts match.

Microsoft Graph authorization and permission failures are shown as returned by the service, with partial data saved when available. The semester cutoff can be selected in the extension or Graph form. No university permission is bypassed.

## Future improvements

AI-assisted assignment analysis, automatic estimation of study time, personalized recommendations and educational-material search are planned features, not current functionality. The release contains no AI service, Ollama setup, or AI API calls.

## Offline examination demonstration

Use `DEMO_WINDOWS.bat` or `bash DEMO_START.sh` instead of the normal startup. The separate sample database is named `student-demo.db`; the live DB is untouched. All three demonstration roles use the sample password `Study2026!` and usernames `student`, `parent`, `admin`, through the local sign-in form. **Only use these public credentials in the isolated demo mode on localhost.** Demo data is labelled and real Teams sync is disabled. See `DEMO.md` for the exam walkthrough and diagrams. For a live university demo, use normal startup.

## Verification

Install `requirements.txt` and `httpx`, then run:
```sh
python test_app.py
python test_registration.py
python -m unittest discover -s tests -p "test_*.py"
node tests/auth-ui.cjs
node tests/study.cjs
node extension/tests/fast-links.cjs
node extension/tests/import-flow.cjs
```
These API tests use disposable SQLite databases. They never contact Microsoft. Optional Docker Compose uses PostgreSQL; the Dockerfile includes the Graph module. Live OAuth, live Teams pages, PostgreSQL, and browser visual testing need verification on the target computer. See `CHANGELOG.md` for release details and limitations.

MIT license. See LICENSE.
