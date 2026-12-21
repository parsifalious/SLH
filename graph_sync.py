"""Delegated, read-only Microsoft Graph sync. No simulated errors or tokens in UI."""
import time, threading, secrets
from datetime import date, datetime, timezone, timedelta
from urllib.parse import quote
import requests
from html import unescape
import re
from fastapi import Request, HTTPException
from fastapi.responses import RedirectResponse
import teams

SCOPES=['User.Read','EduRoster.ReadBasic','EduAssignments.Read']

def install(app,database,identity,check,sync_visible):
    pending, reports = {}, {}
    lock=threading.Lock()
    @app.post('/api/graph/start')
    def start(r:Request,data:dict):
        with database() as q:
            me=identity(q,r)
            account=q('SELECT subject FROM microsoft_accounts WHERE uid=?',me['id'])
            check(account and me['role']=='student','Microsoft sign-in required',403)
        check(r.url.hostname=='localhost','localhostOnly')
        since=data.get('since','2026-09-01')
        try: check(isinstance(since,str) and date.fromisoformat(since).isoformat()==since,'Invalid semester date')
        except (ValueError,TypeError): raise HTTPException(400,'Invalid semester date')
        offset=data.get('offset',0)
        check(type(offset)==int and abs(offset)<=840,'Invalid timezone offset')
        try:
            client=teams.config()
            flow=client.initiate_auth_code_flow(SCOPES,redirect_uri=teams.REDIRECT,prompt='consent')
            if not flow.get('auth_uri') or not flow.get('state'):
                raise ValueError('Missing OAuth authorization URL or state')
        except Exception as e:
            raise HTTPException(503, 'OAuth initialization failed: '+type(e).__name__+'. Check Microsoft Entra configuration and connectivity.') from e
        with lock:
            for k in list(pending):
                if pending[k][0]<time.time(): pending.pop(k)
            pending[flow['state']]=(time.time()+600,r.cookies['sid'],me['id'],account[0]['subject'],offset,since,client,flow)
        return {'url':flow['auth_uri']}

    @app.get('/api/graph/report')
    def report(r:Request):
        with database() as q: identity(q,r)
        with lock: return reports.pop(r.cookies.get('sid'),None)

    def callback(r):
        with lock: entry=pending.pop(r.query_params.get('state'),None)
        if not entry: return None
        expiry,sid,uid,subject,offset,since,client,flow=entry
        if expiry<time.time() or sid!=r.cookies.get('sid'):
            return RedirectResponse('/?graphsync=expired')
        stage='Microsoft authorization'
        def finish(**data):
            with lock: reports[sid]=dict(stage=stage,**data)
            return RedirectResponse('/?graphsync=1')
        rows=[]; classes=[]; skipped=0
        try:
            with database() as q: check(identity(q,r)['id']==uid,'denied',403)
            if r.query_params.get('error'):
                return finish(ok=False,code=str(r.query_params['error']),message=str(r.query_params.get('error_description','Microsoft authorization was declined.'))[:1500])
            result=client.acquire_token_by_auth_code_flow(flow,dict(r.query_params))
            if not result.get('access_token'):
                return finish(ok=False,code=str(result.get('error','authorization_failed')),message=str(result.get('error_description','Microsoft did not issue an access token.'))[:1500])
            claims=result.get('id_token_claims',{})
            if claims.get('tid','')+':'+claims.get('oid','')!=subject:
                return finish(ok=False,code='account_mismatch',message='Choose the same Microsoft account used to sign in.')
            token=result['access_token']
            tz=timezone(timedelta(minutes=offset))
            stage='GET /education/me/classes'
            classes=list(teams.pages(token,'/education/me/classes'))
            for c in classes:
                if c.get('isArchived'): continue
                base='/education/classes/'+quote(c['id'],safe='')+'/assignments'
                stage='GET /education/classes/{id}/assignments'
                for a in teams.pages(token,base):
                    if a.get('status') in ('draft','scheduled') or not a.get('dueDateTime'): continue
                    due=datetime.fromisoformat(a['dueDateTime'].replace('Z','+00:00')).astimezone(tz)
                    if due.date().isoformat()<since: skipped+=1; continue
                    status='past' if due<datetime.now(tz) else 'upcoming'; grade=''
                    maximum=(a.get('grading') or {}).get('maxPoints')
                    submitted=''
                    info=a.get('instructions') or {}
                    instructions=info.get('content') or ''
                    if str(info.get('contentType','')).lower()=='html': instructions=unescape(re.sub(r'<[^>]*>', ' ', instructions))
                    row=dict(course=0,subject=c['displayName'],title=a['displayName'],ident=a['id'],due=due.strftime('%Y-%m-%dT%H:%M'),status='',grade='',max_points=maximum,submitted='',instructions=instructions,instructions_read='instructions' in a,resources=[],link=a.get('webUrl') or '')
                    rows.append(row)
                    stage='GET /education/classes/{id}/assignments/{id}/resources'
                    for res in teams.pages(token,base+'/'+quote(a['id'],safe='')+'/resources'):
                        obj=res.get('resource') or {}
                        row['resources'].append({'name':obj.get('displayName') or 'Reference material','url':obj.get('link') or obj.get('fileUrl') or obj.get('webUrl') or ''})
                    row['resources_complete']=True
                    subpath=base+'/'+quote(a['id'],safe='')+'/submissions'
                    stage='GET /education/classes/{id}/assignments/{id}/submissions'
                    for sub in teams.pages(token,subpath):
                        if (sub.get('recipient') or {}).get('userId')!=claims['oid']: continue
                        if sub.get('submittedDateTime'):
                            submitted=datetime.fromisoformat(sub['submittedDateTime'].replace('Z','+00:00')).astimezone(tz).isoformat(timespec='minutes')
                        if sub.get('status') in ('submitted','returned','reassigned'): status='completed' if sub.get('status')!='reassigned' else status
                        stage='GET /education/classes/{id}/assignments/{id}/submissions/{id}/outcomes'
                        for outcome in teams.pages(token,subpath+'/'+quote(sub['id'],safe='')+'/outcomes'):
                            points=(outcome.get('publishedPoints') or {}).get('points')
                            maximum=(a.get('grading') or {}).get('maxPoints')
                            if points is not None and maximum is not None: grade=f'{points}/{maximum}'; status='completed'
                    row.update(status=status,grade=grade,grade_read=True,submitted=submitted)
            stage='Local import'
            totals=sync_visible('sync',{'uid':uid,'rows':rows},r) if rows else {'created':0,'changed':0,'unassigned':0}
            return finish(ok=True,code='OK',message='Microsoft Graph requests completed.',classes=len(classes),assignments=len(rows),skipped=skipped,totals=totals)
        except requests.HTTPError as e:
            response=e.response
            try: detail=response.json().get('error',{})
            except ValueError: detail={}
            totals=None
            if rows:
                try: totals=sync_visible('sync',{'uid':uid,'rows':rows},r)
                except Exception: pass
            return finish(ok=False,partial=totals is not None,totals=totals,assignments=len(rows) if totals is not None else 0,classes=len(classes),http=response.status_code,code=str(detail.get('code','HTTP error')),message=str(detail.get('message','Microsoft Graph rejected the request.'))[:1500],request_id=response.headers.get('request-id',''))
        except Exception as e:
            return finish(ok=False,code=type(e).__name__,message='Sync could not complete at this stage. No permission failure is assumed.')
    return callback
