import "./style.css";
import "./design-family-blue.css";
import "./assistant.css";
import "./cards.css";
import "./feedback.css";
import "./account-statement.css";
import "./money-routes.css";
import "./detalhe-saldo.css";
import "./acompanhamento.css";
import "./contador.css";
import "./estilos.css";
import { mountMoneyRoutes, newRouteState, type MoneyRouteState } from "./money-routes.ts";
import { accountStatement, canViewAccountStatement, debtRemaining } from "./account-statement.ts";
import { assistantPlan, expectedIncome, type Allocation, type Obligation, type Simulation } from "./assistant.ts";
import { feedbackKinds, feedbackStatus, flushFeedbackQueue, listFeedback, sendFeedback, updateFeedback, type Feedback, type FeedbackKind, type FeedbackStatus } from "./feedback.ts";
import { FamilyAPI, entryChanges, type EntryChange } from "./api.ts";
import { parseStatement, statementFingerprint, type StatementRow } from "./statement-import.ts";
import {
  brl as formatBrl,
  today,
  metrics,
  invoice,
  monthPicture,
  invoiceInstallments,
  balance,
  forecast,
  recommendations,
  parseMoney,
  permissions,
  validIsoDate,
  cycleForDueMonth,
  cycleDueMonth,
  cycleDueDate,
  cycleClosingDate,
  invoiceTitle,
  invoiceDates,
  purchaseCycle,
  cycleChoices,
  similarEntries,
  monthName,
  invoiceMismatches,
  activeCards,
  negativeBalance,
  recurringLaunched,
  invoiceReturns,
  creditRef,
  type Data,
  type Entry,
  type EntryHistory,
  type Debt,
  type Permission,
  type Member,
  type Reminder,
} from "./model.ts";
import { dashboardWidgets, quickActions, defaultPreferences, type DashboardWidget, type QuickAction } from "./preferences.ts";
import {
  aplicarAparencia, comCor, corEscolhida, coresSugeridas, estiloInfo, estilos, lerAparencia, normalizarCor, normalizarEstilo,
  proximoEstilo, salvarAparencia, temaEfetivo, type Aparencia,
} from "./estilos.ts";
import { caminhoLinha, parteEntradas, serieSaldo } from "./detalhe-saldo.ts";
import { isTyping, keepView } from "./tela.ts";
import { comprasNoCartaoPorMes, comprometidoDoMes, dividasDoMes, gastosNoCartao, parcelamentosAtivos, proximasFaturas, resumoDoMes } from "./acompanhamento.ts";
import { conferirMes, explicarMes, type Grupo, type Pendencia, type Trecho } from "./contador.ts";
import {
  financialSeries,
  financialTotals,
  financialTotalsInRange,
  spendingGroups,
  spendingGroupsInRange,
  shiftDate,
  weekRange,
  weeklyFinancialSeries,
  type FlowPoint,
} from "./insights.ts";
import {
  addMonths,
  invoiceMonth,
  installmentAmount,
  parseBackup,
} from "../logic.ts";
const api = new FamilyAPI();
const root = document.querySelector<HTMLDivElement>("#app")!;
let authScreen: "login" | "forgot" | "reset" =
  new URLSearchParams(window.location.search).has("redefinir") ? "reset" : "login";
let page = "overview",
  month = today().slice(0, 7),
  weekAnchor = today(),
  overviewPeriod: "weekly" | "monthly" = "monthly",
  entryPeriod: "weekly" | "monthly" = "monthly",
  calendarSelectedDate = today(),
  calendarFilter: "all" | "reminder" | "due_date" = "all",
  newReminderKind: Reminder["kind"] = "reminder",
  notice = "",
  busy = false,
  filter = "",
  area = "all",
  owner = "all",
  status = "all",
  entryKind = "all",
  entryCategory = "all",
  entrySubcategory = "all",
  entryFiltersOpen = false,
  cardIdFilter = "all",
  cardOwnerFilter = "all",
  cardStatusFilter: "all" | "open" | "paid" = "all",
  analysisPeriod: "weekly" | "monthly" | "yearly" = "monthly",
  lastUpdatedAt: Date | null = null,
  editId = "",
  modal = "",
  categoryPresetCategory = "",
  importRows: Partial<Entry>[] = [];
let invoiceImportRows: Array<StatementRow & { duplicate: boolean }> = [];
let invoiceImportCardId = "";
let invoiceImportMonth = month;
// Mensagem de sucesso calculada durante o salvamento (ex.: em qual fatura a compra entrou).
let pendingNotice = "";
let selectedStatement = "";
// Simulação do Ajudante ("entrou dinheiro"): só na tela, nada é gravado.
let simAmount = "",
  simAccount = "";
// Relatos e correções
let feedbackItems: Feedback[] = [],
  feedbackOnline = true,
  feedbackKind: FeedbackKind = "problem",
  fixTarget = "";
let invoiceImportWarnings: string[] = [];
const esc = (v: unknown) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
const brl = (cents: number) => `<span class="private-amount">${formatBrl(cents)}</span>`;
const icon = (name: string) => {
  const paths: Record<string, string> = {
    overview: "M3 10.5 12 3l9 7.5 M5 9.5V21h14V9.5 M9 21v-7h6v7",
    entries: "M7 3h10l3 3v15H4V3z M8 10h8 M8 14h8 M8 18h5",
    cards: "M3 5h18v14H3z M3 9h18 M7 15h4",
    accounts: "M3 9l9-6 9 6 M4 21h16 M6 10v8 M12 10v8 M18 10v8",
    pantry: "M4 4h16v16H4z M4 12h16 M12 4v16",
    shopping: "M3 3h2l3 13h11l2-9H7 M9 21h1 M18 21h1",
    goals: "M12 3a9 9 0 1 0 9 9 M12 7a5 5 0 1 0 5 5 M12 12l9-9 M17 3h4v4",
    documents: "M7 3h9l4 4v14H4V3z M9 12l3-3 3 3 M12 9v9",
    reminders: "M12 8v4l3 2 M12 3a9 9 0 1 0 9 9 M12 3v2 M21 12h-2",
    calendar: "M7 3v3 M17 3v3 M4 9h16 M5 5h14a1 1 0 0 1 1 1v13H4V6a1 1 0 0 1 1-1z M8 13h2 M14 13h2 M8 17h2",
    family:
      "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 3a4 4 0 1 0 0 8 M17 4a4 4 0 0 1 0 7 M22 21v-2a4 4 0 0 0-3-4",
    settings:
      "M12 8a4 4 0 1 0 0 8 M12 3v2 M12 19v2 M3 12h2 M19 12h2 M5 5l2 2 M17 17l2 2 M5 19l2-2 M17 7l2-2",
    plus: "M12 5v14 M5 12h14",
    arrow: "M5 12h14 M13 6l6 6-6 6",
    logout: "M9 3H3v18h6 M10 12h11 M16 7l5 5-5 5",
    check: "M4 12l5 5L20 6",
    debt: "M5 3h14v18l-3-2-4 2-4-2-3 2z M8 8h8 M8 12h6",
    analysis: "M4 20V11 M10 20V5 M16 20v-8 M22 20v-13 M2 20h20",
    categories: "M4 5h16 M4 12h11 M4 19h16 M18 10l3 3-3 3",
    palette: "M12 3a9 9 0 1 0 0 18c1.2 0 2-.8 2-1.8 0-.6-.3-1-.6-1.4-.4-.4-.4-1.3.5-1.3H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3z M7.5 11.5h.01 M10 7.5h.01 M14.5 7.5h.01",
    accountant: "M6 3h12v18H6z M9 7h6 M9 12h.01 M12 12h.01 M15 12h.01 M9 16h.01 M12 16h.01 M15 16h.01",
    assistant: "M9 18h6 M10 21h4 M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z",
  };
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] ? `<path d="${paths[name]}"/>` : '<circle cx="12" cy="12" r="9"/>'}</svg>`;
};
const nav = [
  ["overview", "Início"],
  ["assistant", "Ajudante"],
  ["accountant", "Contador"],
  ["entries", "Dinheiro"],
  ["analysis", "Análises"],
  ["shopping", "Compras"],
  ["pantry", "Casa"],
  ["settings", "Perfil"],
  ["cards", "Cartões e faturas"],
  ["invoice-import", "Importar fatura"],
  ["calendar", "Calendário familiar"],
  ["reminders", "Avisos e lembretes"],
  ["accounts", "Contas e dívidas"],
  ["planning", "Planejamento"],
  ["goals", "Metas"],
  ["documents", "Comprovantes"],
  ["family", "Família e acesso"],
  ["categories", "Categorias"],
];
const primaryNav = new Set(["overview", "assistant", "accountant", "entries", "analysis", "shopping", "pantry", "settings"]);
const navButton = ([id, label]: string[]) => `<button type="button" class="nav-item ${page === id ? "active" : ""}" data-action="nav" data-page="${id}">${icon(id)}<span>${label}</span>${id === "shopping" && api.data!.shopping.some((s) => !s.bought) || (id === "reminders" || id === "calendar") && api.data!.reminders.some((r) => r.kind !== "post_it" && r.due_on && !r.completed && daysFromToday(r.due_on) <= 7) ? "<i></i>" : ""}</button>`;
function sidebarNav() {
  const primary = nav.filter(([id]) => primaryNav.has(id)).map(navButton).join("");
  const other = nav.filter(([id]) => !primaryNav.has(id)).map(navButton).join("");
  const expanded = !api.preferences.simple_mode || !primaryNav.has(page);
  return `${primary}<details class="sidebar-more" ${expanded ? "open" : ""}><summary>Mais seções</summary><div>${other}</div></details>`;
}
const names = (id: string) =>
  api.data?.members.find((m) => m.user_id === id)?.display_name || "Membro";
const admin = () => api.me?.role === "admin";
const own = (r: { owner_id: string }) => admin() || r.owner_id === api.userId;
const button = (action: string, label: string, kind = "primary", extra = "") =>
  `<button class="${kind}" type="button" data-action="${action}" ${extra}>${label}</button>`;
const opt = (value: unknown, label: unknown, current?: unknown) =>
  `<option value="${esc(value)}" ${value === current ? "selected" : ""}>${esc(label)}</option>`;
const accountOptions = (current?: string | null) =>
  opt("", "Sem conta vinculada", current) +
  api
    .data!.accounts.filter(own)
    .map((a) => opt(a.id, a.name, current))
    .join("");
const cardOptions = (current?: string | null) =>
  opt("", "Selecione um cartão", current) +
  api
    .data!.cards.filter((c) => own(c) && !c.archived_at)
    .map((c) => opt(c.id, c.name, current))
    .join("");
const commonCategories = [
  "Mercado", "Moradia", "Contas da casa", "Alimentação fora", "Transporte",
  "Saúde", "Educação", "Família e filhos", "Pets", "Vestuário",
  "Cuidados pessoais", "Lazer", "Assinaturas", "Impostos", "Salário",
  "Investimentos", "Dívidas", "Fatura", "Transferência", "Seguros",
  "Serviços domésticos", "Presentes e doações", "Taxas bancárias", "Outros",
];
const subcategorySuggestions: Record<string, string[]> = {
  Mercado: ["Supermercado", "Hortifruti", "Açougue", "Padaria", "Mercearia", "Feira"],
  Moradia: ["Aluguel", "Prestação", "Condomínio", "Manutenção", "Móveis"],
  "Contas da casa": ["Água", "Energia", "Gás", "Internet", "Telefone", "Limpeza"],
  "Alimentação fora": ["Restaurante", "Delivery", "Lanche", "Café"],
  Transporte: ["Combustível", "Aplicativo", "Transporte público", "Estacionamento", "Manutenção", "Pedágio"],
  Saúde: ["Consulta", "Exames", "Medicamentos", "Vacinas", "Dentista", "Terapia", "Plano de saúde", "Óculos", "Hospital", "Fisioterapia"],
  Educação: ["Mensalidade", "Material escolar", "Uniforme", "Curso", "Atividade"],
  "Família e filhos": ["Creche", "Cuidados infantis", "Fraldas", "Fórmula infantil", "Mesada", "Atividade infantil", "Presente", "Ajuda à família"],
  Pets: ["Ração", "Veterinário", "Medicamentos", "Banho e tosa", "Acessórios"],
  Vestuário: ["Roupas", "Calçados", "Acessórios"],
  "Cuidados pessoais": ["Cabelo", "Barbearia", "Higiene", "Cosméticos"],
  Lazer: ["Passeios", "Viagem", "Cinema", "Brinquedos", "Esporte"],
  Assinaturas: ["Streaming", "Aplicativos", "Serviços digitais"],
  Impostos: ["IPTU", "IPVA", "Taxas", "Multas"],
  Salário: ["Salário", "Benefício", "Reembolso", "Venda", "Renda extra"],
  Investimentos: ["Aporte", "Rendimento", "Resgate"],
  Dívidas: ["Empréstimo", "Financiamento", "Juros"],
  Fatura: ["Pagamento de cartão"],
  Transferência: ["Entre contas", "Retirada", "Depósito"],
  Seguros: ["Vida", "Residencial", "Automóvel", "Saúde"],
  "Serviços domésticos": ["Diarista", "Conserto", "Jardinagem", "Lavanderia"],
  "Presentes e doações": ["Aniversário", "Datas especiais", "Doação"],
  "Taxas bancárias": ["Tarifa", "Anuidade", "Juros", "Multa"],
  Outros: ["A confirmar"],
};
const categoryIsHidden = (category: string) => category.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase() === "maconha";
const sortCategoriesByUse = (categories: Iterable<string>) => {
  const counts = new Map<string, number>();
  for (const entry of api.data?.entries || []) {
    if (entry.kind === "expense" && entry.status !== "pending_review") counts.set(entry.category, (counts.get(entry.category) || 0) + 1);
  }
  const defaultOrder = new Map(commonCategories.map((category, index) => [category, index]));
  return Array.from(new Set(categories)).filter((category) => !!category && !categoryIsHidden(category))
    .sort((a, b) => (counts.get(b) || 0) - (counts.get(a) || 0) ||
      (defaultOrder.get(a) ?? 999) - (defaultOrder.get(b) ?? 999) || a.localeCompare(b, "pt-BR"));
};
const sortSubcategoriesByUse = (category: string, items: Iterable<string>) => {
  const counts = new Map<string, number>();
  for (const entry of api.data?.entries || []) {
    if (entry.kind === "expense" && entry.status !== "pending_review" && entry.category === category && entry.subcategory)
      counts.set(entry.subcategory, (counts.get(entry.subcategory) || 0) + 1);
  }
  const defaultOrder = new Map((subcategorySuggestions[category] || []).map((name, index) => [name, index]));
  return Array.from(new Set(items)).filter(Boolean).sort((a, b) =>
    (counts.get(b) || 0) - (counts.get(a) || 0) ||
    (defaultOrder.get(a) ?? 999) - (defaultOrder.get(b) ?? 999) || a.localeCompare(b, "pt-BR"));
};
const categoryOptions = (current: string) => {
  const categories = sortCategoriesByUse([
    ...commonCategories,
    ...(api.data?.category_presets || []).map((item) => item.category),
    ...(api.data?.entries || []).map((entry) => entry.category),
    ...(api.data?.recurring || []).map((entry) => entry.category),
  ]);
  if (current && categoryIsHidden(current)) categories.push(current);
  return categories.map((category) => opt(category, categoryIsHidden(category) ? `${category} · lançamento antigo` : category, current)).join("");
};
const subcategoriesFor = (category: string) => sortSubcategoriesByUse(category, [
  ...(api.data?.category_presets || []).filter((item) => item.category === category).map((item) => item.subcategory || ""),
  ...(subcategorySuggestions[category] || []),
  ...(api.data?.entries || []).filter((entry) => entry.category === category).map((entry) => entry.subcategory || ""),
]);
const subcategoryList = (category: string) => `<datalist id="subcategories">${subcategoriesFor(category).map((subcategory) => `<option value="${esc(subcategory)}"></option>`).join("")}</datalist>`;
const subcategoryChips = (category: string, selected = "") => subcategoriesFor(category).slice(0, 7)
  .map((item) => button("pick-subcategory", item, `subcategory-chip ${item === selected ? "selected" : ""}`, `data-value="${esc(item)}"`)).join("");
const quickGroceries = [
  ["Arroz", "pacote"], ["Feijão", "pacote"], ["Leite", "litro"],
  ["Ovos", "dúzia"], ["Pão", "pacote"], ["Café", "pacote"],
  ["Banana", "kg"], ["Frango", "kg"], ["Óleo", "garrafa"],
  ["Papel higiênico", "pacote"], ["Detergente", "unidade"], ["Sabão em pó", "pacote"],
] as const;
const daysFromToday = (date: string) => Math.floor(
  (Date.parse(`${date}T12:00:00Z`) - Date.parse(`${today()}T12:00:00Z`)) / 86400000,
);
const reminderTiming = (date: string) => {
  const days = daysFromToday(date);
  return days < 0 ? `Atrasado há ${Math.abs(days)} dia(s)` : days === 0 ? "Hoje" : days === 1 ? "Amanhã" : `Em ${days} dias`;
};
const nextReminderDate = (reminder: Reminder & { due_on: string }) => {
  if (reminder.recurrence === "weekly")
    return new Date(Date.parse(`${reminder.due_on}T00:00:00Z`) + 7 * 86400000).toISOString().slice(0, 10);
  const months = reminder.recurrence === "yearly" ? 12 : 1;
  const targetMonth = addMonths(reminder.due_on.slice(0, 7), months);
  const [year, month] = targetMonth.split("-").map(Number);
  const day = Number(reminder.due_on.slice(8, 10));
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${targetMonth}-${String(Math.min(day, last)).padStart(2, "0")}`;
};
const reminderDatesInMonth = (reminder: Reminder, monthKey: string) => {
  if (!reminder.due_on || reminder.kind === "post_it") return [];
  const dates: string[] = [];
  const [year, monthNumber] = monthKey.split("-").map(Number);
  const start = `${monthKey}-01`;
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const end = `${monthKey}-${String(lastDay).padStart(2, "0")}`;
  let date = reminder.due_on;
  if (reminder.recurrence === "once") return date >= start && date <= end ? [date] : [];
  if (reminder.recurrence === "monthly" || reminder.recurrence === "yearly") {
    const [dueYear, dueMonth] = reminder.due_on.slice(0, 7).split("-").map(Number);
    if (reminder.recurrence === "yearly" && (dueMonth !== monthNumber || dueYear > year)) return [];
    if (reminder.recurrence === "monthly" && reminder.due_on.slice(0, 7) > monthKey) return [];
    const day = Number(reminder.due_on.slice(8, 10));
    const actual = Math.min(day, lastDay);
    date = `${monthKey}-${String(actual).padStart(2, "0")}`;
    return date >= reminder.due_on ? [date] : [];
  }
  while (date < start) date = new Date(Date.parse(`${date}T00:00:00Z`) + 7 * 86400000).toISOString().slice(0, 10);
  while (date <= end) {
    dates.push(date);
    date = new Date(Date.parse(`${date}T00:00:00Z`) + 7 * 86400000).toISOString().slice(0, 10);
  }
  return dates;
};
const field = (_name: string, label: string, input: string, wide = false) =>
  `<label class="${wide ? "wide" : ""}"><span>${label}</span>${input}</label>`;
const input = (name: string, type = "text", value: unknown = "", extra = "") =>
  `<input name="${name}" type="${type}" value="${esc(value)}" ${extra}>`;
const moneyInput = (name: string, value: unknown = "") =>
  input(name, "text", value, 'inputmode="decimal" placeholder="0,00"');
const empty = (text: string, action?: string) =>
  `<div class="empty"><span class="empty-icon">${icon(page)}</span><h3>${text}</h3><p>Um passo de cada vez. Comece com o que você já sabe.</p>${action ? button(action, "Adicionar agora") : ""}</div>`;
const formEnd = (label = "Salvar") =>
  `<div class="form-actions wide"><button class="secondary" type="button" data-action="close">Cancelar</button><button class="primary" type="submit" ${busy ? "disabled" : ""}>${busy ? "Salvando…" : label}</button></div>`;
const share = (collection: string, r: { id: string; shared: boolean; owner_id?: string; area?: string }) => {
  const isOwner = r.owner_id === api.userId;
  const canToggle = admin() && !(collection === "entries" && !isOwner && r.area === "personal") ||
    (!admin() && collection === "entries" && isOwner && r.area === "personal");
  if (canToggle) {
    const label = collection === "entries" && !admin()
      ? r.shared ? "Compartilhado" : "Compartilhar com a família"
      : r.shared ? "Compartilhado" : "Privado";
    return button(
      "share",
      label,
      collection === "entries" && !admin() ? (r.shared ? "badge shared" : "secondary") : r.shared ? "badge shared" : "badge private",
      `data-table="${collection}" data-id="${esc(r.id)}" data-shared="${r.shared}" aria-label="${r.shared ? "Remover compartilhamento" : "Compartilhar com a família"}"`,
    );
  }
  const label = collection === "entries" && r.area === "household"
    ? "Gasto da casa"
    : r.shared ? "Compartilhado" : "Seu registro";
  return `<span class="badge ${r.shared ? "shared" : "private"}">${label}</span>`;
};
const deleteButton = (table: string, id: string) =>
  button(
    "delete",
    "Excluir",
    "text-button danger",
    `data-table="${table}" data-id="${esc(id)}"`,
  );
function login() {
  return `<main class="login"><section class="login-story"><a class="brand"><span class="brand-mark">${icon("overview")}</span>Financeiro<span>360</span></a><div class="story-content"><span class="eyebrow">SUA CASA. SEU EQUILÍBRIO.</span><h1>Cuide do dinheiro.<br><em>Viva melhor em família.</em></h1><p>Finanças organizadas, uma despensa planejada e mais tranquilidade para o que realmente importa.</p><div class="story-cards"><article><span>${icon("cards")}</span><strong>Tudo no lugar</strong><small>Gastos, faturas e comprovantes</small></article><article><span>${icon("family")}</span><strong>Privacidade com controle</strong><small>Cada pessoa vê o que deve ver</small></article><article><span>${icon("pantry")}</span><strong>Uma casa mais inteligente</strong><small>Menos desperdício, compras melhores</small></article></div></div><small>Organização começa com pequenos hábitos.</small></section><section class="login-form"><div class="welcome-mark">${icon("overview")}</div><span class="eyebrow">BEM-VINDO À SUA CASA</span><h2>Vamos organizar o dia?</h2><p>Acesse seu espaço seguro da família.</p>${notice ? `<div class="notice" role="alert">${esc(notice)}</div>` : ""}<form id="login-form">${field("email", "Seu e-mail", input("email", "email", "", 'autocomplete="username" required'))}${field("password", "Sua senha", input("password", "password", "", 'autocomplete="current-password" required'))}<button class="primary full" type="submit" ${busy ? "disabled" : ""}>${busy ? "Entrando…" : "Entrar no meu painel"} ${icon("arrow")}</button></form><div class="form-actions">${button("forgot-password", "Esqueci minha senha", "text-button")}</div><div class="divider"><span>CONHEÇA O APP</span></div>${button("demo", "Explorar demonstração", "secondary full")}<p class="fine">A demonstração usa dados fictícios e não guarda informações. Para acessar seus dados reais, use a conta cadastrada pelo administrador.</p></section></main>`;
}
function authRecoveryView() {
  const reset = authScreen === "reset";
  return `<main class="login"><section class="login-form"><div class="welcome-mark">${icon("settings")}</div><span class="eyebrow">ACESSO SEGURO</span>
    <h2>${reset ? "Definir nova senha" : "Recuperar minha senha"}</h2>
    <p>${reset ? "Digite a nova senha após abrir o link enviado por e-mail." : "Informe o e-mail da conta. Se ele estiver cadastrado, você receberá um link de recuperação."}</p>
    ${notice ? `<div class="notice" role="alert">${esc(notice)}</div>` : ""}
    ${reset ? `<form id="recovery-password-form">
      ${field("password", "Nova senha", input("password", "password", "", 'autocomplete="new-password" minlength="8" required'))}
      ${field("confirm", "Repita a senha", input("confirm", "password", "", 'autocomplete="new-password" minlength="8" required'))}
      <button class="primary full" type="submit" ${busy ? "disabled" : ""}>Salvar nova senha</button></form>`
    : `<form id="recovery-email-form">
      ${field("email", "E-mail cadastrado", input("email", "email", "", 'autocomplete="email" required'))}
      <button class="primary full" type="submit" ${busy ? "disabled" : ""}>Enviar link de recuperação</button></form>`}
    ${button("back-login", "Voltar ao login", "secondary full")}</section></main>`;
}
function quickPanel() {
  const allowed: Record<QuickAction, boolean> = { expense: api.allowed("entries"), cards: true, shopping: true, pantry: true };
  const visible = api.preferences.quick_actions.filter((id) => id !== "expense" && allowed[id]);
  return visible.length ? `<nav class="quick-panel" aria-label="Seus atalhos">${visible.map((id) => button("nav", actionNames[id], "secondary", `data-page="${id === "cards" ? "cards" : id === "shopping" ? "shopping" : "pantry"}"`)).join("")}</nav>` : "";
}
const dateShort = (date: string) => date.split("-").reverse().join("/");
function selectedRange(period: "weekly" | "monthly") {
  if (period === "weekly") return weekRange(weekAnchor);
  const lastDay = new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate();
  return { start: `${month}-01`, end: `${month}-${String(lastDay).padStart(2, "0")}` };
}
function rangeLabel(period: "weekly" | "monthly") {
  if (period === "weekly") {
    const range = weekRange(weekAnchor);
    return `Semana de ${dateShort(range.start)} a ${dateShort(range.end)}`;
  }
  return new Date(`${month}-01T12:00:00Z`).toLocaleDateString("pt-BR", {
    month: "long", year: "numeric", timeZone: "UTC",
  });
}
function periodControls(period: "weekly" | "monthly", compact = false, target: "overview" | "entries" | "analysis" = "overview") {
  const isWeek = period === "weekly";
  const action = target === "analysis" ? "analysis-range-period" : `${target}-period`;
  return `<div class="range-controls ${compact ? "compact" : ""}"><div class="period-switch" role="group" aria-label="Período dos gastos">${button(action, "Semana", isWeek ? "active" : "", 'data-period="weekly" aria-pressed="' + isWeek + '"')}${button(action, "Mês", !isWeek ? "active" : "", 'data-period="monthly" aria-pressed="' + !isWeek + '"')}</div><div class="range-navigation">${button(`${target}-period-shift`, "‹", "secondary", 'data-step="-1" aria-label="Período anterior"')}${button(`${target}-period-current`, isWeek ? "Esta semana" : "Este mês", "text-button")}${button(`${target}-period-shift`, "›", "secondary", 'data-step="1" aria-label="Próximo período"')}</div><strong class="range-label">${esc(rangeLabel(period))}</strong></div>`;
}
/** Avisa, sem bloquear, quando o saldo conhecido da conta usada fica negativo. */
function warnNegativeBalance(accountId: string) {
  const low = api.data ? negativeBalance(api.data, accountId) : null;
  if (!low) return;
  const warning = `Atenção: o saldo conhecido de ${low.account.name} ficou ${api.preferences.hide_values ? "negativo" : `em ${formatBrl(low.value)}`}. Confira se saiu mesmo dessa conta ou atualize o saldo.`;
  pendingNotice = pendingNotice ? `${pendingNotice} ${warning}` : warning;
}
/** Plano do Ajudante com as dívidas que a pessoa administra. */
const planFor = (data: Data, simulation?: Simulation) =>
  assistantPlan({ ...data, debts: data.debts.filter(own) }, today(), simulation ? { simulation } : {});
/** Início: mesmas regras do Ajudante, para as duas telas nunca discordarem sobre atraso. */
function overdueInsight(data: Data) {
  const plan = planFor(data);
  const late = [...plan.obligations, ...plan.stale].filter((item) => item.overdue);
  const total = late.reduce((sum, item) => sum + item.amount_cents, 0);
  const cards = late.filter((item) => item.kind === "card").length;
  const others = late.length - cards;
  const parts = [cards ? `${cards} fatura${cards > 1 ? "s" : ""} de cartão` : "", others ? `${others} conta${others > 1 ? "s" : ""}` : ""].filter(Boolean).join(" e ");
  const open = button("nav", "Conferir no Ajudante", "text-button", 'data-page="assistant"');
  const lateCard = late.length ? `<article class="insight warning"><span>${icon("calendar")}</span><div><strong>${parts} sem pagamento registrado</strong><p>${brl(total)} já venceram. Se já pagou, é só anotar.</p>${open}</div></article>` : "";
  const fixedCard = plan.unconfirmed.length ? `<article class="insight warning"><span>${icon("calendar")}</span><div><strong>${plan.unconfirmed.length} despesa(s) fixa(s) sem registro</strong><p>O dia passou e ninguém anotou: ${brl(plan.unconfirmed.reduce((sum, item) => sum + item.amount_cents, 0))}.</p>${open}</div></article>` : "";
  return lateCard + fixedCard || `<article class="insight"><span>${icon("check")}</span><div><strong>Sem vencimentos atrasados</strong><p>Os registros visíveis estão em dia.</p></div></article>`;
}
function nextMonthEstimate(data: Data, nextMonth: string) {
  const known = monthPicture(data, nextMonth);
  const recurring = data.recurring.filter((item) => item.kind !== "income" && item.start_month <= nextMonth &&
    !recurringLaunched(data.entries, item.id, nextMonth));
  const debts = dividasDoMes(data, data.debts.filter(own), nextMonth);
  const cardInvoices = activeCards(data).map((card) => {
    const cycles = [nextMonth, addMonths(nextMonth, -1)].filter((cycle) =>
      (card.due_day <= card.closing_day ? addMonths(cycle, 1) : cycle) === nextMonth);
    const amount = cycles.reduce((sum, cycle) => sum + invoice(data, card, cycle).remaining, 0);
    return { card, amount };
  }).filter((item) => item.amount > 0);
  return { total: known.due + recurring.reduce((sum, item) => sum + item.amount_cents, 0) + debts.dividasCents,
    income: expectedIncome(data, `${addMonths(nextMonth, -1)}-01`, `${nextMonth}-31`).filter((item) => item.due.startsWith(nextMonth)),
    cash: known.cashDue, cards: cardInvoices, recurring, debts: debts.dividas, debtCents: debts.dividasCents };
}
function recentActivity() {
  const data = api.data!;
  if (admin()) {
    const events = data.audit.filter((item) => item.table_name === "fin_entries" && item.record_id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 6);
    if (events.length) return `<div class="activity-list">${events.map((event) => {
      const entry = data.entries.find((item) => item.id === event.record_id);
      const action = event.action === "INSERT" ? "Lançamento adicionado" : event.action === "UPDATE" ? "Lançamento alterado" : "Lançamento removido";
      return `<article class="activity-row"><div><strong>${esc(entry?.description || action)}</strong><small>${entry ? `${esc(names(event.actor_id))} alterou · pertence a ${esc(names(entry.owner_id))} · compra em ${dateShort(entry.date)}` : action} · registrado ${new Date(event.created_at).toLocaleString("pt-BR")}</small></div>${entry ? button("open-entry-month", "Ver lançamento", "text-button", `data-id="${entry.id}"`) : ""}</article>`;
    }).join("")}</div>`;
  }
  const entries = [...data.entries].sort((a, b) => (b.updated_at || b.created_at || "").localeCompare(a.updated_at || a.created_at || "")).slice(0, 6);
  if (!entries.length) return '<p class="fine">Seus lançamentos recentes aparecerão aqui.</p>';
  return `<div class="activity-list">${entries.map((entry) => {
    const changed = entry.updated_at || entry.created_at;
    return `<article class="activity-row"><div><strong>${esc(entry.description)}</strong><small>Compra em ${dateShort(entry.date)} · registrado ${changed ? new Date(changed).toLocaleString("pt-BR") : "sem data"}</small></div>${button("open-entry-month", "Ver lançamento", "text-button", `data-id="${entry.id}"`)}</article>`;
  }).join("")}</div>`;
}
function categoryDonut(groups: Array<{ name: string; total: number }>, spending: number) {
  if (spending <= 0 || !groups.length) return "";
  let offset = 0;
  const stops = groups.slice(0, 5).map((group, index) => {
    const percent = Math.max(0, Math.min(100 - offset, 100 * Math.max(0, group.total) / spending));
    const start = offset;
    offset += percent;
    return `var(--chart-${index}) ${start.toFixed(3)}% ${offset.toFixed(3)}%`;
  });
  stops.push(`#e6edf7 ${offset.toFixed(3)}% 100%`);
  return `<div class="f360-category-summary"><div class="f360-donut" role="img" aria-label="Distribuição dos gastos por categoria" style="background:conic-gradient(${stops.join(",")})"><div class="f360-donut-center"><span>Total em gastos</span><strong>${brl(spending)}</strong></div></div><p>As cores representam as principais categorias. Os demais gastos aparecem em cinza.</p></div>`;
}
function adminFinancialNotes() {
  // Private inbox: the server returns only this administrator's records.
  if (!admin()) return "";
  const notes = api.privateNotes.filter((note) =>
    !note.done_at && note.text.startsWith("[FIN-CELULAR-SANTANDER-2026-10-08]"));
  if (!notes.length) return "";
  return `<aside class="panel f360-admin-finance-reminder" role="note">
    <div class="f360-admin-reminder-heading"><strong>${icon("reminders")} Conferir repasse do celular</strong><small>Somente administrador</small></div>
    ${notes.map((note) => `<p>${esc(note.text.replace("[FIN-CELULAR-SANTANDER-2026-10-08]", "").trim())}</p>`).join("")}
  </aside>`;
}
function summary() {
  const data = api.data!;
  const monthly = metrics(data, month);
  const range = selectedRange(overviewPeriod);
  const periodTotals = overviewPeriod === "weekly"
    ? financialTotalsInRange(data.entries, range.start, range.end)
    : financialTotals(data.entries, month);
  const groups = overviewPeriod === "weekly"
    ? spendingGroupsInRange(data, range.start, range.end)
    : spendingGroups(data, month);
  const monthName = new Date(`${month}-01T12:00:00Z`).toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });
  const previousMonth = addMonths(month, -1);
  const previousRange = overviewPeriod === "weekly"
    ? weekRange(shiftDate(weekAnchor, -7))
    : selectedRange("monthly");
  const previousTotals = overviewPeriod === "weekly"
    ? financialTotalsInRange(data.entries, previousRange.start, previousRange.end)
    : financialTotals(data.entries, previousMonth);
  const previousSpending = previousTotals.spending;
  const trend = previousSpending ? Math.round((periodTotals.spending - previousSpending) / previousSpending * 100) : null;
  const accountBalances = data.accounts.filter((account) => canViewAccountStatement(account, statementViewer())).map((account) => balance(data, account)).filter((value): value is number => value !== null);
  const knownBalance = accountBalances.reduce((sum, value) => sum + value, 0);
  const pendingReviews = data.entries.filter((entry) => entry.status === "pending_review").length;
  const urgentReminders = data.reminders.filter((item) => item.kind !== "post_it" && item.due_on && !item.completed && daysFromToday(item.due_on) <= 7)
    .sort((x, y) => x.due_on!.localeCompare(y.due_on!));
  const lowPantry = data.pantry.filter((item) => {
    const estimate = forecast(item);
    return estimate.stock <= item.minimum || estimate.days !== null && estimate.days < 7;
  });
  const householdPercent = data.home.budget_cents ? Math.min(100, Math.round(monthly.home / data.home.budget_cents * 100)) : 0;
  const nextMonth = addMonths(month, 1);
  const nextLabel = new Date(`${nextMonth}-01T12:00:00Z`).toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });
  const estimate = nextMonthEstimate(data, nextMonth);
  const trendLabel = overviewPeriod === "weekly" ? "em relação à semana anterior" : "em relação ao mês anterior";
  const points = overviewPeriod === "weekly" ? weeklyFinancialSeries(data, weekAnchor) : financialSeries(data, month, "monthly").slice(-6);
  return `<section class="overview-heading"><div><span class="eyebrow">VISÃO DA FAMÍLIA</span><h2>Acompanhe seu dinheiro.</h2><p>${overviewPeriod === "weekly" ? `Gastos de ${esc(rangeLabel("weekly"))}` : `Valores de ${esc(monthName)}`}. Só aparecem os registros permitidos para sua conta.</p></div>${button("nav", "Ver análises", "secondary", 'data-page="analysis"')}</section>
  ${periodControls(overviewPeriod)}
  <div class="money-routes" data-money-routes></div>
  ${adminFinancialNotes()}
  ${accountsAtLogin(data)}
  <section class="overview-hero"><div><span class="eyebrow">${overviewPeriod === "weekly" ? "GASTOS DESTA SEMANA" : "GASTOS LANÇADOS NO MÊS"}</span><strong>${brl(periodTotals.spending)}</strong><p>Compras pelo valor total, inclusive no cartão. Pagamentos são mostrados separadamente.</p><span class="overview-trend">${trend === null ? "Sem dados para comparar com o período anterior" : `${trend > 0 ? "↑" : trend < 0 ? "↓" : "="} ${Math.abs(trend)}% ${trendLabel}`}</span></div><div class="overview-hero-art" aria-hidden="true"><span></span><span></span><span></span><span></span></div></section>
  <div class="cash-summary" aria-label="Dinheiro recebido e pago no período"><article class="cash-tile cash-received"><span>${icon("accounts")} Entrou nas contas</span><strong>${brl(periodTotals.received)}</strong><small>Receitas confirmadas</small></article><article class="cash-tile cash-paid"><span>${icon("entries")} Saiu das contas</span><strong>${brl(periodTotals.paid)}</strong><small>Pagamentos confirmados, inclusive faturas</small></article></div>
  <section class="quick-create"><div><span class="eyebrow">REGISTRE EM SEGUNDOS</span><h3>O que aconteceu agora?</h3></div><div class="quick-create-actions">${api.allowed("entries") ? (api.preferences.quick_actions.includes("expense") ? button("quick-expense", `${icon("plus")} Gasto rápido`, "primary") : "") + button("add-entry", "Mais detalhes", "secondary") + button("add-income", `${icon("accounts")} Receita`, "secondary") + button("add-payable", `${icon("calendar")} Conta a pagar`, "secondary") + button("transfer", `${icon("arrow")} Transferência`, "secondary") : ""}</div></section>${quickPanel()}
  <div class="overview-status"><article><span>A pagar neste mês</span><strong>${brl(comprometidoDoMes(data, data.debts.filter(own), month).total)}</strong><small>Contas pendentes, faturas e parcelas de dívidas</small></article><article><span>Saldo conhecido em contas</span><strong>${accountBalances.length ? brl(knownBalance) : "Ainda não informado"}</strong><small>${accountBalances.length} conta(s) com saldo visível</small></article><article><span>Para conferir</span><strong>${pendingReviews}</strong><small>Lançamentos fora dos totais até confirmar</small></article></div>
  ${data.home.budget_cents ? `<section class="budget-strip"><div><span>Orçamento do lar</span><strong>${brl(monthly.home)} de ${brl(data.home.budget_cents)}</strong></div><div class="bar"><b style="width:${householdPercent}%"></b></div><small>${householdPercent}% usado pelos gastos visíveis da casa</small></section>` : ""}
  ${urgentReminders.length ? `<section class="overview-alert"><span>${icon("reminders")}</span><div><strong>${urgentReminders.length} aviso(s) próximos</strong><p>${urgentReminders.slice(0, 2).map((item) => `${esc(item.title)} · ${reminderTiming(item.due_on!)}`).join("<br>")}</p></div>${button("nav", "Abrir calendário", "text-button", 'data-page="calendar"')}</section>` : ""}
  <div class="overview-chart">${flowChart(points, overviewPeriod === "weekly" ? "Entradas e saídas · dia a dia" : "Entradas e saídas · últimos 6 meses")}${button("nav", "Explorar semanas e meses", "text-button", 'data-page="analysis"')}</div>
  ${overviewTrack(data, month, overviewPeriod === "monthly")}
  <section class="panel next-forecast"><div class="panel-title"><div><span class="eyebrow">PREVISÃO CONHECIDA</span><h3>Próximo mês · ${esc(nextLabel)}</h3></div><strong>${brl(estimate.total)}</strong></div><p>Contas pendentes, faturas previstas, parcelas de dívidas e despesas fixas ainda não geradas. Gastos variáveis que não foram lançados não entram nesta estimativa.</p><div class="forecast-sources"><span>Contas pendentes <strong>${brl(estimate.cash)}</strong></span><span>Faturas de cartão <strong>${brl(estimate.cards.reduce((sum, item) => sum + item.amount, 0))}</strong></span><span>Parcelas de dívidas <strong>${brl(estimate.debtCents)}</strong></span><span>Despesas fixas não geradas <strong>${brl(estimate.recurring.reduce((sum, item) => sum + item.amount_cents, 0))}</strong></span>${estimate.income.length ? `<span>Dinheiro previsto para entrar <strong class="positive">${brl(estimate.income.reduce((sum, item) => sum + item.amount_cents, 0))}</strong></span>` : ""}</div><details><summary>Ver de onde vem a previsão</summary><div class="activity-list">${estimate.income.map((item) => `<p class="detail-line">${esc(item.title)} · entra ${dateShort(item.due)} <strong class="positive">+${brl(item.amount_cents)}</strong></p>`).join("")}${estimate.cards.map(({ card, amount }) => `<p class="detail-line">${esc(card.name)} · fatura que vence no próximo mês <strong>${brl(amount)}</strong></p>`).join("")}${data.entries.filter((entry) => entry.kind === "expense" && entry.payment === "cash" && entry.status === "pending" && (entry.due_date || entry.date).startsWith(nextMonth)).map((entry) => `<p class="detail-line">${esc(entry.description)} · vence ${dateShort(entry.due_date || entry.date)} <strong>${brl(entry.amount_cents)}</strong></p>`).join("")}${estimate.debts.map((item) => `<p class="detail-line">${esc(item.debt.name)}${item.number ? ` · parcela ${item.number} de ${item.total}` : ""} · vence ${dateShort(item.date)} <strong>${brl(item.cents)}</strong></p>`).join("")}${estimate.recurring.map((item) => `<p class="detail-line">${esc(item.name)} · previsão dia ${item.day} <strong>${brl(item.amount_cents)}</strong></p>`).join("") || ""}</div>${estimate.total ? "" : '<p class="fine">Ainda não há contas, faturas ou despesas fixas cadastradas para esse mês.</p>'}</details></section>
  <div class="dashboard-grid"><section class="panel" data-widget="categories"><div class="panel-title"><div><span class="eyebrow">ONDE FOI GASTO</span><h3>Principais categorias · ${overviewPeriod === "weekly" ? "semana" : "mês"}</h3></div>${button("nav", "Ver detalhes", "text-button", 'data-page="analysis"')}</div>${groups.length ? `<div class="category-chart">${categoryDonut(groups, periodTotals.spending)}${groups.slice(0, 5).map((group, index) => `<div class="category-row"><span><i style="background:var(--chart-${index % 5})"></i>${esc(group.name)}</span><strong>${brl(group.total)}</strong><div class="bar"><b style="width:${periodTotals.spending ? Math.round(group.total / periodTotals.spending * 100) : 0}%;background:var(--chart-${index % 5})"></b></div></div>`).join("")}</div>` : '<p class="fine">Sem gastos neste período. Tente outra semana ou mês.</p>'}</section><section class="panel intelligence" data-widget="insights"><div class="panel-title"><div><span class="eyebrow">PRECISA DE ATENÇÃO</span><h3>Próximos passos</h3></div></div>${overdueInsight(data)}<article class="insight"><span>${icon("pantry")}</span><div><strong>${lowPantry.length ? `${lowPantry.length} produto(s) para repor` : "Despensa em ordem"}</strong><p>${lowPantry.length ? lowPantry.slice(0, 3).map((item) => esc(item.name)).join(", ") : "O estoque cadastrado não pede reposição agora."}</p></div></article></section><section class="panel wide-panel" data-widget="recent"><div class="panel-title"><div><span class="eyebrow">ATIVIDADE RECENTE</span><h3>O que mudou por último</h3></div>${button("nav", "Ver lançamentos", "text-button", 'data-page="entries"')}</div>${recentActivity()}</section></div><p class="fine overview-footnote">${lastUpdatedAt ? `Dados atualizados às ${lastUpdatedAt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}. ` : ""}Os valores semanais seguem de segunda a domingo. Valores recebidos, pagos e gastos são separados; transferências não são receita nem despesa.</p>`;
}
function entryList(rows: Entry[]) {
  if (!rows.length) return empty("Nenhum lançamento por aqui", "add-entry");
  const kindNames: Record<Entry["kind"], string> = {
    expense: "Gasto", income: "Receita", card_payment: "Fatura paga",
    transfer: "Transferência", debt_payment: "Empréstimo pago",
    card_refund: "Estorno", card_credit: "Sobra de fatura",
  };
  return `<div class="records">${rows.map((entry) => {
    const card = entry.card_id ? api.data!.cards.find((item) => item.id === entry.card_id) : undefined;
    const invoiceMonthLabel = entry.kind === "expense" && entry.payment === "card" && card
      ? entry.first_invoice_month || invoiceMonth(entry.date, card.closing_day) : null;
    const canManage = (admin() || own(entry)) && api.allowed("entries");
    const entryActions = `${share("entries", entry)}${invoiceMonthLabel && card ? button("entry-invoice", `Ver ${invoiceTitle(card, invoiceMonthLabel).replace("Fatura", "fatura")}`, "text-button", `data-id="${entry.id}"`) : ""}${canManage && expenseNeedsBankLink(entry) ? button("link-expense-account", "Vincular conta", "text-button", `data-id="${esc(entry.id)}"`) : ""}${canManage && entry.kind !== "card_credit" ? button("edit-entry", "Editar lançamento", "text-button", `data-id="${entry.id}"`) : ""}${entry.updated_at ? button("entry-history", "Ver alterações", "text-button", `data-id="${entry.id}"`) : ""}${entry.status === "pending_review" && canManage ? button("confirm-entry", "Confirmar lançamento", "text-button", `data-id="${entry.id}"`) : ""}${canManage ? deleteButton("entries", entry.id) : ""}`;
    const state = entry.status === "pending_review" ? "Em revisão" : entry.payment === "card" ? (entry.kind === "expense" ? "No cartão" : "Abate da fatura") : entry.status === "pending" ? (entry.kind === "income" ? "A receber" : "A pagar") : "Confirmado";
    return `<article class="record money-record"><span class="record-icon ${entry.kind === "income" || entry.kind === "card_refund" ? "income" : entry.kind === "expense" ? "expense" : "movement"}">${icon(entry.payment === "card" ? "cards" : entry.kind === "income" ? "accounts" : "entries")}</span><div class="record-info"><div class="record-title-line"><strong>${esc(entry.description)}</strong><span class="record-kind">${kindNames[entry.kind]}</span></div><small>${entry.date.split("-").reverse().join("/")}${entry.payee ? ` · ${esc(entry.payee)}` : ""} · ${esc(entry.category)}${entry.subcategory ? ` / ${esc(entry.subcategory)}` : ""}${invoiceMonthLabel ? ` · ${esc(card!.name)} (${invoiceMonthLabel.split("-").reverse().join("/")})` : ""}</small><span class="record-owner">${esc(names(entry.owner_id))} · ${{ household: "Casa", personal: "Pessoal", business: "Empresa" }[entry.area]}</span></div><div class="record-value"><strong class="${entry.kind === "income" || entry.kind === "card_refund" ? "positive" : entry.kind === "expense" ? "negative" : ""}">${entry.kind === "income" || entry.kind === "card_refund" ? "+" : entry.kind === "expense" ? "−" : ""}${brl(entry.amount_cents)}</strong><small class="record-state ${entry.status}">${state}${entry.installments > 1 ? ` · ${entry.installments}x` : ""}${entry.invoice_debt ? " · dívida antiga" : ""}</small></div>${entry.status === "pending" && entry.payment !== "card" && canManage && api.allowed("payments") ? button("paid", entry.kind === "income" ? "Já recebi" : "Marcar pago", "secondary record-pay", `data-id="${entry.id}"`) : ""}<details class="record-menu"><summary aria-label="Opções de ${esc(entry.description)}">•••</summary><div class="record-menu-pop">${entryActions}</div></details></article>`;
  }).join("")}</div>`;
}
function flowChart(points: FlowPoint[], title: string) {
  const peak = Math.max(1, ...points.flatMap((point) => [point.received, point.paid]));
  return `<section class="panel flow-chart-panel"><div class="panel-title"><div><span class="eyebrow">DINHEIRO EM MOVIMENTO</span><h3>${esc(title)}</h3></div><div class="flow-legend"><span><i class="legend-in"></i>Recebido</span><span><i class="legend-out"></i>Pago</span></div></div><div class="flow-chart-scroll"><div class="flow-chart" role="img" aria-label="Comparação entre valores recebidos e pagos por período">${points.map((point) => `<div class="flow-column"><div class="flow-bars"><span class="flow-bar flow-bar-in" style="height:${point.received ? Math.max(3, Math.round(point.received / peak * 100)) : 0}%" title="${esc(point.label)}: recebido ${esc(formatBrl(point.received))}"></span><span class="flow-bar flow-bar-out" style="height:${point.paid ? Math.max(3, Math.round(point.paid / peak * 100)) : 0}%" title="${esc(point.label)}: pago ${esc(formatBrl(point.paid))}"></span></div><span class="flow-label">${esc(point.label)}</span></div>`).join("")}</div></div><details class="chart-data"><summary>Ver valores do gráfico</summary><div class="chart-data-table"><table><thead><tr><th>Período</th><th>Recebido</th><th>Pago</th><th>Gastos lançados</th></tr></thead><tbody>${points.map((point) => `<tr><th>${esc(point.label)}</th><td>${brl(point.received)}</td><td>${brl(point.paid)}</td><td>${brl(point.spending)}</td></tr>`).join("")}</tbody></table></div></details><p class="fine">Compras no cartão entram em “gastos lançados”. O dinheiro sai das contas quando a fatura é paga.</p></section>`;
}
function spendingDonut(groups: ReturnType<typeof spendingGroups>) {
  const total = groups.reduce((sum, item) => sum + item.total, 0);
  if (!total) return '<div class="spending-donut empty-donut"><span>Sem gastos</span></div>';
  const segments = groups.slice(0, 4).map((item) => item.total);
  const rest = groups.slice(4).reduce((sum, item) => sum + item.total, 0);
  if (rest) segments.push(rest);
  const colors = ["#20745d", "#76a493", "#e8ac72", "#92a9c7", "#d8dfe3"];
  let cursor = 0;
  const stops = segments.map((value, index) => {
    const start = cursor;
    cursor += value / total * 100;
    return `${colors[index]} ${start.toFixed(2)}% ${cursor.toFixed(2)}%`;
  });
  return `<div class="spending-donut" style="background:conic-gradient(${stops.join(",")})"><span><small>Total de gastos</small><strong>${brl(total)}</strong></span></div>`;
}
function analysis() {
  const data = api.data!;
  const year = month.slice(0, 4);
  const prefix = analysisPeriod === "monthly" ? month : year;
  const range = selectedRange("weekly");
  const totals = analysisPeriod === "weekly" ? financialTotalsInRange(data.entries, range.start, range.end) : financialTotals(data.entries, prefix);
  const groups = analysisPeriod === "weekly" ? spendingGroupsInRange(data, range.start, range.end) : spendingGroups(data, prefix);
  const points = analysisPeriod === "weekly" ? weeklyFinancialSeries(data, weekAnchor) : financialSeries(data, month, analysisPeriod);
  const heading = analysisPeriod === "weekly" ? rangeLabel("weekly") : analysisPeriod === "monthly" ? month.split("-").reverse().join("/") : year;
  const title = analysisPeriod === "weekly" ? "Esta semana" : analysisPeriod === "monthly" ? "Este mês" : "Este ano";
  return `<section class="page-intro"><div><h2>Entenda o ritmo da casa.</h2><p>Compare o que entrou, o que foi pago e onde os gastos aconteceram.</p></div><div class="period-switch" role="group" aria-label="Período dos gráficos">${button("analysis-period", "Semana", analysisPeriod === "weekly" ? "active" : "", 'data-period="weekly"')}${button("analysis-period", "Mês a mês", analysisPeriod === "monthly" ? "active" : "", 'data-period="monthly"')}${button("analysis-period", "Ano a ano", analysisPeriod === "yearly" ? "active" : "", 'data-period="yearly"')}</div></section>${analysisPeriod === "weekly" ? periodControls("weekly", true) : analysisPeriod === "monthly" ? periodControls("monthly", true) : ""}<section class="analysis-summary"><article class="analysis-total received"><span>Recebido · ${esc(heading)}</span><strong>${brl(totals.received)}</strong><small>Receitas confirmadas</small></article><article class="analysis-total paid"><span>Pago</span><strong>${brl(totals.paid)}</strong><small>Saídas confirmadas das contas</small></article><article class="analysis-total spending"><span>Gastos lançados</span><strong>${brl(totals.spending)}</strong><small>Valor integral das compras</small></article></section>${flowChart(points, analysisPeriod === "weekly" ? "Dia a dia · semana selecionada" : analysisPeriod === "monthly" ? "Últimos 12 meses" : "Últimos 5 anos")}<div class="analysis-breakdown"><section class="panel"><div class="panel-title"><div><span class="eyebrow">COMPOSIÇÃO DOS GASTOS</span><h3>Por categoria · ${esc(title)}</h3></div></div>${spendingDonut(groups)}</section><section class="panel"><div class="panel-title"><div><span class="eyebrow">CLASSIFICAÇÃO</span><h3>Categorias e subcategorias</h3></div>${button("nav", "Gerenciar", "text-button", 'data-page="categories"')}</div>${groups.length ? groups.map((group, index) => `<details class="analysis-category"><summary><span><i style="background:var(--chart-${index % 4})"></i>${esc(group.name)}</span><strong>${brl(group.total)}</strong></summary><div>${group.subcategories.map(([name, value]) => `<p class="detail-line">${esc(name)} <strong>${brl(value)}</strong></p>`).join("")}</div></details>`).join("") : '<p class="fine">Sem gastos nesse período. Escolha outra semana ou mês, ou registre um gasto.</p>'}</section></div>`;
}
function categories() {
  const presets = api.data!.category_presets;
  const names = sortCategoriesByUse([...commonCategories, ...presets.map((item) => item.category),
    ...api.data!.entries.map((item) => item.category)]);
  return `<section class="page-intro"><div><h2>Classifique sem esforço.</h2><p>Escolha sugestões prontas ou crie opções para usar nos próximos lançamentos.</p></div>${api.allowed("entries") ? button("add-category-preset", icon("plus") + " Criar opção") : ""}</section><div class="category-library">${names.map((name) => {
    const custom = presets.filter((item) => item.category === name && !categoryIsHidden(item.category));
    const suggestions = Array.from(new Set([...(subcategorySuggestions[name] || []),
      ...custom.map((item) => item.subcategory || ""),
      ...api.data!.entries.filter((item) => item.category === name).map((item) => item.subcategory || "")])).filter(Boolean);
    return `<section class="panel category-library-card"><div class="panel-title"><h3>${esc(name)}</h3><span class="badge">${suggestions.length} tipo(s)</span></div><div class="category-tags">${suggestions.length ? suggestions.map((item) => `<span>${esc(item)}</span>`).join("") : '<span>Sem subcategoria ainda</span>'}</div>${api.allowed("entries") ? button("add-subcategory", `${icon("plus")} Adicionar subcategoria`, "secondary full", `data-category="${esc(name)}"`) : ""}${custom.length ? `<details class="category-saved-options" open><summary>Opções salvas (${custom.length})</summary>${custom.map((item) => `<div class="category-custom-row"><span>${esc(item.subcategory || "Categoria personalizada")}${item.shared ? " · Família" : ""}</span>${item.owner_id === api.userId && api.allowed("entries") ? button("edit-category-preset", "Editar", "text-button", `data-id="${item.id}"`) + deleteButton("category_presets", item.id) : ""}</div>`).join("")}</details>` : ""}</section>`;
  }).join("")}</div><p class="fine section-gap">Crie aqui as opções que deseja encontrar facilmente nos próximos lançamentos. Editar uma opção não altera lançamentos antigos.</p>`;
}
function entries() {
  const data = api.data!;
  const range = selectedRange(entryPeriod);
  const categoryNames = sortCategoriesByUse(data.entries.map((item) => item.category));
  const subcategoryNames = Array.from(new Set(data.entries.filter((item) => entryCategory === "all" || item.category === entryCategory)
    .map((item) => item.subcategory).filter((item): item is string => !!item))).sort((a, b) => a.localeCompare(b, "pt-BR"));
  const rows = data.entries.filter((entry) => entry.date >= range.start && entry.date <= range.end &&
    (entryKind === "all" || entryKind === "expenses" && ["expense", "card_refund"].includes(entry.kind) ||
      entryKind === "income" && entry.kind === "income" ||
      entryKind === "payments" && ["card_payment", "debt_payment", "card_credit"].includes(entry.kind) ||
      entryKind === "transfers" && entry.kind === "transfer") &&
    (area === "all" || entry.area === area) && (owner === "all" || entry.owner_id === owner) &&
    (status === "all" || entry.status === status) &&
    (entryCategory === "all" || entry.category === entryCategory) &&
    (entrySubcategory === "all" || entry.subcategory === entrySubcategory) &&
    `${entry.description} ${entry.payee || ""} ${entry.category} ${entry.subcategory || ""}`
      .toLocaleLowerCase().includes(filter.toLocaleLowerCase()))
    .sort((a, b) => b.date.localeCompare(a.date) || (b.created_at || "").localeCompare(a.created_at || ""));
  const totals = entryPeriod === "weekly" ? financialTotalsInRange(data.entries, range.start, range.end) : financialTotals(data.entries, month);
  const tabs = [["all", "Tudo"], ["expenses", "Gastos"], ["income", "Receitas"],
    ["payments", "Pagamentos"], ["transfers", "Transferências"]];
  return `<section class="page-intro"><div><h2>Todos os movimentos, no lugar certo.</h2><p>Veja gastos, dinheiro recebido e pagamentos sem misturar os totais.</p></div><div class="button-row">${button("nav", "Categorias", "secondary", 'data-page="categories"')}${api.allowed("entries") ? button("open-batch", "Lançar vários", "secondary") + button("add-entry", icon("plus") + " Novo lançamento") : ""}</div></section>${periodControls(entryPeriod, true)}<div class="entry-overview"><div><span>Gastos lançados · ${esc(rangeLabel(entryPeriod))}</span><strong>${brl(totals.spending)}</strong></div><div><span>Entrou</span><strong>${brl(totals.received)}</strong></div><div><span>Saiu das contas</span><strong>${brl(totals.paid)}</strong></div></div><section class="panel entry-panel"><div class="entry-tabs" role="group" aria-label="Tipo de lançamento">${tabs.map(([kind, label]) => button("entry-kind", label, entryKind === kind ? "active" : "", `data-kind="${kind}" aria-pressed="${entryKind === kind}"`)).join("")}</div><div class="entry-search">${input("search", "search", filter, 'placeholder="Buscar descrição, lugar ou categoria" aria-label="Buscar lançamentos"')}<span>${rows.length} registro(s)</span></div><details class="entry-extra-filters" ${entryFiltersOpen ? "open" : ""}><summary>Filtrar por pessoa, categoria ou situação</summary><div class="filters"><select name="area" aria-label="Filtrar área">${opt("all", "Todas as áreas", area) + opt("household", "Casa", area) + opt("personal", "Pessoal", area) + opt("business", "Empresa", area)}</select><select name="owner" aria-label="Filtrar responsável">${opt("all", "Todas as pessoas", owner) + data.members.map((item) => opt(item.user_id, item.display_name, owner)).join("")}</select><select name="status" aria-label="Filtrar situação">${opt("all", "Todas as situações", status) + opt("paid", "Confirmados", status) + opt("pending", "A pagar", status) + opt("pending_review", "Em revisão", status)}</select><select name="entry_category" aria-label="Filtrar categoria">${opt("all", "Todas as categorias", entryCategory) + categoryNames.map((item) => opt(item, item, entryCategory)).join("")}</select><select name="entry_subcategory" aria-label="Filtrar subcategoria">${opt("all", "Todas as subcategorias", entrySubcategory) + subcategoryNames.map((item) => opt(item, item, entrySubcategory)).join("")}</select></div></details>${entryList(rows)}</section>`;
}
// Na tela de cartões, o mês selecionado é o mês em que a fatura VENCE.
// selectedCycle devolve o ciclo interno (mês de fechamento) correspondente.
const selectedCycle = (card: Data["cards"][number]) => cycleForDueMonth(card, month);
const cardDueDate = (card: Data["cards"][number]) => cycleDueDate(card, selectedCycle(card));
const brDate = (iso: string) => iso.split("-").reverse().join("/");
const entryCycle = (entry: Entry, card: Data["cards"][number]) =>
  entry.first_invoice_month || purchaseCycle(card, entry.date);
/** Opções de "Em qual fatura entra?" no formulário de compra no cartão. */
function firstInvoiceOptions(cardId: string | null | undefined, date: string, selected: string | null | undefined) {
  const card = api.data?.cards.find((item) => item.id === cardId);
  if (!card) return opt("", "Automática, pela data da compra", selected || "");
  const purchaseDate = validIsoDate(date) ? date : today();
  const auto = purchaseCycle(card, purchaseDate);
  const cycles = new Set(cycleChoices(auto, 1, 4).filter((cycle) => cycle >= purchaseDate.slice(0, 7) && cycle !== auto));
  if (selected && selected !== auto) cycles.add(selected);
  return opt("", `Automática: ${invoiceTitle(card, auto)} (${invoiceDates(card, auto)})`, selected === auto ? "" : selected || "") +
    [...cycles].sort().map((cycle) => opt(cycle, `${invoiceTitle(card, cycle)} (${invoiceDates(card, cycle)})`, selected || "")).join("");
}
/** Opções de fatura para pagamento e alinhamento, sempre pelo vencimento. */
function cycleOptions(cardId: string | null | undefined, selected: string | null | undefined, withRemaining = false) {
  const card = api.data?.cards.find((item) => item.id === cardId);
  if (!card) return opt("", "Escolha o cartão primeiro", "");
  const center = selected || selectedCycle(card);
  const cycles = new Set(cycleChoices(center, 3, 2));
  if (selected) cycles.add(selected);
  return [...cycles].sort().map((cycle) => {
    const f = withRemaining ? invoice(api.data!, card, cycle) : null;
    const extra = f ? (f.total ? ` · falta ${formatBrl(f.remaining)}` : " · sem compras") : "";
    return opt(cycle, `${invoiceTitle(card, cycle)} (${invoiceDates(card, cycle)})${extra}`, center);
  }).join("");
}

// ---------------------------------------------------------------------------
// Ajudante de contas (regras em assistant.ts; aqui só a tela)
// ---------------------------------------------------------------------------
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
function dueBadge(item: Obligation) {
  const [, m, d] = item.due.split("-");
  const when = item.overdue ? `vencida há ${-item.days} dia${item.days === -1 ? "" : "s"}` : item.days === 0 ? "vence hoje"
    : item.days === 1 ? "vence amanhã" : `em ${item.days} dias`;
  const tone = item.overdue ? "late" : item.days <= 3 ? "soon" : "ok";
  return `<div class="aj-date aj-${tone}"><strong>${d}</strong><span>${MESES[Number(m) - 1]}</span><small>${when}</small></div>`;
}
function obligationActions(item: Obligation, stale = false) {
  const d = api.data!;
  if (item.kind === "card") {
    const card = d.cards.find((c) => c.id === item.card_id);
    if (!card) return "";
    const canPay = own(card) && api.allowed("payments");
    return `${button("assistant-invoice", "Ver compras", "text-button", `data-id="${card.id}" data-cycle="${item.cycle}"`)}${canPay && !stale ? button("assistant-pay", "Pagar", "secondary", `data-id="${card.id}" data-cycle="${item.cycle}"`) : ""}${canPay && (item.overdue || stale) ? button("assistant-already-paid", "Já paguei", "text-button", `data-key="${esc(item.key)}"`) : ""}`;
  }
  if (item.kind === "bill" && item.entry_id) {
    const entry = d.entries.find((e) => e.id === item.entry_id);
    const can = entry && (admin() || own(entry)) && api.allowed("entries");
    return can ? `${button("edit-entry", "Pagar / editar", "secondary", `data-id="${item.entry_id}"`)}${item.overdue ? button("assistant-already-paid", "Já paguei", "text-button", `data-key="${esc(item.key)}"`) : ""}` : "";
  }
  if (item.kind === "debt") {
    const debt = d.debts.find((row) => row.id === item.debt_id);
    return debt && own(debt) && api.allowed("payments") ? button("debt-payment", "Registrar pagamento", "secondary", `data-id="${debt.id}"`) : "";
  }
  if (item.overdue) {
    const fixed = d.recurring.find((row) => row.id === item.recurring_id);
    return fixed && own(fixed) && api.allowed("entries")
      ? `${button("fixed-paid", "Já paguei", "secondary", `data-key="${esc(item.key)}"`)}${button("fixed-pending", "Ainda não paguei", "text-button", `data-key="${esc(item.key)}"`)}` : "";
  }
  return api.allowed("entries") ? button("nav", "Despesas fixas", "text-button", 'data-page="planning"') : "";
}
function allocationRow(row: Allocation) {
  const item = row.obligation;
  const pct = item.amount_cents ? Math.round((row.covered / item.amount_cents) * 100) : 100;
  const label = { card: "Fatura", bill: "Conta", debt: "Parcela", fixed: "Fixa prevista" }[item.kind];
  return `<article class="aj-item ${item.overdue ? "is-late" : ""}">${dueBadge(item)}<div class="aj-body"><div class="aj-head"><div><span class="aj-tag aj-tag-${item.kind}">${label}</span><strong>${esc(item.title)}</strong><small>${esc(item.detail)}</small></div><strong class="aj-amount">${brl(item.amount_cents)}</strong></div><div class="aj-bar" role="img" aria-label="${pct}% coberto pelo saldo conhecido"><b style="width:${pct}%"></b></div><p class="aj-sources">${row.sources.length ? row.sources.map((source) => `<span class="aj-chip">Pagar com <strong>${esc(source.account.name)}</strong> · ${brl(source.cents)}</span>`).join("") : ""}${row.missing ? `<span class="aj-chip aj-chip-missing">Falta ${brl(row.missing)}</span>` : ""}</p><div class="aj-actions">${obligationActions(item)}</div></div></article>`;
}
function coverageRing(covered: number, total: number) {
  const pct = total ? Math.min(100, Math.round((covered / total) * 100)) : 100;
  const r = 52, c = 2 * Math.PI * r;
  return `<svg class="aj-ring" viewBox="0 0 128 128" role="img" aria-label="${pct}% das contas cobertas"><circle cx="64" cy="64" r="${r}" class="aj-ring-bg"/><circle cx="64" cy="64" r="${r}" class="aj-ring-fg ${pct < 100 ? "is-short" : ""}" stroke-dasharray="${(c * pct) / 100} ${c}" transform="rotate(-90 64 64)"/><text x="64" y="62" text-anchor="middle" class="aj-ring-pct">${pct}%</text><text x="64" y="82" text-anchor="middle" class="aj-ring-label">coberto</text></svg>`;
}
function expectedPanel(plan: ReturnType<typeof planFor>) {
  if (!plan.expected.length) return "";
  const rows = plan.expected.map((item) => {
    const [, m, d] = item.due.split("-");
    const source = item.entry_id ? api.data!.entries.find((entry) => entry.id === item.entry_id)
      : api.data!.recurring.find((row) => row.id === item.recurring_id);
    const can = !!source && own(source) && api.allowed("entries") && (!item.entry_id || api.allowed("payments"));
    const when = item.late ? `esperado há ${-item.days} dia${item.days === -1 ? "" : "s"}` : item.days === 0 ? "entra hoje" : `em ${item.days} dia${item.days === 1 ? "" : "s"}`;
    return `<article class="aj-item"><div class="aj-date aj-${item.late ? "soon" : "ok"}"><strong>${d}</strong><span>${MESES[Number(m) - 1]}</span><small>${when}</small></div><div class="aj-body"><div class="aj-head"><div><strong>${esc(item.title)}</strong><small>${item.late ? "O dinheiro já entrou?" : "Ainda não conta como dinheiro na conta"}</small></div><strong class="aj-amount aj-pos">+${brl(item.amount_cents)}</strong></div>${can ? `<div class="aj-actions">${button("income-received", "Já recebi", "secondary", `data-key="${esc(item.key)}"`)}</div>` : ""}</div></article>`;
  }).join("");
  return `<section class="panel section-gap aj-expected"><div class="panel-title"><div><span class="eyebrow">DINHEIRO PREVISTO</span><h3>O que ainda vai entrar</h3></div><strong>${brl(plan.expectedTotal)}</strong></div><p class="fine">O plano de pagamento usa só o dinheiro que já está nas contas. Quando entrar, toque em “Já recebi”.</p>${rows}</section>`;
}
function assistantPage() {
  const d = api.data!;
  const simCents = parseMoney(simAmount) || 0;
  const base = planFor(d);
  const plan = simCents > 0 && simAccount ? planFor(d, { account_id: simAccount, cents: simCents }) : base;
  const known = plan.accounts;
  const short = plan.missing > 0;
  const monthLabel = monthName(today().slice(0, 7));
  const simResult = simCents > 0 && simAccount
    ? `<p class="aj-sim-result ${plan.missing > 0 ? "is-short" : "is-ok"}">${plan.missing > 0
      ? `Com essa entrada ainda faltam <strong>${brl(plan.missing)}</strong> (antes faltavam ${brl(base.missing)}).`
      : base.missing > 0 ? `Com essa entrada <strong>tudo fica coberto</strong> e sobram ${brl(plan.available - plan.covered)}.`
        : `Tudo já estava coberto. Essa entrada fica livre: ${brl(simCents)}.`}</p>${api.allowed("entries") ? button("assistant-register-income", "Registrar essa entrada", "secondary") : ""}`
    : '<p class="fine">Digite um valor e escolha a conta para ver, antes de registrar, como ele muda o plano.</p>';
  return `<section class="page-intro"><div><h2>Ajudante de contas</h2><p>O que vence, de qual conta pagar e quanto deixar guardado — calculado com os dados que você já lançou.</p></div><div class="button-row">${button("nav", "Ver faturas", "secondary", 'data-page="cards"')}${button("nav", "Conferir saldos", "secondary", 'data-page="accounts"')}</div></section>
<section class="aj-hero ${short ? "is-short" : "is-ok"}">${coverageRing(plan.covered, plan.totalDue)}<div class="aj-hero-numbers"><div><span>Vence até ${plan.horizon.split("-").reverse().join("/")}</span><strong>${brl(plan.totalDue)}</strong></div><div><span>Dinheiro conhecido nas contas</span><strong>${brl(plan.available)}</strong></div><div><span>${short ? "Falta" : "Sobra depois de reservar"}</span><strong class="${short ? "aj-neg" : "aj-pos"}">${brl(short ? plan.missing : plan.available - plan.covered)}</strong></div></div><div class="aj-month"><span class="eyebrow">PARA FECHAR ${esc(monthLabel.toUpperCase())}</span><p>Falta pagar <strong>${brl(plan.month.due)}</strong> até ${plan.month.end.split("-").reverse().join("/")}${plan.month.missing ? ` · sem dinheiro para <strong class="aj-neg">${brl(plan.month.missing)}</strong>` : " · coberto"}${plan.month.paid ? ` · já pago no mês: ${brl(plan.month.paid)}` : ""}</p></div></section>
${plan.tips.length ? `<section class="aj-tips">${plan.tips.map((tip) => `<p class="aj-tip aj-tip-${tip.tone}">${esc(tip.text)}</p>`).join("")}</section>` : ""}
<section class="panel aj-sim"><div class="panel-title"><div><span class="eyebrow">SIMULADOR</span><h3>Entrou dinheiro?</h3></div></div><div class="aj-sim-form"><label><span>Valor (R$)</span><input name="sim_amount" inputmode="decimal" value="${esc(simAmount)}" placeholder="Ex.: 1.500,00" autocomplete="off"></label><label><span>Em qual conta?</span><select name="sim_account">${opt("", "Escolha a conta", simAccount)}${known.map(({ account }) => opt(account.id, account.name, simAccount)).join("")}${base.unknownAccounts.length ? `<optgroup label="Sem saldo informado">${base.unknownAccounts.map((account) => opt(account.id, account.name + " (saldo desconhecido)", simAccount)).join("")}</optgroup>` : ""}</select></label>${simAmount || simAccount ? button("assistant-sim-clear", "Limpar", "text-button") : ""}</div>${simResult}</section>
${plan.unconfirmed.length ? `<section class="panel section-gap aj-unconfirmed"><div class="panel-title"><div><span class="eyebrow">DESPESAS FIXAS SEM REGISTRO</span><h3>Estas já foram pagas?</h3></div><span class="badge">${plan.unconfirmed.length}</span></div><p class="fine">O dia passou e não há lançamento. Elas não entram no total acima até você responder.</p>${plan.unconfirmed.map((item) => `<article class="aj-item">${dueBadge(item)}<div class="aj-body"><div class="aj-head"><div><strong>${esc(item.title)}</strong><small>${esc(item.detail)}</small></div><strong class="aj-amount">${brl(item.amount_cents)}</strong></div><div class="aj-actions">${obligationActions(item)}</div></div></article>`).join("")}</section>` : ""}
${expectedPanel(plan)}
<section class="panel section-gap"><div class="panel-title"><div><span class="eyebrow">ORDEM DE PAGAMENTO</span><h3>O que pagar primeiro</h3></div><span class="badge">${plan.allocations.length}</span></div>${plan.allocations.map(allocationRow).join("") || '<p class="fine">Nada vencendo nas próximas semanas. Bom trabalho!</p>'}</section>
<section class="panel section-gap"><div class="panel-title"><div><span class="eyebrow">RESERVAS</span><h3>Quanto deixar em cada conta</h3></div></div>${known.length ? `<div class="aj-accounts">${known.map((item) => { const pct = item.cents > 0 ? Math.min(100, Math.round((item.reserved / item.cents) * 100)) : 0; return `<div class="aj-account"><div class="aj-head"><strong>${esc(item.account.name)}</strong><span>saldo ${brl(item.cents)}</span></div><div class="aj-bar aj-bar-reserve"><b style="width:${pct}%"></b></div><p><span>Reservar <strong>${brl(item.reserved)}</strong></span><span>Livre <strong class="${item.free > 0 ? "aj-pos" : ""}">${brl(Math.max(0, item.free))}</strong></span></p></div>`; }).join("")}</div>` : '<p class="fine">Nenhuma conta com saldo informado. Em “Contas e dívidas”, toque em “Conferir saldo” para o ajudante saber quanto dinheiro existe.</p>'}${base.unknownAccounts.length ? `<p class="fine">Sem saldo informado: ${base.unknownAccounts.map((account) => esc(account.name)).join(", ")}.</p>` : ""}</section>
${plan.stale.length ? `<details class="panel section-gap aj-stale"><summary>Antigas sem pagamento registrado (${plan.stale.length}) · ${brl(plan.stale.reduce((sum, item) => sum + item.amount_cents, 0))}</summary><p class="fine">Venceram há mais de 45 dias. Se já foram pagas fora do app, toque em “Já paguei” — isso registra a quitação sem mexer no saldo das contas.</p>${plan.stale.map((item) => `<article class="aj-item is-stale">${dueBadge(item)}<div class="aj-body"><div class="aj-head"><div><strong>${esc(item.title)}</strong><small>${esc(item.detail)}</small></div><strong class="aj-amount">${brl(item.amount_cents)}</strong></div><div class="aj-actions">${obligationActions(item, true)}</div></div></article>`).join("")}</details>` : ""}
<details class="panel section-gap aj-rules"><summary>Como o ajudante decide</summary><ol><li>Faturas de cartão vencidas primeiro: atraso no cartão costuma ser o mais caro.</li><li>Depois, contas a pagar vencidas.</li><li>Em seguida, o que vence primeiro. No mesmo dia: cartão, boleto, parcela de dívida e, por fim, despesa fixa prevista.</li><li>Para cada pagamento, usa a conta que paga tudo sozinha e sobra menos; se nenhuma paga sozinha, junta das maiores.</li><li>Só usa saldos informados. Contas sem saldo, compras não lançadas e juros que o app não conhece ficam de fora — por isso confira os saldos de vez em quando.</li></ol><p class="fine">Nada aqui é gravado automaticamente: o ajudante só sugere. Os pagamentos continuam sendo registrados por você.</p></details>`;
}
// ---------------------------------------------------------------------------
// Contador: confere e explica o mês escolhido. Só leitura; as regras ficam em contador.ts.
// "Está certo" é guardado por pessoa neste aparelho e não altera lançamento.
// ---------------------------------------------------------------------------
const contadorChave = () => `fin-contador-ok:${api.demo ? "demo:" : ""}${api.userId}`;
const contadorConfirmados = (): string[] => {
  try {
    const lista: unknown = JSON.parse(localStorage.getItem(contadorChave()) || "[]");
    return Array.isArray(lista) ? lista.filter((item): item is string => typeof item === "string") : [];
  } catch { return []; }
};
const contadorFrase = (trechos: Trecho[]) => trechos.map((item) => typeof item === "string" ? esc(item) : brl(item.cents)).join("");
function contadorAcoes(grupo: Grupo, item: Pendencia) {
  const ok = button("accountant-ok", "Está certo", "text-button", `data-key="${esc(item.chave)}"`);
  const editar = (entry: Entry, label: string) => api.allowed("entries") && entry.kind !== "card_credit"
    ? button("edit-entry", label, "secondary", `data-id="${esc(entry.id)}"`) : "";
  if (item.obligation) return obligationActions(item.obligation);
  if (item.account) return api.allowed("cards") ? button("edit-account", "Informar saldo", "secondary", `data-id="${esc(item.account.id)}"`) : "";
  if (item.debt) return api.allowed("entries") ? button("edit-debt", "Informar saldo devedor", "secondary", `data-id="${esc(item.debt.id)}"`) : "";
  if (grupo.id === "receita") return `${api.allowed("entries") ? button("add-income", "Lançar receita", "secondary") : ""}${ok}`;
  if (item.iguais) return `${item.iguais.map((entry, index) => editar(entry, `Abrir o ${index + 1}º`)).join("")}${button("open-entry-month", "Ver na lista do mês", "text-button", `data-id="${esc(item.entry!.id)}"`)}${ok}`;
  if (grupo.id === "fatura") return `${api.allowed("entries") ? button("fix-entry", "Mudar fatura…", "secondary", `data-id="${esc(item.entry!.id)}"`) : ""}${ok}`;
  const confirmar = item.entry?.status === "pending_review" && api.allowed("entries") ? button("confirm-entry", "Confirmar lançamento", "text-button", `data-id="${esc(item.entry.id)}"`) : "";
  return `${confirmar}${item.entry ? editar(item.entry, grupo.id === "sem-conta" ? "Escolher a conta" : "Escolher a categoria") : ""}${ok}`;
}
function accountantPage() {
  const d = api.data!, hoje = today(), nomeDoMes = monthName(month);
  const plano = planFor(d);
  const vencidas = [...plano.obligations, ...plano.stale, ...plano.unconfirmed].filter((item) => {
    const registro = d.cards.find((row) => row.id === item.card_id) || d.entries.find((row) => row.id === item.entry_id)
      || d.debts.find((row) => row.id === item.debt_id) || d.recurring.find((row) => row.id === item.recurring_id);
    return !!registro && own(registro);
  });
  const c = conferirMes(d, month, { hoje, vencidas, podeCorrigir: own, confirmados: new Set(contadorConfirmados()),
    faturasConferidas: new Set(dismissedReview()) });
  const e = explicarMes(d, month, hoje);
  const doMes = c.grupos.filter((grupo) => grupo.tipo === "mes"), cadastro = c.grupos.filter((grupo) => grupo.tipo === "cadastro");
  const pontos = c.abertos;
  const lista = (gruposDaLista: Grupo[]) => gruposDaLista.map((grupo, index) => `<details class="contador-grupo" ${index === 0 ? "open" : ""}><summary aria-label="${esc(grupo.titulo)}, ${grupo.tipo === "mes" ? esc(nomeDoMes) : "cadastro"}"><span>${esc(grupo.titulo)}</span><span class="badge">${grupo.itens.length}</span></summary><p class="fine">${esc(grupo.porque)}</p>${grupo.itens.map((item) => `<article class="contador-item"><div><strong>${esc(item.titulo)}</strong><small>${esc(item.detalhe)}</small></div>${item.cents === null ? "" : `<strong>${brl(item.cents)}</strong>`}<div class="contador-acoes">${contadorAcoes(grupo, item)}</div></article>`).join("")}</details>`).join("");
  const resumo = e.temMovimento
    ? `<div class="contador-numeros"><div><span>Entrou</span><strong>${brl(e.entrou)}</strong></div><div><span>Saiu das contas</span><strong>${brl(e.saiu)}</strong></div><div><span>${e.sobrou >= 0 ? "Sobrou" : "Faltou"}</span><strong class="${e.sobrou >= 0 ? "pos" : "neg"}">${brl(Math.abs(e.sobrou))}</strong></div><div><span>Gastos lançados</span><strong>${brl(e.gastos)}</strong></div></div><div class="contador-frases">${e.frases.map((frase) => `<p>${contadorFrase(frase)}</p>`).join("")}</div>${pontos ? `<p class="contador-aviso">Este resultado ainda pode mudar: ${pontos === 1 ? "há 1 ponto" : `há ${pontos} pontos`} para conferir abaixo.</p>` : ""}`
    : `<p class="fine">Nenhum lançamento em ${esc(nomeDoMes)}${c.situacao === "futuro" ? ". Este mês ainda não começou" : ""}.</p>`;
  const semPontos = c.situacao === "futuro" ? "Volte aqui quando o mês começar." : e.temMovimento ? "Nada a apontar neste mês com o que está lançado." : "Sem lançamentos para conferir.";
  return `<section class="page-intro"><div><h2>Contador da casa</h2><p>Confere os lançamentos do mês e explica para onde foi o dinheiro.</p></div></section>
<div class="contador"><section class="panel" aria-labelledby="contador-resumo"><div class="panel-title"><div><span class="eyebrow">${c.situacao === "andamento" ? "MÊS EM ANDAMENTO" : "RESULTADO DO MÊS"}</span><h3 id="contador-resumo">${esc(nomeDoMes.charAt(0).toUpperCase() + nomeDoMes.slice(1))}</h3></div></div>${resumo}</section>
<section class="panel" aria-labelledby="contador-conferir"><div class="panel-title"><div><span class="eyebrow">CONFERÊNCIA</span><h3 id="contador-conferir">${pontos ? `${pontos} ${pontos === 1 ? "ponto" : "pontos"} para conferir` : "Mês conferido"}</h3></div></div>${lista(doMes) || `<p class="fine">${semPontos}</p>`}${c.emOrdem.length ? `<ul class="contador-ordem" aria-label="Sem nada a apontar">${c.emOrdem.map((titulo) => `<li>${esc(titulo)}</li>`).join("")}</ul>` : ""}</section>
${cadastro.length ? `<section class="panel" aria-labelledby="contador-cadastro"><div class="panel-title"><div><span class="eyebrow">CADASTRO</span><h3 id="contador-cadastro">Falta completar</h3></div></div><p class="fine">Vale para todos os meses.</p>${lista(cadastro)}</section>` : ""}
${c.confirmados.length ? `<details class="panel"><summary aria-label="Pontos que você confirmou">Você confirmou que ${c.confirmados.length === 1 ? "1 ponto está certo" : `${c.confirmados.length} pontos estão certos`}</summary><p class="fine">Guardado só neste aparelho. Se o lançamento mudar, ele volta para a lista.</p>${c.confirmados.map((item) => `<article class="contador-item"><div><strong>${esc(item.titulo)}</strong><small>${esc(item.detalhe)}</small></div>${item.cents === null ? "" : `<strong>${brl(item.cents)}</strong>`}<div class="contador-acoes">${button("accountant-undo", "Voltar a conferir", "text-button", `data-key="${esc(item.chave)}"`)}</div></article>`).join("")}</details>` : ""}
<details class="panel"><summary>Como o contador faz as contas</summary><ul><li><strong>Entrou:</strong> receitas já recebidas no mês.</li><li><strong>Saiu das contas:</strong> gastos no Pix, débito ou dinheiro, faturas e dívidas pagas.</li><li><strong>Gastos lançados:</strong> tudo o que foi comprado no mês, inclusive no cartão. Por isso pode ser diferente do que saiu das contas.</li><li>Transferências entre contas e lançamentos em revisão não entram no resultado.</li></ul><p class="fine">O contador só lê e aponta. Quem corrige é você. Ele não calcula impostos.</p></details></div>`;
}
// ---------------------------------------------------------------------------
// Relatos (botão flutuante) e correção de fatura com motivo.
// Toda correção de fatura grava um relato do tipo "correction" com o motivo:
// é o histórico que mostra onde a regra automática não bateu com o banco.
// ---------------------------------------------------------------------------
const FIX_REASONS = [
  "O banco cobrou em outra fatura",
  "A data da compra estava errada",
  "Compra parcelada",
  "Juros, multa ou tarifa da fatura",
  "Lancei na fatura errada",
];
const DISMISSED_KEY = "fin-conferencia-ok";
const dismissedReview = (): string[] => {
  try { return JSON.parse(localStorage.getItem(DISMISSED_KEY) || "[]"); } catch { return []; }
};
function reviewItems() {
  const hidden = new Set(dismissedReview());
  return invoiceMismatches(api.data!).filter((item) => !hidden.has(item.entry.id) &&
    (admin() || own(item.entry)) && api.allowed("entries"));
}
/** Contexto anexado a cada relato: onde a pessoa estava e o que via. */
function feedbackContext(extra: Record<string, unknown> = {}) {
  return {
    page, month, card_filter: cardIdFilter, notice: notice.slice(0, 300),
    screen: `${window.innerWidth}x${window.innerHeight}`, app: "financeiro360",
    user: api.me?.display_name || "", at: new Date().toISOString(), ...extra,
  };
}
function logCorrection(entry: Entry, card: Data["cards"][number], fromCycle: string, toCycle: string, reason: string, via: string, extra: Record<string, unknown> = {}) {
  // Fatura escolhida pela pessoa conta como conferida: não volta para a lista "Conferir".
  if (toCycle !== purchaseCycle(card, entry.date)) {
    try { localStorage.setItem(DISMISSED_KEY, JSON.stringify([...new Set([...dismissedReview(), entry.id])].slice(-500))); } catch { /* segue */ }
  }
  // Não bloqueia a correção: se o envio falhar, o relato fica na fila do aparelho.
  void sendFeedback(api, "correction", reason || "Correção feita sem motivo informado.", feedbackContext({
    type: "invoice_move", via, entry_id: entry.id, description: entry.description, amount_cents: entry.amount_cents,
    purchase_date: entry.date, card: card.name, closing_day: card.closing_day, due_day: card.due_day,
    from_due: cycleDueDate(card, fromCycle), to_due: cycleDueDate(card, toCycle),
    by_purchase_date_due: cycleDueDate(card, purchaseCycle(card, entry.date)), ...extra,
  })).catch(() => undefined);
}
function feedbackFab() {
  const pending = reviewItems().length;
  return `<button type="button" class="feedback-fab" data-action="open-feedback" aria-label="Relatar problema ou sugestão">${icon("reminders")}<span>Relatar</span>${pending && page !== "cards" ? `<b class="fab-badge" title="${pending} compra(s) para conferir">${pending}</b>` : ""}</button>`;
}
function feedbackModal() {
  const isAdmin = admin();
  const kinds: FeedbackKind[] = ["problem", "suggestion", "question"];
  const pending = reviewItems().length;
  const list = feedbackItems.map((item) => `<article class="fb-item fb-${item.status}"><div class="fb-head"><span class="fb-kind">${esc(feedbackKinds[item.kind])}</span><span class="status-pill fb-status-${item.status}">${item.pending ? "Guardado no aparelho" : esc(feedbackStatus[item.status])}</span></div><p>${esc(item.message)}</p><small>${new Date(item.created_at).toLocaleString("pt-BR")}${isAdmin ? ` · ${esc(names(item.owner_id))}` : ""}${item.context?.page ? ` · tela: ${esc(String(item.context.page))}` : ""}${item.context?.description ? ` · ${esc(String(item.context.description))}` : ""}</small>${item.resolution ? `<p class="fb-resolution"><strong>Resposta:</strong> ${esc(item.resolution)}</p>` : ""}${isAdmin && !item.pending ? `<div class="button-row">${item.status !== "in_progress" ? button("feedback-status", "Em análise", "text-button", `data-id="${item.id}" data-status="in_progress"`) : ""}${item.status !== "done" ? button("feedback-status", "Resolvido…", "text-button", `data-id="${item.id}" data-status="done"`) : ""}${item.status !== "wont_fix" ? button("feedback-status", "Não será feito…", "text-button", `data-id="${item.id}" data-status="wont_fix"`) : ""}</div>` : ""}</article>`).join("");
  return `${pending ? `<div class="fb-review-hint"><p><strong>${pending} compra${pending > 1 ? "s estão" : " está"} numa fatura diferente da data da compra.</strong> Confira e corrija com um toque.</p>${button("open-review", "Conferir agora", "secondary")}</div>` : ""}<form id="feedback-form" class="form-grid"><div class="wide fb-kinds" role="radiogroup" aria-label="Tipo">${kinds.map((kind) => `<label class="fb-kind-option"><input type="radio" name="kind" value="${kind}" ${kind === feedbackKind ? "checked" : ""}><span>${esc(feedbackKinds[kind])}</span></label>`).join("")}</div><label class="wide"><span>O que aconteceu? O que você esperava?</span><textarea name="message" rows="4" maxlength="4000" required placeholder="Ex.: lancei a farmácia de 30/08 no BV e ela foi para a fatura de dezembro; deveria ser a de outubro."></textarea></label><p class="fine wide">Junto com o texto vai, automaticamente: a tela em que você está, o mês e o cartão escolhidos. Não precisa explicar isso.</p><div class="button-row wide"><button type="submit" class="primary">Enviar relato</button></div></form><section class="fb-list"><h3>${isAdmin ? "Relatos da família" : "Seus relatos"}</h3>${feedbackOnline ? "" : '<p class="fine">Sem conexão com o banco agora: os relatos ficam guardados neste aparelho e são enviados depois.</p>'}${list || '<p class="fine">Nenhum relato ainda.</p>'}</section>`;
}
function fixEntryModal() {
  const d = api.data!;
  const entry = d.entries.find((item) => item.id === editId);
  const card = entry?.card_id ? d.cards.find((item) => item.id === entry.card_id) : undefined;
  if (!entry || !card) return '<p class="fine">Compra não encontrada.</p>';
  const current = entryCycle(entry, card);
  const byDate = purchaseCycle(card, entry.date);
  const target = fixTarget || current;
  const cycles = [...new Set([...cycleChoices(byDate, 1, 4), current, target])]
    .filter((cycle) => cycle >= entry.date.slice(0, 7)).sort();
  const option = (cycle: string) => `<label class="fix-option ${cycle === target ? "is-selected" : ""}"><input type="radio" name="cycle" value="${cycle}" ${cycle === target ? "checked" : ""}><span><strong>${esc(invoiceTitle(card, cycle))}</strong><small>${esc(invoiceDates(card, cycle))}</small></span><span class="fix-tags">${cycle === byDate ? '<em class="tag-rule">pela data da compra</em>' : ""}${cycle === current ? '<em class="tag-now">está aqui hoje</em>' : ""}</span></label>`;
  return `<form id="fix-entry-form" class="form-grid">${input("id", "hidden", entry.id)}<div class="wide fix-summary"><strong>${esc(entry.description)}</strong><span>${brl(entry.amount_cents)}${entry.installments > 1 ? ` em ${entry.installments}x` : ""} · ${esc(card.name)}</span></div>${field("date", "Data da compra", input("date", "date", entry.date, "required"))}<p class="fine">Pela data, esta compra entra na <strong>${esc(invoiceTitle(card, byDate).replace("Fatura", "fatura"))}</strong> (${esc(invoiceDates(card, byDate))}).</p><fieldset class="wide fix-options"><legend>Em qual fatura ela foi cobrada?</legend>${cycles.map(option).join("")}</fieldset><div class="wide"><span class="fine">Por que está mudando? (opcional, ajuda a melhorar o app)</span><div class="fix-reasons">${FIX_REASONS.map((reason) => `<button type="button" class="chip" data-action="fix-reason" data-reason="${esc(reason)}">${esc(reason)}</button>`).join("")}</div><textarea name="reason" rows="2" maxlength="1000" placeholder="Escreva com suas palavras, se quiser"></textarea></div><div class="button-row wide"><button type="submit" class="primary">Salvar correção</button>${button("close", "Cancelar", "secondary")}</div></form>`;
}
function reviewModal() {
  const items = reviewItems();
  if (!items.length) return '<p class="fine">Tudo conferido: todas as compras estão na fatura da data da compra ou foram confirmadas por você.</p>';
  const byCard = new Map<string, typeof items>();
  items.forEach((item) => byCard.set(item.card.id, [...(byCard.get(item.card.id) || []), item]));
  return `<p class="fine">Estas compras estão numa fatura diferente da que a data da compra indica. Se o banco cobrou mesmo em outra fatura, toque em “Está certo”. Se não, “Usar a data da compra” corrige na hora.</p>${[...byCard.values()].map((list) => `<section class="review-card"><div class="review-card-head"><h3>${esc(list[0].card.name)}</h3>${list.length > 1 ? button("review-apply-card", `Usar a data da compra em todas (${list.length})`, "secondary", `data-id="${list[0].card.id}"`) : ""}</div>${list.map(({ entry, card, current, byDate }) => `<article class="review-row"><div><strong>${esc(entry.description)}</strong><small>${brl(entry.amount_cents)}${entry.installments > 1 ? ` em ${entry.installments}x` : ""} · compra em ${brDate(entry.date)}</small><p class="review-move"><span class="review-now">Hoje: vence ${brDate(cycleDueDate(card, current))}</span> → <span class="review-rule">Pela data: vence ${brDate(cycleDueDate(card, byDate))}</span></p></div><div class="button-row">${button("review-apply", "Usar a data da compra", "secondary", `data-id="${entry.id}"`)}${button("review-fix", "Escolher outra…", "text-button", `data-id="${entry.id}"`)}${button("review-keep", "Está certo", "text-button", `data-id="${entry.id}"`)}</div></article>`).join("")}</section>`).join("")}`;
}
// ---------------------------------------------------------------------------
// Lançar vários de uma vez: cada linha é um gasto (data, valor, cartão ou conta,
// parcelas e categoria). Mostra a fatura de cada compra e avisa duplicatas
// (já lançadas ou repetidas na própria lista) antes de salvar.
// ---------------------------------------------------------------------------
const paymentOptions = (current: string) =>
  `<optgroup label="Cartão de crédito">${api.data!.cards.filter((c) => own(c) && !c.archived_at).map((c) => opt(`card:${c.id}`, c.name, current)).join("")}</optgroup><optgroup label="Pix, débito ou dinheiro">${opt("cash:", "Pix / débito / dinheiro", current)}${api.data!.accounts.filter(own).map((a) => opt(`cash:${a.id}`, a.name, current)).join("")}</optgroup>`;
function batchRow(preset: { date?: string; payment?: string; category?: string } = {}) {
  return `<fieldset class="batch-row"><div class="batch-grid"><label><span>Data</span>${input("b_date", "date", preset.date || today(), "required")}</label><label class="batch-desc"><span>Descrição</span>${input("b_description", "text", "", 'maxlength="160" placeholder="Ex.: farmácia" required')}</label><label><span>Valor total (R$)</span>${moneyInput("b_amount", "")}</label><label><span>Pagou com</span><select name="b_payment">${paymentOptions(preset.payment || "")}</select></label><label class="batch-installments"><span>Parcelas</span>${input("b_installments", "number", 1, 'min="1" max="48"')}</label><label><span>Categoria</span><select name="b_category" required>${opt("", "Escolha", preset.category || "")}${categoryOptions(preset.category || "")}</select></label></div><p class="batch-hint" aria-live="polite"></p><div class="batch-row-actions">${button("batch-duplicate-row", "Repetir linha", "text-button")}${button("batch-remove-row", "Tirar linha", "text-button")}</div></fieldset>`;
}
function batchModal() {
  const firstCard = api.data!.cards.find((c) => own(c) && !c.archived_at);
  const preset = { payment: firstCard ? `card:${firstCard.id}` : "cash:" };
  return `<form id="batch-form" class="batch-form" novalidate><p class="fine">Adicione quantos gastos quiser. Cada linha pode ter data, cartão e parcelas diferentes. Antes de salvar, o app mostra em qual fatura cada compra cai e avisa se ela já foi lançada.</p><div id="batch-rows">${batchRow(preset)}${batchRow(preset)}${batchRow(preset)}</div>${button("batch-add-row", icon("plus") + " Adicionar linha", "secondary")}<p class="batch-summary" aria-live="polite"></p><div class="button-row"><button type="submit" class="primary">Salvar lançamentos</button>${button("close", "Cancelar", "secondary")}</div></form>`;
}
interface BatchLine { row: HTMLElement; date: string; description: string; amount: number | null; payment: "card" | "cash"; cardId: string | null; accountId: string | null; installments: number; category: string }
function readBatch(form: HTMLFormElement): BatchLine[] {
  return Array.from(form.querySelectorAll<HTMLElement>(".batch-row")).map((row) => {
    const get = (name: string) => (row.querySelector<HTMLInputElement | HTMLSelectElement>(`[name="${name}"]`)?.value || "").trim();
    const [kind, ref] = get("b_payment").split(":");
    return {
      row, date: get("b_date"), description: get("b_description"), amount: parseMoney(get("b_amount")),
      payment: kind === "card" ? "card" : "cash", cardId: kind === "card" ? ref || null : null,
      accountId: kind === "cash" ? ref || null : null, installments: Math.max(1, Number(get("b_installments")) || 1), category: get("b_category"),
    };
  });
}
const batchFilled = (line: BatchLine) => !!(line.description || line.amount);
/** Atualiza, em cada linha, a fatura em que a compra cai e o aviso de duplicata. Devolve as linhas repetidas. */
function syncBatch(): BatchLine[] {
  const form = root.querySelector<HTMLFormElement>("#batch-form");
  if (!form) return [];
  const lines = readBatch(form);
  const twins: BatchLine[] = [];
  lines.forEach((line, index) => {
    const hint = line.row.querySelector<HTMLElement>(".batch-hint")!;
    const installments = line.row.querySelector<HTMLElement>(".batch-installments")!;
    installments.hidden = line.payment !== "card";
    line.row.classList.remove("is-duplicate");
    if (!batchFilled(line)) { hint.textContent = ""; return; }
    const card = line.cardId ? api.data!.cards.find((c) => c.id === line.cardId) : undefined;
    const parts: string[] = [];
    if (card && validIsoDate(line.date)) {
      const cycle = purchaseCycle(card, line.date);
      parts.push(`→ ${invoiceTitle(card, cycle)} (vence ${brDate(cycleDueDate(card, cycle))})${line.installments > 1 ? ` · ${line.installments}x de ${formatBrl(Math.floor((line.amount || 0) / line.installments))}` : ""}`);
    } else if (line.payment === "cash") parts.push("→ Sai da conta na data informada");
    const candidate = { id: "", kind: "expense" as const, payment: line.payment, amount_cents: line.amount ?? 0, date: line.date, card_id: line.cardId };
    const existing = line.amount ? similarEntries(api.data!.entries, candidate)[0] : undefined;
    const repeated = lines.slice(0, index).find((other) => batchFilled(other) && other.amount === line.amount && other.date === line.date &&
      other.payment === line.payment && other.cardId === line.cardId);
    if (existing || repeated) {
      twins.push(line);
      line.row.classList.add("is-duplicate");
      parts.push(existing ? `⚠ Já existe “${existing.description}” de ${formatBrl(existing.amount_cents)} em ${brDate(existing.date)}` : `⚠ Igual à linha ${lines.indexOf(repeated!) + 1} desta lista`);
    }
    hint.textContent = parts.join("  ");
  });
  const filled = lines.filter(batchFilled);
  const total = filled.reduce((sum, line) => sum + (line.amount || 0), 0);
  const summary = form.querySelector<HTMLElement>(".batch-summary");
  if (summary) summary.textContent = filled.length ? `${filled.length} lançamento${filled.length > 1 ? "s" : ""} · total ${formatBrl(total)}${twins.length ? ` · ${twins.length} possível(is) duplicata(s) marcada(s) em laranja` : ""}` : "";
  return twins;
}
function invoiceImport() {
  const data = api.data!;
  if (!api.allowed("entries") || !api.allowed("cards"))
    return '<section class="panel"><h3>Importação indisponível</h3><p>É necessário ter permissão para cadastrar gastos e cartões.</p></section>';
  const cards = data.cards.filter((card) => own(card) && !card.archived_at);
  if (!cards.length) return '<section class="panel"><h3>Cadastre um cartão antes de importar faturas.</h3></section>';
  const options = '<option value="">Selecione o cartão</option>' + cards.map((card) =>
    opt(card.id, card.name + ' · fecha dia ' + card.closing_day + ' e vence dia ' + card.due_day, invoiceImportCardId)).join('');
  const source = '<section class="panel"><form id="invoice-source-form" class="form-grid">' +
    field('invoice_card', 'Cartão de destino', '<select name="invoice_card" required>' + options + '</select>', true) +
    field('invoice_month', 'Mês em que a fatura vence', input('invoice_month', 'month', (() => { const card = data.cards.find((item) => item.id === invoiceImportCardId); return card ? cycleDueMonth(card, invoiceImportMonth) : month; })(), 'required')) +
    field('invoice_file', 'Arquivo CSV/TXT (máximo 1 MB)', '<input name="invoice_file" type="file" accept=".csv,.txt,.tsv,text/csv,text/plain">', true) +
    '<label class="wide"><span>Ou cole o texto das compras</span><textarea name="invoice_text" rows="5" placeholder="05/10/2026;Paraíba;76,89&#10;10/10/2026;Pijama + secante;78,78"></textarea></label>' +
    '<p class="fine wide">Para PDF com texto selecionável, copie os lançamentos e cole acima. PDFs digitalizados e imagens exigem OCR, ainda não incluído. Antes de confirmar, a leitura fica no seu navegador e não grava nem envia o arquivo.</p>' +
    '<button type="submit" class="primary wide">Ler fatura e revisar</button></form>' +
    invoiceImportWarnings.map((warning) => '<p class="fine">' + esc(warning) + '</p>').join('') + '</section>';
  const duplicates = invoiceImportRows.filter((row) => row.duplicate).length;
  const previewRows = invoiceImportRows.map((row, index) => '<tr class="' +
    (row.duplicate ? 'invoice-duplicate' : '') +
    '"><td><label><input type="checkbox" name="include_' + index + '" ' +
    (row.duplicate ? '' : 'checked') + ' aria-label="Importar compra ' + (index + 1) + '">' +
    (row.duplicate ? '<small>Possível duplicata</small>' : '') +
    '</label></td><td>' + input('date_' + index, 'date', row.date, 'required') +
    '</td><td>' + input('description_' + index, 'text', row.description, 'maxlength="160" required') +
    (row.installment_label ? '<small>Parcela: ' + esc(row.installment_label) + '</small>' : '') +
    '</td><td>' + moneyInput('amount_' + index, (row.amount_cents / 100).toFixed(2).replace('.', ',')) +
    '</td><td><select name="category_' + index + '">' + categoryOptions(row.category) +
    '</select></td></tr>').join('');
  const total = invoiceImportRows.reduce((sum, row) => sum + row.amount_cents, 0);
  const preview = !invoiceImportRows.length ? '' : '<section class="panel section-gap">' +
    '<h3>Prévia: ' + invoiceImportRows.length + ' compra(s) · ' + brl(total) + '</h3>' +
    '<p class="fine">' + duplicates + ' possível(is) duplicata(s), desmarcadas. Confira data, valor, categoria e cada parcela. A aprovação confirma a compra no cartão, mas não marca a fatura como paga.</p>' +
    '<form id="invoice-confirm-form"><div class="invoice-import-scroll"><table class="invoice-import-table">' +
    '<thead><tr><th>Importar</th><th>Data</th><th>Descrição</th><th>Valor (R$)</th><th>Categoria</th></tr></thead><tbody>' +
    previewRows + '</tbody></table></div>' +
    field('invoice_area', 'Área dos lançamentos', '<select name="invoice_area">' +
      opt('household', 'Casa / família', 'household') + opt('personal', 'Pessoal') +
      opt('business', 'Empresa') + '</select>') +
    '<div class="button-row"><button type="submit" class="primary">Confirmar compras selecionadas</button>' +
    button('invoice-clear', 'Limpar prévia', 'secondary') + '</div></form></section>';
  return '<section class="page-intro"><div><h2>Importar fatura</h2><p>Transforme compras de CSV ou texto em lançamentos associados ao cartão e ao mês correto, sem importações duplicadas.</p></div>' +
    button('nav', 'Voltar aos cartões', 'secondary', 'data-page="cards"') + '</section>' + source + preview;
}
// ---------------------------------------------------------------------------
// Tela de cartões: um painel por cartão, com o que importa primeiro
// (quanto pagar e até quando), histórico de faturas, compras e, por último,
// as opções de manutenção do cartão recolhidas em "Mais opções".
// ---------------------------------------------------------------------------
type CardState = "late" | "closed" | "open" | "future" | "paid" | "empty";
// Mesmos estados do Mobills: Aberta (ainda recebe compras), Fechada (fechou e ainda não venceu),
// Vencida, Paga, Futura (compras parceladas de meses seguintes) e Sem compras.
const cardStateLabel: Record<CardState, string> = { late: "Vencida", closed: "Fechada", open: "Aberta", future: "Futura", paid: "Paga", empty: "Sem compras" };
const cardStateOrder: Record<CardState, number> = { late: 0, closed: 1, open: 2, future: 3, paid: 4, empty: 5 };
function invoiceState(card: Data["cards"][number], cycle: string): CardState {
  const f = invoice(api.data!, card, cycle);
  const openCycle = purchaseCycle(card, today());
  if (!f.total && !f.returns) return cycle === openCycle ? "open" : "empty";
  if (f.remaining === 0) return "paid";
  if (cycle > openCycle) return "future";
  if (cycle === openCycle) return "open";
  return cycleDueDate(card, cycle) < today() ? "late" : "closed";
}
function invoiceHistory(c: Data["cards"][number], cycle: string, openMonth: string) {
  return `<div class="invoice-history" aria-label="Faturas anteriores e próximas">${cycleChoices(openMonth, 5, 1).reverse().map((h) => {
    const hf = invoice(api.data!, c, h);
    const state = invoiceState(c, h);
    return `<button type="button" class="invoice-chip is-${state} ${h === cycle ? "is-current" : ""}" data-action="open-invoice" data-month="${cycleDueMonth(c, h)}" data-cycle="${h}" data-card="${c.id}" aria-pressed="${h === cycle}" title="${esc(invoiceTitle(c, h))} · ${esc(invoiceDates(c, h))}"><span>${esc(monthName(cycleDueMonth(c, h)).replace(/\/\d{4}$/, "").slice(0, 3))}</span><strong>${hf.total ? brl(hf.total) : "—"}</strong><small>${cardStateLabel[state]}</small></button>`;
  }).join("")}</div>`;
}
function invoicePurchases(c: Data["cards"][number], cycle: string) {
  const d = api.data!;
  const f = invoice(d, c, cycle);
  const lines = invoiceInstallments(d.entries, c, cycle);
  const returns = invoiceReturns(d.entries, c, cycle).map((entry) => {
    const counted = !f.alignment || entry.date > f.alignment.cutoff_on;
    const can = (admin() || own(entry)) && api.allowed("entries");
    return `<div class="detail-line invoice-line"><div><strong>${esc(entry.description)}</strong><small>${entry.kind === "card_refund" ? `Estorno · ${esc(entry.category)}` : "Sobra de outra fatura"} · ${brDate(entry.date)}${counted ? "" : " · já estava no valor alinhado"}</small></div><strong class="positive">−${brl(entry.amount_cents)}</strong>${can ? `<span class="invoice-line-actions">${entry.kind === "card_refund" ? button("edit-entry", "Editar", "text-button", `data-id="${entry.id}"`) : ""}${deleteButton("entries", entry.id)}</span>` : ""}</div>`;
  }).join("");
  const returned = returns ? `<div class="card-returns"><h4>Abatimentos</h4>${returns}</div>` : "";
  if (!lines.length) return `<p class="fine card-empty-note">Nenhuma compra lançada nesta fatura.</p>${returned}`;
  const categories = Array.from(lines.reduce((totals, line) =>
    totals.set(line.entry.category, (totals.get(line.entry.category) || 0) + line.amount_cents), new Map<string, number>()).entries())
    .sort((a, b) => b[1] - a[1]);
  const rows = lines.map((line) => {
    const ex = f.alignment && d.invoice_alignment_exceptions.find((item) => item.alignment_id === f.alignment!.id && item.entry_id === line.entry.id);
    const after = ex?.count_after ?? (f.alignment ? line.entry.date > f.alignment.cutoff_on : false);
    const canFix = (admin() || own(line.entry)) && api.allowed("entries");
    const canPrev = addMonths(entryCycle(line.entry, c), -1) >= line.entry.date.slice(0, 7);
    const fix = canFix ? `<span class="invoice-line-actions">${button("fix-entry", "Mudar fatura…", "text-button", `data-id="${line.entry.id}"`)}${button("edit-entry", "Editar", "text-button", `data-id="${line.entry.id}"`)}${canPrev ? button("move-invoice", "‹ Fatura anterior", "text-button", `data-id="${line.entry.id}" data-dir="-1"`) : ""}${button("move-invoice", "Próxima fatura ›", "text-button", `data-id="${line.entry.id}" data-dir="1"`)}${deleteButton("entries", line.entry.id)}</span>` : "";
    const alignment = f.alignment && own(c) ? button("toggle-alignment-entry", after ? "Já estava no valor alinhado" : "Somar ao valor alinhado", "text-button", `data-id="${line.entry.id}" data-alignment="${f.alignment.id}" data-after="${after}"`) : "";
    return `<div class="detail-line invoice-line" ${canFix ? `draggable="true" data-drag-entry="${line.entry.id}" title="Arraste até outro mês da faixa acima para mudar a fatura"` : ""}><div><strong>${esc(line.entry.description)}</strong><small>${line.total > 1 ? `Parcela ${line.number}/${line.total} · ` : ""}${line.entry.invoice_debt ? "Dívida antiga · " : ""}${esc(line.entry.category)} · ${brDate(line.entry.date)}</small></div><strong>${brl(line.amount_cents)}</strong>${alignment}${fix}</div>`;
  }).join("");
  const breakdown = categories.length > 1 ? `<div class="card-category-breakdown"><h4>Por categoria</h4><div class="category-chart">${categories.map(([category, amount], index) => `<div class="category-row"><span><i style="background:var(--chart-${index % 4})"></i>${esc(category)}</span><strong>${brl(amount)}</strong><div class="bar"><b style="width:${f.total ? Math.round((amount / f.total) * 100) : 0}%;background:var(--chart-${index % 4})"></b></div></div>`).join("")}</div></div>` : "";
  return `<details class="card-purchases" ${lines.length <= 8 ? "open" : ""}><summary>${lines.length} compra${lines.length > 1 ? "s" : ""} nesta fatura</summary><p class="fine drag-hint">No computador, arraste uma compra até outro mês da faixa acima. No celular, toque em “Mudar fatura…”.</p>${rows}${breakdown}</details>${returned}`;
}
function cardMoreOptions(c: Data["cards"][number]) {
  const d = api.data!;
  const manage = own(c) && api.allowed("cards");
  const canDelete = manage && !d.entries.some((item) => item.card_id === c.id) && !d.documents.some((item) => item.card_id === c.id) && !d.invoice_alignments.some((item) => item.card_id === c.id);
  return `<details class="card-more"><summary>Mais opções do cartão</summary><p class="fine">Fecha dia ${c.closing_day} · vence dia ${c.due_day} · limite ${c.limit_cents === null ? "não informado" : brl(c.limit_cents)}</p><div class="button-row">${own(c) && api.allowed("entries") ? button("card-refund", "Lançar estorno", "text-button", `data-id="${c.id}"`) : ""}${share("cards", c)}${manage ? button("align-invoice", "Alinhar com o valor do banco", "text-button", `data-id="${c.id}"`) + button("edit-card", "Editar cartão", "text-button", `data-id="${c.id}"`) + button("merge-card", "Unir duplicado", "text-button", `data-id="${c.id}"`) + button("archive-card", "Arquivar", "text-button", `data-id="${c.id}"`) : ""}${canDelete ? deleteButton("cards", c.id) : ""}</div></details>`;
}
function cardPanel(c: Data["cards"][number], index: number) {
  const d = api.data!;
  const cycle = selectedCycle(c);
  const f = invoice(d, c, cycle);
  const state = invoiceState(c, cycle);
  const openMonth = purchaseCycle(c, today());
  const due = cycleDueDate(c, cycle);
  const canPay = own(c) && api.allowed("payments");
  const alignment = f.alignment ? `<p class="fine">Alinhada em ${brDate(f.alignment.cutoff_on)}: ${brl(f.alignment.total_cents)} + ${brl(f.added)} em compras posteriores. ${f.untracked > 0 ? `${brl(f.untracked)} sem compra detalhada.` : f.untracked < 0 ? `Confira ${brl(-f.untracked)} em compras anteriores acima do valor informado.` : "Compras anteriores conferidas."}</p>` : "";
  const today_ = cycle === openMonth ? "Compras de hoje entram nesta fatura."
    : `Compras de hoje entram na ${esc(invoiceTitle(c, openMonth).replace("Fatura", "fatura"))} (vence ${brDate(cycleDueDate(c, openMonth))}).`;
  return `<section class="panel card-panel card-state-${state}"><header class="card-head"><span class="card-swatch cc-${index % 3}" aria-hidden="true">${icon("cards")}</span><div><h3>${esc(c.name)}</h3><small>${esc(names(c.owner_id))} · fecha dia ${c.closing_day} · vence dia ${c.due_day}</small></div><span class="status-pill is-${state}">${cardStateLabel[state]}</span></header>
<div class="card-due"><div class="card-due-main"><span>${state === "paid" ? "Fatura paga" : `A pagar até ${brDate(due)}`}</span><strong>${brl(f.remaining)}</strong><small>${esc(invoiceTitle(c, cycle))} · fecha ${brDate(cycleClosingDate(c, cycle)).slice(0, 5)}</small></div><dl><div><dt>Total</dt><dd>${brl(f.total)}</dd></div><div><dt>Já pago</dt><dd>${brl(f.paid)}${f.overpaid ? ` <small>(sobra ${brl(f.overpaid)})</small>` : ""}</dd></div>${f.returns ? `<div><dt>Abatido</dt><dd>${brl(f.returns)}</dd></div>` : ""}</dl></div>
${f.overpaid > 0 && own(c) && api.allowed("entries") ? `<div class="hint-banner card-overpaid"><div><strong>Sobraram ${brl(f.overpaid)} nesta fatura</strong><p>Se o banco abateu esse valor da seguinte, leve a sobra. Se falta alguma compra aqui, lance a compra em vez disso.</p>${button("carry-credit", "Levar sobra para a próxima fatura", "secondary", `data-id="${c.id}" data-cycle="${cycle}"`)}</div></div>` : ""}
${canPay && f.remaining > 0 ? `<div class="card-primary">${button("card-payment", "Registrar pagamento", "primary", `data-id="${c.id}"`)}</div>` : ""}
${invoiceHistory(c, cycle, openMonth)}<p class="fine card-today">${today_} ${cycle !== openMonth ? button("open-invoice", "Ver", "text-button", `data-month="${cycleDueMonth(c, openMonth)}"`) : ""}</p>${alignment}
${invoicePurchases(c, cycle)}${cardMoreOptions(c)}</section>`;
}
function cards() {
  const d = api.data!;
  const duplicates = d.cards.filter((card) => !card.archived_at && d.cards.some((other) => other.id !== card.id && !other.archived_at && other.owner_id === card.owner_id && other.name.trim().toLocaleLowerCase() === card.name.trim().toLocaleLowerCase() && other.closing_day === card.closing_day && other.due_day === card.due_day));
  const availableCards = d.cards.filter((card) => !card.archived_at);
  const owners = d.members.filter((member) => availableCards.some((card) => card.owner_id === member.user_id));
  const visibleCards = availableCards.filter((card) =>
    (cardIdFilter === "all" || card.id === cardIdFilter) &&
    (cardOwnerFilter === "all" || card.owner_id === cardOwnerFilter) &&
    (cardStatusFilter === "all" || (cardStatusFilter === "open" ? invoice(d, card, selectedCycle(card)).remaining > 0 : invoice(d, card, selectedCycle(card)).remaining === 0)))
    .sort((a, b) => cardStateOrder[invoiceState(a, selectedCycle(a))] - cardStateOrder[invoiceState(b, selectedCycle(b))] || cardDueDate(a).localeCompare(cardDueDate(b)));
  // Cartão sem compras neste mês vira uma linha compacta (a menos que tenha sido escolhido no filtro).
  const full = visibleCards.filter((card) => cardIdFilter !== "all" || invoice(d, card, selectedCycle(card)).total > 0);
  const quiet = visibleCards.filter((card) => !full.includes(card));
  const invoiceTotal = visibleCards.reduce((sum, card) => sum + invoice(d, card, selectedCycle(card)).total, 0);
  const openTotal = visibleCards.reduce((sum, card) => sum + invoice(d, card, selectedCycle(card)).remaining, 0);
  const nextDue = visibleCards.filter((card) => invoice(d, card, selectedCycle(card)).remaining > 0 && cardDueDate(card) >= today())
    .map((card) => ({ card, date: cardDueDate(card) })).sort((a, b) => a.date.localeCompare(b.date))[0];
  const late = visibleCards.filter((card) => invoiceState(card, selectedCycle(card)) === "late");
  const filtering = cardIdFilter !== "all" || cardOwnerFilter !== "all" || cardStatusFilter !== "all";
  const stepper = `<div class="month-stepper" role="group" aria-label="Trocar o mês das faturas">${button("shift-month", "‹ " + esc(monthName(addMonths(month, -1)).replace(/\/\d{4}$/, "")), "secondary", `data-dir="-1" aria-label="Faturas que vencem em ${esc(monthName(addMonths(month, -1)))}"`)}<strong>${esc(monthName(month))}</strong>${button("shift-month", esc(monthName(addMonths(month, 1)).replace(/\/\d{4}$/, "")) + " ›", "secondary", `data-dir="1" aria-label="Faturas que vencem em ${esc(monthName(addMonths(month, 1)))}"`)}${month !== today().slice(0, 7) ? button("shift-month", "Voltar para este mês", "text-button", 'data-dir="0"') : ""}</div>`;
  const summary = `<section class="panel cards-summary"><div class="cards-summary-numbers"><div><span class="eyebrow">FALTA PAGAR</span><strong>${brl(openTotal)}</strong></div><div><span class="eyebrow">TOTAL DAS FATURAS</span><strong>${brl(invoiceTotal)}</strong></div><div><span class="eyebrow">PRÓXIMO VENCIMENTO</span><strong>${nextDue ? `${esc(nextDue.card.name)} · ${brDate(nextDue.date).slice(0, 5)}` : "Nenhum"}</strong></div></div>${late.length ? `<p class="cards-late-alert">${late.length === 1 ? `A fatura do ${esc(late[0].name)} está vencida.` : `${late.length} faturas estão vencidas.`} Se já pagou, registre o pagamento; se não, veja a ordem sugerida no ${button("nav", "Ajudante", "text-button", 'data-page="assistant"')}.</p>` : ""}<details class="card-filters-toggle" ${filtering ? "open" : ""}><summary>Filtrar cartões${filtering ? " (filtro ativo)" : ""}</summary><div class="card-filters"><label><span>Cartão</span><select name="card_id_filter">${opt("all", "Todos os cartões", cardIdFilter)}${availableCards.map((card) => opt(card.id, card.name, cardIdFilter)).join("")}</select></label><label><span>Titular</span><select name="card_owner_filter">${opt("all", "Todos os titulares", cardOwnerFilter)}${owners.map((member) => opt(member.user_id, member.display_name, cardOwnerFilter)).join("")}</select></label><label><span>Situação</span><select name="card_status_filter">${opt("all", "Todas as faturas", cardStatusFilter)}${opt("open", "Com valor em aberto", cardStatusFilter)}${opt("paid", "Quitadas", cardStatusFilter)}</select></label></div>${filtering ? button("clear-card-filters", "Limpar filtros", "text-button") : ""}</details></section>`;
  const quietList = quiet.length ? `<details class="panel section-gap cards-quiet"><summary>${quiet.length} cart${quiet.length > 1 ? "ões" : "ão"} sem compras com vencimento em ${esc(monthName(month).replace(/\/\d{4}$/, ""))}</summary>${quiet.map((card) => `<div class="detail-line cards-quiet-row"><div><strong>${esc(card.name)}</strong><small>${esc(names(card.owner_id))} · vence ${brDate(cardDueDate(card)).slice(0, 5)}</small></div>${button("focus-card", "Abrir", "text-button", `data-id="${card.id}"`)}</div>`).join("")}</details>` : "";
  const archived = d.cards.some((c) => c.archived_at) ? `<details class="panel section-gap"><summary>Cartões arquivados (${d.cards.filter((c) => c.archived_at).length})</summary>${d.cards.filter((c) => c.archived_at).map((c) => `<p class="detail-line">${esc(c.name)} · ${esc(names(c.owner_id))}${c.merged_into_id ? ` · unido a ${esc(d.cards.find((item) => item.id === c.merged_into_id)?.name || "outro cartão")}` : ""}${!c.merged_into_id && own(c) && api.allowed("cards") ? button("restore-card", "Restaurar", "text-button", `data-id="${c.id}"`) : ""}</p>`).join("")}</details>` : "";
  return `<section class="page-intro cards-intro"><div><h2>Faturas que vencem em ${esc(monthName(month))}</h2><p>Cada fatura aparece no mês em que vence, como no app do banco.</p>${stepper}</div><div class="button-row">${api.allowed("entries") ? button("open-batch", icon("plus") + " Lançar vários") : ""}${button("nav", "Ajudante", "secondary", 'data-page="assistant"')}${api.allowed("cards") ? button("add-card", "Adicionar cartão", "secondary") : ""}${button("nav", "Importar fatura", "secondary", 'data-page="invoice-import"')}</div></section>${adminFinancialNotes()}${duplicates.length ? `<div class="hint-banner">${icon("cards")}<div><strong>Possíveis cartões duplicados</strong><p>${[...new Set(duplicates.map((item) => item.name))].map(esc).join(", ")}. Em “Mais opções do cartão”, toque em “Unir duplicado”. Compras e anexos serão preservados.</p></div></div>` : ""}${(() => { const n = reviewItems().length; return n ? `<div class="hint-banner review-banner">${icon("check")}<div><strong>${n} compra${n > 1 ? "s estão" : " está"} numa fatura diferente da data da compra</strong><p>Confira se o banco cobrou mesmo em outra fatura ou corrija com um toque.</p></div>${button("open-review", "Conferir", "secondary")}</div>` : ""; })()}${summary}${cardsTrack(d, visibleCards)}<div class="card-grid">${full.map(cardPanel).join("") || (availableCards.length ? '<p class="fine">Nenhum cartão com compras neste mês.</p>' : empty("Cadastre seu primeiro cartão", "add-card"))}</div>${quietList}${archived}`;
}
const mesCurto = (value: string) => `${monthName(value).slice(0, 3)}/${value.slice(2, 4)}`;
const larguraBarra = (value: number, maximo: number) => value > 0 && maximo > 0 ? Math.max(3, Math.round(value / maximo * 100)) : 0;
/** Acompanhamento dos cartões: compras por mês, próximas faturas e parcelamentos (só leitura). */
function cardsTrack(d: Data, shown: Data["cards"]) {
  if (!shown.length) return "";
  const view = { ...d, cards: shown };
  const hoje = today();
  const compras = comprasNoCartaoPorMes(view, hoje.slice(0, 7), 6);
  const faturas = proximasFaturas(view, hoje.slice(0, 7), 6);
  const parcelas = parcelamentosAtivos(view, hoje);
  if (!compras.some((item) => item.total) && !faturas.some((item) => item.total) && !parcelas.length) return "";
  const maxCompra = Math.max(...compras.map((item) => item.total));
  const maxFatura = Math.max(...faturas.map((item) => item.total));
  const linhasCompra = compras.map((item) => `<li class="track-row${item.month === hoje.slice(0, 7) ? " is-now" : ""}"><span class="track-label">${esc(mesCurto(item.month))}</span><span class="track-bar" aria-hidden="true"><b class="vista" style="width:${larguraBarra(item.total, maxCompra)}%"></b></span><span class="track-value"><strong>${brl(item.total)}</strong><small>${item.count ? `${item.count} compra${item.count > 1 ? "s" : ""}` : "sem compras"}</small></span></li>`).join("");
  const linhasFatura = faturas.map((item) => `<li class="track-row${item.month === month ? " is-now" : ""}"><button type="button" class="track-label track-link" data-action="cards-go-month" data-month="${item.month}" aria-label="Ver faturas de ${esc(monthName(item.month))}">${esc(mesCurto(item.month))}</button><span class="track-bar" aria-hidden="true"><b class="parcelado" style="width:${larguraBarra(item.parcelado, maxFatura)}%"></b><b class="vista" style="width:${larguraBarra(item.avista, maxFatura)}%"></b></span><span class="track-value"><strong>${brl(item.total)}</strong><small>${item.parcelado ? `${brl(item.parcelado)} em parcelas` : item.total ? "sem parcelas" : "sem fatura"}</small></span></li>`).join("");
  const restante = parcelas.reduce((sum, item) => sum + item.restanteCents, 0);
  const porMes = parcelas.reduce((sum, item) => sum + item.parcelaCents, 0);
  const listaParcelas = parcelas.length ? `<section class="track-block track-installments"><div class="track-head"><div><h4>Parcelamentos em andamento</h4><p class="fine">${parcelas.length} compra${parcelas.length > 1 ? "s" : ""} parcelada${parcelas.length > 1 ? "s" : ""} com parcelas por vir. Soma das parcelas de um mês: ${brl(porMes)}.</p></div><div class="track-total"><span>AINDA FALTA PAGAR</span><strong>${brl(restante)}</strong></div></div><div class="track-installs">${parcelas.map((item) => {
    const feitas = item.jaFaturadas;
    return `<article class="track-install"><div class="track-install-main"><strong>${esc(item.entry.description)}</strong><small>${esc(item.card.name)} · comprado em ${dateShort(item.entry.date)}</small></div><div class="track-install-nums"><strong>${brl(item.parcelaCents)} <small>por mês</small></strong><small>Parcela ${feitas + 1} de ${item.total} · faltam ${item.restantes} · ${brl(item.restanteCents)} no total · termina em ${esc(monthName(item.ultimoVencimento))}</small></div><span class="track-progress" role="img" aria-label="${feitas} de ${item.total} parcelas já faturadas"><b style="width:${Math.round(feitas / item.total * 100)}%"></b></span>${button("cards-go-month", "Ver fatura", "text-button", `data-month="${item.proximoVencimento}"`)}</article>`;
  }).join("")}</div></section>` : "";
  return `<section class="panel cards-track" aria-labelledby="cards-track-title"><div class="panel-title"><div><span class="eyebrow">ACOMPANHE O CARTÃO</span><h3 id="cards-track-title">Gastos, parcelas e próximas faturas</h3></div></div><div class="track-grid"><section class="track-block"><h4>Comprado no cartão por mês</h4><p class="fine">Valor cheio das compras, no dia em que foram feitas.</p><ul class="track-bars">${linhasCompra}</ul></section><section class="track-block"><h4>Próximas faturas</h4><p class="fine">Pelo mês de vencimento. Toque no mês para abrir as faturas dele.</p><ul class="track-bars">${linhasFatura}</ul><p class="track-legend"><span><i class="parcelado"></i>Parcelas</span><span><i class="vista"></i>Compras à vista no cartão</span></p></section></div>${listaParcelas}</section>`;
}
/** Início: como foi o mês anterior e o que vence no próximo mês em faturas e dívidas (só leitura). */
function overviewTrack(data: Data, selectedMonth: string, monthly: boolean) {
  const anterior = addMonths(selectedMonth, -1);
  const proximo = addMonths(selectedMonth, 1);
  const r = resumoDoMes(data, anterior);
  const dividas = dividasDoMes(data, data.debts.filter(own), proximo);
  const nomeAnterior = monthName(anterior), nomeProximo = monthName(proximo);
  const categorias = r.categorias.map((item) => `<p class="detail-line"><span>${esc(item.name)}</span> <strong>${brl(item.total)}</strong></p>`).join("");
  const passado = r.temMovimento
    ? `<div class="track-numbers"><div><span>Entrou</span><strong>${brl(r.received)}</strong></div><div><span>Saiu das contas</span><strong>${brl(r.paid)}</strong></div><div><span>${r.sobrou >= 0 ? "Sobrou" : "Faltou"}</span><strong class="${r.sobrou >= 0 ? "pos" : "neg"}">${brl(Math.abs(r.sobrou))}</strong></div><div><span>Gastos lançados</span><strong>${brl(r.spending)}</strong></div></div><p class="fine">Faturas pagas: ${brl(r.faturasPagas)} · Dívidas pagas: ${brl(r.dividasPagas)}. "Sobrou" é o que entrou menos o que saiu das contas no mês.</p>${categorias ? `<div class="track-cats"><h4>Onde mais gastou</h4>${categorias}</div>` : ""}`
    : `<p class="fine">Nenhum lançamento em ${esc(nomeAnterior)}.</p>`;
  const linhasFatura = dividas.faturas.map((item) => `<p class="detail-line"><span>Fatura do cartão ${esc(item.card.name)}</span> <strong>${brl(item.cents)}</strong></p>`).join("");
  const linhasDivida = dividas.dividas.map((item) => `<p class="detail-line"><span>${esc(item.debt.name)} · ${item.number ? `parcela ${item.number} de ${item.total} · ` : ""}vence ${dateShort(item.date)}</span> <strong>${brl(item.cents)}</strong></p>`).join("");
  const futuro = dividas.total
    ? `<div class="track-total"><span>A PAGAR EM ${esc(nomeProximo.toUpperCase())}</span><strong>${brl(dividas.total)}</strong></div>${linhasFatura}${linhasDivida}`
    : `<p class="fine">Nada vence em ${esc(nomeProximo)} entre faturas de cartão e dívidas cadastradas.</p>`;
  const saldo = data.debts.filter(own).length ? `<p class="fine">Saldo devedor das dívidas cadastradas: ${dividas.saldoDesconhecido && !dividas.saldoDevedor ? "a conferir" : brl(dividas.saldoDevedor)}${dividas.saldoDesconhecido && dividas.saldoDevedor ? ` (mais ${dividas.saldoDesconhecido} sem saldo informado)` : ""}.</p>` : "";
  const nomeAtual = monthName(selectedMonth);
  const cartao = gastosNoCartao(data, selectedMonth);
  const maxCategoria = Math.max(0, ...cartao.categorias.map((item) => item.total));
  const fatia = cartao.gastosDoMes ? Math.round(cartao.total / cartao.gastosDoMes * 100) : 0;
  const linhasCartao = cartao.porCartao.map((item) => `<p class="detail-line"><span>${esc(item.card.name)} <small>${item.count ? `${item.count} compra${item.count > 1 ? "s" : ""} no mês` : "sem compras no mês"} · fatura a pagar neste mês ${brl(item.fatura)}</small></span> <strong>${brl(item.total)}</strong></p>`).join("");
  const linhasCategoria = cartao.categorias.map((item) => `<li class="track-row"><span class="track-label track-cat">${esc(item.name)}</span><span class="track-bar" aria-hidden="true"><b class="vista" style="width:${larguraBarra(item.total, maxCategoria)}%"></b></span><span class="track-value"><strong>${brl(item.total)}</strong></span></li>`).join("");
  const painelCartao = cartao.total || cartao.porCartao.length
    ? `<div class="track-total"><span>COMPRADO NO CARTÃO EM ${esc(nomeAtual.toUpperCase())}</span><strong>${brl(cartao.total)}</strong></div><p class="fine">${cartao.count} compra${cartao.count === 1 ? "" : "s"}${cartao.gastosDoMes ? ` · ${fatia}% dos gastos lançados no mês` : ""}. Valor cheio, mesmo das compras parceladas.</p>${linhasCartao}${linhasCategoria ? `<div class="track-cats"><h4>Para onde foi o gasto do cartão</h4><ul class="track-bars">${linhasCategoria}</ul></div>` : ""}`
    : `<p class="fine">Nenhuma compra no cartão em ${esc(nomeAtual)}.</p>`;
  const colunas = [selectedMonth, proximo].map((mes) => ({ mes, ...comprometidoDoMes(data, data.debts.filter(own), mes) })).map((item) => `<div class="track-commit"><h4>${item.mes === selectedMonth ? "Este mês" : "Próximo mês"} · ${esc(monthName(item.mes))}</h4><p class="detail-line"><span>Faturas de cartão a pagar${item.faturasParceladas ? ` <small>${brl(item.faturasParceladas)} são parcelas</small>` : ""}</span> <strong>${brl(item.faturas)}</strong></p><p class="detail-line"><span>Contas pendentes</span> <strong>${brl(item.contas)}</strong></p><p class="detail-line"><span>Parcelas de dívidas</span> <strong>${brl(item.dividas)}</strong></p><div class="track-total"><span>JÁ COMPROMETIDO</span><strong>${brl(item.total)}</strong></div></div>`).join("");
  const topo = `<div class="overview-track"><section class="panel" aria-labelledby="track-card-title"><div class="panel-title"><div><span class="eyebrow">CARTÕES DE CRÉDITO</span><h3 id="track-card-title">Gastos no cartão em ${esc(nomeAtual)}</h3></div>${button("nav", "Abrir cartões", "text-button", 'data-page="cards"')}</div>${painelCartao}</section><section class="panel" aria-labelledby="track-commit-title"><div class="panel-title"><div><span class="eyebrow">COMPROMISSOS</span><h3 id="track-commit-title">Já comprometido neste mês e no próximo</h3></div></div><div class="track-commit-grid">${colunas}</div><p class="fine">Só o que já está lançado e ainda não foi pago. Gastos que ainda vão acontecer no mês não entram.</p></section></div>`;
  return `${topo}<div class="overview-track"><section class="panel" aria-labelledby="track-prev-title"><div class="panel-title"><div><span class="eyebrow">COMO FOI O MÊS ANTERIOR</span><h3 id="track-prev-title">${esc(nomeAnterior)}</h3></div>${monthly ? button("shift-month", "Abrir este mês", "text-button", 'data-dir="-1"') : ""}</div>${passado}${r.temMovimento ? button("accountant-month", "Conferir no Contador", "text-button", `data-month="${anterior}"`) : ""}</section><section class="panel" aria-labelledby="track-next-title"><div class="panel-title"><div><span class="eyebrow">DÍVIDAS DO PRÓXIMO MÊS</span><h3 id="track-next-title">${esc(nomeProximo)}</h3></div>${button("nav", "Ver cartões", "text-button", 'data-page="cards"')}</div>${futuro}<p class="fine">Faturas e parcelas de dívidas que ainda não foram pagas. A previsão abaixo já inclui essas faturas e parcelas.</p>${saldo}</section></div>`;
}
function loanSchedule(debt: Debt, entries: Entry[]) {
  if (!debt.installment_count || !debt.first_due_date || !debt.installment_cents) return "";
  const payments = entries.filter((entry) => entry.kind === "debt_payment" && entry.debt_id === debt.id && entry.status === "paid");
  const unlinked = payments.filter((entry) => !entry.debt_installment_number).reduce((sum, entry) => sum + entry.amount_cents, 0);
  const rows = Array.from({ length: debt.installment_count }, (_, index) => {
    const number = index + 1;
    const date = new Date(`${debt.first_due_date}T12:00:00Z`);
    const day = date.getUTCDate();
    date.setUTCDate(1);
    date.setUTCMonth(date.getUTCMonth() + index);
    const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
    date.setUTCDate(Math.min(day, last));
    const paid = payments.filter((entry) => entry.debt_installment_number === number).reduce((sum, entry) => sum + entry.amount_cents, 0);
    const label = paid >= debt.installment_cents! ? "Pago" : paid ? `Parcial: ${brl(paid)}` : "Em aberto";
    return `<p class="detail-line">${number}/${debt.installment_count} · ${date.toISOString().slice(0, 10).split("-").reverse().join("/")} · ${brl(debt.installment_cents!)} <small>${label}</small></p>`;
  });
  return `<details><summary>Ver calendário de parcelas</summary>${rows.join("")}${unlinked ? `<p class="fine">${brl(unlinked)} em pagamentos sem parcela vinculada. Edite o lançamento para associar.</p>` : ""}</details>`;
}
const statementViewer = () => ({ id: api.userId || "", admin: admin() });
function accountsAtLogin(data: Data) {
  const viewer = statementViewer();
  const range = selectedRange(overviewPeriod);
  const cards = data.accounts.map((account) => {
    const view = accountStatement(data, account, viewer, range.start, range.end);
    if (!view) return "";
    return `<article class="account-cash-card${accountDetail === account.id ? " is-open" : ""}" data-action="account-detail" data-id="${esc(account.id)}"><small>${account.owner_id === viewer.id ? "Minha conta" : esc(names(account.owner_id))}</small><b>${esc(account.name)}</b><strong>${view.current === null ? "Saldo não informado" : brl(view.current)}</strong><small data-account-base>${account.balance_date && account.opening_cents !== null ? `Saldo-base: <time datetime="${esc(account.balance_date)}">${esc(brDate(account.balance_date))}</time>` : "Sem saldo-base confirmado"}</small><small data-account-movement>${view.lastVisibleMovementDate ? `Último movimento visível: <time datetime="${esc(view.lastVisibleMovementDate)}">${esc(brDate(view.lastVisibleMovementDate))}</time>` : "Sem movimento visível"}</small><small>Entrou ${brl(view.incoming)} · Saiu ${brl(view.outgoing)}</small><span class="account-cash-actions">${button("account-detail", accountDetail === account.id ? "Ocultar detalhes" : "Detalhes", "text-button", `data-id="${esc(account.id)}" aria-expanded="${accountDetail === account.id}" aria-controls="account-detail" aria-label="${accountDetail === account.id ? "Ocultar" : "Ver"} detalhes: ${esc(account.name)}"`)}${button("account-statement", "Ver extrato", "text-button", `data-id="${esc(account.id)}" aria-label="Ver extrato: ${esc(account.name)}"`)}</span></article>`;
  }).join("");
  const debts = data.debts.filter(own);
  const debt = debts.map((d) => debtRemaining(d, data.entries)).filter((n): n is number => n !== null);
  const unknownDebts = debts.length - debt.length;
  const knownDebtTotal = debt.reduce((sum, n) => sum + n, 0);
  const debtSummary = knownDebtTotal > 0 ? brl(knownDebtTotal) : unknownDebts ? "Saldo a conferir" : brl(0);
  return `<section class="panel account-cash-overview" aria-label="Saldos e dívidas"${accountDetail ? " data-detail-open" : ""}><div class="panel-title"><div><span class="eyebrow">NA ENTRADA</span><h3>Saldos e dívidas</h3></div>${button("nav","Contas e dívidas","secondary",'data-page="accounts"')}</div><p class="fine">Saldos calculados pelo app; não são consulta ao banco. Entradas e saídas do período selecionado.</p>${accountDetailPanel(data, viewer, range)}<div class="account-cash-cards">${cards || '<p class="fine">Nenhuma conta disponível.</p>'}${debts.length ? `<article class="account-cash-card" data-debt-card><small>Separado do saldo das contas</small><b>Dívidas registradas</b><strong>${debtSummary}</strong><small>${unknownDebts ? `${knownDebtTotal > 0 ? "Total parcial. " : ""}${unknownDebts} ${unknownDebts === 1 ? "registro sem valor confirmado" : "registros sem valor confirmado"}.` : "Sem valores pendentes de conferência."}</small><small>Cheque especial fica na conta. Faturas ficam em Cartões.</small>${button("nav","Ver dívidas","text-button",'data-page="accounts"')}</article>` : ""}</div></section>`;
}
function accountDetailPanel(data: Data, viewer: { id: string; admin: boolean }, range: { start: string; end: string }) {
  const account = data.accounts.find((item) => item.id === accountDetail);
  if (!account) return "";
  const view = accountStatement(data, account, viewer, range.start, range.end);
  if (!view) return "";
  const titles: Record<Entry["kind"], string> = { income: "Receita", expense: "Despesa", transfer: "Transferência", card_payment: "Pagamento de fatura", debt_payment: "Pagamento de dívida", card_refund: "Estorno", card_credit: "Sobra de fatura" };
  const linha = caminhoLinha(serieSaldo(view.rows), 320, 112);
  const grafico = linha
    ? `<div class="account-detail-chart private-amount" role="img" aria-label="Linha do saldo ao longo do período"><svg viewBox="0 0 320 112" preserveAspectRatio="none" aria-hidden="true"><path class="area" d="${linha.area}"/><path class="line" d="${linha.d}"/><circle cx="${linha.x.at(-1)!.toFixed(1)}" cy="${linha.y.at(-1)!.toFixed(1)}" r="4.5"/></svg></div>`
    : `<p class="fine account-detail-empty">Ainda não há movimentos com saldo calculado neste período para desenhar a linha.</p>`;
  const entrou = parteEntradas(view.incoming, view.outgoing);
  const recentes = view.rows.slice(0, 5).map(({ entry, delta }) => `<li><div><b>${esc(entry.description || titles[entry.kind])}</b><small>${esc(dateShort(entry.date))} · ${esc(titles[entry.kind])}</small></div><strong class="${delta > 0 ? "positive" : "negative"}">${delta > 0 ? "+" : "−"} ${brl(Math.abs(delta))}</strong></li>`).join("");
  return `<aside class="account-detail" id="account-detail" role="region" aria-labelledby="account-detail-title" tabindex="-1" data-enter="${accountDetailEnter ? "1" : "0"}"><button type="button" class="account-detail-scrim" data-action="close-account-detail" tabindex="-1" aria-hidden="true"></button><div class="account-detail-sheet"><header><div><span class="eyebrow">DETALHE DA CONTA</span><h4 id="account-detail-title">${esc(account.name)}</h4></div>${button("close-account-detail", "Fechar", "secondary", 'aria-label="Fechar detalhe da conta"')}</header><div class="account-detail-total"><span>Saldo calculado</span><strong>${view.current === null ? "Saldo não informado" : brl(view.current)}</strong></div>${grafico}<div class="account-detail-split" aria-label="Entradas e saídas do período"><div class="bar" aria-hidden="true"><i style="width:${entrou}%"></i></div><p><span>Entrou <strong>${brl(view.incoming)}</strong></span><span>Saiu <strong>${brl(view.outgoing)}</strong></span></p></div>${recentes ? `<h5>Últimos movimentos</h5><ul class="account-detail-rows">${recentes}</ul>` : `<p class="fine">Nenhum movimento visível neste período.</p>`}<div class="account-detail-actions">${button("account-statement", "Ver extrato completo", "primary", `data-id="${esc(account.id)}"`)}</div></div></aside>`;
}
function statementFor(account: Data["accounts"][number], data: Data) {
  const range = selectedRange("monthly");
  const statement = accountStatement(data, account, statementViewer(), range.start, range.end);
  if (!statement) return "";
  const titles: Record<Entry["kind"], string> = { income: "Receita", expense: "Despesa", transfer: "Transferência", card_payment: "Pagamento de fatura", debt_payment: "Pagamento de dívida", card_refund: "Estorno", card_credit: "Sobra de fatura" };
  return `<details class="account-statement" id="acc-statement-${esc(account.id)}" ${selectedStatement === account.id ? "open" : ""}><summary>Extrato da conta · ${esc(rangeLabel("monthly"))}</summary><div class="account-statement-totals"><div><span>Entradas</span><strong>${brl(statement.incoming)}</strong></div><div><span>Saídas</span><strong>${brl(statement.outgoing)}</strong></div></div><p class="fine">Movimentos confirmados vinculados à conta. Compras no cartão, lançamentos sem conta e valores pendentes não entram.</p>${statement.rows.length ? `<ul class="account-statement-rows">${statement.rows.map(({ entry, delta, inBase, after }) => `<li class="account-statement-row" data-flow="${delta > 0 ? "in" : "out"}"><div><b>${esc(entry.description || titles[entry.kind])}</b><small>${esc(dateShort(entry.date))} · ${esc(titles[entry.kind])}${inBase ? " · já incluído no saldo-base" : ""}</small></div><div class="movement-value"><strong class="private-amount">${delta > 0 ? "+" : "−"}${formatBrl(Math.abs(delta))}</strong>${after !== null ? `<small class="movement-balance">Após: ${brl(after)}</small>` : ""}</div></li>`).join("")}</ul>` : '<p class="fine">Sem movimentos confirmados nesse mês.</p>'}</details>`;
}
function accounts() {
  const d = api.data!;
  return `<section class="page-intro"><div><h2>Cada conta, cada compromisso.</h2><p>Abra o extrato da conta e use o mês de referência para navegar no histórico.</p></div><div class="button-row">${api.allowed("cards") ? button("add-account", "Nova conta") : ""}${api.allowed("entries") ? button("transfer", "Transferir entre contas", "secondary") + button("add-debt", "Novo empréstimo ou dívida", "secondary") : ""}</div></section><div class="card-grid">${d.accounts
    .filter((a) => a.area !== "personal" || canViewAccountStatement(a, statementViewer()))
    .map((a) => {
      const canSeeBalance = own(a) || admin() || (a.shared && a.share_balance);
      const b = canSeeBalance ? balance(d, a) : null;
      const checks = d.account_balance_checks.filter((item) => item.account_id === a.id).sort((x, y) => y.created_at.localeCompare(x.created_at));
      return `<section class="panel"><span class="eyebrow">${esc(a.area === "business" ? "EMPRESA" : a.area === "household" ? "LAR" : "PESSOAL")}</span><h3>${esc(a.name)}</h3><strong class="large-number">${!canSeeBalance ? "Saldo privado" : b === null ? "Saldo desconhecido" : brl(b)}</strong><p class="fine">${!canSeeBalance ? "O titular não compartilhou o saldo desta conta." : a.balance_date ? `Base em ${a.balance_date}. Pagamentos, receitas e transferências posteriores já entram no saldo.` : "Informe saldo e data-base para calcular movimentos."}</p><div class="button-row">${share("accounts", a)}${admin() && a.shared ? button("share-balance", a.share_balance ? "Ocultar saldo da família" : "Compartilhar saldo com a família", "text-button", `data-id="${a.id}"`) : ""}${own(a) && api.allowed("entries") ? button("transfer", "Transferir", "secondary", `data-id="${a.id}"`) : ""}${own(a) && api.allowed("cards") ? button("edit-account", "Conferir saldo / editar", "text-button", `data-id="${a.id}"`) + deleteButton("accounts", a.id) : ""}</div>${statementFor(a, d)}${checks.length && own(a) ? `<details><summary>Histórico de saldos conferidos</summary>${checks.map((item) => `<p class="detail-line">${item.balance_date || "Sem data"} · ${item.balance_cents === null ? "Saldo removido" : brl(item.balance_cents)} <small>registrado em ${item.created_at.slice(0, 10).split("-").reverse().join("/")}</small></p>`).join("")}</details>` : ""}</section>`;
    })
    .join(
      "",
    )}</div><section class="panel section-gap"><div class="panel-title"><h3>Dívidas e compromissos</h3><span class="badge">Principal separado dos juros</span></div>${
    d.debts
      .filter(own)
      .map((debt) => {
        const paid = d.entries
          .filter(
            (e) =>
              e.kind === "debt_payment" &&
              e.debt_id === debt.id &&
              e.status === "paid",
          )
          .reduce((s, e) => s + e.amount_cents, 0);
        return `<article class="record"><span class="record-icon">${icon("debt")}</span><div class="record-info"><strong>${esc(debt.name)}</strong><small>${esc(debt.creditor)} · ${esc(names(debt.owner_id))}${debt.due_date ? " · vence " + debt.due_date : ""}${debt.installment_count ? ` · ${debt.installment_count} parcelas de ${brl(debt.installment_cents || 0)}` : ""}</small>${loanSchedule(debt, d.entries)}</div><strong>${debt.balance_cents === null ? "Saldo desconhecido" : brl(Math.max(0, debt.balance_cents - paid))}</strong><div class="record-actions">${share("debts", debt)}${own(debt) && api.allowed("payments") ? button("debt-payment", "Pagar principal", "secondary", `data-id="${debt.id}"`) : ""}${own(debt) && api.allowed("entries") ? button("edit-debt", "Editar plano", "text-button", `data-id="${debt.id}"`) + deleteButton("debts", debt.id) : ""}</div></article>`;
      })
      .join("") || empty("Nenhuma dívida cadastrada", "add-debt")
  }<p class="fine">Juros e taxas devem ser registrados como despesa. Pagamentos de principal não são contados novamente nos gastos.</p></section>`;
}
function pantry() {
  const d = api.data!;
  return `<section class="page-intro"><div><h2>Uma despensa bem cuidada.</h2><p>Saiba o que tem, o que acaba e o que precisa comprar.</p></div>${api.allowed("pantry") ? button("add-pantry", icon("plus") + " Cadastrar produto") : ""}</section><div class="hint-banner">${icon("pantry")}<div><strong>Previsões que respeitam sua rotina</strong><p>A quantidade estimada usa o consumo diário cadastrado. Faça uma contagem e ajuste sempre que necessário.</p></div></div><div class="pantry-grid">${
    d.pantry
      .map((p) => {
        const f = forecast(p),
          low = f.stock <= p.minimum;
        return `<section class="panel pantry-card"><div class="panel-title"><span class="pantry-emoji">${/leite/i.test(p.name) ? "🥛" : /café/i.test(p.name) ? "☕" : /arroz/i.test(p.name) ? "🍚" : "📦"}</span><span class="badge ${low ? "warning-badge" : ""}">${low ? "Repor em breve" : "Em estoque"}</span></div><h3>${esc(p.name)}</h3><strong class="large-number">${f.stock.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}<small> ${esc(p.unit)}</small></strong><p class="fine">${f.days === null ? "Consumo diário ainda não informado" : `Duração estimada: ${f.days} dia(s)`}${p.expires_on ? " · validade " + p.expires_on : ""}</p><div class="bar"><b style="width:${Math.min(100, (f.stock / Math.max(p.minimum * 2, 1)) * 100)}%"></b></div><p class="fine">Mínimo ${p.minimum} ${esc(p.unit)} · ${brl(p.price_cents)} por unidade</p><div class="button-row">${api.allowed("pantry") ? button("edit-pantry", "Ajustar estoque", "secondary", `data-id="${p.id}"`) : ""}${api.allowed("shopping") ? button("shop-item", "Comprar", "text-button", `data-id="${p.id}"`) : ""}${api.allowed("pantry") ? deleteButton("pantry", p.id) : ""}</div></section>`;
      })
      .join("") || empty("Comece pelo que está na sua casa", "add-pantry")
  }</div>`;
}
function shopping() {
  const d = api.data!,
    items = d.shopping.filter((s) => !s.bought),
    total = items.reduce((s, x) => s + x.estimate_cents * x.quantity, 0);
  return `<section class="page-intro"><div><h2>Compras com propósito.</h2><p>Uma lista da casa para comprar melhor e desperdiçar menos.</p></div><div class="button-row">${api.allowed("shopping") ? button("generate-list", "✦ Sugerir para 14 dias") + button("add-shopping", "Adicionar item", "secondary") : ""}</div></section>${api.allowed("shopping") ? `<section class="panel quick-grocery-panel"><div class="panel-title"><div><h3>Adicionar item rápido</h3><p>Toque em um produto para colocar uma unidade na lista. Ajuste quantidade e preço depois.</p></div></div><div class="quick-grocery-list">${quickGroceries.map(([name]) => button("quick-shop", name, "secondary", `data-name="${esc(name)}"`)).join("")}</div></section>` : ""}<div class="shopping-layout"><section class="panel"><div class="panel-title"><h3>Próxima ida ao mercado</h3><span class="badge">${items.length} item(s)</span></div>${items.length ? `<form id="purchase-form">${items.map((s) => `<div class="shopping-row"><label class="shopping-item"><input type="checkbox" name="items" value="${s.id}" checked><span><strong>${esc(s.name)}</strong><small>${s.quantity} ${esc(s.unit)} · ${brl(s.estimate_cents)} / unidade</small></span><strong>${brl(Math.round(s.estimate_cents * s.quantity))}</strong></label>${api.allowed("shopping") ? button("edit-shopping", "Editar", "text-button", `data-id="${s.id}"`) : ""}</div>`).join("")}<div class="form-grid section-gap">${field("total", "Total real pago (R$)", moneyInput("total", (total / 100).toFixed(2).replace(".", ",")))}${field("date", "Data da compra", input("date", "date", today(), "required"))}${field("account_id", "Conta utilizada", `<select name="account_id">${accountOptions()}</select>`, true)}</div>${api.allowed("shopping") && api.allowed("entries") && api.allowed("pantry") ? `<button class="primary full section-gap" type="submit">Concluir compra e atualizar estoque</button>` : '<p class="fine">Concluir compra exige permissões de compras, despensa e lançamentos.</p>'}</form>` : empty("Sua próxima lista começa aqui", "add-shopping")}</section><aside class="panel shopping-aside"><span class="eyebrow">PLANEJE ANTES DE SAIR</span><h3>Estimativa da compra</h3><strong class="large-number">${brl(Math.round(total))}</strong><p>O total real será registrado uma única vez como despesa do lar e os produtos serão adicionados ao estoque.</p><div class="insight"><span>✦</span><p>A sugestão completa o estoque para 14 dias de consumo ou o mínimo que você definiu.</p></div><p class="fine">Histórico: ${d.shopping.filter((s) => s.bought).length} item(s) comprado(s). Itens manuais sem produto vinculado não alteram a despensa.</p>${items.map((s) => (api.allowed("shopping") ? `<p class="detail-line">${esc(s.name)} ${deleteButton("shopping", s.id)}</p>` : "")).join("")}</aside></div>`;
}
function calendar() {
  const d = api.data!;
  const [year, monthNumber] = month.split("-").map(Number);
  const monthStart = new Date(Date.UTC(year, monthNumber - 1, 1));
  const offset = (monthStart.getUTCDay() + 6) % 7;
  const count = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const weeks = Math.ceil((offset + count) / 7);
  const events = new Map<string, { reminder: Reminder; occurrence: string }[]>();
  for (const reminder of d.reminders) {
    if (calendarFilter !== "all" && reminder.kind !== calendarFilter) continue;
    for (const occurrence of reminderDatesInMonth(reminder, month)) {
      const list = events.get(occurrence) || [];
      list.push({ reminder, occurrence });
      events.set(occurrence, list);
    }
  }
  const days = Array.from({ length: weeks * 7 }, (_, index) => {
    const day = index - offset + 1;
    if (day < 1 || day > count) return '<div class="calendar-day outside" aria-hidden="true"></div>';
    const date = `${month}-${String(day).padStart(2, "0")}`;
    const rows = events.get(date) || [];
    return `<button type="button" class="calendar-day ${date === today() ? "today" : ""} ${date === calendarSelectedDate ? "selected" : ""} ${rows.length ? "has-events" : ""}" data-action="calendar-day" data-date="${date}" aria-label="${day} de ${month.split("-")[1]}: ${rows.length} aviso(s)"><span class="calendar-day-number">${day}</span>${rows.length ? `<span class="calendar-day-events">${rows.slice(0, 2).map(({ reminder }) => `<i class="${reminder.completed ? "done" : ""} ${reminder.kind === "due_date" ? "due-dot" : ""}"></i>`).join("")}${rows.length > 2 ? `<small>+${rows.length - 2}</small>` : ""}</span>` : ""}</button>`;
  }).join("");
  const selectedEvents = events.get(calendarSelectedDate) || [];
  const eventRow = ({ reminder }: { reminder: Reminder; occurrence: string }) => `<article class="record reminder-record calendar-event ${reminder.kind === "due_date" ? "due-date-event" : ""}"><span class="record-icon">${icon(reminder.kind === "due_date" ? "debt" : "reminders")}</span><div class="record-info"><strong>${esc(reminder.title)}</strong><small>${reminder.kind === "due_date" ? "Vencimento" : "Lembrete"}${reminder.recurrence !== "once" ? ` · ${({ weekly: "Semanal", monthly: "Mensal", yearly: "Anual" }[reminder.recurrence])}` : ""} · ${esc(names(reminder.owner_id))}${reminder.note ? ` · ${esc(reminder.note)}` : ""}${reminder.completed ? " · Concluído" : ""}</small></div>${!reminder.completed && own(reminder) ? button("finish-reminder", reminder.recurrence === "once" ? "Concluir" : "Feito", "secondary", `data-id="${reminder.id}"`) : ""}${own(reminder) ? button("edit-reminder", "Editar", "text-button", `data-id="${reminder.id}"`) : ""}</article>`;
  return `<section class="page-intro"><div><h2>Calendário da família</h2><p>Compromissos e lembretes compartilhados em um só lugar.</p></div>${api.allowed("entries") ? button("add-reminder-day", icon("plus") + " Criar aviso", "primary", `data-date="${calendarSelectedDate}"`) : ""}</section><section class="panel calendar-panel"><div class="calendar-toolbar"><button type="button" class="secondary" data-action="calendar-shift" data-step="-1" aria-label="Mês anterior">‹</button><h3>${monthStart.toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" })}</h3><button type="button" class="secondary" data-action="calendar-shift" data-step="1" aria-label="Próximo mês">›</button>${button("calendar-today", "Hoje", "text-button")}</div><div class="calendar-filters"><button type="button" class="${calendarFilter === "all" ? "active" : ""}" data-action="calendar-filter" data-filter="all">Todos</button><button type="button" class="${calendarFilter === "reminder" ? "active" : ""}" data-action="calendar-filter" data-filter="reminder">Lembretes</button><button type="button" class="${calendarFilter === "due_date" ? "active" : ""}" data-action="calendar-filter" data-filter="due_date">Vencimentos</button></div><div class="calendar-grid calendar-weekdays">${["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"].map((day) => `<span>${day}</span>`).join("")}</div><div class="calendar-grid">${days}</div><div class="calendar-legend"><span><i></i> Aviso agendado</span><span><i class="done"></i> Lembrete concluído</span></div></section><section class="panel calendar-agenda"><div class="panel-title"><div><span class="eyebrow">AGENDA DO DIA</span><h3>${calendarSelectedDate.split("-").reverse().join("/")}</h3></div>${api.allowed("entries") ? button("add-reminder-day", "Adicionar aviso neste dia", "secondary", `data-date="${calendarSelectedDate}"`) : ""}</div>${selectedEvents.length ? selectedEvents.map(eventRow).join("") : `<p class="fine">Nenhum aviso neste dia. ${api.allowed("entries") ? "Adicione um para manter a família em dia." : "Os avisos compartilhados aparecerão aqui."}</p>`}<p class="fine">Os avisos ficam compartilhados com os membros ativos da família. Os lembretes recorrentes aparecem em cada data prevista.</p></section>`;
}
function reminders() {
  const d = api.data!;
  const dated = d.reminders.filter((item) => item.kind !== "post_it" && item.due_on);
  const active = dated.filter((item) => !item.completed).sort((a, b) => a.due_on!.localeCompare(b.due_on!));
  const completed = dated.filter((item) => item.completed).sort((a, b) => b.due_on!.localeCompare(a.due_on!));
  const dueDates = active.filter((item) => item.kind === "due_date");
  const tasks = active.filter((item) => item.kind === "reminder");
  const notes = d.reminders.filter((item) => item.kind === "post_it");
  const row = (item: Reminder) => `<article class="record reminder-record ${item.kind === "due_date" ? "due-date-event" : ""}"><span class="record-icon">${icon(item.kind === "due_date" ? "debt" : "reminders")}</span><div class="record-info"><strong>${esc(item.title)}</strong><small>${item.due_on ? `<span class="${daysFromToday(item.due_on) < 0 ? "reminder-late" : ""}">${reminderTiming(item.due_on)}</span> · ${item.due_on.split("-").reverse().join("/")}` : "Post-it"}${item.kind === "due_date" ? " · Vencimento" : " · Lembrete"}${item.recurrence !== "once" ? ` · ${({weekly:"Toda semana",monthly:"Todo mês",yearly:"Todo ano"}[item.recurrence])}` : ""} · ${esc(names(item.owner_id))}${item.note ? `<br>${esc(item.note)}` : ""}</small></div>${!item.completed && own(item) ? button("finish-reminder", item.recurrence === "once" ? "Concluir" : "Feito, lembrar depois", "secondary", `data-id="${item.id}"`) : ""}${own(item) ? button("edit-reminder", "Editar", "text-button", `data-id="${item.id}"`) + deleteButton("reminders", item.id) : ""}</article>`;
  const postIt = (item: Reminder) => `<article class="post-it post-it-${item.color}" role="note"><div><span class="badge">Post-it</span>${own(item) ? `<span class="post-it-actions">${button("edit-reminder", "Editar", "text-button", `data-id="${item.id}"`)}${deleteButton("reminders", item.id)}</span>` : ""}</div><h3>${esc(item.title)}</h3>${item.note ? `<p>${esc(item.note)}</p>` : ""}<small>${esc(names(item.owner_id))}</small></article>`;
  return `<section class="page-intro"><div><h2>Lembretes e avisos da família</h2><p>Datas, vencimentos e recados compartilhados num só lugar.</p></div><div class="button-row">${button("nav", "Abrir calendário", "secondary", 'data-page="calendar"')}${api.allowed("entries") ? button("add-reminder", icon("plus") + " Novo lembrete") + button("add-due-date", "Novo vencimento", "secondary") + button("add-post-it", "Novo post-it", "secondary") : ""}</div></section><section class="panel"><div class="panel-title"><div><span class="eyebrow">DATAS IMPORTANTES</span><h3>Lembretes</h3></div><span class="badge">${tasks.length}</span></div>${tasks.map(row).join("") || '<p class="fine">Nenhum lembrete pendente.</p>'}</section><section class="panel section-gap due-date-panel"><div class="panel-title"><div><span class="eyebrow">CONTAS E COMPROMISSOS</span><h3>Vencimentos</h3></div><span class="badge">${dueDates.length}</span></div>${dueDates.map(row).join("") || '<p class="fine">Nenhum vencimento pendente.</p>'}</section><section class="panel section-gap post-it-board"><div class="panel-title"><div><span class="eyebrow">RECADOS RÁPIDOS</span><h3>Post-its da família</h3></div>${api.allowed("entries") ? button("add-post-it", "Adicionar post-it", "secondary") : ""}</div><div class="post-it-grid">${notes.map(postIt).join("") || '<p class="fine">O mural está vazio. Adicione um recado para todos verem.</p>'}</div></section><details class="panel reminder-history section-gap"><summary>Concluídos (${completed.length})</summary>${completed.map(row).join("") || '<p class="fine">Nenhum item concluído ainda.</p>'}</details>`;
}
function planning() {
  return `<section class="page-intro"><div><h2>Um mês com menos surpresas.</h2><p>Despesas e receitas que se repetem e limite mensal do lar.</p></div><div class="button-row">${api.allowed("entries") ? button("add-recurring", "Cadastrar despesa fixa") + button("add-recurring-income", "Cadastrar receita fixa", "secondary") + button("plan-month", "Gerar contas do mês", "secondary") : ""}</div></section><section class="panel"><h3>Contas que se repetem</h3>${api.data!.recurring.map((r) => `<article class="record"><span class="record-icon">${icon("entries")}</span><div class="record-info"><strong>${esc(r.name)}</strong><small>${r.kind === "income" ? "Receita prevista · dia" : "Dia"} ${r.day} · desde ${r.start_month} · ${esc(names(r.owner_id))}</small></div><strong class="${r.kind === "income" ? "positive" : ""}">${r.kind === "income" ? "+" : ""}${brl(r.amount_cents)}</strong><div class="record-actions">${share("recurring", r)}${own(r) && api.allowed("entries") ? deleteButton("recurring", r.id) : ""}</div></article>`).join("") || empty("Cadastre aluguel, internet e outras contas", "add-recurring")}<p class="fine">Gerar contas cria uma única vez por mês o que há a pagar e a receber. A geração nunca informa pagamento ou recebimento automaticamente. Contas já geradas permanecem no histórico.</p></section>`;
}
function goals() {
  return `<section class="page-intro"><div><h2>Planos que ganham forma.</h2><p>Acompanhe sua reserva e os objetivos da família.</p></div>${api.allowed("entries") ? button("add-goal", "Nova meta") : ""}</section><div class="card-grid">${api.data!.goals.map((g) => `<section class="panel"><span class="record-icon">${icon("goals")}</span><h3>${esc(g.name)}</h3><strong class="large-number">${brl(g.saved_cents)}</strong><p>de ${brl(g.target_cents)}${g.due_date ? " · até " + g.due_date : ""}</p><div class="bar"><b style="width:${Math.min(100, (g.saved_cents / g.target_cents) * 100)}%"></b></div><p class="fine">${Math.round((g.saved_cents / g.target_cents) * 100)}% da meta · progresso informado manualmente</p><div class="button-row">${share("goals", g)}${own(g) && api.allowed("entries") ? button("edit-goal", "Atualizar progresso", "secondary", `data-id="${g.id}"`) + deleteButton("goals", g.id) : ""}</div></section>`).join("") || empty("Dê um nome ao seu próximo objetivo", "add-goal")}</div>`;
}
function filterDocuments() {
  const search = root.querySelector<HTMLInputElement>('[name="document_search"]')?.value.trim().toLocaleLowerCase() || "";
  const category = root.querySelector<HTMLSelectElement>('[name="document_filter"]')?.value || "";
  const records = Array.from(root.querySelectorAll<HTMLElement>("[data-document-record]"));
  for (const record of records) {
    record.hidden = !(record.dataset.search || "").includes(search) || (!!category && record.dataset.category !== category);
  }
  const emptyMessage = root.querySelector<HTMLElement>("[data-document-empty]");
  if (emptyMessage) emptyMessage.hidden = records.length === 0 || records.some((record) => !record.hidden);
}
function documents() {
  const d = api.data!;
  return `<section class="page-intro"><div><h2>Comprovantes sempre à mão.</h2><p>Recibos, faturas e documentos protegidos por acesso.</p></div>${api.allowed("documents") ? button("add-document", "Anexar documento") : ""}</section><section class="panel"><div class="form-grid">${field("document_search", "Buscar comprovante", '<input name="document_search" type="search" placeholder="Nome, categoria ou subcategoria">')}${field("document_filter", "Categoria", `<select name="document_filter">${opt("", "Todas as categorias")}${sortCategoriesByUse(d.documents.map((doc) => doc.category || "")).map((category) => opt(category, category)).join("")}</select>`)}</div><p class="fine" data-document-empty hidden>Nenhum comprovante encontrado.</p>${d.documents.length ? d.documents.map((doc) => `<article class="record" data-document-record data-category="${esc(doc.category || "")}" data-search="${esc([doc.name, doc.category || "", doc.subcategory || ""].join(" ").toLocaleLowerCase())}"><span class="record-icon">${icon("documents")}</span><div class="record-info"><strong>${esc(doc.name)}</strong><small>${Math.ceil(doc.size / 1024)} KB · ${esc(names(doc.owner_id))}${doc.category ? ` · ${esc(doc.category)}` : ""}${doc.subcategory ? ` / ${esc(doc.subcategory)}` : ""}</small></div><div class="record-actions">${share("documents", doc)}${button("open-document", "Abrir", "secondary", `data-id="${doc.id}"`)}${own(doc) && api.allowed("documents") ? deleteButton("documents", doc.id) : ""}</div></article>`).join("") : empty("Tudo organizado desde o primeiro recibo", "add-document")}<p class="fine">PDF, JPG, PNG ou WebP até 10 MB. Documentos vinculados a um gasto privado continuam privados mesmo que você marque o documento como compartilhado.</p></section>`;
}
function family() {
  const d = api.data!;
  return `<section class="page-intro"><div><h2>Uma família. Acessos diferentes.</h2><p>Gastos da casa entram no painel familiar. Cada pessoa também pode registrar seus gastos pessoais.</p></div>${admin() ? button("add-member", "Criar usuário") : ""}</section><div class="hint-banner">${icon("family")}<div><strong>${admin() ? "Compartilhamento claro para a casa" : "Organize os gastos do seu jeito"}</strong><p>${admin() ? "Gastos da casa compartilhados aparecem no painel familiar. Cada pessoa mantém suas despesas pessoais sob seu próprio controle." : "Gastos da casa que você registrar aparecem no painel familiar. Seus gastos pessoais ficam visíveis só para você até optar por compartilhar."}</p></div></div><div class="card-grid">${d.members
    .map(
      (m) =>
        `<section class="panel member-panel"><div class="avatar">${esc(m.display_name.slice(0, 1))}</div><h3>${esc(m.display_name)}</h3><span class="badge ${m.active ? "shared" : "warning-badge"}">${m.role === "admin" ? "Administrador" : m.active ? "Membro ativo" : "Acesso suspenso"}</span>${
          m.role === "admin"
            ? "<p>Visão completa e controle das permissões e do compartilhamento.</p>"
            : `<form id="permissions-form" data-id="${m.user_id}"><div class="permission-list">${Object.entries(
                permissions,
              )
                .map(
                  ([key, label]) =>
                    `<label><input type="checkbox" name="${key}" ${m.permissions[key as Permission] ? "checked" : ""} ${admin() ? "" : "disabled"}><span>${label}</span></label>`,
                )
                .join(
                  "",
                )}</div>${admin() ? `<button type="submit" class="primary full">Salvar permissões</button>` : ""}</form>${admin() ? button("toggle-member", m.active ? "Suspender acesso" : "Reativar acesso", "text-button section-gap", `data-id="${m.user_id}"`) : ""}`
        }</section>`,
    )
    .join("")}</div>${
    admin()
      ? `<section class="panel section-gap"><h3>Histórico de alterações</h3>${
          d.audit.length
            ? `<div class="audit-list">${d.audit
                .slice(0, 20)
                .map(
                  (a) =>
                    `<p><span>${esc(names(a.actor_id))} · ${esc(a.action)} · ${esc(a.table_name.replace("fin_", ""))}</span><small>${new Date(a.created_at).toLocaleString("pt-BR")}</small></p>`,
                )
                .join("")}</div>`
            : '<p class="fine">As alterações reais serão registradas aqui, sem copiar valores privados para o histórico.</p>'
        }</section>`
      : ""
  }`;
}
const widgetNames: Record<DashboardWidget, string> = { categories: "Gastos por categoria", insights: "Próximos passos", recent: "Últimos lançamentos" };
const actionNames: Record<QuickAction, string> = { expense: "Registrar gasto", cards: "Ver cartões", shopping: "Lista de compras", pantry: "Despensa" };
function appearanceSettings() {
  const pref = api.preferences;
  return estiloSettings() + `<section class="panel appearance-settings"><h3>Aparência e atalhos</h3><p>Estas escolhas pertencem somente à sua conta.</p><form id="preferences-form" class="form-grid">${field("theme", "Tema", `<select name="theme">${opt("system", "Acompanhar aparelho", pref.theme) + opt("light", "Claro", pref.theme) + opt("dark", "Escuro", pref.theme)}</select>`)}${field("palette", "Cor", `<select name="palette">${opt("forest", "Verde", pref.palette) + opt("ocean", "Azul", pref.palette) + opt("plum", "Ameixa", pref.palette)}</select>`)}${field("text_size", "Tamanho do texto", `<select name="text_size">${opt("standard", "Padrão", pref.text_size) + opt("large", "Maior", pref.text_size)}</select>`)}<div class="preference-checks wide"><label><input type="checkbox" name="comfortable" ${pref.comfortable ? "checked" : ""}> Mais espaço entre elementos</label><label><input type="checkbox" name="simple_mode" ${pref.simple_mode ? "checked" : ""}> Modo simples</label><label><input type="checkbox" name="hide_values" ${pref.hide_values ? "checked" : ""}> Ocultar valores na tela</label></div><fieldset class="wide preference-list"><legend>Blocos do painel</legend><p>Marque o que deseja ver. Use as setas para mudar a ordem.</p>${pref.dashboard_order.concat(dashboardWidgets.filter((item) => !pref.dashboard_order.includes(item))).map((id) => `<div class="preference-row"><label><input type="checkbox" name="widget" value="${id}" ${pref.dashboard_order.includes(id) ? "checked" : ""}> ${widgetNames[id]}</label><span>${button("widget-up", "↑", "secondary", `data-id="${id}" aria-label="Subir ${widgetNames[id]}"`)}${button("widget-down", "↓", "secondary", `data-id="${id}" aria-label="Descer ${widgetNames[id]}"`)}</span></div>`).join("")}</fieldset><fieldset class="wide preference-list"><legend>Atalhos do início</legend>${quickActions.map((id) => `<label><input type="checkbox" name="quick_action" value="${id}" ${pref.quick_actions.includes(id) ? "checked" : ""}> ${actionNames[id]}</label>`).join("")}</fieldset><div class="button-row wide"><button type="submit" class="primary">Salvar aparência</button>${button("reset-preferences", "Restaurar padrão", "secondary")}</div></form></section>`;
}
function settings() {
  return `<section class="page-intro"><div><h2>Do seu jeito.</h2><p>Segurança, planejamento e dados bem cuidados.</p></div></section>${appearanceSettings()}<div class="card-grid">${admin() ? `<section class="panel"><h3>Planejamento da casa</h3><form id="budget-form" class="form-grid">${field("name", "Nome da casa", input("name", "text", api.data!.home.name, 'maxlength="80" required'), true)}${field("budget", "Orçamento mensal do lar (R$)", moneyInput("budget", (api.data!.home.budget_cents / 100).toFixed(2).replace(".", ",")), true)}<button type="submit" class="primary wide">Salvar planejamento</button></form></section>` : ""}<section class="panel"><h3>Trocar minha senha</h3>${api.me.password_change_required ? '<p class="notice">Sua conta usa uma senha inicial. Defina sua senha pessoal aqui.</p>' : ""}<form id="password-form" class="form-grid">${field("current", "Senha atual", input("current", "password", "", 'autocomplete="current-password" required'), true)}${field("password", "Nova senha", input("password", "password", "", 'autocomplete="new-password" minlength="8" required'), true)}${field("confirm", "Repita a nova senha", input("confirm", "password", "", 'autocomplete="new-password" minlength="8" required'), true)}<button type="submit" class="primary wide">Atualizar senha</button></form></section><section class="panel"><h3>Seus dados</h3><p>O backup inclui apenas os registros que sua conta pode acessar. O arquivo contém informações financeiras.</p>${button("export", "Exportar backup JSON", "secondary full")}${admin() ? button("import", "Importar relatório ou backup", "secondary full section-gap") : ""}<p class="fine">A importação mostra uma prévia e adiciona registros em revisão. Nenhum histórico é substituído automaticamente.</p></section><section class="panel"><h3>Como os números funcionam</h3><p>Gastos entram pelo valor total na data da compra. Parcelas aparecem nas faturas seguintes. Pagamentos de faturas, transferências e principal de dívidas não criam nova despesa.</p><p>Saldo inicial desconhecido permanece desconhecido. Registros em revisão ficam fora dos cálculos.</p></section></div>`;
}
function entryForm(preset: Partial<Entry> = {}) {
  const e = {
    kind: "expense",
    date: today(),
    category: "",
    area: "household",
    status: "paid",
    payment: "cash",
    installments: 1,
    ...preset,
  };
  // pagamento de fatura ou de parcela novo: se a pessoa tem uma única conta, já vem escolhida, para o saldo baixar
  const donaDasContas = api.data!.accounts.filter((a) => a.owner_id === api.userId && own(a));
  const contaPadrao = e.account_id ?? (!preset.id && (e.kind === "card_payment" || e.kind === "debt_payment") && donaDasContas.length === 1 ? donaDasContas[0].id : e.account_id);
  const conditional = (name: string, content: string, wide = false) =>
    `<div class="conditional-field ${wide ? "wide" : ""}" data-entry-field="${name}">${content}</div>`;
  return `<form id="entry-form" class="form-grid">${!e.id && (e.kind === "expense" || !e.kind) && api.allowed("entries") ? `<p class="wide batch-shortcut">Vai lançar mais de um gasto? ${button("open-batch", "Lançar vários de uma vez", "text-button")}</p>` : ""}${input("id", "hidden", e.id || "")}${field(
    "kind",
    "O que você quer registrar?",
    `<select name="kind">${[
      ["expense", "Registrar gasto"],
      ["payable", "Conta a pagar"],
      ["income", "Receita"],
      ["card_refund", "Estorno no cartão"],
      ["card_payment", "Pagamento de fatura"],
      ["transfer", "Transferência"],
      ["debt_payment", "Pagamento de principal"],
    ]
      .filter(([v]) => !api.preferences.simple_mode || ["expense", "payable", "income"].includes(v) || v === e.kind)
      .map(([v, l]) => opt(v, l, e.kind === "expense" && e.status === "pending" && e.payment === "cash" ? "payable" : e.kind))
      .join("")}</select>`,
  )}${conditional("payment", field("payment", "Como pagou?", `<select name="payment">${opt("cash", "Pix, débito ou dinheiro", e.payment) + opt("card", "Cartão", e.payment)}</select>`))}${conditional("card", field("card_id", "Cartão", `<select name="card_id">${cardOptions(e.card_id)}</select>`))}${conditional("installment-basis", field("installment_basis", "Qual valor você tem?", `<select name="installment_basis">${opt("total", "Tenho o total da compra", "total") + opt("each", "Tenho o valor da parcela", "total")}</select>`))}<label><span id="amount-label">Valor (R$)</span>${moneyInput("amount", e.amount_cents ? (e.amount_cents / 100).toFixed(2).replace(".", ",") : "")}</label>${conditional("installments", field("installments", "Número de parcelas", input("installments", "number", e.installments, 'min="1" max="48" required')))}${conditional("first-invoice", field("first_invoice_month", "Em qual fatura entra?", `<select name="first_invoice_month" data-selected="${esc(e.first_invoice_month || "")}">${firstInvoiceOptions(e.card_id, e.date, e.first_invoice_month)}</select><small>Pelo vencimento, igual ao app do banco. Deixe em “Automática” se não tiver certeza.</small>`))}${conditional("invoice-debt", `<label class="check-line"><input type="checkbox" name="invoice_debt" value="1" ${e.invoice_debt ? "checked" : ""}> <span>É dívida antiga de fatura (parcelamento ou saldo que rolou)</span></label><small>Entra na fatura, mas não soma nos gastos do mês, porque as compras originais já foram contadas.</small>`, true)}${field("description", "Descrição", input("description", "text", e.description || "", 'maxlength="160" placeholder="Ex.: compras da semana" required'), true)}${field("payee", "Estabelecimento ou destinatário (opcional)", input("payee", "text", e.payee || "", 'maxlength="160" list="payees" placeholder="Ex.: farmácia, iFood ou pessoa"') + `<datalist id="payees">${[...new Set(api.data!.entries.map((item) => item.payee).filter(Boolean))].map((item) => `<option value="${esc(item)}"></option>`).join("")}</datalist>`, true)}${field("date", "Data da compra", input("date", "date", e.date, "required"))}${field("category", "Categoria", `<select name="category" required>${opt("", "Selecione uma categoria", e.category)}${categoryOptions(e.category)}</select>`)}${field("subcategory", "Subcategoria (opcional)", input("subcategory", "text", e.subcategory || "", 'list="subcategories" maxlength="80" placeholder="Ex.: vacinas"') + subcategoryList(e.category) + `<div class="subcategory-chips" data-subcategory-chips>${subcategoryChips(e.category, e.subcategory || "")}</div>`)}<p class="fine wide">Toque em uma sugestão ou digite um nome novo. Salve suas opções frequentes em Categorias.</p>${conditional("due-date", field("due_date", "Vencimento", input("due_date", "date", e.due_date || "")))}<details class="more-details wide" ${api.preferences.simple_mode ? "" : "open"}><summary>Mais detalhes</summary><div class="form-grid">${field(
    "area",
    "Área",
    `<select name="area">${[
      ["household", admin() ? "Lar / família" : "Gasto da casa (compartilhado)"],
      ["personal", admin() ? "Pessoal" : "Meu gasto pessoal"],
      ["business", "Empresa"],
    ]
      .map(([v, l]) => opt(v, l, e.area))
      .join("")}</select>`,
  )}${conditional("status", field(
    "status",
    "Situação",
    `<select name="status">${[
      ["paid", "Confirmado / pago"],
      ["pending", "A pagar"],
      ["pending_review", "Em revisão"],
    ]
      .map(([v, l]) => opt(v, l, e.status))
      .join("")}</select>`,
  ))}${conditional("source", field("source_ref", "Referência / origem", input("source_ref", "text", e.source_ref || "", 'maxlength="160"'), true))}</div></details><p class="installment-preview wide" id="installment-preview" aria-live="polite"></p>${conditional("account", field("account_id", "Conta usada", `<select name="account_id">${accountOptions(contaPadrao)}</select>`))}${conditional("target-account", field("target_account_id", "Conta de destino", `<select name="target_account_id">${accountOptions(e.target_account_id)}</select>`))}${conditional("invoice-month", field("invoice_month", "Qual fatura?", `<select name="invoice_month" data-selected="${esc(e.invoice_month || "")}">${cycleOptions(e.card_id, e.invoice_month, true)}</select>`))}${conditional("debt", field(
    "debt_id",
    "Dívida (pagamento de principal)",
    `<select name="debt_id">${
      opt("", "Sem dívida") +
      api
        .data!.debts.filter(own)
        .map((d) => opt(d.id, d.name, e.debt_id))
        .join("")
    }</select>`,
  ))}${conditional("debt-installment", field("debt_installment_number", "Parcela deste empréstimo (opcional)", `<select name="debt_installment_number" data-selected="${e.debt_installment_number || ""}"><option value="">Sem parcela vinculada</option></select>`))}<p class="fine wide">${admin() ? "Seus gastos pessoais ficam visíveis para você. Os gastos da casa são compartilhados com a família." : "Gastos da casa são compartilhados automaticamente. Gastos pessoais ficam só para você até escolher compartilhar."}</p>${formEnd("Salvar lançamento")}</form>`;
}
const QUICK_CASH = "gasto-rapido:dinheiro";
const expenseNeedsBankLink = (e: Entry) =>
  e.kind === "expense" && e.status === "paid" && e.payment === "cash" &&
  !e.account_id && e.source_ref !== QUICK_CASH;

function quickBankAccounts(ownerId: string | undefined | null) {
  return api.data!.accounts.filter((account) => account.owner_id === ownerId && own(account));
}
function quickBankOptions(ownerId: string | undefined | null) {
  return opt("", "Selecione uma conta") + quickBankAccounts(ownerId)
    .map((a) => opt(a.id, a.name)).join("");
}
function linkExpenseAccountForm(entry: Entry | undefined) {
  if (!entry || !own(entry) || !api.allowed("entries") || !expenseNeedsBankLink(entry))
    return '<p class="fine">Este lançamento não precisa ser vinculado.</p>';
  if (!quickBankAccounts(entry.owner_id).length)
    return '<p class="fine">O titular deste gasto ainda não tem conta disponível. Cadastre a conta em Contas e dívidas antes de vincular.</p>';
  return `<form id="link-expense-account-form" class="form-grid"><p class="wide"><strong>${esc(entry.description)}</strong> · ${brl(entry.amount_cents)} · ${esc(brDate(entry.date))}</p>${field("account_id", "De qual conta saiu?", `<select name="account_id" required>${quickBankOptions(entry.owner_id)}</select>`, true)}<p class="wide fine">Vincula o lançamento original, sem duplicar. Se a data do gasto já estiver coberta pelo saldo-base, não desconta novamente.</p>${formEnd("Vincular conta")}</form>`;
}
function syncQuickExpense() {
  const form = root.querySelector<HTMLFormElement>("#quick-expense-form");
  if (!form) return;
  const method = val(form, "payment");
  for (const [fieldName, show] of [["account_id", method === "pix" || method === "debit"], ["card_id", method === "card"]] as const) {
    const field = form.querySelector<HTMLElement>(`[data-quick-field="${fieldName}"]`)!;
    const select = field.querySelector<HTMLSelectElement>("select")!;
    field.hidden = !show;
    select.disabled = !show;
    select.required = show;
  }
  const hint = form.querySelector<HTMLElement>("[data-quick-hint]")!;
  hint.textContent = method === "card" ? "A compra entra na fatura, sem baixar o saldo agora."
    : method === "cash" ? "Registra o gasto, sem descontar de uma conta bancária."
    : quickBankAccounts(api.userId).length ? "O valor sai da conta escolhida, se ainda não estiver incluído no saldo-base."
    : "Você ainda não tem conta disponível. Cadastre uma em Contas e dívidas.";
}
function quickExpenseForm() {
  return `<form id="quick-expense-form" class="form-grid quick-expense-form">${field("description", "O que você comprou?", input("description", "text", "", 'maxlength="160" placeholder="Ex.: vacina do filho" required'), true)}${field("amount", "Valor total (R$)", moneyInput("amount", ""))}${field("date", "Data da compra", input("date", "date", today(), "required"))}${field("category", "Categoria", `<select name="category" required>${opt("", "Escolha uma categoria")}${categoryOptions("")}</select>`)}${field("subcategory", "Subcategoria (opcional)", input("subcategory", "text", "", 'list="quick-subcategories" maxlength="80" placeholder="Ex.: Vacinas"') + `<datalist id="quick-subcategories"></datalist><div class="subcategory-chips" data-quick-subcategory-chips></div>`)}${field("area", "Tipo de gasto", `<select name="area">${opt("household", "Da casa · compartilhado", "household")}${opt("personal", "Pessoal · só para mim")}</select>`)}${field("payment", "Como pagou?", `<select name="payment">${opt("pix", "Pix", "pix") + opt("debit", "Débito") + opt("cash", "Dinheiro vivo") + opt("card", "Cartão de crédito")}</select>`)}<div data-quick-field="account_id">${field("account_id", "De qual conta saiu?", `<select name="account_id" required>${quickBankOptions(api.userId)}</select>`)}</div><div data-quick-field="card_id" hidden>${field("card_id", "Qual cartão?", `<select name="card_id" disabled>${cardOptions()}</select>`)}</div><p class="fine wide" data-quick-hint aria-live="polite"></p><div class="button-row wide"><button type="submit" class="primary">Salvar gasto</button>${button("add-entry", "Mais opções", "secondary")}</div></form>`;
}
let historyRows: EntryHistory[] = [];
function historyValue(change: EntryChange, value: unknown) {
  if (value === null || value === "") return "vazio";
  const d = api.data!;
  if (change.field === "amount_cents") return brl(Number(value));
  if (change.field === "date" || change.field === "due_date") return esc(brDate(String(value)));
  if (change.field === "invoice_month" || change.field === "first_invoice_month") return esc(String(value).split("-").reverse().join("/"));
  if (typeof value === "boolean") return value ? "sim" : "não";
  const named = change.field === "card_id" ? d.cards : change.field === "debt_id" ? d.debts
    : change.field === "account_id" || change.field === "target_account_id" ? d.accounts : null;
  if (named) return esc((named as Array<{ id: string; name: string }>).find((item) => item.id === value)?.name || "não disponível");
  const words: Record<string, string> = { household: "Casa", personal: "Pessoal", business: "Empresa", paid: "Confirmado", pending: "Pendente",
    pending_review: "Em revisão", cash: "Conta ou dinheiro", card: "Cartão", expense: "Gasto", income: "Receita", transfer: "Transferência",
    card_payment: "Pagamento de fatura", debt_payment: "Pagamento de dívida", card_refund: "Estorno", card_credit: "Sobra de fatura" };
  return esc(["area", "status", "payment", "kind"].includes(change.field) ? words[String(value)] || value : value);
}
function historyView() {
  const rows = historyRows.map((row) => ({ row, changes: row.after ? entryChanges(row.before, row.after) : [] })).filter((item) => item.changes.length);
  if (!rows.length) return '<p class="fine">Nenhuma alteração para mostrar. O histórico guarda o que mudou a partir desta versão do app.</p>';
  return `<div class="activity-list entry-history">${rows.map(({ row, changes }) => `<article class="activity-row"><div><strong>${esc(row.actor_id ? names(row.actor_id) : "Sistema")}</strong><small>${new Date(row.created_at).toLocaleString("pt-BR")}</small>${changes.map((change) => `<p>${esc(change.name)}: ${historyValue(change, change.before)} → <strong>${historyValue(change, change.after)}</strong></p>`).join("")}</div></article>`).join("")}</div>`;
}
function modalContent() {
  const d = api.data!;
  const p = d.pantry.find((p) => p.id === editId),
    g = d.goals.find((g) => g.id === editId);
  switch (modal) {
    case "feedback":
      return feedbackModal();
    case "batch":
      return batchModal();
    case "fix-entry":
      return fixEntryModal();
    case "review":
      return reviewModal();
    case "quick-expense":
      return quickExpenseForm();
    case "link-expense-account":
      return linkExpenseAccountForm(d.entries.find((e) => e.id === editId));
    case "entry":
      return entryForm(editId ? d.entries.find((e) => e.id === editId) : {});
    case "income":
      return entryForm({ kind: "income", category: "", ...(simAmount && editId === "sim"
        ? { amount_cents: parseMoney(simAmount) || undefined, account_id: simAccount || null, description: "Entrada de dinheiro" } : {}) });
    case "payable":
      return entryForm({ kind: "expense", status: "pending", payment: "cash", category: "" });
    case "card-payment": {
      const card = d.cards.find((c) => c.id === editId)!;
      return entryForm({
        kind: "card_payment",
        card_id: editId,
        invoice_month: selectedCycle(card),
        description: "Pagamento de fatura",
        category: "Fatura",
        amount_cents: invoice(d, card, selectedCycle(card)).remaining || undefined,
      });
    }
    case "debt-payment": {
      const debt = d.debts.find((item) => item.id === editId);
      const next = debt?.installment_count && debt.installment_cents
        ? Array.from({ length: debt.installment_count }, (_, index) => index + 1).find((number) =>
            d.entries.filter((item) => item.kind === "debt_payment" && item.debt_id === editId && item.debt_installment_number === number && item.status === "paid")
              .reduce((sum, item) => sum + item.amount_cents, 0) < debt.installment_cents!) : undefined;
      return entryForm({ kind: "debt_payment", debt_id: editId, debt_installment_number: next || null,
        description: "Pagamento de principal", payee: debt?.creditor || null,
        amount_cents: debt?.installment_cents || undefined, category: "Dívidas" });
    }
    case "transfer":
      return entryForm({ kind: "transfer", account_id: editId || null, description: "Transferência entre contas", category: "Transferência" });
    case "alignment": {
      const card = d.cards.find((item) => item.id === editId)!;
      const current = invoice(d, card, selectedCycle(card));
      return `<form id="alignment-form" class="form-grid">${field("invoice_month", "Fatura", `<select name="invoice_month" required>${cycleOptions(card.id, selectedCycle(card))}</select>`)}${field("cutoff_on", "Data da conferência", input("cutoff_on", "date", today(), "required"))}${field("total", "Total informado na fatura, antes de pagamentos (R$)", moneyInput("total", current.alignment ? (current.total / 100).toFixed(2).replace(".", ",") : ""), true)}${field("note", "Observação (opcional)", input("note", "text", "", 'maxlength="500" placeholder="Ex.: valor visto no app do banco"'), true)}<p class="fine wide">Este total substitui a soma das compras anteriores à data de conferência. Compras posteriores desta fatura serão somadas. Pagamentos serão abatidos à parte. O alinhamento anterior continua no histórico.</p>${formEnd("Alinhar fatura")}</form>`;
    }
    case "merge-card": {
      const source = d.cards.find((item) => item.id === editId)!;
      const targets = d.cards.filter((item) => item.id !== source.id && !item.archived_at && item.owner_id === source.owner_id && item.closing_day === source.closing_day && item.due_day === source.due_day);
      return `<form id="merge-card-form" class="form-grid"><p class="fine wide">As compras, pagamentos e anexos de ${esc(source.name)} passarão para o cartão escolhido. O cartão duplicado ficará arquivado com histórico.</p>${field("target", "Cartão que vai permanecer", `<select name="target" required>${opt("", "Escolha o cartão")}${targets.map((item) => opt(item.id, `${item.name} · ${item.created_at?.slice(0, 10) || "sem data"} · ${d.entries.filter((entry) => entry.card_id === item.id).length} lançamento(s)`)).join("")}</select>`, true)}${targets.length ? formEnd("Consolidar cartões") : '<p class="fine wide">Não há outro cartão do mesmo titular com datas iguais. Confira o cadastro primeiro.</p>'}</form>`;
    }
    case "category-preset": {
      const preset = d.category_presets.find((item) => item.id === editId);
      return `<form id="category-preset-form" class="form-grid">${input("id", "hidden", preset?.id || "")}${field("category", "Categoria", input("category", "text", preset?.category || categoryPresetCategory, 'list="category-names" maxlength="80" placeholder="Ex.: Saúde" required') + `<datalist id="category-names">${categoryOptions("")}</datalist>`, true)}${field("subcategory", "Subcategoria (opcional)", input("subcategory", "text", preset?.subcategory || "", 'maxlength="80" placeholder="Ex.: Vacinas"'), true)}${admin() ? `<label class="wide category-sharing"><input type="checkbox" name="shared" ${(preset?.shared ?? true) ? "checked" : ""}> Disponível para a família</label>` : ""}<p class="fine wide">Use só a categoria para criar um grupo novo. Adicione uma subcategoria para encontrá-la nos próximos gastos. Lançamentos antigos mantêm sua classificação.</p>${formEnd(preset ? "Salvar opção" : "Criar opção")}</form>`;
    }
    case "card": {
      const card = d.cards.find((item) => item.id === editId);
      return `<form id="card-form" class="form-grid">${input("id", "hidden", card?.id || "")}${field("name", "Nome do cartão", input("name", "text", card?.name || "", 'maxlength="160" required'), true)}${field("limit", "Limite (R$, opcional)", moneyInput("limit", card?.limit_cents == null ? "" : (card.limit_cents / 100).toFixed(2).replace(".", ",")))}${field("closing_day", "Dia de fechamento", input("closing_day", "number", card?.closing_day ?? 10, 'min="1" max="31" required'))}${field("due_day", "Dia de vencimento", input("due_day", "number", card?.due_day ?? 17, 'min="1" max="31" required'))}${card ? '<p class="fine wide">Ao mudar o fechamento, as compras antigas mantêm a primeira fatura que já era exibida.</p>' : '<p class="fine wide">Sugestão padrão: fechamento dia 10 e vencimento dia 17. Ajuste conforme a fatura do cartão. Não informe número completo nem código de segurança.</p>'}${formEnd()}</form>`;
    }
    case "account": {
      const a = d.accounts.find((item) => item.id === editId);
      return `<form id="account-form" class="form-grid">${input("id", "hidden", a?.id || "")}${field("name", "Nome", input("name", "text", a?.name || "", 'maxlength="160" required'), true)}${field("area", "Área", `<select name="area">${opt("personal", "Pessoal", a?.area) + opt("household", "Lar", a?.area) + opt("business", "Empresa", a?.area)}</select>`)}${field("opening", "Saldo ao fim da data-base (R$, opcional)", moneyInput("opening", a?.opening_cents == null ? "" : (a.opening_cents / 100).toFixed(2).replace(".", ",")))}${field("date", "Data-base do saldo", input("date", "date", a?.balance_date || today()))}<p class="fine wide">Pagamentos, receitas e transferências após essa data atualizam o saldo. Ao alterar a data-base, informe o saldo que havia no fim daquele dia.</p>${formEnd()}</form>`;
    }
    case "debt": {
      const debt = d.debts.find((item) => item.id === editId);
      return `<form id="debt-form" class="form-grid">${input("id", "hidden", debt?.id || "")}${field("name", "Descrição", input("name", "text", debt?.name || "", 'maxlength="160" required'), true)}${field("creditor", "Credor", input("creditor", "text", debt?.creditor || "", 'maxlength="160" required'))}${field("balance", "Principal devido (R$, opcional)", moneyInput("balance", debt?.balance_cents == null ? "" : (debt.balance_cents / 100).toFixed(2).replace(".", ",")))}${field("due_date", "Vencimento geral", input("due_date", "date", debt?.due_date || ""))}${field("area", "Área", `<select name="area">${opt("household", "Lar", debt?.area) + opt("personal", "Pessoal", debt?.area) + opt("business", "Empresa", debt?.area)}</select>`)}${field("installment_count", "Número de parcelas (opcional)", input("installment_count", "number", debt?.installment_count || "", 'min="1" max="360"'))}${field("installment", "Valor de cada parcela (R$)", moneyInput("installment", debt?.installment_cents ? (debt.installment_cents / 100).toFixed(2).replace(".", ",") : ""))}${field("first_due_date", "Vencimento da primeira parcela", input("first_due_date", "date", debt?.first_due_date || ""))}<p class="fine wide">A agenda de parcelas é uma previsão. Pagamentos de principal abatem o saldo da dívida; juros e taxas são despesas separadas.</p>${formEnd()}</form>`;
    }
    case "pantry":
      return `<form id="pantry-form" class="form-grid">${input("id", "hidden", p?.id || "")}${field("name", "Produto", input("name", "text", p?.name || "", 'maxlength="151" required'), true)}${field("quantity", "Estoque contado hoje", input("quantity", "number", p ? forecast(p).stock : 0, 'min="0" step="0.01" required'))}${field("unit", "Unidade", `<select name="unit">${["unidade", "kg", "litro", "pacote", "caixa"].map((u) => opt(u, u, p?.unit)).join("")}</select>`)}${field("minimum", "Estoque mínimo", input("minimum", "number", p?.minimum || 1, 'min="0" step="0.01" required'))}${field("daily_use", "Consumo por dia", input("daily_use", "number", p?.daily_use || 0, 'min="0" step="0.01" required'))}${field("price", "Preço por unidade (R$)", moneyInput("price", p ? (p.price_cents / 100).toFixed(2).replace(".", ",") : ""))}${field("expires_on", "Validade (opcional)", input("expires_on", "date", p?.expires_on || ""))}<p class="fine wide">O consumo diário gera uma estimativa. Zero mantém o estoque fixo até a próxima contagem.</p>${formEnd()}</form>`;
    case "reminder": {
      const r = d.reminders.find((item) => item.id === editId);
      const kind = r?.kind || newReminderKind;
      const postIt = kind === "post_it";
      return `<form id="reminder-form" class="form-grid">${input("id", "hidden", r?.id || "")}${field("kind", "Tipo de aviso", `<select name="kind">${opt("reminder", "Lembrete com data", kind) + opt("due_date", "Vencimento", kind) + opt("post_it", "Post-it compartilhado", kind)}</select>`, true)}${field("title", postIt ? "Título do post-it" : kind === "due_date" ? "O que vence?" : "O que lembrar?", input("title", "text", r?.title || "", 'maxlength="120" placeholder="Ex.: pagar conta de luz" required'), true)}<label class="wide"><span>Detalhes ou recado (opcional)</span><textarea name="note" maxlength="3000" rows="3" placeholder="Escreva um recado curto para a família">${esc(r?.note || "")}</textarea></label><div data-reminder-field="date" ${postIt ? "hidden" : ""}>${field("due_on", kind === "due_date" ? "Data de vencimento" : "Data", input("due_on", "date", r?.due_on || (postIt ? "" : page === "calendar" ? calendarSelectedDate : today()), postIt ? "" : "required"))}</div><div data-reminder-field="recurrence" ${postIt ? "hidden" : ""}>${field("recurrence", "Repetir", `<select name="recurrence">${opt("once", "Só uma vez", r?.recurrence || "once") + opt("weekly", "Toda semana", r?.recurrence) + opt("monthly", "Todo mês", r?.recurrence) + opt("yearly", "Todo ano", r?.recurrence)}</select>`)}</div><div data-reminder-field="color" ${postIt ? "" : "hidden"}>${field("color", "Cor do post-it", `<select name="color">${opt("yellow", "Amarelo", r?.color || "yellow") + opt("blue", "Azul", r?.color) + opt("pink", "Rosa", r?.color) + opt("green", "Verde", r?.color)}</select>`)}</div><p class="fine wide">Lembretes, vencimentos e post-its ficam visíveis para os membros ativos da família.</p>${formEnd("Salvar aviso")}</form>`;
    }
    case "shopping": {
      const item = d.shopping.find((row) => row.id === editId);
      return `<form id="shopping-form" class="form-grid">${input("id", "hidden", item?.id || "")}${field("name", "Produto", input("name", "text", item?.name || "", 'maxlength="151" required'), true)}${field("quantity", "Quantidade", input("quantity", "number", item?.quantity || 1, 'min="0.01" step="0.01" required'))}${field("unit", "Unidade", `<select name="unit">${["unidade", "kg", "litro", "pacote", "caixa", "dúzia"].map((u) => opt(u, u, item?.unit || "unidade")).join("")}</select>`)}${field("price", "Preço estimado por unidade (R$)", moneyInput("price", item ? (item.estimate_cents / 100).toFixed(2).replace(".", ",") : ""))}${formEnd()}</form>`;
    }
    case "goal":
      return `<form id="goal-form" class="form-grid">${input("id", "hidden", g?.id || "")}${field("name", "Nome da meta", input("name", "text", g?.name || "", 'maxlength="160" required'), true)}${field("target", "Objetivo (R$)", moneyInput("target", g ? (g.target_cents / 100).toFixed(2).replace(".", ",") : ""))}${field("saved", "Valor guardado (R$)", moneyInput("saved", g ? (g.saved_cents / 100).toFixed(2).replace(".", ",") : "0,00"))}${field("due_date", "Data desejada", input("due_date", "date", g?.due_date || ""))}${formEnd()}</form>`;
    case "document":
      return `<form id="document-form" class="form-grid">${field("file", "Arquivo (até 10 MB)", `<input name="file" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" required>`, true)}${field("document_category", "Categoria", `<select name="document_category" required>${opt("", "Escolha uma categoria")}${api.allowed("entries") ? opt("__new__", "＋ Criar categoria") : ""}${sortCategoriesByUse([...commonCategories, ...d.category_presets.map((item) => item.category), ...d.entries.map((item) => item.category)]).map((category) => opt(category, category)).join("")}</select>`, true)}<label class="wide" data-new-document-category hidden><span>Nome da nova categoria</span><input name="new_document_category" maxlength="80" placeholder="Ex.: Empréstimos"></label>${field("document_subcategory", "Subcategoria (opcional)", `<select name="document_subcategory" disabled>${opt("", "Escolha uma categoria primeiro")}</select>`, true)}${field("card_id", "Vincular a cartão (opcional)", `<select name="card_id">${cardOptions()}</select>`, true)}${formEnd("Enviar documento")}</form>`;
    case "recurring":
    case "recurring-income": {
      const income = modal === "recurring-income";
      return `<form id="recurring-form" class="form-grid">${input("kind", "hidden", income ? "income" : "expense")}${field("name", "Descrição", input("name", "text", "", 'maxlength="160" required'), true)}${field("amount", "Valor previsto (R$)", moneyInput("amount"))}${field("day", income ? "Dia em que costuma entrar" : "Dia do vencimento", input("day", "number", 5, 'min="1" max="31" required'))}${field("start_month", "A partir do mês", input("start_month", "month", month, "required"))}${field("category", "Categoria", input("category", "text", income ? "Salário" : "Moradia", 'maxlength="80" required'))}${field("area", "Área", `<select name="area">${opt("household", "Lar") + opt("personal", "Pessoal") + opt("business", "Empresa")}</select>`)}${formEnd()}</form>`;
    }
    case "entry-history":
      return historyView();
    case "card-refund": {
      const card = d.cards.find((item) => item.id === editId)!;
      return entryForm({ kind: "card_refund", payment: "card", card_id: editId, invoice_month: purchaseCycle(card, today()), description: "Estorno", category: "" });
    }
    case "member":
      return `<form id="member-form" class="form-grid">${field("name", "Nome", input("name", "text", "", 'maxlength="80" required'), true)}${field("email", "E-mail", input("email", "email", "", 'autocomplete="off" required'), true)}${field("password", "Senha inicial", input("password", "password", "", 'autocomplete="new-password" minlength="8" required'), true)}<p class="fine wide">Envie a senha inicial à pessoa de forma privada. Ela poderá trocá-la no próprio painel. O usuário começa com permissões de gastos, cartões, pagamentos, anexos, despensa e compras.</p>${formEnd("Criar usuário")}</form>`;
    case "import":
      return `<form id="import-form" class="form-grid">${field("file", "Relatório CSV ou backup JSON", `<input type="file" name="file" accept=".csv,.json" required>`, true)}<p class="fine wide">CSV: descrição;valor;data;categoria;área. Data no formato AAAA-MM-DD. Cada registro entra como pendente de revisão. PDFs e imagens podem ser anexados, mas não são interpretados automaticamente.</p>${formEnd("Ver prévia")}</form>`;
    case "import-preview":
      return `<div><p>${importRows.length} registro(s). Serão adicionados ao seu usuário como privados e em revisão.</p><div class="import-list">${importRows
        .slice(0, 30)
        .map(
          (e) =>
            `<p>${esc(e.date)} · ${esc(e.description)} · <strong>${brl(e.amount_cents!)}</strong></p>`,
        )
        .join(
          "",
        )}</div><p class="fine">Confirme os valores e a origem. Possíveis duplicatas são bloqueadas pela prévia.</p><div class="form-actions">${button("close", "Cancelar", "secondary")}${button("confirm-import", "Adicionar para revisão")}</div></div>`;
    default:
      return "";
  }
}
// ---------- estilo visual (escolha de cada pessoa, guardada no aparelho) ----------
const armazem = () => { try { return window.localStorage; } catch { return undefined; } };
let aparencia: Aparencia = lerAparencia(armazem());
let usuarioDoEstilo: string | undefined;
function mudarAparencia(proxima: Aparencia, focoSeletor?: string) {
  aparencia = proxima;
  salvarAparencia(armazem(), api.data ? api.me?.user_id : undefined, aparencia);
  render();
  if (focoSeletor) root.querySelector<HTMLElement>(focoSeletor)?.focus();
}
function seletorEstilo() {
  const atual = aparencia.estilo === "original" ? "visual anterior" : estiloInfo[aparencia.estilo].nome;
  const pontos = estilos.map((id) => {
    const cor = aparencia.cores[id] || estiloInfo[id].cor;
    return `<button type="button" class="estilo-dot" data-action="set-style" data-id="${id}" style="--dot:${cor}" aria-pressed="${aparencia.estilo === id}" aria-label="Estilo ${estiloInfo[id].nome}" title="${estiloInfo[id].nome}"></button>`;
  }).join("");
  return `<div class="estilo-switch" role="group" aria-label="Estilo do app">${pontos}</div><button type="button" class="secondary estilo-cycle" data-action="cycle-style" aria-label="Trocar estilo (atual: ${atual})" title="Trocar estilo">${icon("palette")}<span class="estilo-cycle-text">Estilo</span></button>`;
}
function estiloSettings() {
  const novo = aparencia.estilo !== "original";
  const cartoes = estilos.map((id) => {
    const i = estiloInfo[id], on = aparencia.estilo === id, cor = aparencia.cores[id] || i.cor;
    return `<button type="button" class="estilo-card" data-action="set-style" data-id="${id}" aria-pressed="${on}"><span class="estilo-mini" style="--m-canvas:${i.fundo};--m-paper:${i.papel};--m-accent:${cor}" aria-hidden="true"><i></i><b></b></span><span>${i.nome}</span><small>${i.descricao}</small>${on ? '<span class="estilo-em-uso">Em uso</span>' : ""}</button>`;
  }).join("");
  const escolhida = corEscolhida(aparencia);
  const base = aparencia.estilo === "original" ? "#4338ca" : escolhida || estiloInfo[aparencia.estilo].cor;
  const cores = coresSugeridas.map((c) => `<button type="button" class="cor-chip" data-action="set-accent" data-hex="${c.hex}" style="--c:${c.hex}" aria-pressed="${escolhida === c.hex}" aria-label="Cor ${c.nome}" title="${c.nome}"></button>`).join("");
  const corBloco = novo ? `<div class="estilo-cor"><strong>Cor de destaque</strong><p class="fine">Escolha uma cor pronta ou crie a sua. Cada estilo guarda a sua cor, e o app ajusta o tom para o texto continuar legível.</p><div class="cor-lista" role="group" aria-label="Cor de destaque">${cores}<label class="cor-livre">Outra cor <input type="color" id="estilo-cor-livre" value="${base}" aria-label="Escolher outra cor de destaque"></label>${escolhida ? button("reset-accent", "Usar a cor do estilo", "text-button") : ""}</div></div>` : "";
  const rodape = novo
    ? `${button("set-style", "Voltar ao visual anterior", "text-button estilo-original", 'data-id="original"')}<p class="fine">Com um dos estilos, as opções Tema e Cor logo abaixo ficam em espera: elas valem só no visual anterior.</p>`
    : button("set-style", "Usar um dos novos estilos", "text-button estilo-original", 'data-id="calmo"');
  return `<section class="panel estilo-settings"><h3>Estilo do app</h3><p>Toque em um estilo para trocar na hora. A escolha vale só para você, neste aparelho.</p><div class="estilo-cards" role="group" aria-label="Estilos do app">${cartoes}</div>${corBloco}${rodape}</section>`;
}
// Detalhe de uma conta, aberto no próprio lugar (Saldos e dívidas, no Início).
let accountDetail = "";
let accountDetailEnter = false;
let accountDetailFocus: "painel" | "cartao" | "" = "";
let pendingDetailCard = "";
let routeState: MoneyRouteState | undefined;
let unmountRoutes: (() => void) | undefined;
function render() {
  unmountRoutes?.();
  unmountRoutes = undefined;
  if (!api.data) routeState = undefined;
  if (page !== "overview" || !api.data) { accountDetail = ""; accountDetailFocus = ""; }
  const pref = api.data ? api.preferences : defaultPreferences();
  const surface = document.documentElement;
  const usuario = api.data ? api.me?.user_id : undefined;
  if (usuario !== usuarioDoEstilo) { usuarioDoEstilo = usuario; aparencia = lerAparencia(armazem(), usuario); }
  aplicarAparencia(surface, aparencia);
  surface.dataset.theme = temaEfetivo(aparencia, pref.theme);
  surface.dataset.palette = pref.palette;
  surface.dataset.textSize = pref.text_size;
  surface.dataset.comfortable = String(pref.comfortable);
  surface.dataset.hideValues = String(pref.hide_values);
  if (authScreen !== "login") {
    root.innerHTML = authRecoveryView();
    return;
  }
  if (!api.data) {
    root.innerHTML = login();
    return;
  }
  const titles: Record<string, string> = {
    feedback: "Relatar problema ou sugestão",
    batch: "Lançar vários gastos",
    "fix-entry": "Corrigir em qual fatura a compra entra",
    review: "Conferir compras fora da data",
    entry: "Novo lançamento",
    "quick-expense": "Gasto rápido",
    "link-expense-account": "Vincular conta ao gasto",
    income: "Registrar receita",
    payable: "Criar conta a pagar",
    transfer: "Transferir entre contas",
    alignment: "Alinhar fatura",
    "merge-card": "Unir cartões duplicados",
    "category-preset": editId ? "Editar classificação" : "Nova categoria ou subcategoria",
    "card-payment": "Pagamento de fatura",
    "debt-payment": "Pagamento de principal",
    card: editId ? "Editar cartão" : "Novo cartão",
    account: editId ? "Conferir saldo ou editar conta" : "Nova conta",
    debt: editId ? "Editar empréstimo ou dívida" : "Novo empréstimo ou dívida",
    pantry: editId ? "Contagem da despensa" : "Novo produto",
    shopping: "Adicionar à lista",
    reminder: editId ? "Editar lembrete" : "Novo lembrete",
    goal: "Seu próximo objetivo",
    document: "Anexar documento",
    recurring: "Nova despesa fixa",
    "recurring-income": "Nova receita fixa",
    "entry-history": "Alterações do lançamento",
    "card-refund": "Estorno no cartão",
    member: "Novo usuário da família",
    import: "Importar relatório",
    "invoice-import": "Importar fatura",
    "import-preview": "Confira antes de importar",
  };
  const views: Record<string, () => string> = {
    overview: summary,
    assistant: assistantPage,
    accountant: accountantPage,
    entries,
    analysis,
    categories,
    cards,
    "invoice-import": invoiceImport,
    reminders,
    calendar,
    accounts,
    pantry,
    shopping,
    planning,
    goals,
    documents,
    family,
    settings,
  };
  root.innerHTML = `<div class="app-shell"><aside class="sidebar"><a class="brand" data-action="nav" data-page="overview"><span class="brand-mark">${icon("goals")}</span>Financeiro<span>360</span></a><span class="nav-label">NOSSA CASA</span><nav>${sidebarNav()}</nav><div class="sidebar-footer"><div class="avatar small">${esc(api.me.display_name.slice(0, 1))}</div><div><strong>${esc(api.me.display_name)}</strong><small>${admin() ? "Administrador" : "Membro da família"}</small></div><button type="button" data-action="logout" aria-label="Sair da conta">${icon("logout")}</button></div></aside><div class="main-shell"><header class="topbar"><div><span class="eyebrow">${esc(api.data.home.name.toLocaleUpperCase())}</span><h1>${esc(nav.find((x) => x[0] === page)?.[1])}</h1></div><div class="topbar-actions">${seletorEstilo()}<select class="mobile-more" name="navigate" aria-label="Abrir uma seção">${nav.map(([id, label]) => opt(id, label, page)).join("")}</select><div class="month-picker month-nav" role="group" aria-label="Mês de referência">${button("shift-month", "‹", "month-arrow", 'data-dir="-1" aria-label="Mês anterior"')}<select name="month" aria-label="Escolher mês">${cycleChoices(month, 12, 12).map((m) => opt(m, monthName(m).replace(/^(.)(..)[^/]*\//, (_, a: string, b: string) => a.toUpperCase() + b + " "), month)).join("")}</select>${button("shift-month", "›", "month-arrow", 'data-dir="1" aria-label="Próximo mês"')}</div>${button("toggle-values", pref.hide_values ? "Mostrar valores" : "Ocultar valores", "secondary desktop")}${button("reload", icon("check") + " Atualizar", "secondary desktop")}${api.allowed("entries") ? button("add-entry", icon("plus") + " Lançar", "primary") : ""}</div></header>${api.demo ? `<div class="demo-banner"><strong>Demonstração · dados fictícios e temporários</strong>${button("switch-demo", admin() ? "Ver como esposa" : "Ver como administrador", "text-button")}${button("logout", "Sair da demonstração", "text-button")}</div>` : ""}${notice ? `<div class="notice" role="status">${esc(notice)}</div>` : ""}${api.me.password_change_required ? `<div class="password-banner">Defina sua senha pessoal em Configurações. ${button("nav", "Trocar senha", "text-button", 'data-page="settings"')}</div>` : ""}<main class="content">${views[page]()}</main><nav class="mobile-nav">${nav
    .filter(([id]) =>
      ["overview", "entries", "analysis", "shopping", "settings"].includes(id),
    )
    .map(
      ([id, label]) =>
        `<button type="button" class="${page === id ? "active" : ""}" data-action="nav" data-page="${id}">${icon(id)}<span>${label.split(" ")[0]}</span></button>`,
    )
    .join(
      "",
    )}</nav></div></div>${api.data ? feedbackFab() : ""}${modal ? `<dialog open class="modal ${modal === "fix-entry" || modal === "review" || modal === "feedback" ? "modal-wide" : modal === "batch" ? "modal-wide modal-batch" : ""}" aria-labelledby="modal-title"><div class="modal-heading"><h2 id="modal-title">${esc(titles[modal])}</h2><button type="button" class="close" data-action="close" aria-label="Fechar">×</button></div>${notice ? `<div class="notice" role="alert">${esc(notice)}</div>` : ""}${modalContent()}</dialog><div class="scrim"></div>` : ""}`;
  const routes = root.querySelector<HTMLElement>("[data-money-routes]");
  if (routes && api.userId) {
    if (routeState?.owner !== api.userId) routeState = newRouteState(api.userId);
    unmountRoutes = mountMoneyRoutes(routes, api.data, { id: api.userId, role: api.me.role },
      selectedRange(overviewPeriod), routeState, pref.hide_values);
  }
  const dashboard = root.querySelector<HTMLElement>(".dashboard-grid");
  if (dashboard) {
    const tiles = new Map(
      Array.from(dashboard.querySelectorAll<HTMLElement>("[data-widget]"))
        .map((tile) => [tile.dataset.widget!, tile]),
    );
    for (const id of pref.dashboard_order) {
      const tile = tiles.get(id);
      if (tile) dashboard.append(tile);
    }
    for (const [id, tile] of tiles) if (!pref.dashboard_order.includes(id as DashboardWidget)) tile.hidden = true;
  }
  root.querySelectorAll<HTMLElement>(".flow-chart-scroll").forEach((chart) => { chart.scrollLeft = chart.scrollWidth; });
  // Detalhe da conta: o foco vai para o painel ao abrir e volta ao botão da conta ao fechar.
  if (accountDetailFocus === "painel") root.querySelector<HTMLElement>("#account-detail")?.focus({ preventScroll: false });
  else if (accountDetailFocus === "cartao" && pendingDetailCard) {
    const alvo = Array.from(root.querySelectorAll<HTMLElement>('button[data-action="account-detail"]')).find((el) => el.dataset.id === pendingDetailCard);
    alvo?.focus();
  }
  accountDetailFocus = ""; accountDetailEnter = false;
  if (modal) {
    const dialog = root.querySelector<HTMLDialogElement>("dialog")!;
    dialog.removeAttribute("open");
    dialog.showModal();
    dialog
      .querySelector<HTMLInputElement>('input:not([type="hidden"])')
      ?.focus();
      syncEntryForm();
      syncQuickExpense();
  }
}
/** Aviso de "salvo, mas a tela ainda não atualizou": sai sozinho quando a leitura voltar. */
let outdatedNotice = "";
async function run(work: () => Promise<unknown>, message = "") {
  if (busy) return;
  const form = root.querySelector<HTMLFormElement>("dialog form");
  const values = form
    ? Array.from(form.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("[name]"))
        .filter((control) => control.type !== "file")
        .map((control) => ({ name: control.name, value: control.value, checked: control instanceof HTMLInputElement ? control.checked : false }))
    : null;
  const openDetails = form ? Array.from(form.querySelectorAll("details")).map((details) => details.open) : [];
  let failed = false;
  busy = true;
  root
    .querySelectorAll<HTMLButtonElement>("button")
    .forEach((b) => (b.disabled = true));
  try {
    pendingNotice = "";
    api.outdated = false;
    await work();
    if (api.data && !api.outdated) lastUpdatedAt = new Date();
    notice = pendingNotice || message;
    if (api.outdated && api.data) {
      notice = outdatedNotice = `${notice || "Alteração salva."} Já está gravado, não precisa salvar de novo. A tela vai se atualizar assim que a internet voltar.`;
      window.setTimeout(() => void refreshQuietly(), 5000);
    }
    pendingNotice = "";
  } catch (e) {
    failed = true;
    notice =
      e instanceof Error
        ? e.message
        : "Não foi possível concluir. Tente novamente.";
  } finally {
    busy = false;
    render();
    if (failed && values && modal) {
      Array.from(root.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("dialog [name]"))
        .filter((control) => control.type !== "file")
        .forEach((control, index) => {
          const saved = values[index];
          if (saved && saved.name === control.name) {
            control.value = saved.value;
            if (control instanceof HTMLInputElement) control.checked = saved.checked;
          }
        });
      root.querySelectorAll<HTMLDetailsElement>("dialog details").forEach((details, index) => {
        details.open = openDetails[index] || false;
      });
      syncEntryForm();
      syncQuickExpense();
    }
  }
}
function show(type: string, id = "") {
  notice = "";
  modal = type;
  editId = id;
  render();
}
function chooseSubcategory(chip: HTMLElement) {
  const form = chip.closest<HTMLFormElement>("#entry-form, #quick-expense-form");
  const field = form?.querySelector<HTMLInputElement>('[name="subcategory"]');
  if (!form || !field) return;
  form.dataset.lastCategory = form.querySelector<HTMLSelectElement>('[name="category"]')?.value || "";
  field.value = chip.dataset.value || "";
  form.querySelectorAll<HTMLElement>("[data-action='pick-subcategory']").forEach((item) =>
    item.classList.toggle("selected", item === chip));
}
root.addEventListener("pointerdown", (event) => {
  const chip = (event.target as Element).closest<HTMLElement>('[data-action="pick-subcategory"]');
  if (chip) chooseSubcategory(chip);
});
// Esc fecha o detalhe da conta aberto no Início.
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || !accountDetail || busy || document.querySelector("dialog[open]")) return;
  pendingDetailCard = accountDetail;
  accountDetail = ""; accountDetailEnter = false; accountDetailFocus = "cartao";
  render();
});
root.addEventListener("click", (event) => {
  const b = (event.target as Element).closest<HTMLElement>("[data-action]");
  if (!b || busy) return;
  const a = b.dataset.action!,
    id = b.dataset.id || "";
  if (a === "pick-subcategory") {
    chooseSubcategory(b);
    return;
  }
  if (a === "nav") {
    page = b.dataset.page!;
    notice = "";
    modal = "";
    render();
    window.scrollTo(0, 0);
    return;
  }
  if (a === "open-entry-month") {
    const entry = api.data?.entries.find((item) => item.id === id);
    if (entry) {
      month = entry.date.slice(0, 7);
      weekAnchor = entry.date;
      entryPeriod = "monthly";
      page = "entries";
      modal = "";
      render();
      window.scrollTo(0, 0);
    }
    return;
  }
  if (["overview-period", "entries-period", "analysis-range-period"].includes(a)) {
    const period = b.dataset.period === "weekly" ? "weekly" : "monthly";
    if (a === "overview-period") overviewPeriod = period;
    if (a === "entries-period") entryPeriod = period;
    if (a === "analysis-range-period") analysisPeriod = period;
    render();
    return;
  }
  if (["overview-period-shift", "entries-period-shift", "analysis-period-shift"].includes(a)) {
    const targetPeriod = a.startsWith("overview") ? overviewPeriod : a.startsWith("entries") ? entryPeriod : analysisPeriod;
    const step = Number(b.dataset.step || 0);
    if (targetPeriod === "weekly") {
      weekAnchor = shiftDate(weekAnchor, step * 7);
      month = weekAnchor.slice(0, 7);
    } else {
      month = addMonths(month, step);
      weekAnchor = `${month}-01`;
    }
    render();
    return;
  }
  if (["overview-period-current", "entries-period-current", "analysis-period-current"].includes(a)) {
    month = today().slice(0, 7);
    weekAnchor = today();
    render();
    return;
  }
  if (a === "analysis-period") {
    analysisPeriod = b.dataset.period === "yearly" ? "yearly" : b.dataset.period === "weekly" ? "weekly" : "monthly";
    render();
    return;
  }
  if (a === "entry-kind") {
    entryKind = b.dataset.kind || "all";
    render();
    return;
  }
  if (a === "calendar-day") {
    const date = b.dataset.date || "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(date)) calendarSelectedDate = date;
    render();
    return;
  }
  if (a === "calendar-shift") {
    month = addMonths(month, Number(b.dataset.step || 0));
    calendarSelectedDate = `${month}-01`;
    render();
    return;
  }
  if (a === "calendar-today") {
    month = today().slice(0, 7);
    calendarSelectedDate = today();
    render();
    return;
  }
  if (a === "add-reminder-day") {
    const date = b.dataset.date || calendarSelectedDate;
    if (/^\d{4}-\d{2}-\d{2}$/.test(date)) calendarSelectedDate = date;
    newReminderKind = "reminder";
    show("reminder");
    return;
  }
  if (a === "open-invoice") {
    const targetMonth = b.dataset.month;
    if (targetMonth && /^\d{4}-(0[1-9]|1[0-2])$/.test(targetMonth)) {
      month = targetMonth;
      page = "cards";
      render();
      window.scrollTo(0, 0);
    }
    return;
  }
  if (a === "open-batch") {
    modal = "batch";
    editId = "";
    notice = "";
    render();
    syncBatch();
    root.querySelector<HTMLInputElement>('#batch-form [name="b_description"]')?.focus();
    return;
  }
  if (a === "batch-add-row" || a === "batch-duplicate-row") {
    const rows = root.querySelector<HTMLElement>("#batch-rows");
    const source = a === "batch-duplicate-row" ? b.closest<HTMLElement>(".batch-row") : rows?.lastElementChild as HTMLElement | null;
    if (!rows) return;
    const get = (name: string) => source?.querySelector<HTMLInputElement | HTMLSelectElement>(`[name="${name}"]`)?.value || "";
    const holder = document.createElement("div");
    holder.innerHTML = batchRow({ date: get("b_date") || today(), payment: get("b_payment"), category: get("b_category") });
    const row = holder.firstElementChild as HTMLElement;
    if (a === "batch-duplicate-row" && source) {
      ["b_description", "b_amount", "b_installments"].forEach((name) => {
        const to = row.querySelector<HTMLInputElement>(`[name="${name}"]`);
        if (to) to.value = get(name);
      });
      source.after(row);
    } else rows.append(row);
    syncBatch();
    row.querySelector<HTMLInputElement>(a === "batch-duplicate-row" ? '[name="b_date"]' : '[name="b_description"]')?.focus();
    return;
  }
  if (a === "batch-remove-row") {
    const rows = root.querySelectorAll(".batch-row");
    if (rows.length > 1) b.closest(".batch-row")?.remove();
    else root.querySelectorAll<HTMLInputElement>('.batch-row input:not([type="date"])').forEach((item) => (item.value = item.name === "b_installments" ? "1" : ""));
    syncBatch();
    return;
  }
  if (a === "open-feedback") {
    modal = "feedback";
    editId = "";
    notice = "";
    render();
    void listFeedback(api).then((result) => {
      feedbackItems = result.items;
      feedbackOnline = result.online;
      if (modal === "feedback") render();
    });
    return;
  }
  if (a === "feedback-status") {
    const status = b.dataset.status as FeedbackStatus;
    const resolution = status === "in_progress" ? "" : prompt(status === "done" ? "O que foi feito? (a pessoa vai ler esta resposta)" : "Por que não será feito?") ?? null;
    if (resolution === null) return;
    void run(async () => {
      await updateFeedback(api, id, status, resolution);
      const result = await listFeedback(api);
      feedbackItems = result.items;
      modal = "feedback";
    }, "Relato atualizado.");
    return;
  }
  if (a === "open-review") {
    modal = "review";
    editId = "";
    render();
    return;
  }
  if (a === "fix-entry" || a === "review-fix") {
    const entry = api.data!.entries.find((item) => item.id === id);
    const card = entry?.card_id ? api.data!.cards.find((item) => item.id === entry.card_id) : undefined;
    fixTarget = a === "review-fix" && entry && card ? purchaseCycle(card, entry.date) : "";
    modal = "fix-entry";
    editId = id;
    notice = "";
    render();
    return;
  }
  if (a === "fix-reason") {
    const box = root.querySelector<HTMLTextAreaElement>('#fix-entry-form [name="reason"]');
    if (box) {
      const reason = b.dataset.reason || "";
      box.value = box.value.includes(reason) ? box.value : [box.value.trim(), reason].filter(Boolean).join(". ");
      b.classList.add("is-picked");
    }
    return;
  }
  if (a === "review-apply" || a === "review-apply-card") {
    const items = invoiceMismatches(api.data!).filter((item) => a === "review-apply" ? item.entry.id === id : item.card.id === id);
    if (!items.length) return;
    if (a === "review-apply-card" && !confirm(`Mover ${items.length} compra(s) do ${items[0].card.name} para a fatura da data da compra?`)) return;
    void run(async () => {
      for (const item of items) {
        await api.save("entries", { id: item.entry.id, first_invoice_month: null });
        logCorrection(item.entry, item.card, item.current, item.byDate, "Usou a fatura da data da compra (Conferir).", "review");
      }
      modal = reviewItems().length ? "review" : "";
    }, items.length === 1 ? `“${items[0].entry.description}” agora está na ${invoiceTitle(items[0].card, items[0].byDate).replace("Fatura", "fatura")}.` : `${items.length} compras corrigidas pela data da compra.`);
    return;
  }
  if (a === "review-keep") {
    const item = invoiceMismatches(api.data!).find((row) => row.entry.id === id);
    if (!item) return;
    const reason = prompt("Está certo assim. Quer dizer por quê? (opcional — ajuda a melhorar o app)", "O banco cobrou nesta fatura") ?? null;
    if (reason === null) return;
    try { localStorage.setItem(DISMISSED_KEY, JSON.stringify([...dismissedReview(), id].slice(-500))); } catch { /* segue */ }
    logCorrection(item.entry, item.card, item.current, item.current, reason, "review-keep", { kept: true });
    notice = `“${item.entry.description}” ficou na fatura atual.`;
    render();
    return;
  }
  if (a === "clear-card-filters") {
    cardIdFilter = "all";
    cardOwnerFilter = "all";
    cardStatusFilter = "all";
    render();
    return;
  }
  if (a === "focus-card") {
    cardIdFilter = id;
    render();
    return;
  }
  if (a === "account-statement") {
    const account = api.data?.accounts.find((a) => a.id === id);
    if (!account || !canViewAccountStatement(account, statementViewer())) return;
    selectedStatement = account.id;
    page = "accounts";
    render();
    const detail = document.getElementById("acc-statement-" + account.id);
    detail?.scrollIntoView({ block: "start" });
    detail?.querySelector("summary")?.focus({ preventScroll: true });
    return;
  }
  if (a === "accountant-month") {
    const alvo = b.dataset.month || "";
    if (/^\d{4}-(0[1-9]|1[0-2])$/.test(alvo)) { month = alvo; page = "accountant"; notice = ""; modal = ""; render(); window.scrollTo(0, 0); }
    return;
  }
  if (a === "accountant-ok" || a === "accountant-undo") {
    const chave = b.dataset.key || "";
    const atuais = contadorConfirmados().filter((item) => item !== chave);
    try { localStorage.setItem(contadorChave(), JSON.stringify(a === "accountant-ok" ? [...atuais, chave].slice(-1000) : atuais)); notice = ""; }
    catch { notice = "Este aparelho não deixou guardar a conferência. Nenhum lançamento mudou."; }
    keepView(root, render);
    return;
  }
  if (a === "cards-go-month") {
    const alvo = b.dataset.month || "";
    if (/^\d{4}-(0[1-9]|1[0-2])$/.test(alvo)) { month = alvo; render(); window.scrollTo({ top: 0 }); }
    return;
  }
  if (a === "shift-month") {
    const dir = Number(b.dataset.dir);
    month = dir === 0 ? today().slice(0, 7) : addMonths(month, dir < 0 ? -1 : 1);
    render();
    return;
  }
  if (a === "assistant-sim-clear") {
    simAmount = "";
    simAccount = "";
    render();
    return;
  }
  if (a === "assistant-register-income") {
    show("income", "sim");
    return;
  }
  if (a === "assistant-invoice" || a === "assistant-pay") {
    const card = api.data!.cards.find((item) => item.id === id);
    const cycle = b.dataset.cycle;
    if (!card || !cycle) return;
    month = cycleDueMonth(card, cycle);
    if (a === "assistant-pay") show("card-payment", card.id);
    else {
      page = "cards";
      cardIdFilter = card.id;
      render();
      window.scrollTo(0, 0);
    }
    return;
  }
  if (a === "entry-history") {
    void run(async () => {
      historyRows = await api.history(id);
      modal = "entry-history";
      editId = id;
    });
    return;
  }
  if (a === "carry-credit") {
    const card = api.data!.cards.find((item) => item.id === id);
    const cycle = b.dataset.cycle!;
    const sobra = card ? invoice(api.data!, card, cycle).overpaid : 0;
    if (!card || !sobra) return;
    const next = addMonths(cycle, 1);
    if (!confirm(`Abater ${formatBrl(sobra)} da ${invoiceTitle(card, next).replace("Fatura", "fatura")} do ${card.name}?\n\nO pagamento original não muda. Para desfazer, exclua a sobra em “Abatimentos”.`)) return;
    void run(async () => {
      const aligned = api.data!.invoice_alignments.find((item) => item.card_id === card.id && item.invoice_month === next && item.active);
      if (aligned && today() <= aligned.cutoff_on)
        throw Error("A próxima fatura já está alinhada com o valor do banco, que inclui a sobra. Não precisa levar.");
      const old = api.data!.entries.find((item) => item.kind === "card_credit" && item.source_ref === creditRef(card.id, cycle));
      // Já havia uma sobra levada desta fatura: soma a diferença nela, em vez de criar outra.
      await api.save("entries", old ? { id: old.id, amount_cents: old.amount_cents + sobra } : {
        owner_id: card.owner_id, shared: card.shared, description: `Sobra da ${invoiceTitle(card, cycle).replace("Fatura", "fatura")}`,
        payee: null, amount_cents: sobra, date: today(), due_date: null, kind: "card_credit", category: "Fatura", subcategory: null,
        area: "household", status: "paid", payment: "card", card_id: card.id, account_id: null, target_account_id: null, debt_id: null,
        debt_installment_number: null, installments: 1, invoice_month: next, first_invoice_month: null, source_ref: creditRef(card.id, cycle),
      });
    }, `Sobra levada para a ${invoiceTitle(card, next).replace("Fatura", "fatura")}.`);
    return;
  }
  if (a === "income-received") {
    const item = planFor(api.data!).expected.find((row) => row.key === b.dataset.key);
    if (!item) return;
    const date = item.due > today() ? today() : item.due;
    if (!confirm(`Registrar “${item.title}” (${formatBrl(item.amount_cents)}) como recebida em ${brDate(date)}?\n\nDepois, em Dinheiro, use “Editar lançamento” para escolher a conta em que entrou ou corrigir o valor.`)) return;
    const fixed = api.data!.recurring.find((row) => row.id === item.recurring_id);
    void run(() => api.save("entries", item.entry_id ? { id: item.entry_id, status: "paid", date } : {
      owner_id: fixed!.owner_id, shared: fixed!.area !== "personal" || fixed!.shared,
      description: fixed!.name, payee: null, amount_cents: fixed!.amount_cents, date, due_date: item.due, kind: "income",
      category: fixed!.category, subcategory: null, area: fixed!.area, status: "paid", payment: "cash", card_id: null,
      account_id: null, target_account_id: null, debt_id: null, debt_installment_number: null, installments: 1,
      invoice_month: null, first_invoice_month: null, source_ref: null, recurring_id: fixed!.id, recurring_month: item.due.slice(0, 7),
    }), `“${item.title}” registrada como recebida.`);
    return;
  }
  if (a === "fixed-paid" || a === "fixed-pending") {
    const item = planFor(api.data!).unconfirmed.find((ob) => ob.key === b.dataset.key);
    const fixed = item && api.data!.recurring.find((row) => row.id === item.recurring_id);
    if (!item || !fixed) return;
    const paid = a === "fixed-paid";
    if (paid && !confirm(`Registrar “${item.title}” (${formatBrl(item.amount_cents)}) como paga em ${brDate(item.due)}?\n\nDepois, em Dinheiro, você pode vincular a conta usada ou corrigir o valor.`)) return;
    void run(() => api.save("entries", {
      owner_id: fixed.owner_id, shared: fixed.area !== "personal" || fixed.shared,
      description: fixed.name, payee: null, amount_cents: fixed.amount_cents, date: item.due, due_date: item.due,
      kind: "expense", category: fixed.category, subcategory: null, area: fixed.area,
      status: paid ? "paid" : "pending", payment: "cash", card_id: null, account_id: null, target_account_id: null,
      debt_id: null, debt_installment_number: null, installments: 1, invoice_month: null, first_invoice_month: null,
      source_ref: null, recurring_id: fixed.id, recurring_month: item.due.slice(0, 7),
    }), paid ? `“${item.title}” registrada como paga.` : `“${item.title}” entrou nas contas a pagar.`);
    return;
  }
  if (a === "assistant-already-paid") {
    const plan = planFor(api.data!);
    const item = [...plan.obligations, ...plan.stale].find((ob) => ob.key === b.dataset.key);
    if (!item) return;
    const card = item.card_id ? api.data!.cards.find((c) => c.id === item.card_id) : undefined;
    if (!confirm(`Registrar “${item.title}” (${formatBrl(item.amount_cents)}) como paga?\n\nIsso não tira dinheiro de nenhuma conta — use quando o pagamento já aconteceu e só faltou anotar.`)) return;
    void run(async () => {
      if (card && item.cycle)
        await api.save("entries", {
          kind: "card_payment", card_id: card.id, invoice_month: item.cycle, amount_cents: item.amount_cents,
          date: item.due <= today() ? item.due : today(), due_date: null, description: "Pagamento de fatura (anotado depois)",
          payee: null, category: "Fatura", subcategory: null, area: "household", status: "paid", payment: "cash",
          account_id: null, target_account_id: null, debt_id: null, debt_installment_number: null,
          installments: 1, first_invoice_month: null, source_ref: null,
        });
      else if (item.entry_id) await api.save("entries", { id: item.entry_id, status: "paid" });
    }, `“${item.title}” marcada como paga.`);
    return;
  }
  if (a === "move-invoice") {
    // Correção em um toque: leva a compra (e as parcelas seguintes) para a fatura anterior ou a próxima.
    const entry = api.data!.entries.find((item) => item.id === id);
    const card = entry?.card_id ? api.data!.cards.find((item) => item.id === entry.card_id) : undefined;
    if (!entry || !card) return;
    const target = addMonths(entryCycle(entry, card), Number(b.dataset.dir) < 0 ? -1 : 1);
    void run(async () => {
      await api.save("entries", { id: entry.id, first_invoice_month: target === purchaseCycle(card, entry.date) ? null : target });
      logCorrection(entry, card, entryCycle(entry, card), target, "", "arrows");
      pendingNotice = `“${entry.description}” agora está na ${invoiceTitle(card, target).replace("Fatura", "fatura")} (vence ${brDate(cycleDueDate(card, target))}).`;
    });
    return;
  }
  if (a === "entry-invoice") {
    const entry = api.data!.entries.find((item) => item.id === id);
    const card = entry?.card_id ? api.data!.cards.find((item) => item.id === entry.card_id) : undefined;
    if (entry && card) {
      month = cycleDueMonth(card, entryCycle(entry, card));
      page = "cards";
      render();
      window.scrollTo(0, 0);
    }
    return;
  }
  if (a === "close") {
    modal = "";
    render();
    return;
  }
  if (a === "forgot-password") {
    authScreen = "forgot";
    notice = "";
    render();
    return;
  }
  if (a === "back-login") {
    authScreen = "login";
    notice = "";
    window.history.replaceState(null, "", import.meta.env.BASE_URL);
    render();
    return;
  }
  if (a === "demo") {
    void run(() => api.startDemo());
    return;
  }
  if (a === "logout") {
    void run(async () => {
      await api.logout();
      page = "overview";
      modal = "";
    });
    return;
  }
  if (a === "switch-demo") {
    page = "overview";
    void run(() => api.switchDemo());
    return;
  }
  if (a === "reload") {
    void run(() => api.load(), "Dados atualizados.");
    return;
  }
  if (a === "account-detail" || a === "close-account-detail") {
    const abrir = a === "account-detail" && accountDetail !== id;
    const antes = accountDetail;
    accountDetail = abrir ? id : "";
    accountDetailEnter = abrir;
    accountDetailFocus = abrir ? "painel" : "cartao";
    pendingDetailCard = abrir ? id : antes;
    render();
    return;
  }
  if (a === "set-style" || a === "cycle-style") {
    const proximo = a === "cycle-style" ? proximoEstilo(aparencia.estilo) : normalizarEstilo(id);
    mudarAparencia({ ...aparencia, estilo: proximo }, `[data-action="${a}"]${a === "set-style" ? `[data-id="${proximo}"]` : ""}`);
    return;
  }
  if (a === "set-accent" || a === "reset-accent") {
    mudarAparencia(comCor(aparencia, a === "set-accent" ? normalizarCor(b.dataset.hex) : null));
    return;
  }
  if (a === "toggle-values") {
    void run(() => api.savePreferences({ hide_values: !api.preferences.hide_values }), "Aparência salva.");
    return;
  }
  if (a === "reset-preferences") {
    void run(() => api.savePreferences(defaultPreferences()), "Aparência padrão restaurada.");
    return;
  }
  if (a === "widget-up" || a === "widget-down") {
    const form = root.querySelector<HTMLFormElement>("#preferences-form");
    const row = b.closest<HTMLElement>(".preference-row");
    const sibling = a === "widget-up" ? row?.previousElementSibling : row?.nextElementSibling;
    if (!form || !row || !sibling?.classList.contains("preference-row")) return;
    if (a === "widget-up") sibling.before(row);
    else sibling.after(row);
    void run(() => api.savePreferences(readPreferenceForm(form)), "Ordem do painel salva.");
    return;
  }
  if (a === "add-due-date" || a === "add-post-it") {
    newReminderKind = a === "add-due-date" ? "due_date" : "post_it";
    show("reminder");
    return;
  }
  if (a === "calendar-filter") {
    const filter = b.dataset.filter;
    if (filter === "all" || filter === "reminder" || filter === "due_date") calendarFilter = filter;
    render();
    return;
  }
  if (a === "add-reminder") newReminderKind = "reminder";
  if (a === "quick-expense") {
    show("quick-expense");
    return;
  }
  if (a === "add-subcategory") {
    categoryPresetCategory = b.dataset.category || "";
    show("category-preset");
    return;
  }
  if (a === "add-category-preset") categoryPresetCategory = "";
  const map: Record<string, string> = {
    "add-entry": "entry",
    "add-income": "income",
    "add-payable": "payable",
    "edit-entry": "entry",
    "link-expense-account": "link-expense-account",
    "add-category-preset": "category-preset",
    "edit-category-preset": "category-preset",
    "add-card": "card",
    "edit-card": "card",
    "card-payment": "card-payment",
    "align-invoice": "alignment",
    "merge-card": "merge-card",
    "transfer": "transfer",
    "add-account": "account",
    "edit-account": "account",
    "add-debt": "debt",
    "edit-debt": "debt",
    "debt-payment": "debt-payment",
    "add-pantry": "pantry",
    "edit-pantry": "pantry",
    "add-shopping": "shopping",
    "edit-shopping": "shopping",
    "add-reminder": "reminder",
    "edit-reminder": "reminder",
    "add-goal": "goal",
    "edit-goal": "goal",
    "add-document": "document",
    "add-recurring": "recurring",
    "add-recurring-income": "recurring-income",
    "card-refund": "card-refund",
    "add-member": "member",
    import: "import",
  };
  if (map[a]) {
    show(map[a], id);
    return;
  }
  if (a === "share") {
    void run(
      () =>
        api.share(
          b.dataset.table as keyof Data,
          id,
          b.dataset.shared !== "true",
        ),
      "Compartilhamento atualizado.",
    );
    return;
  }
  if (a === "quick-shop") {
    const name = b.dataset.name || "";
    const preset = quickGroceries.find(([n]) => n === name);
    if (api.data!.shopping.some((item) => !item.bought && item.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
      notice = "Este item já está na lista.";
      render();
      return;
    }
    void run(() => api.save("shopping", { name, pantry_id: null, quantity: 1, unit: preset?.[1] || "unidade", estimate_cents: 0, bought: false }), "Item adicionado à lista.");
    return;
  }
  if (a === "finish-reminder") {
    const reminder = api.data!.reminders.find((item) => item.id === id)!;
    if (!reminder.due_on) return;
    void run(() => api.save("reminders", reminder.recurrence === "once" ? { id, completed: true } : { id, due_on: nextReminderDate(reminder as Reminder & { due_on: string }), completed: false }), reminder.kind === "due_date" ? "Vencimento concluído." : reminder.recurrence === "once" ? "Lembrete concluído." : "Próximo aviso atualizado.");
    return;
  }
  if (a === "share-balance") {
    const account = api.data!.accounts.find((item) => item.id === id)!;
    void run(() => api.save("accounts", { id, share_balance: !account.share_balance }), "Compartilhamento do saldo atualizado.");
    return;
  }
  if (a === "toggle-alignment-entry") {
    void run(() => api.setAlignmentException(b.dataset.alignment!, id, b.dataset.after !== "true"), "Compra conferida na fatura.");
    return;
  }
  if (a === "archive-card") {
    const linked = api.data!.entries.some((item) => item.card_id === id) ||
      api.data!.documents.some((item) => item.card_id === id) ||
      api.data!.invoice_alignments.some((item) => item.card_id === id);
    if (linked) {
      notice = "Este cartão tem lançamentos ou documentos. Use ‘Unir duplicado’ para preservar e mover os vínculos.";
      render();
      return;
    }
    if (!confirm("Arquivar este cartão vazio? Ele poderá ser restaurado depois.")) return;
    void run(() => api.save("cards", { id, archived_at: new Date().toISOString() }), "Cartão arquivado.");
    return;
  }
  if (a === "restore-card") {
    void run(() => api.save("cards", { id, archived_at: null, merged_into_id: null }), "Cartão restaurado.");
    return;
  }
  if (a === "delete") {
    if (
      !confirm(
        "Excluir este registro? Registros vinculados podem impedir a exclusão.",
      )
    )
      return;
    void run(async () => {
      if (b.dataset.table === "documents" && !api.demo) {
        const doc = api.data!.documents.find((d) => d.id === id)!;
        const result = await api
          .client!.storage.from("fin-family-private")
          .remove([doc.path]);
        if (result.error) throw Error("Não foi possível remover o arquivo.");
      }
      await api.remove(b.dataset.table as keyof Data, id);
    }, "Registro excluído.");
    return;
  }
  if (a === "paid" || a === "confirm-entry") {
    const e = api.data!.entries.find((e) => e.id === id)!;
    if (
      !confirm(
        a === "paid"
          ? e.kind === "income" ? "Confirmar que este dinheiro já entrou?" : "Confirmar que este pagamento foi realizado?"
          : "Confirmar data, valor e categoria e incluir nos totais?",
      )
    )
      return;
    void run(async () => {
      await api.save("entries", { ...e, status: "paid", ...(a === "paid" && e.kind === "income" && e.date > today() ? { date: today() } : {}) });
      if (e.payment === "cash" && e.kind !== "income" && e.account_id) warnNegativeBalance(e.account_id);
    }, "Registro confirmado.");
    return;
  }
  if (a === "toggle-member") {
    const m = api.data!.members.find((m) => m.user_id === id)!;
    if (
      !confirm(
        m.active ? "Suspender o acesso deste usuário?" : "Reativar o acesso?",
      )
    )
      return;
    void run(
      () => api.member({ user_id: id, active: !m.active }),
      "Acesso atualizado.",
    );
    return;
  }
  if (a === "plan-month") {
    void run(
      () => api.planMonth(month),
      "Contas previstas geradas uma vez para este mês.",
    );
    return;
  }
  if (a === "generate-list") {
    void run(async () => {
      const suggestions = recommendations(api.data!.pantry, api.data!.shopping);
      for (const { p, quantity } of suggestions)
        await api.save("shopping", {
          name: p.name,
          pantry_id: p.id,
          quantity,
          unit: p.unit,
          estimate_cents: p.price_cents,
          bought: false,
        });
    }, "Lista sugerida a partir da despensa.");
    return;
  }
  if (a === "shop-item") {
    const p = api.data!.pantry.find((p) => p.id === id)!;
    if (api.data!.shopping.some((s) => s.pantry_id === id && !s.bought)) {
      notice = "Este produto já está na lista.";
      render();
      return;
    }
    void run(
      () =>
        api.save("shopping", {
          name: p.name,
          pantry_id: p.id,
          quantity: Math.max(1, p.minimum - forecast(p).stock),
          unit: p.unit,
          estimate_cents: p.price_cents,
          bought: false,
        }),
      "Produto adicionado à lista.",
    );
    return;
  }
  if (a === "open-document") {
    if (api.demo) return;
    void run(() => api.download(api.data!.documents.find((d) => d.id === id)!));
    return;
  }
  if (a === "export") {
    const blob = new Blob(
      [
        JSON.stringify(
          {
            format: "financeiro360-family",
            version: 2,
            exported_at: new Date().toISOString(),
            data: api.data,
          },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    );
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `financeiro360-${today()}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }
  if (a === "invoice-clear") { invoiceImportRows = []; invoiceImportWarnings = []; render(); return; }
  if (a === "confirm-import") {
    void run(async () => {
      await api.importEntries(importRows);
      modal = "";
      importRows = [];
    }, "Registros adicionados para revisão.");
    return;
  }
});
root.addEventListener("change", (event) => {
  const changed = event.target as HTMLInputElement;
  if (changed.id === "estilo-cor-livre") {
    mudarAparencia(comCor(aparencia, normalizarCor(changed.value)), "#estilo-cor-livre");
    return;
  }
  if (changed.name === "document_filter") filterDocuments();
  if (changed.name === "document_category" && changed.closest("#document-form")) {
    const form = changed.closest<HTMLFormElement>("#document-form")!;
    const newCategory = form.querySelector<HTMLElement>("[data-new-document-category]")!;
    const newCategoryInput = form.querySelector<HTMLInputElement>('[name="new_document_category"]')!;
    newCategory.hidden = changed.value !== "__new__";
    newCategoryInput.required = !newCategory.hidden;
    const subcategory = form.querySelector<HTMLSelectElement>('select[name="document_subcategory"]')!;
    const options = changed.value && changed.value !== "__new__" ? subcategoriesFor(changed.value) : [];
    subcategory.innerHTML = opt("", options.length ? "Sem subcategoria" : "Nenhuma subcategoria disponível") + options.map((item) => opt(item, item)).join("");
    subcategory.disabled = options.length === 0;
  }
  if (changed.closest("#entry-form")) syncEntryForm();
  if (changed.name === "payment" && changed.closest("#quick-expense-form")) syncQuickExpense();
  if (changed.closest("#batch-form")) syncBatch();
  if (changed.name === "category" && changed.closest("#quick-expense-form")) {
    const form = changed.closest<HTMLFormElement>("#quick-expense-form")!;
    const items = subcategoriesFor(changed.value);
    form.querySelector("#quick-subcategories")!.innerHTML = items.map((item) => `<option value="${esc(item)}"></option>`).join("");
    form.querySelector<HTMLElement>("[data-quick-subcategory-chips]")!.innerHTML = subcategoryChips(changed.value);
  }
  if ((event.target as HTMLInputElement).name === "kind" && (event.target as HTMLInputElement).closest("#reminder-form")) syncReminderForm();
  if (modal) return;
  const el = event.target as HTMLInputElement;
  if (el.name === "navigate") {
    page = el.value;
    notice = "";
    render();
    return;
  }
  if (el.name === "month") {
    if (/^\d{4}-(0[1-9]|1[0-2])$/.test(el.value)) {
      month = el.value;
      weekAnchor = `${month}-01`;
      calendarSelectedDate = `${month}-01`;
    }
    render();
  }
  if (["area", "owner", "status", "entry_category", "entry_subcategory"].includes(el.name)) {
    entryFiltersOpen = true;
    if (el.name === "area") area = el.value;
    if (el.name === "owner") owner = el.value;
    if (el.name === "status") status = el.value;
    if (el.name === "entry_category") { entryCategory = el.value; entrySubcategory = "all"; }
    if (el.name === "entry_subcategory") entrySubcategory = el.value;
    render();
  }
  if (el.name === "sim_account") {
    simAccount = el.value;
    render();
    return;
  }
  if (["card_id_filter", "card_owner_filter", "card_status_filter"].includes(el.name)) {
    if (el.name === "card_id_filter") cardIdFilter = el.value;
    if (el.name === "card_owner_filter") cardOwnerFilter = el.value;
    if (el.name === "card_status_filter") cardStatusFilter = el.value as typeof cardStatusFilter;
    render();
  }
});
root.addEventListener("input", (event) => {
  const el = event.target as HTMLInputElement;
  if (el.name === "document_search") filterDocuments();
  if (el.closest("#batch-form")) {
    syncBatch();
    return;
  }
  if (
    el.closest("#entry-form") &&
    ["amount", "installments", "date", "first_invoice_month"].includes(el.name)
  )
    syncEntryForm();
  if (el.name === "sim_amount") {
    const pos = el.selectionStart;
    simAmount = el.value;
    render();
    const next = root.querySelector<HTMLInputElement>('[name="sim_amount"]');
    next?.focus();
    next?.setSelectionRange(pos, pos);
    return;
  }
  if (el.name === "search") {
    const pos = el.selectionStart;
    filter = el.value;
    render();
    const next = root.querySelector<HTMLInputElement>('[name="search"]');
    next?.focus();
    if (next?.type === "search") next.setSelectionRange(pos, pos);
  }
});
const val = (f: HTMLFormElement, n: string) =>
  String(new FormData(f).get(n) || "").trim();
function readPreferenceForm(form: HTMLFormElement) {
  const data = new FormData(form);
  return {
    theme: val(form, "theme") as typeof api.preferences.theme,
    palette: val(form, "palette") as typeof api.preferences.palette,
    text_size: val(form, "text_size") as typeof api.preferences.text_size,
    comfortable: data.has("comfortable"),
    simple_mode: data.has("simple_mode"),
    hide_values: data.has("hide_values"),
    dashboard_order: Array.from(form.querySelectorAll<HTMLInputElement>('[name="widget"]'))
      .filter((item) => item.checked)
      .map((item) => item.value as DashboardWidget),
    quick_actions: data.getAll("quick_action").map((item) => String(item) as QuickAction),
  };
}
function syncReminderForm() {
  const form = root.querySelector<HTMLFormElement>("#reminder-form");
  if (!form) return;
  const kind = (form.elements.namedItem("kind") as HTMLSelectElement).value as Reminder["kind"];
  const isPostIt = kind === "post_it";
  const titleLabel = form.querySelector<HTMLElement>('[name="title"]')?.closest("label")?.querySelector("span");
  if (titleLabel) titleLabel.textContent = isPostIt ? "Título do post-it" : kind === "due_date" ? "O que vence?" : "O que lembrar?";
  const dateLabel = form.querySelector<HTMLElement>('[name="due_on"]')?.closest("label")?.querySelector("span");
  if (dateLabel) dateLabel.textContent = kind === "due_date" ? "Data de vencimento" : "Data";
  for (const [field, visible] of [["date", !isPostIt], ["recurrence", !isPostIt], ["color", isPostIt]] as const) {
    const wrap = form.querySelector<HTMLElement>(`[data-reminder-field="${field}"]`);
    if (!wrap) continue;
    wrap.hidden = !visible;
    wrap.querySelectorAll<HTMLInputElement | HTMLSelectElement>("input,select").forEach((el) => {
      el.disabled = !visible;
      if (el.name === "due_on") el.required = visible;
    });
  }
}
function syncEntryForm() {
  const form = root.querySelector<HTMLFormElement>("#entry-form");
  if (!form) return;
  const preview = root.querySelector<HTMLElement>("#installment-preview");
  const raw = (name: string) =>
    form.elements.namedItem(name) instanceof HTMLInputElement ||
    form.elements.namedItem(name) instanceof HTMLSelectElement
      ? (form.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement).value
      : "";
  const kind = raw("kind");
  const category = form.elements.namedItem("category");
  const suggestedCategory: Record<string, string> = {
    expense: "", payable: "Moradia", income: "Salário",
    transfer: "Transferência", card_payment: "Fatura", debt_payment: "Dívidas", card_refund: "",
  };
  const previousKind = form.dataset.lastKind;
  if (previousKind && previousKind !== kind && category instanceof HTMLSelectElement &&
      category.value === suggestedCategory[previousKind])
    category.value = suggestedCategory[kind] || "";
  const subcategory = form.elements.namedItem("subcategory");
  if (category instanceof HTMLSelectElement && subcategory instanceof HTMLInputElement) {
    if (form.dataset.lastCategory !== undefined && form.dataset.lastCategory !== category.value) subcategory.value = "";
    form.dataset.lastCategory = category.value;
    const list = form.querySelector<HTMLDataListElement>("#subcategories");
    if (list) list.innerHTML = subcategoriesFor(category.value).map((item) => `<option value="${esc(item)}"></option>`).join("");
    const chips = form.querySelector<HTMLElement>("[data-subcategory-chips]");
    if (chips) chips.innerHTML = subcategoryChips(category.value, subcategory.value);
  }
  const installmentSelect = form.elements.namedItem("debt_installment_number");
  if (installmentSelect instanceof HTMLSelectElement) {
    const selected = installmentSelect.dataset.selected || installmentSelect.value;
    delete installmentSelect.dataset.selected;
    const debt = api.data?.debts.find((item) => item.id === raw("debt_id"));
    installmentSelect.innerHTML = opt("", "Sem parcela vinculada", selected) +
      Array.from({ length: debt?.installment_count || 0 }, (_, index) => opt(String(index + 1), `Parcela ${index + 1}/${debt!.installment_count}`, selected)).join("");
  }
  // As faturas dependem do cartão e da data: reconstrói as opções mantendo a escolha.
  const firstSelect = form.elements.namedItem("first_invoice_month");
  if (firstSelect instanceof HTMLSelectElement) {
    const selected = firstSelect.dataset.selected ?? firstSelect.value;
    delete firstSelect.dataset.selected;
    firstSelect.innerHTML = firstInvoiceOptions(raw("card_id"), raw("date"), selected);
  }
  const paidSelect = form.elements.namedItem("invoice_month");
  if (paidSelect instanceof HTMLSelectElement) {
    const selected = paidSelect.dataset.selected ?? paidSelect.value;
    delete paidSelect.dataset.selected;
    const card = api.data?.cards.find((item) => item.id === raw("card_id"));
    // Estorno: sugere a fatura da data em que o valor voltou; pagamento: a fatura do mês aberto na tela.
    const suggested = !card ? "" : kind === "card_refund" ? purchaseCycle(card, validIsoDate(raw("date")) ? raw("date") : today()) : selectedCycle(card);
    // Ao abrir para editar, a fatura gravada é mantida mesmo que a tela esteja em outro mês.
    const sameTask = form.dataset.lastKind === undefined || (form.dataset.lastKind === kind && paidSelect.dataset.card === card?.id);
    const keep = selected && card && sameTask ? selected : suggested;
    paidSelect.dataset.card = card?.id || "";
    paidSelect.innerHTML = cycleOptions(raw("card_id"), keep || null, true);
  }
  form.dataset.lastKind = kind;
  const enabled =
    kind === "expense" && raw("payment") === "card";
  const visibility: Record<string, boolean> = {
    payment: kind === "expense",
    card: enabled || kind === "card_payment" || kind === "card_refund",
    "installment-basis": enabled,
    installments: enabled,
    "first-invoice": enabled,
    "due-date": kind === "payable" || (kind === "expense" && !enabled && raw("status") === "pending"),
    "invoice-debt": enabled,
    account: !enabled && kind !== "card_refund",
    "target-account": kind === "transfer",
    "invoice-month": kind === "card_payment" || kind === "card_refund",
    debt: kind === "debt_payment",
    "debt-installment": kind === "debt_payment" && !!api.data?.debts.find((item) => item.id === raw("debt_id"))?.installment_count,
    source: true,
    status: kind !== "payable",
  };
  form.querySelectorAll<HTMLElement>("[data-entry-field]").forEach((field) => {
    const visible = visibility[field.dataset.entryField || ""] ?? false;
    field.hidden = !visible;
    field.querySelectorAll<HTMLInputElement | HTMLSelectElement>("input, select")
      .forEach((control) => (control.disabled = !visible));
  });
  const statusSelect = form.elements.namedItem("status");
  if (statusSelect instanceof HTMLSelectElement) {
    const pendingOption = Array.from(statusSelect.options).find((item) => item.value === "pending")!;
    pendingOption.textContent = kind === "income" ? "A receber" : "A pagar";
    pendingOption.hidden = pendingOption.disabled = kind === "card_refund";
    if (kind === "card_refund" && statusSelect.value !== "pending_review") statusSelect.value = "paid";
  }
  const dateLabel = form.querySelector<HTMLElement>('[name="date"]')?.closest("label")?.querySelector("span");
  if (dateLabel) dateLabel.textContent = kind === "expense" ? "Data da compra" : kind === "income" ? "Data da receita" : kind === "card_refund" ? "Data do estorno" : kind === "payable" ? "Data do registro" : "Data da operação";
  const amountLabel = root.querySelector<HTMLElement>("#amount-label");
  if (amountLabel)
    amountLabel.textContent = enabled
      ? raw("installment_basis") === "each"
        ? "Valor de cada parcela (R$)"
        : "Valor total da compra (R$)"
      : "Valor (R$)";
  if (preview) preview.hidden = !enabled;
  if (!enabled || !preview) return;
  const entered = parseMoney(val(form, "amount"));
  const count = Number(val(form, "installments"));
  if (
    entered === null ||
    entered <= 0 ||
    !Number.isInteger(count) ||
    count < 1 ||
    count > 48
  ) {
    preview.textContent =
      "Informe o valor e o número de parcelas para ver a previsão.";
    return;
  }
  const total =
    raw("installment_basis") === "each" ? entered * count : entered;
  if (!Number.isSafeInteger(total)) {
    preview.textContent = "O valor total ultrapassa o limite permitido.";
    return;
  }
  const card = api.data?.cards.find((c) => c.id === raw("card_id"));
  const date = val(form, "date");
  if (!card) {
    preview.textContent = "Selecione o cartão para conferir as competências.";
    return;
  }
  if (!validIsoDate(date)) {
    preview.textContent = "Informe a data completa da compra para ver a previsão.";
    return;
  }
  const manualFirst = raw("first_invoice_month");
  if (manualFirst && (!/^\d{4}-(0[1-9]|1[0-2])$/.test(manualFirst) || manualFirst < date.slice(0, 7))) {
    preview.textContent = "A primeira fatura deve ser no mês da compra ou depois.";
    return;
  }
  const first = manualFirst || purchaseCycle(card, date);
  const last = addMonths(first, count - 1);
  const schedule = Array.from({ length: count }, (_, index) => ({
    number: index + 1,
    month: addMonths(first, index),
    amount: installmentAmount(total, count, index),
  }));
  preview.innerHTML = `<strong>Total da compra: ${brl(total)}</strong><span>${count > 1 ? `Primeira parcela: ${esc(invoiceTitle(card, first))} (vence ${brDate(cycleDueDate(card, first))}); última: ${esc(invoiceTitle(card, last))}.` : `Entra na ${esc(invoiceTitle(card, first))} · vence ${brDate(cycleDueDate(card, first))}.`}</span><ol>${schedule.map((item) => `<li><span>Parcela ${item.number}/${count} · vence ${brDate(cycleDueDate(card, item.month))}</span><strong>${brl(item.amount)}</strong></li>`).join("")}</ol>`;
}
const cash = (f: HTMLFormElement, n: string, allowZero = false) => {
  const cents = parseMoney(val(f, n));
  if (cents === null || (!allowZero && cents <= 0))
    throw Error("Informe um valor válido em reais.");
  return cents;
};
root.addEventListener("submit", (event) => {
  event.preventDefault();
  const f = event.target as HTMLFormElement;
  if (f.id === "recovery-email-form") {
    void run(
      () => api.sendRecoveryEmail(val(f, "email")),
      "Se o e-mail estiver cadastrado, enviaremos um link de recuperação. Confira também o spam.",
    );
    return;
  }
  if (f.id === "recovery-password-form") {
    if (val(f, "password") !== val(f, "confirm")) {
      notice = "As senhas não coincidem.";
      render();
      return;
    }
    void run(async () => {
      await api.resetRecoveredPassword(val(f, "password"));
      authScreen = "login";
      window.history.replaceState(null, "", import.meta.env.BASE_URL);
    }, "Senha atualizada. Entre com a nova senha.");
    return;
  }
  if (f.getAttribute("id") === "feedback-form") {
    const kind = (val(f, "kind") || "problem") as FeedbackKind;
    feedbackKind = kind;
    void run(async () => {
      const result = await sendFeedback(api, kind, val(f, "message"), feedbackContext());
      const list = await listFeedback(api);
      feedbackItems = list.items;
      feedbackOnline = list.online;
      modal = "feedback";
      pendingNotice = result === "sent" ? "Relato enviado. Obrigado! Você acompanha a resposta aqui mesmo." : "Relato guardado neste aparelho. Ele será enviado sozinho quando o banco estiver disponível.";
    });
    return;
  }
  if (f.getAttribute("id") === "batch-form") {
    const twins = syncBatch();
    const lines = readBatch(f).filter(batchFilled);
    if (!lines.length) {
      notice = "Preencha pelo menos uma linha.";
      render();
      return;
    }
    const invalid = lines.findIndex((line) => !line.description || !line.amount || line.amount <= 0 || !validIsoDate(line.date) || !line.category || (line.payment === "card" && !line.cardId));
    if (invalid >= 0) {
      lines[invalid].row.scrollIntoView({ block: "center" });
      lines[invalid].row.classList.add("is-invalid");
      alert(`Confira a linha ${invalid + 1}: falta data, descrição, valor, categoria ou cartão.`);
      return;
    }
    let toSave = lines;
    if (twins.length) {
      const keepAll = confirm(`${twins.length} linha(s) parecem repetidas (marcadas em laranja).\n\nOK = salvar mesmo assim\nCancelar = salvar só as que não são repetidas`);
      if (!keepAll) toSave = lines.filter((line) => !twins.some((twin) => twin.row === line.row));
    }
    void run(async () => {
      let saved = 0;
      for (const line of toSave) {
        await api.save("entries", {
          description: line.description, payee: null, amount_cents: line.amount!, date: line.date, due_date: null,
          kind: "expense", category: line.category, subcategory: null, area: "household", shared: !admin(), status: "paid",
          payment: line.payment, card_id: line.cardId, account_id: line.accountId, target_account_id: null, debt_id: null,
          debt_installment_number: null, installments: line.payment === "card" ? line.installments : 1,
          first_invoice_month: null, invoice_month: null, source_ref: null,
        });
        saved++;
      }
      modal = "";
      pendingNotice = `${saved} lançamento${saved === 1 ? "" : "s"} salvo${saved === 1 ? "" : "s"}${toSave.length < lines.length ? ` (${lines.length - toSave.length} repetido(s) ficaram de fora)` : ""}.`;
    });
    return;
  }
  if (f.getAttribute("id") === "fix-entry-form") {
    void run(async () => {
      const entry = api.data!.entries.find((item) => item.id === val(f, "id"));
      const card = entry?.card_id ? api.data!.cards.find((item) => item.id === entry.card_id) : undefined;
      if (!entry || !card) throw Error("Compra não encontrada.");
      const date = val(f, "date");
      const cycle = val(f, "cycle");
      if (!validIsoDate(date)) throw Error("Informe a data da compra.");
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(cycle)) throw Error("Escolha a fatura.");
      if (cycle < date.slice(0, 7)) throw Error("A fatura não pode ser de um mês anterior à compra. Confira a data da compra.");
      const before = entryCycle(entry, card);
      const store = cycle === purchaseCycle(card, date) ? null : cycle;
      if (date !== entry.date && store !== null && store === entry.first_invoice_month) {
        // O banco recalcula a fatura quando só a data muda; grava em dois passos para manter a escolha.
        await api.save("entries", { id: entry.id, date });
      }
      await api.save("entries", { id: entry.id, date, first_invoice_month: store });
      logCorrection({ ...entry, date }, card, before, cycle, val(f, "reason"), fixTarget ? "drag-or-review" : "dialog",
        date !== entry.date ? { old_purchase_date: entry.date } : {});
      fixTarget = "";
      modal = "";
      month = cycleDueMonth(card, cycle);
      pendingNotice = `“${entry.description}” está na ${invoiceTitle(card, cycle).replace("Fatura", "fatura")} (vence ${brDate(cycleDueDate(card, cycle))}).`;
    });
    return;
  }
  void run(async () => {
    const id = val(f, "id");
    if (f.getAttribute("id") === "invoice-source-form") {
      if (!api.allowed("entries") || !api.allowed("cards")) throw Error("Sem permissão para importar faturas.");
      const cardId = val(f, "invoice_card");
      const card = api.data!.cards.find(c => c.id === cardId && !c.archived_at && own(c));
      if (!card) throw Error("Selecione um cartão ativo.");
      const dueMonthValue = val(f, "invoice_month");
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(dueMonthValue))
        throw Error("Informe o mês em que a fatura vence.");
      const invoiceMonthValue = cycleForDueMonth(card, dueMonthValue);
      let rawText = val(f, "invoice_text");
      const file = f.querySelector<HTMLInputElement>('[name="invoice_file"]')?.files?.[0];
      if (file) {
        if (!/\.(csv|txt|tsv)$/i.test(file.name))
          throw Error("Nesta versão, envie CSV/TXT. Para PDF selecione e copie o texto dos lançamentos.");
        if (file.size > 1000000) throw Error("Arquivo acima de 1 MB. Divida por fatura.");
        const bytes = await file.arrayBuffer();
        const decoded = new TextDecoder("utf-8").decode(bytes);
        rawText = decoded.includes("\uFFFD") ? new TextDecoder("windows-1252").decode(bytes) : decoded;
      }
      if (!rawText.trim()) throw Error("Anexe CSV/TXT ou cole as compras da fatura.");
      const parsed = parseStatement(rawText, invoiceMonthValue);
      if (!parsed.rows.length) throw Error(parsed.warnings.join(" "));
      if (parsed.rows.length > 250) throw Error("Confira no máximo 250 compras por importação.");
      const existing = new Set(invoiceInstallments(api.data!.entries, card, invoiceMonthValue)
        .map(line => statementFingerprint({date: line.entry.date, description: line.entry.description, amount_cents: line.amount_cents})));
      for (const entry of api.data!.entries.filter(e => e.card_id === card.id && e.payment === "card" &&
        e.kind === "expense" && e.status === "pending_review" &&
        (e.first_invoice_month || invoiceMonth(e.date, card.closing_day)) === invoiceMonthValue)) {
        existing.add(statementFingerprint(entry));
      }
      const seen = new Set<string>();
      invoiceImportRows = parsed.rows.map(row => {
        const key = statementFingerprint(row);
        const duplicate = existing.has(key) || seen.has(key);
        seen.add(key);
        return { ...row, duplicate };
      });
      invoiceImportCardId = card.id;
      invoiceImportMonth = invoiceMonthValue;
      invoiceImportWarnings = parsed.warnings;
      return;
    }
    if (f.getAttribute("id") === "invoice-confirm-form") {
      if (!api.allowed("entries") || !api.allowed("cards")) throw Error("Sem permissão para importar faturas.");
      const card = api.data!.cards.find(c => c.id === invoiceImportCardId && !c.archived_at && own(c));
      if (!card) throw Error("Cartão não está mais disponível; leia a fatura novamente.");
      const areaValue = val(f, "invoice_area");
      if (!["household","personal","business"].includes(areaValue)) throw Error("Área financeira inválida.");
      const selected: Partial<Entry>[] = [];
      const selectedFingerprints = new Set<string>();
      for (let index = 0; index < invoiceImportRows.length; index++) {
        if (!new FormData(f).has("include_" + index)) continue;
        const row = invoiceImportRows[index];
        const date = val(f, "date_" + index);
        const description = val(f, "description_" + index);
        const amount_cents = parseMoney(val(f, "amount_" + index));
        const category = val(f, "category_" + index);
        if (!validIsoDate(date) || date.slice(0, 7) > invoiceImportMonth || !description ||
            description.length > 160 || !amount_cents || !category)
          throw Error("Corrija data, descrição, categoria e valor das compras selecionadas.");
        const fingerprint = statementFingerprint({ date, description, amount_cents });
        const identifier = card.id + "|" + invoiceImportMonth + "|" + fingerprint + "|" + index;
        let hash = 2166136261;
        for (let j = 0; j < identifier.length; j++)
          hash = Math.imul(hash ^ identifier.charCodeAt(j), 16777619);
        const source_ref = "invoice-import:" + card.id + ":" + invoiceImportMonth + ":" + (hash >>> 0).toString(36);
        if (api.data!.entries.some(entry => entry.source_ref === source_ref))
          throw Error("Uma compra selecionada já foi importada. Atualize e revise as duplicatas.");
        if (selectedFingerprints.has(fingerprint) && !row.duplicate)
          throw Error("Há duas compras idênticas selecionadas. Confira antes de continuar.");
        selectedFingerprints.add(fingerprint);
        selected.push({
          description, payee: description, date, amount_cents, category,
          area: areaValue, shared: api.me.role === "member" && areaValue !== "personal",
          status: "paid", payment: "card", kind: "expense", card_id: card.id,
          account_id: null, target_account_id: null, debt_id: null, due_date: null,
          installments: 1, first_invoice_month: invoiceImportMonth,
          invoice_month: null, source_ref,
        });
      }
      if (!selected.length) throw Error("Selecione pelo menos uma compra para importar.");
      await api.importEntries(selected);
      month = invoiceImportMonth;
      cardIdFilter = card.id;
      page = "cards";
      invoiceImportRows = [];
      invoiceImportWarnings = [];
      return;
    }
    if (f.getAttribute("id") === "login-form") {
      await api.login(val(f, "email"), val(f, "password"));
      return;
    }
    if (f.getAttribute("id") === "preferences-form") {
      await api.savePreferences(readPreferenceForm(f));
      return;
    }
    if (f.getAttribute("id") === "password-form") {
      if (val(f, "password") !== val(f, "confirm"))
        throw Error("As novas senhas precisam ser iguais.");
      await api.password(val(f, "current"), val(f, "password"));
      return;
    }
    if (f.getAttribute("id") === "permissions-form") {
      await api.member({
        user_id: f.dataset.id!,
        permissions: Object.fromEntries(
          Object.keys(permissions).map((k) => [k, new FormData(f).has(k)]),
        ) as Member["permissions"],
      });
      return;
    }
    if (f.getAttribute("id") === "budget-form") {
      await api.setBudget(cash(f, "budget", true), val(f, "name"));
      return;
    }
    if (f.getAttribute("id") === "purchase-form") {
      const ids = new FormData(f).getAll("items").map(String);
      if (!ids.length) throw Error("Selecione os produtos comprados.");
      await api.purchase(
        ids,
        cash(f, "total"),
        val(f, "date"),
        val(f, "account_id") || null,
      );
      return;
    }
    if (f.getAttribute("id") === "member-form") {
      await api.member({
        email: val(f, "email"),
        password: val(f, "password"),
        name: val(f, "name"),
      });
      modal = "";
      return;
    }
    if (f.getAttribute("id") === "document-form") {
      const file = new FormData(f).get("file") as File;
      let category = val(f, "document_category");
      if (category === "__new__") {
        category = val(f, "new_document_category").trim();
        if (!category || category.length > 80 || categoryIsHidden(category)) throw Error("Escolha um nome válido para a categoria.");
        const existing = sortCategoriesByUse([...commonCategories, ...api.data!.category_presets.map((item) => item.category), ...api.data!.entries.map((item) => item.category)])
          .find((item) => item.toLocaleLowerCase() === category.toLocaleLowerCase());
        if (existing) category = existing;
        else await api.save("category_presets", { category, subcategory: null });
      }
      await api.upload(file, {
        entry_id: null,
        card_id: val(f, "card_id") || null,
        category,
        subcategory: val(f, "document_subcategory") || null,
      });
      modal = "";
      return;
    }
    if (f.getAttribute("id") === "import-form") {
      const file = new FormData(f).get("file") as File;
      if (file.size > 10485760) throw Error("Importe arquivos de até 10 MB.");
      const text = await file.text();
      let rows: Partial<Entry>[] = [];
      if (file.name.endsWith(".json")) {
        const data = JSON.parse(text);
        if (data.version === 1) {
          rows = parseBackup(data).entries.map((e) => ({
            description: e.description,
            amount_cents: e.amountCents,
            date: e.date,
            kind: e.kind,
            category: e.category,
            area: e.scope === "family" ? "household" : "personal",
          }));
        } else if (
          data.format === "financeiro360-family" &&
          data.version === 2 &&
          Array.isArray(data.data?.entries)
        ) {
          rows = data.data.entries.map((e: Entry) => ({
            description: e.description,
            amount_cents: e.amount_cents,
            date: e.date,
            kind: e.kind,
            category: e.category,
            area: e.area,
          }));
        } else throw Error("Backup não reconhecido.");
      } else {
        const lines = text
          .replace(/^\uFEFF/, "")
          .trim()
          .split(/\r?\n/);
        rows = lines
          .slice(1)
          .filter(Boolean)
          .map((line) => {
            const [description, amount, date, category, scope] = line
              .split(";")
              .map((x) => x.trim());
            const cents = parseMoney(amount);
            if (!cents || !validIsoDate(date))
              throw Error(
                "CSV contém data ou valor inválido. Use descrição;valor;data;categoria;área.",
              );
            return {
              description,
              amount_cents: cents,
              date,
              kind: "expense",
              category: category || "Outros",
              area:
                scope === "personal" || scope === "business"
                  ? scope
                  : "household",
            };
          });
      }
      if (rows.length > 500)
        throw Error("Importe até 500 registros de cada vez.");
      const seen = new Set(
        api.data!.entries.map(
          (e) => `${e.date}|${e.description}|${e.amount_cents}`,
        ),
      );
      for (const e of rows) {
        if (
          !e.description ||
          e.description.length > 160 ||
          !["income", "expense"].includes(e.kind!) ||
          !e.amount_cents ||
          !validIsoDate(e.date!)
        )
          throw Error(
            "Confira os campos do relatório. Este importador aceita receitas e despesas; concilie transferências e pagamentos nos módulos próprios.",
          );
        const key = `${e.date}|${e.description}|${e.amount_cents}`;
        if (seen.has(key))
          throw Error("Possível lançamento duplicado: " + e.description);
        seen.add(key);
      }
      importRows = rows.map((e) => ({
        ...e,
        payment: "cash",
        status: "pending_review",
        account_id: null,
        card_id: null,
        target_account_id: null,
        debt_id: null,
        installments: 1,
        due_date: null,
        invoice_month: null,
        source_ref: file.name.slice(0, 160),
      }));
      modal = "import-preview";
      return;
    }
    if (f.getAttribute("id") === "link-expense-account-form") {
      const entry = api.data!.entries.find((e) => e.id === editId);
      if (!entry || !own(entry) || !api.allowed("entries") || !expenseNeedsBankLink(entry))
        throw Error("Este lançamento não está disponível para vincular.");
      const account = quickBankAccounts(entry.owner_id).find((a) => a.id === val(f, "account_id"));
      if (!account) throw Error("Escolha uma conta do titular do gasto.");
      await api.save("entries", { id: entry.id, account_id: account.id });
      pendingNotice = account.balance_date && entry.date <= account.balance_date
        ? "Conta vinculada. O gasto já está coberto pela data do saldo-base e não foi descontado de novo."
        : "Conta vinculada sem duplicar o gasto.";
    } else if (f.getAttribute("id") === "quick-expense-form") {
      const method = val(f, "payment");
      if (!["pix", "debit", "cash", "card"].includes(method))
        throw Error("Selecione a forma de pagamento.");
      const payment: Entry["payment"] = method === "card" ? "card" : "cash";
      const bank = method === "pix" || method === "debit";
      const account = bank ? quickBankAccounts(api.userId).find((a) => a.id === val(f, "account_id")) : undefined;
      if (bank && !account) throw Error("Escolha a conta de origem para salvar o Pix ou débito.");
      const cardId = payment === "card" ? val(f, "card_id") : "";
      if (payment === "card" && (!cardId || !api.data!.cards.some((card) => card.id === cardId && own(card) && !card.archived_at)))
        throw Error("Escolha um cartão válido para esta compra.");
      const twin = similarEntries(api.data!.entries, { id: "", kind: "expense", payment, amount_cents: parseMoney(val(f, "amount")) ?? 0,
        date: val(f, "date"), card_id: cardId || null })[0];
      if (twin && !confirm(`Já existe “${twin.description}” de ${formatBrl(twin.amount_cents)} em ${brDate(twin.date)}.\n\nSalvar outro mesmo assim?`))
        throw Error("Nada foi salvo. Para corrigir um lançamento existente, use “Editar” nele.");
      const quickCard = api.data!.cards.find((card) => card.id === cardId);
      if (quickCard) {
        const cycle = purchaseCycle(quickCard, val(f, "date"));
        pendingNotice = `Gasto salvo na ${invoiceTitle(quickCard, cycle).replace("Fatura", "fatura")} do ${quickCard.name} (vence ${brDate(cycleDueDate(quickCard, cycle))}).`;
      }
      await api.save("entries", {
        description: val(f, "description"), payee: null, amount_cents: cash(f, "amount"),
        date: val(f, "date"), due_date: null, kind: "expense", category: val(f, "category"),
        subcategory: val(f, "subcategory") || null, area: val(f, "area"), shared: val(f, "area") !== "personal", status: "paid",
        payment, card_id: cardId || null, account_id: account?.id || null, target_account_id: null, debt_id: null,
        debt_installment_number: null, installments: 1, first_invoice_month: null,
        invoice_month: null, source_ref: method === "cash" ? QUICK_CASH : null,
      });
      if (account?.balance_date && val(f, "date") <= account.balance_date)
        pendingNotice = "Gasto salvo na conta. A data já está coberta pelo saldo-base; o valor não foi descontado de novo.";
      if (account) warnNegativeBalance(account.id);
      month = val(f, "date").slice(0, 7);
    } else if (f.getAttribute("id") === "category-preset-form") {
      const category = val(f, "category").trim();
      const subcategory = val(f, "subcategory").trim() || null;
      if (!category || category.length > 80 || (subcategory && subcategory.length > 80))
        throw Error("Confira o nome da categoria e da subcategoria.");
      if (api.data!.category_presets.some((item) => item.id !== id && item.owner_id === api.userId &&
        item.category.trim().toLocaleLowerCase() === category.toLocaleLowerCase() &&
        (item.subcategory?.trim().toLocaleLowerCase() || "") === (subcategory?.toLocaleLowerCase() || "")))
        throw Error("Esta opção já está salva. Escolha outro nome ou edite a existente.");
      await api.save("category_presets", { ...(id ? { id } : {}), category, subcategory,
        ...(admin() ? { shared: f.querySelector<HTMLInputElement>('[name="shared"]')?.checked || false } : {}) });
    } else if (f.getAttribute("id") === "alignment-form") {
      await api.alignInvoice(editId, val(f, "invoice_month"), val(f, "cutoff_on"), cash(f, "total", true), val(f, "note"));
      const alignedCard = api.data!.cards.find((item) => item.id === editId);
      month = alignedCard ? cycleDueMonth(alignedCard, val(f, "invoice_month")) : val(f, "invoice_month");
    } else if (f.getAttribute("id") === "merge-card-form") {
      if (!val(f, "target")) throw Error("Escolha o cartão que permanecerá.");
      await api.mergeCards(editId, val(f, "target"));
    } else if (f.getAttribute("id") === "entry-form") {
      const task = val(f, "kind"),
        kind = (task === "payable" ? "expense" : task) as Entry["kind"],
        payment: Entry["payment"] =
          task === "card_refund" || (task === "expense" && val(f, "payment") === "card")
            ? "card"
            : "cash";
      const existing = id ? api.data!.entries.find((e) => e.id === id) : null;
      const invoiceDebt = kind === "expense" && payment === "card" && !!f.querySelector<HTMLInputElement>('[name="invoice_debt"]')?.checked;
      if (!id && (kind === "card_payment" || kind === "debt_payment") && !val(f, "account_id") &&
          api.data!.accounts.some((a) => a.owner_id === api.userId && own(a)))
        throw Error("Escolha de qual conta saiu o pagamento. Sem isso, o saldo da conta não diminui.");
      if (!id && kind !== "card_payment") {
        // mesmo cálculo do salvamento: quando o valor digitado é o de cada parcela, o total é valor × parcelas
        const typed = parseMoney(val(f, "amount")) ?? 0;
        const checkTotal = kind === "expense" && payment === "card" && val(f, "installment_basis") === "each" ? typed * (Number(val(f, "installments")) || 1) : typed;
        const twin = similarEntries(api.data!.entries, { id: "", kind, payment, amount_cents: checkTotal,
          date: val(f, "date"), card_id: payment === "card" ? val(f, "card_id") || null : null })[0];
        if (twin && !confirm(`Já existe “${twin.description}” de ${formatBrl(twin.amount_cents)} em ${brDate(twin.date)}${twin.card_id ? " neste cartão" : ""}.\n\nSe você queria corrigir esse lançamento, toque em Cancelar e use “Editar” nele.\nSalvar outro mesmo assim?`))
          throw Error("Nada foi salvo. Para corrigir um lançamento existente, use “Editar” nele.");
      }
      await api.save("entries", {
        ...(existing || {}),
        ...(id ? { id } : {}),
        description: val(f, "description"),
        payee: val(f, "payee") || null,
        amount_cents: (() => {
          const amount = cash(f, "amount");
          const count = kind === "expense" && payment === "card" ? Number(val(f, "installments")) : 1;
          const total =
            kind === "expense" && payment === "card" && val(f, "installment_basis") === "each"
              ? amount * count
              : amount;
          if (!Number.isSafeInteger(total))
            throw Error("O valor total ultrapassa o limite permitido.");
          return total;
        })(),
        date: val(f, "date"),
        due_date: val(f, "due_date") || null,
        kind,
        category: val(f, "category"),
        subcategory: val(f, "subcategory") || null,
        area: val(f, "area"),
        shared: admin() ? (existing?.shared ?? false) : val(f, "area") !== "personal" ? true : (existing?.area === "personal" ? existing.shared : false),
        status: task === "payable" ? "pending" : val(f, "status"),
        payment,
        card_id:
          payment === "card" || kind === "card_payment"
            ? val(f, "card_id") || null
            : null,
        account_id: payment === "cash" ? val(f, "account_id") || null : null,
        target_account_id:
          kind === "transfer" ? val(f, "target_account_id") || null : null,
        debt_id: kind === "debt_payment" ? val(f, "debt_id") || null : null,
        debt_installment_number: kind === "debt_payment" && val(f, "debt_installment_number")
          ? Number(val(f, "debt_installment_number")) : null,
        installments: kind === "expense" && payment === "card" ? Number(val(f, "installments")) : 1,
        first_invoice_month: kind === "expense" && payment === "card" ? val(f, "first_invoice_month") || null : null,
        invoice_month:
          kind === "card_payment" || kind === "card_refund" ? val(f, "invoice_month") || null : null,
        ...(invoiceDebt || existing?.invoice_debt ? { invoice_debt: invoiceDebt } : {}),
        source_ref: val(f, "source_ref") || null,
      });
      month = val(f, "date").slice(0, 7);
      const usedCard = api.data!.cards.find((item) => item.id === val(f, "card_id"));
      if (usedCard && kind === "card_refund") {
        const cycle = val(f, "invoice_month");
        pendingNotice = `Estorno salvo na ${invoiceTitle(usedCard, cycle).replace("Fatura", "fatura")} do ${usedCard.name}.`;
        if (page === "cards") month = cycleDueMonth(usedCard, cycle);
      } else if (usedCard && payment === "card") {
        const cycle = val(f, "first_invoice_month") || purchaseCycle(usedCard, val(f, "date"));
        pendingNotice = `Salvo na ${invoiceTitle(usedCard, cycle).replace("Fatura", "fatura")} do ${usedCard.name} (vence ${brDate(cycleDueDate(usedCard, cycle))}).`;
        if (page === "cards") month = cycleDueMonth(usedCard, cycle);
      } else if (kind === "income" && editId === "sim") {
        simAmount = "";
        simAccount = "";
      } else if (usedCard && kind === "card_payment") {
        const cycle = val(f, "invoice_month");
        if (cycle) pendingNotice = `Pagamento registrado na ${invoiceTitle(usedCard, cycle).replace("Fatura", "fatura")} do ${usedCard.name}.`;
        if (page === "cards" && cycle) month = cycleDueMonth(usedCard, cycle);
      }
      if (payment === "cash" && kind !== "income") warnNegativeBalance(val(f, "account_id"));
    } else if (f.getAttribute("id") === "recurring-form")
      await api.save("recurring", {
        name: val(f, "name"),
        amount_cents: cash(f, "amount"),
        day: Number(val(f, "day")),
        start_month: val(f, "start_month"),
        ...(val(f, "kind") === "income" ? { kind: "income" } : {}),
        category: val(f, "category"),
        area: val(f, "area"),
      });
    else if (f.getAttribute("id") === "card-form") {
      if (!id && api.data!.cards.some((item) => !item.archived_at && item.owner_id === api.userId &&
        item.name.trim().toLocaleLowerCase() === val(f, "name").trim().toLocaleLowerCase() &&
        item.closing_day === Number(val(f, "closing_day")) && item.due_day === Number(val(f, "due_day"))))
        throw Error("Este cartão já parece cadastrado. Abra o cartão existente antes de criar outro.");
      await api.save("cards", {
        ...(id ? { id } : {}),
        name: val(f, "name"),
        limit_cents: val(f, "limit") ? cash(f, "limit", true) : null,
        closing_day: Number(val(f, "closing_day")),
        due_day: Number(val(f, "due_day")),
      });
    }
    else if (f.getAttribute("id") === "account-form") {
      const raw = val(f, "opening");
      const negative = raw.startsWith("-");
      const cents = raw ? parseMoney(negative ? raw.slice(1) : raw) : null;
      if (raw && cents === null) throw Error("Saldo inicial inválido.");
      await api.save("accounts", {
        ...(id ? { id } : {}),
        name: val(f, "name"),
        area: val(f, "area"),
        opening_cents: cents === null ? null : negative ? -cents : cents,
        balance_date: raw ? val(f, "date") : null,
      });
    } else if (f.getAttribute("id") === "debt-form") {
      const count = val(f, "installment_count") ? Number(val(f, "installment_count")) : null;
      const installment = val(f, "installment") ? cash(f, "installment", true) : null;
      const firstDue = val(f, "first_due_date") || null;
      if ([count, installment, firstDue].filter((item) => item !== null).length !== 0 &&
        [count, installment, firstDue].filter((item) => item !== null).length !== 3)
        throw Error("Para planejar parcelas, informe quantidade, valor e primeiro vencimento.");
      await api.save("debts", {
        ...(id ? { id } : {}),
        name: val(f, "name"),
        creditor: val(f, "creditor"),
        balance_cents: val(f, "balance") ? cash(f, "balance", true) : null,
        due_date: val(f, "due_date") || null,
        area: val(f, "area"),
        installment_count: count,
        installment_cents: installment,
        first_due_date: firstDue,
      });
    }
    else if (f.getAttribute("id") === "pantry-form")
      await api.save("pantry", {
        ...(id ? { id } : {}),
        name: val(f, "name"),
        quantity: Number(val(f, "quantity")),
        unit: val(f, "unit"),
        minimum: Number(val(f, "minimum")),
        daily_use: Number(val(f, "daily_use")),
        price_cents: val(f, "price") ? cash(f, "price", true) : 0,
        expires_on: val(f, "expires_on") || null,
        updated_at: new Date().toISOString(),
      });
    else if (f.getAttribute("id") === "reminder-form") {
      const kind = val(f, "kind") as Reminder["kind"];
      const dueOn = kind === "post_it" ? null : val(f, "due_on");
      await api.save("reminders", { ...(id ? { id } : {}), kind, title: val(f, "title"), note: val(f, "note"), color: val(f, "color") || "yellow", due_on: dueOn, recurrence: kind === "post_it" ? "once" : val(f, "recurrence"), completed: false });
      if (page === "calendar" && dueOn) {
        calendarSelectedDate = dueOn;
        month = dueOn.slice(0, 7);
      }
      newReminderKind = "reminder";
    }
    else if (f.getAttribute("id") === "shopping-form")
      await api.save("shopping", {
        name: val(f, "name"),
        pantry_id: null,
        quantity: Number(val(f, "quantity")),
        unit: val(f, "unit"),
        estimate_cents: val(f, "price") ? cash(f, "price", true) : 0,
        bought: false,
      });
    else if (f.getAttribute("id") === "goal-form")
      await api.save("goals", {
        ...(id ? { id } : {}),
        name: val(f, "name"),
        target_cents: cash(f, "target"),
        saved_cents: cash(f, "saved", true),
        due_date: val(f, "due_date") || null,
      });
    modal = "";
  }, "Alteração salva.");
});
render();
void run(async () => {
  await api.restore();
  if (api.data && !api.demo) void flushFeedbackQueue(api).catch(() => undefined);
});

if ("serviceWorker" in navigator && import.meta.env.PROD)
  void navigator.serviceWorker
    .register(`${import.meta.env.BASE_URL}sw.js`)
    .catch(() => {});
// ---------------------------------------------------------------------------
// Atualização em segundo plano. Nunca trava botões e só redesenha quando os
// dados mudaram. Se a pessoa está digitando ou salvando, a resposta é descartada
// e a próxima rodada busca de novo. Detalhes em docs/ATUALIZACAO-SILENCIOSA.md.
// ---------------------------------------------------------------------------
const REFRESH_EVERY = 120000;
let refreshing = false, lastRefreshTry = Date.now();
const canRefresh = () => !!api.data && !api.demo && !busy && !modal && !document.hidden && !isTyping(root);
async function refreshQuietly() {
  if (refreshing || !canRefresh()) return;
  refreshing = true;
  lastRefreshTry = Date.now();
  try {
    const result = await api.refresh(canRefresh);
    if (result === "expired") {
      if (busy || modal) return;
      await api.logout();
      notice = "Sua sessão ou seu acesso expirou. Entre novamente.";
      render();
    } else if (result === "changed" || result === "same") {
      lastUpdatedAt = new Date();
      const clearNotice = !!outdatedNotice && notice === outdatedNotice;
      if (clearNotice) notice = "";
      outdatedNotice = "";
      if (result === "changed" || clearNotice) keepView(root, render);
    }
  } finally {
    refreshing = false;
  }
}
setInterval(() => void refreshQuietly(), REFRESH_EVERY);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && Date.now() - lastRefreshTry > 30000) void refreshQuietly();
});
window.addEventListener("online", () => void refreshQuietly());

// Arrastar uma compra para outro mês da faixa de faturas (computador).
root.addEventListener("dragstart", (event) => {
  const row = (event.target as HTMLElement).closest<HTMLElement>("[data-drag-entry]");
  if (!row || !event.dataTransfer) return;
  event.dataTransfer.setData("text/plain", row.dataset.dragEntry || "");
  event.dataTransfer.effectAllowed = "move";
  document.body.classList.add("dragging-entry");
});
root.addEventListener("dragover", (event) => {
  const chip = (event.target as HTMLElement).closest<HTMLElement>(".invoice-chip");
  if (!chip) return;
  event.preventDefault();
  root.querySelectorAll(".invoice-chip.is-drop").forEach((item) => item !== chip && item.classList.remove("is-drop"));
  chip.classList.add("is-drop");
});
root.addEventListener("drop", (event) => {
  const chip = (event.target as HTMLElement).closest<HTMLElement>(".invoice-chip");
  document.body.classList.remove("dragging-entry");
  if (!chip || !event.dataTransfer) return;
  event.preventDefault();
  const entry = api.data?.entries.find((item) => item.id === event.dataTransfer!.getData("text/plain"));
  if (!entry) return;
  if (entry.card_id !== chip.dataset.card) {
    notice = "Solte a compra num mês do mesmo cartão. Para trocar de cartão, use “Editar”.";
    render();
    return;
  }
  fixTarget = chip.dataset.cycle || "";
  modal = "fix-entry";
  editId = entry.id;
  render();
});
root.addEventListener("dragend", () => {
  document.body.classList.remove("dragging-entry");
  root.querySelectorAll(".invoice-chip.is-drop").forEach((item) => item.classList.remove("is-drop"));
});
// Relatos que ficaram guardados no aparelho são enviados quando há conexão.
setInterval(() => {
  if (api.data && !api.demo) void flushFeedbackQueue(api).catch(() => undefined);
}, 120000);
window.addEventListener("online", () => { if (api.data && !api.demo) void flushFeedbackQueue(api).catch(() => undefined); });

root.addEventListener(
  "cancel",
  (event) => {
    if ((event.target as Element).tagName === "DIALOG") {
      event.preventDefault();
      modal = "";
      render();
    }
  },
  true,
);
