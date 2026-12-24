"""Mount a shipped image in a fresh isolated home and produce real redacted receipts."""
import argparse, hashlib, json, os, shutil, subprocess, tempfile
from pathlib import Path
from audit import audit
ROOT=Path(__file__).resolve().parent
RULES=[
 ("NAV-TARGET",'"explicit target contract"',"target","skills/nav-target-contract/SKILL.md"),
 ("NAV-AMBIG",'"ambiguity gate"',"ambiguity","skills/nav-ambiguity-gate/SKILL.md"),
 ("NAV-RELEASE",'"evidence is not a verdict"',"release","skills/nav-release-evidence/SKILL.md"),
]
CLI=ROOT/"node_modules/@knolo/cli/bin/knolo.mjs"
MCP=ROOT/"node_modules/@knolo/mcp/bin/knolo-mcp.mjs"
def write(out, data):out.write_text(json.dumps(data,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
def call_cli(env,*args,ok=True):
    p=subprocess.run(["node",str(CLI),*map(str,args)],env=env,capture_output=True,text=True,timeout=60)
    if ok:
        if p.returncode:raise RuntimeError("CLI failed: "+p.stderr[-1200:])
        return json.loads(p.stdout)
    if p.returncode==0:raise AssertionError("Tampered pack unexpectedly verified")
    return {"rejected":True,"exit_code":p.returncode,"message":p.stderr.strip().splitlines()[-1].replace(str(ROOT),"<root>")}
def replay(output):
    output=Path(output).resolve()
    if output.exists():raise ValueError("Choose a new output directory.")
    output.mkdir(parents=True)
    pin=json.loads((ROOT/"proof/pin.json").read_text())
    with tempfile.TemporaryDirectory(prefix="navproof-") as work:
        home=Path(work);env={**os.environ,"HOME":str(home),"USERPROFILE":str(home)}
        image=home/"skills.v5";policy=home/"policy.json";config=home/"mcp.json";auditdir=home/"audit";auditdir.mkdir()
        shutil.copyfile(ROOT/"proof/skills.v5",image);shutil.copyfile(ROOT/"proof/policy.json",policy)
        assert hashlib.sha256(image.read_bytes()).hexdigest()==pin["sha256"]
        result=call_cli(env,"verify",image);assert result["verified"] and result["stateRoot"]==pin["stateRoot"]
        write(output/"image-verify.json",result)
        call_cli(env,"mount","add","sha256:"+pin["sha256"],"--path",image,"--policy",policy,"--config",config,"--id","skills","--agent","navproof-receiver","--audit-dir",auditdir)
        with subprocess.Popen(["node",str(MCP),"--config",str(config)],env=env,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,bufsize=1) as proc:
            sequence=0
            def rpc(method,params,notify=False):
                nonlocal sequence
                sequence+=1;req={"jsonrpc":"2.0","method":method,"params":params}
                if not notify:req["id"]=sequence
                proc.stdin.write(json.dumps(req)+"\n");proc.stdin.flush()
                if notify:return
                while True:
                    line=proc.stdout.readline()
                    if not line:raise RuntimeError("MCP server closed unexpectedly")
                    res=json.loads(line)
                    if res.get("id")==sequence:
                        if "error" in res or res.get("result",{}).get("isError"):raise RuntimeError(str(res))
                        return res["result"]
            def tool(name,arguments):
                return rpc("tools/call",{"name":name,"arguments":arguments})["structuredContent"]
            try:
                rpc("initialize",{"protocolVersion":"2025-11-25","capabilities":{},"clientInfo":{"name":"navproof","version":"0.1.0"}})
                rpc("notifications/initialized",{},True)
                listed=rpc("tools/list",{});assert {"knolo_search","knolo_get","knolo_verify","knolo_status"} <= {x["name"] for x in listed["tools"]}
                tool("knolo_verify",{"imageId":"skills"})
                ledger=[]
                for rule,query,slug,expected in RULES:
                    found=tool("knolo_search",{"query":query,"imageIds":["skills"],"limit":4})
                    hits=[h for h in found["hits"] if expected in h["excerpt"] and rule in h["excerpt"] and h["match"]=="all"]
                    assert len(hits)==1,(rule,hits)
                    hit=hits[0]
                    assert hit["stateRoot"]==pin["stateRoot"]
                    read=tool("knolo_get",{"imageId":"skills","objectId":hit["objectId"],"stateRoot":hit["stateRoot"]})
                    assert rule in read["content"] and expected in read["content"]
                    bundle=output/f"{slug}.receipt.json"
                    call_cli(env,"receipt","export",hit["receiptId"],"--config",config,"--out",bundle,"--redact")
                    verified=call_cli(env,"receipt","verify",bundle,"--pack",image)
                    cited=call_cli(env,"receipt","cite",bundle,"--pack",image)
                    assert verified["ok"] and verified["redactedCaller"] and verified["stateRoot"]==pin["stateRoot"] and cited["pack"]["stateRoot"]==pin["stateRoot"]
                    write(output/f"{slug}.verify.json",verified);write(output/f"{slug}.cite.json",cited)
                    ledger.append({"rule":rule,"query":query,"receipt":bundle.name,"object_id":hit["objectId"],"rule_excerpt":read["content"],"verified":True})
                write(output/"rule-ledger.json",ledger)
            finally:proc.terminate()
        bad=home/"mutated.v5";bits=bytearray(image.read_bytes());bits[-1]^=1;bad.write_bytes(bits)
        rejected=call_cli(env,"receipt","verify",output/"target.receipt.json","--pack",bad,ok=False)
        # A receipt is not a behavioral test: the same receipts validate three different PDFs.
        reports={}
        for name in ("revision-a","revision-b-good","revision-b-broken"):
            result=audit(ROOT/"fixtures"/f"{name}.pdf",ROOT/"fixtures"/f"{name}.json")
            reports[name]=result;write(output/f"{name}.audit.json",result)
        assert [reports[n]["issues"] for n in reports]==[0,0,4]
        write(output/"summary.json",{"pin":pin,"three_rule_receipts_verified":True,"tampered_image":rejected,"document_results":{k:{"checks":v["checks"],"issues":v["issues"],"decision":v["decision"]} for k,v in reports.items()},"limitation":"Receipts prove pinned rule retrieval integrity; document checks and explicit target contract establish the separate audit outcome."})
    print(json.dumps(json.loads((output/"summary.json").read_text()),indent=2))
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--out",required=True);a=p.parse_args();replay(a.out)
