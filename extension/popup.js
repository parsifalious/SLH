const sections = {
  upcoming: "Upcoming",
  past: "Past due",
  completed: "Completed",
  current: "Открытый раздел",
};
const $ = (id) => document.getElementById(id);
function status(r) {
  $("message").textContent =
    r.error ||
    (!r.when
      ? ""
      : new Date(r.when).toLocaleTimeString() +
        " · Видно " +
        r.count +
        ", добавлено " +
        r.created +
        ", сроки обновлены " +
        r.changed +
        ", пропущено " +
        r.skipped + (r.verified ? "\nСохранено по предметам\n"+Object.entries(r.verified).map(([name,n])=>name+" · "+n).join("\n") : ""));
}
async function update() {
  let data = await chrome.storage.session.get(["settings", "status", "detailProgress"]);
  if(data.settings)$("activeDate").textContent=(data.settings.since||"2026-09-01").split("-").reverse().join(".");
  $("live").hidden = !data.settings;
  $("idle").hidden = !!data.settings;
  status(data.status || {});
  if(data.detailProgress?.message&&!data.status?.error)$("message").textContent=data.detailProgress.message;
  $("bulk-details").disabled=$("full-details").disabled=!!data.detailProgress?.running;
}
async function action(k) {
  if(k==="preview" && !$("since").reportValidity())return;
  $("since").disabled=true;
  $("message").textContent = "Проверяю разделы Teams. Не закрывай окно…";
  $("start").disabled = true;
  $("preview").disabled = true;
  try {
    let r = await chrome.runtime.sendMessage({
      action: k,
      since: $("since").value,
    });
    if (r.error) return status(r);
    if (k !== "preview") {
      $("settings").hidden = true;
      await update();
      return;
    }
    $("settings").hidden = false;
    $("account").textContent = r.account.name + " (@" + r.account.login + ")";
    $("rows").replaceChildren();
    for (const row of r.rows) {
      const item = document.createElement("article"),
        info = document.createElement("small");
      item.textContent = row.title;
      info.textContent = [
        row.subject==="Teams · Unassigned" ? "Пропущено · нет названия" : row.subject,
        sections[row.status],
        row.due ? row.due.replace("T", " ") : "Срок не указан",
      ]
        .filter(Boolean)
        .join(" · ");
      item.append(info);
      const source = document.createElement("small");
      source.textContent = row.via+" · " + (row.sourceLabel || "предмет не прочитан");
      item.append(source);
      $("rows").append(item);
    }
    $("start").disabled = !r.rows.length;
    const summary = r.checked
      .map(
        (k) =>
          sections[k] +
          " " +
          (k === "current"
            ? r.rows.length
            : r.rows.filter((x) => x.status === k).length),
      )
      .join(" · ");
    $("message").textContent =
      (summary ? summary + ". " : "") +
      "До начала семестра · "+r.older+" · Без даты · "+r.undated+"\n" +
      (r.partial || r.checked.length < 3
        ? "Проверены не все разделы. Открой недостающий раздел вручную и повтори. "
        : "") +
      (r.rows.length
        ? "Без совпадения · "+r.rows.filter(x=>x.subject==="Teams · Unassigned").length+""
        : r.older || r.undated ? "Подходящих заданий нет." : r.empty.length
          ? "Teams показывает пустой список."
          : "Карточки не распознаны.") + (r.checked.length < 3 || !r.rows.length ? " " + r.diagnostic : "");
  } catch (e) {
    status({ error: e.message });
  } finally {
    $("since").disabled=false;
    $("preview").disabled = false;
  }
}
for (const k of ["preview", "start", "now", "stop"])
  $(k).onclick = () => action(k);
update();
$("since").onchange=()=>{$("settings").hidden=true;$("start").disabled=true;$("message").textContent="Повтори проверку с новой датой.";};

$("details").onclick=async()=>{
 $("details").disabled=true;
 try {const r=await chrome.runtime.sendMessage({action:"details"}); $("message").textContent=r.error||r.message;}catch(e){$("message").textContent=e.message;}finally{$("details").disabled=false;}
};

async function materialImport(force){
 const b=$("bulk-details"),f=$("full-details");
 b.disabled=f.disabled=true;
 $("message").textContent=force?"Полная проверка материалов…":"Проверяю новые и отсутствующие материалы…";
 try{
   const r=await chrome.runtime.sendMessage({action:"bulk-details",force});
   $("message").textContent=r.error||r.message;
 }catch(e){$("message").textContent=e.message;}
 finally{b.disabled=f.disabled=false;}
}
$("bulk-details").onclick=()=>materialImport(false);
$("full-details").onclick=()=>materialImport(true);
chrome.storage.onChanged.addListener((changes,area)=>{
 if(area==="session"&&changes.detailProgress){
   const p=changes.detailProgress.newValue;
   $("bulk-details").disabled=$("full-details").disabled=!!p?.running;
   if(p)$("message").textContent=p.message||`Задания: ${p.done}/${p.total} · ошибок: ${p.failures.length}`;
 }
});
