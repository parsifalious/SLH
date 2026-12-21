(async () => {
  try {
// Self-contained functions run in an isolated world in the selected tab.
function parseDeadline(raw, now = new Date(), section = "") {
  const s = raw
    .toLowerCase()
    .replace(/[\u00a0\u202f]/g, " ")
    .replace(/ё/g, "е");
  const clock = s.match(/(?:^|[^\d])(\d{1,2}):([0-5]\d)\s*([ap]\.?m\.?)?/i);
  if (!clock) return null;
  let hour = +clock[1],
    minutes = +clock[2];
  if (clock[3]) {
    if (hour > 12 || hour < 1) return null;
    hour = (hour % 12) + (clock[3][0] === "p" ? 12 : 0);
  }
  if (hour > 23) return null;
  let d = new Date(now),
    day,
    month,
    year;
  const months = [
    "jan(?:uary)?|янв[а-я]*",
    "feb(?:ruary)?|фев[а-я]*",
    "mar(?:ch)?|мар[а-я]*",
    "apr(?:il)?|апр[а-я]*",
    "may|ма[йя]",
    "jun(?:e)?|июн[а-я]*",
    "jul(?:y)?|июл[а-я]*",
    "aug(?:ust)?|авг[а-я]*",
    "sep(?:t(?:ember)?)?|сен[а-я]*",
    "oct(?:ober)?|окт[а-я]*",
    "nov(?:ember)?|ноя[а-я]*",
    "dec(?:ember)?|дек[а-я]*",
  ];
  const rel = s.match(/today|tomorrow|yesterday|сегодня|завтра|вчера/);
  const iso = s.match(/\b(20\d\d)-(\d\d)-(\d\d)\b/);
  const num = s.match(/\b(\d{1,2})([./])(\d{1,2})\2(20\d\d)\b/);
  if (iso) {
    year = +iso[1];
    month = +iso[2] - 1;
    day = +iso[3];
  } else if (num) {
    const us = num[2] === "/" && /\bdue\b|[ap]m/.test(s);
    month = +num[us ? 1 : 3] - 1;
    day = +num[us ? 3 : 1];
    year = +num[4];
  } else {
    for (let i = 0; i < 12; i++) {
      const name = "(?:" + months[i] + ")";
      const a = s.match(
        new RegExp(
          "(?:^|[^0-9])([0-3]?[0-9]) +" +
            name +
            "(?![a-zа-я])\\.?[,]?(?: +(20[0-9]{2}))?",
        ),
      );
      const b = s.match(
        new RegExp(
          "(?:^|[^a-zа-я])" +
            name +
            "\\.? +([0-3]?[0-9])(?:st|rd|th|nd)?(?![0-9:])[,]?(?: +(20[0-9]{2}))?",
        ),
      );
      if (a || b) {
        let m = a || b;
        day = +m[1];
        month = i;
        year = Number(m[2]) || now.getFullYear();
        if (!m[2]) {
          const candidate=new Date(year,month,day);
          if(section==="past" || section==="completed"){
            if(candidate>now) year--;
          } else if(section==="upcoming"){
            if(candidate<new Date(year,now.getMonth(),now.getDate())) year++;
          } else if(candidate-now>183*86400000) year--;
        }
        break;
      }
    }
  }
  if (day !== undefined) {
    d.setFullYear(year, month, day);
    if (d.getMonth() !== month || d.getDate() !== day) return null;
  } else if (rel)
    d.setDate(
      d.getDate() +
        (/tomorrow|завтра/.test(rel[0])
          ? 1
          : /yesterday|вчера/.test(rel[0])
            ? -1
            : 0),
    );
  else return null;
  const pad = (x) => String(x).padStart(2, "0");
  return (
    d.getFullYear() +
    "-" +
    pad(d.getMonth() + 1) +
    "-" +
    pad(d.getDate()) +
    "T" +
    pad(hour) +
    ":" +
    pad(minutes)
  );
}
function tabStatus(el) {
  const label = (el.innerText || el.getAttribute("aria-label") || "")
    .trim()
    .replace(/\s+/g," ").replace(/[, ]+(?:tab|вкладка|selected|выбрано)\b.*$/i, "").replace(/\s*\(?\d+\)?$/, "");
  if (/^(upcoming|предстоящие|назначенные|алдағы)$/i.test(label))
    return "upcoming";
  if (
    /^(past due|просроченные|просрочено|с истекшим сроком|мерзімі өткен)$/i.test(
      label,
    )
  )
    return "past";
  if (
    /^(completed|выполненные|завершенные|завершённые|выполнено|аяқталған)$/i.test(
      label,
    )
  )
    return "completed";
  return "";
}
function rootsOfPage() {
  const roots = [document];
  for (const root of roots)
    for (const el of root.querySelectorAll("*"))
      {
        const shadow = el.shadowRoot;
        if (shadow) roots.push(shadow);
      }
  return roots;
}
function shown(el) {
  if (!el?.getClientRects) return false;
  return (
    !!el.getClientRects().length &&
    getComputedStyle(el).visibility !== "hidden" &&
    !el.closest(
      "[hidden],[aria-hidden=true],[role=log],[contenteditable=true]",
    )
  );
}
function tabsOf(roots) {
  const tabs = {};
  for (const root of roots)
    for (const e of root.querySelectorAll(
      "[role=tab],button,[role=button],a,[data-tab-id],[role=tablist] *,[tabindex],li,div,span",
    )) {
      if (e.children.length > 6 || e.textContent.length > 80 || !shown(e) || e.closest("article,[role=log]")) continue;
      const k = tabStatus(e);
      if (k && (!tabs[k] || e.getAttribute("role") === "tab")) tabs[k] = e;
    }
  return tabs;
}
function picked(e) {
  return e.matches(
    "[aria-selected=true],[aria-current=page],[aria-pressed=true],[data-state=active],[aria-current=true],[data-selected=true],[data-is-selected=true],.is-selected,.selected,.active,[class*='-selected' i]",
  );
}
function dayLabel(s) {
  if (!s || s.length > 105) return "";
  const label = s.replace(/\s+/g, " ").trim();
  if (
    !/^(?:(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|пн|вт|ср|чт|пт|сб|вс)[,.]? )?(?:[a-zа-яё]{3,12}\.? +\d{1,2}(?:st|nd|rd|th)?(?:\b|,)|\d{1,2} +[a-zа-яё]{3,12}|\d{1,2}[./]\d{1,2}[./]\d{4}|20\d\d-\d\d-\d\d|today|yesterday|tomorrow|сегодня|вчера|завтра)/i.test(
      label,
    )
  )
    return "";
  if (/\d:\d\d/.test(label)) return "";
  return parseDeadline(label + " 00:00") ? label : "";
}
function cleanLine(s) {
  return String(s || "").replace(/\s+/g, " ").trim();
}
function readAssignments(section = "", roots = rootsOfPage()) {
  const results = [],
    seen = new Set(),
    keys = new Set();
  let candidates = 0,
    empty = false,
    scope = false;
  const tabs = tabsOf(roots);
  const selected =
    section || Object.keys(tabs).find((k) => picked(tabs[k])) || "";
  const onList =
    selected ||
    Object.keys(tabs).length >= 2 ||
    roots.some(r=>r.querySelector('div[class*="row3Text" i]') && r.querySelector('div[class*="row1Text" i]')) ||
    /^assignments?\./.test(location.hostname) ||
    /assignments/i.test(location.pathname) ||
    roots.some(root => /(?:^|\n)\s*(?:Due at|Срок сдачи)[^\n]*\n[A-Z]{2,10}[ -]?\d{3,5}\b/im.test((root.body || root.host)?.innerText || "")) ||
    roots.some((r) =>
      Array.from(r.querySelectorAll("h1,h2,[role=heading]")).some(
        (x) =>
          shown(x) && /^(assignments|задания)$/i.test(cleanLine(x.innerText)),
      ),
    );
  if (!onList) return { rows: [], candidates, scope, empty };
  scope = true;
  const exactCards=roots.flatMap(r=>[...r.querySelectorAll('[data-test="assignment-card"]')]).filter(shown);
  if(exactCards.length){
    for(const card of exactCards){
      const title=card.querySelector('[data-test="assignment-card-title-all-up-view"]')?.textContent.trim();
      const subject=card.querySelector('[data-testid="card-classOrModuleName"]')?.textContent.trim();
      if(!title||!subject||!card.id)continue;
      const points=card.querySelector('[data-testid="action-contentArea1"]')?.textContent.trim()||"";
      const grade=points.match(/\d+(?:[.,]\d+)?\s*\/\s*\d+(?:[.,]\d+)?/)?.[0]||"";
      const group=card.closest('[role="group"]');
      const date=group?.querySelector('[class*="date-group-label-date"]')?.textContent.trim()||"";
      const time=card.querySelector('[class*="past-due-date"]')?.textContent.trim()||card.innerText.split("\n").find(x=>/^(Due|Submitted) at /i.test(x.trim()))||"";
      const completed=!!grade||!!card.querySelector('[aria-label="Turned in"]')||selected==='completed';
      const due=completed ? (date?parseDeadline(date+' 00:00',new Date(),'completed')?.slice(0,10):'') : parseDeadline(date+' '+time,new Date(),selected)||'';
      results.push({title:title.slice(0,4096),subject,context:subject,row3:true,ident:card.id,grade,grade_read:!!grade||!!card.querySelector('[aria-label="Turned in"]'),max_points:grade?grade.split("/")[1].trim():points.match(/(?:points possible|points|pts)\s*[:]?\s*(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s*(?:points possible|points|pts)/i)?.slice(1).find(Boolean)||"",due,due_is_group:completed,status:completed?"completed":selected,link:"",hints:[]});
    }
    return {rows:results,candidates:exactCards.length,scope,empty:false};
  }

  const marker =
    /^(?:due(?:\s|$|:)|срок(?:\s|$|:)|сдать до|выполнить до|дата сдачи|дата выполнения|крайний срок|сдать к|срок отправки|мерзімі)/i;
  const statusLine =
    /^(?:past due|late|turned in|returned|submitted|not turned in|graded|viewed|assigned|completed|missing|сдано|возвращено|просрочено|не сдано|оценено|просмотрено|назначено|выполнено|без оценки|no points|\d+(?:\s*\/\s*\d+)?(?:\s*(?:pts|points|балл[а-я]*))?|\.\.\.)$/i;
  const metadataLine = /^(?:(?:submitted|turned in|returned|graded|completed|viewed|assigned)(?:\s+(?:late|at|on|by|today|yesterday|\d).*)?|(?:сдано|возвращено|оценено)(?:\s+.*)?|\d+(?:[.,]\d+)?(?:\s*\/\s*\d+(?:[.,]\d+)?)?\s*(?:points?|pts|балл[а-я]*|%)|\d+(?:[.,]\d+)?\s*\/\s*\d+(?:[.,]\d+)?|(?:no points|not graded|points possible))$/i;
  const validTitle = v => !!v && !statusLine.test(v) && !metadataLine.test(v) && !marker.test(v) && !dayLabel(v) && !/^\d{1,2}:\d\d/.test(v);
  const tidy = x => cleanLine(String(x || "").normalize("NFKC")
    .replace(/[\u200b-\u200f\ufeff]/g,"").replace(/[‐‑–—_]/g,"-"));
  const coursePattern = /(?:^|[^a-z])([a-z]{2,10})[ -]*(\d{3,5})(?!\d)/i;
  const asCourse = x => {
    const text = tidy(x).replace(/\b(?:fall|spring|summer|winter|semester|term|group|year|autumn)[ -]*\d{3,5}\b/gi," "), m = text.match(coursePattern);
    if (!m || (/^20\d\d$/.test(m[2]) && /[ -]20\d\d/.test(m[0])) || /^(?:lab|week|due|homework|task|quiz|module|chapter|assignment|dec|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov)$/i.test(m[1])) return "";
    return tidy(m[1].toUpperCase()+m[2]+" "+text.slice(m.index+m[0].length).replace(/^[- :]+/,"")).slice(0,100);
  };
  const isCourse = s => !!asCourse(s) && /^[a-z]{2,10}[ -]*\d{3,5}/i.test(tidy(s));
  function footer(box, title) {
    for (let n=0; box && n<4 && box!==document.body; n++,box=box.parentElement) {
      if ((box.innerText||"").length>900 ||
          box.querySelectorAll("article,[role=listitem],[data-assignment-id]").length>1 ||
          (box.innerText||"").split("\n").filter(x=>marker.test(tidy(x))).length>1) break;
      const labels = [];
      for (const el of [box,...box.querySelectorAll("span,div,p,small,[title],[aria-label]")]) {
        if (!shown(el)) continue;
        for (const val of [el.getAttribute("title"),el.getAttribute("aria-label"),
            el.childElementCount<3 && el.innerText]) {
          if (!val || val.includes("\n") || tidy(val)===title || val.length>220) continue;
          const course=asCourse(val);
          if (course) labels.push(course);
        }
      }
      const codes = new Set(labels.map(x=>x.split(" ")[0]));
      if (codes.size>1) return "";
      if (labels.length) return labels.find(x=>isCourse(x)&&x.includes(" ")) || labels[0];
      if (box.matches("article,li,[role=listitem],[data-assignment-id]")) break;
    }
    return "";
  }
  const linesOf = (e) => {
    const lines = (e.innerText || "").split(/[\n\t]+/).map(tidy).filter(Boolean);
    if (lines.some(isCourse) && lines.length >= 2 && !lines.some(x=>marker.test(x)&&asCourse(x))) return lines;
    const parts = [];
    const walker = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const str = tidy(node.data);
      if (str && shown(node.parentElement)) parts.push(str);
    }
    for (let i=0;i<parts.length-1;i++) {
      if (/^[a-z]{2,10}$/i.test(parts[i]) && /^\d{3,5}(?!\d)/.test(parts[i+1]) && asCourse(parts[i]+parts[i+1]))
        parts.splice(i,2,parts[i]+parts[i+1]);
    }
    if ((parts.some(isCourse) || parts.some(x=>marker.test(x)||statusLine.test(x))) && parts.length > lines.length)
      return parts.join("\n").replace(/(Due at|Срок сдачи:?)\n(?=\d)/gi,"$1 ").replace(/(\d:\d\d)\n([AP]M)/gi,"$1 $2").split("\n");
    return lines;
  };
  for (const root of roots) {
    let day = "", previousDate = "";
    const dated = raw => parseDeadline(raw,new Date(),selected);
    // Resolve each CSS-module row3Text to its own card before scanning children.
    const thirdRows=new Map(), owners=new WeakMap();
    const selector='div[class*="row3Text" i]';
    for(const el of root.querySelectorAll(selector)){
      if(!shown(el) || ![...el.classList].some(k=>/^row3Text(?:[_-]|$)/i.test(k)))continue;
      const rawName=cleanLine(el.innerText||el.textContent);
      const tip=cleanLine(el.getAttribute("title")||el.querySelector("[title]")?.title);
      const subject=(tip && (!rawName || tip.startsWith(rawName.replace(/(?:…|\.\.\.)$/,""))))?tip:rawName;
      if(!subject || subject.length>220)continue;
      let node=el.parentElement;
      for(let i=0;node && i<10 && node!==document.body;i++,node=node.parentElement){
        if(node.innerText.length>1200 || node.querySelectorAll(selector).length!==1)break;
        const first=node.querySelector('[class*="row1Text" i]');
        const lines=linesOf(node);
        const candidates=lines.filter(v=>v!==tidy(rawName) && validTitle(v));
        if(!first && !candidates.length)continue;
        if(!first && !lines.some(v=>marker.test(v)||statusLine.test(v)) && node.parentElement?.querySelectorAll(selector).length===1 && !node.matches('article,[role=listitem],[data-assignment-id],button,[role=button]'))continue;
        const explicit = [...node.querySelectorAll('[data-test="assignment-title"],[data-testid="assignment-title"],[class*="row1Text" i],[class*="row2Text" i]')].map(n=>tidy(n.innerText)).find(v=>validTitle(v)&&v!==tidy(rawName)&&v!==tidy(subject));
        thirdRows.set(node,{subject,title:explicit||candidates.find(v=>v!==tidy(subject))});
        for(const child of node.querySelectorAll("*"))owners.set(child,node);
        break;
      }
    }
    for (const e of root.querySelectorAll(
      "div,p,span,section,li,article,tr,td,time,button,a,h1,h2,h3,h4,h5,strong,b,[role],[aria-label],[data-testid]",
    )) {
      if (!shown(e) || e.closest("[role=tablist],[role=tab],nav"))
        continue;
      if(owners.has(e) && seen.has(owners.get(e)))continue;
      let parent = e.parentElement;
      while (parent && !seen.has(parent)) parent = parent.parentElement;
      if (parent) continue;
      const raw = e.innerText || "";
      if (
        raw.length > 1000 ||
        e.closest(
          '[role=log],[contenteditable=true],aside,[data-tid="chat-pane-list"]',
        )
      )
        continue;
      const single = cleanLine(raw);
      if (
        /^(?:No (?:upcoming |past due |completed )?assignments|Нет (?:предстоящих |просроченных |выполненных )?заданий)/i.test(
          single,
        )
      )
        empty = true;
      const header = dayLabel(single);
      if(header && e.parentElement && dayLabel(cleanLine(e.parentElement.innerText)) &&
        /\b20\d\d\b/.test(e.parentElement.innerText) && !/\b20\d\d\b/.test(single))continue;
      if (
        header &&
        !e.closest("article") &&
        (!raw.includes("\n") || /\b20\d\d\b/.test(single)) &&
        !isCourse(single)
      ) {
        const hints=[e.getAttribute("datetime"),e.getAttribute("aria-label"),e.getAttribute("title"),header].filter(Boolean);
        const explicit=hints.find(v=>/\b20\d\d\b/.test(v));
        let date=dated((explicit||header).replace(/^(20\d\d-\d\d-\d\d)T.*/,"$1")+" 00:00")?.slice(0,10);
        if (!date) date=dated(header+" 00:00")?.slice(0,10);
        if (!explicit && date && previousDate && (selected==="past"||selected==="completed")){
          const delta=Date.parse(date)-Date.parse(previousDate);
          if(delta>180*86400000)date=String(+date.slice(0,4)-Math.round(delta/(365*86400000)))+date.slice(4);
        }
        day = date || "";
        if(day)previousDate=day;
        continue;
      }
      const label = cleanLine(e.getAttribute("aria-label") || e.getAttribute("title"));
      const isCard = e.matches(
        'article,li,[role=listitem],[role=row],tr,[class*="assignment-card" i],[data-testid*="assignment-card" i],a[href*="assignment" i],[data-assignment-id],[role=button],button',
      );
      const timeLine = [single, label].find(
        (s) =>
          s.length < 170 &&
          (marker.test(s) ||
            e.tagName === "TIME" ||
            (/^\d{1,2}:\d\d/.test(s) && day)),
      );
      const completedMark=selected==="completed" && /^(turned in|returned|graded|submitted|сдано|оценено|возвращено)$/i.test(single);
      if (!thirdRows.has(e) && !timeLine && !isCard && !isCourse(single) && !completedMark) continue;
      if (timeLine && /^due (?:\d+ days? ago|in \d+ days?)$/i.test(timeLine))
        continue;
      let box = e;
      for (let j = 0; j < 8 && box; j++, box = box.parentElement) {
        if (box === document.body || box.innerText?.length > 1000) break;
        if (!thirdRows.has(box) && box.querySelector(selector)) break;
        const row3=thirdRows.get(box);
        const lines = linesOf(box);
        if (lines.length < 2) continue;
        if (lines.some(x => /^(upcoming|предстоящие)$/i.test(x)) && lines.some(x => /^past due$/i.test(x))) break;
        if (!row3 && !lines.some(isCourse) && box.parentElement && box.parentElement.innerText?.length < 650 &&
            linesOf(box.parentElement).filter(isCourse).length === 1 && !box.matches("article,[role=listitem]")) continue;
        if (
          lines.filter((x) => marker.test(x)).length > 1 ||
          (!row3 && lines.filter(isCourse).length > 1 && !box.matches("article,[role=listitem],[data-assignment-id]")) ||
          box.querySelectorAll("article,[role=listitem]").length > 1
        )
          break;
        const dueIndex = lines.findIndex(
          (x) => marker.test(x) || /^\d{1,2}:\d\d/.test(x),
        );
        const courseIndex = lines.findLastIndex(isCourse);
        const finished = selected==="completed" && lines.length>=3 && lines.some(v=>/^(turned in|returned|graded|submitted|сдано|оценено|возвращено)$/i.test(v));
        const card = !!row3 || finished || box.matches(
          'article,li,[role=listitem],[role=row],tr,[class*="assignment" i],[data-testid*="assignment" i],a[href*="assignment" i],[data-assignment-id],[role=button],button',
        );
        if (
          dueIndex < 0 &&
          courseIndex < 0 && !finished && !row3 &&
          !(
            card &&
            selected &&
            box.matches(
              'article,[role=listitem],[role=row],tr,[class*="assignment" i],[data-assignment-id],a[href*="assignment" i]',
            )
          )
        )
          continue;
        if (
          !card &&
          courseIndex < 0 &&
          lines.length < 3 &&
          box.parentElement &&
          linesOf(box.parentElement).length === 3
        )
          continue;
        const info = lines.filter(
          (x) =>
            validTitle(x) &&
            !marker.test(x) &&
            !/^\d{1,2}:\d\d/.test(x) &&
            !dayLabel(x) &&
            !/^(upcoming|предстоящие|задания|assignments)$/i.test(x),
        );
        if (!info.length) continue;
        let courseTitle =
          row3?.subject || lines[courseIndex] || (info.length > 1 ? info[info.length - 1] : "");
        const tn = box.querySelector(
          '[data-testid*="title" i],[class*="title" i],h2,h3,h4,[role=heading]',
        );
        const title = cleanLine(
          row3?.title || (tn && info.includes(cleanLine(tn.innerText)) && cleanLine(tn.innerText)!==courseTitle ? tn.innerText : "") ||
            (dueIndex > 0 &&
            info.includes(lines[dueIndex - 1]) &&
            lines[dueIndex - 1] !== courseTitle
              ? lines[dueIndex - 1]
              : info.find(
                  (x, i) =>
                    x !== courseTitle &&
                    !(i === 0 && info.length >= 3 && /^[A-Z]{1,2}$/.test(x)),
                )),
        );
        if (
          !title ||
          title === courseTitle ||
          title.length > 160 ||
          !validTitle(title)
        )
          continue;
        if (!card && courseIndex < 0 && dueIndex < 0) continue;
        // Only inspect the nearest assignment, never the whole list.
        let cardRoot=box.closest("article,[role=listitem],[data-assignment-id],[role=row]") || box;
        if(cardRoot.innerText?.length>950 || cardRoot.innerText?.split("\n").filter(v=>marker.test(tidy(v))).length>1)cardRoot=box;
        const fields=[...cardRoot.querySelectorAll('[data-tid*="class" i],[data-testid*="class" i],[class*="className" i],[class*="course" i],[class*="teamName" i],[data-testid*="subject" i]')].filter(shown);
        const names=fields.flatMap(el=>[el.title,el.innerText,el.getAttribute("aria-label")]).map(tidy).filter(v=>v&&v!==title&&v.length<=120);
        const extra=[];
        for (const node of cardRoot.querySelectorAll("[title],[aria-label],small,span,p,div")) {
          if(!shown(node))continue;
          for(const raw of [node.title,node.getAttribute("aria-label"),node.childElementCount===0&&node.innerText]){
            if(!raw || typeof raw!=="string")continue;
            const val=tidy(raw).replace(/^(?:course|class|subject|team|предмет|курс|команда|класс)\s*[:–-]\s*/i,"");
            if(val.length>=2 && val.length<=120 && val!==title && !statusLine.test(val) && !metadataLine.test(val) &&
              !marker.test(val) && !dayLabel(val) && !/^\d+:\d+/.test(val))extra.push(val);
          }
        }
        const hints=[...new Set([...names,...lines.slice(dueIndex>=0?dueIndex+1:1).filter(v=>v!==title&&!statusLine.test(v)&&!metadataLine.test(v)&&!marker.test(v)&&v.length<=120)])];
        const bottom=hints.map(asCourse).filter(Boolean);
        hints.push(...[...new Set(extra)].filter(x=>!hints.includes(x)).slice(0,12));
        const ambiguous=!row3 && new Set(bottom.map(x=>x.split(" ")[0])).size>1;
        courseTitle = row3?.subject || bottom[0] || names[0] || (isCourse(courseTitle) && asCourse(courseTitle)) || footer(box,title) || courseTitle;
        const ids=new Set();
        const guid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
        const addId=v=>{if(guid.test(v))ids.add(v.toLowerCase())};
        for(const node of [cardRoot,...cardRoot.querySelectorAll("[data-class-id],[data-team-id],[data-group-id],a[href]")]){
          for(const k of ["data-class-id","data-team-id","data-group-id"]) addId(node.getAttribute(k));
          if(typeof node.href==="string"){
            let url=node.href;
            for(let i=0;i<3;i++){
              for(const m of url.matchAll(/(?:[?&"'](?:classId|teamId|groupId|educationClassId)["']?\s*[:=]\s*["']?|\/classes\/)([0-9a-f-]{36})/ig)) addId(m[1]);
              try{url=decodeURIComponent(url)}catch{break}
            }
          }
        }
        const team=ids.size===1?[...ids][0]:"";
        if (seen.has(box)) break;
        seen.add(box);
        const time = box.querySelector("time");
        const dueLabel = lines[dueIndex] || timeLine || time?.innerText || "";
        const rawDate = time?.getAttribute("datetime") || "";
        const clock = dueLabel.match(/\d{1,2}:\d{2}\s*(?:[ap]\.?m\.?)?/i)?.[0] ||
          lines.find(x=>/^\d{1,2}:\d{2}/.test(x));
        let due = "";
        if (/^20\d\d-\d\d-\d\dT/.test(rawDate) && !isNaN(Date.parse(rawDate))) {
          const dt=new Date(rawDate);
          due=new Date(+dt-dt.getTimezoneOffset()*60000).toISOString().slice(0,16);
        } else if (/^20\d\d-\d\d-\d\d$/.test(rawDate)) {
          due=(clock && dated(rawDate+" "+clock)) || rawDate;
        }
        const labels=[dueLabel,time?.title,time?.getAttribute("aria-label")].filter(Boolean);
        for(const value of labels.filter(x=>/\b20\d\d\b/.test(x))){
          due ||= dated(value) || (clock && dated(value+" "+clock)) || dated(value+" 00:00")?.slice(0,10);
        }
        for(const value of labels)due ||= dated(value);
        if(!due && day && clock)due=dated(day+" "+clock);
        const dateOnly=dayLabel(dueLabel.replace(marker,"").trim()) || day;
        if(!due && dateOnly)due=dated(dateOnly+" 00:00")?.slice(0,10);
        const a =
          box.closest('a[href*="assignment" i]') ||
          box.querySelector('a[href*="assignment" i]');
        const link = typeof a?.href === "string" ? a.href : "";
        const ident =
          box.getAttribute("data-assignment-id") ||
          link.match(/(?:assignmentId=|assignments?\/)([a-z0-9-]{8,})/i)?.[1] ||
          "";
        const key = [title, team, courseTitle, ident, due].join("|");
        if (!keys.has(key)) {
          keys.add(key);
          candidates++;
          results.push({
            title: title.slice(0, 4096),
            grade: lines.find(v=>/^\d+(?:[.,]\d+)?\s*\/\s*\d+(?:[.,]\d+)?(?:\s*(?:points?|pts|балл[а-я]*))?$/i.test(v)) || "",
            team, hints: row3 ? [] : hints, row3: !!row3, ambiguous, subject: courseTitle,
            context: courseTitle,
            due: due || "",
            due_is_group: selected==="completed" && !dueLabel.match(/\bDue\b/i),
            status:
              selected ||
              (/turned in|returned|сдано/i.test(single) ? "completed" : ""),
            link: link.startsWith("https://") ? link : "",
            ident,
          });
        }
        break;
      }
    }
  }
  return { rows: results, candidates, scope, empty };
}

return await (async () => {
  const wait = (n) => new Promise((r) => setTimeout(r, n));
  const tabs = () => tabsOf(rootsOfPage());
  const list = tabs();
  const all = ["upcoming", "past", "completed"];
  const initial = all.find((k) => list[k] && picked(list[k]));
  const out = {
    rows: [],
    tabs: Object.keys(list).length,
    scope: false,
    candidates: 0,
    checked: [],
    empty: [],
    partial: false,
  };
  const unique = new Set();
  function sample(k) {
    const r = readAssignments(k);
    out.scope ||= r.scope;
    if (r.empty && !out.empty.includes(k)) out.empty.push(k);
    for (const row of r.rows) {
      const key = [row.status, row.ident, row.team, row.context, row.title, row.due].join("|");
      if (!unique.has(key)) {
        unique.add(key);
        out.rows.push(row);
      }
    }
    out.candidates = out.rows.length;
    return r;
  }
  if (Object.keys(list).length < 2 || (!initial && Object.keys(list).length < 3)) {
    const r = sample(initial || "");
    if (r.scope) out.checked.push(initial || "current");
    return out;
  }
  const order = initial ? [initial, ...all.filter((k) => k !== initial)] : all;
  const original = document.body.innerText;
  let restore = initial;
  const active = (k) => {
    const t = tabs();
    return t[k] && (picked(t[k]) || !Object.values(t).some(picked));
  };
  try {
    for (const k of order) {
      const target = tabs()[k];
      if (!target) {
        out.partial = true;
        continue;
      }
      const before = document.body.innerText;
      if (!picked(target)) {
        target.click();
        await wait(850);
      }
      let attempts = 0;
      while (
        attempts++ < 10 &&
        (!active(k) ||
          document.querySelector("[aria-busy=true][role=tabpanel]"))
      )
        await wait(220);
      if (!active(k)) {
        out.partial = true;
        continue;
      }
      if (document.querySelector("[aria-busy=true][role=tabpanel]")) {
        out.partial = true;
        continue;
      }
      if (!picked(tabs()[k])) {
        if (document.body.innerText === before) {
          await wait(500);
          if (document.body.innerText === before) {
            out.partial = true;
            continue;
          }
        }
        if (document.body.innerText === original) restore = k;
      }
      let r = sample(k);
      for (let i = 0; !r.rows.length && !r.empty && i < 3; i++) {
        await wait(350);
        r = sample(k);
      }
      out.checked.push(k);
      const roots = rootsOfPage();
      const anchor = roots
        .flatMap((root) => [
          ...root.querySelectorAll(
            "article,[role=listitem],[role=row],[data-assignment-id],div,span",
          ),
        ])
        .find(
          (x) =>
            shown(x) && (x.matches('div[class*="row3Text" i]') ||
            /^\s*([a-z]{2,10}[ -]?\d{3,5}\b|Due at|Due today|Срок сдачи|Срок выполнения|Due tomorrow)/i.test(
              x.innerText || "",
            )),
        );
      let area = anchor?.parentElement;
      while (
        area &&
        !(
          area.scrollHeight > area.clientHeight + 10 &&
          area.clientHeight > 100 &&
          /auto|scroll/.test(getComputedStyle(area).overflowY)
        )
      )
        area = area.parentElement;
      if (area) {
        const top = area.scrollTop;
        try {
          for (let n = 0; n < 35; n++) {
            if (!active(k)) {
              out.partial = true;
              break;
            }
            area.scrollTop =
              n === 0
                ? 0
                : area.scrollTop + Math.floor(area.clientHeight * 0.8);
            await wait(230);
            sample(k);
            if (area.scrollTop + area.clientHeight >= area.scrollHeight - 2)
              break;
            if (n === 34) out.partial = true;
          }
        } finally {
          area.scrollTop = top;
        }
      }
    }
  } finally {
    const back = tabs()[restore];
    if (back && !picked(back)) back.click();
  }
  if (!initial && out.checked.length === 2 && !restore) {
    const missing = all.find(k => !out.checked.includes(k));
    const back = tabs()[missing];
    if (back) {
      back.click();
      await wait(1000);
      if (document.body.innerText === original) {
        sample(missing);
        out.checked.push(missing);
        out.partial = false;
      }
    }
  }
  return out;
})();

  } catch (err) {
    const at = String(err.stack || "").match(/reader\.js:(\d+)/);
    return {issue: (err.name || "Error") + (at ? " L" + at[1] : "") + " " +
      String(err.message).replace(/https?:\/\/\S+/g,"[URL]").slice(0,100)};
  }
})();
