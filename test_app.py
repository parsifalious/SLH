"""Current end-to-end API regressions using a disposable SQLite DB.
Microsoft is not contacted; Graph responses are mocked.
"""
import os, tempfile, time, unittest
from pathlib import Path
from unittest.mock import patch
from fastapi.testclient import TestClient

tmp=tempfile.TemporaryDirectory()
os.environ["SLH_DB"]=str(Path(tmp.name)/"test.db")
os.environ.pop("DATABASE_URL",None)
os.environ.pop("SLH_LEGACY_LOGIN",None)
os.environ.pop("SLH_DEMO_MODE",None)
os.environ["SLH_ADMIN_SETUP_CODE"]="local-regression-code"
from server import app,database,digest,initialize
import teams,requests

def client():
    return TestClient(app,base_url="http://localhost:8000",headers={"X-Planner":"1"})

def student(login):
    c=client()
    with database() as q:
        uid=q("INSERT INTO users(name,login,role,secret) VALUES(?,?,?,?) RETURNING id",login,login,"student",digest("unusable-local-password"))[0]["id"]
        q("INSERT INTO sessions VALUES(?,?,?)",login+"-sid",uid,int(time.time())+3600)
    c.cookies.set("sid",login+"-sid")
    return c,uid

class Workflow(unittest.TestCase):
    def setUp(self):
        self.c,self.uid=student("student-"+self._testMethodName.lower())
    def post(self,path,code=200,**body):
        r=self.c.post("/api/"+path,json=body)
        self.assertEqual(r.status_code,code,(path,r.text));return r.json()
    def state(self):
        return self.c.get("/api/state").json()
    def sync(self,**changes):
        row=dict(course=0,subject="Databases",title="Lab 11",ident="lab11",due="2026-12-20T18:00",status="past",grade="0/150")
        row.update(changes)
        return self.post("visible/sync",uid=self.uid,rows=[row])
    def test_deadline_status_and_identity(self):
        self.sync()
        t=self.state()["tasks"][0];tid=t["id"]
        self.post("tasks/status",id=tid,status="upcoming")
        self.post("tasks/save",**dict(t,deadline="2026-12-25T10:00",minutes=90))
        self.sync(status="completed",due="2026-12-22",due_is_group=True,grade="120/150")
        task=self.state()["tasks"][0]
        self.assertEqual(task["deadline"],"2026-12-25T10:00")
        self.assertEqual(task["teams_status"],"upcoming")
        self.assertEqual(task["remote_status"],"completed")
        self.assertNotIn(tid,self.state()["done"])
        self.post("visible/details",uid=self.uid,ident="lab11",title="Lab 11",due="2026-12-21T12:00",instructions="Read this",files=[])
        self.post("visible/details",409,uid=self.uid,ident="wrong",title="Lab 11",instructions="wrong",files=[])
        self.post("visible/details",400,uid=self.uid,ident="lab11",title="Lab 11",due="2026-99-99T99:99",files=[])
        self.assertEqual(self.state()["tasks"][0]["source_text"],"Read this")
        self.post("tasks/reset",id=tid)
        task=self.state()["tasks"][0]
        self.assertEqual(task["deadline"],"2026-12-21T12:00")
        self.assertEqual(task["teams_status"],"completed")
        self.assertIn(tid,self.state()["done"])
        self.sync(status="completed",due="2026-12-23",due_is_group=True)
        self.assertEqual(self.state()["tasks"][0]["deadline"],"2026-12-21T12:00")
        self.post("tasks/toggle",id=tid)
        self.assertNotIn(tid,self.state()["done"])
        self.assertEqual(self.state()["tasks"][0]["teams_status"],"upcoming")
    def test_deletion_and_restore(self):
        self.sync()
        t=self.state()["tasks"][0];cid=t["course"];tid=t["id"]
        self.post("courses/remove",ids=[cid],delete_tasks=False)
        self.sync()
        self.assertEqual(self.state()["courses"],[])
        self.assertIsNone(self.state()["tasks"][0]["course"])
        self.post("sync/restore")
        self.sync()
        self.assertEqual(len(self.state()["courses"]),1)
        self.assertEqual(self.state()["tasks"][0]["id"],tid)
        self.post("tasks/remove",ids=[tid])
        self.sync()
        self.assertEqual(self.state()["tasks"],[])
        self.post("sync/restore")
        self.sync()
        self.assertEqual(len(self.state()["tasks"]),1)
    def test_materials_and_grade_reconciliation(self):
        self.sync()
        tid=self.state()["tasks"][0]["id"]
        url="https://school.sharepoint.com/sites/course/Lab.pdf"
        self.post("visible/attachment-link",uid=self.uid,task=tid,name="Lab.pdf",url=url)
        self.post("visible/attachment-link",400,uid=self.uid,task=tid,name="Bad",url="https://[bad")
        self.post("visible/attachment-links",uid=self.uid,task=tid,links=[{"name":"Other.pdf","url":url.replace("Lab","Other")},{"name":"Third.pdf","url":url.replace("Lab","Third")}])
        self.assertEqual(len(self.state()["reference_links"]),3)
        self.post("visible/attachment-links",400,uid=self.uid,task=tid,links=[{"name":"Rollback.pdf","url":url},{"name":"Bad","url":"https://[bad"}])
        self.assertEqual(len(self.state()["reference_links"]),3)
        self.sync(resources=[{"name":"Lab.pdf","url":url+"?web=1"}],resources_complete=True)
        self.assertEqual(self.state()["reference_links"][0]["url"],url+"?web=1")
        self.sync(resources=[],grade="",instructions="")
        self.assertEqual(len(self.state()["reference_links"]),1)
        self.assertEqual(self.state()["tasks"][0]["teams_grade"],"0/150")
        self.post("visible/details",uid=self.uid,ident="lab11",title="Lab 11",instructions="",instructions_read=True,grade="",grade_read=True,files=[],referencesRead=True)
        self.assertEqual(self.state()["reference_links"],[])
        self.assertIsNone(self.state()["tasks"][0]["teams_grade"])
        self.assertEqual(self.state()["tasks"][0]["source_text"],"")
        self.post("visible/sync",400,uid=self.uid,rows=[dict(course=0,subject="Databases",title="Lab 11",ident="lab11",resources=None)])
    def test_long_title_and_isolation(self):
        self.sync(title="X"*180)
        task=self.state()["tasks"][0]
        self.post("tasks/save",**dict(task,minutes=75))
        other,uid=student("other-long")
        self.assertEqual(other.get("/api/state").json()["tasks"],[])
        r=other.post("/api/tasks/status",json={"id":task["id"],"status":"completed"})
        self.assertEqual(r.status_code,403)
        self.assertEqual(self.c.post("/api/users/block",json={"id":uid}).status_code,403)
        initialize()
        self.assertEqual(self.state()["tasks"][0]["minutes"],75)
    def test_admin_crud_block_and_audit(self):
        other=client()
        r=other.post("/api/auth/register",json={"role":"admin","login":"private-admin","first_name":"Private","surname":"Admin","password":"strong-admin-pass","setup_code":"local-regression-code"})
        self.assertEqual(r.status_code,200,r.text)
        def post(action,**data):
            return other.post("/api/users/"+action,json=data)
        self.assertEqual(post("save",role="parent",name="Parent Test",login="managed-parent",password="strong-parent-pass").status_code,200)
        state=other.get("/api/state").json();target=next(x for x in state["users"] if x["login"]=="managed-parent")
        self.assertTrue("stats" in state)
        self.assertFalse(any("secret" in x for x in state["users"]))
        parent=client()
        self.assertEqual(parent.post("/api/auth/login",json={"login":"managed-parent","password":"strong-parent-pass"}).status_code,200)
        self.assertEqual(post("block",id=target["id"]).status_code,200)
        self.assertEqual(parent.get("/api/state").status_code,401)
        self.assertEqual(parent.post("/api/auth/login",json={"login":"managed-parent","password":"strong-parent-pass"}).status_code,403)
        self.assertEqual(post("block",id=state["me"]["id"]).status_code,403)
        self.assertEqual(post("unblock",id=target["id"]).status_code,200)
        self.assertEqual(post("save",id=target["id"],name="Updated Parent",login="managed-parent",role="parent",password="").status_code,200)
        self.assertEqual(post("delete",id=target["id"]).status_code,200)
        self.assertEqual([x["action"] for x in other.get("/api/state").json()["audit"]][:5],["delete","update","unblock","block","create"])
    def test_graph_partial_failure_preserves_summary(self):
        with database() as q:
            q("INSERT INTO microsoft_accounts(subject,uid) VALUES(?,?)","tenant:oid",self.uid)
        class FakeResponse:
            status_code=403
            headers={"request-id":"test-request-id"}
            def json(self): return {"error":{"code":"Forbidden","message":"Permission denied by mock Graph"}}
        class FakeHTTPError(requests.HTTPError):
            def __init__(self): self.response=FakeResponse()
        def pages(token,path):
            if path=="/education/me/classes":
                return [{"id":"class","displayName":"Graph course"}]
            if path.endswith("/assignments"):
                return [{"id":"graph-assignment","displayName":"Graph assignment","dueDateTime":"2026-12-22T12:00:00Z"}]
            raise FakeHTTPError()
        with patch.object(teams,"config") as cfg,patch.object(teams,"pages",side_effect=pages):
            cfg.return_value.initiate_auth_code_flow.return_value={"state":"state-test","auth_uri":"https://login.microsoftonline.com/example"}
            cfg.return_value.acquire_token_by_auth_code_flow.return_value={"access_token":"fake","id_token_claims":{"tid":"tenant","oid":"oid"}}
            self.post("graph/start",offset=300,since="2026-09-01")
            self.assertEqual(self.c.get("/microsoft/callback?state=state-test",follow_redirects=False).status_code,307)
            report=self.c.get("/api/graph/report").json()
            self.assertEqual(report["http"],403)
            self.assertTrue(report["partial"])
            self.assertEqual(report["request_id"],"test-request-id")
            self.assertEqual(self.state()["tasks"][0]["title"],"Graph assignment")

if __name__=="__main__": unittest.main(verbosity=2)
