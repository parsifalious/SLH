/* Only stable links to teacher-provided materials; no auth headers or tokens. */
(() => {
  const domains = ["sharepoint.com","office.com","officeapps.live.com","microsoft365.com","cloud.microsoft","onedrive.live.com"];
  const norm = v => String(v||"").normalize("NFC").trim().toLowerCase();
  function safeUrl(value) {
    if(typeof value!=="string" || value.length>8192)return false;
    try {
      const u=new URL(value);
      return u.protocol==="https:"&&!u.username&&!u.password&&
        domains.some(d=>u.hostname===d||u.hostname.endsWith("."+d))&&
        !/(^|\.)(login|auth|account)\./i.test(u.hostname)&&
        !/download\.aspx|guestaccess\.aspx|\/(?:login|oauth|authorize)(?:\/|$)/i.test(u.pathname)&&
        ![...u.searchParams.keys()].some(k=>/token|authkey|signature|^sig$|^code$|^se$|^sp$|^sv$|^sastoken$|^key$|^jwt$|^wopiaccess/i.test(k))&&
        !/(token|authkey|signature|sig|code)=/i.test(decodeURIComponent(u.hash));
    } catch{return false;}
  }
  function fileUrl(value,name) {
    if(!safeUrl(value)||!norm(name))return false;
    try{
      const u=new URL(value);
      if(!/(^|\.)sharepoint\.com$/i.test(u.hostname)||u.hash)return false;
      const filename=decodeURIComponent(u.pathname.split("/").pop());
      // A direct SharePoint path, including the standard :w:/r/ and :b:/r/ viewer forms.
      if(norm(filename)===norm(name)&&[...u.searchParams.keys()].every(k=>["web","action","d","csf","e","cid","mobileredirect"].includes(k.toLowerCase())))return true;
      // Standard Doc.aspx viewer, with an explicit filename and document identity.
      return /\/_layouts\/15\/doc\.aspx$/i.test(u.pathname)&&
        norm(u.searchParams.get("file"))===norm(name)&&
        /^\{?[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\}?$/i.test(u.searchParams.get("sourcedoc")||"")&&
        [...u.searchParams.keys()].every(k=>["file","sourcedoc","action","web","wdorigin","cid","mobileredirect"].includes(k.toLowerCase()));
    }catch{return false;}
  }
  // An opaque viewer URL is acceptable only from the confirmed online-menu click.
  function onlineUrl(value,name){
    if(fileUrl(value,name))return true;
    if(!safeUrl(value))return false;
    try{
      const u=new URL(value);
      if(!/(^|\.)sharepoint\.com$/i.test(u.hostname))return false;
      if(/^\/:[wbxpfu]:\/[grs]\/.+\/[A-Za-z0-9_-]{12,}$/i.test(u.pathname))return true;
      return /\/_layouts\/15\/doc\.aspx$/i.test(u.pathname)&&
        /^\{?[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\}?$/i.test(u.searchParams.get("sourcedoc")||"")&&
        (!u.searchParams.has("file")||norm(u.searchParams.get("file"))===norm(name));
    }catch{return false;}
  }
  const teacherKeys=/^(resources|referenceMaterials|assignmentResources|attachments)$/i;
  const unrelated=/submission|student|mywork|turnin|feedback|rubric|credential|token|auth|password/i;
  function resource(item) {
    if(!item||typeof item!=="object"||Array.isArray(item))return null;
    const v=item.resource&&typeof item.resource==="object"?item.resource:item;
    const name=v.displayName||v.fileName||v.name||item.displayName||item.fileName||item.name;
    if(typeof name!=="string"||!name.trim()||name.length>300)return null;
    const candidates=[...new Set([v.webUrl,v.webURL,v.fileUrl,v.url,v.link,item.webUrl,item.webURL,item.fileUrl,item.url,item.link].filter(x=>fileUrl(x,name)))];
    return {name:name.trim(),url:candidates.length===1?candidates[0]:""};
  }
  function records(body) {
    const out=[];let visited=0;
    function walk(v,depth=0){
      if(!v||typeof v!=="object"||depth>24||++visited>30000)return;
      if(Array.isArray(v)){for(const x of v)walk(x,depth+1);return;}
      const id=v.assignmentId||v.id;
      const title=v.displayName||v.title||v.assignmentTitle;
      const lists=Object.entries(v).filter(([k,x])=>teacherKeys.test(k)&&Array.isArray(x));
      // Require an assignment identity and title. Never associate a response by filename alone.
      if(typeof id==="string"&&id.length<=200&&typeof title==="string"&&title.length<=4096&&lists.length){
        const items=lists.flatMap(([,x])=>x);
        if(items.length<=100){
          const r=items.map(resource);
          const resources=r.filter(Boolean);
          const text=typeof v.instructions==="string"?v.instructions:typeof v.instructions?.content==="string"&&v.instructions.contentType!=="html"?v.instructions.content:null;
          const names=new Set(resources.map(x=>norm(x.name)));
          const complete=!!resources.length&&r.every(Boolean)&&resources.every(x=>x.url)&&names.size===r.length&&!Object.keys(v).some(k=>/nextlink|hasmore|continuation/i.test(k)&&v[k]);
          const rawDue=v.dueDateTime||v.dueDate||v.deadline;
          const dt=typeof rawDue==="string"&&/^\d{4}-\d{2}-\d{2}T/.test(rawDue)?new Date(rawDue):null;
          const pad=n=>String(n).padStart(2,"0");
          const due=dt&&!isNaN(dt)?`${dt.getFullYear()}-${pad(dt.getMonth()+1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`:"";
          out.push({id:id.toLowerCase(),title,resources,complete,due,instructions:typeof text==="string"?text.slice(0,40000):null});
        }
      }
      for(const [k,x] of Object.entries(v))if(!unrelated.test(k)&&!teacherKeys.test(k))walk(x,depth+1);
    }
    walk(body);return out;
  }
  globalThis.SLHResourceTools={norm,safeUrl,fileUrl,onlineUrl,records,resource};
})();
