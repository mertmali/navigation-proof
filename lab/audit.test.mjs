import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {getDocument} from 'pdfjs-dist/legacy/build/pdf.mjs';
import {verifyKnoloReceiptBundleV1} from '@knolo/core';
import {inspectDocument,validateContract,classify,overlap,releaseDecision} from './audit.mjs';
const path=x=>new URL('../'+x,import.meta.url),json=async x=>JSON.parse(await fs.readFile(path(x),'utf8'));
async function open(name){const doc=await getDocument({data:new Uint8Array(await fs.readFile(path('fixtures/'+name+'.pdf'))),isEvalSupported:false,enableXfa:false}).promise;return doc;}
for(const name of ['revision-a','revision-b-good','revision-b-broken'])test('browser-parser outcome agrees with independent Python checker: '+name,async()=>{
 const doc=await open(name), contract=await json('fixtures/'+name+'.json'),expected=await json('evidence/'+name+'.audit.json');
 try {const actual=await inspectDocument(doc,contract);assert.equal(actual.checks,expected.checks);assert.equal(actual.issues,expected.issues);assert.deepEqual(actual.rows.map(({rect,matches,...item})=>item),expected.rows);}finally{await doc.loadingTask.destroy();}
});
test('all three authentic bundles verify locally and mutated image fails each',async()=>{
 const bytes=new Uint8Array(await fs.readFile(path('proof/skills.v5'))),pin=await json('proof/pin.json'),bad=bytes.slice();bad[bad.length-1]^=1;
 for(const slug of ['target','ambiguity','release']){const receipt=await json('evidence/'+slug+'.receipt.json'),r=verifyKnoloReceiptBundleV1(receipt,bytes);assert.equal(r.stateRoot,pin.stateRoot);assert.equal(r.integrity,'record-and-replay');assert.equal(r.redactedCaller,true);assert.throws(()=>verifyKnoloReceiptBundleV1(receipt,bad));}
});
test('released PDF with same verified receipts fails if expected map is corrupted',async()=>{
 const doc=await open('revision-b-good'),map=await json('fixtures/revision-b-good.json');
 try{assert.equal((await inspectDocument(doc,map)).issues,0);map.expected_targets.Invoices=3;assert.equal((await inspectDocument(doc,map)).issues,4);}finally{await doc.loadingTask.destroy();}
});
test('reject stale page count, bad geometry, duplicate pages and unexpected map keys',async()=>{
 const c=await json('fixtures/revision-b-good.json');assert.throws(()=>validateContract(c,4));assert.throws(()=>validateContract({...c,source_pages:[2,2]},5));assert.throws(()=>validateContract({...c,regions:{...c.regions,Home:[-1,720,135,748]}},5));assert.throws(()=>validateContract({...c,expected_targets:{...c.expected_targets,Other:3}},5));
});
test('ambiguous identical targets and unresolved links can never pass; proof failure always holds release',()=>{
 assert.equal(classify([{target:2},{target:2}],2).state,'AMBIGUOUS');assert.equal(classify([{target:null}],2).state,'UNVERIFIED');assert.equal(classify([],2).state,'MISSING');assert.equal(classify([{target:1}],2).state,'WRONG_TARGET');assert.equal(releaseDecision(false,{issues:0}),'HOLD · RULE PROOF FAILED');assert.equal(releaseDecision(true,{issues:0}),'READY FOR MANUAL REVIEW');
});
test('overlap math',()=>{assert.equal(overlap([0,0,10,10],[0,0,10,10]),1);assert.equal(overlap([0,0,10,10],[20,20,30,30]),0);assert.ok(Math.abs(overlap([0,0,10,10],[5,0,15,10])-1/3)<1e-8)});
