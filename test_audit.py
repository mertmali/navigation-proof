import json, tempfile, unittest, random
from pathlib import Path
from audit import audit,decide,iou,contract_checks
ROOT=Path(__file__).parent/"fixtures"
class NavigationTests(unittest.TestCase):
    def go(self,name):
        return audit(ROOT/f"{name}.pdf",ROOT/f"{name}.json")
    def test_revision_a(self):
        r=self.go("revision-a")
        self.assertEqual((r["decision"],r["checks"],r["issues"]),("READY FOR MANUAL REVIEW",9,0))
    def test_inserted_page_correct_document(self):
        r=self.go("revision-b-good")
        self.assertEqual((r["decision"],r["checks"],r["issues"]),("READY FOR MANUAL REVIEW",12,0))
    def test_broken_revision_detects_all_four(self):
        r=self.go("revision-b-broken")
        self.assertEqual((r["decision"],r["checks"],r["issues"]),("HOLD",12,4))
        self.assertEqual([(x["source_page"],x["tab"],x["state"]) for x in r["rows"] if x["state"]!="MATCH"],[
          (2,"Invoices","WRONG_TARGET"),(3,"Home","MISSING"),(4,"Support","AMBIGUOUS"),(5,"Invoices","UNVERIFIED")])
    def test_stale_contract_fails_closed(self):
        with self.assertRaisesRegex(ValueError,"page count differs"):
            audit(ROOT/"revision-b-good.pdf",ROOT/"revision-a.json")
    def test_wrong_target_is_valid_page_not_missing(self):
        r=self.go("revision-b-broken")
        row=next(x for x in r["rows"] if x["state"]=="WRONG_TARGET")
        self.assertEqual((row["expected"],row["actual"]),(4,3))
    def test_verified_knowledge_does_not_make_mutated_contract_true(self):
        # If a consumer corrupts its policy map, unchanged PDF bytes can produce a false HOLD.
        r=self.go("revision-b-good")
        contract=json.loads((ROOT/"revision-b-good.json").read_text())
        contract["expected_targets"]["Invoices"]=3
        with tempfile.TemporaryDirectory() as d:
            fn=Path(d)/"bad.json";fn.write_text(json.dumps(contract))
            wrong=audit(ROOT/"revision-b-good.pdf",fn)
        self.assertEqual(r["pdf_sha256"],wrong["pdf_sha256"])
        self.assertNotEqual(r["contract_sha256"],wrong["contract_sha256"])
        self.assertEqual(wrong["issues"],4)
    def test_no_guessing_or_ambiguous_pass(self):
        self.assertEqual(decide([],2)[0],"MISSING")
        self.assertEqual(decide([{"target":2},{"target":2}],2)[0],"AMBIGUOUS")
        self.assertEqual(decide([{"target":None}],2)[0],"UNVERIFIED")
    def test_overlap_geometry(self):
        self.assertEqual(iou([0,0,10,10],[0,0,10,10]),1)
        self.assertEqual(iou([0,0,10,10],[10,0,20,10]),0)
        self.assertAlmostEqual(iou([0,0,10,10],[5,0,15,10]),1/3)
    def test_malformed_contract(self):
        original=json.loads((ROOT/"revision-b-good.json").read_text())
        for field,value in [("source_pages",[2,2]),("expected_targets",["Home"]),("overlap_threshold",float("nan")),("regions",{"Home":[0,0,0,0]})]:
            with self.subTest(field=field), self.assertRaises(ValueError):
                contract_checks({**original,field:value},5)
if __name__=="__main__":unittest.main()
