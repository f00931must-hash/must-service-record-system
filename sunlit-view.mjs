// Presentation only. Receives already-authorized data and existing action callbacks.
let selectedId='',flipped=false,mode='carousel';
const $=id=>document.getElementById(id);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const normalizeQuery=text=>String(text??'').normalize('NFKC').toLocaleLowerCase().replace(/\s+/g,' ').trim();
export function groupDisplayRecords(records){
 const groups=new Map();for(const r of records){if(r.deleted===true||!r.studentId)continue;if(!groups.has(r.studentId))groups.set(r.studentId,[]);groups.get(r.studentId).push(r)}
 for(const rows of groups.values())rows.sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
 return groups;
}
export function filterDisplayStudents(students,groups,activity,filters,h){
 const terms=normalizeQuery(filters.query).split(' ').filter(Boolean);
 return students.filter(s=>{
  const records=groups.get(s.id)||[];
  const corpus=normalizeQuery([s.name,s.studentId,h.departmentDisplay(s),h.programClassDisplay(s),...records.map(r=>[r.summary,r.date,h.displayMulti(r.types||r.type)].join(' '))].join(' '));
  return terms.every(t=>corpus.includes(t))&&(!filters.department||h.departmentBase(s)===filters.department)&&(!filters.grade||h.gradeFilterValue(s)===filters.grade)&&(!filters.status||(filters.status==='has'?records.length>0:records.length===0));
 }).sort((a,b)=>{
  if(filters.sort==='record-desc'||filters.sort==='record-asc'){
   const at=activity.get(a.id)?.latestCreated||0,bt=activity.get(b.id)?.latestCreated||0;
   if(at!==bt){if(!at)return 1;if(!bt)return -1;return filters.sort==='record-desc'?bt-at:at-bt}
  }
  return String(a.name||'').localeCompare(String(b.name||''),'zh-Hant');
 });
}
function markFragment(text,terms){
 const starts=[],ends=[];let folded='',offset=0;
 for(const char of text){const value=char.normalize('NFKC').toLocaleLowerCase();folded+=value;for(let j=0;j<value.length;j++){starts.push(offset);ends.push(offset+char.length)}offset+=char.length}
 const ranges=[];
 for(const term of terms){let from=0,index;while((index=folded.indexOf(term,from))!==-1){ranges.push([starts[index],ends[index+term.length-1]]);from=index+1}}
 if(!ranges.length)return document.createTextNode(text);
 ranges.sort((a,b)=>a[0]-b[0]||b[1]-a[1]);const merged=[];
 for(const range of ranges){const previous=merged[merged.length-1];if(previous&&range[0]<=previous[1])previous[1]=Math.max(previous[1],range[1]);else merged.push([...range])}
 const fragment=document.createDocumentFragment();let cursor=0;
 for(const [start,end] of merged){fragment.append(document.createTextNode(text.slice(cursor,start)));const mark=document.createElement('mark');mark.className='sunlit-hit';mark.textContent=text.slice(start,end);fragment.append(mark);cursor=end}
 fragment.append(document.createTextNode(text.slice(cursor)));return fragment;
}
export function highlightServiceText(root,query){
 root.querySelectorAll('mark.sunlit-hit').forEach(mark=>mark.replaceWith(document.createTextNode(mark.textContent)));root.normalize();
 const terms=[...new Set(normalizeQuery(query).split(' ').filter(Boolean))];if(!terms.length)return;
 root.querySelectorAll('.sunlit-name,.sunlit-code,.sunlit-dept,.sunlit-summary,.sunlit-type,.sunlit-row td:not(:last-child),.summary-cell,h2,.meta').forEach(element=>{
  const walker=document.createTreeWalker(element,NodeFilter.SHOW_TEXT),nodes=[];while(walker.nextNode())nodes.push(walker.currentNode);
  for(const node of nodes){if(node.parentElement.closest('button,input,select,textarea,mark'))continue;node.replaceWith(markFragment(node.textContent,terms))}
 });
}
export function renderServiceStudentView({students,records,activity,helpers:h,actions}){
 const host=$('studentList');if(!host)return;
 const groups=groupDisplayRecords(records);
 const filters={query:$('studentSearch').value,department:$('departmentFilter').value,grade:$('gradeFilter').value,sort:$('studentSort').value,status:$('sunlitStatus').value};
 const list=filterDisplayStudents(students,groups,activity,filters,h);
 if(!list.some(s=>s.id===selectedId))selectedId=list[0]?.id||'';flipped=false;
 const month=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit'}).format(new Date());
 const allowedIds=new Set(students.map(s=>s.id));const visibleRecords=records.filter(r=>r.deleted!==true&&allowedIds.has(r.studentId));
 $('sunlitStats').innerHTML=`<div><span>學生總數</span><strong>${students.length}<small> 位</small></strong></div><div><span>本月服務紀錄</span><strong>${visibleRecords.filter(r=>String(r.date||'').startsWith(month)).length}<small> 筆</small></strong></div><div><span>尚未建立紀錄</span><strong>${students.filter(s=>!groups.get(s.id)?.length).length}<small> 位</small></strong></div>`;
 $('sunlitResultCount').textContent=`找到 ${list.length} 位學生，共 ${students.length} 位。搜尋範圍為目前帳號有權查看的紀錄。`;
 for(const id of ['departmentFilter','gradeFilter','sunlitStatus'])$(id).classList.toggle('sunlit-filtered',!!$(id).value);
 $('studentSort').classList.toggle('sunlit-filtered',$('studentSort').value!=='name');
 const buttons=s=>`<button type="button" class="primary-btn" data-service-action="add" data-id="${esc(s.id)}">新增服務紀錄</button><button type="button" class="ghost-btn" data-service-action="view" data-id="${esc(s.id)}">查看紀錄</button><button type="button" class="ghost-btn" data-service-action="edit" data-id="${esc(s.id)}">修改學生</button>${h.isTeacher()?`<button type="button" class="ghost-btn" data-service-action="transfer" data-id="${esc(s.id)}">轉移</button>`:''}`;
 const cards=list.map((s,index)=>{
  const rows=groups.get(s.id)||[],last=rows[0];
  return `<article class="student-card sunlit-card" data-sunlit-id="${esc(s.id)}" data-tone="${index%3}" aria-label="${esc(s.name)}"><div class="sunlit-inner"><section class="sunlit-face sunlit-front"><div class="sunlit-card-top"><span class="sunlit-avatar" aria-hidden="true">${esc(String(s.name||'?').slice(-1))}</span><span class="sunlit-status">${h.hasUnseenRecordChange(s.id)?'NEW':rows.length?'已有紀錄':'尚無紀錄'}</span></div><h3 class="sunlit-name">${esc(s.name)}</h3><span class="sunlit-code">${esc(s.studentId)}</span><p class="sunlit-dept">${esc(h.departmentDisplay(s))}<br>${esc(h.programClassDisplay(s))}</p><div class="sunlit-last"><span>最後服務日期 · 共 ${rows.length} 筆</span><strong>${last?esc(last.date||'未填日期'):'尚無紀錄'}</strong></div><button type="button" class="sunlit-flip" data-service-action="flip">翻面看紀錄</button></section><section class="sunlit-face sunlit-back"><div class="sunlit-back-head"><strong>${esc(s.name)}的最近紀錄</strong><button type="button" class="sunlit-back-btn" data-service-action="flip">翻回正面</button></div><div class="sunlit-back-scroll"><span class="sunlit-code">${last?esc(last.date||'未填日期'):'陪伴，從第一筆開始'}</span><p class="sunlit-summary">${last?esc(last.summary||'（無內容摘述）'):'目前尚未建立服務紀錄，可以從一次簡單的關心開始。'}</p>${last?`<span class="sunlit-type">${esc(h.displayMulti(last.types||last.type))}</span>`:''}<details class="sunlit-details"><summary>學生資料</summary><div class="meta">生理性別：${esc(s.biologicalSex||'未填')}<br>學生障別：${esc(h.displayMulti(s.disabilities||s.issues||[])||'未填')}</div></details></div><div class="sunlit-actions">${buttons(s)}</div></section></div></article>`;
 }).join('');
 const table=`<div class="sunlit-table-wrap"><table class="sunlit-table"><thead><tr><th>學生</th><th>系級</th><th>最後服務日期</th><th>最近紀錄摘要</th><th>操作</th></tr></thead><tbody>${list.map(s=>{const last=groups.get(s.id)?.[0];return `<tr class="sunlit-row" data-row-id="${esc(s.id)}"><td><strong>${esc(s.name)}</strong><small>${esc(s.studentId)}</small></td><td>${esc(h.departmentDisplay(s))}<br>${esc(h.programClassDisplay(s))}</td><td>${last?esc(last.date||'未填日期'):'尚無紀錄'}</td><td><div class="sunlit-summary">${last?esc(last.summary||'（無內容摘述）'):'尚未建立服務紀錄'}</div></td><td><div class="sunlit-actions">${buttons(s)}</div><button type="button" class="sunlit-back-btn" data-service-action="card" data-id="${esc(s.id)}">查看卡片</button></td></tr>`}).join('')}</tbody></table></div>`;
 host.className='sunlit-host';host.innerHTML=list.length?`<section id="sunlitDeckArea" aria-label="學生旋轉卡片"><div id="sunlitDeck" class="sunlit-deck" tabindex="0" aria-label="左右方向鍵切換學生">${cards}</div><div class="sunlit-controls"><button type="button" id="sunlitPrevious" class="ghost-btn">上一位</button><span id="sunlitPosition" aria-live="polite"></span><button type="button" id="sunlitNext" class="ghost-btn">下一位</button></div><p class="sunlit-deck-hint">點兩側卡片切換 · 中央卡片可翻面 · 手機可左右滑動</p></section><section id="sunlitListArea">${table}</section>`:'<div class="empty">找不到符合篩選條件的學生。請調整關鍵字，或按「清除篩選」。</div>';
 function position(){
  const index=list.findIndex(s=>s.id===selectedId),length=list.length;
  host.querySelectorAll('.sunlit-card').forEach((card,i)=>{
   let offset=(i-index+length)%length;if(offset>length/2)offset-=length;
   const current=offset===0,shown=Math.abs(offset)<=2;
   card.style.transform=`translate(-50%,-50%) translateX(calc(var(--sunlit-step) * ${offset})) translateZ(${-Math.abs(offset)*130}px) rotateY(${-offset*27}deg) scale(${1-Math.abs(offset)*.06})`;
   card.style.opacity=shown?(current?'1':Math.abs(offset)===1?'.64':'.3'):'0';card.style.zIndex=String(10-Math.abs(offset));card.style.pointerEvents=shown?'auto':'none';
   card.classList.toggle('sunlit-current',current);card.classList.toggle('sunlit-flipped',current&&flipped);card.setAttribute('aria-hidden',String(!current));
   const front=card.querySelector('.sunlit-front'),back=card.querySelector('.sunlit-back');front.inert=!current||flipped;back.inert=!current||!flipped;front.setAttribute('aria-hidden',String(!current||flipped));back.setAttribute('aria-hidden',String(!current||!flipped));
  });
  host.querySelectorAll('.sunlit-row').forEach(row=>row.classList.toggle('sunlit-selected-row',row.dataset.rowId===selectedId));
  if($('sunlitPosition'))$('sunlitPosition').textContent=`${index+1} / ${length}`;
 }
 function change(direction){if(list.length<2)return;selectedId=list[(list.findIndex(s=>s.id===selectedId)+direction+list.length)%list.length].id;flipped=false;position()}
 function setMode(next){mode=next;$('sunlitDeckArea')?.classList.toggle('hidden',mode!=='carousel');$('sunlitListArea')?.classList.toggle('hidden',mode!=='list');for(const [id,on]of[['sunlitCarousel',mode==='carousel'],['sunlitList',mode==='list']]){$(id).classList.toggle('selected',on);$(id).setAttribute('aria-pressed',String(on))}}
 $('sunlitCarousel').onclick=()=>setMode('carousel');$('sunlitList').onclick=()=>setMode('list');
 host.onclick=event=>{
  const button=event.target.closest('[data-service-action]');
  if(button){const action=button.dataset.serviceAction,id=button.dataset.id||selectedId;
   if(action==='flip'){flipped=!flipped;position();host.querySelector(`[data-sunlit-id="${CSS.escape(selectedId)}"] ${flipped?'.sunlit-back-btn':'.sunlit-flip'}`)?.focus({preventScroll:true})}
   else if(action==='card'){selectedId=id;flipped=false;setMode('carousel');position();$('sunlitDeck')?.scrollIntoView({block:'center',behavior:'smooth'})}
   else actions[action]?.(id);
   return;
  }
  if(event.target.closest('details'))return;
  const card=event.target.closest('.sunlit-card');if(card&&card.dataset.sunlitId!==selectedId){selectedId=card.dataset.sunlitId;flipped=false;position()}
 };
 if(list.length){
  $('sunlitPrevious').disabled=list.length<2;$('sunlitNext').disabled=list.length<2;$('sunlitPrevious').onclick=()=>change(-1);$('sunlitNext').onclick=()=>change(1);
  const deck=$('sunlitDeck');deck.onkeydown=event=>{if(event.key==='ArrowLeft'){event.preventDefault();change(-1)}if(event.key==='ArrowRight'){event.preventDefault();change(1)}};
  let start=null,ignoreUntil=0;deck.onpointerdown=event=>{if(!event.target.closest('button,details'))start={x:event.clientX,y:event.clientY}};deck.onpointercancel=()=>start=null;
  deck.onpointerup=event=>{if(!start)return;const dx=event.clientX-start.x,dy=event.clientY-start.y;start=null;if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy)){change(dx<0?1:-1);ignoreUntil=Date.now()+350}};
  deck.addEventListener('click',event=>{if(Date.now()<ignoreUntil){event.preventDefault();event.stopPropagation()}},{capture:true});
 }
 setMode(mode);position();highlightServiceText(host,filters.query);
}
