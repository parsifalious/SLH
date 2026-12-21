const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const source=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const direct='https://school.sharepoint.com/sites/course/Lab.pdf',cached='https://school.sharepoint.com/sites/course/Saved.pdf',opaque='https://school.sharepoint.com/:w:/s/course/EXAMPLEIDlong123456';
const user={id:15,login:'student'},ids=['direct','cached','menu'];
const tasks=ids.map((id,i)=>({id:i+1,external_id:'visible:id:'+id,title:id,deadline:'2026-10-10T18:00',source_text:i===1?'Reference materials (names only):\nSaved.pdf':''}));
const links=[{task:2,name:'Saved.pdf',url:cached}];
const rows=ids.map(ident=>({ident,title:ident,subject:'Course',due:'2026-10-10T18:00',status:'upcoming',grade:''}));
const record={id:'direct',title:'direct',instructions:'Read',complete:true,due:'2026-10-10T18:00',resources:[{name:'Lab.pdf',url:direct}]};

(async()=>{
 const responseBody={assignments:[{id:'direct',title:'direct',instructions:'Read',dueDateTime:'2026-10-10T18:00:00',resources:[{name:'Lab.pdf',fileUrl:direct}]}]};
 let opened=0;
 class XHR {addEventListener(){} send(){}}
 const page=vm.createContext({URL,Date,TextDecoder,XMLHttpRequest:XHR,setTimeout,console,location:{href:'https://assignments.edu.cloud.microsoft/list',origin:'https://assignments.edu.cloud.microsoft'},open(){opened++;return {closed:false};},fetch:async()=>{
   const response=new Response(JSON.stringify(responseBody),{headers:{'content-type':'application/json'}});
   Object.defineProperty(response,'url',{value:'https://assignments.edu.cloud.microsoft/api/assignments'});
   return response;
 }});
 page.window=page;
 vm.runInContext(source('resource-tools.js'),page);vm.runInContext(source('page-resources.js'),page);
 await page.fetch();for(let i=0;i<30&&!page.__slhPageResources.get('direct');i++)await sleep(20);
 assert.equal(page.__slhPageResources.get('direct').resources[0].url,direct);
 const before=page.open;
 const intercepted=await page.__slhPageResources.capture('Menu.docx',()=>{page.open(opaque,'_blank');return true;});
 assert.equal(intercepted.url,opaque);assert.equal(opened,0);assert.equal(page.open,before);
 const fallback=await page.__slhPageResources.capture('Menu.docx',()=>{page.open('https://school.sharepoint.com/unknown','_blank');return true;});
 assert.equal(fallback.url,'');assert.equal(opened,1);assert.equal(page.open,before);
 // Capture never suppresses a token-bearing URL or the current tab.
 await page.__slhPageResources.capture('Menu.docx',()=>{page.open(opaque+'?token=secret','_blank');return true;});
 await page.__slhPageResources.capture('Menu.docx',()=>{page.open(opaque,'_self');return true;});
 assert.equal(opened,3);assert.equal(page.open,before);

 const session={settings:{tabId:1,localTab:2,uid:15,since:'2026-09-01'}},persist={},calls=[];
 const storage=o=>({get:async k=>({[k]:o[k]}),set:async d=>Object.assign(o,d),remove:async()=>{}});
 const event={addListener(){}};
 const chrome={
  runtime:{getManifest:()=>({host_permissions:['https://assignments.edu.cloud.microsoft/*']}),onMessage:event},
  storage:{session:storage(session),local:storage(persist)},alarms:{onAlarm:event},tabs:{get:async()=>({id:1}),onRemoved:event},
  webNavigation:{getAllFrames:async()=>[{frameId:1,url:'https://assignments.edu.cloud.microsoft/list'}]},
  scripting:{executeScript:async o=>{
    if(o.files?.includes('details.js'))return [{result:{title:'menu',ident:'menu',urlIds:['menu'],files:['Menu.docx'],referencesRead:true,instructions:'Read'}}];
    if(o.args?.[0]==='menu') {calls.push(['open-card','menu']);return [{result:{clicked:true}}];}
    return [{result:true}];
  }}
 };
 const worker=vm.createContext({URL,Date,Map,Set,console,setTimeout,chrome,tasks,links,calls,record,opaque,importScripts(){}});
 vm.runInContext(source('resource-tools.js'),worker);vm.runInContext(source('worker.js'),worker);
 vm.runInContext(`
 planner=async(tab,action,data)=>{
   if(action==='material-state')return {tasks,links};
   if(action==='details'){calls.push(['details',data.ident]);return {saved:true,task:tasks.find(t=>t.external_id==='visible:id:'+data.ident).id};}
   if(action==='attachment-link'){calls.push(['save',data.name]);links.push({task:data.task,name:data.name,url:data.url});return {saved:true};}
   throw Error('Unexpected planner action');
 };
 readPageRecords=async()=>new Map([['direct',record]]);
 fastReferenceLink=async()=>null;
 captureReferenceLink=async()=>({url:opaque,fast:true});
 returnToList=async()=>true;
 dismissMenus=async()=>{};
 `,worker);
 const a=await worker.bulkDetails({rows,account:user});
 assert.equal(a.done,3,JSON.stringify(a));assert.equal(a.saved,3);assert.equal(a.fast,2);assert.equal(a.noCards,2);assert.equal(a.reused,1);
 assert.deepEqual(calls.map(x=>Array.from(x)),[['details','direct'],['save','Lab.pdf'],['open-card','menu'],['details','menu'],['save','Menu.docx']]);
 const b=await worker.bulkDetails({rows,account:user});assert.equal(b.done,3);assert.equal(b.noCards,3);assert.equal(b.reused,3);assert.equal(calls.length,5);
 links.splice(links.findIndex(l=>l.task===3),1);
 const c=await worker.bulkDetails({rows,account:user});assert.equal(c.noCards,2);assert.equal(c.fast,1);assert.equal(calls.length,8);
 record.instructions=null;
 links.splice(links.findIndex(l=>l.task===1),1);
 const d=await worker.bulkDetails({rows,account:user});assert.equal(d.noCards,3);assert.equal(d.fast,1);
 assert.deepEqual(Array.from(calls.at(-1)),['save','Lab.pdf']);
 assert.equal(calls.length,9);
 console.log('Import flow: direct record, saved links, menu interception, repeat cache, missing-link recovery and materials-only metadata passed');
})().catch(e=>{console.error(e);process.exit(1);});
