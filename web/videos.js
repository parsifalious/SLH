// Ordered from specific assignment topics to broader course introductions.
const studyVideos = [
  [/github actions/i,"BQrohJ3PT7I","GitHub Actions"],
  [/huawei ict competition|соревновани[ея] huawei/i,"3fgdVghy-3A","Huawei ICT Competition · Preparation"],
  [/pull requests?|пул[ -]?реквест/i,"nCKdihvneS0","GitHub · Pull requests"],
  [/docker[ -]compose/i,"SXwC9fSwct8","Docker Compose"],
  [/\bbash\b|shell script/i,"tK9Oc6AEnR4","Bash scripting"],
  [/\bpython\b.*\b(class(es)?|oop|instances?)\b|классы.*python/i,"ZDa-Z5JzLYM","Python · Classes and instances"],
  [/isolation levels?|transaction isolation|уровн.{0,4} изоляци/i,"G8wDjV0N9tk","PostgreSQL · Transaction isolation"],
  [/database normalization|normal forms?|нормализац.*(?:бд|баз)/i,"Gn_ilvuUMUM","Database normalization"],
  [/\b(systemctl|systemd)\b/i,"5JVBpXiYMKo","Linux · systemctl"],
  [/chmod|chown|file permissions|права доступа/i,"4e669hSjaX8","Linux · File and directory permissions"],
  [/window functions?|dense_rank|оконн.{0,5} функц/i,"9ybVbdQ9Z5k","PostgreSQL · Window functions"],
  [/postgres.*index|\b(indexes|indices|reindex)\b|индекс[ыа]|индексац/i,"C3GGR4f8CLk","PostgreSQL · Indexes"],
  [/\bjoins?\b|соединение таблиц/i,"9yeOJ0ZMUYw","SQL · Joins"],
  [/\bhcia\b.*datacom|datacom.*hcia/i,"4yCeJLa_aEU","Huawei · HCIA Datacom"],
  [/gitlab.{0,20}(?:pipeline|ci)|ci[ /-]?cd/i,"qP8kir2GUgo","GitLab · CI/CD"],
  [/\bdocker\b|докер/i,"pg19Z8LL06w","Docker · Getting started"],
  [/mlops/i,"6gdrwFMaEZ0","MLOps · Google Cloud"],
  [/github collaboration|collaboration (?:on|with) github/i,"jLWZaFzPS6Q","GitHub · Collaboration"],
  [/\bgit(hub)?\b/i,"RGOj5yH7evk","Git and GitHub"],
  [/фромм|fromm|иметь или быть/i,"WhSBNpD2yRQ","Эрих Фромм · Иметь или быть?"],
  [/дюркгейм|durkheim/i,"z9W0GQvONKc","Émile Durkheim"],
  [/networking|computer networks|tcp\/ip|компьютерн.{0,4} сет/i,"fQbBPa0ADvs","Computer networking"],
  [/\bpython\b|programming principles|питон/i,"rfscVS0vtbw","Python · Fundamentals"],
  [/sql|databases?|баз[аы] данных/i,"HXV3zeQKqGY","SQL · Database fundamentals"],
  [/open[ -]?source|открыт.{0,5} исходн/i,"mklEhT_RLos","Open source · First contribution"],
  [/\blinux\b|system administration|\brhel\b|infs1402|системное администрирование/i,"6WatcfENsOU","Linux · Fundamentals"],
  [/devops/i,"j5Zsa_eOXeY","DevOps engineering"],
  [/cloud computing|облачн.{0,5} вычисл/i,"KaCyfQ7luVY","Public cloud"],
  [/information systems|информационн.{0,4} систем/i,"5KfaSypwJMY","Information systems"],
  [/философ|philosophy/i,"1A_CAkYt3GY","Crash Course · What is philosophy?"],
  [/presentation|презентац/i,"0Vjh5d5rez0","TED · Presentation skills"],
];
function youtubeId(raw) {
  try {
    const u=new URL(raw);
    if(u.protocol!=="https:")return "";
    const host=u.hostname.replace(/^(www|m)\./,"");
    const id=host==="youtu.be"?u.pathname.slice(1):
      ["youtube.com","youtube-nocookie.com"].includes(host)?
      (u.pathname==="/watch"?u.searchParams.get("v"):u.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/)?.[1]):"";
    return /^[a-zA-Z0-9_-]{11}$/.test(id||"")?id:"";
  } catch {return "";}
}
function cleanTopic(text=""){
  return text.normalize("NFKC")
    .replace(/https?:\/\/\S+|\S+@\S+\.\S+/gi," ")
    .replace(/^(?:(?:sis|siw|lab(?:oratory)?(?: work)?|assignment|homework|hw|week|quiz|task|lecture|chapter|module|задание|лекция|лабораторная(?: работа)?|срс|неделя)\s*(?:no\.?|#|№)?\s*\d*(?:\.\d+)?\s*[:.\-–—)]*\s*)+/i,"")
    .replace(/^(?:bonus points?|extra credit|final project|presentation|презентация)\s*[:–—-]\s*/i,"")
    .replace(/\s+/g," ").trim();
}
function topicPlan(x,subject){
  const title=cleanTopic(x.title);
  const summary=cleanTopic((x.description||x.source_text||"").split(/[\n.!?]/)[0]).slice(0,110).trim();
  const course=subject.replace(/^[a-z]{2,10}[ -]?\d{3,5}\b[ :_-]*/i,"")
    .split(/\b(?:fall|spring|summer|winter|group|section|20\d\d|\d\d[-/]\d\d)\b|(?:осень|весна|группа|семестр)/i)[0]
    .replace(/[ _-]+$/,"").trim();
  const generic=s=>!s||!/[\p{L}]/u.test(s)||/^(?:(?:final|midterm|bonus|extra|term|group|individual|practical|project|report|test|exam|video[s]?|presentation|work|homework|quiz|review|practice|submission|зачет|экзамен|отчет|проект|видео|презентация|защита|итоговый|работа|баллы|\d+)[\s:.-]*)+$/i.test(s);
  const topic=generic(title)?(generic(summary)?"":summary):title;
  const db=/database|sql|базы данных/i.test(course+" "+topic);
  const linux=/linux|system administration|rhel/i.test(course+" "+topic);
  const open=/open[ -]source|github/i.test(course+" "+topic);
  let focus=topic;
  if(db && /^(?:normalization|нормализация)$/i.test(topic))focus="database normalization";
  if(open && /collaborative project/i.test(topic))focus="open source project structure README license contributing";
  if(/huawei ict competition/i.test(topic))focus="Huawei ICT Competition preparation";
  const specific=studyVideos.slice(0,studyVideos.findIndex(v=>v[1]==="fQbBPa0ADvs"));
  let hit=null;
  for(const [rx,id,label] of specific){
    if(!rx.test(focus))continue;
    if(["C3GGR4f8CLk","9yeOJ0ZMUYw"].includes(id)&&!db)continue;
    if(id==="4e669hSjaX8"&&!linux&&!/chmod|chown/i.test(topic))continue;
    if(id==="jLWZaFzPS6Q"&&!open)continue;
    if(id==="pg19Z8LL06w"&&!/^(?:intro(?:duction)? to )?docker(?: basics)?$/i.test(topic))continue;
    if(id==="6gdrwFMaEZ0"&&!/google cloud|gcp|^mlops$/i.test(topic))continue;
    if(id==="RGOj5yH7evk"&&!/^git(?: and github)?(?: basics)?$/i.test(topic))continue;
    hit={id,label};break;
  }
  if(!hit&&focus){
    const direct=/^(?:python|devops|sql|linux|networking|information systems|cloud computing|open source|philosophy|философия|computer networks)(?: basics| fundamentals)?$/i;
    if(direct.test(focus)){
      const entry=studyVideos.find(([rx])=>rx.test(focus));
      if(entry)hit={id:entry[1],label:entry[2]};
    }
  }
  return {hit};
}
function videoRow(id,label,source){
  if(!/^[\w-]{11}$/.test(id))return "";
  return `<div class="ytRow"><button type="button" class="ytPlay" data-video="${id}" aria-expanded="false"><span aria-hidden="true">▶</span>
    <span><small>${h(source)}</small><b>${h(label)}</b></span></button>
    ${link("https://www.youtube.com/watch?v="+id,t("ytOpen"))}</div>`;
}
function studyPanel(x) {
  const {hit}=topicPlan(x,find("courses",x.course).title||"");
  const matches=new Map();
  for(const line of (x.videos||"").split("\n")){
    const [label,url]=line.split("|"),id=youtubeId(url?.trim());
    if(id)matches.set(id,videoRow(id,label.trim(),t("videos")));
  }
  if(hit&&!matches.has(hit.id))matches.set(hit.id,videoRow(hit.id,hit.label,t("byTask")));
  return `<section class="ytBox"><div class="ytTop"><strong>${t("studySearch")}</strong>
    <a class="ytExternal" target="_blank" rel="noopener noreferrer" hidden>${t("ytSearch")} ↗</a></div>
    <div class="ytTools"><input type="search" maxlength="140" aria-label="${t("ytTopic")}" placeholder="${t("ytTopic")}" autocomplete="off" value="">
    <button class="secondary ytFind" type="button" disabled>${t(db.youtubeEnabled?"ytInline":"ytSearch")}</button>
    <button type="button" class="secondary googleFind" disabled>${t("googleFind")} ↗</button></div>
    <small class="ytStatus" role="status"></small>
    <div class="ytLive"></div><div class="ytInitial">${[...matches.values()].join("")}</div><div class="ytPlayer"></div></section>`;
}
function youtubeSearchUrl(q){return "https://www.youtube.com/results?search_query="+encodeURIComponent(q);}
document.addEventListener("input",e=>{
  if(!e.target.matches(".ytTools input"))return;
  const panel=e.target.closest(".ytBox"),query=e.target.value.trim();
  panel.querySelector(".ytFind").disabled=!query;
  panel.querySelector(".googleFind").disabled=!query;
  panel.querySelector(".ytExternal").href=youtubeSearchUrl(query);
  panel.querySelector(".ytExternal").hidden=!query||!db.youtubeEnabled;
  panel.querySelector(".ytLive").replaceChildren();
  panel.querySelector(".ytInitial").hidden=query!==e.target.defaultValue;
  panel.querySelector(".ytPlayer").replaceChildren();
  panel.querySelectorAll(".ytPlay").forEach(b=>b.setAttribute("aria-expanded","false"));
  panel.querySelector(".ytStatus").textContent="";
});
document.addEventListener("keydown",e=>{
  if(e.key==="Enter"&&e.target.matches(".ytTools input")){e.preventDefault();e.target.nextElementSibling.click();}
});
document.addEventListener("click", async e=>{
  const google=e.target.closest(".googleFind");
  if(google){
    const topic=google.closest(".ytTools").querySelector("input").value.trim();
    if(topic){
      const url=new URL("https://www.google.com/search");
      url.searchParams.set("q",topic);
      window.open(url.href,"_blank","noopener,noreferrer");
    }
    return;
  }
  const btn=e.target.closest(".ytFind");
  if(!btn)return;
  const panel=btn.closest(".ytBox"),field=panel.querySelector("input"),query=field.value.trim();
  if(!query)return;
  if(!db.youtubeEnabled){window.open(youtubeSearchUrl(query),"_blank","noopener,noreferrer");return;}
  const status=panel.querySelector(".ytStatus"),results=panel.querySelector(".ytLive");
  status.textContent=t("ytLoading");
  btn.disabled=true;
  results.replaceChildren();
  try{
    const data=await api("youtube/search",{query,lang});
    if(query!==field.value.trim()||!panel.isConnected)return;
    const seen=new Set([...panel.querySelectorAll(".ytInitial:not([hidden]) .ytPlay")].map(el=>el.dataset.video));
    for(const {id,title,channel} of data.items){
      if(seen.has(id))continue;
      results.insertAdjacentHTML("beforeend",videoRow(id,title,channel));seen.add(id);
    }
    status.textContent=results.children.length?"":t("ytNone");
  }catch{if(query===field.value.trim())status.textContent=t("ytFail");}
  finally{btn.disabled=!field.value.trim();}
});
document.addEventListener("click",e=>{
  const button=e.target.closest(".ytPlay");
  if(!button)return;
  const panel=button.closest(".ytBox"), slot=panel.querySelector(".ytPlayer");
  const wasOpen=button.getAttribute("aria-expanded")==="true";
  slot.replaceChildren();
  panel.querySelectorAll(".ytPlay").forEach(b=>b.setAttribute("aria-expanded","false"));
  if(wasOpen)return;
  const frame=document.createElement("iframe");
  frame.src="https://www.youtube-nocookie.com/embed/"+button.dataset.video+"?autoplay=1";
  frame.title=button.querySelector("b").textContent;
  frame.allow="autoplay; encrypted-media; picture-in-picture; fullscreen";
  frame.allowFullscreen=true;
  frame.referrerPolicy="strict-origin-when-cross-origin";
  slot.append(frame);
  button.setAttribute("aria-expanded","true");
});
