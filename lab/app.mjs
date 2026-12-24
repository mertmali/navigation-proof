import {verifyKnoloReceiptBundleV1,openKnowledgeImageV5} from '@knolo/core';
import * as pdfjs from './vendor/pdf.min.mjs';
import {inspectDocument,releaseDecision} from './audit.mjs';
pdfjs.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdf.worker.min.mjs',import.meta.url).href;
const $=id=>document.getElementById(id);
const rules=[{id:'NAV-TARGET',label:'Expected physical page',file:'target',source:'skills/nav-target-contract/SKILL.md'},{id:'NAV-AMBIG',label:'Ambiguity must hold',file:'ambiguity',source:'skills/nav-ambiguity-gate/SKILL.md'},{id:'NAV-RELEASE',label:'Evidence ≠ verdict',file:'release',source:'skills/nav-release-evidence/SKILL.md'}];
const scenarios=['revision-a','revision-b-good','revision-b-broken'];
let proof=null,proofResult=[],proofOk=false,tampered=false,wrongTarget=false,loading=null,doc=null,report=null,contract=null,baseContract=null,docBytes=null,name='',caseName='',seq=0,paintSeq=0,selected=null,contractSha='',baseContractSha='',pdfSha='',proofReady=false,auditError='',reading=false,renderTasks=[];
const node=(tag,txt,cls)=>{const a=document.createElement(tag);if(txt!==undefined)a.textContent=txt;if(cls)a.className=cls;return a};
const setPill=(id,label,state)=>{$(id).textContent=label;$(id).className='pill '+state};
const fetchJson=async url=>{const r=await fetch(url);if(!r.ok)throw Error('Required local asset unavailable: '+url);return r.json()};
const fetchBytes=async url=>{const r=await fetch(url);if(!r.ok)throw Error('Required local asset unavailable: '+url);return new Uint8Array(await r.arrayBuffer())};
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(v=>v.toString(16).padStart(2,'0')).join('');
function renderProof(){const host=$('proofRows');host.replaceChildren();proofResult.forEach((v,i)=>{const row=node('div',null,'proof-row'+(v.ok?'':' fail')),left=node('div');left.append(node('b',rules[i].id+' · '+rules[i].label),node('small',v.ok?'Verified record and replay':v.error));const right=node('div');right.append(node('span',v.ok?'PASSED':'REJECTED','label'));if(v.ok){const a=node('a',' Receipt');a.href='evidence/'+rules[i].file+'.receipt.json';right.append(a);const detail=node('details',null,'rule-detail');detail.append(node('summary','Read verified rule'),node('p',v.ruleText));left.append(detail);}row.append(left,right);host.append(row)});}
function updateDecision(){
 const d=releaseDecision(proofOk,report);
 $('decision').textContent=proofReady?(reading?'CHECKING DOCUMENT…':d):'VERIFYING RULES…';
 $('gate').className='gate '+(d.startsWith('READY')&&!reading?'ready':'hold');
 $('reason').textContent=reading?'Reading actual link annotations and resolving internal destinations.':!proofOk?'The pinned rule image or a receipt did not verify. Do not rely on the document check.':!report?auditError||'Select a valid PDF and page map.':report.issues?'The retrieved rules are authentic; '+report.issues+' declared tab'+(report.issues===1?' needs':'s need')+' review.':'All declared tab checks matched; still review the actual document in its target PDF reader.';
 $('download').disabled=!report||reading||!proofReady;
}
function verifyProof(){if(!proof)return;const img=new Uint8Array(proof.bytes);if(tampered)img[img.length-1]^=1;proofResult=proof.bundles.map((b,i)=>{try{const r=verifyKnoloReceiptBundleV1(b,img);if(!r.ok||r.integrity!=='record-and-replay'||r.decision!=='allow'||!r.redactedCaller||r.stateRoot!==proof.pin.stateRoot||r.byteSha256!==proof.pin.sha256)throw Error('Unexpected receipt or pin.');const hits=b.receipt?.queryResult?.hits;if(!Array.isArray(hits)||hits.length!==1)throw Error('Expected exactly one rule chunk from the verified query.');const reader=openKnowledgeImageV5(img),obj=reader.getObject(hits[0].objectId);if(!obj||obj.kind!=='chunk')throw Error('Verified rule chunk missing.');const text=new TextDecoder().decode(obj.bytes);if(!text.includes(rules[i].id)||!text.includes(rules[i].source))throw Error('Verified rule does not match the designated audit policy.');return {ok:true,report:r,ruleText:text};}catch(e){return {ok:false,error:String(e.message||'Verification failed.').slice(0,200)}}});proofOk=proofResult.every(v=>v.ok);proofReady=true;renderProof();setPill('proofBadge',proofOk?'3 / 3 verified':'Proof failed',proofOk?'pass':'fail');$('tamper').textContent=tampered?'Restore original image':'Tamper with one byte';$('proofMessage').textContent=tampered?'The official verifier rejects the modified image. No receipt is accepted.':'Real pinned bundle replay using @knolo/core; no server or model required.';updateDecision();}
async function loadProof(){try{const [bytes,pin,...bundles]=await Promise.all([fetchBytes('proof/skills.v5'),fetchJson('proof/pin.json'),...rules.map(r=>fetchJson('evidence/'+r.file+'.receipt.json'))]);proof={bytes,pin,bundles};$('pin').textContent='SHA-256: '+pin.sha256+'\nState root: '+pin.stateRoot;verifyProof();}catch(e){proofReady=true;proofOk=false;setPill('proofBadge','Proof unavailable','fail');$('proofMessage').textContent=e.message;updateDecision();}}
function clearCanvas(canvas){canvas.width=1;canvas.height=1;canvas.hidden=false;}
function releaseRender(){paintSeq++;for(const t of renderTasks)try{t.cancel()}catch{}renderTasks=[];}
function dispose(){releaseRender();if(loading){loading.destroy().catch(()=>{});loading=null;}doc=null;}
async function beginDocument(bytes,rawContract,display,scenario=''){
 const t=++seq;dispose();$('badContract').disabled=true;report=null;selected=null;auditError='';reading=true;wrongTarget=false;caseName=scenario;name=display;docBytes=bytes;clearCanvas($('sourceCanvas'));clearCanvas($('actualCanvas'));clearCanvas($('expectedCanvas'));$('actualEmpty').hidden=true;$('tableNote').textContent='';$('rowSummary').textContent='Reading document…';setPill('auditBadge','Reading','pending');$('auditMessage').textContent='Opening '+display+'…';renderReport();updateDecision();
 try{
  if(bytes.byteLength>25*1024*1024)throw Error('PDF exceeds 25 MB.');
  if(new TextEncoder().encode(rawContract).length>256*1024)throw Error('Contract exceeds 256 KB.');
  baseContract=JSON.parse(rawContract);contract=baseContract;
  [pdfSha,contractSha]=await Promise.all([digest(bytes),digest(new TextEncoder().encode(rawContract))]);if(t!==seq)return;baseContractSha=contractSha;
  loading=pdfjs.getDocument({data:bytes.slice(),isEvalSupported:false,enableXfa:false,cMapUrl:new URL('vendor/cmaps/',location.href).href,cMapPacked:true,standardFontDataUrl:new URL('vendor/standard_fonts/',location.href).href,wasmUrl:new URL('vendor/wasm/',location.href).href,iccUrl:new URL('vendor/iccs/',location.href).href,useSystemFonts:true,stopAtErrors:false});
  const local=await loading.promise;if(t!==seq)return;doc=local;
  if(doc.numPages>200)throw Error('PDF exceeds the 200-page lab limit.');
  await auditCurrent(t);
 }catch(e){if(t!==seq)return;report=null;reading=false;auditError=e?.name==='PasswordException'?'The PDF is encrypted. Use an unencrypted copy.':e.message;setPill('auditBadge','Invalid','fail');$('auditMessage').textContent=auditError;renderReport();updateDecision();}
 finally{if(t===seq){$('badContract').disabled=!doc||!baseContract||caseName==='revision-a'||!caseName;}}
}
async function auditCurrent(t){
 reading=true;auditError='';report=null;selected=null;releaseRender();$('badContract').disabled=true;setPill('auditBadge','Reading','pending');renderReport();updateDecision();
 try{
  const result=await inspectDocument(doc,contract,(d,n)=>{if(t!==seq)throw Error('Cancelled');$('auditMessage').textContent='Analyzing '+d+' / '+n+' source pages…';});
  if(t!==seq)return;report=result;reading=false;setPill('auditBadge',result.issues?'Issues found':'All declared tabs match',result.issues?'fail':'pass');$('auditMessage').textContent=name+' · '+doc.numPages+' physical pages · actual PDF annotations.';renderReport();updateDecision();
 }catch(e){if(t!==seq)return;reading=false;report=null;auditError=e.message;setPill('auditBadge','Invalid','fail');$('auditMessage').textContent=auditError;renderReport();updateDecision();}finally{if(t===seq)$('badContract').disabled=!doc||!baseContract||caseName==='revision-a'||!caseName;}
}
async function loadScenario(id){if(!scenarios.includes(id))return;const t=++seq;$('badContract').disabled=true;document.querySelectorAll('[data-scenario]').forEach(x=>{if(x.closest('.scenario'))x.setAttribute('aria-pressed',String(x.dataset.scenario===id));});reading=true;report=null;renderReport();updateDecision();try{const [bytes,r]=await Promise.all([fetchBytes('fixtures/'+id+'.pdf'),fetch('fixtures/'+id+'.json')]);if(!r.ok)throw Error('Fixture contract unavailable.');const raw=await r.text();if(t!==seq)return;await beginDocument(bytes,raw,id.replaceAll('-',' '),id);}catch(e){if(t!==seq)return;reading=false;auditError=e.message;setPill('auditBadge','Unavailable','fail');$('auditMessage').textContent=e.message;updateDecision();}}
function renderReport(){
 $('checks').textContent=report?report.checks:'—';$('matches').textContent=report?report.checks-report.issues:'—';$('issues').textContent=report?report.issues:'—';
 const host=$('findings');host.replaceChildren();
 if(!report){$('tableNote').textContent='No audit available yet.';$('rowSummary').textContent='Waiting for declared navigation checks.';return;}
 const filtered=report.rows.filter(r=>$('filter').value==='all'||r.state!=='MATCH');
 if(!filtered.length){$('filter').value='all';return renderReport();}
 const drawn=filtered.slice(0,500);drawn.forEach(r=>{const tr=node('tr',undefined,r.state.toLowerCase());const page=node('td');const jump=node('button','Page '+r.source_page);jump.type='button';jump.onclick=()=>selectRow(r,tr);page.append(jump);tr.append(page,node('td',r.tab),node('td',r.expected),node('td',r.actual===null?'—':Array.isArray(r.actual)?r.actual.map(v=>v??'unresolved').join(' / '):r.actual),node('td',r.state.replace('_',' '),'status'),node('td',r.rule));tr.onclick=e=>{if(e.target!==jump)selectRow(r,tr)};host.append(tr);});
 $('tableNote').textContent=drawn.length+' of '+filtered.length+' findings displayed. Download contains the full audit.';
 const first=selected&&drawn.includes(selected)?drawn.indexOf(selected):0;selectRow(drawn[first],host.children[first]);
}
async function renderPage(pn,canvas,t,rect=null){
 if(!doc||!Number.isInteger(pn)||pn<1||pn>doc.numPages){clearCanvas(canvas);return}
 const p=await doc.getPage(pn);if(t!==paintSeq)return;const vp=p.getViewport({scale:.6});canvas.width=Math.ceil(vp.width);canvas.height=Math.ceil(vp.height);const ctx=canvas.getContext('2d');const rt=p.render({canvasContext:ctx,canvas,viewport:vp,annotationMode:pdfjs.AnnotationMode.DISABLE});renderTasks.push(rt);await rt.promise;if(t!==paintSeq)return;
 if(rect){const [x0,y0]=vp.convertToViewportPoint(rect[0],rect[1]),[x1,y1]=vp.convertToViewportPoint(rect[2],rect[3]);ctx.strokeStyle='#df581f';ctx.lineWidth=3;ctx.fillStyle='#ff89282b';const x=Math.min(x0,x1),y=Math.min(y0,y1),w=Math.abs(x1-x0),h=Math.abs(y1-y0);ctx.fillRect(x,y,w,h);ctx.strokeRect(x,y,w,h);}
}
async function selectRow(r,tr){if(!r||!doc)return;selected=r;releaseRender();const t=paintSeq;document.querySelectorAll('#findings tr').forEach(x=>x.classList.toggle('selected',x===tr));$('rowSummary').textContent='Page '+r.source_page+' / '+r.tab+' — '+r.state.replace('_',' ')+'. Rule: '+r.rule+'.';$('srcTitle').textContent='Source · page '+r.source_page;$('expectedTitle').textContent='Expected · page '+r.expected;const single=Number.isInteger(r.actual);$('actualTitle').textContent=single?'Observed · page '+r.actual:'Observed · no single target';$('actualEmpty').hidden=single;$('actualCanvas').hidden=!single;
 try{await Promise.all([renderPage(r.source_page,$('sourceCanvas'),t,r.rect),single?renderPage(r.actual,$('actualCanvas'),t):Promise.resolve(),renderPage(r.expected,$('expectedCanvas'),t)]);}catch(e){if(t===paintSeq&&e?.name!=='RenderingCancelledException')$('rowSummary').textContent+=' Preview unavailable: '+e.message;}}
$('filter').onchange=renderReport;
$('tamper').onclick=()=>{tampered=!tampered;verifyProof()};
$('badContract').onclick=async()=>{if(!doc||!baseContract)return;const t=++seq;wrongTarget=!wrongTarget;contract=structuredClone(baseContract);if(wrongTarget)contract.expected_targets.Invoices=3;contractSha=wrongTarget?await digest(new TextEncoder().encode(JSON.stringify(contract))):baseContractSha;if(t!==seq)return;$('badContract').textContent=wrongTarget?'Restore approved Invoices target':'Use outdated Invoices target';await auditCurrent(t)};
document.querySelectorAll('[data-scenario]').forEach(b=>b.onclick=()=>{$('filter').value='issues';$('badContract').textContent='Use outdated Invoices target';loadScenario(b.dataset.scenario);if(!b.closest('.scenario'))document.querySelector('.workbar').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});});
$('runCustom').onclick=async()=>{const p=$('userPdf').files[0],c=$('userContract').files[0];if(!p||!c){$('auditMessage').textContent='Select both a PDF and contract JSON.';return;}if(p.size>25*1024*1024||c.size>256*1024){$('auditMessage').textContent='One of the selected files exceeds the lab limit.';return;}document.querySelectorAll('.scenario button').forEach(b=>b.removeAttribute('aria-pressed'));await beginDocument(new Uint8Array(await p.arrayBuffer()),await c.text(),p.name);};
$('download').onclick=()=>{if(!report)return;const out={document:name,pdf_sha256:pdfSha,contract_sha256:contractSha,contract_sha256_basis:wrongTarget?'UTF-8 JSON.stringify of the edited map':'Original supplied contract bytes',contract,rule_pin:proof?.pin,receipt_verifications:proofResult,decision:releaseDecision(proofOk,report),report,limitations:'Rule receipts verify retrieval, not correctness of the document or contract. No signature or certification.'};const url=URL.createObjectURL(new Blob([JSON.stringify(out,null,2)],{type:'application/json'}));const a=node('a');a.href=url;a.download='navigation-proof-audit.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
$('badContract').disabled=true;loadProof();loadScenario('revision-b-broken');
