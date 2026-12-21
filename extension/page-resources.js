/* Runs in the assignments frame. Keeps only validated reference metadata in memory. */
(() => {
  if(window.__slhPageResources)return;
  const {records,onlineUrl}=globalThis.SLHResourceTools;
  const cache=new Map();
  const remember=(data,expectedId)=>{
    for(const r of records(data)){
      if(expectedId&&r.id!==expectedId)continue;
      const old=cache.get(r.id);
      // Prefer the most complete record, never replace known links with a partial list.
      if(!old||r.complete||!old.complete||r.resources.length===0){
        cache.delete(r.id);cache.set(r.id,r);
      }
      if(cache.size>3000)cache.delete(cache.keys().next().value);
    }
  };
  const allowed=value=>{
    try{
      const u=new URL(value,location.href);
      return u.protocol==="https:"&&(u.origin===location.origin||/^(?:[a-z0-9-]+\.)*assignments\.(?:onenote\.com|microsoft\.com|cloud\.microsoft|edu\.cloud\.microsoft|teams\.office\.com)$/i.test(u.hostname))&&
        !/(?:^|\/)(?:login|auth|oauth|token|signin|session)(?:\/|$)/i.test(u.pathname);
    }catch{return false;}
  };
  const fetch0=window.fetch;
  if(typeof fetch0==="function")window.fetch=function(...args){
    const promise=Reflect.apply(fetch0,this,args);
    promise.then(response=>{
      if(!allowed(response.url)||!response.ok||!(/json/i.test(response.headers.get("content-type")||""))||
        Number(response.headers.get("content-length")||0)>2000000)return;
      // Bound the cloned stream instead of retaining raw response bodies.
      const reader=response.clone().body?.getReader();if(!reader)return;
      (async()=>{let count=0,text="";const decoder=new TextDecoder();
        try{while(true){const {done,value}=await reader.read();if(done)break;
          count+=value.byteLength;if(count>2000000){reader.cancel().catch(()=>{});return;}
          text+=decoder.decode(value,{stream:true});
        }remember(JSON.parse(text+decoder.decode()));}catch{}finally{reader.releaseLock();}
      })();
    }).catch(()=>{});
    return promise;
  };
  const send0=XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send=function(...args){
    this.addEventListener("load",()=>{
      try{
        if(this.status<200||this.status>=300||!allowed(this.responseURL)||!/json/i.test(this.getResponseHeader("content-type")||""))return;
        if(this.responseType==="json")remember(this.response);
        else if((this.responseType===""||this.responseType==="text")&&this.responseText.length<=2000000)remember(JSON.parse(this.responseText));
      }catch{}
    },{once:true});
    return Reflect.apply(send0,this,args);
  };
  // Some list views already have assignment resources in the card component props.
  // Read only explicit assignment objects tied to the actual card ID.
  const scanCards=()=>{
    for(const card of [...document.querySelectorAll('[data-test="assignment-card"][id]')].slice(0,250)){
      const id=card.id.toLowerCase();
      if(!id||cache.get(id)?.complete)continue;
      const consider=p=>{
        if(!p||typeof p!=="object")return;
        for(const item of [p.assignment,p.assignmentData,p.item?.assignment,p.item,p.data?.assignment,p.data]){
          if(!item||typeof item!=="object"||String(item.assignmentId||item.id||"").toLowerCase()!==id)continue;
          remember(item,id);
        }
      };
      for(const key of Object.keys(card)){
        if(key.startsWith("__reactProps$"))consider(card[key]);
        if(key.startsWith("__reactFiber$")){
          let fiber=card[key];
          for(let i=0;i<5&&fiber;i++,fiber=fiber.return)consider(fiber.memoizedProps);
        }
      }
    }
  };
  let scanScheduled=false;
  if(typeof MutationObserver==="function"){
    const observer=new MutationObserver(changes=>{
      if(scanScheduled||!changes.some(c=>[...c.addedNodes].some(n=>n.nodeType===1&&(n.matches?.('[data-test="assignment-card"]')||n.querySelector?.('[data-test="assignment-card"]')))))return;
      scanScheduled=true;
      setTimeout(()=>{scanScheduled=false;scanCards();},100);
    });
    observer.observe(document,{subtree:true,childList:true});
  }
  // Only during an extension-initiated online-menu click. Unrecognized targets are opened normally.
  let current=null;
  function capture(name,click) {
    if(current)throw Error("Another reference is being opened");
    const open=window.open;
    let captured="",opened=false;
    const wrapper=function(url,...args){
      const value=String(url||"");
      const target=String(args[0]||"_blank").toLowerCase();
      if(!captured&&target!=="_self"&&target!=="_top"&&target!=="_parent"&&onlineUrl(value,name)){
        captured=value;
        // Some clients call focus() on the return value. No document is loaded.
        return {closed:false,focus(){},close(){this.closed=true;}};
      }
      opened=true;return Reflect.apply(open,this,[url,...args]);
    };
    window.open=wrapper;
    const restore=()=>{if(window.open===wrapper)window.open=open;current=null;};
    current={restore};
    return (async()=>{
      try{
        const clicked=await click();
        if(clicked&&!captured&&!opened)for(let i=0;i<40&&!captured&&!opened;i++)await new Promise(r=>setTimeout(r,50));
        return {clicked,url:captured};
      }finally{restore();}
    })();
  }
  Object.defineProperty(window,"__slhPageResources",{value:{get:id=>cache.get(String(id).toLowerCase())||null,getMany:ids=>{if(typeof document!=="undefined")scanCards();return ids.map(id=>cache.get(String(id).toLowerCase())).filter(Boolean);},capture},configurable:true});
})();
