# Microsoft Entra / Graph integration

Student Life Helper uses the university Microsoft account for sign-in, then a separate OAuth flow for Microsoft Graph education synchronization. The default app/tenant settings are in teams.py and can be configured through the environment variables supported there.

- Student authentication requests User.Read.
- The separate Graph synchronization flow requests User.Read, EduRoster.ReadBasic and EduAssignments.Read.
- Choose the same university account in both flows.
- Open the planner at http://localhost:8000. Select the semester start, then Sync via Microsoft API.
- The callback reports the actual service response and request ID on failure. Any successfully retrieved assignment summaries can be saved before reporting a partial failure.
- The university controls consent and permissions. If it does not approve the requested access, SLH cannot grant it. Use the existing Teams browser extension with your own visible assignments instead.
- The planner never writes assignments, grades, or submissions back to Teams.

Do not publish the local database, OAuth secrets, access tokens or authenticated resource URLs. The normal planner requires Microsoft sign-in for students. Demo login is available only in the separately launched offline sample mode; it does not prove live Graph access.

## Browser extension (Windows, macOS, Linux)

1. Stop the old server, back up `student-teams.db`, replace project files and start the new server.
2. Disable the earlier extension and load the new `extension` folder as unpacked.
3. In normal mode, sign in to Student Life Helper with Microsoft; then open the same account in Teams web.
4. In the extension choose the start of semester and preview the assignment list. Check the indicated planner account and the course names before starting.
5. Start sync. The assignment list updates every minute while both tabs are open; every five minutes the incremental materials pass can process up to three uncached assignments. Use a manual full check when materials change. A first import can be slow if a resource URL is not exposed until the assignment is opened.
6. Use Stop to cancel future operations. If a Teams layout changes or the extension cannot verify the assignment, it reports an error rather than guessing. Manual import is available on an open assignment card when identity is verifiable.

The extension reads the existing Teams UI and visible resource metadata. It may use a temporary debugger pointer fallback only if normal card interaction fails, which Chrome can show as a notification. It does not transfer authentication tokens or submit assignments. Real data visibility depends on the current Teams page and permissions. A verified file URL may still require university sign-in when opened.

Browser sync and Graph sync are separate read-only methods. On macOS use Chrome or Edge; the extension is not a Safari extension.
