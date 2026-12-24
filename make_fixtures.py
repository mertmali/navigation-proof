"""Generate fictional PDFs and explicit revision contracts; no user documents."""
from pathlib import Path
import json
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor, Color

ROOT=Path(__file__).parent
REGIONS={"Home":[60,720,135,748],"Invoices":[145,720,240,748],"Support":[250,720,345,748]}
PALETTES={"Home":("#0d716b","#e2f5ee"),"Intro":("#28558b","#e7f0fb"),"Inserted index":("#a94e20","#fff0de"),"Invoices":("#0a7868","#dff3ea"),"Support":("#6a4e91","#eee8f8")}
CONTENT={
 "Home":("Operations handbook","Start here","This fictional handbook keeps the team aligned.",[("01","Find a workflow","Open the Invoices tab to check a billing task."),("02","Check a release","Compare observed navigation with the approved map."),("03","Ask for help","Use Support for next steps.")]),
 "Intro":("Welcome to the handbook","A simple route to every task","This page contains the navigation controls being tested.",[("01","Invoices","Check the billing workflow and review fictional entries."),("02","Support","Open the troubleshooting checklist."),("03","Home","Return to the handbook cover.")]),
 "Inserted index":("New page: Index","Inserted in revision B","This content is useful, but it is NOT the Invoices page.",[("A","Home","Go to the cover of the handbook."),("B","Invoices","The billing workflow is now physical page 4."),("C","Support","Help is now on physical page 5.")]),
 "Invoices":("Invoices","Billing reference","This is the intended destination for the Invoices tab.",[("01","Receive","Confirm the fictional invoice and unique reference."),("02","Review","Check supplier, amount and matching order."),("03","Record","Save the approved entry and flag exceptions.")]),
 "Support":("Support","Troubleshooting","This is the intended destination for the Support tab.",[("01","Missing link","Confirm the expected tab exists on each source page."),("02","Wrong target","Compare physical pages with the correct revision map."),("03","Overlapping tabs","Resolve competing hotspots before releasing.")])
}
def text(c,x,y,content,size=13,color="#263e4d",bold=False):
 c.setFillColor(HexColor(color));c.setFont("Helvetica-Bold" if bold else "Helvetica",size);c.drawString(x,y,content)
def draw_body(c,label,physical):
 accent,tint=PALETTES[label];title,sub,desc,steps=CONTENT[label]
 c.setFillColor(HexColor(tint));c.roundRect(45,590,522,108,14,stroke=0,fill=1)
 text(c,60,667,sub.upper(),12,accent,True)
 text(c,60,631,title,27,"#142c3a",True)
 text(c,60,608,desc,11)
 for i,(num,head,detail) in enumerate(steps):
  y=480-i*105
  c.setFillColor(HexColor("#ffffff"));c.setStrokeColor(HexColor("#d4e0e5"));c.roundRect(45,y,522,82,12,stroke=1,fill=1)
  c.setFillColor(HexColor(accent));c.roundRect(60,y+22,42,38,7,stroke=0,fill=1)
  text(c,69,y+35,num,16,"#ffffff",True)
  text(c,120,y+47,head,18,"#142c3a",True)
  text(c,120,y+23,detail,12)
 if label=="Invoices":
  c.setFillColor(HexColor(tint));c.roundRect(45,130,522,105,12,stroke=0,fill=1)
  text(c,60,211,"FICTIONAL BILLING SUMMARY",11,accent,True)
  text(c,60,175,"3 invoices",23,"#142c3a",True);text(c,260,175,"$1,240",23,"#142c3a",True);text(c,420,175,"1 review",20,accent,True)
 elif label=="Inserted index":
  c.setFillColor(HexColor("#fff0de"));c.roundRect(45,140,522,75,12,stroke=0,fill=1)
  text(c,60,185,"REVISION CHANGE",13,accent,True);text(c,60,158,"New index inserted before the billing workflow.",14)
 else:
  c.setFillColor(HexColor(tint));c.roundRect(45,140,522,75,12,stroke=0,fill=1)
  text(c,60,185,"DEMO DOCUMENT",13,accent,True);text(c,60,158,"These pages and their contents are invented for the lab.",13)
 c.setStrokeColor(HexColor("#d4e0e5"));c.line(45,87,567,87)
 text(c,45,65,"NAVIGATION PROOF LAB  •  FICTIONAL OPERATIONS HANDBOOK",10,"#546b77")
 text(c,460,65,f"PAGE {physical}",10,"#546b77",True)
def create(name,pages,broken=False):
 pdf=ROOT/"fixtures"/f"{name}.pdf"
 c=canvas.Canvas(str(pdf),pagesize=(612,792),invariant=True, pageCompression=1)
 for physical,label in enumerate(pages,1):
  c.bookmarkPage(label)
  c.setFillColor(HexColor("#f5f8fa"));c.rect(0,0,612,792,fill=1,stroke=0)
  c.setFillColor(HexColor("#112e38"));c.rect(0,754,612,38,fill=1,stroke=0)
  text(c,45,768,"NORTHLINE / DEMO HANDBOOK",13,"#ffffff",True)
  text(c,488,768,"REVISION "+("A" if len(pages)==4 else "B"),10,"#a4e0d4",True)
  if physical>1:
   accent,tint=PALETTES[label]
   for tab,rect in REGIONS.items():
    c.setFillColor(HexColor("#ffffff"));c.setStrokeColor(HexColor("#879ba4"));c.roundRect(rect[0],rect[1],rect[2]-rect[0],rect[3]-rect[1],4,fill=1,stroke=1)
    text(c,rect[0]+7,rect[1]+9,tab,11,"#142c3a",True)
    if broken and physical==3 and tab=="Home":continue
    if broken and physical==5 and tab=="Invoices":c.linkURL("https://example.invalid/invoices",rect,relative=0,thickness=0);continue
    dest="Inserted index" if broken and physical==2 and tab=="Invoices" else tab
    c.linkRect("",dest,rect,relative=0,thickness=0)
    if broken and physical==4 and tab=="Support":c.linkRect("","Home",rect,relative=0,thickness=0)
  draw_body(c,label,physical);c.showPage()
 c.save()
 expected={t:pages.index(t)+1 for t in REGIONS}
 contract={"page_count":len(pages),"regions":REGIONS,"source_pages":list(range(2,len(pages)+1)),"expected_targets":expected,"overlap_threshold":.6}
 (ROOT/"fixtures"/f"{name}.json").write_text(json.dumps(contract,indent=2)+"\n")
if __name__=="__main__":
 create("revision-a",["Home","Intro","Invoices","Support"])
 create("revision-b-good",["Home","Intro","Inserted index","Invoices","Support"])
 create("revision-b-broken",["Home","Intro","Inserted index","Invoices","Support"],True)
