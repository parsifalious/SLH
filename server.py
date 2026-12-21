"""Personal planner edition. Run with python server.py."""

from collections import Counter
import unicodedata
import base64, io, zipfile
from xml.etree import ElementTree
from urllib.parse import quote
import os, sqlite3, secrets, hashlib, re, time, webbrowser, threading
from contextlib import contextmanager
from datetime import date, datetime, timedelta
from pathlib import Path
from urllib.parse import urlparse
from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.staticfiles import StaticFiles

ROOT = Path(__file__).resolve().parent
PG = os.getenv("DATABASE_URL")
ADMIN_SETUP_CODE = os.getenv("SLH_ADMIN_SETUP_CODE") or secrets.token_urlsafe(12)
app = FastAPI(docs_url=None, redoc_url=None)
errors = (sqlite3.IntegrityError,)
if PG:
    import psycopg
    from psycopg.rows import dict_row

    errors += (psycopg.IntegrityError,)


@contextmanager
def database():
    c = (
        psycopg.connect(PG, row_factory=dict_row)
        if PG
        else sqlite3.connect(os.getenv("SLH_DB", ROOT / "student-teams.db"))
    )
    if not PG:
        c.row_factory = sqlite3.Row
        c.execute("PRAGMA foreign_keys=ON")

    def sql(query, *args):
        cur = c.execute(query.replace("?", "%s") if PG else query, args)
        return [dict(row) for row in cur.fetchall()] if cur.description else []

    try:
        yield sql
        c.commit()
    except errors:
        raise HTTPException(409, "conflict")
    finally:
        c.close()


def check(value, msg="invalid", status=400):
    if not value:
        raise HTTPException(status, msg)


def digest(password, salt=None):
    salt = salt or secrets.token_hex(16)
    return (
        salt
        + ":"
        + hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), 300000).hex()
    )


def initialize():
    with database() as q:
        pk = "SERIAL PRIMARY KEY" if PG else "INTEGER PRIMARY KEY AUTOINCREMENT"
        for ddl in [
            "users(id @, name TEXT NOT NULL, login TEXT UNIQUE NOT NULL, secret TEXT NOT NULL, role TEXT NOT NULL)",
            "sessions(token TEXT PRIMARY KEY, uid INTEGER REFERENCES users ON DELETE CASCADE, expiry BIGINT)",
            "courses(id @, owner INTEGER NOT NULL REFERENCES users, title TEXT NOT NULL, credits INTEGER NOT NULL, external_id TEXT, UNIQUE(owner,title),UNIQUE(owner,external_id))",
            "family(student INTEGER REFERENCES users ON DELETE CASCADE, parent INTEGER REFERENCES users ON DELETE CASCADE, PRIMARY KEY(student,parent))",
            "tasks(id @, course INTEGER REFERENCES courses, owner INTEGER REFERENCES users, title TEXT, deadline TEXT, minutes INTEGER, difficulty TEXT, description TEXT, teams TEXT, lectures TEXT, videos TEXT, external_id TEXT,source_text TEXT,UNIQUE(owner,external_id))",
            "task_reference_links(id @, task INTEGER REFERENCES tasks ON DELETE CASCADE, name TEXT NOT NULL, url TEXT NOT NULL, UNIQUE(task,name))",
            "task_attachments(id @, task INTEGER REFERENCES tasks ON DELETE CASCADE, name TEXT NOT NULL, content TEXT NOT NULL, extracted TEXT, UNIQUE(task,name))",
            "task_teams_grades(task INTEGER PRIMARY KEY REFERENCES tasks ON DELETE CASCADE, grade TEXT NOT NULL)",
            "teams_state(task INTEGER PRIMARY KEY REFERENCES tasks ON DELETE CASCADE, teams_status TEXT NOT NULL)",
            "progress(uid INTEGER REFERENCES users ON DELETE CASCADE, task INTEGER REFERENCES tasks ON DELETE CASCADE, PRIMARY KEY(uid,task))",
            "lessons(id @, course INTEGER REFERENCES courses, owner INTEGER REFERENCES users, weekday INTEGER, starts TEXT, ends TEXT, room TEXT)",
            "materials(id @, course INTEGER REFERENCES courses, title TEXT, url TEXT, external_id TEXT,UNIQUE(course,external_id))",
            "grades(id @, course INTEGER REFERENCES courses, student INTEGER REFERENCES users, score INTEGER, UNIQUE(course,student))",
        ]:
            q("CREATE TABLE IF NOT EXISTS " + ddl.replace("@", pk))
        q("CREATE TABLE IF NOT EXISTS microsoft_accounts(subject TEXT PRIMARY KEY, uid INTEGER UNIQUE REFERENCES users, first_name TEXT, surname TEXT)")
        q("CREATE TABLE IF NOT EXISTS task_max_points(task INTEGER PRIMARY KEY REFERENCES tasks ON DELETE CASCADE, points TEXT NOT NULL)")
        q("CREATE TABLE IF NOT EXISTS task_submission(task INTEGER PRIMARY KEY REFERENCES tasks ON DELETE CASCADE, submitted TEXT)")
        q("CREATE TABLE IF NOT EXISTS admin_setup_claim(slot INTEGER PRIMARY KEY CHECK(slot=1))")
        # Older snapshots may predate the Teams columns. Inspect schema
        # before ALTER; never replace the user's database.
        for table, additions in {"courses":{"external_id":"TEXT"},"tasks":{"external_id":"TEXT","source_text":"TEXT"},"materials":{"external_id":"TEXT"}}.items():
            cols={x["column_name"] for x in q("SELECT column_name FROM information_schema.columns WHERE table_schema=current_schema() AND table_name=?",table)} if PG else {x["name"] for x in q("PRAGMA table_info("+table+")")}
            for col,kind in additions.items():
                if col not in cols: q("ALTER TABLE "+table+" ADD COLUMN "+col+" "+kind)
        q("CREATE UNIQUE INDEX IF NOT EXISTS slh_course_external ON courses(owner,external_id)")
        q("CREATE UNIQUE INDEX IF NOT EXISTS slh_task_external ON tasks(owner,external_id)")
        q("CREATE UNIQUE INDEX IF NOT EXISTS slh_material_external ON materials(course,external_id)")
        # Additive schema upgrade: existing student databases are preserved.
        q("CREATE TABLE IF NOT EXISTS blocked_accounts(uid INTEGER PRIMARY KEY REFERENCES users ON DELETE CASCADE, blocked_at BIGINT NOT NULL)")
        q("CREATE TABLE IF NOT EXISTS admin_audit(id "+pk+", actor INTEGER, target INTEGER, action TEXT NOT NULL, happened BIGINT NOT NULL, label TEXT NOT NULL)")
        q("CREATE TABLE IF NOT EXISTS task_overrides(task INTEGER PRIMARY KEY REFERENCES tasks ON DELETE CASCADE, status TEXT, deadline TEXT, remote_deadline TEXT)")
        q("CREATE TABLE IF NOT EXISTS sync_exclusions(owner INTEGER REFERENCES users ON DELETE CASCADE, kind TEXT NOT NULL, value TEXT NOT NULL, PRIMARY KEY(owner,kind,value))")
        if q("SELECT id FROM users"):
            return
        for role, name in zip(
            ["student", "parent", "admin"],
            ["Demo Student", "Demo Parent", "Demo Administrator"],
        ):
            q(
                "INSERT INTO users(name,login,secret,role) VALUES(?,?,?,?)",
                name,
                role,
                digest("Study2026!"),
                role,
            )
        uid = q("SELECT id FROM users WHERE role='student'")[0]["id"]
        for i, (title, task, resource, url, score) in enumerate(
            [
                (
                    "Databases",
                    "Design a library schema",
                    "PostgreSQL tutorial",
                    "https://www.postgresql.org/docs/current/tutorial.html",
                    92,
                ),
                (
                    "DevOps",
                    "Build a CI pipeline",
                    "GitLab CI/CD",
                    "https://docs.gitlab.com/ci/",
                    86,
                ),
                (
                    "Information Systems",
                    "Draw a use-case diagram",
                    "UML reference",
                    "https://www.uml.org/",
                    95,
                ),
                (
                    "Linux",
                    "Review file permissions",
                    "Linux manual pages",
                    "https://man7.org/linux/man-pages/",
                    None,
                ),
            ]
        ):
            cid = q(
                "INSERT INTO courses(owner,title,credits) VALUES(?,?,?) RETURNING id",
                uid,
                title,
                5 if i != 1 else 3,
            )[0]["id"]
            q(
                "INSERT INTO materials(course,title,url) VALUES(?,?,?)",
                cid,
                resource,
                url,
            )
            q(
                "INSERT INTO lessons(owner,course,weekday,starts,ends,room) VALUES(?,?,?,?,?,?)",
                uid,
                cid,
                i,
                "09:00",
                "10:30",
                str(301 + i),
            )
            tid = q(
                "INSERT INTO tasks(owner,course,title,deadline,minutes,difficulty,description,teams,lectures,videos) VALUES(?,?,?,?,?,?,?,?,?,?) RETURNING id",
                uid,
                cid,
                task,
                str(date.today() + timedelta(days=i)) + "T23:59",
                30 + i * 15,
                ["medium", "hard", "easy", "medium"][i],
                "",
                "",
                resource + " | " + url,
                "",
            )[0]["id"]
            if os.getenv("SLH_DEMO_MODE")=="1":
                q("UPDATE tasks SET external_id=? WHERE id=?","sample:assignment:"+str(i),tid)
                if i<2:
                    q("INSERT INTO task_teams_grades(task,grade) VALUES(?,?)",tid,["45/50","32/40"][i])
                    q("INSERT INTO teams_state(task,teams_status) VALUES(?,'completed')",tid)
                    q("INSERT INTO task_max_points(task,points) VALUES(?,?)",tid,["50","40"][i])
                    q("INSERT INTO progress VALUES(?,?)",uid,tid)
                elif i==2:
                    q("INSERT INTO teams_state(task,teams_status) VALUES(?,'completed')",tid)
                    q("INSERT INTO task_max_points(task,points) VALUES(?,?)",tid,"25")
                    q("INSERT INTO progress VALUES(?,?)",uid,tid)
            elif i == 3:
                q("INSERT INTO progress VALUES(?,?)", uid, tid)
            if score:
                q(
                    "INSERT INTO grades(course,student,score) VALUES(?,?,?)",
                    cid,
                    uid,
                    score,
                )


initialize()
fields = {
    "users": "name login role",
    "courses": "title",
    "tasks": "course title deadline minutes difficulty description teams lectures videos",
    "lessons": "course weekday starts ends room",
    "grades": "course score",
    "materials": "course title url",
}
public = "id,name,login,role"


def identity(q, r):
    rows = q(
        f"SELECT {public} FROM users WHERE id IN (SELECT uid FROM sessions WHERE token=? AND expiry>?) AND id NOT IN (SELECT uid FROM blocked_accounts)",
        r.cookies.get("sid", ""),
        int(time.time()),
    )
    check(rows, "signin", 401)
    return rows[0]


@app.middleware("http")
async def guard(request: Request, call_next):
    if request.method == "POST" and request.headers.get("x-planner") != "1":
        return Response(status_code=403)
    res = await call_next(request)
    res.headers["Cache-Control"] = "no-store"
    return res


def admin_setup_available(q):
    if q("SELECT slot FROM admin_setup_claim WHERE slot=1"):
        return False
    # Old releases seed an administrator with a public demo password.
    # That account is not an initialized, private administrator.
    for row in q("SELECT login,secret FROM users WHERE role='admin'"):
        if row["login"] != "admin" or not secrets.compare_digest(
            row["secret"], digest("Study2026!", row["secret"].split(":")[0])
        ):
            return False
    return True


@app.post("/api/auth/{action}")
def auth(action: str, data: dict, r: Request, response: Response):
    with database() as q:
        q(
            "DELETE FROM sessions WHERE token=? OR expiry<=?",
            r.cookies.get("sid", ""),
            int(time.time()),
        )
        if action == "logout":
            response.delete_cookie("sid")
            return True
        check(action in ("login", "register"))
        login = str(data.get("login", "")).strip().lower()
        password = data.get("password", "")
        check(
            re.fullmatch("[a-z0-9_.@-]{3,80}", login)
            and isinstance(password, str)
            and 8 <= len(password) <= 128,
            "credentials",
        )
        if action == "register":
            role = data.get("role")
            check(role in ("parent", "admin"), "microsoftRequired", 403)
            first = data.get("first_name")
            surname = data.get("surname")
            check(isinstance(first, str) and isinstance(surname, str), "invalid")
            first, surname = " ".join(first.split()), " ".join(surname.split())
            name = first + " " + surname
            check(0 < len(first) <= 40 and 0 < len(surname) <= 40 and len(name) <= 80)
            check(not q("SELECT id FROM users WHERE login=?", login), "loginTaken", 409)
            if role == "admin":
                check(admin_setup_available(q), "adminAlreadyConfigured", 409)
                code = data.get("setup_code")
                check(isinstance(code, str) and len(code) <= 256 and secrets.compare_digest(
                    code.encode("utf-8"), ADMIN_SETUP_CODE.encode("utf-8")
                ), "adminSetupInvalid", 403)
                # Unique singleton claim ensures concurrent setup attempts cannot
                # both create an administrator, even with a valid setup code.
                claimed = q("INSERT INTO admin_setup_claim(slot) VALUES(1) ON CONFLICT(slot) DO NOTHING RETURNING slot")
                check(claimed, "adminAlreadyConfigured", 409)
            uid = q(
                "INSERT INTO users(login,name,role,secret) VALUES(?,?,?,?) RETURNING id",
                login, name, role, digest(password),
            )[0]["id"]
        else:
            rows = q("SELECT id,secret,role,login FROM users WHERE login=?", login)
            check(rows and secrets.compare_digest(
                rows[0]["secret"], digest(password, rows[0]["secret"].split(":")[0])
            ), "credentials")
            row = rows[0]
            legacy = os.getenv("SLH_LEGACY_LOGIN") == "1"
            check(row["role"] in ("parent","admin") or legacy, "microsoftRequired", 403)
            # The publicly documented demo credentials must never give access
            # to the normal parent/admin registration flow.
            check(legacy or not (row["login"] in ("parent","admin") and password == "Study2026!"),
                  "demoLoginDisabled", 403)
            uid = row["id"]
            check(not q("SELECT uid FROM blocked_accounts WHERE uid=?",uid), "accountBlocked",403)
        token = secrets.token_urlsafe(32)
        q(
            "INSERT INTO sessions VALUES(?,?,?)",
            token,
            uid,
            int(time.time()) + 43200,
        )
        response.set_cookie("sid", token, httponly=True, samesite="lax", max_age=43200)
        return True


@app.get("/api/state")
def state(r: Request):
    with database() as q:
        me = identity(q, r)
        uid = me["id"]
        me["demo_mode"]=os.getenv("SLH_DEMO_MODE")=="1"
        if me["role"] == "admin":
            users=q("SELECT u.id,u.name,u.login,u.role,b.uid IS NOT NULL AS blocked, m.uid IS NOT NULL AS microsoft, (SELECT COUNT(*) FROM courses c WHERE c.owner=u.id) AS courses, (SELECT COUNT(*) FROM tasks t WHERE t.owner=u.id) AS tasks FROM users u LEFT JOIN blocked_accounts b ON b.uid=u.id LEFT JOIN microsoft_accounts m ON m.uid=u.id ORDER BY u.id")
            return {"me":me,"users":users,"audit":q("SELECT actor,target,action,happened,label FROM admin_audit ORDER BY id DESC LIMIT 100"),"stats":{"imported":q("SELECT COUNT(*) AS n FROM tasks WHERE external_id IS NOT NULL")[0]["n"],"links":q("SELECT COUNT(*) AS n FROM task_reference_links")[0]["n"],"families":q("SELECT COUNT(*) AS n FROM family")[0]["n"]}}
        if me["role"] == "parent":
            students = q(
                "SELECT id,name FROM users JOIN family ON users.id=family.student WHERE family.parent=? AND users.role='student' AND users.id NOT IN (SELECT uid FROM blocked_accounts) ORDER BY id",
                uid,
            )
            for child in students:
                # Deliberately allowlist only academic summary fields. Never
                # expose the student's private notes, URLs or file contents.
                child["courses"] = q(
                    "SELECT id,title FROM courses WHERE owner=? ORDER BY title", child["id"]
                )
                child["tasks"] = q(
                    """SELECT t.id,t.title,t.deadline,c.id AS course,
                    progress.task IS NOT NULL AS done,
                    COALESCE(o.status,s.teams_status) AS teams_status,s.teams_status AS remote_status,g.grade AS teams_grade,m.points AS max_points,
                    CASE WHEN t.external_id LIKE 'visible:%' OR t.external_id LIKE 'teams:%' OR t.external_id LIKE 'sample:%'
                         THEN 1 ELSE 0 END AS imported
                    FROM tasks t
                    LEFT JOIN courses c ON c.id=t.course AND c.owner=t.owner
                    LEFT JOIN progress ON t.id=progress.task AND progress.uid=t.owner
                    LEFT JOIN teams_state s ON t.id=s.task
                    LEFT JOIN task_overrides o ON o.task=t.id
                    LEFT JOIN task_teams_grades g ON t.id=g.task
                    LEFT JOIN task_max_points m ON t.id=m.task
                    WHERE t.owner=? ORDER BY t.deadline,t.id""",
                    child["id"],
                )
            return {"me": me, "children": students}
        return {
            "me": me,
            "users": [me],
            "parents": q(
                "SELECT id,name,login FROM users JOIN family ON family.parent=users.id WHERE family.student=?",
                uid,
            ),
            "courses": q("SELECT * FROM courses WHERE owner=? ORDER BY id", uid),
            "lessons": q("SELECT * FROM lessons WHERE owner=? ORDER BY id", uid),
            "tasks": q(
                "SELECT t.*,COALESCE(o.status,s.teams_status) AS teams_status,s.teams_status AS remote_status,o.status AS local_status,o.deadline AS local_deadline,g.grade AS teams_grade, z.submitted, m.points AS max_points FROM tasks t LEFT JOIN task_overrides o ON o.task=t.id LEFT JOIN task_max_points m ON m.task=t.id LEFT JOIN task_submission z ON z.task=t.id LEFT JOIN teams_state s ON t.id=s.task LEFT JOIN task_teams_grades g ON t.id=g.task WHERE t.owner=? ORDER BY t.id",
                uid,
            ),
            "reference_links": q("SELECT a.id,a.task,a.name,a.url FROM task_reference_links a JOIN tasks t ON t.id=a.task WHERE t.owner=?", uid),
            "attachments": q("SELECT a.id,a.task,a.name FROM task_attachments a JOIN tasks t ON t.id=a.task WHERE t.owner=?", uid),
            "materials": q(
                "SELECT materials.* FROM materials JOIN courses ON courses.id=materials.course WHERE courses.owner=? ORDER BY materials.id",
                uid,
            ),
            "grades": q("SELECT * FROM grades WHERE student=? ORDER BY id", uid),
            "excluded": q("SELECT COUNT(*) AS n FROM sync_exclusions WHERE owner=?",uid)[0]["n"],
            "done": [
                x["task"] for x in q("SELECT task FROM progress WHERE uid=?", uid)
            ],
        }


def link(s):
    try:
        return (
            urlparse(s).scheme in ("http", "https")
            and urlparse(s).hostname
            and not re.search(r"\s", s)
        )
    except ValueError:
        return False



from fastapi.responses import RedirectResponse
login_flows = {}
@app.get('/auth/microsoft')
def microsoft_login(r: Request):
    try:
        check(os.getenv("SLH_DEMO_MODE")!="1","demoOnly",403)
        if r.url.hostname == '127.0.0.1': return RedirectResponse('http://localhost:8000/auth/microsoft')
        check(r.url.hostname == 'localhost', 'localhostOnly')
        import teams
        client=teams.config()
        flow=client.initiate_auth_code_flow(['User.Read'],redirect_uri=teams.REDIRECT,prompt='select_account')
        nonce=secrets.token_urlsafe(32)
        for key in list(login_flows):
            if login_flows[key][0]<time.time(): login_flows.pop(key,None)
        login_flows[flow['state']]=(time.time()+600,nonce,client,flow)
        response=RedirectResponse(flow['auth_uri']);response.set_cookie('msflow',nonce,httponly=True,samesite='lax',max_age=600);return response
    except Exception as e:
        return RedirectResponse('/?autherror='+quote('OAuth initialization: '+type(e).__name__,safe=''))

@app.get('/microsoft/callback')
def microsoft_login_callback(r: Request):
    graph_response=graph_callback(r)
    if graph_response is not None: return graph_response
    entry=login_flows.pop(r.query_params.get('state'),None)
    try:
        if not entry or entry[0]<time.time() or entry[1]!=r.cookies.get('msflow'): raise ValueError('state')
        result=entry[2].acquire_token_by_auth_code_flow(entry[3],dict(r.query_params))
        if not result.get('access_token'): return RedirectResponse('/?autherror='+quote(str(result.get('error','OAuth failed'))+' — '+str(result.get('error_description',''))[:600],safe=''))
        claims=result['id_token_claims']; tenant=os.getenv('MS_TENANT_ID','57081b5e-e66a-4993-8eaf-15b0b309293f')
        if tenant=='organizations' or claims['tid']!=tenant: raise ValueError('tenant')
        import requests
        profile=requests.get('https://graph.microsoft.com/v1.0/me',headers={'Authorization':'Bearer '+result['access_token']},timeout=15);profile.raise_for_status();profile=profile.json()
        first=profile.get('givenName') or '';surname=profile.get('surname') or '';name=(first+' '+surname).strip() or profile.get('displayName') or 'Student'
        email=(profile.get('userPrincipalName') or profile.get('mail') or '').lower()
        if not email: raise ValueError('email')
        subject=claims['tid']+':'+claims['oid']
        with database() as q:
            rows=q('SELECT uid FROM microsoft_accounts WHERE subject=?',subject)
            if rows: uid=rows[0]['uid']
            else:
                # Never silently attach an existing local account to an external identity.
                login=email if not q('SELECT id FROM users WHERE login=?',email) else 'ms-'+claims['oid']
                uid=q('INSERT INTO users(name,login,secret,role) VALUES(?,?,?,?) RETURNING id',name,login,digest(secrets.token_urlsafe(48)),'student')[0]['id']
                q('INSERT INTO microsoft_accounts(subject,uid,first_name,surname) VALUES(?,?,?,?)',subject,uid,first,surname)
            check(not q('SELECT uid FROM blocked_accounts WHERE uid=?',uid),'accountBlocked',403)
            check(q("SELECT id FROM users WHERE id=? AND role='student'",uid),'denied',403)
            q('UPDATE users SET name=? WHERE id=?',name,uid)
            q('UPDATE microsoft_accounts SET first_name=?,surname=? WHERE uid=?',first,surname,uid)
            token=secrets.token_urlsafe(32);q('INSERT INTO sessions VALUES(?,?,?)',token,uid,int(time.time())+43200)
        response=RedirectResponse('/');response.set_cookie('sid',token,httponly=True,samesite='lax',max_age=43200);response.delete_cookie('msflow');return response
    except HTTPException as e:
        return RedirectResponse('/?autherror='+quote(str(e.detail),safe=''))
    except Exception as e:
        return RedirectResponse('/?autherror='+quote('OAuth callback: '+type(e).__name__,safe=''))




def valid_due(value):
    try:
        fmt="%Y-%m-%d" if len(value)==10 else "%Y-%m-%dT%H:%M"
        return datetime.strptime(value,fmt).strftime(fmt)==value
    except (ValueError,TypeError):
        return False


def update_remote_due(q, task, value):
    override=q("SELECT deadline FROM task_overrides WHERE task=?",task)
    if override and override[0]["deadline"] is not None:
        q("UPDATE task_overrides SET remote_deadline=? WHERE task=?",value,task)
    else:
        q("UPDATE tasks SET deadline=? WHERE id=?",value,task)


def invalid_assignment_title(value):
    return bool(re.fullmatch(r"(?:(?:submitted|turned in|returned|graded|completed|viewed|assigned)(?:\s+(?:late|at|on|by|today|yesterday|\d).*)?|(?:сдано|возвращено|оценено)(?:\s+.*)?|\d+(?:[.,]\d+)?(?:\s*/\s*\d+(?:[.,]\d+)?)?\s*(?:points?|pts|балл[а-я]*|%)|\d+(?:[.,]\d+)?\s*/\s*\d+(?:[.,]\d+)?|no points|not graded)", str(value or "").strip(), re.I))


def normalized_assignment_title(value):
    value = unicodedata.normalize("NFKC", value).casefold()
    value = re.sub(r"[‐‑‒–—―−]", "-", value)
    return re.sub(r"\s*-\s*", "-", " ".join(value.split()))


def usable_subject(label):
    return bool(label and not re.fullmatch(
        r"(?:teams[\s·:–—-]*)?unass?i(?:gn|ng|g)n?ed", label, re.I
    ))


def extract_attachment(name, raw):
    try:
        ext=Path(name).suffix.lower()
        if ext==".txt": return raw.decode("utf-8",errors="replace")[:40000]
        if ext==".pdf":
            from pypdf import PdfReader
            return "\n".join(p.extract_text() or "" for p in PdfReader(io.BytesIO(raw)).pages[:100])[:40000]
        with zipfile.ZipFile(io.BytesIO(raw)) as z:
            names=[n for n in z.namelist() if n=="word/document.xml" or re.fullmatch(r"ppt/slides/slide\d+\.xml",n)]
            return "\n".join(" ".join(e.text or "" for e in ElementTree.fromstring(z.read(n)).iter() if e.tag.endswith("}t")) for n in names[:100] if z.getinfo(n).file_size<2000000)[:40000]
    except Exception:
        return ""

@app.get("/api/attachments/{item}")
def attachment_download(item:int,r:Request):
    with database() as q:
        me=identity(q,r)
        rows=q("SELECT a.name,a.content FROM task_attachments a JOIN tasks t ON t.id=a.task WHERE a.id=? AND t.owner=?",item,me["id"])
        check(rows,"not found",404)
        row=rows[0]
        return Response(base64.b64decode(row["content"]),media_type="application/octet-stream",headers={"Content-Disposition":"attachment; filename*=UTF-8''"+quote(row["name"],safe=""),"X-Content-Type-Options":"nosniff"})

@app.post("/api/visible/{action}")
def sync_visible(action: str, data: dict, r: Request):
    """Accept only a student's own visible assignment summaries."""
    with database() as q:
        me = identity(q, r)
        uid = me["id"]
        check(me["role"] == "student", "denied", 403)
        check(os.getenv("SLH_DEMO_MODE")!="1","demoOnly",403)
        courses = q("SELECT id,title FROM courses WHERE owner=? ORDER BY id", uid)
        if action == "account":
            return {**me, "courses": courses, "subjectSync": 2}
        if action == "details":
            check(data.get("uid") == uid, "denied", 403)
            title = str(data.get("title", ""))
            check(0 < len(title) <= 4096)
            instructions = str(data.get("instructions", ""))[:40000].strip()
            files = data.get("files", [])
            check(isinstance(files, list) and len(files) <= 100)
            check(all(isinstance(f, str) for f in files))
            candidates = q("SELECT id,title FROM tasks WHERE owner=? AND substr(external_id,1,8)='visible:'", uid)
            ident = str(data.get("ident") or "")
            rows = q("SELECT id,title FROM tasks WHERE owner=? AND external_id=?",uid,"visible:id:"+ident) if ident else []
            if not rows and not ident:
                # No explicit identity: accept only a unique title within a
                # supplied matching course and exact known deadline.
                rows=q("SELECT t.id,t.title FROM tasks t JOIN courses c ON c.id=t.course WHERE t.owner=? AND substr(t.external_id,1,8)='visible:' AND c.title=? AND t.deadline=?",uid,str(data.get("subject") or ""),str(data.get("due") or ""))
                rows=[row for row in rows if normalized_assignment_title(row["title"])==normalized_assignment_title(title)]
            check(bool(rows), "Assignment not found. Sync the task list first.", 409)
            check(len(rows) == 1, "Multiple matching assignments. Import cancelled to avoid updating the wrong task.", 409)
            tid=rows[0]["id"]
            prior=q("SELECT source_text FROM tasks WHERE id=?",tid)[0]["source_text"] or ""
            marker="\n\nReference materials (names only):\n"
            if not instructions and data.get("instructions_read") is not True:
                instructions=prior.split(marker,1)[0]
            if not files and data.get("referencesRead") is not True and marker in prior:
                files=prior.split(marker,1)[1].splitlines()
            source = instructions
            if files:
                source += "\n\nReference materials (names only):\n" + "\n".join(f[:300] for f in files)
            tid=rows[0]["id"]
            if data.get("instructions_read") is True or source.strip():
                q("UPDATE tasks SET title=?,source_text=? WHERE id=? AND owner=?",title,source.strip(),tid,uid)
            else:
                q("UPDATE tasks SET title=? WHERE id=? AND owner=?",title,tid,uid)
            if data.get("referencesRead") is True:
                for ref in q("SELECT id,name FROM task_reference_links WHERE task=?",tid):
                    if ref["name"] not in files: q("DELETE FROM task_reference_links WHERE id=?",ref["id"])
            due=str(data.get("due") or "")
            if due:
                check(valid_due(due),"invalid")
                update_remote_due(q,tid,due)
            if data.get("submitted"):
                q("INSERT INTO task_submission(task,submitted) VALUES(?,?) ON CONFLICT(task) DO UPDATE SET submitted=excluded.submitted",rows[0]["id"],str(data["submitted"])[:200])
            grade = str(data.get("grade") or "")
            if re.fullmatch(r"\d+(?:[.,]\d+)?\s*/\s*\d+(?:[.,]\d+)?", grade):
                q("INSERT INTO task_teams_grades(task,grade) VALUES(?,?) ON CONFLICT(task) DO UPDATE SET grade=excluded.grade", rows[0]["id"], grade)
            elif data.get("grade_read") is True:
                q("DELETE FROM task_teams_grades WHERE task=?",tid)
            maximum=str(data.get("max_points") if data.get("max_points") is not None else "")
            if re.fullmatch(r"\d+(?:[.,]\d+)?",maximum):
                q("INSERT INTO task_max_points(task,points) VALUES(?,?) ON CONFLICT(task) DO UPDATE SET points=excluded.points",tid,maximum)
            return {"saved": True, "task": tid}
        if action in ("attachment-link","attachment-links"):
            check(data.get("uid") == uid, "denied", 403)
            task=data.get("task")
            check(type(task) is int and q("SELECT id FROM tasks WHERE id=? AND owner=?",task,uid),"denied",403)
            items=[data] if action=="attachment-link" else data.get("links")
            check(isinstance(items,list) and 0<len(items)<=100 and all(isinstance(x,dict) for x in items))
            names=set()
            for item in items:
                name,url=item.get("name"),item.get("url")
                check(isinstance(name,str) and 0<len(name)<=300 and name not in names)
                check(isinstance(url,str) and len(url)<=8192)
                try: u=urlparse(url);host=u.hostname or ""
                except ValueError: raise HTTPException(400,"invalid")
                domains=("sharepoint.com","office.com","officeapps.live.com","microsoft365.com","cloud.microsoft","onedrive.live.com")
                check(u.scheme=="https" and not u.username and not u.password and any(host==d or host.endswith("."+d) for d in domains) and not re.search(r"(^|\.)login\.",host) and not re.search(r"(access_token|id_token|refresh_token|authkey|token|code|sig)=",u.query+u.fragment,re.I),"Unsupported or sensitive online URL")
                q("INSERT INTO task_reference_links(task,name,url) VALUES(?,?,?) ON CONFLICT(task,name) DO UPDATE SET url=excluded.url",task,name,url)
                names.add(name)
            return {"saved":True,"count":len(names)}
        if action == "resolve":
            check(data.get("uid") == uid, "denied", 403)
            labels = data.get("subjects")
            check(isinstance(labels, list) and 0 < len(labels) <= 3000)
            by_name = {c["title"].strip().casefold(): c["id"] for c in courses}
            ids = []
            for raw in labels:
                check(isinstance(raw, str))
                label = " ".join(raw.split())
                check(usable_subject(label) and len(label) <= 100)
                if q("SELECT value FROM sync_exclusions WHERE owner=? AND kind='course' AND value=?",uid,label.casefold()):
                    ids.append(0); continue
                if label.casefold() not in by_name:
                    by_name[label.casefold()] = q(
                        "INSERT INTO courses(owner,title,credits) VALUES(?,?,3) RETURNING id",
                        uid, label,
                    )[0]["id"]
                ids.append(by_name[label.casefold()])
            return {"ids": ids}
        check(action == "sync" and data.get("uid") == uid, "denied", 403)
        rows = data.get("rows")
        check(isinstance(rows, list) and 0 < len(rows) <= 3000)
        check(all(isinstance(row, dict) for row in rows))
        def signature(title, due):
            return (" ".join(str(title or "").split()).casefold(), str(due or ""))
        counts = Counter(signature(x.get("title"), x.get("due")) for x in rows)
        fallback = next((x["id"] for x in courses if x["title"] == "Teams · Unassigned"), None)
        valid = {x["id"] for x in courses}
        blocked = {x["id"] for x in courses if not usable_subject(x["title"])}
        excluded={(x["kind"],x["value"]) for x in q("SELECT kind,value FROM sync_exclusions WHERE owner=?",uid)}
        imported = {}
        created = changed = 0
        missing = 0
        for row in rows:
            check(isinstance(row, dict))
            course = row.get("course")
            check(
                type(course) == int and (course in valid or course == 0), "denied", 403
            )
            title = " ".join(str(row.get("title", "")).split())
            deadline = str(row.get("due") or "")
            status = row.get("status") or ""
            check(status in ("past", "upcoming", "completed", ""))
            check(0 < len(title) <= 4096)
            if invalid_assignment_title(title):
                missing += 1
                continue
            if deadline:
                fmt = "%Y-%m-%d" if len(deadline) == 10 else "%Y-%m-%dT%H:%M"
                try:
                    dt = datetime.strptime(deadline, fmt)
                except ValueError:
                    raise HTTPException(400, "invalid")
                check(dt.strftime(fmt) == deadline)
            url = str(row.get("link") or "")
            if not (
                url.startswith("https://")
                and link(url)
                and urlparse(url).hostname
                in (
                    "teams.microsoft.com",
                    "teams.cloud.microsoft",
                    "assignments.onenote.com",
                    "assignment.onenote.com",
                    "assignments.cloud.microsoft",
                    "assignments.microsoft.com",
                    "assignments.edu.cloud.microsoft",
                )
            ):
                url = ""
            identity_key = str(row.get("ident") or "")[:200]
            label = " ".join(str(row.get("subject") or "").split())[:100]
            course_label=next((x["title"] for x in courses if x["id"]==course),label)
            explicit_key="visible:id:"+identity_key
            if ("course",course_label.casefold()) in excluded or (identity_key and ("task",explicit_key) in excluded):
                missing+=1
                continue
            if course in blocked or (course == 0 and not usable_subject(label)):
                missing += 1
                continue
            if course == 0:
                course = next(
                    (
                        x["id"]
                        for x in courses
                        if x["title"].casefold() == label.casefold()
                    ),
                    None,
                )
                if not course:
                    course = q(
                        "INSERT INTO courses(owner,title,credits) VALUES(?,?,3) RETURNING id",
                        uid,
                        label,
                    )[0]["id"]
                    courses.append(dict(id=course, title=label))
            legacy = "visible:" + str(course) + ":" + title.casefold()
            key = "visible:id:" + identity_key if identity_key else legacy
            if ("task",key) in excluded or ("task",legacy) in excluded:
                missing+=1
                continue
            # The date grouping on Completed means submission/return date,
            # not assignment deadline. Never replace a confirmed deadline.
            if row.get("due_is_group") is True or (status=="completed" and len(deadline)==10):
                deadline=""
            old = q(
                """SELECT t.*,s.teams_status FROM tasks t LEFT JOIN teams_state s ON t.id=s.task WHERE t.owner=? AND (t.external_id=? OR t.external_id=?) ORDER BY CASE WHEN t.external_id=? THEN 0 ELSE 1 END""",
                uid,
                key,
                legacy,
                key,
            )
            if old and identity_key and old[0]["external_id"]==legacy and old[0]["deadline"]!=deadline:
                old=[]
            if not old and not identity_key:
                possible = q(
                    """SELECT t.*,s.teams_status FROM tasks t LEFT JOIN teams_state s ON t.id=s.task WHERE t.owner=? AND t.course=? AND t.title=? AND t.deadline=? AND substr(t.external_id,1,11)='visible:id:'""",
                    uid,
                    course,
                    title,deadline,
                )
                if len(possible) == 1:
                    old = possible
                    key = old[0]["external_id"]
            # Match a unique legacy import with exactly the same deadline, including empty.
            # Never reassign manually created tasks or another student's rows.
            if (not old and fallback and course != fallback
                    and counts[signature(title, deadline)] == 1):
                prior = "visible:" + str(fallback) + ":" + title.casefold()
                old = q(
                    """SELECT t.*,s.teams_status FROM tasks t
                       LEFT JOIN teams_state s ON t.id=s.task
                       WHERE t.owner=? AND t.course=? AND t.external_id=? AND t.deadline=?""",
                    uid, fallback, prior, deadline,
                )
            if old:
                one = old[0]
                tid = one["id"]
                override=q("SELECT deadline,remote_deadline FROM task_overrides WHERE task=?",tid)
                current_remote=(override[0]["remote_deadline"] or "") if override and override[0]["deadline"] is not None else one["deadline"] or ""
                if not deadline or (len(deadline)==10 and current_remote.startswith(deadline)):
                    deadline=current_remote
                if override and override[0]["deadline"] is not None:
                    q("UPDATE task_overrides SET remote_deadline=? WHERE task=?",deadline,tid)
                    deadline=override[0]["deadline"]
                if (
                    deadline != one["deadline"]
                    or title != one["title"]
                    or (status and status != one["teams_status"])
                    or course != one["course"]
                ):
                    changed += 1
                q(
                    "UPDATE tasks SET title=?,course=?,external_id=?,deadline=?,teams=COALESCE(NULLIF(?,''),teams) WHERE id=? AND owner=?",
                    title,
                    course,
                    key,
                    deadline,
                    url,
                    tid,
                    uid,
                )
            else:
                tid = q(
                    """INSERT INTO tasks(owner,course,title,deadline,minutes,difficulty,description,teams,lectures,videos,external_id)
                VALUES(?,?,?,?,60,'medium','',?,'','',?) RETURNING id""",
                    uid,
                    course,
                    title,
                    deadline,
                    url,
                    key,
                )[0]["id"]
                created += 1
            if status:
                q(
                    "INSERT INTO teams_state(task,teams_status) VALUES(?,?) ON CONFLICT(task) DO UPDATE SET teams_status=excluded.teams_status",
                    tid,
                    status,
                )
                override=q("SELECT status FROM task_overrides WHERE task=?",tid)
                effective=override[0]["status"] if override and override[0]["status"] else status
                set_task_progress(q,uid,tid,effective=="completed")
            grade = str(row.get("grade") or "")[:80]
            if re.fullmatch(r"\d+(?:[.,]\d+)?\s*/\s*\d+(?:[.,]\d+)?(?:\s*(?:points?|pts|балл[а-я]*))?", grade, re.I):
                q("INSERT INTO task_teams_grades(task,grade) VALUES(?,?) ON CONFLICT(task) DO UPDATE SET grade=excluded.grade", tid, grade)
            elif row.get("grade_read") is True:
                q("DELETE FROM task_teams_grades WHERE task=?",tid)
            maximum = str(row.get("max_points") if row.get("max_points") is not None else "")
            if re.fullmatch(r"\d+(?:\.\d+)?", maximum):
                q("INSERT INTO task_max_points(task,points) VALUES(?,?) ON CONFLICT(task) DO UPDATE SET points=excluded.points",tid,maximum)
            instructions = str(row.get("instructions") or "")[:40000].strip()
            if instructions or row.get("instructions_read") is True:
                q("UPDATE tasks SET source_text=? WHERE id=?",instructions,tid)
            if row.get("submitted"):
                q("INSERT INTO task_submission(task,submitted) VALUES(?,?) ON CONFLICT(task) DO UPDATE SET submitted=excluded.submitted",tid,str(row["submitted"])[:200])
            resources=row.get("resources",[])
            check(isinstance(resources,list),"invalid")
            valid_names=set()
            for resource in resources[:100]:
                if not isinstance(resource,dict): continue
                name=str(resource.get("name") or "Reference material")[:300]
                ref=str(resource.get("url") or "")
                try:
                    u=urlparse(ref); host=u.hostname or ""
                except ValueError:
                    continue
                domains=("sharepoint.com","office.com","officeapps.live.com","microsoft365.com","cloud.microsoft","onedrive.live.com","teams.microsoft.com")
                if len(ref)<=8192 and u.scheme=="https" and not u.username and not u.password and any(host==d or host.endswith("."+d) for d in domains) and not re.search(r"(access_token|id_token|refresh_token|authkey|token|code|sig)=",u.query+u.fragment,re.I):
                    q("INSERT INTO task_reference_links(task,name,url) VALUES(?,?,?) ON CONFLICT(task,name) DO UPDATE SET url=excluded.url",tid,name,ref)
                    valid_names.add(name)
            if row.get("resources_complete") is True and len(valid_names)==len(resources):
                for ref in q("SELECT id,name FROM task_reference_links WHERE task=?",tid):
                    if ref["name"] not in valid_names: q("DELETE FROM task_reference_links WHERE id=?",ref["id"])
            imported[tid] = course
        verified = Counter()
        for record in q("""SELECT t.id,t.course,c.title FROM tasks t JOIN courses c ON t.course=c.id
                           WHERE t.owner=? AND c.owner=?""",uid,uid):
            if record["id"] in imported:
                check(imported[record["id"]] == record["course"] and usable_subject(record["title"]), "conflict", 409)
                verified[record["title"]] += 1
        check(sum(verified.values()) == len(imported), "conflict", 409)
        return {"created": created, "changed": changed, "unassigned": missing, "verified": dict(verified)}


def remove_tasks(q, uid, rows):
    for row in rows:
        source=q("SELECT external_id FROM tasks WHERE owner=? AND id=?",uid,row["id"])
        if source and source[0]["external_id"]:
            q("INSERT INTO sync_exclusions(owner,kind,value) VALUES(?,'task',?) ON CONFLICT(owner,kind,value) DO NOTHING",uid,source[0]["external_id"])
        q("DELETE FROM tasks WHERE owner=? AND id=?", uid, row["id"])


@app.post("/api/tasks/remove")
def remove_batch(data: dict, r: Request):
    with database() as q:
        me = identity(q, r)
        check(me["role"] == "student", "denied", 403)
        ids = data.get("ids")
        check(isinstance(ids, list) and ids and all(type(x) is int and x > 0 for x in ids))
        chosen = set(ids)
        owned = q("SELECT id FROM tasks WHERE owner=?", me["id"])
        rows = [x for x in owned if x["id"] in chosen]
        check(len(rows)==len(chosen), "conflict", 409)
        remove_tasks(q, me["id"], rows)
        return {"deleted": len(rows)}


def delete_courses(q, uid, ids, delete_tasks):
    for cid in ids:
        check(q("SELECT id FROM courses WHERE id=? AND owner=?",cid,uid), "denied",403)
        title=q("SELECT title FROM courses WHERE id=?",cid)[0]["title"]
        q("INSERT INTO sync_exclusions(owner,kind,value) VALUES(?,'course',?) ON CONFLICT(owner,kind,value) DO NOTHING",uid,title.casefold())
        if delete_tasks:
            remove_tasks(q,uid,q("SELECT id FROM tasks WHERE course=? AND owner=?",cid,uid))
        else:
            q("UPDATE tasks SET course=NULL WHERE course=? AND owner=?",cid,uid)
        for table in ("lessons","materials","grades"):
            q(f"DELETE FROM {table} WHERE course=?",cid)
        q("DELETE FROM courses WHERE id=? AND owner=?",cid,uid)

@app.post("/api/courses/remove")
def remove_courses(data:dict,r:Request):
    with database() as q:
        me=identity(q,r)
        check(me["role"]=="student","denied",403)
        ids=data.get("ids")
        check(isinstance(ids,list) and ids and all(type(x) is int and x>0 for x in ids))
        delete_courses(q,me["id"],set(ids),data.get("delete_tasks") is True)
        return True

import graph_sync
graph_callback=graph_sync.install(app,database,identity,check,sync_visible)

def audit_admin(q, actor, target, action, label):
    q("INSERT INTO admin_audit(actor,target,action,happened,label) VALUES(?,?,?,?,?)",actor,target,action,int(time.time()),label[:100])


def set_task_progress(q, uid, task, completed):
    if completed:
        q("INSERT INTO progress(uid,task) VALUES(?,?) ON CONFLICT(uid,task) DO NOTHING",uid,task)
    else:
        q("DELETE FROM progress WHERE uid=? AND task=?",uid,task)


@app.post("/api/sync/restore")
def restore_exclusions(r:Request):
    with database() as q:
        me=identity(q,r)
        check(me["role"]=="student","denied",403)
        q("DELETE FROM sync_exclusions WHERE owner=?",me["id"])
        return True


@app.post("/api/{table}/{action}")
def mutate(table: str, action: str, data: dict, r: Request):
    with database() as q:
        me = identity(q, r)
        uid, role = me["id"], me["role"]

        def number(key, lo=1, hi=2147483647):
            v = str(data.get(key, ""))
            check(v.isascii() and v.isdigit() and len(v) <= 10 and lo <= int(v) <= hi)
            return int(v)

        if table == "profile" and action == "save":
            name = str(data.get("name", "")).strip()
            check(0 < len(name) <= 80)
            q("UPDATE users SET name=? WHERE id=?", name, uid)
            return True
        if table == "family":
            check(role == "student", "denied", 403)
            if action == "save":
                parent = q(
                    "SELECT id FROM users WHERE role='parent' AND login=? AND id NOT IN (SELECT uid FROM blocked_accounts)",
                    str(data.get("login", "")).strip().lower(),
                )
                check(parent, "missingParent")
                q(
                    "INSERT INTO family(student,parent) VALUES(?,?) ON CONFLICT(student,parent) DO NOTHING",
                    uid,
                    parent[0]["id"],
                )
            elif action == "delete":
                q("DELETE FROM family WHERE student=? AND parent=?", uid, number("id"))
            else:
                check(False)
            return True
        check(table in fields and action in ("save", "delete", "toggle", "status", "reset", "block", "unblock"))
        check(role == ("admin" if table == "users" else "student"), "denied", 403)
        item = number("id") if data.get("id") else None
        old = None
        if item:
            rows = q(f"SELECT * FROM {table} WHERE id=?", item)
            check(rows)
            old = rows[0]
            if table == "materials":
                check(
                    q(
                        "SELECT id FROM courses WHERE id=? AND owner=?",
                        old["course"],
                        uid,
                    ),
                    "denied",
                    403,
                )
            elif table != "users":
                check(old.get("owner", old.get("student")) == uid, "denied", 403)
        if action in ("block","unblock"):
            check(table=="users" and item and item!=uid,"denied",403)
            if action=="block":
                q("INSERT INTO blocked_accounts(uid,blocked_at) VALUES(?,?) ON CONFLICT(uid) DO NOTHING",item,int(time.time()))
                q("DELETE FROM sessions WHERE uid=?",item)
            else:
                q("DELETE FROM blocked_accounts WHERE uid=?",item)
            audit_admin(q,uid,item,action,old["login"])
            return True
        if action == "reset":
            check(table=="tasks" and item and old["external_id"])
            override=q("SELECT * FROM task_overrides WHERE task=?",item)
            if override and override[0]["deadline"] is not None:
                q("UPDATE tasks SET deadline=? WHERE id=?",override[0]["remote_deadline"] or "",item)
            q("DELETE FROM task_overrides WHERE task=?",item)
            remote=q("SELECT teams_status FROM teams_state WHERE task=?",item)
            set_task_progress(q,uid,item,bool(remote and remote[0]["teams_status"]=="completed"))
            return True
        if action == "status" or (table == "tasks" and action == "toggle"):
            check(table=="tasks" and item)
            status=data.get("status")
            if action=="toggle":
                status="upcoming" if q("SELECT task FROM progress WHERE uid=? AND task=?",uid,item) else "completed"
            check(status in ("completed","past","upcoming"))
            if old["external_id"]:
                q("INSERT INTO task_overrides(task,status) VALUES(?,?) ON CONFLICT(task) DO UPDATE SET status=excluded.status",item,status)
            else:
                q("INSERT INTO teams_state(task,teams_status) VALUES(?,?) ON CONFLICT(task) DO UPDATE SET teams_status=excluded.teams_status",item,status)
            set_task_progress(q,uid,item,status=="completed")
            return True
        if action == "delete":
            check(item and (table != "users" or item != uid))
            if table == "courses":
                delete_courses(q, uid, [item], data.get("delete_tasks") is True)
            elif table == "tasks":
                remove_tasks(q, uid, [old])
            else:
                if table=="users":
                    q("DELETE FROM microsoft_accounts WHERE uid=?",item)
                    audit_admin(q,uid,item,"delete",old["login"])
                q(f"DELETE FROM {table} WHERE id=?", item)
            return True
        check(action == "save")
        values = {}
        for key in fields[table].split():
            v = str(data.get(key, "")).strip()
            if key == "course" and table == "tasks" and not v:
                v = None
            elif key in ("course", "student"):
                v = number(key)
            elif key in ("minutes", "weekday", "score", "credits"):
                v = number(
                    key,
                    *{
                        "minutes": (1, 9999),
                        "weekday": (0, 6),
                        "score": (0, 100),
                        "credits": (1, 60),
                    }[key],
                )
            else:
                check(
                    len(v) <= (4096 if table=="tasks" and key=="title" else 4000)
                    and (
                        v
                        or key
                        in (
                            "teams",
                            "description",
                            "lectures",
                            "videos",
                            "room",
                            "deadline",
                        )
                    )
                )
                if key in ("name", "title"):
                    check(len(v) <= (4096 if table=="tasks" and key=="title" else 100))
                if key in ("teams", "url") and v:
                    check(link(v))
                if key in ("lectures", "videos"):
                    for line in v.splitlines():
                        label, _, url = line.partition("|")
                        check(label.strip() and link(url.strip()), "links")
                if key == "difficulty":
                    check(v in ("easy", "medium", "hard"))
                if key == "role":
                    if v=="student" and not (old and old["role"]=="student"):
                        check(os.getenv("SLH_LEGACY_LOGIN")=="1","microsoftRequired",403)
                    check(
                        v in ("admin", "parent", "student")
                        and (item != uid or v == "admin")
                        and (v=="student" or not item or not q("SELECT uid FROM microsoft_accounts WHERE uid=?",item))
                    )
                    if old and old["role"] != v:
                        check(
                            not q("SELECT id FROM courses WHERE owner=?", item) and not q("SELECT id FROM tasks WHERE owner=?", item),
                            "conflict",
                        )
                        q("DELETE FROM family WHERE student=? OR parent=?", item, item)
                if key == "login":
                    v = v.lower()
                    check(re.fullmatch("[a-z0-9_.@-]{3,80}", v), "credentials")
                if v and key in ("deadline", "starts", "ends"):
                    try:
                        datetime.strptime(
                            v,
                            (
                                ("%Y-%m-%d" if len(v) == 10 else "%Y-%m-%dT%H:%M")
                                if key == "deadline"
                                else "%H:%M"
                            ),
                        )
                    except ValueError:
                        raise HTTPException(400, "invalid")
            values[key] = v
        if table == "lessons":
            check(values["starts"] < values["ends"], "timeError")
        if "course" in values and values["course"] is not None:
            check(
                q(
                    "SELECT id FROM courses WHERE owner=? AND id=?",
                    uid,
                    values["course"],
                ),
                "denied",
                403,
            )
        if table == "courses" and not item:
            values["credits"] = 3
        if table == "grades":
            values["student"] = uid
        if table == "tasks" and item and old["external_id"] and values["deadline"]!=(old["deadline"] or ""):
            q("INSERT INTO task_overrides(task,deadline,remote_deadline) VALUES(?,?,?) ON CONFLICT(task) DO UPDATE SET deadline=excluded.deadline",item,values["deadline"],old["deadline"] or "")
        if table == "users":
            if item and q("SELECT uid FROM microsoft_accounts WHERE uid=?",item):
                check(values["login"]==old["login"] and not data.get("password"),"microsoftRequired",403)
            if not item or data.get("password"):
                password = str(data.get("password", ""))
                check(8 <= len(password) <= 128, "credentials")
                values["secret"] = digest(password)
            if item and item != uid:
                q("DELETE FROM sessions WHERE uid=?", item)
        if item:
            sets = ",".join(k + "=?" for k in values)
            q(f"UPDATE {table} SET {sets} WHERE id=?", *values.values(), item)
            if table=="users": audit_admin(q,uid,item,"update",values["login"])
        else:
            if table in ("tasks", "lessons", "courses"):
                values["owner"] = uid
            cols = ",".join(values)
            params = ",".join("?" for _ in values)
            inserted=q(f"INSERT INTO {table} ({cols}) VALUES ({params}) RETURNING id", *values.values())
            if table=="users": audit_admin(q,uid,inserted[0]["id"],"create",values["login"])
        return True




app.mount("/", StaticFiles(directory=ROOT / "web", html=True))
if __name__ == "__main__":
    import uvicorn

    with database() as q:
        if admin_setup_available(q):
            print("First administrator setup code: " + ADMIN_SETUP_CODE, flush=True)
            print("Use this one-time code on the administrator registration form.", flush=True)
    if not os.getenv("NO_BROWSER"):
        def open_local_browser():
            import platform, subprocess
            url="http://localhost:8000"
            if platform.system()=="Darwin":
                for name in ("Google Chrome", "Microsoft Edge"):
                    if any((folder/(name+".app")).is_dir() for folder in (Path("/Applications"),Path.home()/"Applications")):
                        try:
                            if subprocess.run(["open","-a",name,url],check=False).returncode==0:
                                return
                        except OSError:
                            pass
            webbrowser.open(url)
        threading.Timer(1,open_local_browser).start()
    uvicorn.run(
        app, host=os.getenv("SLH_HOST", "127.0.0.1"), port=8000, access_log=False
    )
