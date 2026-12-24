"""Navigation Proof: local structural check, never follows or executes PDF links."""
from __future__ import annotations
import argparse, hashlib, json, math
from pathlib import Path
from pypdf import PdfReader
from pypdf.generic import ArrayObject, IndirectObject

def valid_box(box):
    return isinstance(box,(list,tuple)) and len(box)==4 and all(isinstance(v,(int,float)) and not isinstance(v,bool) and math.isfinite(v) for v in box) and box[2]>box[0] and box[3]>box[1]

def iou(a,b):
    if not valid_box(a) or not valid_box(b):return 0
    intersect=max(0,min(a[2],b[2])-max(a[0],b[0]))*max(0,min(a[3],b[3])-max(a[1],b[1]))
    return intersect/((a[2]-a[0])*(a[3]-a[1])+(b[2]-b[0])*(b[3]-b[1])-intersect)

def contract_checks(contract, count):
    if not isinstance(contract,dict) or contract.get("page_count")!=count:raise ValueError("Current physical page count differs; obtain the current approved contract.")
    regions=contract.get("regions");targets=contract.get("expected_targets");sources=contract.get("source_pages");threshold=contract.get("overlap_threshold")
    if not isinstance(regions,dict) or not regions or not isinstance(targets,dict) or set(regions)!=set(targets) or not all(valid_box(r) for r in regions.values()):raise ValueError("Invalid tab regions or mismatched target keys.")
    if not all(type(v) is int and 1<=v<=count for v in targets.values()):raise ValueError("Invalid physical destination.")
    if not isinstance(sources,list) or not sources or not all(type(v) is int and 1<=v<=count for v in sources) or len(set(sources))!=len(sources):raise ValueError("Invalid/duplicate source pages.")
    if type(threshold) not in (int,float) or not .1<=threshold<=1:raise ValueError("Invalid overlap threshold.")
    return [(p,name,rect,targets[name],threshold) for p in sources for name,rect in regions.items()]

def annotations(reader,page_index):
    page=reader.pages[page_index]
    # The demo intentionally limits its supported layouts to unrotated Letter pages;
    # rejecting unknown geometry is safer than silently comparing incompatible regions.
    if page.rotation!=0 or tuple(float(x) for x in page.mediabox)!=(0.,0.,612.,792.) or tuple(float(x) for x in page.cropbox)!=(0.,0.,612.,792.):
        raise ValueError("Unsupported page layout; verify normalized regions independently.")
    refs={(p.indirect_reference.idnum,p.indirect_reference.generation):i+1 for i,p in enumerate(reader.pages) if p.indirect_reference}
    out=[]
    for ref in page.get("/Annots",[]):
        ann=ref.get_object()
        if ann.get("/Subtype")!="/Link":continue
        try:rect=[float(x) for x in ann["/Rect"]]
        except (KeyError,TypeError,ValueError):raise ValueError("Unreadable link rectangle; review this page manually.")
        if not valid_box(rect):raise ValueError("Invalid link rectangle; review this page manually.")
        dest=ann.get("/Dest")
        action=ann.get("/A")
        if action and action.get("/S")=="/GoTo":dest=action.get("/D")
        target=None
        if isinstance(dest,ArrayObject) and dest:
            item=dest[0]
            if isinstance(item,IndirectObject):target=refs.get((item.idnum,item.generation))
        # Named destinations or other action types intentionally remain unresolved.
        out.append({"rect":rect,"target":target})
    return out

def decide(matches,target):
    if not matches:return "MISSING",None,"NAV-AMBIG"
    if len(matches)!=1:return "AMBIGUOUS",[x["target"] for x in matches],"NAV-AMBIG"
    value=matches[0]["target"]
    if value is None:return "UNVERIFIED",None,"NAV-AMBIG"
    return ("MATCH" if value==target else "WRONG_TARGET"),value,"NAV-TARGET"

def audit(pdf_path,contract_path):
    pdf=Path(pdf_path);contract_file=Path(contract_path)
    if pdf.stat().st_size>25*1024*1024 or contract_file.stat().st_size>256*1024:raise ValueError("This demo limits PDFs to 25 MB and contracts to 256 KB.")
    contract=json.loads(contract_file.read_text())
    reader=PdfReader(pdf)
    if reader.is_encrypted:raise ValueError("Encrypted PDFs are not supported.")
    if len(reader.pages)>200:raise ValueError("This demo supports at most 200 pages.")
    checks=contract_checks(contract,len(reader.pages))
    cache={};rows=[]
    for page,name,rect,target,threshold in checks:
        if page not in cache:cache[page]=annotations(reader,page-1)
        matches=[a for a in cache[page] if iou(rect,a["rect"])>=threshold]
        state,actual,rule=decide(matches,target)
        rows.append({"source_page":page,"tab":name,"expected":target,"actual":actual,"state":state,"rule":rule})
    issues=[r for r in rows if r["state"]!="MATCH"]
    return {"pdf_sha256":hashlib.sha256(pdf.read_bytes()).hexdigest(),"contract_sha256":hashlib.sha256(contract_file.read_bytes()).hexdigest(),"decision":"HOLD" if issues else "READY FOR MANUAL REVIEW","release_rule":"NAV-RELEASE","checks":len(rows),"issues":len(issues),"rows":rows}
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("pdf");p.add_argument("contract");a=p.parse_args()
    print(json.dumps(audit(a.pdf,a.contract),indent=2))
