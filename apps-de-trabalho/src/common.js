/* utilidades comuns */
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>{if(typeof v==='number')return v;let s=String(v??'').trim().replace(/\s/g,'').replace(/^R\$/i,'').replace('%','');if(!s)return NaN;if(s.includes(','))s=s.replace(/\./g,'').replace(',','.');const n=parseFloat(s);return isFinite(n)?n:NaN};
const r2=n=>Math.round(n*100)/100;
const brl=n=>isFinite(n)?n.toLocaleString('pt-BR',{style:'currency',currency:'BRL'}):'—';
const pct=(n,d=1)=>isFinite(n)?(n*100).toLocaleString('pt-BR',{maximumFractionDigits:d})+'%':'—';
const pad=n=>String(n).padStart(2,'0');
const ymd=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const hoje=()=>ymd(new Date());
const parseYmd=s=>{const [y,m,d]=String(s).split('-').map(Number);return new Date(y,(m||1)-1,d||1)};
const addDias=(s,n)=>{const d=parseYmd(s);d.setDate(d.getDate()+n);return ymd(d)};
const diasEntre=(a,b)=>Math.round((parseYmd(b)-parseYmd(a))/864e5);
const SEM=['dom','seg','ter','qua','qui','sex','sáb'];
const SEML=['domingo','segunda','terça','quarta','quinta','sexta','sábado'];
const fmtData=s=>{if(!s)return 'sem data';const d=parseYmd(s);return SEM[d.getDay()]+' '+pad(d.getDate())+'/'+pad(d.getMonth()+1)};
const fmtDataLonga=s=>{const d=parseYmd(s);return SEML[d.getDay()]+', '+pad(d.getDate())+'/'+pad(d.getMonth()+1)};
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const linhas=s=>String(s||'').split('\n').map(x=>x.trim()).filter(Boolean);
function toast(msg){const t=document.createElement('div');t.className='toast';t.setAttribute('role','status');t.textContent=msg;document.body.appendChild(t);setTimeout(()=>t.remove(),2200)}
function modal(html){const ov=document.createElement('div');ov.className='ov';ov.innerHTML='<div class="box" role="dialog" aria-modal="true">'+html+'</div>';document.body.appendChild(ov);const close=()=>{ov.remove();document.removeEventListener('keydown',k)};const k=e=>{if(e.key==='Escape')close()};document.addEventListener('keydown',k);ov.addEventListener('click',e=>{if(e.target===ov||e.target.closest('[data-fechar]'))close()});const f=ov.querySelector('input,textarea,select,button');if(f)setTimeout(()=>f.focus(),30);return {el:ov.firstChild,close}}
function confirmar(msg,ok){const m=modal('<h3>'+esc(msg)+'</h3><div class="row end" style="margin-top:14px"><button data-fechar class="q">Cancelar</button><button class="p" id="cfOk">Sim, continuar</button></div>');$('#cfOk',m.el).onclick=()=>{m.close();ok()}}
async function copiar(txt){try{await navigator.clipboard.writeText(txt);toast('Copiado')}catch(e){const m=modal('<h3>Copie o texto abaixo</h3><p class="note">O navegador não deixou copiar sozinho. Toque no texto, selecione tudo e copie.</p><textarea id="cpT" style="min-height:240px"></textarea><div class="row end" style="margin-top:10px"><button data-fechar>Fechar</button></div>');const t=$('#cpT',m.el);t.value=txt;t.focus();t.select()}}

/* rotas por #nome */
function rotas(padrao,aoTrocar){const ir=()=>{const v=(location.hash||'').slice(1)||padrao;const alvo=$('section[data-view="'+v+'"]')?v:padrao;$$('section[data-view]').forEach(s=>s.classList.toggle('on',s.dataset.view===alvo));$$('nav.tabs a').forEach(a=>a.toggleAttribute('aria-current',a.getAttribute('href')==='#'+alvo));if(aoTrocar)aoTrocar(alvo)};window.addEventListener('hashchange',ir);ir()}

/* Armazenamento: salva na conta quando a página está hospedada com banco de dados, e sempre neste aparelho.
   Coleções viram documentos: colecao/id. Sem dados iniciais automáticos. */
const Store=(()=>{
  let db=null,pref='app',onCh=()=>{},onSt=()=>{};const data={},chains={};
  const lk=c=>pref+':'+c;
  const lsLoad=c=>{try{return JSON.parse(localStorage.getItem(lk(c))||'{}')||{}}catch(e){return {}}};
  const lsSave=c=>{try{localStorage.setItem(lk(c),JSON.stringify(data[c]))}catch(e){}};
  const fila=(k,fn)=>{chains[k]=(chains[k]||Promise.resolve()).then(fn).catch(()=>onSt('erro','Não consegui salvar na conta agora. Ficou salvo neste aparelho.'))};
  function start(prefixo,cols,onChange,onStatus){
    pref=prefixo;onCh=onChange;onSt=onStatus;
    cols.forEach(c=>data[c]=lsLoad(c));
    onSt('local','Salvo neste aparelho');onCh(null);
    
  }
  const clone=o=>JSON.parse(JSON.stringify(o));
  function salvar(c,id,obj){obj=clone(obj);data[c]=Object.assign({},data[c],{[id]:obj});lsSave(c);onCh(c);if(db)fila(c+'/'+id,()=>db.collection(c).doc(id).set(obj))}
  function apagar(c,id){const o=Object.assign({},data[c]);delete o[id];data[c]=o;lsSave(c);onCh(c);if(db)fila(c+'/'+id,()=>db.collection(c).doc(id).delete())}
  const todos=c=>Object.entries(data[c]||{}).map(([id,v])=>Object.assign({},v,{id}));
  const um=(c,id)=>data[c]&&data[c][id]?Object.assign({},clone(data[c][id]),{id}):null;
  const backup=()=>JSON.stringify({app:pref,versao:1,em:new Date().toISOString(),dados:data},null,1);
  function restaurar(txt){const j=JSON.parse(txt);if(!j||!j.dados)throw new Error('Formato não reconhecido');let n=0;for(const c in j.dados){if(!(c in data))continue;for(const id in j.dados[c]){const v=Object.assign({},j.dados[c][id]);delete v.id;salvar(c,id,v);n++}}return n}
  return {start,salvar,apagar,todos,um,backup,restaurar,conta:()=>!!db};
})();
function ligarStatus(el){return (tipo,msg)=>{el.textContent=msg;el.classList.toggle('ok',tipo==='ok')}}
