const {t,fim}=require('./util');
const os=require('os'),fs=require('fs'),path=require('path'),http=require('http');
process.env.PORTA=String(30000+Math.floor(Math.random()*20000));
const ENV_TESTE=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'ach-env-')),'.env');process.env.ACHADINHOS_ENV=ENV_TESTE;
const S=require('../servidor-local.js');
(async()=>{
// assinatura: exemplo oficial da documentação da Open API (AppId 123456, senha demo)
const corpo=JSON.stringify({query:'{\nbrandOffer{\n    nodes{\n        commissionRate\n        offerName\n    }\n}\n}'});
t('assinatura do exemplo oficial',S.assinar('123456',1577836800,corpo,'demo')==='dc88d72feea70c80c52c3399751a7d34966763f51a7f056aa070a5e9df645412');
t('cabeçalho',S.cabecalhoAutorizacao('123456',1577836800,'abc')==='SHA256 Credential=123456, Timestamp=1577836800, Signature=abc');
// links
t('link shopee ok',S.linkPermitido('https://shopee.com.br/produto-i.1.2'));
t('link subdomínio ok',S.linkPermitido('https://s.shopee.com.br/abc')&&S.linkPermitido('https://shope.ee/xyz'));
t('link http recusado',!S.linkPermitido('http://shopee.com.br/x'));
t('link falso recusado',!S.linkPermitido('https://shopee.com.br.golpe.com/x')&&!S.linkPermitido('https://fakeshopee.com.br/x')&&!S.linkPermitido('lixo'));
const sub=S.limparSubIds(['Angélica!','shopee video','a','b','c','d','e']);
t('sub ids limpos e no máximo 5',sub.length===5&&/^[a-z0-9]+$/.test(sub[0])&&sub[1]==='shopeevideo');
// chave
t('appid inválido',S.validarChave('abc','x')!=='');
t('senha com espaço inválida',S.validarChave('12345678','abc def')!=='');
t('chave válida',S.validarChave('12345678','AbC123xyz')==='');
const tmp=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'ach-')),'.env');
S.salvarChave('12345678','segredoTeste',tmp);const e=S.lerEnv(tmp);
t('salva e lê .env',e.SHOPEE_APP_ID==='12345678'&&e.SHOPEE_SENHA==='segredoTeste');
if(process.platform!=='win32')t('.env só do dono',(fs.statSync(tmp).mode&0o077)===0);
S.apagarChave(tmp);t('apaga .env',!fs.existsSync(tmp));
// consultas
const q=S.consultaProdutos({busca:'mop"}{x',ordem:'comissao',limite:999,pagina:0,comissaoExtra:true});
t('busca escapada',q.includes('keyword:"mop\\"}{x"')&&q.includes('sortType:5')&&q.includes('limit:50')&&q.includes('page:1')&&q.includes('isAMSOffer:true'));
t('sem busca ordena por comissão',S.consultaProdutos({}).includes('sortType:5'));
t('consulta pede comissão e link',/commissionRate/.test(q)&&/offerLink/.test(q)&&/hasNextPage/.test(q));
t('link curto com subIds',S.consultaLink('https://shopee.com.br/x',['a','b']).includes('subIds:["a","b"]'));
t('mensagem de erro de acesso',/Aplicar|acesso/i.test(S.mensagemErro({extensions:{code:10035}})));
// relatório com paginação
let chamadas=[];const falsa=async(query)=>{chamadas.push(query);const pag=chamadas.length;return {conversionReport:{nodes:[{conversionId:pag}],pageInfo:{hasNextPage:pag<3,scrollId:'s'+pag}}}};
const r=await S.relatorio(7,falsa,1700000000000);
t('relatório junta 3 páginas',r.conversoes.length===3&&chamadas.length===3&&chamadas[1].includes('scrollId:"s1"'));
t('relatório 7 dias',r.fim-r.inicio===7*86400);
t('dias limitados a 90',(await S.relatorio(999,async()=>({conversionReport:{nodes:[],pageInfo:{}}}))).dias===90);
// chamada à Shopee com fetch de mentira
const fetchReal=global.fetch;let enviado=null;
global.fetch=async(u,o)=>{enviado={u,o};return {status:200,json:async()=>({data:{ok:1}})}};
const d=await S.chamarShopee('{x}',{appId:'123',senha:'s3gredo'},1577836800000);
t('chamada assinada',d.ok===1&&enviado.u.includes('open-api.affiliate.shopee.com.br')&&enviado.o.headers.Authorization.startsWith('SHA256 Credential=123, Timestamp=1577836800, Signature=')&&!JSON.stringify(enviado.o).includes('s3gredo'));
global.fetch=async()=>({status:200,json:async()=>({errors:[{message:'x',extensions:{code:10020}}]})});
let msg='';try{await S.chamarShopee('{x}',{appId:'123',senha:'s'})}catch(e){msg=e.message}
t('erro de assinatura em português',/chave|AppID|senha/i.test(msg));
let semChave='';try{await S.chamarShopee('{x}',null)}catch(e){semChave=e.message}
t('sem chave avisa',semChave.includes('chave'));
global.fetch=fetchReal;
// servidor
const srv=S.criarServidor();await new Promise(ok=>srv.listen(S.PORTA,'127.0.0.1',ok));
const pedir=(o,corpo)=>new Promise((ok,er)=>{const rq=http.request(Object.assign({host:'127.0.0.1',port:S.PORTA},o),rs=>{let d='';rs.on('data',c=>d+=c);rs.on('end',()=>ok({status:rs.statusCode,corpo:d}))});rq.on('error',er);if(corpo)rq.write(corpo);rq.end()});
const H={host:'localhost:'+S.PORTA};
t('host estranho recusado',(await pedir({path:'/api/status',headers:{host:'golpe.com'}})).status===403);
t('origem de outro site recusada',(await pedir({path:'/api/status',headers:Object.assign({origin:'https://golpe.com'},H)})).status===403);
const st=await pedir({path:'/api/status',headers:H});const js=JSON.parse(st.corpo);
t('status sem login',st.status===200&&js.temLogin===false&&js.logado===false&&js.configurado===undefined);
const J=(extra)=>Object.assign({'content-type':'application/json','x-achadinhos':'1'},H,extra||{});
t('POST sem cabeçalho recusado',(await pedir({path:'/api/produtos',method:'POST',headers:Object.assign({'content-type':'application/json'},H)},'{}')).status===403);
t('página pede login',(await pedir({path:'/achadinhos.html',headers:H})).status===302&&(await pedir({path:'/shopee.html',headers:H})).status===302&&(await pedir({path:'/',headers:H})).status===302);
t('tela de entrar abre',(await pedir({path:'/entrar',headers:H})).status===200);
t('rotas da API pedem login',(await pedir({path:'/api/produtos',method:'POST',headers:J()},'{}')).status===401&&(await pedir({path:'/api/chave',method:'POST',headers:J()},'{}')).status===401&&(await pedir({path:'/api/relatorio',method:'POST',headers:J()},'{}')).status===401);
t('senha curta recusada',(await pedir({path:'/api/criar-acesso',method:'POST',headers:J()},JSON.stringify({usuario:'angelica',senha:'123'}))).status===400);
t('senha igual ao usuário recusada',S.validarAcesso('angelica12','Angelica12')!=='');
const cr=await pedir({path:'/api/criar-acesso',method:'POST',headers:J()},JSON.stringify({usuario:'angelica',senha:'SenhaDeTeste123'}));
t('cria o acesso',cr.status===200);
const env=fs.readFileSync(ENV_TESTE,'utf8');
t('.env guarda só o hash',env.includes('ACESSO_HASH=')&&env.includes('ACESSO_SAL=')&&!env.includes('SenhaDeTeste123'));
t('não cria segundo acesso',(await pedir({path:'/api/criar-acesso',method:'POST',headers:J()},JSON.stringify({usuario:'outra',senha:'OutraSenha123'}))).status===409);
t('senha errada recusada',(await pedir({path:'/api/entrar',method:'POST',headers:J()},JSON.stringify({usuario:'angelica',senha:'errada123'}))).status===401);
t('usuário errado recusado',!S.conferirAcesso('outra','SenhaDeTeste123')&&S.conferirAcesso('Angelica','SenhaDeTeste123'));
const en=await new Promise((ok,er)=>{const rq=http.request({host:'127.0.0.1',port:S.PORTA,path:'/api/entrar',method:'POST',headers:J()},rs=>{let d='';rs.on('data',c=>d+=c);rs.on('end',()=>ok({status:rs.statusCode,cookie:rs.headers['set-cookie']}))});rq.on('error',er);rq.write(JSON.stringify({usuario:'angelica',senha:'SenhaDeTeste123'}));rq.end()});
const ck=String(en.cookie||'');const sess=(ck.match(/achadinhos_sessao=([a-f0-9]+)/)||[])[1];
t('entra e recebe cookie seguro',en.status===200&&!!sess&&/HttpOnly/.test(ck)&&/SameSite=Strict/.test(ck));
const C={cookie:'achadinhos_sessao='+sess};
const st2=JSON.parse((await pedir({path:'/api/status',headers:Object.assign({},H,C)})).corpo);
t('status logado',st2.logado===true&&st2.configurado===false);
const pg=await pedir({path:'/achadinhos.html',headers:Object.assign({},H,C)});
t('página abre depois do login',pg.status===200&&pg.corpo.includes('Achadinhos')&&!pg.corpo.includes('@COMMON'));
const ch=await pedir({path:'/api/chave',method:'POST',headers:J(C)},JSON.stringify({appId:'abc',senha:'segredoQueNaoVolta'}));
t('chave inválida recusada sem ecoar a senha',ch.status===400&&!ch.corpo.includes('segredoQueNaoVolta'));
const ok=await pedir({path:'/api/chave',method:'POST',headers:J(C)},JSON.stringify({appId:'12345678',senha:'segredoQueNaoVolta'}));
t('chave salva sem ecoar',ok.status===200&&!ok.corpo.includes('segredoQueNaoVolta')&&S.credenciais().appId==='12345678'&&!!S.acesso());
t('cookie falso não vale',(await pedir({path:'/api/produtos',method:'POST',headers:J({cookie:'achadinhos_sessao=abc'})},'{}')).status===401);
S.sessoes.set('velha',Date.now()-1000);
t('sessão vencida não vale',(await pedir({path:'/api/produtos',method:'POST',headers:J({cookie:'achadinhos_sessao=velha'})},'{}')).status===401);
t('arquivo fora da lista bloqueado',(await pedir({path:'/.env',headers:Object.assign({},H,C)})).status===404&&(await pedir({path:'/servidor-local.js',headers:Object.assign({},H,C)})).status===404&&(await pedir({path:'/../package.json',headers:Object.assign({},H,C)})).status===404);
await pedir({path:'/api/sair',method:'POST',headers:J(C)},'{}');
t('sair encerra a sessão',(await pedir({path:'/achadinhos.html',headers:Object.assign({},H,C)})).status===302);
// trava contra tentativas
S.tentativas.erros=0;S.tentativas.bloqueadoAte=0;
for(let k=0;k<5;k++)await pedir({path:'/api/entrar',method:'POST',headers:J()},JSON.stringify({usuario:'angelica',senha:'chute'+k+'xxxx'}));
t('bloqueia depois de 5 erros',(await pedir({path:'/api/entrar',method:'POST',headers:J()},JSON.stringify({usuario:'angelica',senha:'SenhaDeTeste123'}))).status===429);
// esqueci a senha: apaga só o login
S.apagarAcesso();t('esqueci a senha apaga só o login',!S.acesso()&&!!S.credenciais());
S.apagarChave();t('apagar tudo remove o .env',!fs.existsSync(ENV_TESTE));
srv.close();
fim();
})();
