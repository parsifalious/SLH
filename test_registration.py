"""Role registration tests. Uses a disposable SQLite database; no real Microsoft calls."""
import os, tempfile, unittest
from pathlib import Path

tmp = tempfile.TemporaryDirectory()
os.environ["SLH_DB"] = str(Path(tmp.name) / "registration.db")
os.environ.pop("DATABASE_URL",None)
os.environ.pop("SLH_LEGACY_LOGIN",None)
os.environ.pop("SLH_DEMO_MODE",None)
os.environ["SLH_ADMIN_SETUP_CODE"]="test-setup-code-for-local-tests"

from fastapi.testclient import TestClient
from server import app, database, digest
from unittest.mock import patch
import teams


def client():
    return TestClient(app,base_url="http://localhost:8000",headers={"X-Planner":"1"})


def register(c,role,login,**extra):
    return c.post("/api/auth/register",json={
        "role":role,"login":login,"first_name":"Test","surname":"Account",
        "password":"Example-12345678",**extra
    })


class RoleRegistration(unittest.TestCase):
    def test_access_and_registration(self):
        parent,admin,student,other=client(),client(),client(),client()
        self.assertEqual(register(student,"student","test-student").status_code,403)
        self.assertEqual(register(other,"admin","untrusted-admin").status_code,403)
        self.assertEqual(register(other,"admin","untrusted-admin",setup_code="bad").status_code,403)
        self.assertEqual(register(parent,"parent","parent-audit").status_code,200)
        self.assertEqual(parent.get("/api/state").json()["me"]["role"],"parent")
        self.assertEqual(parent.get("/api/state").json()["children"],[])
        self.assertEqual(parent.post("/api/users/save",json={"role":"admin"}).status_code,403)
        self.assertEqual(register(other,"parent","PARENT-AUDIT").status_code,409)
        self.assertEqual(register(other,"parent","invalid-parent",first_name="").status_code,400)
        self.assertEqual(parent.post("/api/auth/logout",json={}).status_code,200)
        self.assertEqual(parent.get("/api/state").status_code,401)
        self.assertEqual(parent.post("/api/auth/login",json={"login":"parent-audit","password":"wrongpassword"}).status_code,400)
        self.assertEqual(parent.post("/api/auth/login",json={"login":"parent-audit","password":"Example-12345678"}).status_code,200)
        self.assertEqual(parent.get("/api/state").json()["me"]["name"],"Test Account")
        self.assertEqual(register(admin,"admin","admin-audit",setup_code="test-setup-code-for-local-tests").status_code,200)
        self.assertEqual(admin.get("/api/state").json()["me"]["role"],"admin")
        self.assertIn("users",admin.get("/api/state").json())
        self.assertEqual(register(other,"admin","second-public-admin",setup_code="test-setup-code-for-local-tests").status_code,409)
        self.assertEqual(other.post("/api/auth/login",json={"login":"admin","password":"Study2026!"}).status_code,403)
        self.assertEqual(other.post("/api/auth/login",json={"login":"parent","password":"Study2026!"}).status_code,403)
        self.assertEqual(student.post("/api/auth/login",json={"login":"student","password":"Study2026!"}).status_code,403)
        self.assertEqual(admin.post("/api/users/save",json={"name":"Additional Admin","login":"extra-admin","role":"admin","password":"Example-12345678"}).status_code,200)
        self.assertEqual(other.post("/api/auth/login",json={"login":"extra-admin","password":"Example-12345678"}).status_code,200)
        self.assertEqual(other.get("/api/state").json()["me"]["role"],"admin")
        # Add a synthetic private student identity; simulate an authorized
        # session so the test does not require the university account.
        with database() as q:
            uid=q("INSERT INTO users(name,login,role,secret) VALUES(?,?,?,?) RETURNING id","Private Student","synthetic-student","student",digest("unusable-example-password"))[0]["id"]
            import time
            q("INSERT INTO sessions(token,uid,expiry) VALUES(?,?,?)","test-student-sid",uid,int(time.time())+300)
        student.cookies.set("sid","test-student-sid")
        self.assertEqual(student.post("/api/family/save",json={"login":"parent-audit"}).status_code,200)
        children=parent.get("/api/state").json()["children"]
        self.assertEqual([x["id"] for x in children],[uid])
        self.assertEqual(student.post("/api/family/delete",json={"id":parent.get("/api/state").json()["me"]["id"]}).status_code,200)
        self.assertEqual(parent.get("/api/state").json()["children"],[])

    def test_parent_academic_summary(self):
        parent, stranger, student = client(), client(), client()
        self.assertEqual(register(parent,"parent","summary-parent").status_code,200)
        self.assertEqual(register(stranger,"parent","summary-stranger").status_code,200)
        with database() as q:
            import time
            uid=q("INSERT INTO users(name,login,role,secret) VALUES(?,?,?,?) RETURNING id","Shared Student","shared-student","student",digest("unusable-example-password"))[0]["id"]
            q("INSERT INTO sessions(token,uid,expiry) VALUES(?,?,?)","summary-student-sid",uid,int(time.time())+300)
            course=q("INSERT INTO courses(owner,title,credits) VALUES(?,?,?) RETURNING id",uid,"Databases",3)[0]["id"]
            tid=q("INSERT INTO tasks(owner,course,title,deadline,description,source_text,teams,external_id) VALUES(?,?,?,?,?,?,?,?) RETURNING id",uid,course,"Lab 11","2026-12-20T18:00","PRIVATE_NOTE","PRIVATE_INSTRUCTIONS","https://example.com/PRIVATE_LINK","visible:id:lab11")[0]["id"]
            q("INSERT INTO task_teams_grades VALUES(?,?)",tid,"0/150")
            q("INSERT INTO task_max_points VALUES(?,?)",tid,"150")
            q("INSERT INTO teams_state VALUES(?,?)",tid,"completed")
            q("INSERT INTO progress VALUES(?,?)",uid,tid)
            pending=q("INSERT INTO tasks(owner,course,title,deadline,external_id) VALUES(?,?,?,?,?) RETURNING id",uid,course,"Pending lab","2026-12-21","visible:id:pending")[0]["id"]
            q("INSERT INTO teams_state VALUES(?,?)",pending,"completed")
            q("INSERT INTO task_max_points VALUES(?,?)",pending,"25")
            q("INSERT INTO task_reference_links(task,name,url) VALUES(?,?,?)",tid,"PRIVATE_FILE","https://example.com/PRIVATE_URL")
        student.cookies.set("sid","summary-student-sid")
        self.assertEqual(parent.get("/api/state").json()["children"],[])
        self.assertEqual(student.post("/api/family/save",json={"login":"summary-parent"}).status_code,200)
        response=parent.get("/api/state")
        self.assertEqual(response.status_code,200)
        c=response.json()["children"][0]
        self.assertEqual(c["courses"],[{"id":course,"title":"Databases"}])
        self.assertEqual(len(c["tasks"]),2)
        rows={r["id"]:r for r in c["tasks"]}
        self.assertEqual(rows[tid]["teams_grade"],"0/150")
        self.assertEqual(rows[tid]["teams_status"],"completed")
        self.assertTrue(rows[tid]["done"])
        self.assertTrue(rows[tid]["imported"])
        self.assertIsNone(rows[pending]["teams_grade"])
        self.assertEqual(rows[pending]["max_points"],"25")
        self.assertNotIn("PRIVATE_",response.text)
        self.assertEqual(stranger.get("/api/state").json()["children"],[])
        self.assertEqual(parent.post("/api/tasks/status",json={"id":tid,"status":"past"}).status_code,403)
        self.assertEqual(parent.post("/api/tasks/remove",json={"ids":[tid]}).status_code,403)
        self.assertEqual(parent.post("/api/family/save",json={"login":"summary-stranger"}).status_code,403)
        self.assertEqual(student.post("/api/family/delete",json={"id":response.json()["me"]["id"]}).status_code,200)
        self.assertEqual(parent.get("/api/state").json()["children"],[])

    def test_student_microsoft_entry(self):
        c=client()
        with patch.object(teams,"config") as cfg:
            cfg.return_value.initiate_auth_code_flow.return_value={
                "auth_uri":"https://login.microsoftonline.com/example","state":"mock-state"
            }
            r=c.get("/auth/microsoft",follow_redirects=False)
            self.assertEqual(r.status_code,307)
            self.assertEqual(r.headers["location"],"https://login.microsoftonline.com/example")
            self.assertEqual(cfg.return_value.initiate_auth_code_flow.call_args.args[0],["User.Read"])


if __name__=="__main__":
    unittest.main()
