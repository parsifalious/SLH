document.documentElement.dataset.theme=localStorage.slhTheme||"light";
const $ = (s) => document.querySelector(s),
  escapeHtml = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
const pad = (n) => String(n).padStart(2, "0"),
  dateKey = (d) =>
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
  addDays = (d, n) => {
    let x = new Date(d);
    x.setDate(x.getDate() + n);
    return x;
  },
  today = () => dateKey(new Date()),
  daysTo = (s) => {
    let a = new Date(today() + "T12:00:00"),
      b = new Date(s + "T12:00:00");
    return Math.round((b - a) / 86400000);
  };
let courseFilter = "";
let deleting = false;
const marked = new Set();
const courseMarked = new Set();
let coursePicking = false;
const tr = (en,ru,kk)=>({en,ru,kk}[lang]||en);
function endSelection() {
  deleting = false;
  marked.clear();
  courseMarked.clear(); coursePicking=false;
}
function bulkControls(rows) {
  if (!db.tasks.length || db.me.role !== "student") return "";
  if (!deleting) return `<div class="bulkBar">${button(t("manageTasks"), "manageTasks", "secondary red")}${button(t("removeEvery"),"removeEvery","secondary red bulkAll")}</div>`;
  const visible = new Set(rows.map(x=>x.id));
  for (const id of marked) if (!visible.has(id)) marked.delete(id);
  return `<div class="bulkBar">
    ${rows.length ? button(t(marked.size===rows.length ? "clearMarks" : "markVisible"),"markVisible") : ""}
    <button class="bulkDelete" data-act="removeMarked" ${marked.size?"":"disabled"}>${t("removeMarked")} (${marked.size})</button>
    ${button(t("removeEvery")+" ("+db.tasks.length+")","removeEvery","secondary red bulkAll")}
    ${button(t("cancel"),"cancelSelection")}
  </div>`;
}
function dueText(x) {
  if (!x.deadline) return t("noDate");
  return (
    x.deadline.slice(0, 10).split("-").reverse().join(".") +
    (x.deadline.length > 10 ? " · " + x.deadline.slice(11) : "")
  );
}
function group(t) {
  if (t.teams_status === "past") return "overdue";
  if (!t.deadline) return "noDate";

  let d = daysTo(t.deadline.slice(0, 10));
  return t.teams_status !== "upcoming" &&
    (t.deadline.length === 10
      ? d < 0
      : new Date(t.deadline).getTime() + 60000 <= Date.now())
    ? "overdue"
    : d === 0
      ? "today"
      : d === 1
        ? "tomorrow"
        : d === 2
          ? "two"
          : "later";
}
function monday(d) {
  let x = new Date(d);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}
function openModal(html) {
  $("#modal").innerHTML = `<div class="dialog">${html}</div>`;
  $("#modal").classList.remove("hidden");
}
function closeModal() {
  $("#modal").classList.add("hidden");
  $("#modal").innerHTML = "";
}
const h = escapeHtml;
let db,
  page = "dashboard",
  filter = "all",
  sort = "deadline",
  dateFilter = "",
  month = 0,
  week = 0,
  query = "",
  localAuthMode = "",
  expanded = null;
const roles = ["student", "parent", "admin"],
  levels = ["easy", "medium", "hard"];
const fields = {
  tasks:
    "course title deadline minutes difficulty description teams lectures videos",
  lessons: "course weekday starts ends room",
  courses: "title",
  materials: "course title url",
  grades: "course score",
  family: "login",
  users: "name login role password",
  profile: "name",
};
const find = (table, id) => db[table].find((x) => x.id === id) || {};
const course = (x) => h(find("courses", x.course).title || "—");
const done = (x) => db.done.includes(x.id);
const can = (table) =>
  table === "users" ? db.me.role === "admin" : db.me.role === "student";
const loc = (d, options) => d.toLocaleDateString(lang, options);
const dayName = (i) =>
  loc(addDays(monday(new Date()), i), { weekday: "short" });
const button = (label, action, cls = "secondary") =>
  `<button type="button" class="${cls}" data-act="${action}">${label}</button>`;
const options = (items, v) =>
  items
    .map(
      ([id, label]) =>
        `<option value="${h(id)}" ${String(id) === String(v) ? "selected" : ""}>${h(label)}</option>`,
    )
    .join("");
const opts = (names, v) =>
  options(
    names.map((k) => [k, t(k)]),
    v,
  );
const blank = () => `<div class="empty">${t("empty")}</div>`;
const link = (s, label) =>
  `<a href="${h(s)}" target="_blank" rel="noopener noreferrer">${h(label)} ↗</a>`;
async function api(path, body) {
  let res = await fetch(
    "/api/" + path,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Planner": "1" },
          body: JSON.stringify(body),
        }
      : {},
  );
  if (res.status === 401) {
    db = null;
    closeModal();
    render();
    return;
  }
  if (!res.ok) throw Error(t((await res.json()).detail));
  return res.json();
}
async function load() {
  db = await api("state");
  if(db && graphReturn && !graphReport) graphReport=await api("graph/report");
  render();
}
function error(err) {
  let el = $(".dialog .error") || $("#error");
  if (el)
    el.textContent = err instanceof TypeError ? t("network") : err.message;
  else alert(err.message);
}
function authPanel(){
  const authError=h(new URLSearchParams(location.search).get("autherror")||"");
  if(!localAuthMode)return `<section class="card authCard"><h2>${t("signin")}</h2>
    <a class="primary msLogin" href="/auth/microsoft">${t("microsoftContinue")}</a>
    <p class="muted authHint">${t("universityAccount")}</p>
    <div class="roleAuthOptions">
      ${button(t("registerParent"),"localAuth parent","secondary roleAuthButton")}
      ${button(t("registerAdmin"),"localAuth admin","secondary roleAuthButton")}
      ${button(t("localSignIn"),"localAuth login","plain localSignIn")}
    </div>
    <div id="error" class="error" role="status">${authError}</div>
  </section>`;
  const joining=localAuthMode!=="login", admin=localAuthMode==="admin";
  return `<section class="card authCard">
    ${button(t("authBack"),"localAuth back","plain authBack")}
    <h2>${t(joining?(admin?"registerAdmin":"registerParent"):"localSignIn")}</h2>
    <form id="local-auth" data-mode="${localAuthMode}" class="localAuthForm">
      ${joining?`<input type="hidden" name="role" value="${localAuthMode}">
        <div class="authNameFields">
          <label class="field">${t("firstName")}<input name="first_name" autocomplete="given-name" required maxlength="40"></label>
          <label class="field">${t("surname")}<input name="surname" autocomplete="family-name" required maxlength="40"></label>
        </div>`:""}
      <label class="field">${t("login")}<input name="login" autocomplete="username" minlength="3" maxlength="80" required></label>
      <label class="field">${t("password")}<input type="password" name="password" autocomplete="${joining?"new-password":"current-password"}" minlength="8" maxlength="128" required></label>
      ${admin?`<label class="field">${t("adminSetupCode")}<input type="password" name="setup_code" autocomplete="off" maxlength="256" required></label><small class="muted">${t("adminSetupHint")}</small>`:""}
      <div id="error" class="error" role="status"></div>
      <button type="submit" class="primary">${t(joining?"register":"signin")}</button>
    </form>
    ${joining?button(t("localSignIn"),"localAuth login","plain localSignIn"):""}
  </section>`;
}
function render() {
  document.documentElement.lang = lang;
  let pages = [
    "dashboard",
    "tasks",
    "lessons",
    "courses",
    "materials",
    "grades",
  ];
  if (db?.me.role === "student") pages.push("family");
  if (db?.me.role === "admin") pages = ["users","auditLog"];
  if (db?.me.role === "parent") pages = ["dashboard", "tasks", "grades"];
  if (db && !pages.includes(page) && page !== "profile") page = pages[0];
  $("header").innerHTML =
    `<div class="brand"><svg width="37" height="39" viewBox="0 0 40 40"><path fill="#6038df" d="M1 14 20 3 39 14 20 25Z M7 21 20 28 33 21V30L20 37 7 30Z"/></svg><span>Student Life<br>Helper</span><img class="kbtu" src="kbtu.png" alt="KBTU"></div>${db ? `<nav>${pages.map((k) => button(t(k), "go " + k, k === page ? "active" : "")).join("")}</nav>` : ""}<div class="tools">${button("◐","theme")}${db?.me.role==="student"?studyTools():""}<select id="lang" aria-label="Language">${options(
      [
        ["en", "EN"],
        ["ru", "RU"],
        ["kk", "ҚАЗ"],
      ],
      lang,
    )}</select>${db ? button(h(db.me.name[0].toUpperCase()), "go profile", "avatar") : ""}</div>`;
  $("#app").innerHTML = db
    ? `<div class="top">${(db.me.role === "student" || (db.me.role === "parent" && page === "tasks") || (db.me.role==="admin"&&page==="users")) ? `<input type="search" id="search" placeholder="${t(db.me.role==="parent"?"parentSearch":db.me.role==="admin"?"adminSearch":"search")}" value="${h(query)}">` : ""}${button(t("logout"), "logout", "plain")}</div><div id="error" class="error"></div><div id="content"></div>`
    : `<div class="auth"><div class="intro"><h1>Student Life<br>Helper<span>.</span></h1><p>${t("plan")}</p></div>${authPanel()}</div>`;
  if (db) content();
}
function familyPage() {
  const title =
    '<div class="top"><h1>' +
    t("family") +
    "</h1>" +
    button(t("refresh"), "refresh") +
    "</div>";
  if (db.me.role === "student")
    return (
      title +
      `<section class="card"><p>${t("shareInfo")}</p>${button("+ " + t("grant"), "edit family", "primary")}${db.parents.map((x) => `<div class="resource"><b>${h(x.name)} (@${h(x.login)})</b>${button(t("revoke"), "delete family " + x.id, "secondary red")}</div>`).join("")}</section>`
    );
  return parentPage();
}
let parentStudent = "", parentCourse = "", parentFilter = "all", parentOwner = null;
function parentStatus(x) {
  if (x.teams_status === "completed" || (!x.teams_status && x.done)) return "completed";
  if (x.teams_status === "past") return "past";
  return group(x) === "overdue" ? "past" : "upcoming";
}
function parentPoints(x) {
  const m=String(x.teams_grade??"").match(/^(\d+(?:[.,]\d+)?)\s*\/\s*(\d+(?:[.,]\d+)?)(?:\s*(?:points?|pts|балл[а-я]*))?$/i);
  return m ? m.slice(1).map(v=>Number(v.replace(",", "."))) : null;
}
function parentPending(x) {
  return !!x.imported && (x.remote_status===undefined?x.teams_status:x.remote_status)==="completed" && !parentPoints(x);
}
const parentFmt = n => new Intl.NumberFormat(lang,{maximumFractionDigits:2}).format(n);
function parentTotals(rows) {
  const scored=rows.map(parentPoints).filter(Boolean);
  const sum=scored.reduce((a,p)=>[a[0]+p[0],a[1]+p[1]],[0,0]);
  return scored.length ? parentFmt(sum[0])+" / "+parentFmt(sum[1]) : "—";
}
function parentStatusLabel(x) {
  return t(({completed:"completed",past:"overdue",upcoming:"upcomingStatus"})[parentStatus(x)]);
}
function parentTaskRow(x,child) {
  const status=parentStatus(x), title=child.courses.find(c=>c.id===x.course)?.title||t("parentNoCourse");
  const points=parentPoints(x);
  return `<article class="parentTask"><div class="parentTaskText"><b>${h(x.title)}</b><small>${h(title)} · ${h(dueText(x))}</small></div><div class="parentTaskMeta">${points?`<b>${h(parentFmt(points[0])+" / "+parentFmt(points[1]))}</b>`:parentPending(x)?`<small>${t("parentAwaiting")}</small>`:""}<span class="pill ${status}">${parentStatusLabel(x)}</span></div></article>`;
}
function parentCourseGroups(child) {
  const ids=new Set(child.courses.map(c=>c.id));
  const groups=child.courses.map(c=>({title:c.title,rows:child.tasks.filter(x=>x.course===c.id)}));
  const other=child.tasks.filter(x=>!ids.has(x.course));
  if(other.length)groups.push({title:t("parentNoCourse"),rows:other});
  return groups;
}
function parentPage() {
  if(parentOwner!==db.me.id){parentOwner=db.me.id;parentStudent="";parentCourse="";parentFilter="all";query="";}
  const children=db.children||[];
  const child=children.find(c=>String(c.id)===parentStudent)||children[0];
  const toolbar=`<div class="top parentToolbar"><h1>${t(page==="profile"?"dashboard":page)}</h1>${button(t("refresh"),"refresh")}</div>`;
  if(!child)return toolbar+`<section class="card parentEmpty"><h2>${t("parentConnect")}</h2><p>${t("noAccess")}</p><p>${t("login")}: <b>${h(db.me.login||"")}</b></p></section>`;
  if(parentStudent!==String(child.id)){parentStudent=String(child.id);parentCourse="";parentFilter="all";}
  const rows=child.tasks, completed=rows.filter(x=>parentStatus(x)==="completed").length;
  const past=rows.filter(x=>parentStatus(x)==="past").length;
  const upcoming=rows.filter(x=>parentStatus(x)==="upcoming").length;
  const pending=rows.filter(parentPending).length;
  const percent=rows.length?Math.round(completed/rows.length*100):0;
  const groups=parentCourseGroups(child);
  const head=toolbar+`<div class="parentIdentity"><div><b>${h(child.name)}</b><small>${t("readOnly")}</small></div>${children.length>1?`<label>${t("student")} <select id="parentStudent">${options(children.map(c=>[c.id,c.name]),child.id)}</select></label>`:""}</div>`;
  if(page==="tasks"){
    const term=query.trim().toLowerCase();
    const validCourse=child.courses.some(c=>String(c.id)===parentCourse);
    if(!validCourse&&parentCourse!=="none")parentCourse="";
    const visible=rows.filter(x=>(!parentCourse||(parentCourse==="none"?x.course==null:String(x.course)===parentCourse))&&(parentFilter==="all"||parentStatus(x)===parentFilter)&&(!term||[x.title,child.courses.find(c=>c.id===x.course)?.title].some(v=>String(v||"").toLowerCase().includes(term))));
    visible.sort((a,b)=>(a.deadline||"9999").localeCompare(b.deadline||"9999"));
    return head+`<div class="parentFilters"><label>${t("courses")} <select id="parentCourse">${options([["",t("parentAllCourses")],...child.courses.map(c=>[c.id,c.title]),...(rows.some(x=>x.course==null)?[["none",t("parentNoCourse")]]:[])],parentCourse)}</select></label><label>${t("status")} <select id="parentFilter">${options([["all",t("all")],["upcoming",t("upcomingStatus")],["past",t("overdue")],["completed",t("completed")]],parentFilter)}</select></label></div><section class="card parentRows"><h2>${t("tasks")} · ${visible.length}</h2>${visible.map(x=>parentTaskRow(x,child)).join("")||blank()}</section>`;
  }
  if(page==="grades"){
    return head+`<p class="muted">${t("parentGradeHint")}</p><div class="gradeList">${groups.map(g=>{const relevant=g.rows.filter(x=>parentPoints(x)||parentPending(x));return `<details name="parent-grade-course" class="card gradeCourse"><summary><b>${h(g.title)}</b><span>${h(parentTotals(g.rows))}</span><span class="gradeChevron">⌄</span></summary><div class="gradeDetails">${relevant.map(x=>`<div class="gradeRow"><span>${h(x.title)}</span><b>${parentPoints(x)?h(parentFmt(parentPoints(x)[0])+" / "+parentFmt(parentPoints(x)[1])):h((x.max_points!=null?"— / "+x.max_points+" · ":"")+t("parentAwaiting"))}</b></div>`).join("")||`<p class="muted">${t("parentNoGrades")}</p>`}</div></details>`}).join("")||blank()}</div>`;
  }
  const recent=rows.filter(x=>parentStatus(x)!=="completed"&&x.deadline).sort((a,b)=>a.deadline.localeCompare(b.deadline)).slice(0,5);
  return head+`<div class="parentStats">${[[t("progress"),percent+"%"],[t("completed"),completed+"/"+rows.length],[t("overdue"),past],[t("upcomingStatus"),upcoming]].map(([label,value])=>`<section class="card parentStat"><small>${label}</small><strong>${value}</strong></section>`).join("")}</div><div class="parentGrid"><section class="card parentRows"><div class="top"><h2>${t("courses")}</h2></div>${groups.map(g=>{const n=g.rows.filter(x=>parentStatus(x)==="completed").length;const pc=g.rows.length?Math.round(n/g.rows.length*100):0;return `<div class="parentCourseProgress"><div><b>${h(g.title)}</b><small>${n} / ${g.rows.length}</small></div><progress max="100" value="${pc}" aria-label="${h(g.title)}"></progress></div>`}).join("")||blank()}</section><section class="card parentRows"><div class="top"><h2>${t("parentDeadlines")}</h2>${button(t("view"),"go tasks","plain")}</div>${recent.map(x=>parentTaskRow(x,child)).join("")||blank()}</section></div><section class="card parentRows parentGradeSummary"><div><h2>${t("grades")}</h2><small>${t("parentAwaiting")}: ${pending}</small></div>${button(t("view"),"go grades")}</section>`;
}

let adminRoleFilter="",adminStateFilter="";
function adminPage(){
  if(page==="auditLog"){
    return `<div class="top"><h1>${t("auditLog")}</h1>${button(t("refresh"),"refresh")}</div><section class="card adminHistory">${(db.audit||[]).map(x=>`<div class="adminHistoryRow"><b>${t("audit_"+x.action)}</b><span>${h(x.label)}</span><small>${h((db.users.find(u=>u.id===x.actor)?.name)||"#"+x.actor)} · ${h(new Date(x.happened*1000).toLocaleString(lang))}</small></div>`).join("")||blank()}</section>`;
  }
  const users=db.users||[],sub=db.stats||{}, term=query.trim().toLowerCase();
  const counts=[["account",users.length],["student",users.filter(x=>x.role==="student").length],["parent",users.filter(x=>x.role==="parent").length],["admin",users.filter(x=>x.role==="admin").length],["accountBlocked",users.filter(x=>x.blocked).length],["courses",users.reduce((a,x)=>a+Number(x.courses||0),0)],["tasks",users.reduce((a,x)=>a+Number(x.tasks||0),0)],["adminImported",sub.imported||0]];
  const visible=users.filter(x=>(!adminRoleFilter||x.role===adminRoleFilter)&&(!adminStateFilter||(adminStateFilter==="blocked")===!!x.blocked)&&(!term||[x.name,x.login,t(x.role)].some(v=>String(v||"").toLowerCase().includes(term))));
  return `<div class="top"><h1>${t("users")}</h1>${button("+ "+t("add"),"edit users","primary")}</div><div class="adminStats">${counts.map(([k,n])=>`<section class="card parentStat"><small>${t(k)}</small><strong>${n}</strong></section>`).join("")}</div><div class="parentFilters"><label>${t("role")}<select id="adminRoleFilter">${options([["",t("adminAll")],...roles.map(r=>[r,t(r)])],adminRoleFilter)}</select></label><label>${t("status")}<select id="adminStateFilter">${options([["",t("adminAll")],["active",t("adminActive")],["blocked",t("accountBlocked")]],adminStateFilter)}</select></label></div><section class="card adminList"><h2>${t("account")} · ${visible.length}</h2>${visible.map(x=>`<article class="adminUser"><div><b>${h(x.name)}</b><small>${h(x.login)} · ${t(x.role)}${x.microsoft?" · Microsoft":""}</small><small>${Number(x.courses||0)} ${t("courses")} · ${Number(x.tasks||0)} ${t("tasks")}</small></div><span class="pill ${x.blocked?"past":"completed"}">${t(x.blocked?"accountBlocked":"adminActive")}</span><div class="actions">${button(t("edit"),"edit users "+x.id)}${x.id===db.me.id?"":button(t(x.blocked?"unblock":"block"),"blockUser "+x.id,"secondary")+button(t("delete"),"delete users "+x.id,"secondary red")}</div></article>`).join("")||blank()}</section>`;
}
function content() {
  let out = "";
  if (db.me.role==="admin" && page!=="profile") out=adminPage();
  else if (db.me.role === "parent" && page !== "profile") out = parentPage();
  else if (page === "family" && !query.trim()) out = familyPage();
  else if (query.trim() && db.me.role === "student") {
    let term = query.trim().toLowerCase();
    out = `<h1>${t("results")}</h1>`;
    for (let key of ["tasks", "courses", "materials"]) {
      let rows = db[key].filter((x) =>
        [
          x.title,
          x.source_text,
          x.description,
          x.url,
          find("courses", x.course).title,
        ].some((v) => v?.toLowerCase().includes(term)),
      );
      out += `<h2>${t(key)} · ${rows.length}</h2>${list(key, rows)}`;
    }
  } else if (page === "dashboard") out = dashboard();
  else if (page === "profile")
    out = `<section class="card"><h2>${h(db.me.name)}</h2>${h(db.me.login)} · ${t(db.me.role)} ${button(t("edit"), "edit profile")}</section>`;
  else {
    out = `<div class="top"><h1>${t(page)}</h1>${can(page) && page!=="grades" ? button("+ " + t("add"), "edit " + page, "primary") : ""}</div>`;
    if (page === "tasks") out += tasks();
    else if (page === "lessons") out += schedule();
    else {
      if (page === "users")
        out +=
          '<p class="muted">' + t("account") + " · " + db.users.length + "</p>";
      if (page === "grades") out += teamsGrades();
      else { if(page === "courses" && can(page)) out += `<div class="bulkBar">${coursePicking?button(tr("Select all","Выбрать все","Барлығын таңдау"),"courseAll")+`<button type="button" class="bulkDelete" data-act="courseSelected" ${courseMarked.size?"":"disabled"}>${t("removeMarked")} (${courseMarked.size})</button>`+button(t("cancel"),"courseCancel"):button(t("manageTasks"),"courseManage")}${button(tr("Delete all","Удалить все","Барлығын жою"),"courseDeleteAll","secondary red bulkAll")}</div>`; out += list(page, db[page]); }
    }
  }
  $("#content").innerHTML = (db.me.demo_mode?`<div class="noticebox">${t("demoMode")}</div>`:"")+out;
}
function controls(k, x) {
  return can(k, x)
    ? `<div class="actions">${button(t("edit"), `edit ${k} ${x.id}`)}${k === "users" && x.id === db.me.id ? "" : button(t("delete"), `delete ${k} ${x.id}`, "secondary red")}</div>`
    : "";
}
function list(k, rows) {
  if (!rows.length) return blank();
  return `<div class="task-grid">${rows
    .map((x) => {
      if (k === "tasks") return taskCard(x);
      let title = h(x.title),
        sub = k === "users" ? "" : course(x);
      if (k === "courses") sub = db.tasks.filter(a=>a.course===x.id).length + " " + t("tasks");
      if (k === "grades") {
        title = sub + " · " + x.score + "/100";
        sub = h(find("users", x.student).name);
      }
      if (k === "users") {
        title = h(x.name);
        sub = h(x.login) + " · " + t(x.role);
      }
      if (k === "materials") title = link(x.url, x.title);
      return `<article class="card ${k==="courses"&&coursePicking?"selectable "+(courseMarked.has(x.id)?"marked":""):""}" ${k==="courses"&&coursePicking?`data-course-mark="${x.id}" tabindex="0" role="button" aria-pressed="${courseMarked.has(x.id)}"`:""}><b>${title}</b> ${badge(x)}<div class="task-sub">${sub}</div>${k==="courses"&&coursePicking?"":controls(k, x)}</article>`;
    })
    .join("")}</div>`;
}
function badge(x) {
  return x.external_id
    ? `<span class="pill source-pill">${x.external_id.startsWith("sample:") ? t("sourceDemo") : sourceName(x.external_id.split(":")[0])}</span>`
    : "";
}
function taskCard(x) {
  let g =
      x.teams_status === "completed"
        ? "completed"
        : x.teams_status === "past"
          ? "past"
          : done(x)
            ? "progress"
            : group(x),
    open = expanded === x.id;
  const picking = deleting && page==="tasks" && !query.trim();
  return `<article class="task ${picking?"selectable":""} ${picking && marked.has(x.id)?"marked":""} ${open ? "open" : ""}" ${picking?`data-mark="${x.id}" tabindex="0" role="button" aria-pressed="${marked.has(x.id)}"`:""}><div class="task-head"><button class="task-main" data-act="expand ${x.id}"><div class="task-title">${h(x.title)}</div><div class="task-sub">${course(x)} ${badge(x)} ${x.teams_grade ? `<span class="pill source-pill">${h(x.teams_grade)}</span>` : x.max_points!=null ? `<span class="pill source-pill">${h(x.max_points)} ${tr("max points","макс. баллов","макс. балл")}</span>` : ""} ${x.teams_status === "upcoming" ? t("upcomingStatus") : ""}</div></button><span class="pill ${x.difficulty}">${t(x.difficulty)}</span></div>
 <div class="deadlineLine"><b>${t("deadline")} · ${h(dueText(x))}</b>${x.submitted?`<div class="muted">${h(x.submitted)}</div>`:""}</div><div class="task-bottom"><span class="time">◷ ${x.minutes} ${t("min")}</span><span class="pill ${g}">${t(g)}</span>${!picking&&can("tasks",x)?button(tr("Status","Статус","Күйі"),"status "+x.id,"plain"):""}${button(open ? "⌃" : "⌄", "expand " + x.id, "plain")}</div>
 ${
   open
     ? `<div class="details">${t("private")} · ${h(dueText(x))}<p>${h(x.source_text)}</p><p>${h(x.description)}</p>${x.teams ? link(x.teams, "Teams") : ""}
 ${["lectures", "videos"]
   .map((k) =>
     x[k]
       ? `<h3>${t(k)}</h3>` +
         x[k]
           .split("\n")
           .map((row) =>
             link(row.slice(row.indexOf("|") + 1).trim(), row.split("|")[0]),
           )
           .join("<br>")
       : "",
   )
   .join("")}${(db.attachments||[]).filter(a=>a.task===x.id).map(a=>`<p><a href="/api/attachments/${Number(a.id)}" download>📎 ${h(a.name)}</a></p>`).join("")}${(db.reference_links||[]).filter(a=>a.task===x.id).map(a=>`<p>📎 ${link(a.url,a.name)}</p>`).join("")}${focusTaskPanel(x)}${studyPanel(x)}${x.local_status||x.local_deadline!=null?button(t("resetTeams"),"resetTask "+x.id):""}${controls("tasks", x)}</div>`
     : ""
 }</article>`;
}
function category(x) {
  if (x.teams_status) return x.teams_status;
  return done(x) ? "completed" : group(x) === "overdue" ? "past" : "upcoming";
}
function tasks() {
  const base = db.tasks.filter(
    (x) => !courseFilter || String(x.course) === courseFilter,
  );
  const arr = base.filter((x) =>
    dateFilter
      ? (x.deadline||"").startsWith(dateFilter)
      : filter === "all" ||
        category(x) === filter ||
        (!done(x) && group(x) === filter),
  );
  arr.sort((a, b) =>
    sort === "minutes"
      ? b.minutes - a.minutes
      : sort === "difficulty"
        ? levels.indexOf(b.difficulty) - levels.indexOf(a.difficulty)
        : (a.deadline || "9999").localeCompare(b.deadline || "9999"),
  );
  return `<div class="toolbar"><div class="tabs">${[
    "all",
    "upcomingStatus",
    "past",
    "completed",
    "today",
    "tomorrow",
    "two",
    "later",
    "noDate",
  ]
    .map((name) => {
      let k = name === "upcomingStatus" ? "upcoming" : name;
      return button(
        t(name) +
          (["all", "upcoming", "past", "completed"].includes(k)
            ? " " + base.filter((x) => k === "all" || category(x) === k).length
            : ""),
        "filter " + k,
        "tab " + (!dateFilter && filter === k ? "active" : ""),
      );
    })
    .join(
      "",
    )}</div><select id="courseFilter" aria-label="${t("course")}"><option value="">${t("allCourses")}</option>${options(
    db.courses.map((c) => [c.id, c.title]),
    courseFilter,
  )}</select><label>${t("sort")} <select id="sort">${opts(["deadline", "minutes", "difficulty"], sort)}</select></label></div><div class="summary"><b>${dateFilter || t(filter === "upcoming" ? "upcomingStatus" : filter)} · ${arr.length}</b>${arr.filter((x) => !done(x)).reduce((a, x) => a + x.minutes, 0)} ${t("min")}</div>${bulkControls(arr)}${list("tasks", arr)}`;
}
function calendar() {
  let now = new Date(),
    first = new Date(now.getFullYear(), now.getMonth() + month, 1);
  let cells =
    Array.from({ length: 7 }, (_, i) => `<small>${dayName(i)}</small>`).join(
      "",
    ) + "<div></div>".repeat((first.getDay() + 6) % 7);
  for (
    let d = 1;
    d <= new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    d++
  ) {
    let key = dateKey(addDays(first, d - 1));
    cells += button(
      d +
        (db.tasks.some((x) => !done(x) && (x.deadline||"").startsWith(key))
          ? '<i class="dot"></i>'
          : ""),
      "date " + key,
      "day " + (key === today() ? "selected" : ""),
    );
  }
  return `<div class="top">${button("‹", "month -1")}<b>${loc(first, { month: "long", year: "numeric" })}</b>${button("›", "month 1")}</div><div class="calendar">${cells}</div>`;
}
let graphReport=null;
const graphReturn=new URLSearchParams(location.search).has("graphsync");
if(new URLSearchParams(location.search).get("graphsync")==="expired") graphReport={ok:false,code:"session_expired",stage:"OAuth callback",message:"Authorization session expired or browser session changed. Try again."};
if(graphReturn) history.replaceState(null,"","/");
const sourceName = (k) =>
  ({ teams: "Teams", calendar: "Outlook", todo: "To Do", visible: "Teams" })[
    k
  ] || "Teams";
function importPanel() {
  if(db.me.demo_mode)return "";
  return `<section class="teamsPanel"><div><b>Microsoft Teams</b><p>${lang==="ru"?"Откройте Teams и запустите синхронизацию в расширении.":lang==="kk"?"Teams ашып, кеңейтім арқылы синхрондаңыз.":"Open Teams and sync using the browser extension."}</p></div><div class="tools"><a href="https://teams.microsoft.com/" target="_blank" rel="noopener">${tr("Open Teams","Открыть Teams","Teams ашу")} ↗</a><label class="graphSince">${t("semesterStart")} <input type="date" id="graphSince" value="${h(localStorage["slhGraphSince:"+db.me.id]||"2026-09-01")}"></label>${button(tr("Sync via Microsoft API","Синхронизация через Microsoft API","Microsoft API арқылы синхрондау"),"graphSync","primary")}${button(tr("Refresh local data","Обновить локальные данные","Жергілікті деректерді жаңарту"),"refresh")}</div>${graphReport?`<div class="graphReport ${graphReport.ok?"graphOk":"graphError"}" role="status"><div class="graphHeading"><b>${graphReport.ok?"Microsoft Graph: OK":"Microsoft Graph: "+h(graphReport.code)}</b><button type="button" class="studyButton iconOnly" data-act="dismissGraph" aria-label="Dismiss">${studyIcon("close")}</button></div><p>${h(graphReport.stage)} ${graphReport.http?" · HTTP "+graphReport.http:""}</p><p>${graphReport.partial?tr("Partial import saved. Original diagnostic:","Частичный импорт сохранён. Исходная диагностика:","Ішінара импорт сақталды. Бастапқы диагностика:")+" "+h(graphReport.message):graphReport.ok?tr("Microsoft Graph requests completed.","Запросы Microsoft Graph выполнены.","Microsoft Graph сұраулары орындалды."):tr("Synchronization failed. Original diagnostic:","Синхронизация не удалась. Исходная диагностика:","Синхрондау сәтсіз. Бастапқы диагностика:")+" "+h(graphReport.message)}</p>${graphReport.request_id?`<p>Request ID: ${h(graphReport.request_id)}</p>`:""}${graphReport.ok||graphReport.partial?`<p>${tr("Courses","Предметы","Пәндер")}: ${graphReport.classes} · ${tr("Assignments","Задания","Тапсырмалар")}: ${graphReport.assignments}</p>`:""}${!graphReport.ok?`<div class="graphActions">${button(tr("Try again","Повторить","Қайталау"),"graphSync","secondary")}</div>`:""}</div>`:""}</section>`;
}
function dashboard() {
  let pending = db.tasks
    .filter((x) => !done(x))
    .sort((a, b) => (a.deadline || "9999").localeCompare(b.deadline || "9999"));
  let now = new Date(),
    cur = (now.getDay() + 6) % 7;
  const delta = (x) =>
    ((x.weekday - cur) * 1440 +
      Number(x.starts.slice(0, 2)) * 60 +
      Number(x.starts.slice(3)) -
      now.getHours() * 60 -
      now.getMinutes() +
      10080) %
    10080;
  let next = [...db.lessons].sort((a, b) => delta(a) - delta(b))[0];
  let due = pending.filter((x) => ["overdue", "today"].includes(group(x)));
  return `<h1>${t("welcome")}, ${h(db.me.name.split(" ")[0])}!</h1><p class="muted">${loc(now, { dateStyle: "full" })}</p>${importPanel()}${db.excluded?`<div class="card restorePanel"><span>${t("excludedItems")}: ${db.excluded}</span>${button(t("restoreImport"),"restoreSync")}</div>`:""}<div class="stats">${[
    ["pending", pending.length],
    ["work", pending.reduce((s, x) => s + x.minutes, 0) + " " + t("min") + ` <small>≈ ${Number((pending.reduce((s,x)=>s+x.minutes,0)/60).toFixed(1))} ${lang==="ru"?"ч":lang==="kk"?"сағ":"h"}</small>`],
    ["progress", db.done.length + " / " + db.tasks.length],
  ]
    .map(
      ([k, v]) =>
        `<div class="card"><span class="muted">${t(k)}</span><div class="stat">${v}</div></div>`,
    )
    .join("")}</div>
 <div class="two-col"><section class="card"><div class="top"><h2>${t("upcoming")}</h2>${button(t("view") + " →", "go tasks", "plain")}</div>${due.length ? `<p class="noticebox">${t("due")} · ${due.length} — ${h(due[0].title)}</p>` : ""}${list("tasks", pending.slice(0, 5))}</section><aside><section class="card">${calendar()}</section><section class="card"><h2>${t("next")}</h2>${next ? `<b>${course(next)}</b> · ${dayName(next.weekday)} ${next.starts}–${next.ends} · ${h(next.room)}` : t("empty")}</section></aside></div>`;
}
function schedule() {
  let start = addDays(monday(new Date()), week * 7);
  return `<p class="muted">${t("weekly")}</p><div class="toolbar">${button("‹", "week -1")}${loc(start)} – ${loc(addDays(start, 6))}${button("›", "week 1")}</div><div class="week">${Array.from(
    { length: 7 },
    (_, i) =>
      `<div class="weekday"><b>${dayName(i)} · ${addDays(start, i).getDate()}</b>${db.lessons
        .filter((x) => x.weekday === i)
        .sort((a, b) => a.starts.localeCompare(b.starts))
        .map(
          (x) =>
            `<div class="lesson"><strong>${course(x)}</strong>${x.starts}–${x.ends}<p>${t("room")} ${h(x.room)}</p>${t("private")}${controls("lessons", x)}</div>`,
        )
        .join("")}</div>`,
  ).join("")}</div>`;
}
function teamsGrades(){
 const parse=x=>{const m=String(x.teams_grade||"").match(/(\d+(?:[.,]\d+)?)\s*\/\s*(\d+(?:[.,]\d+)?)/);return m?m.slice(1).map(v=>Number(v.replace(",","."))):null;};
 const fmt=n=>Number(n.toFixed(2));
 const rows=db.tasks.filter(x=>x.teams_grade || (x.external_id&&(x.remote_status===undefined?x.teams_status:x.remote_status)==="completed"));
 const ids=[...new Set([...db.courses.map(x=>x.id),...rows.map(x=>x.course)])];
 if(!ids.length)return blank();
 return `<div class="gradeList">${ids.map(id=>{const tasks=rows.filter(x=>x.course===id),graded=tasks.filter(x=>parse(x)),pending=tasks.filter(x=>!parse(x));const sum=graded.reduce((a,x)=>{const p=parse(x);return [a[0]+p[0],a[1]+p[1]];},[0,0]);return `<details class="card gradeCourse"><summary><b>${course({course:id})}</b><span>${graded.length?fmt(sum[0])+" / "+fmt(sum[1]):"—"}</span><span class="gradeChevron">⌄</span></summary><div class="gradeDetails">${graded.map(x=>`<div class="gradeRow"><span>${h(x.title)}</span><b>${h(x.teams_grade)}</b></div>`).join("")}${pending.length?`<p class="muted">${tr("Awaiting grades","Ожидают оценки","Баға күтілуде")}</p>${pending.map(x=>`<div class="gradeRow"><span>${h(x.title)}</span><span class="muted">${h(x.teams_grade||((x.max_points!=null?"— / "+x.max_points+" · ":"")+tr("Awaiting grade","Ожидает оценки","Баға күтілуде")))}</span></div>`).join("")}`:""}${!tasks.length?blank():""}</div></details>`;}).join("")}</div>`;
}
function courseDelete(ids){
 if(!ids.length)return;
 openModal(`<h2>${t("delete")} (${ids.length})</h2><p>${db.tasks.filter(x=>ids.includes(x.course)).length} ${t("tasks")}</p><label><input type="checkbox" id="deleteRelated"> ${lang==="ru"?"Удалить связанные задания":lang==="kk"?"Байланысты тапсырмаларды жою":"Delete associated tasks"}</label><p class="muted">${lang==="ru"?"Расписание, материалы курса и ручные оценки будут удалены.":"Course schedule, materials and manual grades will be removed."}</p><div class="tools">${button(t("cancel"),"close")}${button(t("delete"),"confirmCourses","primary")}</div>`);window.courseDeleteIds=ids;
}
function field(k, v, row, editing) {
  const optional =
    ["room", "teams", "lectures", "videos", "description", "deadline", "course"].includes(
      k,
    ) ||
    (k === "password" && editing);
  const attrs = `name="${k}" ${optional ? "" : "required"}`;
  let input;
  if (k === "course" || k === "student") {
    const rows =
      k === "course"
        ? db.courses
        : db.users.filter((u) => u.role === "student");
    input = `<select ${attrs}>${options(
      (k==="course"?[ ["","—"],...rows.map((x)=>[x.id,x.title||x.name])]:rows.map((x)=>[x.id,x.title||x.name])),
      v,
    )}</select>`;
  } else if (["weekday", "role", "difficulty"].includes(k)) {
    input = `<select ${attrs}>${
      k === "weekday"
        ? options(
            Array.from({ length: 7 }, (_, i) => [i, dayName(i)]),
            v,
          )
        : opts(k === "role" ? (row.role==="student"?["student"]:["parent","admin"]) : levels, v || (k==="role"?"parent":""))
    }</select>`;
  } else if (["lectures", "videos", "description"].includes(k))
    input = `<textarea ${attrs} placeholder="${k === "description" ? "" : t("links")}">${h(v)}</textarea>`;
  else {
    const type =
      {
        starts: "time",
        ends: "time",
        deadline: v?.length === 10 ? "date" : "datetime-local",
        teams: "url",
        url: "url",
        password: "password",
        score: "number",
        credits: "number",
        minutes: "number",
      }[k] || "text";
    input = `<input type="${type}" ${attrs} value="${h(v)}" ${row.microsoft&&k==="login"?"readonly":""} ${type === "number" ? `min="${k === "score" ? 0 : 1}" max="${{ score: 100, minutes: 9999, credits: 60 }[k]}"` : ""} ${k === "password" ? 'minlength="8" maxlength="128"' : k === "login" ? 'pattern="[a-zA-Z0-9_.@\\-]{3,80}"' : ""}>`;
  }
  return `<label class="field ${input.startsWith("<textarea") ? "wide" : ""}">${t(k)}${optional ? " · " + t("optional") : ""}${input}</label>`;
}
function edit(k, id) {
  if (k!=="tasks" && fields[k].split(" ").includes("course") && !db.courses.length) {
    alert(t("firstCourse"));
    go("courses");
    return;
  }

  let row =
    k === "profile"
      ? db.me
      : id
        ? find(k, id)
        : {
            minutes: 60,
            difficulty: "medium",
            deadline: today() + "T23:59",
            starts: "09:00",
            ends: "10:30",
            credits: 3,
          };
  openModal(
    `<h2>${t(k)} · ${t(id || k === "profile" ? "edit" : "add")}</h2>${["lessons", "tasks"].includes(k) ? `<p>${t("private")}</p>` : ""}<form id="editor" data-table="${k}" data-id="${id || ""}"><div class="formgrid">${fields[
      k
    ]
      .split(" ")
      .filter(key=>!(k==="users"&&row.microsoft&&key==="password")).map((key) => field(key, row[key] ?? "", row, !!id))
      .join(
        "",
      )}</div><div class="error"></div><div class="form-actions">${button(t("cancel"), "close")}<button class="primary">${t("save")}</button></div></form>`,
  );
}
function go(k) {
  endSelection();
  courseFilter = "";
  query = "";
  page = k;
  parentCourse=""; parentFilter="all"; adminRoleFilter=adminStateFilter="";
  filter = "all";
  dateFilter = "";
  expanded = null;
  render();
}
document.addEventListener("click", async (e) => {
  if (e.target.id === "modal") closeModal();
  const selected = e.target.closest("[data-mark],[data-course-mark]");
  if(selected){const set=selected.dataset.mark?marked:courseMarked;const id=+(selected.dataset.mark||selected.dataset.courseMark);if(set.has(id))set.delete(id);else set.add(id);content();return;}
  const el = e.target.closest("[data-act]");
  if (!el) return;
  const [a, k, id] = el.dataset.act.split(" ");
  try {
    switch (a) {
      case "blockUser": {const x=find("users",+k);if(confirm(t(x.blocked?"unblock":"block")+" "+x.login+"?")){await api("users/"+(x.blocked?"unblock":"block"),{id:x.id});await load();}return;}
      case "resetTask": if(confirm(t("resetTeams")+"?")){await api("tasks/reset",{id:+k});await load();}return;
      case "restoreSync": if(confirm(t("restoreImport")+"?")){await api("sync/restore",{});await load();}return;
      case "theme":
        document.documentElement.dataset.theme=document.documentElement.dataset.theme==="dark"?"light":"dark";
        localStorage.slhTheme=document.documentElement.dataset.theme; return;
      case "localAuth":
        if(db)return;
        localAuthMode=["parent","admin","login"].includes(k)?k:"";
        render();
        return;
      case "courseManage": coursePicking=true;courseMarked.clear();break;
      case "courseCancel": coursePicking=false;courseMarked.clear();break;
      case "courseAll": if(courseMarked.size===db.courses.length)courseMarked.clear();else db.courses.forEach(x=>courseMarked.add(x.id));break;
      case "courseSelected": if(courseMarked.size) courseDelete([...courseMarked]);return;
      case "status": {const x=find("tasks",+k);openModal(`<h2>${h(x.title)}</h2><p>${tr("Change local task status?","Изменить локальный статус задания?","Тапсырма күйін өзгерту керек пе?")}</p><div class="tools">${["completed","past","upcoming"].map(v=>button(t(v==="upcoming"?"upcomingStatus":v),"setStatus "+x.id+" "+v)).join("")}${button(t("cancel"),"close")}</div>`);return;}
      case "setStatus": if(confirm(t("confirm"))){await api("tasks/status",{id:k,status:id});closeModal();await load();}return;
      case "courseDeleteAll": courseDelete(db.courses.map(x=>x.id));return;
      case "confirmCourses": await api("courses/remove",{ids:window.courseDeleteIds,delete_tasks:$("#deleteRelated").checked});closeModal();coursePicking=false;courseMarked.clear();await load();return;
      case "dismissGraph": graphReport=null;render();return;
      case "graphSync": {
        el.disabled=true;
        try {
          if(location.hostname!=="localhost") {location.assign("http://localhost:8000/");return;}
          const r=await api("graph/start",{offset:-new Date().getTimezoneOffset(),since:$("#graphSince")?.value||"2026-09-01"}); if(r) location.assign(r.url);
        } catch(err) {graphReport={ok:false,code:"local_start_failed",stage:"OAuth initialization",message:err.message};render();}
        finally {el.disabled=false;}
        return;
      }
      case "refresh":
        await load();
        return;
      case "logout":
        graphReport = null;
        await api("auth/logout", {});
        db = null;
        parentOwner=null; parentStudent=""; parentCourse=""; parentFilter="all"; adminRoleFilter=adminStateFilter="";
        localAuthMode = "";
        go("dashboard");
        return;
      case "go":
        go(k);
        return;
      case "month":
        month += +k;
        break;
      case "week":
        week += +k;
        break;
      case "date":
        go("tasks");
        dateFilter = k;
        break;
      case "manageTasks":
        deleting = true;
        expanded = null;
        break;
      case "cancelSelection":
        endSelection();
        break;
      case "markVisible": {
        const boxes = [...document.querySelectorAll("[data-mark]")];
        const all = boxes.every(box=>marked.has(+box.dataset.mark));
        marked.clear();
        if (!all) boxes.forEach(box=>marked.add(+box.dataset.mark));
        break;
      }
      case "removeMarked":
      case "removeEvery": {
        if (page!=="tasks" || (a==="removeMarked"&&!deleting)) return;
        const all = a==="removeEvery";
        const ids = all ? db.tasks.map(x=>x.id) : [...marked];
        if (!ids.length || !confirm(t(a)+" ("+ids.length+")?\n"+
          (all?t("everyWarning")+"\n":"")+t("removeWarning"))) return;
        el.disabled=true;
        try {
          await api("tasks/remove",{ids});
          endSelection();
          expanded=null;
          await load();
        } finally { el.disabled=false; }
        return;
      }
      case "filter":
        marked.clear();
        filter = k;
        dateFilter = "";
        break;
      case "expand":
        expanded = expanded === +k ? null : +k;
        break;
      case "edit":
        edit(k, +id);
        return;
      case "delete":
        if(k==="courses"){courseDelete([+id]);return;}
        if (confirm(t(k === "family" ? "stopShare" : "confirm") + (k==="tasks"?"\n"+t("removeWarning"):""))) {
          await api(k + "/delete", { id });
          await load();
        }
        return;
      case "close":
        closeModal();
        return;
    }
    content();
  } catch (err) {
    error(err);
  }
});
document.addEventListener("input", (e) => {
  if (e.target.id === "search") {
    endSelection();
    query = e.target.value;
    content();
  }
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeModal();
  if (["Enter"," "].includes(e.key)&&e.target.matches("[data-mark],[data-course-mark]")){e.preventDefault();e.target.click();}
});
document.addEventListener("change", async (e) => {
  let el = e.target;
  if(db?.me.role==="admin" && ["adminRoleFilter","adminStateFilter"].includes(el.id)){if(el.id==="adminRoleFilter")adminRoleFilter=el.value;else adminStateFilter=el.value;content();return;}
  if (db?.me.role==="parent" && ["parentStudent","parentCourse","parentFilter"].includes(el.id)) {
    if(el.id==="parentStudent"){parentStudent=el.value;parentCourse="";parentFilter="all";}
    else if(el.id==="parentCourse")parentCourse=el.value;
    else parentFilter=el.value;
    content(); return;
  }
  if(el.id==="graphSince"&&el.value){localStorage["slhGraphSince:"+db.me.id]=el.value;return;}
  if (el.id === "lang") {
    localStorage.slhLang = lang = el.value;
    render();
  }
  if (el.dataset.mark) {
    const id=+el.dataset.mark;
    if (el.checked) marked.add(id); else marked.delete(id);
    el.closest(".task").classList.toggle("marked",el.checked);
    const del=$('[data-act="removeMarked"]');
    del.disabled=!marked.size;
    del.textContent=t("removeMarked")+" ("+marked.size+")";
    $('[data-act="markVisible"]').textContent=t(marked.size===document.querySelectorAll("[data-mark]").length?"clearMarks":"markVisible");
    return;
  }
  if (el.id === "courseFilter") {
    marked.clear();
    courseFilter = el.value;
    content();
  }
  if (el.id === "sort") {
    sort = el.value;
    content();
  }
  if (el.type === "checkbox" && el.dataset.id) {
    el.disabled = true;
    try {
      await api("tasks/toggle", { id: el.dataset.id });
      await load();
    } catch (err) {
      error(err);
      el.disabled = false;
      el.checked = !el.checked;
    }
  }
});
document.addEventListener("submit", async (e) => {
  e.preventDefault();
  let f = e.target,
    v = Object.fromEntries(new FormData(f));
  let submit = f.querySelector(".primary");
  submit.disabled = true;
  try {
    if (f.id === "local-auth") {
      await api("auth/"+(f.dataset.mode==="login"?"login":"register"),v);
      localAuthMode="";
      page="dashboard";query="";month=week=0;endSelection();
    } else {
      if(f.dataset.table==="tasks"&&f.dataset.id&&v.deadline!==(find("tasks",+f.dataset.id).deadline||"")&&!confirm(tr("Change the deadline locally? Teams will not be changed.","Изменить дедлайн локально? В Teams он не изменится.","Мерзімді жергілікті өзгерту керек пе? Teams өзгермейді.")))return;
      await api(f.dataset.table + "/save", { ...v, id: f.dataset.id });
      closeModal();
      filter = "all";
      dateFilter = "";
    }
    await load();
  } catch (err) {
    error(err);
  } finally {
    submit.disabled = false;
  }
});
load().catch(error);

window.addEventListener("focus", () => {
  if (db?.me.role === "parent" && $(".modal.hidden"))
    load().catch(error);
});

document.addEventListener("slh-updated", async () => {
  if (db?.me.role !== "student" || !$(".modal.hidden")) return;
  try {
    const fresh = await api("state");
    if (!fresh || !db || db.me.id !== fresh.me.id) return;
    if (JSON.stringify(fresh) !== JSON.stringify(db)) {
      db = fresh;
      content();
    }
  } catch (err) {
    error(err);
  }
});
