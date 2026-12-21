(async()=>{
 const heading=document.querySelector('h1[data-test="assignment-title"],[data-test="assignment-title"]');
 const main=heading?.closest('[aria-label="Assignments Main"]')||document.querySelector('[aria-label="Assignments Main"]')||document;
 const title=heading?.textContent.trim();
 if(!title)return null;
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 const find=pattern=>[...main.querySelectorAll('h2')].find(h=>pattern.test(h.textContent.trim()));
 for(let i=0;i<10&&!find(/^Instructions$/i)&&!find(/^Reference materials$/i);i++)await wait(100);
 for(const h of [find(/^Instructions$/i),find(/^Reference materials$/i)]){
   const b=h?.closest('button[aria-expanded="false"]')||h?.querySelector('button[aria-expanded="false"]')||h?.closest('.fui-AccordionItem')?.querySelector('button[aria-expanded="false"]'); if(b){b.click();for(let i=0;i<10&&b.getAttribute("aria-expanded")==="false";i++)await wait(80);}
 }
 const h=find(/^Instructions$/i);
 const panel=h?.closest('.fui-AccordionItem')?.querySelector('.fui-AccordionPanel') || h?.nextElementSibling;
 let instructions=(panel?.innerText||'').trim(); if(/^none$/i.test(instructions))instructions='';
 const getFiles=()=>[...main.querySelectorAll('[aria-label="Reference materials"] [data-test="attachment"]')].map(b=>b.title||b.textContent.trim()).filter(Boolean);
 // Wait for the section to settle, with a bounded wait for late attachments.
 const refs=()=>main.querySelector('[aria-label="Reference materials"]');
 const refText=()=>refs()?.innerText?.trim()||find(/^Reference materials$/i)?.closest(".fui-AccordionItem")?.querySelector(".fui-AccordionPanel")?.innerText?.trim()||"";
 const empty=()=>/^(?:None|No (?:reference )?materials|No attachments|Нет материалов)$/i.test(refText());
 let files=getFiles(), stable=0;
 for(let i=0;i<12;i++){
   if(!heading.isConnected||heading.textContent.trim()!==title)return null;
   await wait(100);
   const next=getFiles();stable=JSON.stringify(next)===JSON.stringify(files)?stable+1:0;files=next;
   if(stable>=2&&(files.length||empty())&&!main.querySelector('[aria-busy="true"],[role="progressbar"]'))break;
 }
 const referencesRead=(!!files.length||empty())&&stable>=2&&!main.querySelector('[aria-busy="true"],[role="progressbar"]');
 const urlIds=decodeURIComponent(location.href).match(/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/ig)||[];
 const ident=location.href.match(/(?:assignmentId=|assignments?\/)([0-9a-f-]{36})/i)?.[1]||"";
 const submitted=document.querySelector('[data-test="turn-in-status-text"],#undoTurnInStatus')?.textContent.trim()||"";
 const raw=main.querySelector('[class*="assignment-metadata-container"]')?.textContent.match(/Due\s+([A-Za-z]+ \d+, \d{4} \d+:\d+ [AP]M)/i)?.[1];
 const dt=raw?new Date(raw):null;const pad=n=>String(n).padStart(2,'0');const due=dt&&!isNaN(dt)?`${dt.getFullYear()}-${pad(dt.getMonth()+1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`:"";
 const pointText=main.querySelector('[data-test="assignment-details-point"]')?.textContent.trim()||"";
 const grade=pointText.match(/\d+(?:[.,]\d+)?\s*\/\s*\d+(?:[.,]\d+)?/)?.[0]||"";
 const maximum=grade?grade.split("/")[1].trim():pointText.match(/(?:points possible|points|pts)\s*[:]?\s*(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s*(?:points possible|points|pts)/i)?.slice(1).find(Boolean)||"";
 return {ident,urlIds,submitted,grade,grade_read:!!grade||/^turned in(?:\b|$)/i.test(submitted),max_points:maximum,instructions_read:!!panel&&!!panel.innerText?.trim(),due,title:title.slice(0,4096),instructions:instructions.slice(0,40000),files:[...new Set(files)],referencesRead,url:location.origin+location.pathname};
})();
