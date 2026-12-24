export const STATES={MATCH:'MATCH',WRONG_TARGET:'WRONG_TARGET',MISSING:'MISSING',AMBIGUOUS:'AMBIGUOUS',UNVERIFIED:'UNVERIFIED'};
export function validRect(r){return Array.isArray(r)&&r.length===4&&r.every(Number.isFinite)&&r[2]>r[0]&&r[3]>r[1]}
export function overlap(a,b){if(!validRect(a)||!validRect(b))return 0;const intersection=Math.max(0,Math.min(a[2],b[2])-Math.max(a[0],b[0]))*Math.max(0,Math.min(a[3],b[3])-Math.max(a[1],b[1]));return intersection/((a[2]-a[0])*(a[3]-a[1])+(b[2]-b[0])*(b[3]-b[1])-intersection)}
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
export function validateContract(c,n){
 if(!record(c)||c.page_count!==n||!Number.isInteger(n)||n<1||n>200)throw Error('The approved contract page count does not match this PDF. Update it before release.');
 const {regions,expected_targets:targets,source_pages:pages,overlap_threshold:t}=c;
 if(!record(regions)||!record(targets)||Object.keys(regions).length===0||Object.keys(regions).length>30||Object.keys(regions).length!==Object.keys(targets).length)throw Error('Invalid region or target map.');
 for(const [name,r] of Object.entries(regions)){if(!name.trim()||name.length>100||!validRect(r)||r[0]<0||r[1]<0||r[2]>612||r[3]>792||!Object.hasOwn(targets,name)||!Number.isInteger(targets[name])||targets[name]<1||targets[name]>n)throw Error('Invalid tab region or physical target.')}
 if(!Array.isArray(pages)||!pages.length||pages.some(p=>!Number.isInteger(p)||p<1||p>n)||new Set(pages).size!==pages.length||pages.length*Object.keys(regions).length>6000)throw Error('Invalid/duplicate source pages or too many checks.');
 if(!Number.isFinite(t)||t<.1||t>1)throw Error('Invalid overlap threshold.');
 return pages.flatMap(page=>Object.keys(regions).map(tab=>({page,tab,rect:regions[tab],expected:targets[tab],threshold:t})));
}
export function classify(matches,expected){
 if(!matches.length)return {state:STATES.MISSING,actual:null,rule:'NAV-AMBIG'};
 if(matches.length>1)return {state:STATES.AMBIGUOUS,actual:matches.map(m=>m.target),rule:'NAV-AMBIG'};
 if(matches[0].target===null)return {state:STATES.UNVERIFIED,actual:null,rule:'NAV-AMBIG'};
 return {state:matches[0].target===expected?STATES.MATCH:STATES.WRONG_TARGET,actual:matches[0].target,rule:'NAV-TARGET'};
}
async function resolve(doc, annotation){
 if(annotation.url||annotation.unsafeUrl||annotation.action||!Array.isArray(annotation.dest)||!annotation.dest.length)return null;
 const x=annotation.dest[0];
 try{
 const i=Number.isInteger(x)?x:await doc.getPageIndex(x);
 return Number.isInteger(i)&&i>=0&&i<doc.numPages?i+1:null;
 }catch{return null;}
}
export async function inspectDocument(doc,contract,progress=()=>{}){
 const checks=validateContract(contract,doc.numPages), pageInfo=new Map(),rows=[];
 for(const pageNumber of new Set(checks.map(c=>c.page))){
  const p=await doc.getPage(pageNumber);const view=p.view;
  if(p.rotate!==0||view.length!==4||!view.every((v,i)=>Math.abs(v-[0,0,612,792][i])<.001))throw Error('Unsupported page layout on page '+pageNumber+'; this lab expects unrotated US Letter pages.');
  const annotations=await p.getAnnotations({intent:'display'}),links=[];
  for(const a of annotations){if(a.subtype!=='Link'&&a.annotationType!==2)continue;if(!validRect(a.rect))throw Error('Unreadable link rectangle on page '+pageNumber+'.');links.push({rect:a.rect.slice(),target:await resolve(doc,a)});}
  pageInfo.set(pageNumber,links);p.cleanup();progress(pageInfo.size,contract.source_pages.length);
 }
 for(const c of checks){const matches=pageInfo.get(c.page).filter(a=>overlap(c.rect,a.rect)>=c.threshold);rows.push({source_page:c.page,tab:c.tab,expected:c.expected,...classify(matches,c.expected),rect:c.rect,matches});}
 return {checks:rows.length,issues:rows.filter(r=>r.state!==STATES.MATCH).length,rows};
}
export function releaseDecision(proofOk,report){
 if(!proofOk)return 'HOLD · RULE PROOF FAILED';
 if(!report)return 'HOLD · CONTRACT OR PDF INVALID';
 return report.issues?'HOLD · NAVIGATION ISSUES':'READY FOR MANUAL REVIEW';
}
