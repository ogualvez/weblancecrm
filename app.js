const STAGES=[
 {id:'new',name:'Novo Lead',cls:'stage-new'},
 {id:'negotiation',name:'Negociação',cls:'stage-negotiation'},
 {id:'contract',name:'Esperando Assinar Contrato',cls:'stage-contract'},
 {id:'setup',name:'Setup',cls:'stage-setup'},
 {id:'finished',name:'Finalizado',cls:'stage-finished'},
 {id:'denied',name:'Negado',cls:'stage-denied'},
 {id:'followup',name:'Follow Up',cls:'stage-followup'}
];
const PLANS={
 'Weblance Beginner':{project:297,sub:12.90},
 'Weblance Standard':{project:497,sub:67.90},
 'Weblance Platinum':{project:597,sub:79.90},
 'Weblance Black':{project:1497,sub:249.90},
 'Weblance Deluxe':{project:null,sub:null}
};
const KEY='weblance_crm_v2';
const DEFAULT_API_URL='https://script.google.com/macros/s/AKfycbxxKpWaFQXaKX26JQkRJ6YuF_6auGfIkTOjpAE6JAJrxq3TcXqQcVsdEBweE_4vVqPAyw/exec';
const API_KEY='weblance_sheets_url';
let db=JSON.parse(localStorage.getItem(KEY)||'null');
if(!db){const old=JSON.parse(localStorage.getItem('weblance_crm_v1')||'null');db=old||{leads:[],trades:[]};}
db.leads=(db.leads||[]).map(l=>({...l,subStatus:l.subStatus||deriveSubStatus(l)}));
db.trades=db.trades||[];
let lastPersisted={leads:structuredClone(db.leads),trades:structuredClone(db.trades)};
let saveQueue=Promise.resolve();
let isLoadingRemote=false;
let apiReady=false;
let period='30',customRange=null,mobileStage='new',tradePeriod='30',tradeCurrency='BRL';
const $=id=>document.getElementById(id);
function save(){
 localStorage.setItem(KEY,JSON.stringify(db));
 if(isLoadingRemote)return;
 const current={leads:structuredClone(db.leads),trades:structuredClone(db.trades)};
 const previous=lastPersisted;
 const changes=[];
 for(const kind of ['leads','trades']){
  const idMap=new Map(previous[kind].map(x=>[String(x.id),x]));
  const newMap=new Map(current[kind].map(x=>[String(x.id),x]));
  for(const [id,item] of newMap){if(JSON.stringify(idMap.get(id))!==JSON.stringify(item))changes.push({action:kind==='leads'?'upsertLead':'upsertTrade',record:item});}
  for(const [id] of idMap){if(!newMap.has(id))changes.push({action:kind==='leads'?'deleteLead':'deleteTrade',id});}
 }
 lastPersisted=current;
 if(!changes.length)return;
 saveQueue=saveQueue.then(async()=>{
  for(const change of changes)await apiPost(change);
  apiReady=true;setConnection('Conectado ao Google Sheets');
 }).catch(err=>{lastPersisted=previous;apiReady=false;setConnection('Erro ao salvar — tentando novamente');console.error(err);toast('Não foi possível salvar no Google Sheets');});
}
function apiUrl(){return localStorage.getItem(API_KEY)||DEFAULT_API_URL}
function setConnection(label){const b=$('syncBtn');if(b){b.title=label;const span=b.querySelector('span');if(span)span.textContent=label;}}
async function apiPost(payload){const response=await fetch(apiUrl(),{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify(payload)});if(!response.ok)throw new Error('HTTP '+response.status);const data=await response.json();if(!data.ok)throw new Error(data.error||'API error');return data;}
async function loadFromSheets(showToast=false){
 setConnection('Conectando ao Google Sheets…');
 try{
  const response=await fetch(apiUrl()+'?t='+Date.now(),{cache:'no-store'});if(!response.ok)throw new Error('HTTP '+response.status);
  const data=await response.json();if(!data.ok)throw new Error(data.error||'API error');
  if(!Array.isArray(data.leads)||!Array.isArray(data.trades))throw new Error('Backend antigo. Publique a nova versão do Apps Script antes de usar o CRM.');
  if(data.leads.length===0&&data.trades.length===0&&(db.leads.length>0||db.trades.length>0)) {
   setConnection('Importando dados locais para o Sheets…');
   for(const lead of db.leads)await apiPost({action:'upsertLead',record:lead});
   for(const trade of db.trades)await apiPost({action:'upsertTrade',record:trade});
   data.leads=db.leads;data.trades=db.trades;
  }
  isLoadingRemote=true;
  db={leads:data.leads.map(l=>({...l,subStatus:l.subStatus||deriveSubStatus(l)})),trades:data.trades};
  lastPersisted={leads:structuredClone(db.leads),trades:structuredClone(db.trades)};
  localStorage.setItem(KEY,JSON.stringify(db));isLoadingRemote=false;apiReady=true;
  renderDashboard();renderPipeline();renderSignatures();renderTrades();setConnection('Google Sheets conectado');if(showToast)toast('Dados carregados do Google Sheets');return true;
 }catch(err){isLoadingRemote=false;apiReady=false;setConnection('Sem conexão com Google Sheets');console.error(err);if(showToast)toast('Falha ao carregar dados da nuvem');return false;}
}
function uid(){return crypto.randomUUID?crypto.randomUUID():Date.now()+'-'+Math.random();}
function money(v){return new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(Number(v)||0)}
function usd(v){return new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(Number(v)||0)}
function today(){return new Date().toISOString().slice(0,10)}
function daysBetween(a,b){return Math.ceil((new Date(a)-new Date(b))/86400000)}
function esc(s=''){return String(s).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[m]))}
function deriveSubStatus(l){if(l.subscription<=0)return 'ended';if(l.subEnd&&l.subEnd<today())return 'ended';return 'active'}
function toast(msg){const t=$('toast');t.textContent=msg;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2300)}
function stageName(id){return STAGES.find(s=>s.id===id)?.name||id}
function setupAmount(l){return l.payment==='full'?Number(l.projectValue||0):Number(l.projectValue||0)/2}
function openWhatsApp(phone){const p=String(phone||'').replace(/\D/g,'');if(!p)return;window.open(`https://wa.me/${p}`,'_blank','noopener')}

function setPageMeta(name){
 const meta={dashboard:['Dashboard','Visão geral da sua operação.'],pipeline:['Pipeline','Gerencie leads, negociações e projetos.'],signatures:['Assinaturas','Controle da recorrência dos seus clientes.'],trades:['Trading dashboard','Performance, win rate e resultado em USD + BRL.']}[name];
 $('pageTitle').textContent=meta[0];$('pageSubtitle').textContent=meta[1];
}
function go(name){
 document.querySelectorAll('.page').forEach(p=>p.classList.remove('active'));
 $(`page-${name}`).classList.add('active');
 document.querySelectorAll('.nav-item[data-page]').forEach(b=>b.classList.toggle('active',b.dataset.page===name));
 setPageMeta(name);$('sidebar').classList.remove('open');
 if(name==='dashboard')renderDashboard();if(name==='pipeline')renderPipeline();if(name==='signatures')renderSignatures();if(name==='trades')renderTrades();
}

document.querySelectorAll('.nav-item[data-page]').forEach(b=>b.addEventListener('click',()=>go(b.dataset.page)));
document.querySelectorAll('[data-go]').forEach(x=>x.addEventListener('click',()=>go(x.dataset.go)));
$('mobileMenu').onclick=()=>$('sidebar').classList.toggle('open');
$('refreshBtn').onclick=async()=>{await loadFromSheets(true)};
$('newLeadBtn').onclick=()=>openLead();$('pipelineNewBtn').onclick=()=>openLead();$('newTradeBtn').onclick=()=>openTrade();

document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>$(b.dataset.close).classList.remove('open'));
$('themeBtn').onclick=()=>{
 document.body.classList.toggle('light');
 $('themeBtn').querySelector('span').textContent=document.body.classList.contains('light')?'Modo escuro':'Modo claro';
 renderDashboard();renderTrades();
};

$('leadStatus').innerHTML=STAGES.map(s=>`<option value="${s.id}">${s.name}</option>`).join('');
$('pipelineFilter').innerHTML='<option value="all">Todas as etapas</option>'+STAGES.map(s=>`<option value="${s.id}">${s.name}</option>`).join('');
$('leadPlan').onchange=()=>{
 const p=$('leadPlan').value, custom=p==='Weblance Deluxe';
 $('deluxeNote').style.display=custom?'block':'none';
 if(!custom){$('leadProjectValue').value=PLANS[p].project;$('leadSubscription').value=PLANS[p].sub;}
};

function openLead(id=null){
 $('leadForm').reset();$('leadId').value='';$('leadDate').value=today();$('leadStatus').value='new';$('leadPayment').value='setup';$('leadSubStatus').value='active';$('deluxeNote').style.display='none';$('leadModalTitle').textContent=id?'Editar lead':'Novo lead';
 if(id){
  const x=db.leads.find(l=>l.id===id);if(!x)return;
  const vals={leadId:x.id,leadName:x.name,leadCompany:x.company,leadPhone:x.phone,leadEmail:x.email,leadStatus:x.status,leadService:x.service,leadPlan:x.plan,leadProjectValue:x.projectValue,leadPayment:x.payment,leadSubscription:x.subscription,leadSubStatus:x.subStatus||deriveSubStatus(x),leadSubStart:x.subStart,leadSubEnd:x.subEnd,leadFollowup:x.followup,leadDate:x.date,leadNotes:x.notes};
  Object.entries(vals).forEach(([k,v])=>$(k).value=v??'');$('deluxeNote').style.display=x.plan==='Weblance Deluxe'?'block':'none';
 }
 $('leadModal').classList.add('open');
}
$('leadForm').onsubmit=e=>{
 e.preventDefault();
 const id=$('leadId').value;
 const obj={id:id||uid(),name:$('leadName').value.trim(),company:$('leadCompany').value.trim(),phone:$('leadPhone').value.trim(),email:$('leadEmail').value.trim(),status:$('leadStatus').value,service:$('leadService').value.trim(),plan:$('leadPlan').value,projectValue:Number($('leadProjectValue').value)||0,payment:$('leadPayment').value,subscription:Number($('leadSubscription').value)||0,subStatus:$('leadSubStatus').value,subStart:$('leadSubStart').value,subEnd:$('leadSubEnd').value,followup:$('leadFollowup').value,date:$('leadDate').value||today(),notes:$('leadNotes').value.trim()};
 if(obj.subscription<=0)obj.subStatus='ended';
 if(id)db.leads=db.leads.map(x=>x.id===id?obj:x);else db.leads.push(obj);
 save();$('leadModal').classList.remove('open');renderDashboard();renderPipeline();renderSignatures();toast(id?'Lead atualizado':'Lead cadastrado');
};

function deleteLead(id){
 const l=db.leads.find(x=>x.id===id);if(!l)return;
 if(!confirm(`Excluir o cliente "${l.name}"?\n\nEsta ação remove o cadastro do CRM e não pode ser desfeita.`))return;
 db.leads=db.leads.filter(x=>x.id!==id);save();renderDashboard();renderPipeline();renderSignatures();toast('Cliente excluído');
}
function card(l){
 const due=l.followup?daysBetween(l.followup,today()):null;
 const dueText=due===null?'':due<0?`Atrasado ${Math.abs(due)}d`:due===0?'Hoje':`Em ${due}d`;
 const phone=l.phone?`<button class="whatsapp-btn" onclick="event.stopPropagation();openWhatsApp('${esc(l.phone)}')">WhatsApp</button>`:'';
 return `<article class="lead-card" data-id="${l.id}"><div onclick="openLead('${l.id}')"><div class="lead-name">${esc(l.name)}</div><div class="lead-company">${esc(l.company||'Sem empresa')}</div><div class="lead-price">${money(l.projectValue)}</div><div class="lead-meta"><span class="tag">${esc(l.plan)}</span>${l.subscription?`<span class="tag">${money(l.subscription)}/mês</span>`:''}${dueText?`<span class="tag ${due<1?'overdue':'soon'}">${dueText}</span>`:''}</div></div><div class="lead-actions">${phone}<button class="edit-lead-btn" onclick="event.stopPropagation();openLead('${l.id}')">Editar</button><button class="delete-lead-btn" onclick="event.stopPropagation();deleteLead('${l.id}')">Excluir</button></div></article>`;
}
function renderMobileStageTabs(){
 $('mobileStageTabs').innerHTML=STAGES.map(s=>`<button class="${mobileStage===s.id?'active':''}" data-stage="${s.id}">${s.name} <b>${db.leads.filter(l=>l.status===s.id).length}</b></button>`).join('');
 $('mobileStageTabs').querySelectorAll('button').forEach(b=>b.onclick=()=>{mobileStage=b.dataset.stage;renderPipeline()});
}
function renderPipeline(){
 const q=($('leadSearch').value||'').toLowerCase(),filter=$('pipelineFilter').value;
 renderMobileStageTabs();
 const root=$('kanban');root.innerHTML='';
 STAGES.forEach(s=>{
  const arr=db.leads.filter(l=>l.status===s.id&&(filter==='all'||filter===s.id)&&(!q||[l.name,l.company,l.phone,l.service,l.plan].join(' ').toLowerCase().includes(q)));
  const visible=window.innerWidth<=760?(mobileStage===s.id):true;
  root.insertAdjacentHTML('beforeend',`<div class="kanban-col ${s.cls} ${visible?'mobile-visible':''}" data-stage="${s.id}"><div class="kanban-head"><strong>${s.name}</strong><span class="count">${arr.length}</span></div><div class="cards">${arr.length?arr.map(card).join(''):'<div class="empty-stage">Nenhum lead aqui</div>'}</div></div>`);
 });
 root.querySelectorAll('.cards').forEach(zone=>{zone.ondragover=e=>e.preventDefault();zone.ondrop=e=>{const id=e.dataTransfer.getData('id'),stage=zone.closest('.kanban-col').dataset.stage,l=db.leads.find(x=>x.id===id);if(l){l.status=stage;save();renderPipeline();renderDashboard();toast(`Movido para ${stageName(stage)}`)}}});
 root.querySelectorAll('.lead-card').forEach(c=>{c.draggable=true;c.ondragstart=e=>e.dataTransfer.setData('id',c.dataset.id)});
}
$('leadSearch').oninput=renderPipeline;$('pipelineFilter').onchange=()=>{if($('pipelineFilter').value!=='all')mobileStage=$('pipelineFilter').value;renderPipeline()};

function getRange(){if(customRange)return customRange;if(period==='all')return[null,null];const end=new Date(),start=new Date();start.setDate(end.getDate()-Number(period)+1);return[start.toISOString().slice(0,10),end.toISOString().slice(0,10)]}
function inRange(date,range=getRange()){if(!date)return false;const[a,b]=range;if(a&&date<a)return false;if(b&&date>b)return false;return true}
document.querySelectorAll('#periodTabs button').forEach(b=>b.onclick=()=>{document.querySelectorAll('#periodTabs button').forEach(x=>x.classList.remove('active'));b.classList.add('active');period=b.dataset.period;customRange=null;renderDashboard()});
$('applyDate').onclick=()=>{customRange=[$('dateFrom').value||null,$('dateTo').value||null];document.querySelectorAll('#periodTabs button').forEach(x=>x.classList.remove('active'));renderDashboard()};
function countBy(arr,key){const o={};arr.forEach(x=>{const v=x[key]||'Não informado';o[v]=(o[v]||0)+1});return o}
function renderBars(id,obj){const el=$(id),vals=Object.entries(obj).sort((a,b)=>Math.abs(b[1])-Math.abs(a[1]));if(!vals.length){el.innerHTML='<div class="compact-item"><small>Nenhum dado no período.</small></div>';return}const max=Math.max(...vals.map(x=>Math.abs(x[1])),1);el.innerHTML=vals.map(([k,v])=>`<div class="bar-row"><span class="bar-label">${esc(k)}</span><div class="bar-track"><div class="bar-fill" style="width:${Math.min(100,Math.abs(v)/max*100)}%"></div></div><span class="bar-value ${v<0?'overdue':'profit'}">${v<0?'−':''}${id==='assetChart'?(tradeCurrency==='USD'?usd(Math.abs(v)):money(Math.abs(v))):v}</span></div>`).join('')}
function renderFollowups(){const arr=db.leads.filter(l=>l.followup&&l.status!=='finished'&&l.status!=='denied').sort((a,b)=>a.followup.localeCompare(b.followup)).slice(0,6);$('followupList').innerHTML=arr.length?arr.map(l=>{const d=daysBetween(l.followup,today());return `<div class="compact-item"><div><b>${esc(l.name)}</b><br><small>${esc(l.company||'')}</small></div><small class="${d<=0?'overdue':'soon'}">${d<0?`atrasado ${Math.abs(d)}d`:d===0?'hoje':`em ${d}d`}</small></div>`}).join(''):'<div class="compact-item"><small>Nenhum follow-up pendente.</small></div>'}
function renderDashboard(){
 const leads=db.leads.filter(l=>inRange(l.date)),finished=leads.filter(l=>l.status==='finished'),active=leads.filter(l=>!['finished','denied'].includes(l.status));
 const revenue=finished.reduce((s,l)=>s+Number(l.projectValue||0),0),setup=finished.reduce((s,l)=>s+setupAmount(l),0),subs=finished.filter(l=>l.subscription>0&&l.subStatus==='active'&&(!l.subEnd||l.subEnd>=today())),mrr=subs.reduce((s,l)=>s+Number(l.subscription||0),0),potential=active.filter(l=>['negotiation','contract'].includes(l.status)).reduce((s,l)=>s+Number(l.projectValue||0),0),decided=leads.filter(l=>['finished','denied'].includes(l.status)),win=decided.length?Math.round(finished.length/decided.length*100):0;
 $('kpiRevenue').textContent=money(revenue);$('kpiSetup').textContent=money(setup);$('kpiSubs').textContent=money(mrr)+'/mês';$('kpiSubCount').textContent=`${subs.length} clientes ativos`;$('kpiPotential').textContent=money(potential);$('kpiSales').textContent=finished.length;$('kpiLeads').textContent=active.length;$('kpiFollowups').textContent=db.leads.filter(l=>l.followup&&!["finished","denied"].includes(l.status)).length;$('kpiWinrate').textContent=win+'%';
 renderBars('planChart',countBy(finished,'plan'));renderBars('serviceChart',countBy(finished,'service'));renderFollowups();drawRevenueChart();
}
function drawRevenueChart(){const c=$('revenueChart'),ctx=c.getContext('2d'),dpr=devicePixelRatio||1,w=c.clientWidth||500,h=c.clientHeight||235;c.width=w*dpr;c.height=h*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);const [start,end]=getRange(),days=start&&end?Math.max(1,Math.round((new Date(end)-new Date(start))/86400000)+1):30,n=Math.min(12,days),labels=[],values=[];for(let i=n-1;i>=0;i--){const d=new Date();d.setDate(d.getDate()-Math.round(i*(days-1)/(n-1||1)));const ds=d.toISOString().slice(0,10);labels.push(d.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'}));values.push(db.leads.filter(l=>l.status==='finished'&&l.date===ds).reduce((s,l)=>s+Number(l.projectValue||0),0))}drawLine(c,labels,values,v=>money(v));}
function drawLine(c,labels,values){const ctx=c.getContext('2d'),dpr=devicePixelRatio||1,w=c.clientWidth||500,h=c.clientHeight||235;ctx.setTransform(dpr,0,0,dpr,0,0);const styles=getComputedStyle(document.body),border=styles.getPropertyValue('--border'),muted=styles.getPropertyValue('--muted'),accent=styles.getPropertyValue('--accent');ctx.clearRect(0,0,w,h);if(!Array.isArray(values)||values.length===0){ctx.fillStyle=muted;ctx.font='12px Inter';ctx.textAlign='center';ctx.fillText('Nenhuma operação no período.',w/2,h/2);ctx.textAlign='start';return}const pad=28,max=Math.max(...values,1),plotH=h-55,plotW=w-pad-12;ctx.strokeStyle=border;ctx.lineWidth=1;for(let i=0;i<4;i++){const y=15+plotH*i/3;ctx.beginPath();ctx.moveTo(pad,y);ctx.lineTo(w-12,y);ctx.stroke()}const pts=values.map((v,i)=>({x:pad+plotW*i/(values.length-1||1),y:15+plotH-(plotH*v/max)}));ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.lineTo(pts[pts.length-1].x,15+plotH);ctx.lineTo(pts[0].x,15+plotH);ctx.closePath();ctx.fillStyle=accent+'22';ctx.fill();ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.strokeStyle=accent;ctx.lineWidth=2.5;ctx.stroke();pts.forEach(p=>{ctx.beginPath();ctx.arc(p.x,p.y,3,0,Math.PI*2);ctx.fillStyle=accent;ctx.fill()});ctx.fillStyle=muted;ctx.font='10px Inter';labels.forEach((l,i)=>ctx.fillText(l,pts[i].x-12,h-5))}

function renderSignatures(){
 const arr=db.leads.filter(l=>Number(l.subscription||0)>0),active=arr.filter(l=>l.subStatus==='active'&&(!l.subEnd||l.subEnd>=today())),mrr=active.reduce((s,l)=>s+Number(l.subscription||0),0);$('mrr').textContent=money(mrr);$('activeSubCount').textContent=active.length;
 const dates=active.filter(l=>l.subEnd).sort((a,b)=>a.subEnd.localeCompare(b.subEnd));$('nextExpiry').textContent=dates[0]?`${dates[0].subEnd.split('-').reverse().join('/')} (${Math.max(0,daysBetween(dates[0].subEnd,today()))}d)`:'—';
 const filter=$('signatureFilter').value;const rows=arr.filter(l=>{const d=l.subEnd?daysBetween(l.subEnd,today()):999;if(filter==='active')return l.subStatus==='active'&&d>=0;if(filter==='paused')return l.subStatus==='paused';if(filter==='ending')return l.subStatus==='active'&&d>=0&&d<=30;if(filter==='expired')return l.subStatus==='ended'||d<0;return true});
 $('signatureTable').innerHTML=rows.length?rows.map(l=>{const d=l.subEnd?daysBetween(l.subEnd,today()):null;let st=l.subStatus||deriveSubStatus(l);if(st==='active'&&d!==null&&d<0)st='ended';const label=st==='active'?'Ativa':st==='paused'?'Pausada':'Encerrada';const cls=st==='active'?(d!==null&&d<=30?'ending':'active'):(st==='paused'?'paused':'expired');return `<tr><td><b>${esc(l.name)}</b><br><small>${esc(l.company||'')}</small></td><td>${esc(l.plan)}</td><td>${money(l.subscription)}</td><td>${l.subStart||'—'}</td><td>${l.subEnd||'Sem data'}</td><td><span class="status-pill ${cls}-pill">${label}${st==='active'&&d!==null&&d<=30?` · ${d}d`:''}</span></td><td><button class="text-btn" onclick="openLead('${l.id}')">Editar</button><button class="text-btn delete-text" onclick="deleteLead('${l.id}')">Excluir</button></td></tr>`}).join(''):'<tr><td colspan="7">Nenhuma assinatura encontrada.</td></tr>';
}
$('signatureFilter').onchange=renderSignatures;

function getTradeRange(){if(tradePeriod==='all')return[null,null];const end=new Date(),start=new Date();start.setDate(end.getDate()-Number(tradePeriod)+1);return[start.toISOString().slice(0,10),end.toISOString().slice(0,10)]}
function tradesInPeriod(){const r=getTradeRange();return db.trades.filter(t=>inRange(t.date,r)).sort((a,b)=>a.date.localeCompare(b.date))}
function tradeMetrics(arr,currency){const vals=arr.map(t=>Number(currency==='USD'?t.usd:t.brl)||0),wins=vals.filter(v=>v>0),losses=vals.filter(v=>v<0),grossWin=wins.reduce((s,v)=>s+v,0),grossLoss=Math.abs(losses.reduce((s,v)=>s+v,0)),net=grossWin-grossLoss,winrate=vals.length?wins.length/vals.length*100:0,eff=(grossWin+grossLoss)?grossWin/(grossWin+grossLoss)*100:0,pf=grossLoss?grossWin/grossLoss:0,avgWin=wins.length?grossWin/wins.length:0,avgLoss=losses.length?-grossLoss/losses.length:0,worst=losses.length?Math.min(...losses):0;return{vals,wins,losses,grossWin,grossLoss,net,winrate,eff,pf,avgWin,avgLoss,worst}}
function renderTrades(){
 const arr=tradesInPeriod(),m=tradeMetrics(arr,tradeCurrency),mb=tradeMetrics(arr,'BRL'),mu=tradeMetrics(arr,'USD'),fmt=tradeCurrency==='BRL'?money:usd;
 $('tradeNet').textContent=fmt(m.net);$('tradeNetUsd').textContent=tradeCurrency==='BRL'?usd(mu.net):money(mb.net);$('tradeWinrate').textContent=m.winrate.toFixed(1)+'%';$('tradeWinsLosses').textContent=`${m.wins.length} wins · ${m.losses.length} losses`;$('tradeEfficiency').textContent=m.eff.toFixed(1)+'%';$('tradeProfitFactor').textContent=m.pf===Infinity?'∞':m.pf.toFixed(2);$('tradeCount').textContent=arr.length;$('tradeAvgWin').textContent=fmt(m.avgWin);$('tradeAvgLoss').textContent=fmt(-m.avgLoss);$('tradeWorst').textContent=fmt(m.worst);
 renderBars('assetChart',Object.fromEntries(Object.entries(arr.reduce((o,t)=>{const k=t.asset||'Sem ativo';o[k]=(o[k]||0)+(tradeCurrency==='USD'?Number(t.usd||0):Number(t.brl||0));return o},{})).sort((a,b)=>Math.abs(b[1])-Math.abs(a[1]))));drawTradeChart(arr,tradeCurrency);renderTradeTable(arr);
}
function drawTradeChart(arr,currency){const vals=arr.map(t=>currency==='USD'?Number(t.usd||0):Number(t.brl||0)),cum=[];vals.reduce((s,v)=>{const n=s+v;cum.push(n);return n},0);const labels=arr.map(t=>t.date.slice(5).replace('-','/'));drawLine($('tradeChart'),labels,cum)}
function renderTradeTable(arr){const rows=arr.slice().reverse();$('tradeTable').innerHTML=rows.length?rows.map(x=>`<tr><td>${x.date}</td><td><b>${esc(x.asset)}</b></td><td class="${x.usd>=0?'profit':'overdue'}">${usd(x.usd)}</td><td class="${x.brl>=0?'profit':'overdue'}">${money(x.brl)}</td><td>${esc(x.strategy||'—')}</td><td><button class="text-btn" onclick="openTrade('${x.id}')">Editar</button><button class="text-btn delete-text" onclick="deleteTrade('${x.id}')">Excluir</button></td></tr>`).join(''):'<tr><td colspan="6">Nenhuma operação no período.</td></tr>'}

document.querySelectorAll('#tradePeriodTabs button').forEach(b=>b.onclick=()=>{document.querySelectorAll('#tradePeriodTabs button').forEach(x=>x.classList.remove('active'));b.classList.add('active');tradePeriod=b.dataset.tradePeriod;renderTrades()});
document.querySelectorAll('#currencySwitch button').forEach(b=>b.onclick=()=>{document.querySelectorAll('#currencySwitch button').forEach(x=>x.classList.remove('active'));b.classList.add('active');tradeCurrency=b.dataset.currency;renderTrades()});
function openTrade(id=null){$('tradeForm').reset();$('tradeId').value='';$('tradeDate').value=today();$('tradeModalTitle').textContent=id?'Editar trade':'Novo trade';if(id){const t=db.trades.find(x=>x.id===id);if(!t)return;const vals={tradeId:t.id,tradeDate:t.date,tradeAsset:t.asset,tradeUsd:t.usd,tradeBrl:t.brl,tradeStrategy:t.strategy,tradeNote:t.note};Object.entries(vals).forEach(([k,v])=>$(k).value=v??'')}$('tradeModal').classList.add('open')}
$('tradeForm').onsubmit=e=>{e.preventDefault();const id=$('tradeId').value,obj={id:id||uid(),date:$('tradeDate').value,asset:$('tradeAsset').value.trim(),usd:Number($('tradeUsd').value)||0,brl:Number($('tradeBrl').value)||0,strategy:$('tradeStrategy').value.trim(),note:$('tradeNote').value.trim()};if(!obj.usd&&!obj.brl){toast('Informe um resultado em USD ou BRL');return}if(id)db.trades=db.trades.map(x=>x.id===id?obj:x);else db.trades.push(obj);save();$('tradeModal').classList.remove('open');renderTrades();toast(id?'Trade atualizado':'Trade registrado')};
function deleteTrade(id){const t=db.trades.find(x=>x.id===id);if(!t)return;if(!confirm(`Excluir a operação ${t.asset} de ${t.date}?\n\nEsta ação não pode ser desfeita.`))return;db.trades=db.trades.filter(x=>x.id!==id);save();renderTrades();toast('Operação excluída')}

async function syncToSheets(){await loadFromSheets(true)}
$('syncBtn').onclick=syncToSheets;
window.configureSheets=url=>{localStorage.setItem(API_KEY,url);toast('URL do Google Sheets salva');loadFromSheets(true)};

window.addEventListener('resize',()=>{if($('page-dashboard').classList.contains('active'))drawRevenueChart();if($('page-trades').classList.contains('active'))renderTrades();renderPipeline()});
localStorage.setItem(KEY,JSON.stringify(db));renderDashboard();renderPipeline();renderSignatures();renderTrades();loadFromSheets(false);
