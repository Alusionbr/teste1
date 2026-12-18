const {abrir,t,fim,espera}=require('./util');
(async()=>{
const w=await abrir('shopee.html');const S=w.Sh;
t('sem erros',w.__errs.length===0);if(w.__errs.length)console.log(w.__errs);
t('vendas 8 mil+',S.vendas('8 mil+')===8000&&S.vendas('100 mil+')===100000&&S.vendas('497')===497&&S.vendas('')===0&&S.vendas('2,5 mil')===2500);
t('comissão fechadura 24,48',S.comissao({preco:212.88,taxa:13})===24.48);
t('comissão mochila 14,82',S.comissao({preco:118.58,taxa:14})===14.82);
t('comissão creatina 11,77',S.comissao({preco:39.9,taxa:31})===11.77);
t('comissão câmera 14,69',S.comissao({preco:154.67,taxa:11})===14.69);
t('comissão manual',S.comissao({preco:139.43,comissaoManual:24.4})===24.4);
t('sem dados NaN',isNaN(S.comissao({})));
const cfg={max:5,gap:2};
t('aviso 2h',S.avisos({data:'2026-12-16',hora:'20:00'},[{id:'a',data:'2026-12-16',hora:'19:00'}],cfg).length===1);
t('sem aviso 3h',S.avisos({data:'2026-12-16',hora:'22:00'},[{id:'a',data:'2026-12-16',hora:'19:00'}],cfg).length===0);
t('aviso 6º',S.avisos({data:'d',hora:''},[1,2,3,4,5].map(i=>({id:'x'+i,data:'d'})),cfg).some(x=>x.includes('nº 6')));
t('aviso repetido',S.avisos({produtoId:'p',data:'d2'},[{id:'z',produtoId:'p',data:'d'}],cfg).some(x=>x.includes('já tem')));
// interface
t('fila vazia com botão',!!w.$('#bSeed'));
w.clk('#bSeed');await espera();
t('7 na fila',w.$$('#fila .prod').length===7);
t('primeiro é fechadura (16/12)',w.$('#fila .prod h3').textContent.includes('Fechadura'));
t('aviso de conferir',w.$('#fila').textContent.includes('Confira hoje'));
await w.ir('produtos');t('17 produtos',w.$$('#tabP tbody tr').length===17);
w.set('#busca','creat');t('busca',w.$$('#tabP tbody tr').length===1);w.set('#busca','');
w.set('#fStatus','Postado');t('filtro postado 10',w.$$('#tabP tbody tr').length===10);w.set('#fStatus','');
// conferir
await w.ir('hoje');w.clk(w.$('[data-conf]'));await espera();t('abriu edição',!!w.$('#fp'));
t('conferido hoje',w.$('#pc').value===new Date().toISOString().slice(0,10)||w.$('#pc').value.length===10);
w.set('#pt','14');t('recalcula',w.$('#pcalc').textContent.includes('26,61'));
w.$('#fp').dispatchEvent(new w.Event('submit',{cancelable:true}));await espera();t('fechou modal',!w.$('#fp'));
// registrar vídeo
w.clk('#bPostei');await espera();w.set('#vp','p-mochila');w.set('#vh','10:00');w.set('#vv','1000');w.set('#vt','50');w.set('#vo','3');w.set('#vc','44,46');
w.$('#fv').dispatchEvent(new w.Event('submit',{cancelable:true}));await espera();
t('mochila postada',!w.$('#fila').textContent.includes('Mochila'));
t('hoje 1 vídeo',w.$('#hojeBox').textContent.includes('1 de 5'));
t('próximo às 12:00',w.$('#hojeBox').textContent.includes('12:00'));
t('vencedor',w.$('#vencBox').textContent.includes('Mochila'));
w.clk('#bPostei');await espera();w.set('#vp','p-camera');w.set('#vh','11:00');await espera();
t('aviso no formulário',w.$('#vav').textContent.includes('Menos de 2'));
w.clk('[data-fechar]');
await w.ir('resultados');t('kpi taxa 5%',w.$('#kpR').textContent.includes('5%'));t('linha',w.$$('#tabV tbody tr').length===1);
await w.ir('metas');t('1 dia ativo',w.$('#res14').textContent.includes('1 dia ativo')&&w.$$('#dias14 i.on').length===1);
w.set('#mDias','20');w.$('#fMeta').dispatchEvent(new w.Event('submit',{cancelable:true}));await espera();t('meta salva',w.$('#m30').textContent.includes('de 20'));
await w.ir('backup');w.clk('#bCopiarRel');await espera();t('resumo',w.__copiado.includes('Mochila expansível'));
w.clk('#bCopiar');await espera();t('backup',w.__copiado.includes('videos'));
t('sem erros no fim',w.__errs.length===0);if(w.__errs.length)console.log(w.__errs);
fim();})();
