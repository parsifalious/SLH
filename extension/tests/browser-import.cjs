// Run using Playwright and a Chromium executable. Local mock pages only.
const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'slh-extension-test-'));
const extension=path.resolve(__dirname,'..');
const pdf='https://school.sharepoint.com/sites/course/Shared%20Documents/Lab.pdf';
const doc='https://school.sharepoint.com/:w:/s/course/EXAMPLEIDlong123456';
const directId='aaaaaaa1-abcd-1234-abcd-123456789abc',cachedId='aaaaaaa2-abcd-1234-abcd-123456789abc',menuId='aaaaaaa3-abcd-1234-abcd-123456789abc';
const user={id:15,login:'teststudent',role:'student'}, tasks=[
 {id:1,external_id:'visible:id:'+directId,title:'Direct lab',source_text:'',deadline:'2026-10-10T18:00'},
 {id:2,external_id:'visible:id:'+cachedId,title:'Saved lab',source_text:'Reference materials (names only):\nSaved.pdf',deadline:'2026-10-10T18:00'},
 {id:3,external_id:'visible:id:'+menuId,title:'Menu lab',source_text:'',deadline:'2026-10-10T18:00'}
];
const links=[{task:2,name:'Saved.pdf',url:pdf.replace('Lab.pdf','Saved.pdf')}];
const calls=[];
const topURL='https://teams.microsoft.com/v2';
const assignURL='https://assignments.edu.cloud.microsoft/list';
const html=`<!doctype html><body><button role="tab" aria-selected="true">Upcoming</button><div id="list"></div><script>
window.realOpen=window.open;window.cardsOpened=0;
const list=()=>{
 document.querySelector('#list').innerHTML='<div data-test="assignment-card" id="${menuId}"><button data-test="assignment-card-title-all-up-view">Menu lab</button></div>';
 document.querySelector('[data-test="assignment-card"]').onclick=()=>{
  window.cardsOpened++;
  history.pushState({},'', '/assignment/${menuId}');
  document.querySelector('#list').innerHTML='<main aria-label="Assignments Main"><button aria-label="Back">Back</button><h1 data-test="assignment-title">Menu lab</h1><h2>Instructions</h2><div>Read the assignment</div><h2>Reference materials</h2><div aria-label="Reference materials"><div><button data-test="attachment" title="Menu.docx">Menu.docx</button><button data-test="attachment-options-button">...</button></div></div></main>';
  document.querySelector('[aria-label="Back"]').onclick=()=>{history.replaceState({},'', '/list');list();};
  document.querySelector('[data-test="attachment-options-button"]').onclick=()=>{
   const menu=document.createElement('div');menu.setAttribute('role','menu');menu.innerHTML='<button role="menuitem">Open in</button>';document.body.append(menu);
   menu.firstChild.onclick=()=>{menu.innerHTML='<button role="menuitem">Word for the web</button>';menu.firstChild.onclick=()=>{window.open('${doc}','_blank');menu.remove();};};
  };
 };
};
list();
window.loaded=fetch('/api/assignments').then(r=>r.json());
</script>`;
(async()=>{
 let context;
 try{
  context=await chromium.launchPersistentContext(dir,{executablePath:process.env.CHROMIUM||chromium.executablePath(),ignoreDefaultArgs:['--disable-extensions'],headless:true,args:['--no-sandbox','--disable-extensions-except='+extension,'--load-extension='+extension]});
  const sw=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
  await context.route('https://teams.microsoft.com/**',r=>r.fulfill({contentType:'text/html',body:`<iframe src="${assignURL}" style="width:95vw;height:90vh"></iframe>`}));
  await context.route('https://assignments.edu.cloud.microsoft/**',r=>{
   if(r.request().url().endsWith('/api/assignments'))return r.fulfill({contentType:'application/json',body:JSON.stringify({assignments:[{id:directId,title:'Direct lab',dueDateTime:'2026-10-10T18:00:00',instructions:'Read the PDF',resources:[{resource:{displayName:'Lab.pdf',fileUrl:pdf}}]}]})});
   return r.fulfill({contentType:'text/html',body:html});
  });
  let documentViews=0;
  await context.route('https://school.sharepoint.com/**',r=>{documentViews++;return r.fulfill({contentType:'text/html',body:'Unexpected document viewer'});});
  await context.route('http://localhost:8000/**',async r=>{
    const pathname=new URL(r.request().url()).pathname;
    if(pathname==='/api/state')return r.fulfill({json:{me:user,tasks,reference_links:links}});
    if(pathname==='/api/visible/details'){
      const d=r.request().postDataJSON();calls.push(['details',d.ident]);const task=tasks.find(t=>t.external_id==='visible:id:'+d.ident);
      if(!task)return r.fulfill({status:409,json:{detail:'not found'}});
      task.source_text=d.instructions+'\n\nReference materials (names only):\n'+d.files.join('\n');return r.fulfill({json:{saved:true,task:task.id}});
    }
    if(pathname==='/api/visible/attachment-link'){
      const d=r.request().postDataJSON();calls.push(['link',d.name]);links.push({task:d.task,name:d.name,url:d.url});return r.fulfill({json:{saved:true}});
    }
    return r.fulfill({contentType:'text/html',body:'<html>Planner</html>'});
  });
  const teams=await context.newPage();await teams.goto(topURL);
  const planner=await context.newPage();await planner.goto('http://localhost:8000/');
  const frame=teams.frames().find(f=>f.url().includes('assignments.edu'));
  await frame.evaluate(()=>window.loaded);await frame.waitForFunction(id=>window.__slhPageResources?.get(id)?.complete,directId);
  const rows=[{ident:directId,title:'Direct lab'},{ident:cachedId,title:'Saved lab'},{ident:menuId,title:'Menu lab'}].map(r=>({...r,subject:'Test Course',due:'2026-10-10T18:00',status:'upcoming',grade:''}));
  const result=await sw.evaluate(async({rows,user,topURL})=>{
    const ts=await chrome.tabs.query({});const t=ts.find(t=>t.url===topURL),p=ts.find(t=>t.url==='http://localhost:8000/');
    await chrome.storage.session.set({settings:{tabId:t.id,localTab:p.id,uid:user.id,since:'2026-09-01',url:t.url}});
    return await bulkDetails({rows,account:user});
  },{rows,user,topURL});
  assert.equal(result.done,3,JSON.stringify(result));assert.equal(result.saved,3);
  assert.equal(result.fast,2,JSON.stringify(result));assert.equal(result.noCards,2);
  assert.equal(result.reused,1);
  assert.equal(await frame.evaluate(()=>window.cardsOpened),1);
  assert.equal(await frame.evaluate(()=>window.open===window.realOpen),true);
  assert.equal(documentViews,0);
  assert.deepEqual(calls,[['details',directId],['link','Lab.pdf'],['details',menuId],['link','Menu.docx']]);
  const retry=await sw.evaluate(async({rows,user})=>bulkDetails({rows,account:user}),{rows,user});
  assert.equal(retry.noCards,3,JSON.stringify(retry));assert.equal(retry.reused,3);
  assert.equal(await frame.evaluate(()=>window.cardsOpened),1);
  assert.equal(calls.length,4);
  console.log('Chromium: direct resources, previous-link reuse, menu URL capture without a viewer, and repeat import all passed');
 }finally{if(context)await context.close();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exit(1);});
