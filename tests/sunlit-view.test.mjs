import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import fs from 'node:fs';
import vm from 'node:vm';
import {renderServiceStudentView,highlightServiceText} from '../sunlit-view.mjs';
const require=createRequire(import.meta.url),{JSDOM}=require('jsdom');
const students=[{id:'s1',name:'示範小晴',studentId:'DEMO001',department:'旅廚',grade:'一'},{id:'s2',name:'示範小宇',studentId:'DEMO002',department:'機械',grade:'二'},{id:'s3',name:'示範小青',studentId:'DEMO003',department:'土環',grade:'一'}];
const records=[{id:'r1',studentId:'s1',date:'2026-12-10',summary:'近期課業安排',types:['關懷']},{id:'r2',studentId:'s1',date:'2026-12-01',summary:'英文課輔安排',types:['學習支持']},{id:'r3',studentId:'s2',date:'2026-12-09',summary:'微積分課輔'},{id:'deleted',studentId:'s3',date:'2026-12-10',summary:'不應顯示',deleted:true}];
function setup(teacher=true){
 const dom=new JSDOM(fs.readFileSync('index.html','utf8'),{url:'https://example.test/',runScripts:'outside-only'});
 globalThis.document=dom.window.document;globalThis.NodeFilter=dom.window.NodeFilter;globalThis.CSS={escape:v=>v};dom.window.HTMLElement.prototype.scrollIntoView=()=>{};
 const $=id=>document.getElementById(id),calls=[];
 $('departmentFilter').innerHTML='<option value="">全部科系</option><option value="旅廚">旅廚系</option>';$('gradeFilter').innerHTML='<option value="">全部年級</option><option value="一">一年級</option>';
 const helpers={departmentDisplay:s=>s.department+'系',departmentBase:s=>s.department,programClassDisplay:s=>s.department+s.grade,gradeFilterValue:s=>s.grade,displayMulti:v=>Array.isArray(v)?v.join('、'):String(v||''),isTeacher:()=>teacher,hasUnseenRecordChange:()=>false};
 const actions=Object.fromEntries(['add','view','edit','transfer'].map(action=>[action,id=>calls.push([action,id])]));
 const render=()=>renderServiceStudentView({students,records,activity:new Map(),helpers,actions});render();return {dom,$,render,calls};
}
test('carousel, flip, action callbacks, filters, search highlights and clear operate without data writes',()=>{
 const h=setup();const {$}=h;assert.equal(document.querySelectorAll('.sunlit-card').length,3);assert.equal(h.calls.length,0);
 const current=()=>document.querySelector('.sunlit-card.sunlit-current');const first=current().dataset.sunlitId;
 $('sunlitNext').click();assert.notEqual(current().dataset.sunlitId,first);$('sunlitPrevious').click();assert.equal(current().dataset.sunlitId,first);
 current().querySelector('.sunlit-flip').click();assert.equal(current().classList.contains('sunlit-flipped'),true);assert.equal(current().querySelector('.sunlit-front').inert,true);
 current().querySelector('[data-service-action="add"]').click();assert.deepEqual(h.calls,[['add',first]]);
 $('studentSearch').value='ＤＥＭＯ００１ 英文';h.render();assert.equal(document.querySelectorAll('.sunlit-card').length,1);assert.equal(document.querySelector('.sunlit-code mark').textContent,'DEMO001');
 assert.equal($('sunlitNext').disabled,true);$('studentSearch').value='不應顯示';h.render();assert.equal(document.querySelectorAll('.sunlit-card').length,0);
 $('studentSearch').value='';$('sunlitStatus').value='none';h.render();assert.equal(current().dataset.sunlitId,'s3');assert.equal($('sunlitStatus').classList.contains('sunlit-filtered'),true);
 $('sunlitStatus').value='';$('departmentFilter').value='旅廚';$('gradeFilter').value='一';h.render();assert.equal(current().dataset.sunlitId,'s1');
 $('sunlitList').click();assert.equal($('sunlitListArea').classList.contains('hidden'),false);assert.equal($('sunlitList').getAttribute('aria-pressed'),'true');
 $('departmentFilter').value='';$('gradeFilter').value='';h.render();assert.equal($('sunlitListArea').classList.contains('hidden'),false);assert.equal(document.querySelectorAll('.sunlit-row').length,3);
 $('sunlitCarousel').click();assert.equal($('sunlitDeckArea').classList.contains('hidden'),false);h.dom.window.close();
});
test('assistant presentation omits teacher-only transfers and shows only supplied authorized records',()=>{
 const h=setup(false);assert.equal(document.querySelectorAll('[data-service-action="transfer"]').length,0);h.$('studentSearch').value='微積分';h.render();assert.equal(document.querySelector('.sunlit-current').dataset.sunlitId,'s2');assert.equal(document.querySelectorAll('.sunlit-card').length,1);assert.equal(h.calls.length,0);h.dom.window.close();
});
test('highlight preserves text, excludes form inputs and never interprets HTML or regex',()=>{
 const h=setup();const root=document.createElement('div');root.innerHTML='<h2>示範 DEMO001</h2><div class="summary-cell"></div><input value="英文">';root.querySelector('.summary-cell').textContent='<img src=x onerror=alert(1)> 英文 [a]';highlightServiceText(root,'英文 [a] <img');assert.equal(root.querySelector('img'),null);assert.equal(root.querySelectorAll('mark').length,3);assert.equal(root.querySelector('input').value,'英文');highlightServiceText(root,'');assert.equal(root.querySelectorAll('mark').length,0);assert.equal(root.querySelector('.summary-cell').textContent,'<img src=x onerror=alert(1)> 英文 [a]');h.dom.window.close();
});
test('original authorized query constraints and deleted filtering remain for teacher and assistant',async()=>{
 const source=fs.readFileSync('app.js','utf8');const block=source.slice(source.indexOf('async function loadStudentRecordActivity(){'),source.indexOf('function renderRecordDashboard(){'));
 for(const assistant of [false,true]){
  const calls=[];const context={studentRecordActivity:new Map(),serviceDisplayRecords:[],currentUser:{email:'assistant@example.test'},effectiveOwnerEmail:()=> 'owner@example.test',isAssistant:()=>assistant,where:(...args)=>args,collection:(...args)=>args,query:(...args)=>args,db:{},timestampMillis:v=>Number(v||0),getDocs:async q=>{calls.push(q);return {docs:records.map(r=>({id:r.id,data:()=>r}))}}};
  vm.createContext(context);await vm.runInContext(block+';loadStudentRecordActivity()',context);
  const constraints=calls[0].slice(1);assert.equal(constraints.length,assistant?2:1);assert.deepEqual(Array.from(constraints[0]),['ownerEmail','==','owner@example.test']);if(assistant)assert.deepEqual(Array.from(constraints[1]),['createdBy','==','assistant@example.test']);assert.equal(context.serviceDisplayRecords.length,3);assert.equal(context.studentRecordActivity.has('s3'),false);
 }
});
