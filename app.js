(function(){
'use strict';
const $=s=>document.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const F=WC.fmt,egp=p=>F(p)+' ج.م';
const LISTS=WC.LISTS,STORES=LISTS.concat(['images']);
const COUNT_STORES=LISTS.filter(s=>s!=='audit').concat(['images']);
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const clone=o=>o?JSON.parse(JSON.stringify(o)):null;
const today=()=>WC.dk(Date.now());
let S={};LISTS.forEach(k=>S[k]=[]);
let META={},db;
let V={v:'home',id:null,scope:'all',tf:'',bt:'p',stage:'',rk:'progress'};
/* ---------- IndexedDB ---------- */
function open(){return new Promise((res,rej)=>{
  const r=indexedDB.open('warshti',1);
  r.onupgradeneeded=()=>{const d=r.result;STORES.forEach(s=>d.createObjectStore(s,{keyPath:'id'}));d.createObjectStore('meta',{keyPath:'k'});};
  r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});}
const tx=(st,m)=>db.transaction(st,m);
const done=t=>new Promise((res,rej)=>{t.oncomplete=()=>res();t.onerror=()=>rej(t.error);t.onabort=()=>rej(t.error);});
const getAll=st=>new Promise((res,rej)=>{const r=tx(st,'readonly').objectStore(st).getAll();r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});
const getOne=(st,id)=>new Promise((res,rej)=>{const r=tx(st,'readonly').objectStore(st).get(id);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});
async function put(st,o){const t=tx(st,'readwrite');t.objectStore(st).put(o);await done(t);}
async function del(st,id){const t=tx(st,'readwrite');t.objectStore(st).delete(id);await done(t);}
async function putMeta(k,v){META[k]=v;await put('meta',{k,v});}
async function loadAll(){
  for(const s of LISTS)S[s]=await getAll(s);
  META={};(await getAll('meta')).forEach(x=>META[x.k]=x.v);
}
/* ---------- audit ---------- */
const ACT={create:'إضافة',update:'تعديل',delete:'حذف',status:'تغيير حالة',import:'استيراد',wipe:'مسح',pay:'دفع أجر'};
const ENTN={projects:'مشروع',zones:'منطقة',tasks:'مهمة',workers:'عامل',wages:'أجر',purchases:'مشترى',expenses:'مصروف',photos:'صورة',data:'البيانات'};
async function log(action,entity,id,before,after,note){
  const strip=o=>{if(!o)return null;const c=clone(o);return c;};
  const e={id:uid(),ts:Date.now(),action,entity,ref:id,before:strip(before),after:strip(after),note:note||''};
  S.audit.push(e);await put('audit',e);
}
async function save(list,obj,action,before,note){
  const i=S[list].findIndex(x=>x.id===obj.id);
  if(i<0)S[list].push(obj);else S[list][i]=obj;
  await put(list,obj);await log(action||(i<0?'create':'update'),list,obj.id,before,obj,note);
}
async function remove(list,id,note){
  const o=S[list].find(x=>x.id===id);
  S[list]=S[list].filter(x=>x.id!==id);await del(list,id);
  if(o&&o.imgId){await del('images',o.imgId);IMG.delete(o.imgId);}
  await log('delete',list,id,o,null,note);
}
/* ---------- seed: two project names only ---------- */
async function seed(){
  for(const n of ['الدراع بايظ','MEDAD']){
    const p={id:uid(),name:n,location:'',area:null,start:'',due:'',budget:null,desc:'',status:'',created:Date.now()};
    S.projects.push(p);await put('projects',p);
  }
  await putMeta('seeded',1);
}
/* ---------- lookups ---------- */
const by=(l,id)=>S[l].find(x=>x.id===id);
const pName=id=>(by('projects',id)||{name:'؟'}).name;
const DF=new Intl.DateTimeFormat('ar-EG-u-nu-latn',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'});
const fdt=ts=>DF.format(new Date(ts));
const sc=()=>V.scope==='all'?null:V.scope;
const inScope=l=>S[l].filter(x=>sc()==null||x.projectId===sc());
function toast(m){const t=$('#toast');t.textContent=m;t.style.opacity=1;clearTimeout(toast.t);toast.t=setTimeout(()=>t.style.opacity=0,2200);}
/* ---------- sheets ---------- */
let sheetResolve=null;
function sheet(html){$('#sheetroot').innerHTML='<div class="sheet-bg" data-act="sheet-bg"><div class="sheet" role="dialog">'+html+'</div></div>';hydrate();}
function closeSheet(){$('#sheetroot').innerHTML='';}
function confirmSheet(title,msg,ok,danger){
  return new Promise(res=>{
    sheet('<h3>'+esc(title)+'</h3><p class="sub">'+esc(msg)+'</p><div class="row"><button class="btn" data-act="c-no">إلغاء</button><button class="btn '+(danger?'danger':'pri')+'" data-act="c-yes">'+esc(ok)+'</button></div>');
    sheetResolve=v=>{sheetResolve=null;closeSheet();res(v);};
  });
}
function askText(title,label,ok,type){
  return new Promise(res=>{
    sheet('<h3>'+esc(title)+'</h3><label>'+esc(label)+'</label><input id="ask-i" '+(type==='password'?'type="password" autocomplete="off"':'type="text"')+'><div class="row"><button class="btn" data-act="a-no">إلغاء</button><button class="btn pri" data-act="a-yes">'+esc(ok||'حفظ')+'</button></div>');
    sheetResolve=v=>{const val=$('#ask-i')?$('#ask-i').value.trim():'';sheetResolve=null;closeSheet();res(v?val:null);};
  });
}
function err(el,msg){let e=el.querySelector('.err');if(!e){e=document.createElement('div');e.className='err';const rows=el.querySelectorAll('.row');rows[rows.length-1].before(e);}e.textContent=msg;}
/* ---------- images (kept in their own store, loaded on demand) ---------- */
const IMG=new Map();
async function hydrate(){
  const els=[...document.querySelectorAll('img[data-img]')];
  for(const el of els){
    const id=el.dataset.img;let d=IMG.get(id);
    if(!d){const r=await getOne('images',id);d=r&&r.data;if(d)IMG.set(id,d);}
    if(d)el.src=d;
  }
}
function readFileImg(file){
  return new Promise((res,rej)=>{
    const r=new FileReader();
    r.onload=()=>{const img=new Image();img.onload=()=>{
      const m=1280,k=Math.min(1,m/Math.max(img.width,img.height)),c=document.createElement('canvas');c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);
      c.getContext('2d').drawImage(img,0,0,c.width,c.height);res(c.toDataURL('image/jpeg',0.72));};img.onerror=()=>rej(new Error('img'));img.src=r.result;};
    r.onerror=()=>rej(r.error);r.readAsDataURL(file);});
}
/* ---------- generic forms ---------- */
const optsOf=o=>Object.keys(o).map(k=>({id:k,name:o[k]}));
const zonesOf=pid=>S.zones.filter(z=>z.projectId===pid);
const tasksOf=pid=>S.tasks.filter(t=>t.projectId===pid);
const ENT={
  projects:{t:'مشروع',f:[
    {k:'name',l:'اسم المشروع',type:'text',req:1},{k:'location',l:'الموقع',type:'text'},{k:'area',l:'المساحة (م²)',type:'num'},
    {k:'start',l:'تاريخ البداية',type:'date'},{k:'due',l:'تاريخ التسليم المستهدف',type:'date'},{k:'budget',l:'الميزانية (ج.م)',type:'money'},
    {k:'status',l:'الحالة الحالية',type:'select',o:()=>optsOf(WC.PROJ_ST)},{k:'desc',l:'وصف المشروع',type:'area'}],
    def:{status:'active'}},
  zones:{t:'منطقة / قسم',f:[
    {k:'kind',l:'النوع',type:'select',o:()=>optsOf(WC.ZKIND),req:1},{k:'name',l:'الاسم',type:'text',req:1},
    {k:'parentId',l:'تابع لـ (اختياري)',type:'select',blank:'—',o:v=>zonesOf(v.projectId).filter(z=>z.id!==v.id&&!(v.id&&WC.descendants(S,v.id).includes(z.id))).map(z=>({id:z.id,name:WC.ZKIND[z.kind]+': '+z.name}))},
    {k:'notes',l:'ملاحظات',type:'area'}],def:{kind:'area'}},
  tasks:{t:'مهمة',f:[
    {k:'name',l:'اسم المهمة',type:'text',req:1},{k:'projectId',l:'المشروع',type:'select',req:1,dep:1,o:()=>S.projects.map(p=>({id:p.id,name:p.name}))},
    {k:'zoneId',l:'المنطقة / الغرفة',type:'select',blank:'—',o:v=>zonesOf(v.projectId).map(z=>({id:z.id,name:WC.ZKIND[z.kind]+': '+z.name}))},
    {k:'assignee',l:'المسؤول',type:'select',blank:'—',o:()=>S.workers.map(w=>({id:w.id,name:w.name+(w.specialty?' · '+w.specialty:'')}))},
    {k:'start',l:'تاريخ البداية',type:'date'},{k:'due',l:'تاريخ التسليم',type:'date'},
    {k:'priority',l:'الأولوية',type:'seg',o:()=>optsOf(WC.PRIO)},{k:'est',l:'التكلفة التقديرية (ج.م)',type:'money'},
    {k:'status',l:'الحالة',type:'seg',o:()=>optsOf(WC.TASK_ST)},{k:'desc',l:'وصف التنفيذ',type:'area'},{k:'notes',l:'ملاحظات',type:'area'}],
    def:{priority:'mid',status:'todo'}},
  workers:{t:'عامل / فني',f:[{k:'name',l:'الاسم',type:'text',req:1},{k:'specialty',l:'التخصص',type:'text'},{k:'phone',l:'رقم التواصل (اختياري)',type:'text'}],def:{}},
  wages:{t:'أجر',f:[
    {k:'workerId',l:'العامل',type:'select',req:1,o:()=>S.workers.map(w=>({id:w.id,name:w.name}))},
    {k:'kind',l:'النوع',type:'seg',o:()=>[{id:'due',name:'مستحق'},{id:'paid',name:'مدفوع'}]},
    {k:'amount',l:'المبلغ (ج.م)',type:'money',req:1},
    {k:'projectId',l:'المشروع',type:'select',dep:1,blank:'—',o:()=>S.projects.map(p=>({id:p.id,name:p.name}))},
    {k:'taskId',l:'المهمة (اختياري)',type:'select',blank:'—',o:v=>tasksOf(v.projectId).map(t=>({id:t.id,name:t.name}))},
    {k:'date',l:'التاريخ',type:'date'},{k:'note',l:'ملاحظة',type:'text'}],def:{kind:'paid'}},
  purchases:{t:'مشترى',f:[
    {k:'name',l:'اسم الخامة',type:'text',req:1},{k:'qty',l:'الكمية',type:'num',req:1},{k:'unit',l:'الوحدة (م، كجم، طن، عدد...)',type:'text'},
    {k:'price',l:'سعر الوحدة (ج.م)',type:'money',req:1},{k:'supplier',l:'المورد',type:'text'},{k:'date',l:'تاريخ الشراء',type:'date'},
    {k:'projectId',l:'المشروع',type:'select',req:1,dep:1,o:()=>S.projects.map(p=>({id:p.id,name:p.name}))},
    {k:'zoneId',l:'المنطقة (اختياري)',type:'select',blank:'—',o:v=>zonesOf(v.projectId).map(z=>({id:z.id,name:WC.ZKIND[z.kind]+': '+z.name}))},
    {k:'taskId',l:'المهمة (اختياري)',type:'select',blank:'—',o:v=>tasksOf(v.projectId).map(t=>({id:t.id,name:t.name}))},
    {k:'received',l:'حالة الاستلام',type:'seg',o:()=>optsOf(WC.RECV)},{k:'img',l:'صورة الفاتورة',type:'img'}],def:{received:'no'}},
  expenses:{t:'مصروف',f:[
    {k:'desc',l:'بيان المصروف',type:'text',req:1},{k:'amount',l:'المبلغ (ج.م)',type:'money',req:1},
    {k:'projectId',l:'المشروع',type:'select',req:1,dep:1,o:()=>S.projects.map(p=>({id:p.id,name:p.name}))},
    {k:'zoneId',l:'المنطقة (اختياري)',type:'select',blank:'—',o:v=>zonesOf(v.projectId).map(z=>({id:z.id,name:WC.ZKIND[z.kind]+': '+z.name}))},
    {k:'taskId',l:'المهمة (اختياري)',type:'select',blank:'—',o:v=>tasksOf(v.projectId).map(t=>({id:t.id,name:t.name}))},
    {k:'date',l:'التاريخ',type:'date'}],def:{}},
  photos:{t:'صورة',f:[
    {k:'img',l:'الصورة',type:'img',req:1},
    {k:'projectId',l:'المشروع',type:'select',req:1,dep:1,o:()=>S.projects.map(p=>({id:p.id,name:p.name}))},
    {k:'zoneId',l:'المنطقة / الغرفة',type:'select',blank:'—',o:v=>zonesOf(v.projectId).map(z=>({id:z.id,name:WC.ZKIND[z.kind]+': '+z.name}))},
    {k:'taskId',l:'المهمة',type:'select',blank:'—',o:v=>tasksOf(v.projectId).map(t=>({id:t.id,name:t.name}))},
    {k:'stage',l:'المرحلة',type:'seg',o:()=>optsOf(WC.STAGE)},{k:'date',l:'التاريخ',type:'date'},{k:'note',l:'ملاحظة',type:'text'}],def:{stage:'before'}}
};
const TODAYF=['date'];
let FM=null; /* {list,id,vals,img,imgKeep,orig} */
function toVals(list,o){
  const v={};ENT[list].f.forEach(f=>{
    let x=o?o[f.k]:undefined;
    if(f.type==='money')v[f.k]=x==null?'':F(x).replace(/,/g,'');
    else if(f.type==='num')v[f.k]=x==null?'':String(x);
    else v[f.k]=x==null?'':x;
  });
  v.id=o?o.id:'';v.projectId=v.projectId!==undefined&&v.projectId!==''?v.projectId:(o&&o.projectId)||'';
  return v;
}
function openForm(list,o,preset){
  const E=ENT[list];
  const base=o?o:Object.assign({},E.def,preset||{});
  if(!o&&E.f.some(f=>f.type==='date'&&f.k==='date'))base.date=base.date||today();
  const vals=toVals(list,base);
  if(!o&&preset&&preset.projectId)vals.projectId=preset.projectId;
  if(!o&&E.f.some(f=>f.k==='projectId'&&f.req)&&!vals.projectId&&S.projects.length===1)vals.projectId=S.projects[0].id;
  FM={list,id:o?o.id:'',vals,imgData:null,imgKeep:o?o.imgId||null:null,orig:o?clone(o):null,extra:o?{}:(preset||{})};
  drawForm();
}
function collect(){
  if(!FM)return;
  ENT[FM.list].f.forEach(f=>{if(f.type==='img')return;const e=document.getElementById('f-'+f.k);if(e)FM.vals[f.k]=e.value;});
}
function drawForm(){
  const E=FM.list&&ENT[FM.list],v=FM.vals;
  let h='<h3>'+(FM.id?'تعديل ':'إضافة ')+E.t+'</h3>';
  E.f.forEach(f=>{
    const id='f-'+f.k;
    if(f.type==='seg'){h+='<label>'+f.l+'</label><div class="seg wrapseg">'+f.o(v).map(o=>'<button type="button" data-act="f-seg" data-k="'+f.k+'" data-v="'+o.id+'" class="'+(v[f.k]===o.id?'on':'')+'">'+esc(o.name)+'</button>').join('')+'</div>';}
    else if(f.type==='select'){
      const o=f.o(v);
      h+='<label>'+f.l+'</label><select id="'+id+'"'+(f.dep?' data-dep="1"':'')+'>'+(f.blank!=null||!f.req?'<option value="">'+(f.blank||'—')+'</option>':'<option value="">اختر...</option>')+o.map(x=>'<option value="'+esc(x.id)+'"'+(v[f.k]===x.id?' selected':'')+'>'+esc(x.name)+'</option>').join('')+'</select>';
    }
    else if(f.type==='area')h+='<label>'+f.l+'</label><textarea id="'+id+'">'+esc(v[f.k])+'</textarea>';
    else if(f.type==='img'){
      const cur=FM.imgData||(FM.imgKeep&&IMG.get(FM.imgKeep));
      h+='<label>'+f.l+(f.req?'':' (اختياري)')+'</label>'+(cur?'<img class="rcpt" src="'+cur+'" alt="">':(FM.imgKeep?'<img class="rcpt" data-img="'+FM.imgKeep+'" alt="">':''))+'<input type="file" id="f-imgfile" accept="image/*">';
    }
    else h+='<label>'+f.l+'</label><input id="'+id+'" type="'+(f.type==='date'?'date':'text')+'"'+(f.type==='money'||f.type==='num'?' inputmode="decimal"':'')+' value="'+esc(v[f.k])+'">';
  });
  h+='<div class="row"><button class="btn" data-act="sheet-close">إلغاء</button><button class="btn pri" data-act="f-save">'+(FM.id?'حفظ التعديل':'حفظ')+'</button></div>';
  sheet(h);
}
async function saveForm(){
  collect();
  const sh=$('.sheet'),{list,vals,orig}=FM,E=ENT[list],o={};
  for(const f of E.f){
    const x=vals[f.k];
    if(f.type==='img')continue;
    if(f.type==='money'){
      if(String(x).trim()===''){if(f.req)return err(sh,'اكتب '+f.l);o[f.k]=null;}
      else{const m=WC.parseMoney(x);if(m==null)return err(sh,'مبلغ غير صالح: '+f.l);if(f.req&&m<=0)return err(sh,f.l+' لازم يكون أكبر من صفر');o[f.k]=m;}
    }else if(f.type==='num'){
      if(String(x).trim()===''){if(f.req)return err(sh,'اكتب '+f.l);o[f.k]=null;}
      else{const m=WC.parseNum(x);if(m==null)return err(sh,'رقم غير صالح: '+f.l);if(f.req&&!(m>0))return err(sh,f.l+' لازم يكون أكبر من صفر');o[f.k]=m;}
    }else{
      const s=typeof x==='string'?x.trim():x;
      if(f.req&&!s)return err(sh,f.type==='select'?'اختر '+f.l:'اكتب '+f.l);
      o[f.k]=s;
    }
  }
  if(E.f.some(f=>f.k==='start')&&o.start&&o.due&&o.due<o.start)return err(sh,'تاريخ التسليم قبل تاريخ البداية');
  if(list==='photos'&&!FM.imgData&&!FM.imgKeep)return err(sh,'اختر صورة');
  if(list==='zones')o.projectId=vals.projectId||(orig&&orig.projectId)||FM.extra.projectId;
  if(list==='zones'&&!o.projectId)return err(sh,'المشروع غير محدد');
  /* clear references that do not belong to the chosen project */
  if(o.projectId!==undefined&&o.projectId!==''){
    if(o.zoneId&&!by('zones',o.zoneId))o.zoneId='';
    if(o.zoneId&&by('zones',o.zoneId).projectId!==o.projectId)o.zoneId='';
    if(o.taskId&&by('tasks',o.taskId)&&by('tasks',o.taskId).projectId!==o.projectId)o.taskId='';
  }else if(list==='wages')o.taskId='';
  const obj=Object.assign({},orig||{},o);
  obj.id=orig?orig.id:uid();
  if(!orig)obj.created=Date.now();
  if(list==='tasks'&&obj.status==='done'&&!obj.doneAt)obj.doneAt=Date.now();
  if(list==='tasks'&&obj.status!=='done')obj.doneAt=null;
  if(FM.imgData){
    const oldImg=obj.imgId;obj.imgId='img'+uid();
    await put('images',{id:obj.imgId,data:FM.imgData});IMG.set(obj.imgId,FM.imgData);
    if(oldImg){await del('images',oldImg);IMG.delete(oldImg);}
  }
  await save(list,obj,null,orig);
  FM=null;closeSheet();toast('تم الحفظ');render();
}
/* ---------- views ---------- */
const TABS=[['home','◧','الرئيسية'],['projects','▣','المشروعات'],['tasks','✓','المهام'],['buy','⛟','المشتريات'],['more','☰','المزيد']];
const TABOF={proj:'projects',workers:'more',photos:'more',fin:'more',rep:'more',backup:'more',audit:'more'};
function render(){
  if(V.scope!=='all'&&!by('projects',V.scope))V.scope='all';
  const cur=TABOF[V.v]||V.v;
  $('#tabs').innerHTML=TABS.map(t=>'<a href="#" data-act="tab" data-v="'+t[0]+'" class="'+(cur===t[0]?'on':'')+'"><span>'+t[1]+'</span>'+t[2]+'</a>').join('');
  const m={home:vHome,projects:vProjects,proj:vProj,tasks:vTasks,buy:vBuy,more:vMore,workers:vWorkers,photos:vPhotos,fin:vFin,rep:vRep,backup:vBackup,audit:vAudit}[V.v]||vHome;
  $('#app').innerHTML=m();hydrate();
}
function scopeSelect(){
  return '<select id="scope" aria-label="المشروع"><option value="all">كل المشروعات</option>'+S.projects.map(p=>'<option value="'+p.id+'"'+(V.scope===p.id?' selected':'')+'>'+esc(p.name)+'</option>').join('')+'</select>';
}
const head=(t,extra)=>'<div class="top"><h1>'+t+'</h1></div>'+(extra?'<div style="margin-bottom:14px">'+extra+'</div>':'');
const backBtn=to=>'<button class="back" data-act="goto" data-v="'+(to||'more')+'" aria-label="رجوع">›</button>';
const fab=(act,v)=>'<button class="fab" data-act="'+act+'"'+(v?' data-v="'+v+'"':'')+' aria-label="إضافة">+</button>';
const stat=(n,l,cls,hero)=>'<div class="stat'+(hero?' hero':'')+'"><span class="sub">'+l+'</span><b'+(cls?' class="'+cls+'"':'')+'>'+n+'</b></div>';
const empty=(b,s)=>'<div class="empty"><b>'+b+'</b>'+(s||'')+'</div>';
function projChip(p){const s=p.status||'';return '<span class="chip '+(s==='active'?'doing':s==='paused'?'paused':s==='done'?'ok':'')+'">'+WC.PROJ_ST[s]+'</span>';}
function taskRow(t){
  const z=t.zoneId&&by('zones',t.zoneId),w=t.assignee&&by('workers',t.assignee),late=WC.isOverdue(t,today());
  return '<button class="trow" data-act="task-open" data-id="'+t.id+'"><span class="ico">'+(t.status==='done'?'✓':t.status==='doing'?'◐':t.status==='paused'?'⏸':'○')+'</span><span class="tb"><span class="t">'+esc(t.name)+'</span><span class="meta"><span class="chip '+(t.status==='doing'?'doing':t.status==='paused'?'paused':t.status==='done'?'ok':'')+'">'+WC.TASK_ST[t.status]+'</span>'+
   (t.priority==='high'?'<span class="chip urgent">عالية</span>':'')+(late?'<span class="chip late">متأخرة</span>':'')+(t.due?'<span class="chip">'+t.due+'</span>':'')+(V.scope==='all'||V.v==='home'?'<span class="chip">'+esc(pName(t.projectId))+'</span>':'')+(z?'<span class="chip area">'+esc(z.name)+'</span>':'')+(w?'<span class="chip">'+esc(w.name)+'</span>':'')+'</span></span></button>';
}
function vHome(){
  const D=WC.dashboard(S,sc(),today());
  let h=head('ورشتي',scopeSelect());
  if(!S.projects.length)return h+'<div class="welcome"><div class="bigico">⌂</div><b>أهلاً بيك في ورشتي</b><span class="sub">لسه مفيش مشروعات. ابدأ بمشروعك الأول.</span><button class="add-btn" data-act="add-proj">＋ مشروع جديد</button></div>';
  h+='<div class="grid2">'+stat(D.projects,'إجمالي المشروعات','',1)+stat(D.active,'المشروعات الجارية')+stat(D.paused,'المشروعات المتوقفة','amb')+stat(D.overdue,'المهام المتأخرة',D.overdue?'neg':'')+stat(D.done,'المهام المكتملة','pos')+stat(D.tasks,'إجمالي المهام')+'</div>'+
   '<div class="grid2" style="margin-top:10px">'+stat(egp(D.budgets),'إجمالي الميزانيات','cap')+stat(egp(D.spent),'إجمالي المصروفات المسجلة')+'</div>';
  const late=S.tasks.filter(t=>(sc()==null||t.projectId===sc())&&WC.isOverdue(t,today())).sort((a,b)=>a.due<b.due?-1:1).slice(0,5);
  if(late.length)h+='<h2>مهام متأخرة</h2><div class="list">'+late.map(taskRow).join('')+'</div>';
  h+='<h2>إضافة سريعة</h2><div class="grid2"><button class="btn" data-act="add-task">＋ مهمة</button><button class="btn" data-act="add-buy">＋ مشترى</button><button class="btn" data-act="add-exp">＋ مصروف</button><button class="btn" data-act="add-photo">＋ صورة</button></div>';
  return h;
}
function vProjects(){
  let h=head('المشروعات');
  h+=S.projects.length?'<div class="list">'+S.projects.map(p=>{const pr=WC.progress(tasksOf(p.id));
    return '<button class="trow" data-act="proj-open" data-id="'+p.id+'"><span class="tb"><span class="t">'+esc(p.name)+'</span><span class="meta">'+projChip(p)+(p.location?'<span class="chip">'+esc(p.location)+'</span>':'')+'<span class="chip">'+pr.total+' مهمة'+(pr.pct==null?'':' · '+pr.pct+'%')+'</span></span></span></button>';}).join('')+'</div>':empty('لا توجد مشروعات');
  return h+fab('add-proj');
}
function kv(l,v,c){return '<div class="kv"><span class="sub">'+l+'</span><b'+(c?' class="'+c+'"':'')+'>'+v+'</b></div>';}
function zoneLine(z,depth){
  const ids=WC.descendants(S,z.id),T=S.tasks.filter(t=>ids.includes(t.zoneId)),pr=WC.progress(T);
  let h='<div'+(depth?' class="ind"':'')+'><button class="trow" style="margin-bottom:6px" data-act="zone-open" data-id="'+z.id+'"><span class="tb"><span class="t">'+esc(z.name)+'</span><span class="meta"><span class="chip area">'+WC.ZKIND[z.kind]+'</span><span class="chip">'+(pr.total?pr.done+'/'+pr.total+' مهام':'بدون مهام')+'</span></span></span></button>';
  S.zones.filter(c=>c.parentId===z.id).forEach(c=>{h+=zoneLine(c,depth+1);});
  return h+'</div>';
}
function vProj(){
  const p=by('projects',V.id);if(!p){V.v='projects';return vProjects();}
  const T=tasksOf(p.id),pr=WC.progress(T),c=WC.costs(S,p.id),wd=WC.wagesDue(S,p.id);
  let h='<div class="top"><h1>'+esc(p.name)+'</h1>'+backBtn('projects')+'</div><div class="meta" style="margin-bottom:12px">'+projChip(p)+'</div>';
  h+='<div class="card">'+(p.location?kv('الموقع',esc(p.location)):'')+(p.area!=null?kv('المساحة',p.area+' م²'):'')+(p.start?kv('البداية',p.start):'')+(p.due?kv('التسليم المستهدف',p.due):'')+
    kv('الميزانية',p.budget!=null?egp(p.budget):'غير محددة')+kv('التكلفة الفعلية',egp(c.actual))+(p.budget!=null?kv('المتبقي من الميزانية',egp(p.budget-c.actual),p.budget-c.actual<0?'neg':'pos'):'')+
    kv('أجور مستحقة لم تُدفع',egp(wd.rem),wd.rem>0?'amb':'')+kv('المهام',pr.total?pr.done+' من '+pr.total+' مكتملة ('+pr.pct+'%)':'لا توجد مهام')+
    (pr.pct!=null?'<div class="bar" style="margin-top:8px"><i style="width:'+pr.pct+'%"></i></div>':'')+(p.desc?'<p class="sub" style="white-space:pre-wrap">'+esc(p.desc)+'</p>':'')+'</div>';
  h+='<div class="row"><button class="btn small" data-act="edit-proj" data-id="'+p.id+'">تعديل</button><button class="btn small danger" data-act="del-proj" data-id="'+p.id+'">حذف</button></div>';
  h+='<h2>المناطق والأقسام</h2>'+(S.zones.some(z=>z.projectId===p.id)?S.zones.filter(z=>z.projectId===p.id&&!z.parentId).map(z=>zoneLine(z,0)).join(''):empty('لا توجد مناطق','قسّم المشروع لمناطق وطوابق وغرف'))+'<button class="btn" style="width:100%;margin-top:8px" data-act="add-zone" data-id="'+p.id+'">＋ منطقة / طابق / غرفة / قسم / مرحلة</button>';
  h+='<h2>المهام</h2>'+(T.length?'<div class="list">'+T.map(taskRow).join('')+'</div>':empty('لا توجد مهام'))+'<button class="btn" style="width:100%;margin-top:8px" data-act="add-task" data-id="'+p.id+'">＋ مهمة</button>';
  h+='<div class="grid2" style="margin-top:14px"><button class="btn" data-act="add-buy" data-id="'+p.id+'">＋ مشترى</button><button class="btn" data-act="add-exp" data-id="'+p.id+'">＋ مصروف</button><button class="btn" data-act="add-photo" data-id="'+p.id+'">＋ صورة</button><button class="btn" data-act="proj-rep" data-id="'+p.id+'">تقارير المشروع</button></div>';
  return h;
}
function vTasks(){
  let L=inScope('tasks');
  if(V.tf)L=L.filter(t=>V.tf==='late'?WC.isOverdue(t,today()):t.status===V.tf);
  const chips=[['','الكل'],['todo','لم تبدأ'],['doing','جاري'],['paused','متوقفة'],['done','مكتملة'],['late','متأخرة']];
  L=L.slice().sort((a,b)=>(a.status==='done')-(b.status==='done')||((a.due||'9')<(b.due||'9')?-1:1));
  return head('المهام',scopeSelect())+'<div class="hscroll">'+chips.map(c=>'<button data-act="tf" data-v="'+c[0]+'" class="'+(V.tf===c[0]?'on':'')+'">'+c[1]+'</button>').join('')+'</div>'+
    (L.length?'<div class="list">'+L.map(taskRow).join('')+'</div>':empty(S.tasks.length?'لا توجد مهام بهذا الفلتر':'لا توجد مهام بعد'))+fab('add-task');
}
function vBuy(){
  const P=inScope('purchases').slice().sort((a,b)=>(b.date||'')<(a.date||'')?-1:1),E=inScope('expenses').slice().sort((a,b)=>(b.date||'')<(a.date||'')?-1:1);
  const c=WC.costs(S,sc());
  let h=head('المشتريات والمصروفات',scopeSelect())+'<div class="grid2">'+stat(egp(c.purchases),'إجمالي المشتريات')+stat(egp(c.expenses),'مصروفات أخرى')+'</div>'+
   '<div class="seg" style="margin:14px 0"><button data-act="bt" data-v="p" class="'+(V.bt==='p'?'on':'')+'">المشتريات والخامات</button><button data-act="bt" data-v="e" class="'+(V.bt==='e'?'on':'')+'">المصروفات</button></div>';
  if(V.bt==='p')h+=P.length?'<div class="list">'+P.map(x=>'<button class="trow" data-act="buy-open" data-id="'+x.id+'"><span class="tb"><span class="t">'+esc(x.name)+'</span><span class="meta"><span class="chip">'+x.qty+' '+esc(x.unit||'')+'</span><span class="chip '+(x.received==='yes'?'ok':x.received==='part'?'paused':'')+'">'+WC.RECV[x.received||'no']+'</span>'+(x.supplier?'<span class="chip">'+esc(x.supplier)+'</span>':'')+(V.scope==='all'?'<span class="chip">'+esc(pName(x.projectId))+'</span>':'')+'</span></span><span class="amt">'+egp(WC.purchaseTotal(x))+'</span></button>').join('')+'</div>':empty('لا توجد مشتريات بعد');
  else h+=E.length?'<div class="list">'+E.map(x=>'<button class="trow" data-act="exp-open" data-id="'+x.id+'"><span class="tb"><span class="t">'+esc(x.desc)+'</span><span class="meta">'+(x.date?'<span class="chip">'+x.date+'</span>':'')+(V.scope==='all'?'<span class="chip">'+esc(pName(x.projectId))+'</span>':'')+'</span></span><span class="amt neg">'+egp(x.amount)+'</span></button>').join('')+'</div>':empty('لا توجد مصروفات بعد');
  return h+fab(V.bt==='p'?'add-buy':'add-exp');
}
function vMore(){
  return head('المزيد')+'<div class="menu">'+
   '<button data-act="goto" data-v="workers">العمال والفنيون<span class="sub">'+S.workers.length+'</span></button>'+
   '<button data-act="goto" data-v="photos">صور التنفيذ<span class="sub">'+S.photos.length+'</span></button>'+
   '<button data-act="goto" data-v="fin">الإدارة المالية</button>'+
   '<button data-act="goto" data-v="rep">التقارير</button>'+
   '<button data-act="goto" data-v="backup">النسخ الاحتياطي<span class="sub">'+(META.lastBackup?'آخر نسخة '+fdt(META.lastBackup):'لم تؤخذ نسخة')+'</span></button>'+
   '<button data-act="goto" data-v="audit">سجل التعديلات<span class="sub">'+S.audit.length+'</span></button></div>'+
   '<p class="sub">WARSHTI · ORTI APPS · الإصدار 1.0. البيانات والصور محفوظة على هذا الجهاز فقط.</p>';
}
function vWorkers(){
  const W=S.workers;
  return '<div class="top"><h1>العمال والفنيون</h1>'+backBtn()+'</div>'+(W.length?'<div class="list">'+W.map(w=>{const b=WC.workerBal(S,w.id);const n=S.tasks.filter(t=>t.assignee===w.id).length;
   return '<button class="trow" data-act="worker-open" data-id="'+w.id+'"><span class="tb"><span class="t">'+esc(w.name)+'</span><span class="meta">'+(w.specialty?'<span class="chip">'+esc(w.specialty)+'</span>':'')+'<span class="chip">'+n+' مهام</span></span></span><span class="amt '+(b.rem>0?'amb':'')+'">'+(b.due||b.paid?'متبقي '+egp(b.rem):'')+'</span></button>';}).join('')+'</div>':empty('لا يوجد عمال بعد'))+fab('add-worker');
}
function vPhotos(){
  let L=inScope('photos');if(V.stage)L=L.filter(p=>p.stage===V.stage);
  L=L.slice().sort((a,b)=>(b.date||'')<(a.date||'')?-1:1);
  const chips=[['','الكل']].concat(Object.keys(WC.STAGE).map(k=>[k,WC.STAGE[k]]));
  return '<div class="top"><h1>صور التنفيذ</h1>'+backBtn()+'</div><div style="margin-bottom:10px">'+scopeSelect()+'</div><div class="hscroll">'+chips.map(c=>'<button data-act="stg" data-v="'+c[0]+'" class="'+(V.stage===c[0]?'on':'')+'">'+c[1]+'</button>').join('')+'</div>'+
   (L.length?'<div class="gal">'+L.map(p=>'<button data-act="photo-open" data-id="'+p.id+'"><img data-img="'+p.imgId+'" alt=""><span>'+WC.STAGE[p.stage]+(p.date?' · '+p.date:'')+'</span></button>').join('')+'</div>':empty('لا توجد صور بعد'))+fab('add-photo');
}
function repHtml(R){return '<h2 style="margin-top:6px">'+esc(R.title)+'</h2>'+R.sections.map(s=>'<div class="card rblock">'+(s.h?'<b>'+esc(s.h)+'</b>':'')+s.rows.map(r=>'<div class="kv"><span class="sub">'+esc(r.l)+'</span><b'+(r.c?' class="'+r.c+'"':'')+'>'+esc(r.v)+'</b></div>').join('')+'</div>').join('');}
function vFin(){
  const R=WC.report('budget',S,sc(),today());
  const T=inScope('tasks').filter(t=>t.est>0||WC.costs(S,null,{taskId:t.id}).actual>0);
  return '<div class="top"><h1>الإدارة المالية</h1>'+backBtn()+'</div><div style="margin-bottom:12px">'+scopeSelect()+'</div>'+repHtml(R)+
   '<h2>تقديري مقابل فعلي لكل مهمة</h2>'+(T.length?'<div class="list">'+T.map(t=>{const a=WC.costs(S,null,{taskId:t.id}).actual,e=t.est||0;return '<div class="trow"><span class="tb"><span class="t">'+esc(t.name)+'</span><span class="meta"><span class="chip">تقديري '+egp(e)+'</span><span class="chip">فعلي '+egp(a)+'</span></span></span><span class="amt '+(a>e&&e>0?'neg':'pos')+'">'+(e>0?egp(a-e):'')+'</span></div>';}).join('')+'</div>':empty('لا توجد تكاليف مسجلة على مهام'));
}
function vRep(){
  const kinds=[['progress','تقدم المشروع'],['zones','المناطق والغرف'],['late','المهام المتأخرة'],['purchases','المشتريات'],['labor','العمالة'],['budget','الميزانية والتكاليف']];
  const R=WC.report(V.rk,S,sc(),today());
  return '<div class="top"><h1>التقارير</h1>'+backBtn()+'</div><div style="margin-bottom:10px">'+scopeSelect()+'</div><div class="hscroll">'+kinds.map(k=>'<button data-act="rk" data-v="'+k[0]+'" class="'+(V.rk===k[0]?'on':'')+'">'+k[1]+'</button>').join('')+'</div>'+repHtml(R)+'<div class="row"><button class="btn" data-act="rep-share">مشاركة / نسخ كنص</button></div>';
}
function vBackup(){
  return '<div class="top"><h1>النسخ الاحتياطي</h1>'+backBtn()+'</div>'+
   '<div class="banner">النسخة فيها كل بيانات مشروعاتك وصورها. احفظها في مكان خاص (iCloud / الملفات) ومحمية بكلمة سر. ممنوع ترفعها على GitHub أو أي مكان عام.</div>'+
   '<div class="card"><span class="sub">آخر نسخة احتياطية</span><div><b id="lastbk">'+(META.lastBackup?fdt(META.lastBackup):'لم تؤخذ نسخة بعد')+'</b></div></div>'+
   '<div class="menu" style="margin-top:12px"><button data-act="export">تصدير نسخة (ملف)</button><button data-act="share">مشاركة النسخة (حفظ في الملفات)</button><button data-act="import">استيراد نسخة</button>'+(META.preChange&&META.preChange.at&&META.preChange.snap?'<button data-act="undo-import">التراجع عن آخر استبدال ('+esc(fdt(META.preChange.at))+')</button>':'')+'<button data-act="wipe" style="color:var(--red)">مسح كل البيانات</button></div>'+
   '<input type="file" id="impfile" accept=".json,application/json" hidden>';
}
function auditSummary(e){const o=e.after||e.before||{};return (o.name||o.desc||o.note||o.kind||'')+(e.note?' · '+e.note:'');}
function vAudit(){
  const A=S.audit.slice().sort((a,b)=>b.ts-a.ts).slice(0,150);
  return '<div class="top"><h1>سجل التعديلات</h1>'+backBtn()+'</div>'+(A.length?'<div class="list" id="auditlist">'+A.map(e=>'<div class="card"><b>'+(ACT[e.action]||e.action)+' · '+(ENTN[e.entity]||e.entity)+'</b><div class="sub">'+fdt(e.ts)+'</div><div class="sub">'+esc(auditSummary(e))+'</div></div>').join('')+'</div>':'<div class="empty">السجل فاضي</div>');
}
/* ---------- detail sheets ---------- */
const actRow=(a,id,extra)=>'<div class="row"><button class="btn small" data-act="'+a+'-edit" data-id="'+id+'">تعديل</button><button class="btn small danger" data-act="'+a+'-del" data-id="'+id+'">حذف</button>'+(extra||'')+'<button class="btn small" data-act="sheet-close">إغلاق</button></div>';
function photoStrip(filter){
  const L=S.photos.filter(filter).sort((a,b)=>(a.date||'')<(b.date||'')?-1:1);
  return L.length?'<div class="gal">'+L.map(p=>'<button data-act="photo-open" data-id="'+p.id+'"><img data-img="'+p.imgId+'" alt=""><span>'+WC.STAGE[p.stage]+(p.date?' · '+p.date:'')+'</span></button>').join('')+'</div>':'<div class="sub">لا توجد صور</div>';
}
function taskSheet(id){
  const t=by('tasks',id);if(!t)return;
  const w=t.assignee&&by('workers',t.assignee),z=t.zoneId&&by('zones',t.zoneId),a=WC.costs(S,null,{taskId:t.id}).actual;
  sheet('<h3>'+esc(t.name)+'</h3><div class="seg wrapseg" style="margin-bottom:10px">'+Object.keys(WC.TASK_ST).map(k=>'<button data-act="task-st" data-id="'+id+'" data-v="'+k+'" class="'+(t.status===k?'on':'')+'">'+WC.TASK_ST[k]+'</button>').join('')+'</div>'+
   kv('المشروع',esc(pName(t.projectId)))+(z?kv('المنطقة',esc(z.name)):'')+(w?kv('المسؤول',esc(w.name)):kv('المسؤول','غير مسند'))+kv('الأولوية',WC.PRIO[t.priority||'mid'])+(t.start?kv('البداية',t.start):'')+(t.due?kv('التسليم',t.due,WC.isOverdue(t,today())?'neg':''):'')+
   kv('التكلفة التقديرية',t.est!=null?egp(t.est):'غير محددة')+kv('التكلفة الفعلية المسجلة',egp(a),t.est>0&&a>t.est?'neg':'')+
   (t.desc?'<p class="sub" style="white-space:pre-wrap">'+esc(t.desc)+'</p>':'')+(t.notes?'<p class="sub" style="white-space:pre-wrap">ملاحظات: '+esc(t.notes)+'</p>':'')+
   '<h2 style="font-size:16px">الصور</h2>'+photoStrip(p=>p.taskId===id)+
   '<div class="row"><button class="btn small" data-act="add-photo" data-id="'+t.projectId+'" data-task="'+id+'">＋ صورة</button></div>'+actRow('task',id));
}
function zoneSheet(id){
  const z=by('zones',id);if(!z)return;
  const ids=WC.descendants(S,id),T=S.tasks.filter(t=>ids.includes(t.zoneId)),c=WC.costs(S,z.projectId,{zoneIds:ids}),pr=WC.progress(T);
  sheet('<h3>'+esc(z.name)+'</h3><div class="meta" style="margin-bottom:8px"><span class="chip area">'+WC.ZKIND[z.kind]+'</span><span class="chip">'+esc(pName(z.projectId))+'</span></div>'+
   kv('المهام',pr.total?pr.done+' من '+pr.total+' مكتملة':'لا توجد')+kv('التكلفة المسجلة',egp(c.actual))+(z.notes?'<p class="sub" style="white-space:pre-wrap">'+esc(z.notes)+'</p>':'')+
   '<h2 style="font-size:16px">المهام</h2>'+(T.length?'<div class="list">'+T.map(taskRow).join('')+'</div>':'<div class="sub">لا توجد مهام</div>')+
   '<div class="row"><button class="btn small" data-act="add-task" data-id="'+z.projectId+'" data-zone="'+id+'">＋ مهمة</button></div>'+
   '<h2 style="font-size:16px">الصور</h2>'+photoStrip(p=>ids.includes(p.zoneId))+'<div class="row"><button class="btn small" data-act="add-photo" data-id="'+z.projectId+'" data-zone="'+id+'">＋ صورة</button></div>'+actRow('zone',id));
}
function buySheet(id){
  const x=by('purchases',id);if(!x)return;const z=x.zoneId&&by('zones',x.zoneId);
  sheet('<h3>'+esc(x.name)+'</h3>'+kv('الكمية',x.qty+' '+esc(x.unit||''))+kv('سعر الوحدة',egp(x.price))+kv('الإجمالي',egp(WC.purchaseTotal(x)),'pos')+(x.supplier?kv('المورد',esc(x.supplier)):'')+(x.date?kv('التاريخ',x.date):'')+kv('المشروع',esc(pName(x.projectId)))+(z?kv('المنطقة',esc(z.name)):'')+kv('الاستلام',WC.RECV[x.received||'no'])+
   (x.imgId?'<h2 style="font-size:16px">صورة الفاتورة</h2><img class="bigimg" data-img="'+x.imgId+'" alt="">':'')+actRow('buy',id));
}
function expSheet(id){
  const x=by('expenses',id);if(!x)return;
  sheet('<h3>'+esc(x.desc)+'</h3>'+kv('المبلغ',egp(x.amount),'neg')+(x.date?kv('التاريخ',x.date):'')+kv('المشروع',esc(pName(x.projectId)))+actRow('exp',id));
}
function workerSheet(id){
  const w=by('workers',id);if(!w)return;const b=WC.workerBal(S,id);
  const T=S.tasks.filter(t=>t.assignee===id),Wg=S.wages.filter(x=>x.workerId===id).sort((a,b)=>(b.date||'')<(a.date||'')?-1:1);
  sheet('<h3>'+esc(w.name)+'</h3>'+(w.specialty?kv('التخصص',esc(w.specialty)):'')+(w.phone?kv('التواصل','<a href="tel:'+esc(w.phone)+'" style="color:var(--lime)">'+esc(w.phone)+'</a>'):'')+
   kv('المستحق',egp(b.due))+kv('المدفوع',egp(b.paid),'pos')+kv('المتبقي',egp(b.rem),b.rem>0?'amb':'')+
   '<div class="row"><button class="btn small" data-act="add-wage" data-id="'+id+'" data-kind="due">＋ مستحق</button><button class="btn small pri" data-act="add-wage" data-id="'+id+'" data-kind="paid">＋ دفعة</button></div>'+
   '<h2 style="font-size:16px">المهام المسندة ('+T.length+')</h2>'+(T.length?'<div class="list">'+T.map(taskRow).join('')+'</div>':'<div class="sub">لا توجد مهام</div>')+
   '<h2 style="font-size:16px">سجل الأجور</h2>'+(Wg.length?'<div class="list">'+Wg.map(x=>'<button class="trow" data-act="wage-open" data-id="'+x.id+'"><span class="tb"><span class="t">'+(x.kind==='due'?'مستحق':'مدفوع')+(x.note?' · '+esc(x.note):'')+'</span><span class="meta">'+(x.date?'<span class="chip">'+x.date+'</span>':'')+(x.projectId?'<span class="chip">'+esc(pName(x.projectId))+'</span>':'')+'</span></span><span class="amt '+(x.kind==='paid'?'pos':'amb')+'">'+egp(x.amount)+'</span></button>').join('')+'</div>':'<div class="sub">لا توجد سجلات</div>')+actRow('worker',id));
}
function wageSheet(id){
  const x=by('wages',id);if(!x)return;
  sheet('<h3>'+(x.kind==='due'?'أجر مستحق':'دفعة أجر')+'</h3>'+kv('العامل',esc((by('workers',x.workerId)||{}).name))+kv('المبلغ',egp(x.amount))+(x.date?kv('التاريخ',x.date):'')+(x.projectId?kv('المشروع',esc(pName(x.projectId))):'')+(x.note?kv('ملاحظة',esc(x.note)):'')+actRow('wage',id));
}
function photoSheet(id){
  const p=by('photos',id);if(!p)return;const z=p.zoneId&&by('zones',p.zoneId),t=p.taskId&&by('tasks',p.taskId);
  sheet('<img class="bigimg" data-img="'+p.imgId+'" alt=""><div class="meta" style="margin-bottom:8px"><span class="chip doing">'+WC.STAGE[p.stage]+'</span>'+(p.date?'<span class="chip">'+p.date+'</span>':'')+'</div>'+kv('المشروع',esc(pName(p.projectId)))+(z?kv('المنطقة',esc(z.name)):'')+(t?kv('المهمة',esc(t.name)):'')+(p.note?kv('ملاحظة',esc(p.note)):'')+actRow('photo',id));
}
/* ---------- backup ---------- */
/* ---------- backup format v2 (same design as ORTI HUB core.js) ----------
   - the KDF cost, salt and IV travel in a header that is authenticated as AAD,
     so the cost can be raised later without orphaning older files;
   - the payload carries its own SHA-256, so integrity is checked apart from GCM;
   - the file names its format and its schema version;
   - format 1 files ({app,enc,salt,iv,ct} with 150000 iterations and no AAD) and the
     old plaintext exports still open. */
const BACKUP_FORMAT='warshti-backup';
const BACKUP_FORMAT_VERSION=2;
const BACKUP_SCHEMA_VERSION=1;
const KDF_ITERATIONS=600000;
const KDF_MIN_ITERATIONS=100000;
const KDF_MAX_ITERATIONS=5000000;
const LEGACY_KDF_ITERATIONS=150000;
const PASSWORD_MIN=8;

function canonical(v){
  if(v===null||typeof v!=='object'){const s=JSON.stringify(v);return s===undefined?'null':s;}
  if(Array.isArray(v))return '['+v.map(x=>x===undefined?'null':canonical(x)).join(',')+']';
  const k=Object.keys(v).filter(x=>v[x]!==undefined).sort();
  return '{'+k.map(x=>JSON.stringify(x)+':'+canonical(v[x])).join(',')+'}';
}
async function sha256Hex(text){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));return Array.from(new Uint8Array(b)).map(x=>x.toString(16).padStart(2,'0')).join('');}
function countsOf(d){const o={};Object.keys(d).forEach(k=>{o[k]=Array.isArray(d[k])?d[k].length:0;});return o;}
function pwError(pw,pw2){
  if(typeof pw!=='string'||!pw)return 'اكتب كلمة سر للنسخة المشفرة.';
  if(pw!==pw.trim())return 'شيل المسافة من أول وآخر كلمة السر.';
  if(pw.length<PASSWORD_MIN)return 'كلمة السر لازم تكون 8 أحرف على الأقل.';
  if(pw!==pw2)return 'كلمة السر وتأكيدها مش متطابقين.';
  return null;
}
async function buildEncrypted(snap,pw){
  const counts=countsOf(snap.data);
  const body={app:snap.app,version:snap.version,exportedAt:snap.exportedAt,schema_version:BACKUP_SCHEMA_VERSION,counts:counts,data:snap.data};
  body.payload_sha256=await sha256Hex(canonical({app:body.app,version:body.version,exportedAt:body.exportedAt,schema_version:body.schema_version,counts:body.counts,data:body.data}));
  const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
  const header={format:BACKUP_FORMAT,format_version:BACKUP_FORMAT_VERSION,
    kdf:{name:'PBKDF2-HMAC-SHA256',iterations:KDF_ITERATIONS,salt:b64(salt)},
    cipher:{name:'AES-GCM-256',iv:b64(iv)}};
  const k=await key(pw,salt,KDF_ITERATIONS);
  const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv:iv,additionalData:new TextEncoder().encode(canonical(header))},k,new TextEncoder().encode(canonical(body)));
  return {format:BACKUP_FORMAT,format_version:BACKUP_FORMAT_VERSION,created_at:new Date(snap.exportedAt).toISOString(),schema_version:BACKUP_SCHEMA_VERSION,table_counts:counts,header:header,ciphertext:b64(new Uint8Array(ct))};
}
async function readEncrypted(file,pw){
  if(!file||file.format!==BACKUP_FORMAT)throw new Error('الملف مش نسخة احتياطية من التطبيق');
  if(Number(file.format_version)!==BACKUP_FORMAT_VERSION)throw new Error('إصدار صيغة النسخة غير مدعوم: '+file.format_version);
  const h=file.header||{};
  if(!h.kdf||!h.cipher)throw new Error('ترويسة الملف ناقصة');
  const iter=Number(h.kdf.iterations);
  if(!iter||iter<KDF_MIN_ITERATIONS||iter>KDF_MAX_ITERATIONS)throw new Error('معاملات اشتقاق المفتاح غير مقبولة');
  if(!h.kdf.salt||!h.cipher.iv)throw new Error('ترويسة الملف ناقصة');
  if(!file.ciphertext)throw new Error('الملف ما فيهوش بيانات مشفرة');
  let salt,iv,ct;
  try{salt=unb64(h.kdf.salt);iv=unb64(h.cipher.iv);ct=unb64(file.ciphertext);}catch(e){throw new Error('الملف تالف (ترميز غير صالح)');}
  if(salt.length!==16)throw new Error('طول الملح غير صحيح');
  if(iv.length!==12)throw new Error('طول IV غير صحيح');
  const header={format:file.format,format_version:file.format_version,
    kdf:{name:h.kdf.name,iterations:iter,salt:h.kdf.salt},
    cipher:{name:h.cipher.name,iv:h.cipher.iv}};
  const k=await key(pw,salt,iter);
  let buf;
  try{buf=await crypto.subtle.decrypt({name:'AES-GCM',iv:iv,additionalData:new TextEncoder().encode(canonical(header))},k,ct);}
  catch(e){throw new Error('كلمة السر غلط أو الملف تالف');}
  let body;
  try{body=JSON.parse(new TextDecoder().decode(buf));}catch(e){throw new Error('محتوى النسخة غير صالح');}
  const expected=body.payload_sha256;
  const actual=await sha256Hex(canonical({app:body.app,version:body.version,exportedAt:body.exportedAt,schema_version:body.schema_version,counts:body.counts,data:body.data}));
  if(!expected||expected!==actual)throw new Error('فحص سلامة المحتوى فشل: الملف تالف أو ناقص');
  if(!body.data||typeof body.data!=='object')throw new Error('النسخة لا تحتوي بيانات');
  if(Number(body.schema_version)!==BACKUP_SCHEMA_VERSION)throw new Error('إصدار مخطط البيانات غير متوافق: '+body.schema_version);
  return body;
}
async function openBackup(o,pw){
  if(o&&o.format===BACKUP_FORMAT)return readEncrypted(o,pw);
  try{return await decrypt(o,pw);}catch(e){throw new Error('كلمة السر غلط أو الملف تالف');}
}
async function snapshot(){
  const d={};LISTS.forEach(k=>d[k]=S[k]);d.images=await getAll('images');
  return {app:'WARSHTI',version:1,exportedAt:Date.now(),data:d};
}
const b64=u=>{let s='';for(let i=0;i<u.length;i+=0x8000)s+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));return btoa(s);};
const unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function key(pw,salt,iterations){const m=await crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt:salt,iterations:iterations,hash:'SHA-256'},m,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);}
/* format 1 reader: fixed 150000 iterations, no AAD. Kept so old files still open. */
async function decrypt(o,pw){const pt=await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(o.iv)},await key(pw,unb64(o.salt),LEGACY_KDF_ITERATIONS),unb64(o.ct));return JSON.parse(new TextDecoder().decode(pt));}
async function askExportPassword(msg){
  const ans=await new Promise(res=>{
    sheet('<h3>حماية النسخة بكلمة سر</h3>'+(msg?'<p class="err">'+esc(msg)+'</p>':'')+
      '<p class="sub">النسخة بتتشفر بكلمة السر (AES-256). 8 أحرف على الأقل، ونفس الكلمة في الخانتين. لو نسيتها مفيش طريقة لاسترجاع النسخة.</p>'+
      '<label>كلمة السر</label><input id="ask-i" type="password" autocomplete="new-password">'+
      '<label>تأكيد كلمة السر</label><input id="ask-i2" type="password" autocomplete="new-password">'+
      '<label style="display:flex;align-items:center;gap:8px;margin-top:12px"><input id="ask-plain" type="checkbox" style="width:auto;margin:0"> نسخة بدون تشفير (تتفتح من غير كلمة سر)</label>'+
      '<div class="row"><button class="btn" data-act="a-no">إلغاء</button><button class="btn pri" data-act="a-yes">تصدير</button></div>');
    sheetResolve=v=>{const a=$('#ask-i')?$('#ask-i').value:'';const b=$('#ask-i2')?$('#ask-i2').value:'';const p=$('#ask-plain')?!!$('#ask-plain').checked:false;sheetResolve=null;closeSheet();res(v?{pw:a,pw2:b,plain:p}:null);};
  });
  if(!ans)return null;
  if(ans.plain){
    if(ans.pw||ans.pw2)return {err:'لو عايز نسخة بدون تشفير سيب خانات كلمة السر فاضية.'};
    const ok=await confirmSheet('نسخة بدون تشفير','الملف ده مش هيتشفر: أي حد يفتحه هيقدر يقرا كل بيانات مشروعاتك وصورها من غير كلمة سر.','تصدير بدون تشفير',true);
    return ok?{pw:''}:null;
  }
  const bad=pwError(ans.pw,ans.pw2);
  return bad?{err:bad}:{pw:ans.pw};
}
async function doExport(share){
  const snap=await snapshot();
  let pw=await askExportPassword('');
  while(pw&&pw.err)pw=await askExportPassword(pw.err);
  if(!pw)return;
  const out=pw.pw?await buildEncrypted(snap,pw.pw):snap;
  const name='warshti-backup-'+WC.dk(Date.now())+(pw.pw?'-enc':'')+'.json';
  const blob=new Blob([JSON.stringify(out)],{type:'application/json'});
  const file=new File([blob],name,{type:'application/json'});
  if(share&&navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file]});}catch(e){return;}}
  else{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);}
  await putMeta('lastBackup',Date.now());toast('تم تجهيز النسخة');render();
}
async function recordCounts(){const o={};for(const s of COUNT_STORES)o[s]=(await getAll(s)).length;return o;}
async function replaceAll(data,why,noPre){
  if(!noPre){const pre=await snapshot();await putMeta('preChange',{why:why,at:Date.now(),snap:pre,h:await sha256Hex(canonical(pre))});}
  const t=tx(STORES,'readwrite');
  try{
    STORES.forEach(s=>t.objectStore(s).clear());
    LISTS.forEach(s=>(data[s]||[]).forEach(o=>t.objectStore(s).put(o)));
    (data.images||[]).forEach(o=>t.objectStore('images').put(o));
  }catch(e){try{t.abort();}catch(_){}if(!noPre)await putMeta('preChange',null);await loadAll();return false;}
  try{await done(t);}catch(e){if(!noPre)await putMeta('preChange',null);await loadAll();return false;}
  IMG.clear();
  await loadAll();
  if(!noPre&&META.preChange){const c=await recordCounts();META.preChange.base=c;await putMeta('preChange',META.preChange);}
  return true;
}
/* Completeness: magic bytes and a successful atob() accept a file cut short mid-payload.
   Walk the JPEG to its real end: segments, then entropy data up to the EOI marker. */
function jpegComplete(b){
const n=b.length,at=i=>b.charCodeAt(i);
let p=2,sof=false,sos=false;
while(p+1<n){
if(at(p)!==0xFF)return false;
let m=at(p+1);
while(m===0xFF&&p+2<n){p++;m=at(p+1);}
if(m===0xD9)return sof&&sos;
if(m===0x01||(m>=0xD0&&m<=0xD7)){p+=2;continue;}
if(p+4>n)return false;
const len=(at(p+2)<<8)|at(p+3);
if(len<2||p+2+len>n)return false;
if(m>=0xC0&&m<=0xCF&&m!==0xC4&&m!==0xC8&&m!==0xCC)sof=true;
p+=2+len;
if(m!==0xDA)continue;
sos=true;
while(p+1<n&&!(at(p)===0xFF&&at(p+1)!==0x00&&at(p+1)!==0xFF&&!(at(p+1)>=0xD0&&at(p+1)<=0xD7)))p++;
if(p+1>=n)return false;
}
return false;
}
function imagePayloadState(v){
  const pre='data:image/jpeg;base64,';
  if(typeof v!=='string'||!v)return 'missing';
  if(v.slice(0,pre.length)!==pre)return 'corrupt';
  let bin;try{bin=atob(v.slice(pre.length));}catch(e){return 'corrupt';}
  if(bin.length<64)return 'corrupt';
  if(!(bin.charCodeAt(0)===0xFF&&bin.charCodeAt(1)===0xD8&&bin.charCodeAt(2)===0xFF))return 'corrupt';
  if(!jpegComplete(bin))return 'corrupt';
  return '';
}
function badImagePayload(v){return imagePayloadState(v)==='missing';}
async function doImport(file){
  let o;
  try{o=JSON.parse(await file.text());}catch(e){return toast('الملف غير صالح');}
  if(o&&(o.format===BACKUP_FORMAT||o.enc)){
    const pw=await askText('النسخة مشفرة','كلمة السر','فك التشفير','password');
    if(!pw)return;
    try{o=await openBackup(o,pw);}catch(e){return toast(e&&e.message?e.message:'كلمة السر غلط أو الملف تالف');}
  }
  const bad=WC.validate(o);
  if(bad)return toast('مرفوض: '+bad);
  const d=o.data;
  if(d.images!=null&&!Array.isArray(d.images))return toast('مرفوض: قائمة الصور في الملف مش صالحة');
  const il=Array.isArray(d.images)?d.images:[];
  const ilabel=x=>{const p=(d.photos||[]).find(p=>p&&p.imgId===x.id),pr=p?(d.projects||[]).find(y=>y.id===p.projectId):null;const lb=((pr?pr.name+' ':'')+(p?((WC.STAGE[p.stage]||'')+' '+(p.date||'')):'')).trim();return (lb?lb+' ':'')+'['+x.id+']';};
  const corr=il.filter(x=>x&&typeof x.id==='string'&&x.id&&imagePayloadState(x.data)==='corrupt');
  if(corr.length){const cn=corr.slice(0,3).map(ilabel).join('، ')+(corr.length>3?' وغيرها':'');return toast('الاستيراد اتوقف (WARSHTI): '+corr.length+' ملف صورة في النسخة تالف. السجل: '+cn+'. المرفق: ملف الصورة. مفيش أي حاجة اتغيرت.');}
  const badi=il.filter(x=>!x||typeof x.id!=='string'||!x.id||badImagePayload(x.data));
  if(badi.length){const bn=badi.slice(0,3).map(x=>(x&&x.id)?ilabel(x):'صورة').join('، ')+(badi.length>3?' وغيرها':'');return toast('الاستيراد اتوقف (WARSHTI): '+badi.length+' ملف صورة في النسخة من غير بيانات. السجل: '+bn+'. المرفق: ملف الصورة. مفيش أي حاجة اتغيرت.');}
  const iid=new Set((d.images||[]).map(x=>x&&x.id));
  const miss=d.photos.filter(p=>p.imgId&&!iid.has(p.imgId));
  const mn=miss.slice(0,3).map(p=>{const pr=d.projects.find(x=>x.id===p.projectId);return (pr?pr.name:'مشروع')+' '+(WC.STAGE[p.stage]||'')+' '+(p.date||'');}).join('، ')+(miss.length>3?' وغيرها':'');
  if(!await confirmSheet('استبدال البيانات','النسخة فيها '+d.projects.length+' مشروع و'+d.tasks.length+' مهمة و'+d.photos.length+' صورة و'+il.length+' ملف صورة. هيتم استبدال كل بياناتك الحالية (وبيتحفظ نسخة قبل الاستبدال داخل التطبيق).'+(miss.length?' ⚠ '+miss.length+' صورة من '+d.photos.length+' ملفها مش موجود جوه النسخة ('+mn+'): هتتستورد من غير الصورة.':''),'استبدال',true))return;
  if(!await replaceAll(d,'import'))return toast('الاستيراد ماحصلش ومفيش أي حاجة اتغيرت — البيانات القديمة زي ما هي');
  await log('import','data','',null,null,'استيراد نسخة: '+d.projects.length+' مشروع');
  toast('تم الاستيراد'+(miss.length?' — '+miss.length+' صورة من غير ملف':''));V.v='home';render();
}
/* ---------- deletes ---------- */
async function delProject(id){
  const p=by('projects',id);
  const n={z:S.zones.filter(x=>x.projectId===id).length,t:tasksOf(id).length,b:S.purchases.filter(x=>x.projectId===id).length,e:S.expenses.filter(x=>x.projectId===id).length,ph:S.photos.filter(x=>x.projectId===id).length,w:S.wages.filter(x=>x.projectId===id).length};
  if(!await confirmSheet('حذف المشروع','هيتحذف '+p.name+' وكل ما بداخله: '+n.z+' منطقة، '+n.t+' مهمة، '+n.b+' مشترى، '+n.e+' مصروف، '+n.w+' سجل أجر، '+n.ph+' صورة. خد نسخة احتياطية الأول لو محتاج البيانات.','حذف المشروع',true))return;
  for(const l of ['zones','tasks','purchases','expenses','photos','wages'])for(const x of S[l].filter(x=>x.projectId===id))await remove(l,x.id);
  await remove('projects',id);toast('تم الحذف');V.v='projects';render();
}
async function afterDel(){closeSheet();toast('تم الحذف');render();}
async function undoImport(){
  const pre=META.preChange;
  if(!pre||!pre.snap||!pre.snap.data)return toast('مفيش استبدال سابق تتراجع عنه');
  if(pre.snap.app!=='WARSHTI')return toast('النسخة المحفوظة محفوظة من تطبيق تاني ('+pre.snap.app+') — التراجع اتوقف');
  const bad=WC.validate(pre.snap);
  if(bad)return toast('النسخة المحفوظة تالف ('+bad+') — التراجع اتوقف، مفيش أي حاجة اتغيرت');
  const unverified=!pre.h;
  if(!unverified&&(await sha256Hex(canonical(pre.snap)))!==pre.h)return toast('بصمة النسخة المحفوظة مش مطابقة للي اتكتب وقت الحفظ — التراجع اتوقف');
  const d=pre.snap.data,want={};
  for(const s of STORES)want[s]=((d[s])||[]).length;
  const base=pre.base;
  const baseOk=base&&typeof base==='object'&&COUNT_STORES.every(k=>Number.isInteger(base[k])&&base[k]>=0);
  const cur=baseOk?await recordCounts():null;
  const added=baseOk?COUNT_STORES.reduce((n,k)=>n+Math.max(0,(cur[k]||0)-(base[k]||0)),0):null;
  if(!await confirmSheet('التراجع','هيرجع كل شيء لحالته قبل آخر '+(pre.why==='wipe'?'مسح':'استبدال')+' ('+fdt(pre.at)+'). '+(unverified?'النسخة المحفوظة دي ملهاش بصمة تحقق، فمش ممكن أتأكد إنها اتلفت أو اتغيرت. ':'')+(added===null?'مش قادر أتأكد من عدد السجلات اللي اتضافت بعد الاستبدال (النسخة المحفوظة دي قديمة أو الحفظ ما اكتملش)، فمش هتشوف رقم. لو ضفت أي حاجة بعد الاستبدال ممكن تضيع لو كملت.':added?'الاستبدال نفسه هيتشال وترجع بياناتك اللي كانت قبله، وكمان هيتشال '+added+' سجل اتضاف بعد الاستبدال، وأي تعديل عملته عليه هيرجع لحاله القديمة.':'الاستبدال نفسه هيتشال وترجع بياناتك اللي كانت قبله. مفيش سجلات اتضافت بعد الاستبدال، بس أي تعديل عملته عليه هيرجع لحاله القديمة.')+' التراجع نفسه مش بيتراجع.','تراجع',true))return;
  if(!await replaceAll(d,'undo',true))return toast('التراجع ماحصلش ومفيش أي حاجة اتغيرت — النسخة المحفوظة لسه موجودة');
  const got={};for(const s of LISTS)got[s]=(S[s]||[]).length;got.images=(await getAll('images')).length;
  const miss=Object.keys(want).filter(k=>got[k]!==want[k]);
  if(miss.length){await log('undo','data','',null,null,'التراجع لم يكتمل: '+miss.join('، '));return toast('التراجع لم يكتمل ('+miss.join('، ')+') — النسخة المحفوظة لسه موجودة');}
  await putMeta('preChange',null);
  await log('undo','data','',null,null,'تراجع عن آخر '+(pre.why==='wipe'?'مسح':'استبدال'));
  toast('تم التراجع');V.v='backup';render();
}
/* ---------- events ---------- */
function preset(el){const p={};if(el.dataset.id)p.projectId=el.dataset.id;if(el.dataset.zone)p.zoneId=el.dataset.zone;if(el.dataset.task)p.taskId=el.dataset.task;
  if(!p.projectId&&sc())p.projectId=sc();return p;}
document.addEventListener('click',async e=>{
  const el=e.target.closest('[data-act]');if(!el)return;
  const a=el.dataset.act,id=el.dataset.id,v=el.dataset.v;
  if(a==='sheet-bg'){if(e.target===el&&!sheetResolve){FM=null;closeSheet();}return;}
  if(a==='c-yes'||a==='a-yes'){sheetResolve&&sheetResolve(true);return;}
  if(a==='c-no'||a==='a-no'){sheetResolve&&sheetResolve(false);return;}
  e.preventDefault();
  if(a==='tab'||a==='goto'){V.v=v;V.id=null;window.scrollTo(0,0);render();}
  else if(a==='sheet-close'){FM=null;closeSheet();}
  else if(a==='proj-open'){V.v='proj';V.id=id;window.scrollTo(0,0);render();}
  else if(a==='proj-rep'){V.scope=id;V.v='rep';render();}
  else if(a==='add-proj')openForm('projects');
  else if(a==='edit-proj')openForm('projects',by('projects',id));
  else if(a==='del-proj')delProject(id);
  else if(a==='add-zone')openForm('zones',null,{projectId:id});
  else if(a==='zone-open')zoneSheet(id);
  else if(a==='zone-edit')openForm('zones',by('zones',id));
  else if(a==='zone-del'){const z=by('zones',id);if(await confirmSheet('حذف '+WC.ZKIND[z.kind],z.name+': المهام والمشتريات والصور المرتبطة هتفضل محفوظة في المشروع بدون منطقة.','حذف',true)){
    for(const l of ['tasks','purchases','expenses','photos'])for(const x of S[l].filter(x=>x.zoneId===id)){const b=clone(x);x.zoneId='';await put(l,x);await log('update',l,x.id,b,x,'فك الارتباط بمنطقة محذوفة');}
    for(const c of S.zones.filter(x=>x.parentId===id)){const b=clone(c);c.parentId='';await put('zones',c);await log('update','zones',c.id,b,c);}
    await remove('zones',id);afterDel();}}
  else if(a==='add-task')openForm('tasks',null,preset(el));
  else if(a==='task-open')taskSheet(id);
  else if(a==='task-edit')openForm('tasks',by('tasks',id));
  else if(a==='task-st'){const t=by('tasks',id),b=clone(t);t.status=v;t.doneAt=v==='done'?Date.now():null;await put('tasks',t);await log('status','tasks',id,b,t,WC.TASK_ST[b.status]+' ← '+WC.TASK_ST[v]);taskSheet(id);render();}
  else if(a==='task-del'){const t=by('tasks',id);if(await confirmSheet('حذف المهمة',t.name+' (المصروفات والصور المرتبطة هتفضل محفوظة بدون مهمة).','حذف',true)){
    for(const l of ['purchases','expenses','photos','wages'])for(const x of S[l].filter(x=>x.taskId===id)){const b=clone(x);x.taskId='';await put(l,x);await log('update',l,x.id,b,x,'فك الارتباط بمهمة محذوفة');}
    await remove('tasks',id);afterDel();}}
  else if(a==='tf'){V.tf=v;render();}
  else if(a==='bt'){V.bt=v;render();}
  else if(a==='stg'){V.stage=v;render();}
  else if(a==='rk'){V.rk=v;render();}
  else if(a==='add-buy')openForm('purchases',null,preset(el));
  else if(a==='buy-open')buySheet(id);
  else if(a==='buy-edit')openForm('purchases',by('purchases',id));
  else if(a==='buy-del'){if(await confirmSheet('حذف المشترى',by('purchases',id).name,'حذف',true)){await remove('purchases',id);afterDel();}}
  else if(a==='add-exp')openForm('expenses',null,preset(el));
  else if(a==='exp-open')expSheet(id);
  else if(a==='exp-edit')openForm('expenses',by('expenses',id));
  else if(a==='exp-del'){if(await confirmSheet('حذف المصروف',by('expenses',id).desc,'حذف',true)){await remove('expenses',id);afterDel();}}
  else if(a==='add-worker')openForm('workers');
  else if(a==='worker-open')workerSheet(id);
  else if(a==='worker-edit')openForm('workers',by('workers',id));
  else if(a==='worker-del'){const w=by('workers',id);if(S.wages.some(x=>x.workerId===id))return toast('له سجلات أجور، مينفعش يتحذف');
    if(await confirmSheet('حذف العامل',w.name+(S.tasks.some(t=>t.assignee===id)?' (مهامه هتفضل بدون مسؤول).':''),'حذف',true)){
      for(const t of S.tasks.filter(t=>t.assignee===id)){const b=clone(t);t.assignee='';await put('tasks',t);await log('update','tasks',t.id,b,t,'إلغاء إسناد');}
      await remove('workers',id);afterDel();}}
  else if(a==='add-wage')openForm('wages',null,{workerId:id,kind:el.dataset.kind});
  else if(a==='wage-open')wageSheet(id);
  else if(a==='wage-edit')openForm('wages',by('wages',id));
  else if(a==='wage-del'){const x=by('wages',id);if(await confirmSheet('حذف سجل الأجر',egp(x.amount),'حذف',true)){await remove('wages',id);afterDel();}}
  else if(a==='add-photo')openForm('photos',null,preset(el));
  else if(a==='photo-open')photoSheet(id);
  else if(a==='photo-edit')openForm('photos',by('photos',id));
  else if(a==='photo-del'){if(await confirmSheet('حذف الصورة','الصورة هتتحذف من الجهاز.','حذف',true)){await remove('photos',id);afterDel();}}
  else if(a==='f-save')saveForm();
  else if(a==='f-seg'){collect();FM.vals[el.dataset.k]=v;drawForm();}
  else if(a==='rep-share'){const t=WC.reportText(WC.report(V.rk,S,sc(),today()));if(navigator.share){try{await navigator.share({text:t});}catch(x){}}else if(navigator.clipboard){await navigator.clipboard.writeText(t);toast('تم نسخ التقرير');}}
  else if(a==='export')doExport(false);
  else if(a==='share')doExport(true);
  else if(a==='import'){$('#impfile').click();}
  else if(a==='undo-import')undoImport();
  else if(a==='wipe'){
    if(await confirmSheet('مسح كل البيانات','هيتمسح كل شيء من الجهاز (المشروعات والمهام والصور). هتتحفظ نسخة قبل المسح داخل التطبيق. خد نسخة احتياطية الأول لو مش متأكد.','مسح كل شيء',true)){
      const empty={};LISTS.forEach(k=>empty[k]=[]);
      if(!await replaceAll(empty,'wipe'))return toast('المسح ماحصلش ومفيش أي حاجة اتغيرت');
      await putMeta('seeded',0);await seed();await log('wipe','data','',null,null,'مسح كل البيانات');toast('تم المسح');V.v='home';render();
    }
  }
});
document.addEventListener('change',async e=>{
  const t=e.target;
  if(t.id==='scope'){V.scope=t.value;render();}
  else if(t.id==='impfile'){const f=t.files[0];t.value='';if(f)doImport(f);}
  else if(t.id==='f-imgfile'&&FM){const f=t.files[0];if(!f)return;collect();try{FM.imgData=await readFileImg(f);drawForm();}catch(x){toast('تعذر قراءة الصورة');}}
  else if(t.dataset&&t.dataset.dep&&FM){collect();drawForm();}
});
/* ---------- boot ---------- */
window.WARSHTI={get S(){return S;},get META(){return META;},get V(){return V;}};
(async function(){
  db=await open();
  await loadAll();
  if(!META.seeded&&!S.projects.length)await seed();
  if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});
  render();
  if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
  window.__ready=true;
})();
})();
