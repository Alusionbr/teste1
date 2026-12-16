import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  ...(process.env.FIN_CHROMIUM ? { executablePath:process.env.FIN_CHROMIUM } : {}),
  args:["--no-sandbox","--disable-dev-shm-usage"]
});
const url = process.env.FIN_TEST_URL || "http://127.0.0.1:5174";
const brl = n => new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(n).replace(/\s/g,"");
const amount = async card => (await card.locator("strong").innerText()).replace(/\s/g,"");
const submit = form => form.locator('button[type="submit"]').first().click();
const close = page => page.locator('dialog [data-action="close"]').last().click();
const go = (page, target) => page.locator(`[data-action="nav"][data-page="${target}"]:visible`).first().click();
try {
  for (const width of [390,1440]) for (const member of [false,true]) {
    const page = await browser.newPage({viewport:{width,height:900}});
    page.setDefaultTimeout(4500);
    page.setDefaultNavigationTimeout(6000);
    const errors=[];
    page.on("pageerror", e=>errors.push(e.message));
    await page.route("**/*",route=>new URL(route.request().url()).origin===new URL(url).origin ? route.continue() : route.abort());
    await page.goto(url);
    await page.getByRole("button",{name:"Explorar demonstração"}).click();
    const dashboard = page.getByRole("region",{name:"Saldos e dívidas"});
    const cardName = member ? "Conta pessoal da esposa" : "Conta pessoal";
    if (member) {
      await page.getByRole("button",{name:"Ver como esposa",exact:true}).click();
      await page.getByRole("button",{name:"Gasto rápido",exact:true}).click();
      assert.match(await page.locator("[data-quick-hint]").innerText(),/ainda não tem conta/);
      assert.doesNotMatch(await page.locator('#quick-expense-form select[name="account_id"]').innerText(),/Conta pessoal/);
      await close(page);
      await dashboard.getByRole("button",{name:"Contas e dívidas",exact:true}).click();
      await page.getByRole("button",{name:"Nova conta",exact:true}).click();
      const f=page.locator("#account-form");
      await f.locator('[name="name"]').fill(cardName);
      await f.locator('[name="area"]').selectOption("personal");
      await f.locator('[name="opening"]').fill("1000,00");
      const field=f.locator('[name="date"]');
      const prev=new Date();prev.setUTCDate(prev.getUTCDate()-3);
      await field.fill(prev.toISOString().slice(0,10));
      await submit(f);
      await page.getByRole("heading",{name:cardName,exact:true}).waitFor();
      await go(page,"overview");
    }
    const bank = dashboard.locator(".account-cash-card").filter({has:page.getByText(cardName,{exact:true})});
    const f = page.locator("#quick-expense-form");
    const details = (form,n) => form.locator(`[name="${n}"]`);
    const start = async (label,value,method) => {
      await page.getByRole("button",{name:"Gasto rápido",exact:true}).click();
      await details(f,"description").fill(label);
      await details(f,"amount").fill(value);
      await details(f,"category").selectOption("Saúde");
      await details(f,"area").selectOption("personal");
      await details(f,"payment").selectOption(method);
    };
    const original = await amount(bank);
    const originalValue = Number(original.replace(/[^0-9,]/g,"").replace(",","."));
    await start("Pix teste rápido","100,00","pix");
    assert.equal(await details(f,"account_id").evaluate(el=>el.required),true);
    assert.equal(await details(f,"card_id").isDisabled(),true);
    await submit(f);
    assert.equal(await f.isVisible(),true);
    assert.equal(await details(f,"account_id").evaluate(el=>el.validity.valueMissing),true);
    await details(f,"account_id").selectOption({label:cardName});
    await submit(f);
    await f.waitFor({state:"hidden"});
    assert.equal(await amount(bank),brl(originalValue-100));
    await start("Débito teste rápido","12,35","debit");
    await details(f,"account_id").selectOption({label:cardName});
    await submit(f); await f.waitFor({state:"hidden"});
    assert.equal(await amount(bank),brl(originalValue-112.35));
    await start("Dinheiro teste rápido","23,47","pix");
    await details(f,"account_id").selectOption({label:cardName});
    await details(f,"payment").selectOption("cash");
    assert.equal(await details(f,"account_id").isDisabled(),true);
    await submit(f); await f.waitFor({state:"hidden"});
    assert.equal(await amount(bank),brl(originalValue-112.35));
    await start("Crédito teste rápido","67,89","card");
    assert.equal(await details(f,"account_id").isDisabled(),true);
    await submit(f);
    assert.equal(await details(f,"card_id").evaluate(el=>el.validity.valueMissing),true);
    await details(f,"card_id").selectOption({label:member?"Cartão da esposa":"Meu cartão"});
    await submit(f); await f.waitFor({state:"hidden"});
    assert.equal(await amount(bank),brl(originalValue-112.35));

    await start("Repetição Pix teste","100,00","pix");
    await details(f,"account_id").selectOption({label:cardName});
    let duplicatePrompt = false;
    page.once("dialog",async d=>{
      duplicatePrompt=/Já existe/.test(d.message());
      await d.dismiss();
    });
    await submit(f);
    await page.getByText(/Nada foi salvo/).first().waitFor();
    assert.equal(duplicatePrompt,true);
    assert.equal(await details(f,"account_id").inputValue() !== "",true);
    await close(page);
    assert.equal(await amount(bank),brl(originalValue-112.35));

    await start("Pix já no saldo-base","5,01","pix");
    const today = await details(f,"date").inputValue();
    await details(f,"date").fill(today.slice(0,8)+"01");
    await details(f,"account_id").selectOption({label:cardName});
    await submit(f); await f.waitFor({state:"hidden"});
    assert.equal(await amount(bank),brl(originalValue-112.35));

    // Existing legacy flow: a cash-style paid expense with no account.
    await page.getByRole("button",{name:"Mais detalhes",exact:true}).click();
    const legacy=page.locator("#entry-form");
    await details(legacy,"description").fill("Gasto antigo sem conta");
    await details(legacy,"amount").fill("30,00");
    await details(legacy,"category").selectOption("Saúde");
    if (!await legacy.locator("details.more-details").evaluate(e=>e.open))
      await legacy.locator("details.more-details summary").click();
    await details(legacy,"area").selectOption("personal");
    await submit(legacy); await legacy.waitFor({state:"hidden"});
    assert.equal(await amount(bank),brl(originalValue-112.35));
    await go(page,"entries");
    const row=name=>page.locator(".money-record").filter({has:page.getByText(name,{exact:true})});
    const cashRow=row("Dinheiro teste rápido");
    assert.equal(await cashRow.getByRole("button",{name:"Vincular conta",includeHidden:true}).count(),0);
    const credit=row("Crédito teste rápido");
    assert.equal(await credit.getByRole("button",{name:/Ver fatura/i,includeHidden:true}).count(),1);
    const old=row("Gasto antigo sem conta");
    assert.equal(await old.count(),1);
    await old.locator("summary").click();
    await old.getByRole("button",{name:"Vincular conta",exact:true}).click();
    const link=page.locator("#link-expense-account-form");
    await details(link,"account_id").selectOption({label:cardName});
    await submit(link); await link.waitFor({state:"hidden"});
    assert.equal(await old.count(),1);
    assert.equal(await old.getByRole("button",{name:"Vincular conta",includeHidden:true}).count(),0);
    await go(page,"overview");
    assert.equal(await amount(bank),brl(originalValue-142.35));
    await dashboard.getByRole("button",{name:`Ver extrato: ${cardName}`,exact:true}).click();
    const statement=page.locator(".account-statement[open]");
    for (const name of ["Pix teste rápido","Débito teste rápido","Gasto antigo sem conta"])
      assert.equal(await statement.getByText(name,{exact:true}).count(),1);
    for (const name of ["Dinheiro teste rápido","Crédito teste rápido"])
      assert.equal(await statement.getByText(name,{exact:true}).count(),0);
    assert.match(await statement.locator("li").filter({hasText:"Pix já no saldo-base"}).innerText(),/já incluído no saldo-base/);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
    assert.deepEqual(errors,[]);
    await page.close();
    console.log(`OK: ${width}px / ${member?"familiar":"admin"}: Pix, débito, dinheiro, cartão, validação e vínculo legado.`);
  }
} finally { await browser.close(); }
