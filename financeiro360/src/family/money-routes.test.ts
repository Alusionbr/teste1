import assert from "node:assert/strict";
import test from "node:test";
import { ADMIN, MEMBER, demoData } from "./demo.ts";
import { moneyRoutes, routeAccounts } from "./money-routes.ts";
import type { Data, Entry } from "./model.ts";
const admin = { id: ADMIN, role: "admin" } as const, member = { id: MEMBER, role: "member" } as const;
const month = {start:"2026-12-01",end:"2026-12-31"};
function example() {
  const data=demoData(), admins=data.accounts[0];
  data.accounts=[admins,{...admins,id:"member-bank",owner_id:MEMBER,name:"Conta da Angélica"},
    {...admins,id:"shared-total-only",shared:true,share_balance:true}];
  const sample={...data.entries[0],kind:"expense",owner_id:MEMBER,area:"household",shared:true,account_id:"member-bank",
    status:"paid",payment:"cash",category:"Mercado",date:"2026-12-12",amount_cents:1000} as Entry;
  const item=(id:string, ch:Partial<Entry>={})=>({...sample,id,...ch});
  data.entries=[
    item("member-house"),
    item("admin-shared-own",{owner_id:ADMIN,account_id:admins.id,amount_cents:5000}),
    item("private-member",{shared:false,area:"personal",amount_cents:3000}),
    item("member-in-another-home",{home_id:"other"}),
    item("no-source",{account_id:null}),
    item("card-purchase",{payment:"card",card_id:"card"}),
    item("pending",{status:"pending"}),
    item("review",{status:"pending_review"}),
    item("future-month",{date:"2027-01-01"}),
    item("old",{date:"2026-11-30"}),
    item("income",{kind:"income"}),
    item("payment",{kind:"card_payment",amount_cents:4000}),
    item("out",{kind:"transfer",target_account_id:admins.id,amount_cents:2000}),
    item("in",{kind:"transfer",owner_id:ADMIN,account_id:admins.id,target_account_id:"member-bank"}),
    item("principal",{kind:"debt_payment",amount_cents:600}),
  ];
  return data;
}
test("Casa soma só despesas compartilhadas ligadas a uma conta autorizada, mesmo que entrada esteja compartilhada",()=>{
  const data=example();
  assert.deepEqual(routeAccounts(data,member).map(a=>a.id),["member-bank"]);
  const wife=moneyRoutes(data,member,month,{mode:"home"});
  assert.equal(wife.total,1000);
  assert.deepEqual(wife.sources.map(r=>r.origin.id),["member-bank"]);
  assert.deepEqual(wife.groups.flatMap(g=>g.rows.map(r=>r.entry.id)),["member-house"]);
  assert.equal(moneyRoutes(data,admin,month,{mode:"home"}).total,6000);
  assert.deepEqual(moneyRoutes(data,member,month,{mode:"account",accountId:"demo-account"}).groups,[]);
});
test("Por conta inclui só saídas e separa fatura, transferência e principal sem expor dados privados",()=>{
  const data=example(), scope={mode:"account",accountId:"member-bank"} as const;
  const hers=moneyRoutes(data,member,month,scope);
  assert.equal(hers.total,10600);
  assert.equal(hers.groups.find(g=>g.key==="card_payment")?.cents,4000);
  assert.equal(hers.groups.find(g=>g.key==="transfer")?.cents,2000);
  assert.equal(hers.groups.find(g=>g.key==="debt_payment")?.cents,600);
  assert.equal(moneyRoutes(data,admin,month,scope).total,7600);
  assert.equal(moneyRoutes(data,member,{start:"2026-12-13",end:"2026-12-20"},scope).total,0);
});
test("Outras categorias não perdem centavos e mantêm cada lançamento nas suas origens",()=>{
  const data=example() as Data;
  const e=data.entries[0];
  data.entries=Array.from({length:8},(_,i)=>({...e,id:String(i),category:`Categoria ${i}`,amount_cents:i+1}));
  const map=moneyRoutes(data,member,month,{mode:"home"});
  assert.equal(map.total,36);
  assert.equal(map.groups.find(x=>x.key==="rest")?.rows.length,3);
  assert.equal(map.sources[0].cents,36);
  assert.equal(map.groups.reduce((n,g)=>n+g.cents,0),36);
});


test("Casa inclui compra de cartão autorizado sem exigir conta; não inclui cartão privado, parcela duplicada ou pagamento da fatura",()=>{
  const data=example();
  const base=data.entries[0], hers=data.cards.find(c=>c.owner_id===MEMBER)!;
  const privateCard=data.cards.find(c=>c.owner_id===ADMIN)!;
  data.entries=[
    {...base,id:"known-card",payment:"card",account_id:null,card_id:hers.id,installments:3,amount_cents:5700},
    {...base,id:"unknown-card",payment:"card",account_id:null,card_id:"unknown",amount_cents:900},
    {...base,id:"private-card",payment:"card",account_id:null,card_id:privateCard.id,amount_cents:9900},
    {...base,id:"invoice-payment",kind:"card_payment",card_id:hers.id,amount_cents:1900},
  ];
  const home=moneyRoutes(data,member,month,{mode:"home"});
  assert.equal(home.total,5700);
  assert.deepEqual(home.sources.map(x=>x.origin.name),["Cartões de crédito"]);
  assert.deepEqual(home.groups.flatMap(g=>g.rows.map(r=>r.entry.id)),["known-card"]);
  const bank=moneyRoutes(data,member,month,{mode:"account",accountId:"member-bank"});
  assert.equal(bank.total,1900);
  assert.deepEqual(bank.groups.map(x=>x.key),["card_payment"]);
});
