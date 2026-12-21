importScripts("resource-tools.js");
const {fileUrl: directFileUrl, safeUrl: isReferenceUrl, onlineUrl, norm: resourceNorm}=SLHResourceTools;
const local = "http://localhost:8000/";
const hosts = chrome.runtime
  .getManifest()
  .host_permissions.filter((s) => s.startsWith("https"))
  .map((s) => new URL(s).hostname);
const state = chrome.storage.session;
const alarm = "slh-sync";
async function planner(tabId, action, data = {}) {
  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId },
    func: async (action, data) => {
      if (location.origin !== "http://localhost:8000") return null;
      if(action==="material-state"){
        const r=await fetch("/api/state");
        if(!r.ok)return {failure:"material-state · HTTP "+r.status};
        const full=await r.json();
        if(full.me?.id!==data.uid||full.me?.role!=="student")return {failure:"Смена аккаунта"};
        return {tasks:(full.tasks||[]).filter(t=>String(t.external_id||"").startsWith("visible:id:")).map(t=>({id:t.id,external_id:t.external_id,title:t.title,source_text:t.source_text,deadline:t.deadline})),links:full.reference_links||[]};
      }
      const r = await fetch("/api/visible/" + action, {
        method: "POST",
        headers: { "X-Planner": "1", "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!r.ok) {
        const body = await r.json().catch(() => ({}));
        return {failure: action+" · HTTP "+r.status+(typeof body.detail === "string" ? " · "+body.detail : "")};
      }
      let result = await r.json();
      if (action === "account") {
        try {
          const full=await (await fetch("/api/state")).json();
          if(full.me?.id===result.id) for(const c of result.courses)
            c.team=full.courses.find(x=>x.id===c.id)?.external_id?.split(":").pop()?.toLowerCase();
        } catch {}
      }
      if (action === "sync" || action === "details" || action === "attachment" || action === "attachment-link" || action === "attachment-links"){clearTimeout(window.__slhRefreshTimer);window.__slhRefreshTimer=setTimeout(()=>document.dispatchEvent(new Event("slh-updated")),350);}
      return result;
    },
    args: [action, data],
  });
  if(result?.failure) throw Error("Ошибка сайта · "+result.failure);
  if (!result)
    throw Error(
      "Войди в Student Life Helper как студент. При смене аккаунта подключи заново.",
    );
  return result;
}
const semesterStart="2026-09-01";
function cutoff(value){
  return /^20\d\d-\d\d-\d\d$/.test(value||"")?value:semesterStart;
}
async function scan(tabId, classes, since) {
  let older=0, undated=0;
  const tab = await chrome.tabs.get(tabId);
  if (!tab.url || !["teams.microsoft.com","teams.cloud.microsoft"].includes(new URL(tab.url).hostname))
    throw Error("Открой вкладку Teams в браузере.");
  const frames = (await chrome.webNavigation.getAllFrames({ tabId })) || [];
  if (!frames.some(f=>f.frameId===0)) frames.unshift({frameId:0,url:tab.url});
  const results = [];
  const blocked = new Set(), failed = new Set();
  for (const frame of frames) {
    const {hostname, protocol} = new URL(frame.url);
    if (protocol !== "https:") continue;
    if (!hosts.some(h => h.startsWith("*.") ? hostname.endsWith(h.slice(1)) : hostname === h)) {
      if (/assign|edu|teams|onenote|office|microsoft/i.test(hostname)) blocked.add(hostname);
      continue;
    }
    try {
      const [a] = await chrome.scripting.executeScript({
        target: { tabId, frameIds: [frame.frameId] },
        files: ["reader.js"],
      });
      if (a?.result?.issue) failed.add(hostname + " · " + a.result.issue);
      else if (Array.isArray(a?.result?.rows)) results.push(a.result);
      else failed.add(hostname + " · скрипт не вернул данные (R14)");
    } catch (err) {
      const msg = String(err.message || err);
      const reason = /cannot access|permission|not allowed|access denied/i.test(msg)
        ? "Chrome запретил доступ. В настройках расширения разреши этот сайт и обнови Teams."
        : /frame.*(removed|not found)|No frame/i.test(msg)
          ? "страница перезагрузилась, повтори проверку"
          : msg.replace(/https?:\/\/\S+/g,"[URL]").slice(0,130);
      failed.add(hostname + " · " + reason);
    }
  }
  if (!results.length)
    throw Error("1.4 · " + ([...failed].join(" | ") || "Нет открытой страницы Teams") +
      (blocked.size ? " · вне разрешений " + [...blocked].join(", ") : ""));
  const norm = (s) =>
    s
      .normalize("NFKC").replace(/[\u200b-\u200f\ufeff]/g,"")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
  const unique = new Map();
  const checked = new Set(),
    empty = new Set();
  const code = (s) =>
    s
      .normalize("NFKC").replace(/[\u200b-\u200f\ufeff]/g,"")
      .replace(/\b(?:fall|spring|summer|winter|semester|term|group|year|autumn)[ _-]*\d{3,5}\b/gi," ")
      .replace(/\b20\d\d\b/g," ")
      .match(/(?:^|[^a-z])([a-z]{2,10})[\s_‐‑–—-]*(\d{3,5})(?!\d)/i)
      ?.slice(1)
      .join("")
      .toUpperCase();
  // Keep meaningful numbers and language-specific letters in course names.
  function courseName(raw) {
    return norm(raw.replace(/\+/g," plus ").replace(/#/g," sharp ").replace(/&/g," and "))
      .replace(/\b(?:fall|spring|winter|summer|autumn|term|semester|kbtu)\b/g," ")
      .replace(/\b(?:group|section|grp|stream)\s*[a-z]?\d+[a-z]?\b/g," ")
      .replace(/(?:^|\s)(?:группа|гр|поток)\s*\d+(?=\s|$)/gu," ")
      .replace(/\b20\d\d\b/g," ")
      .replace(/\b[a-z]{2,10} *\d{3,5}\b/g," ")
      .replace(/\s+/g," ").trim();
  }
  const catalog=classes.filter(c=>c.title!=="Teams · Unassigned").map(c=>({
    c,raw:norm(c.title),name:courseName(c.title),id:code(c.title)
  }));
  function matchNames(labels, subjectCode) {
    const matches=new Map();
    for(const raw of labels) {
      const n=courseName(raw);
      if(!n || /^(?:team|class|course|group|assignment|задание|предмет|курс)$/.test(n)) continue;
      for(const item of catalog) {
        if(!item.name || (subjectCode && item.id && subjectCode!==item.id))continue;
        const full=item.name, words=n.split(" ");
        let score=0;
        if(norm(raw)===item.raw)score=5;
        else if(n===full)score=4;
        else if(n.replaceAll(" ","")===full.replaceAll(" ","") && n.length>=5)score=3;
        else if(words.length>=2 && words.slice().sort().join(" ")===full.split(" ").sort().join(" "))score=3;
        else if(n.length>=6 && (" "+full+" ").includes(" "+n+" ") &&
          !full.split(" ").some(w=>/^(?:\d+|i{1,3}|iv|v)$/.test(w)&&!words.includes(w)))score=2;
        else if(/(?:…|\.\.\.)$/.test(raw) && n.length>=8 && full.startsWith(n))score=1;
        if(score)matches.set(item.c,Math.max(score,matches.get(item.c)||0));
      }
    }
    const best=Math.max(...matches.values());
    return [...matches].filter(([,s])=>s===best).map(([c])=>c);
  }
  let skipped = 0,
    partial = false;
  for (const part of results) {
    for (const k of part.checked || []) checked.add(k);
    for (const k of part.empty || []) empty.add(k);
    partial ||= !!part.partial;
    skipped += Math.max(0, part.candidates - part.rows.length);
    for (const x of part.rows) {
      if(!/^20\d\d-\d\d-\d\d(?:T|$)/.test(x.due||"")){undated++;skipped++;continue;}
      if(x.due.slice(0,10)<cutoff(since)){older++;skipped++;continue;}
      let label = x.subject || x.context || "";
      const subjectCode = code(label);
      const exact = classes.filter(
        (c) => label && norm(c.title) === norm(label),
      );
      const coded = classes.filter(
        (c) => subjectCode && code(c.title) === subjectCode,
      );
      const names = matchNames([...new Set([label,...(x.hints||[])])],subjectCode);
      const team = classes.filter(c=>x.team && c.team===x.team);
      const c = team.length===1 ? team[0] : x.ambiguous ? null : exact.length===1 ? exact[0] : coded.length===1 ? coded[0] :
          names.length===1 ? names[0] : null;
      const auto = subjectCode && !coded.length && !x.ambiguous && !/^[A-Z]{5,}20\d\d$/.test(subjectCode);
      const rowName = (x.row3 || (!x.ambiguous && label && label!==x.title && label.length>2 && !/^(?:due |turned in|returned|past due|completed|submitted|сдано|просрочено|\d+:)/i.test(label))) && typeof label==="string" ? label.trim().replace(/\s+/g," ").slice(0,100) : "";
      const subject = c?.title || rowName || (auto ? (subjectCode+" "+label.replace(new RegExp("^.*?"+subjectCode.replace(/(\d+)/,"[ _‐‑–—-]*$1"),"i"),"")).trim() : "Teams · Unassigned");
      const title = x.title;
      const key = x.ident
        ? "id:" + x.ident
        : JSON.stringify([x.team || norm(label || subject), title.toLowerCase()]);
      const prev = unique.get(key);
      if (prev?.status === "completed" && x.status !== "completed") continue;
      unique.set(key, {
        sourceLabel: label,
        via: x.row3 ? "Teams · row3Text" : team.length===1 ? "ID Teams" : coded.length===1 ? "Код курса" : c ? "Название" : "В Teams",
        matchKey: key,
        course: c?.id || 0,
        subject,
        title,
        grade: x.grade || "",grade_read:x.grade_read===true,max_points:x.max_points||"",due_is_group:x.due_is_group===true,
        due: x.due || prev?.due || "",
        status: x.status,
        ident: x.ident,
        link: x.link,
      });
    }
  }
  return {
    rows: [...unique.values()],older,undated,
    skipped,
    diagnostic: [
      "Страниц прочитано " + results.length + " из " + frames.length,
      "вкладок найдено " + Math.max(...results.map(r=>r.tabs || 0)),
      blocked.size ? "вне разрешений " + [...blocked].join(", ") : "",
      failed.size ? "ошибка чтения " + [...failed].join(", ") : ""
    ].filter(Boolean).join(" · "),
    checked: [...checked],
    empty: [...empty],
    partial,
  };
}
async function prepare(settings) {
  const currentUrl = (await chrome.tabs.get(settings.tabId)).url;
  if (!currentUrl || !settings.url) throw Error("Открой расширение на вкладке Teams и разреши доступ к этому сайту.");
  if (new URL(settings.url).origin !== new URL(currentUrl).origin)
    throw Error("Страница изменилась. Останови и подключи список заново.");
  const account = await planner(settings.localTab, "account");
  if (settings.uid && account.id !== settings.uid)
    throw Error("Смена аккаунта. Подключи заново.");
  if(account.subjectSync!==2)throw Error("Запущена старая версия сайта. Останови сервер и запусти START_WINDOWS.bat из папки с обновлённым server.py.");
  const data = await scan(settings.tabId, account.courses.filter(c=>usable(c.title)), settings.since);
  return { ...data, account };
}
async function stop() {
  await chrome.alarms.clear(alarm);
  await state.remove(["settings", "status", "draft", "detailProgress"]);
  await chrome.action.setBadgeText({ text: "" });
}
function usable(s) {
  return !!s?.trim() && !/^(?:teams[\s·:–—-]*)?unass?i(?:gn|ng|g)n?ed$/i.test(s.trim());
}
async function push(settings, rows, skipped) {
  const valid = rows.filter(row=>usable(row.subject) && row.due?.slice(0,10)>=cutoff(settings.since)).map(row=>({...row}));
  const labels=[...new Set(valid.filter(row=>!row.course).map(row=>row.subject))];
  if(labels.length){
    const resolved=await planner(settings.localTab,"resolve",{uid:settings.uid,subjects:labels});
    const ids=new Map(labels.map((label,i)=>[label,resolved.ids[i]]));
    for(const row of valid) if(!row.course) row.course=ids.get(row.subject);
  }
  if(valid.some(row=>!Number.isInteger(row.course)||row.course<0))
    throw Error("Сайт не выдал ID предмета. Импорт остановлен.");
  const result = valid.length
    ? await planner(settings.localTab, "sync", {
        uid: settings.uid,
        rows: valid.map(({matchKey,sourceLabel,via,...row})=>row),
      })
    : { created: 0, changed: 0 };
  if(valid.length && !result.verified)
    throw Error("Сайт не принял названия предметов. Обнови server.py и перезапусти сервер.");
  const status = {
    ...result,
    count: valid.length,
    skipped: skipped + rows.length - valid.length + (result.unassigned||0)+(result.excluded||0),
    when: Date.now(),
  };
  await state.set({ status });
  await chrome.action.setBadgeText({
    text: valid.length ? String(valid.length) : "?",
  });
  return status;
}
let busy = false;
async function handle(m) {
  if (m.action === "stop") return processAction(m);
  if (busy)
    throw Error("Идёт проверка трёх разделов. Подожди несколько секунд.");
  busy = true;
  try {
    return await processAction(m);
  } catch(e) {
    const {detailProgress}=await state.get("detailProgress");
    if(detailProgress?.running)await state.set({detailProgress:{...detailProgress,running:false,message:"Импорт остановлен · "+e.message}});
    throw e;
  } finally {
    busy = false;
  }
}
// Only observe new tabs explicitly opened by the selected Teams tab.
async function captureReferenceLink(tab,frameId,name){
  const created=new Set();
  const onCreated=t=>{if(t.openerTabId===tab.id)created.add(t.id);};
  chrome.tabs.onCreated.addListener(onCreated);
  try {
    const [clicked]=await chrome.scripting.executeScript({target:{tabId:tab.id,frameIds:[frameId]},world:"MAIN",args:[name],func:async(name)=>{
      const wait=ms=>new Promise(r=>setTimeout(r,ms));
      const matches=[...document.querySelectorAll('[aria-label="Reference materials"] [data-test="attachment"]')].filter(b=>(b.title||b.textContent.trim())===name);
      if(matches.length!==1)return false;
      const boundary=matches[0].closest('[aria-label="Reference materials"]');
      let menu=null;
      for(let node=matches[0];node && node!==boundary;node=node.parentElement){
        const buttons=node.querySelectorAll('[data-test="attachment-options-button"]');
        const attachments=node.querySelectorAll('[data-test="attachment"]');
        if(attachments.length>1 || buttons.length>1)break;
        if(buttons.length===1){menu=buttons[0];break;}
      }
      if(!menu && boundary?.querySelectorAll('[data-test="attachment"]').length===1){const buttons=boundary.querySelectorAll('[data-test="attachment-options-button"]');if(buttons.length===1)menu=buttons[0];}
      if(!menu)return false;menu.click();
      const find=pattern=>[...document.querySelectorAll('[role="menuitem"],[role="menuitemradio"],button')].find(e=>e.getClientRects().length && pattern.test((e.innerText||e.getAttribute('aria-label')||'').trim()));
      const poll=async pattern=>{for(let i=0;i<25;i++){const e=find(pattern);if(e)return e;await wait(150);}return null;};
      const office=/\.docx?$/i.test(name)?/^Word for the web$/i:/\.xlsx?$/i.test(name)?/^Excel for the web$/i:/\.pptx?$/i.test(name)?/^PowerPoint for the web$/i:null;
      let target=null;
      if(office){
        const first=await poll(/^Open in(?:…|\.\.\.)?$|^Open online$|^Word for the web$|^Excel for the web$|^PowerPoint for the web$/i);
        if(first&&/^Open in/i.test((first.innerText||first.getAttribute('aria-label')||'').trim())){
          first.click();target=await poll(office);
        }else if(first)target=first;
      }else target=await poll(/^Open online$/i);
      if(!target)return {clicked:false,url:""};
      const clickOnline=()=>{target.click();return true;};
      if(window.__slhPageResources)return window.__slhPageResources.capture(name,clickOnline);
      return {clicked:clickOnline(),url:""};
    }});
    if(!clicked?.result?.clicked)throw Error("Online menu not found");
    if(onlineUrl(clicked.result.url,name)&&created.size===0)return {url:clicked.result.url,fast:true};
    let last='',stable=0;
    for(let i=0;i<50;i++){
      if(created.size>1)throw Error("Multiple tabs opened; link not saved");
      if(created.size===1){const id=[...created][0];const t=await chrome.tabs.get(id).catch(()=>null);const url=t?.url||'';const pending=t?.pendingUrl||url;
        if(onlineUrl(pending,name)){await chrome.tabs.remove(id);return {url:pending,fast:false};}
        if(t?.status==='complete' && isReferenceUrl(url)){stable=url===last?stable+1:0;last=url;if(stable>=3){await chrome.tabs.remove(id);return {url,fast:false};}}
      }
      await new Promise(r=>setTimeout(r,400));
    }
    throw Error("Online link not detected; opened tab left for manual inspection");
  }finally{chrome.tabs.onCreated.removeListener(onCreated);}
}
// Ask only for records corresponding to the imported IDs, from assignment frames.
function assignmentFrame(f){try{return new URL(f.url).protocol==="https:"&&hosts.some(h=>h.startsWith("*.")?new URL(f.url).hostname.endsWith(h.slice(1)):new URL(f.url).hostname===h)&&/assign/i.test(new URL(f.url).hostname);}catch{return false;}}
async function readPageRecords(tabId,ids){
  const out=new Map();
  const frames=await chrome.webNavigation.getAllFrames({tabId})||[];
  for(const f of frames.filter(assignmentFrame)){
    const [r]=await chrome.scripting.executeScript({target:{tabId,frameIds:[f.frameId]},world:"MAIN",args:[ids],func:ids=>window.__slhPageResources?.getMany(ids)||[]}).catch(()=>[]);
    for(const record of r?.result||[]){
      const old=out.get(record.id);
      if(!old||record.complete&&!old.complete)out.set(record.id,record);
    }
  }
  return out;
}
async function fastReferenceLink(tabId,frameId,name,ident){
  const [r]=await chrome.scripting.executeScript({target:{tabId,frameIds:[frameId]},world:"MAIN",args:[name,ident],func:(name,ident)=>{
    const t=globalThis.SLHResourceTools;
    const matches=[...document.querySelectorAll('[aria-label="Reference materials"] [data-test="attachment"]')].filter(e=>(e.title||e.textContent.trim())===name);
    if(matches.length!==1)return [];
    const e=matches[0], urls=[e,...e.querySelectorAll('a[href]')].flatMap(x=>[x.getAttribute('href'),x.getAttribute('data-web-url')]);
    const record=window.__slhPageResources?.get(ident);
    for(const item of record?.resources||[])if(t?.norm(item.name)===t?.norm(name))urls.push(item.url);
    // React attachment props can expose the file URL even when rendered as a button.
    // Inspect only the attachment's own props and explicit resource fields.
    if(t)for(let node=e,i=0;node&&i<3&&!node.matches('[aria-label="Reference materials"]');node=node.parentElement,i++){
      const inspect=p=>{
        if(!p||typeof p!=="object")return;
        for(const v of [p,p.resource,p.attachment,p.file,p.item,p.referenceMaterial]){
          const res=t.resource(v);if(res&&t.norm(res.name)===t.norm(name))urls.push(res.url);
        }
      };
      for(const k of Object.keys(node)){
        if(k.startsWith('__reactProps$'))inspect(node[k]);
        if(k.startsWith('__reactFiber$')){
          let f=node[k];
          for(let j=0;j<5&&f;j++,f=f.return)inspect(f.memoizedProps);
        }
      }
    }
    return [...new Set(urls.filter(Boolean))];
  }}).catch(()=>[]);
  const urls=new Set((r?.result||[]).filter(u=>directFileUrl(u,name)));
  return urls.size===1?[...urls][0]:null;
}
async function dismissMenus(tabId,frameId){
  await chrome.scripting.executeScript({target:{tabId,frameIds:[frameId]},func:()=>{
    const menu=document.querySelector('[role="menu"]');if(menu){(document.activeElement||menu).dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',code:'Escape',bubbles:true}));}
  }}).catch(()=>{});
}
async function importDetail(tab,frameId,localTab,uid,detail,existing=new Map(),knownResources=[],stopCheck=null){
    const result=await planner(localTab,"details",{uid:uid,...detail});
    if(!result.saved || !result.task)throw Error("SLH did not confirm assignment save");
    let saved=0, fast=0, reused=0, failures=[], pending=[];
    for(const name of detail.files) {
      if(stopCheck&&await stopCheck()){failures.push("Import stopped");break;}
      try {
        const known=knownResources.find(r=>r.name===name&&directFileUrl(r.url,name))?.url;
    
        if(known===existing.get(name)&&known){saved++;reused++;continue;}
        const direct=known||(frameId!=null?await fastReferenceLink(tab.id,frameId,name,detail.ident):null);
        const captured=direct?{url:direct,fast:true}:frameId!=null?await captureReferenceLink(tab,frameId,name):null;
        if(!captured)throw Error("No verified online link");
        pending.push({name,url:captured.url,fast:captured.fast});
      }catch(e){failures.push(name+": "+e.message);}
      if(frameId!=null)await dismissMenus(tab.id,frameId);
    }
    if(pending.length){
      try{
        const ack=pending.length===1?await planner(localTab,"attachment-link",{uid,task:result.task,name:pending[0].name,url:pending[0].url}):await planner(localTab,"attachment-links",{uid,task:result.task,links:pending.map(({name,url})=>({name,url}))});
        if(!ack.saved)throw Error("SLH did not confirm link save");
        saved+=pending.length;fast+=pending.filter(r=>r.fast).length;
      }catch(e){failures.push("Saving links: "+e.message);}
    }
    return {task:result.task,files:detail.files,saved,fast,reused,found:detail.files.length,failures,message:"Импортировано: "+detail.title+" · файлов: "+saved+"/"+detail.files.length+" · без открытия: "+fast+" · уже сохранено: "+reused+(failures.length?" · "+failures.join("; "):"")};
}
const rowSignature=r=>JSON.stringify([r.ident,r.subject,r.title,r.status,r.due,r.grade]);
function previousFileNames(task){
  const marker="Reference materials (names only):\n";
  const text=String(task?.source_text||"");
  const start=text.lastIndexOf(marker);
  if(start<0)return null;
  const names=text.slice(start+marker.length).split("\n").map(x=>x.trim()).filter(Boolean);
  return names.length&&names.length<=100&&new Set(names).size===names.length?names:null;
}
function cachedMaterial(row,task,links,entry,force,now=Date.now()){
  if(force||!task)return null;
  if(entry){
    const ttl=row.status==="completed"?7*86400000:86400000;
    if(entry.task===task.id&&entry.signature===rowSignature(row)&&now-entry.at<ttl&&Array.isArray(entry.files)&&entry.files.every(n=>isReferenceUrl(links.get(n))))return entry.files;
    return null;
  }
  // Bootstrap from previous SLH versions when their saved attachment list is complete.
  const names=previousFileNames(task);
  return names?.every(n=>isReferenceUrl(links.get(n)))?names:null;
}
function verifiedDetail(detail,row){
  if(!detail?.title)return false;
  const norm=v=>String(v||'').normalize('NFKC').replace(/[\u200b-\u200f\ufeff]/g,'').replace(/[‐‑–—]/g,'-').replace(/\s+/g,' ').trim().toLowerCase();
  const title=norm(detail.title), expected=norm(row.title);
  const id=String(row.ident||'').toLowerCase();
  if(detail.ident)return !!id&&detail.ident.toLowerCase()===id;
  if(id && (detail.urlIds||[]).some(v=>v.toLowerCase()===id)&&title===expected)return true;
  return title===expected && !detail.ident && !detail.urlIds?.length;
}
async function returnToList(tabId,frameId){
  const run=async func=>{const frames=await chrome.webNavigation.getAllFrames({tabId});for(const f of frames.filter(assignmentFrame)){const [r]=await chrome.scripting.executeScript({target:{tabId,frameIds:[f.frameId]},func}).catch(()=>[]);if(r?.result)return true;}return false;};
  const isList=()=>!document.querySelector('[data-test="assignment-title"]')&&!!document.querySelector('[data-test="assignment-card"],[role="tab"]');
  const waitList=async()=>{for(let i=0;i<24;i++){if(await run(isList))return true;await new Promise(r=>setTimeout(r,400));}return false;};
  if(await run(isList))return true;
  const clicked=await run(()=>{const b=[...document.querySelectorAll('button,[role="button"],a')].find(e=>e.getClientRects().length&&[e.getAttribute('aria-label'),e.title,e.innerText,e.getAttribute('data-test'),e.getAttribute('data-testid')].some(v=>/^(?:go[ -]?)?back(?:[ -](?:button|to[ -]assignments|to[ -]list))?$|^assignment[s]?[ -]back[ -]button$|^назад$/i.test((v||'').trim())));if(b){b.click();return true;}return false;});
  if(clicked&&await waitList())return true;
  // Use the iframe's own history, not the top-level Teams tab.
  await run(()=>{if(document.querySelector('[data-test="assignment-title"]')&&history.length>1){history.back();return true;}return false;});
  return waitList();
}
async function trustedFrameClick(tabId,frame,point){
  const target={tabId};
  await chrome.debugger.attach(target,'1.3');
  try{
    const send=(method,params={})=>chrome.debugger.sendCommand(target,method,params);
    const {frameTree}=await send('Page.getFrameTree');
    const all=[];function walk(t){all.push(t.frame);for(const c of t.childFrames||[])walk(c);}walk(frameTree);
    const matches=all.filter(f=>f.url===frame.url);
    if(matches.length!==1)throw Error('Frame coordinate mapping ambiguous');
    let x=point.x,y=point.y;
    if(matches[0].parentId){const owner=await send('DOM.getFrameOwner',{frameId:matches[0].id});const {model}=await send('DOM.getBoxModel',{backendNodeId:owner.backendNodeId});x+=model.content[0];y+=model.content[1];}
    await send('Input.dispatchMouseEvent',{type:'mouseMoved',x,y});
    await send('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',clickCount:1});
    await send('Input.dispatchMouseEvent',{type:'mouseReleased',x,y,button:'left',clickCount:1});
  }finally{await chrome.debugger.detach(target).catch(()=>{});}
}
async function bulkDetails(prepared,force=false,automatic=false){
  const {settings}=await state.get("settings");
  if(!settings)throw Error("Сначала включи синхронизацию списка заданий.");
  const {rows,account}=prepared||await prepare(settings);
  if(!prepared)await push(settings,rows,0);
  const tab=await chrome.tabs.get(settings.tabId);
  let queue=rows.filter(r=>usable(r.subject)&&r.ident&&r.due?.slice(0,10)>=cutoff(settings.since));
  const snapshot=await planner(settings.localTab,"material-state",{uid:account.id});
  const tasks=new Map(snapshot.tasks.map(t=>[t.external_id,t]));
  queue=queue.filter(r=>tasks.has("visible:id:"+r.ident));
  const links=new Map();
  for(const item of snapshot.links){if(!links.has(item.task))links.set(item.task,new Map());links.get(item.task).set(item.name,item.url);}
  const cacheKey="materialCacheV1:"+account.id+":"+account.login;
  const cache=(await chrome.storage.local.get(cacheKey))[cacheKey]||{};
  const attemptsKey=cacheKey+":attempts";
  const attempts=(await chrome.storage.local.get(attemptsKey))[attemptsKey]||{};
  const stopped=async()=>!(await state.get("settings")).settings;
  const saveCache=async(row,result)=>{
    if(result.failures.length)return;
    cache[row.ident]={signature:rowSignature(row),task:result.task,files:result.files,at:Date.now()};
    const entries=Object.entries(cache).sort((a,b)=>b[1].at-a[1].at).slice(0,2000);
    await chrome.storage.local.set({[cacheKey]:Object.fromEntries(entries)});
  };
  if(automatic){
    queue=queue.filter(r=>{const task=tasks.get("visible:id:"+r.ident);return cachedMaterial(r,task,links.get(task.id)||new Map(),cache[r.ident],false)===null;}).sort((a,b)=>(attempts[a.ident]||0)-(attempts[b.ident]||0)).slice(0,3);
    if(!queue.length)return {done:0,total:0};
  }
  const pageRecords=await readPageRecords(tab.id,queue.map(r=>r.ident));
  let done=0, saved=0, fast=0, reused=0, skipped=0, noCards=0, found=0, failures=[];
  const message=()=>`Задания: ${done}/${queue.length} · ссылок ${saved}/${found}\nБез открытия файла: ${fast} · уже сохранено: ${reused}\nБез открытия карточки: ${noCards} · ошибок: ${failures.length}`;
  const report=async(running,title="")=>{const p={running,done,total:queue.length,saved,fast,reused,skipped,noCards,found,failures,message:message()+(title?"\n"+title:"")+(!running&&failures.length?"\n"+failures.join("\n"):"")};await state.set({detailProgress:p});return p;};
  await report(true);
  for(const row of queue){
    if(!(await state.get("settings")).settings){failures.push("Импорт остановлен");break;}
    await report(true,row.title);
    if(automatic){attempts[row.ident]=Date.now();await chrome.storage.local.set({[attemptsKey]:Object.fromEntries(Object.entries(attempts).sort((a,b)=>b[1]-a[1]).slice(0,2000))});}
    const task=tasks.get("visible:id:"+row.ident), existing=force?new Map():links.get(task?.id)||new Map();
    const record=pageRecords.get(String(row.ident).toLowerCase());
    const cached=cachedMaterial(row,task,existing,cache[row.ident],force);
    const mismatch=cached&&record&&(record.complete&&(record.resources.length!==cached.length||record.resources.some(r=>!cached.includes(r.name)||existing.get(r.name)!==r.url))||record.resources.length===0&&cached.length>0);
    if(cached&&!mismatch){
      done++;skipped++;noCards++;saved+=cached.length;found+=cached.length;reused+=cached.length;
      if(!cache[row.ident])await saveCache(row,{task:task.id,files:cached,failures:[]});
      continue;
    }
    const matchingTitle=record&&resourceNorm(record.title).startsWith(resourceNorm(row.title))&&
      (record.title.length===row.title.length||row.title.length===100);
    // For quick material import, a complete resource collection with the exact
    // assignment ID is enough. Preserve any existing instructions and deadline
    // when the list response has no detailed fields. Full recheck reads the card.
    if(!force&&matchingTitle&&record.complete&&task){
      try{
        const names=record.resources.map(x=>x.name);
        let result;
        if(record.instructions!==null||record.resources.length===0){
          const detail={ident:row.ident,title:record.title,instructions:record.instructions??"",files:names,due:record.due||"",grade:row.grade||"",grade_read:row.grade_read===true,max_points:row.max_points||"",instructions_read:record.instructions!==null,referencesRead:true};
          result=await importDetail(tab,null,settings.localTab,account.id,detail,existing,record.resources,stopped);
        }else{
          // No details endpoint call here: the previous source text and exact
          // deadline must not be overwritten by an incomplete list response.
          result={task:task.id,files:names,saved:0,fast:0,reused:0,found:names.length,failures:[]};
          for(const r of record.resources){
            if(!directFileUrl(r.url,r.name))throw Error("Unverified resource URL");
            if(existing.get(r.name)===r.url){result.reused++;result.saved++;continue;}
            const ack=await planner(settings.localTab,"attachment-link",{uid:account.id,task:task.id,name:r.name,url:r.url});
            if(!ack.saved)throw Error("SLH did not confirm link save");
            result.saved++;result.fast++;
          }
        }
        if(result.failures.length)throw Error(result.failures.join("; "));
        done++;noCards++;saved+=result.saved;fast+=result.fast;reused+=result.reused;found+=result.found;
        await saveCache(row,result);continue;
      }catch{/* Fall back to the verified card when the direct path cannot save. */}
    }
    let frameId, opened=false;
    try{
      let detail, observed, last="card not found";
      // Use a real pointer click via Chrome DevTools, including React pointer handlers.
      for(const mode of ["card","keyboard","pointer"]){
        const frames=await chrome.webNavigation.getAllFrames({tabId:tab.id});
        for(const frame of frames.filter(assignmentFrame)){
          const [r]=await chrome.scripting.executeScript({target:{tabId:tab.id,frameIds:[frame.frameId]},args:[row.ident,row.status,mode],func:async(id,status,mode)=>{
            const wait=ms=>new Promise(r=>setTimeout(r,ms));
            const visible=e=>e&&e.getClientRects().length&&!e.closest('[hidden],[aria-hidden="true"]');
            const label={upcoming:/^Upcoming/i,past:/^Past due/i,completed:/^Completed/i}[status];
            if(document.querySelector('[data-test="assignment-title"]'))return {already:true};
            const tabs=[...document.querySelectorAll('[role="tab"],button,[role="button"]')];
            const t=tabs.find(e=>visible(e)&&label?.test((e.innerText||e.getAttribute('aria-label')||'').trim()));
            if(t&&t.getAttribute('aria-selected')!=='true'){t.click();await wait(1000);}
            const get=()=>[...document.querySelectorAll('[data-test="assignment-card"]')].find(e=>e.id.toLowerCase()===id.toLowerCase()&&visible(e));
            let card=get();
            if(!card){let area=document.querySelector('[data-test="assignment-card"]')?.parentElement;while(area&&!(area.scrollHeight>area.clientHeight+10&&/auto|scroll/.test(getComputedStyle(area).overflowY)))area=area.parentElement;
              if(area){area.scrollTop=0;for(let i=0;i<100;i++){await wait(200);card=get();if(card||area.scrollTop+area.clientHeight>=area.scrollHeight-2)break;area.scrollTop+=Math.max(100,area.clientHeight*.7);}}}
            if(!card)return null;
            card.scrollIntoView({block:'center',inline:'center'});await wait(mode==="pointer"?200:80);
            const title=card.querySelector('[data-test="assignment-card-title-all-up-view"]');
            const target=mode==='card'?card:(title?.closest('button,a,[role="button"]')||title||card);
            if(mode==='keyboard'){card.focus();for(const type of ['keydown','keyup'])card.dispatchEvent(new KeyboardEvent(type,{key:'Enter',code:'Enter',bubbles:true,cancelable:true}));return {clicked:true};}
            if(mode==='card'){card.click();return {clicked:true};}
            const rect=target.getBoundingClientRect();return {x:rect.left+rect.width/2,y:rect.top+rect.height/2,clicked:false};
          }}).catch(()=>[]);
          if(!r?.result)continue;frameId=frame.frameId;opened=true;
          if(!r.result.clicked&&!r.result.already){
            try{await trustedFrameClick(tab.id,frame,r.result);}catch(e){last='Pointer: '+e.message;continue;}
          }
          for(let i=0;i<24&&!detail;i++){
            await new Promise(r=>setTimeout(r,i<8?150:400));
            const fs=await chrome.webNavigation.getAllFrames({tabId:tab.id});
            for(const f of fs.filter(assignmentFrame)){
              const [d]=await chrome.scripting.executeScript({target:{tabId:tab.id,frameIds:[f.frameId]},files:['details.js']}).catch(()=>[]);
              if(d?.result?.title)observed=d.result;
              if(verifiedDetail(d?.result,row)){detail=d.result;frameId=f.frameId;break;}
            }
            if(observed&&!detail)break;
          }
          if(detail||observed)break;
        }
        if(detail||observed)break;
      }
      if(!detail)throw Error('Assignment identity not verified; expected '+row.ident+'; observed '+(observed?JSON.stringify({title:observed.title,id:observed.ident,ids:observed.urlIds}):last+' / no detail title'));
      const [fresh]=await chrome.scripting.executeScript({target:{tabId:tab.id,frameIds:[frameId]},files:["details.js"]});
      if(!verifiedDetail(fresh?.result,row))throw Error("Assignment changed");
      const verifiedExisting=new Map();
      const result=await importDetail(tab,frameId,settings.localTab,account.id,{...fresh.result,ident:row.ident},verifiedExisting,[],stopped);
      done++;saved+=result.saved;fast+=result.fast;reused+=result.reused;found+=result.found;
      if(result.failures.length)failures.push(...result.failures.map(f=>row.title+": "+f));
      // Do not cache an empty list unless the Reference materials section was positively read.
      if(fresh.result.files.length||fresh.result.referencesRead)await saveCache(row,result);
    }catch(e){failures.push(row.title+": "+e.message);}
    finally{if(opened && !await returnToList(tab.id,frameId)){failures.push("Could not restore assignment list; batch stopped safely");break;}}
    await report(true);
  }
  return report(false);
}
async function processAction(m) {
  if(m.action === "bulk-details") return bulkDetails(undefined,!!m.force);
  if(m.action === "details") {
    const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
    const p=(await chrome.tabs.query({url:"http://localhost/*"})).find(t=>t.url?.startsWith(local));
    if(!p)throw Error("Открой планировщик и войди как студент.");
    const frames=await chrome.webNavigation.getAllFrames({tabId:tab.id});
    let detail, frameId;
    for(const f of frames||[]){
      if(!assignmentFrame(f))continue;
      const [r]=await chrome.scripting.executeScript({target:{tabId:tab.id,frameIds:[f.frameId]},files:["details.js"]});
      if(r?.result?.title){detail=r.result;frameId=f.frameId;break;}
    }
    if(!detail)throw Error("Открой конкретное задание Teams.");
    const account=await planner(p.id,"account");
    if(!detail.ident){
      const snapshot=await planner(p.id,"material-state",{uid:account.id});
      const candidates=snapshot.tasks.filter(t=>(detail.urlIds||[]).some(id=>"visible:id:"+id.toLowerCase()===t.external_id.toLowerCase())&&resourceNorm(t.title)===resourceNorm(detail.title));
      if(candidates.length===1)detail.ident=candidates[0].external_id.slice("visible:id:".length);
    }
    return importDetail(tab,frameId,p.id,account.id,detail);

  }

  if (m.action === "stop") {
    await stop();
    return {};
  }
  if (m.action === "preview") {
    const [t] = await chrome.tabs.query({ active: true, currentWindow: true });
    const tabs = await chrome.tabs.query({ url: "http://localhost/*" });
    const p = tabs.find((a) => a.url?.startsWith(local));
    if (!p) throw Error("Открой http://localhost:8000 и войди в планировщик.");
    const settings = {
      tabId: t.id,
      localTab: p.id,
      since: cutoff(m.since),
      url: t.url,
    };
    const data = await prepare(settings);
    settings.uid = data.account.id;
    await state.set({ draft: { settings, ...data } });
    return data;
  }
  if (m.action === "start") {
    const { draft } = await state.get("draft");
    if (!draft) throw Error("Повтори проверку.");
    const { settings, rows, skipped } = draft;
    if(draft.account?.subjectSync!==2 || !settings.since)throw Error("Повтори проверку в версии 2.0.");
    await stop();
    const status = await push(settings, rows, skipped);
    await state.set({ settings });
    await chrome.alarms.create(alarm, { periodInMinutes: 1 });
    return bulkDetails({rows,account:draft.account});
  }
  const { settings } = await state.get("settings");
  if (!settings) throw Error("Сначала подключи вкладку.");
  const { rows, skipped } = await prepare(settings);
  const current = (await state.get("settings")).settings;
  if (!current || current.tabId !== settings.tabId) return {};
  const status=await push(settings, rows, skipped);
  if(m.action==="now"&&!m.listOnly)return bulkDetails({rows,account:await planner(settings.localTab,"account")});
  if(m.automatic){
    const last=(await state.get("lastAutoMaterials")).lastAutoMaterials||0;
    if(Date.now()-last>=300000){
      await state.set({lastAutoMaterials:Date.now()});
      return bulkDetails({rows,account:await planner(settings.localTab,"account")},false,true);
    }
  }
  return status;
}
chrome.runtime.onMessage.addListener((m, s, send) => {
  handle(m)
    .then(send)
    .catch((e) => send({ error: e.message }));
  return true;
});
chrome.alarms.onAlarm.addListener(async (a) => {
  if (a.name !== alarm || busy) return;
  try {
    await handle({ action: "now",listOnly:true,automatic:true });
  } catch (e) {
    await state.set({ status: { error: e.message } });
    await chrome.action.setBadgeText({ text: "!" });
  }
});
chrome.tabs.onRemoved.addListener(async (id) => {
  const { settings, draft } = await state.get(["settings", "draft"]);
  if (settings && [settings.tabId, settings.localTab].includes(id))
    await stop();
  if (draft && [draft.settings.tabId, draft.settings.localTab].includes(id))
    await state.remove("draft");
});
