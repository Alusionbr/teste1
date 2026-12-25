import { accountCashDelta, canViewAccountStatement } from "./account-statement.ts";
import { brl, entryVisibleTo, type Data, type Entry, type Member } from "./model.ts";

export type RouteViewer = { id: string; role: Member["role"] };
export type RouteScope = { mode: "home" } | { mode: "account"; accountId: string };
export type RouteRange = { start: string; end: string };
type RouteOrigin = { id: string; name: string };
type RouteRow = { entry: Entry; origin: RouteOrigin; cents: number; key: string; label: string };
type RouteGroup = { key: string; label: string; cents: number; rows: RouteRow[] };
type RouteSource = { origin: RouteOrigin; cents: number; groups: Map<string, number> };

export function routeAccounts(data: Data, viewer: RouteViewer) {
  return data.accounts.filter((account) => account.home_id === data.home.id &&
    canViewAccountStatement(account, { id: viewer.id, admin: viewer.role === "admin" }));
}

export function moneyRoutes(data: Data, viewer: RouteViewer, range: RouteRange, scope: RouteScope) {
  const accounts = new Map(routeAccounts(data, viewer).map((account) => [account.id, account]));
  const labels: Partial<Record<Entry["kind"], string>> = {
    card_payment: "Pagamento de fatura", transfer: "Transferências", debt_payment: "Pagamento de dívida",
  };
  const origins = new Map<string, RouteOrigin>(accounts);
  const cards = new Set(data.cards.filter((card) => card.home_id === data.home.id &&
    Boolean(viewer.id) && (card.owner_id === viewer.id || card.shared || viewer.role === "admin")).map((card) => card.id));
  const cardOrigin = { id: "origin:credit", name: "Cartões de crédito" };
  const rows: RouteRow[] = [];
  for (const entry of data.entries) {
    if (entry.home_id !== data.home.id || entry.date < range.start || entry.date > range.end ||
        !entryVisibleTo(entry, viewer.id, viewer.role, data.members)) continue;
    const account = entry.account_id ? accounts.get(entry.account_id) : undefined;
    let origin: RouteOrigin;
    let cents: number;
    if (scope.mode === "home") {
      if (entry.kind !== "expense" || entry.invoice_debt || entry.area !== "household" || !entry.shared || entry.status !== "paid") continue;
      if (entry.payment === "card") {
        if (!entry.card_id || !cards.has(entry.card_id)) continue;
        origin = cardOrigin;
        cents = entry.amount_cents;
      } else {
        if (!account) continue;
        origin = account;
        cents = -accountCashDelta(entry, account.id);
      }
    } else {
      if (!account || account.id !== scope.accountId) continue;
      origin = account;
      cents = -accountCashDelta(entry, account.id);
    }
    if (!Number.isSafeInteger(cents) || cents <= 0) continue;
    origins.set(origin.id, origin);
    const label = labels[entry.kind] || entry.category.trim() || "Sem categoria";
    const key = labels[entry.kind] ? entry.kind : `expense:${label}`;
    rows.push({ entry, origin, cents, key, label });
  }

  const groups = new Map<string, RouteGroup>();
  for (const row of rows) {
    const group = groups.get(row.key) ?? { key: row.key, label: row.label, cents: 0, rows: [] };
    group.cents += row.cents; group.rows.push(row); groups.set(row.key, group);
  }
  const ranked = [...groups.values()].sort((a, b) => b.cents - a.cents || a.label.localeCompare(b.label, "pt-BR"));
  // Keep the map readable. Only small expense categories are rolled up; payments and transfers keep their own labels.
  const beyond = new Set(ranked.filter((group) => group.key.startsWith("expense:")).slice(5).map((group) => group.key));
  const visibleGroups = ranked.filter((group) => !beyond.has(group.key));
  if (beyond.size) {
    const rest = ranked.filter((group) => beyond.has(group.key));
    visibleGroups.push({ key: "rest", label: "Outras categorias", cents: rest.reduce((n, g) => n + g.cents, 0), rows: rest.flatMap((g) => g.rows) });
  }
  const sources: RouteSource[] = [];
  for (const origin of origins.values()) {
    const totals = new Map<string, number>();
    for (const group of visibleGroups) {
      const cents = group.rows.reduce((sum, r) => sum + (r.origin.id === origin.id ? r.cents : 0), 0);
      if (cents) totals.set(group.key, cents);
    }
    if (totals.size) sources.push({ origin, cents: [...totals.values()].reduce((a,b) => a+b, 0), groups: totals });
  }
  return { total: rows.reduce((n,row) => n + row.cents, 0), groups: visibleGroups, sources };
}

export type MoneyRouteState = { owner: string; open: boolean; mode: RouteScope["mode"]; accountId: string; group: string; details: boolean };
export function newRouteState(owner: string): MoneyRouteState {
  return { owner, open: false, mode: "home", accountId: "", group: "", details: false };
}

const svgNS = "http://www.w3.org/2000/svg";
const palette = ["#168477", "#5a78a5", "#8c6da4", "#7b8a40", "#ad6e46", "#5a8295"];
function node<K extends keyof HTMLElementTagNameMap>(tag: K, value?: string) {
  const item = document.createElement(tag);
  if (value !== undefined) item.textContent = value;
  return item;
}

export function mountMoneyRoutes(slot: HTMLElement, data: Data, viewer: RouteViewer, range: RouteRange, state: MoneyRouteState, hideAmounts: boolean) {
  slot.innerHTML = `<section class="money-routes-head" aria-label="Pra onde foi o dinheiro?"><div><h3>Pra onde foi o dinheiro?</h3><p data-r-summary></p></div><button class="primary" type="button" data-r-toggle aria-expanded="false" aria-controls="money-routes-panel">Abrir mapa</button></section>
<section id="money-routes-panel" class="panel money-routes-panel" aria-labelledby="money-routes-title" hidden><header><h3 id="money-routes-title">Mapa de rotas</h3><div class="money-routes-controls"><div class="money-routes-tabs" role="group" aria-label="Escopo do mapa"><button type="button" data-r-home aria-pressed="true">Casa</button><button type="button" data-r-account aria-pressed="false">Por conta</button></div><select aria-label="Conta do mapa" data-r-select hidden></select></div></header><p class="fine" data-r-scope></p><div class="money-routes-chart" data-r-chart><svg aria-hidden="true"></svg><div class="money-routes-source" data-r-from></div><div class="money-routes-dest" data-r-to></div></div><div class="money-routes-selection" data-r-selection><div aria-live="polite" data-r-label></div><button type="button" class="secondary" data-r-details-button aria-controls="money-routes-details" aria-expanded="false">Ver lançamentos</button></div><ul class="money-routes-details" id="money-routes-details" hidden></ul></section>`;
  const find = <T extends Element = HTMLElement>(selector: string) => slot.querySelector<T>(selector)!;
  const getButton = (name: string) => find<HTMLButtonElement>(`[data-r-${name}]`);
  const open = getButton("toggle"), panel = find("#money-routes-panel");
  const summary = find("[data-r-summary]"), scopeText = find("[data-r-scope]");
  const select = find<HTMLSelectElement>("[data-r-select]");
  const home = getButton("home"), account = getButton("account"), chart = find("[data-r-chart]");
  const from = find("[data-r-from]"), to = find("[data-r-to]"), svg = find<SVGSVGElement>("svg");
  const selection = find("[data-r-selection]"), label = find("[data-r-label]");
  const tip = node("div"); tip.className = "money-routes-tip"; tip.hidden = true; tip.setAttribute("aria-hidden", "true"); chart.append(tip);
  const details = find("#money-routes-details"), showDetails = getButton("details-button");
  if (hideAmounts) {
    summary.textContent = "Valores ocultos nas suas preferências.";
    open.hidden = true;
    return () => {};
  }
  const available = routeAccounts(data, viewer);
  if (!available.some((item) => item.id === state.accountId)) state.accountId = available[0]?.id ?? "";
  select.replaceChildren(...available.map((item) => new Option(item.name, item.id)));
  select.value = state.accountId;
  account.disabled = !available.length;
  const household = moneyRoutes(data, viewer, range, { mode: "home" });
  summary.textContent = household.total ? `${brl(household.total)} em gastos da casa no período.` : "Veja os gastos da casa e as saídas das suas contas.";
  let diagram = household;
  let frame = 0;
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ribbons = () => svg.querySelectorAll<SVGPathElement>("path.ribbon");
  function highlight(glow = false) {
    ribbons().forEach((p) => p.classList.remove("peek"));
    ribbons().forEach((p) => p.classList.toggle("selected", p.dataset.group === state.group));
    to.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.group === state.group)));
    svg.querySelectorAll("path.flow").forEach((p) => p.remove());
    // Um brilho curto percorre a rota escolhida uma única vez (desligado com movimento reduzido).
    if (glow && !reduced()) {
      ribbons().forEach((p) => {
        if (p.dataset.group !== state.group) return;
        const f = p.cloneNode() as SVGPathElement;
        f.setAttribute("class", "flow"); f.removeAttribute("style");
        f.addEventListener("animationend", () => f.remove());
        svg.append(f);
      });
    }
  }
  function choose_group(key: string) { state.group = key; highlight(true); updateDetails(true); }
  function showTip(text: string, event: PointerEvent) {
    tip.textContent = text; tip.hidden = false;
    const box = chart.getBoundingClientRect();
    tip.style.left = `${Math.min(Math.max(event.clientX - box.left, 8), Math.max(8, box.width - 8))}px`;
    tip.style.top = `${event.clientY - box.top}px`;
  }
  function draw(animate: boolean) {
    if (!state.open || chart.hidden) return;
    const c = chart.getBoundingClientRect();
    if (!c.width || !c.height) return;
    svg.setAttribute("viewBox", `0 0 ${c.width} ${c.height}`);
    svg.replaceChildren();
    const left = Array.from(from.children);
    const right = Array.from(to.children);
    let n = 0;
    diagram.sources.forEach((source, i) => {
      const a = left[i].getBoundingClientRect();
      const mapped = diagram.groups.filter((g) => source.groups.has(g.key));
      mapped.forEach((g, j) => {
        const targetIdx = diagram.groups.indexOf(g), b = right[targetIdx].getBoundingClientRect();
        const x1 = a.right-c.left, x2=b.left-c.left, y1=a.top-c.top+a.height*(j+1)/(mapped.length+1), y2=b.top-c.top+b.height/2;
        const d = (x2-x1)*.47;
        const p = document.createElementNS(svgNS,"path");
        const curve = `M${x1},${y1} C${x1+d},${y1} ${x2-d},${y2} ${x2},${y2}`;
        const width = 1.4+34*source.groups.get(g.key)!/diagram.total;
        p.dataset.group = g.key; p.classList.add("ribbon"); p.setAttribute("fill","none"); p.setAttribute("stroke",palette[targetIdx%palette.length]);
        p.setAttribute("d",curve); p.setAttribute("stroke-width",String(width)); p.setAttribute("pathLength","1");
        if (animate) { p.classList.add("trace"); p.style.setProperty("--route-delay",`${Math.min(n++*27,160)}ms`); }
        svg.append(p);
        // Área de clique mais larga, invisível: passar o mouse mostra "origem → destino" e clicar escolhe a rota.
        const hit = document.createElementNS(svgNS,"path");
        hit.setAttribute("class","hit"); hit.setAttribute("fill","none"); hit.setAttribute("d",curve);
        hit.setAttribute("stroke-width",String(Math.max(width+8,18))); hit.setAttribute("stroke-linecap","round");
        hit.style.stroke = "transparent"; hit.style.opacity = "0";
        const text = `${source.origin.name} → ${g.label} · ${brl(source.groups.get(g.key)!)}`;
        const mine = () => Array.from(svg.querySelectorAll<SVGPathElement>("path.ribbon")).filter((r) => r.dataset.group === g.key);
        hit.addEventListener("pointerenter", (e) => { mine().forEach((r) => !r.classList.contains("selected") && r.classList.add("peek")); showTip(text, e as PointerEvent); });
        hit.addEventListener("pointermove", (e) => showTip(text, e as PointerEvent));
        hit.addEventListener("pointerleave", () => { tip.hidden = true; ribbons().forEach((r) => r.classList.remove("peek")); });
        hit.addEventListener("click", () => { tip.hidden = true; choose_group(g.key); });
        svg.append(hit);
      });
    });
    highlight();
  }
  function updateDetails(animate = false) {
    const group = diagram.groups.find((g) => g.key === state.group);
    selection.hidden = !group;
    details.hidden = !group || !state.details;
    showDetails.setAttribute("aria-expanded",String(state.details));
    showDetails.textContent = state.details ? "Ocultar lançamentos" : "Ver lançamentos";
    label.replaceChildren();details.replaceChildren();
    if (!group) return;
    label.append(node("strong",`${group.label} · ${brl(group.cents)}`),node("small",`${group.rows.length} ${group.rows.length === 1 ? "lançamento visível" : "lançamentos visíveis"}`));
    if (animate && !matchMedia("(prefers-reduced-motion: reduce)").matches)
      label.animate([{ opacity: .45, transform: "translateY(3px)" }, { opacity: 1, transform: "none" }], { duration: 150, easing: "ease-out" });
    if (state.details) {
      const rows = [...group.rows].sort((a,b)=>b.entry.date.localeCompare(a.entry.date));
      details.replaceChildren(...rows.map(({ entry, origin, cents }) => {
        const row=node("li"), meta=node("span");
        meta.append(node("b",entry.kind === "transfer" ? "Transferência" : entry.description || entry.category),node("small",`${entry.date.split("-").reverse().join("/")} · ${origin.name}`));
        row.append(meta,node("strong",brl(cents))); return row;
      }));
    }
  }
  function redraw(animate: boolean) {
    panel.hidden = !state.open;
    open.textContent = state.open ? "Fechar mapa" : "Abrir mapa";
    open.setAttribute("aria-expanded",String(state.open));
    if (!state.open) return;
    diagram = state.mode === "home" ? household : moneyRoutes(data,viewer,range,{mode:"account",accountId:state.accountId});
    home.setAttribute("aria-pressed",String(state.mode==="home"));
    account.setAttribute("aria-pressed",String(state.mode==="account"));
    select.hidden=state.mode!=="account";
    if (!diagram.groups.some((g)=>g.key===state.group)) state.group=diagram.groups[0]?.key ?? "";
    scopeText.textContent=diagram.groups.length
      ? state.mode==="home" ? `${brl(diagram.total)} em compras da casa, à vista ou no cartão. Pagar a fatura não conta a compra de novo.`
        : `${brl(diagram.total)} em saídas visíveis. Faturas, transferências e principal de dívidas têm rótulos próprios.`
      : "Nenhuma saída visível para este período.";
    chart.hidden = !diagram.groups.length;
    chart.dataset.single = String(diagram.groups.length === 1 && diagram.sources.length === 1);
    from.replaceChildren(...diagram.sources.map((s)=>{const e=node("div");e.append(node("span",s.origin.name),node("strong",brl(s.cents)));return e}));
    to.replaceChildren(...diagram.groups.map((g)=>{
      const b=node("button");b.type="button";b.dataset.group=g.key;b.append(node("span",g.label),node("strong",brl(g.cents)));
      b.onclick=()=>choose_group(g.key);
      b.onpointerenter=()=>ribbons().forEach((r)=>r.dataset.group===g.key&&!r.classList.contains("selected")&&r.classList.add("peek"));
      b.onpointerleave=()=>ribbons().forEach((r)=>r.classList.remove("peek"));
      return b;
    }));
    updateDetails();
    draw(animate);
  }
  function choose(mode: RouteScope["mode"]) {
    if(state.mode===mode) return;
    state.mode=mode;state.group="";state.details=false;redraw(true);
  }
  open.onclick=()=>{state.open=!state.open;redraw(true);};
  home.onclick=()=>choose("home");
  account.onclick=()=>choose("account");
  select.onchange=()=>{state.accountId=select.value;state.group="";state.details=false;redraw(true);};
  showDetails.onclick=()=>{state.details=!state.details;updateDetails(true);};
  const observer=typeof ResizeObserver==="undefined" ? null : new ResizeObserver(()=>{
    // Preserve the short opening animation when the initial resize notification lands.
    if (!state.open || chart.hidden) return;
    const bounds=chart.getBoundingClientRect();
    if(svg.getAttribute("viewBox")===`0 0 ${bounds.width} ${bounds.height}`)return;
    cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>draw(false));
  });
  observer?.observe(chart);
  redraw(false);
  return () => { observer?.disconnect(); cancelAnimationFrame(frame); };
}
