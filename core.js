/* WARSHTI core: pure project-management logic. Money = integer piasters (1 EGP = 100). */
(function(root){
const WC={};
WC.PROJ_ST={'':'غير محدد',planned:'مخطط',active:'جاري',paused:'متوقف',done:'مكتمل'};
WC.TASK_ST={todo:'لم تبدأ',doing:'جاري التنفيذ',paused:'متوقفة',done:'مكتملة'};
WC.PRIO={high:'عالية',mid:'متوسطة',low:'منخفضة'};
WC.ZKIND={area:'منطقة',floor:'طابق',room:'غرفة',section:'قسم',phase:'مرحلة تنفيذ'};
WC.STAGE={before:'قبل التنفيذ',during:'أثناء التنفيذ',after:'بعد التنفيذ'};
WC.RECV={no:'لم يُستلم',part:'استلام جزئي',yes:'تم الاستلام'};
WC.AR='٠١٢٣٤٥٦٧٨٩';
const norm=s=>String(s==null?'':s).replace(/[٠-٩]/g,d=>WC.AR.indexOf(d)).replace(/[٫]/g,'.').replace(/[,،\s]/g,'');
WC.parseMoney=function(s){
  s=norm(s);
  if(!/^\d{1,11}(\.\d{1,2})?$/.test(s))return null;
  const p=s.split('.');
  return parseInt(p[0],10)*100+parseInt(((p[1]||'')+'00').slice(0,2),10);
};
WC.parseNum=function(s){
  s=norm(s);
  if(!/^\d{1,9}(\.\d{1,4})?$/.test(s))return null;
  return parseFloat(s);
};
WC.fmt=function(p){
  const neg=p<0,a=Math.abs(p),w=Math.trunc(a/100),c=a%100;
  let t=String(w).replace(/\B(?=(\d{3})+(?!\d))/g,',');
  if(c)t+='.'+String(c).padStart(2,'0');
  return (neg?'-':'')+t;
};
WC.pad=n=>String(n).padStart(2,'0');
WC.dk=function(ts){const d=new Date(ts);return d.getFullYear()+'-'+WC.pad(d.getMonth()+1)+'-'+WC.pad(d.getDate());};
WC.isOverdue=(t,today)=>t.status!=='done'&&!!t.due&&t.due<today;
WC.purchaseTotal=p=>Math.round((p.qty||0)*(p.price||0));
const by=(arr,id)=>arr.find(x=>x.id===id);
/* zone of any cost item: explicit zone, else the zone of its task */
WC.zoneOf=function(S,it){
  if(it.zoneId)return it.zoneId;
  const t=it.taskId&&by(S.tasks,it.taskId);
  return t?t.zoneId||'':'';
};
WC.descendants=function(S,zid){
  const out=[zid];let grow=true;
  while(grow){grow=false;S.zones.forEach(z=>{if(z.parentId&&out.includes(z.parentId)&&!out.includes(z.id)){out.push(z.id);grow=true;}});}
  return out;
};
/* recorded outlay: purchases + misc expenses + wages actually paid.
   opts: {zoneIds:[...]} or {taskId} */
WC.costs=function(S,pid,opts){
  opts=opts||{};
  const ok=it=>{
    if(pid!=null&&it.projectId!==pid)return false;
    if(opts.taskId&&it.taskId!==opts.taskId)return false;
    if(opts.zoneIds&&!opts.zoneIds.includes(WC.zoneOf(S,it)))return false;
    return true;
  };
  const o={purchases:0,expenses:0,wages:0};
  S.purchases.forEach(p=>{if(ok(p))o.purchases+=WC.purchaseTotal(p);});
  S.expenses.forEach(e=>{if(ok(e))o.expenses+=e.amount;});
  S.wages.forEach(w=>{if(w.kind==='paid'&&ok(w))o.wages+=w.amount;});
  o.actual=o.purchases+o.expenses+o.wages;
  return o;
};
WC.wagesDue=function(S,pid){
  let due=0,paid=0;
  S.wages.forEach(w=>{if(pid!=null&&w.projectId!==pid)return;if(w.kind==='due')due+=w.amount;else paid+=w.amount;});
  return {due,paid,rem:due-paid};
};
WC.workerBal=function(S,wid,pid){
  let due=0,paid=0;
  S.wages.forEach(w=>{if(w.workerId!==wid||(pid!=null&&w.projectId!==pid))return;if(w.kind==='due')due+=w.amount;else paid+=w.amount;});
  return {due,paid,rem:due-paid};
};
WC.progress=function(tasks){
  const n=tasks.length,d=tasks.filter(t=>t.status==='done').length;
  return {total:n,done:d,pct:n?Math.round(d*100/n):null};
};
WC.dashboard=function(S,pid,today){
  const P=S.projects.filter(p=>pid==null||p.id===pid),T=S.tasks.filter(t=>pid==null||t.projectId===pid);
  return {
    projects:P.length,
    active:P.filter(p=>p.status==='active').length,
    paused:P.filter(p=>p.status==='paused').length,
    overdue:T.filter(t=>WC.isOverdue(t,today)).length,
    done:T.filter(t=>t.status==='done').length,
    tasks:T.length,
    budgets:P.reduce((s,p)=>s+(p.budget||0),0),
    spent:WC.costs(S,pid).actual
  };
};
WC.daysBetween=(a,b)=>Math.round((new Date(b+'T00:00:00')-new Date(a+'T00:00:00'))/86400000);
/* structured reports: {title, sections:[{h, rows:[{l,v,c}]}]} (c = optional css class) */
WC.report=function(kind,S,pid,today){
  const F=n=>WC.fmt(n)+' ج.م';
  const P=S.projects.filter(p=>pid==null||p.id===pid);
  const R={title:'',sections:[]};
  if(kind==='progress'){
    R.title='تقرير تقدم المشروعات';
    P.forEach(p=>{
      const T=S.tasks.filter(t=>t.projectId===p.id),pr=WC.progress(T);
      const rows=[{l:'الحالة',v:WC.PROJ_ST[p.status||'']},{l:'عدد المهام',v:String(pr.total)},
        {l:'مكتملة',v:String(pr.done)},{l:'جاري التنفيذ',v:String(T.filter(t=>t.status==='doing').length)},
        {l:'متوقفة',v:String(T.filter(t=>t.status==='paused').length)},{l:'لم تبدأ',v:String(T.filter(t=>t.status==='todo').length)},
        {l:'متأخرة',v:String(T.filter(t=>WC.isOverdue(t,today)).length),c:T.some(t=>WC.isOverdue(t,today))?'neg':''},
        {l:'نسبة المهام المكتملة',v:pr.pct==null?'لا توجد مهام':pr.pct+'%'}];
      if(p.start)rows.push({l:'تاريخ البداية',v:p.start});
      if(p.due){rows.push({l:'التسليم المستهدف',v:p.due});
        if(p.status!=='done'){const d=WC.daysBetween(today,p.due);rows.push({l:d>=0?'المتبقي للتسليم':'تأخر عن التسليم',v:Math.abs(d)+' يوم',c:d<0?'neg':''});}}
      R.sections.push({h:p.name,rows});
    });
  }else if(kind==='zones'){
    R.title='تقرير المناطق والغرف';
    P.forEach(p=>{
      const Z=S.zones.filter(z=>z.projectId===p.id),rows=[];
      Z.forEach(z=>{
        const ids=WC.descendants(S,z.id),T=S.tasks.filter(t=>ids.includes(t.zoneId)),pr=WC.progress(T),c=WC.costs(S,p.id,{zoneIds:ids});
        rows.push({l:WC.ZKIND[z.kind]+': '+z.name,v:(pr.total?pr.done+'/'+pr.total+' مهام':'بدون مهام')+' · '+F(c.actual)});
      });
      const loose=S.tasks.filter(t=>t.projectId===p.id&&!t.zoneId);
      if(loose.length)rows.push({l:'مهام بدون منطقة',v:loose.length+' مهمة'});
      R.sections.push({h:p.name,rows:rows.length?rows:[{l:'لا توجد مناطق',v:''}]});
    });
  }else if(kind==='late'){
    R.title='تقرير المهام المتأخرة';
    const L=S.tasks.filter(t=>(pid==null||t.projectId===pid)&&WC.isOverdue(t,today)).sort((a,b)=>a.due<b.due?-1:1);
    const rows=L.map(t=>{const w=t.assignee&&by(S.workers,t.assignee),z=t.zoneId&&by(S.zones,t.zoneId),p=by(S.projects,t.projectId);
      return {l:t.name,v:(p?p.name:'')+(z?' · '+z.name:'')+(w?' · '+w.name:'')+' · تأخر '+WC.daysBetween(t.due,today)+' يوم (التسليم '+t.due+')',c:'neg'};});
    R.sections.push({h:'عدد المهام المتأخرة: '+L.length,rows:rows.length?rows:[{l:'لا توجد مهام متأخرة',v:''}]});
  }else if(kind==='purchases'){
    R.title='تقرير المشتريات';
    P.forEach(p=>{
      const B=S.purchases.filter(x=>x.projectId===p.id),tot=B.reduce((s,x)=>s+WC.purchaseTotal(x),0);
      const rows=[{l:'إجمالي المشتريات',v:F(tot),c:'pos'},{l:'تم الاستلام',v:String(B.filter(x=>x.received==='yes').length)},
        {l:'استلام جزئي',v:String(B.filter(x=>x.received==='part').length)},{l:'لم يُستلم',v:String(B.filter(x=>x.received==='no').length)}];
      const sup={};B.forEach(x=>{const k=x.supplier||'بدون مورد';sup[k]=(sup[k]||0)+WC.purchaseTotal(x);});
      Object.keys(sup).sort((a,b)=>sup[b]-sup[a]).forEach(k=>rows.push({l:'مورد: '+k,v:F(sup[k])}));
      B.slice().sort((a,b)=>(a.date||'')<(b.date||'')?1:-1).forEach(x=>rows.push({l:x.name+' ('+x.qty+' '+(x.unit||'')+')',v:F(WC.purchaseTotal(x))+' · '+WC.RECV[x.received||'no']}));
      R.sections.push({h:p.name,rows});
    });
  }else if(kind==='labor'){
    R.title='تقرير العمالة';
    const W=S.workers.map(w=>{const b=WC.workerBal(S,w.id,pid);return {w,b,n:S.tasks.filter(t=>t.assignee===w.id&&(pid==null||t.projectId===pid)).length,
      nd:S.tasks.filter(t=>t.assignee===w.id&&t.status==='done'&&(pid==null||t.projectId===pid)).length};});
    const tot=WC.wagesDue(S,pid);
    R.sections.push({h:'الإجمالي',rows:[{l:'إجمالي المستحق',v:F(tot.due)},{l:'المدفوع',v:F(tot.paid),c:'pos'},{l:'المتبقي',v:F(tot.rem),c:tot.rem>0?'amb':''}]});
    W.forEach(x=>R.sections.push({h:x.w.name+(x.w.specialty?' · '+x.w.specialty:''),rows:[
      {l:'المهام المسندة',v:x.n+' (مكتمل '+x.nd+')'},{l:'المستحق',v:F(x.b.due)},{l:'المدفوع',v:F(x.b.paid)},{l:'المتبقي',v:F(x.b.rem),c:x.b.rem>0?'amb':''}]}));
  }else if(kind==='budget'){
    R.title='تقرير الميزانية والتكاليف';
    P.forEach(p=>{
      const c=WC.costs(S,p.id),est=S.tasks.filter(t=>t.projectId===p.id).reduce((s,t)=>s+(t.est||0),0),wd=WC.wagesDue(S,p.id);
      const rows=[{l:'الميزانية',v:p.budget!=null?F(p.budget):'غير محددة'},{l:'التكلفة التقديرية للمهام',v:F(est)},
        {l:'مشتريات',v:F(c.purchases)},{l:'أجور مدفوعة',v:F(c.wages)},{l:'مصروفات أخرى',v:F(c.expenses)},
        {l:'التكلفة الفعلية',v:F(c.actual),c:'pos'},{l:'أجور مستحقة لم تُدفع',v:F(wd.rem),c:wd.rem>0?'amb':''}];
      if(p.budget!=null)rows.push({l:'المتبقي من الميزانية',v:F(p.budget-c.actual),c:p.budget-c.actual<0?'neg':'pos'});
      if(est>0)rows.push({l:'الفعلي مقابل التقديري',v:F(c.actual-est)+(c.actual>est?' (أعلى)':' (أقل)'),c:c.actual>est?'neg':'pos'});
      R.sections.push({h:p.name,rows});
    });
  }
  if(!R.sections.length)R.sections.push({h:'',rows:[{l:'لا توجد بيانات',v:''}]});
  return R;
};
WC.reportText=R=>R.title+'\n'+R.sections.map(s=>(s.h?'\n'+s.h+'\n':'\n')+s.rows.map(r=>'- '+r.l+(r.v?': '+r.v:'')).join('\n')).join('\n');
/* backup validation; returns error string or null */
WC.LISTS=['projects','zones','tasks','workers','wages','purchases','expenses','photos','audit'];
WC.validate=function(d){
  if(!d||d.app!=='WARSHTI'||!d.data)return 'ملف غير صالح';
  const x=d.data;
  for(const k of WC.LISTS)if(!Array.isArray(x[k]))return 'ملف ناقص: '+k;
  const ids=k=>new Set(x[k].map(o=>o.id));
  const pj=ids('projects'),zn=ids('zones'),wk=ids('workers'),tk=ids('tasks');
  for(const k of WC.LISTS)if(x[k].some(o=>!o||typeof o.id!=='string'))return 'سجل بدون معرف: '+k;
  const money=n=>Number.isInteger(n)&&n>=0;
  if(x.projects.some(p=>!p.name||(p.budget!=null&&!money(p.budget))))return 'مشروع غير صالح';
  if(x.zones.some(z=>!pj.has(z.projectId)||!WC.ZKIND[z.kind]||!z.name))return 'منطقة غير صالحة';
  if(x.tasks.some(t=>!pj.has(t.projectId)||!WC.TASK_ST[t.status]||!t.name||(t.zoneId&&!zn.has(t.zoneId))||(t.assignee&&!wk.has(t.assignee))||(t.est!=null&&!money(t.est))))return 'مهمة غير صالحة';
  if(x.workers.some(w=>!w.name))return 'عامل غير صالح';
  if(x.wages.some(w=>!wk.has(w.workerId)||!Number.isInteger(w.amount)||w.amount<=0||(w.kind!=='due'&&w.kind!=='paid')||(w.projectId&&!pj.has(w.projectId))||(w.taskId&&!tk.has(w.taskId))))return 'أجر غير صالح';
  if(x.purchases.some(p=>!pj.has(p.projectId)||!p.name||!(p.qty>0)||!money(p.price)||(p.zoneId&&!zn.has(p.zoneId))||(p.taskId&&!tk.has(p.taskId))))return 'مشترى غير صالح';
  if(x.expenses.some(e=>!pj.has(e.projectId)||!Number.isInteger(e.amount)||e.amount<=0||(e.zoneId&&!zn.has(e.zoneId))||(e.taskId&&!tk.has(e.taskId))))return 'مصروف غير صالح';
  if(x.photos.some(p=>!pj.has(p.projectId)||!WC.STAGE[p.stage]))return 'صورة غير صالحة';
  return null;
};
root.WC=WC;
})(typeof window!=='undefined'?window:globalThis);
if(typeof module!=='undefined')module.exports=WC;
