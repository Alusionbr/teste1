import { createSupabaseClient } from "../cloud-vault.ts";
import {
  type Data,
  type Member,
  type Document,
  type Permission,
  type Entry,
  type EntryHistory,
  balance,
  validateEntry,
  normalizeCardStatus,
  recurringLaunched,
  entryVisibleTo,
} from "./model.ts";
import { demoData, ADMIN, MEMBER } from "./demo.ts";
import { defaultPreferences, normalizePreferences, type Preferences } from "./preferences.ts";
import { invoiceMonth } from "../logic.ts";
/** Falha de transporte (sem internet, servidor fora do ar), diferente de uma recusa do banco. */
export function isNetworkError(error: { name?: string; message?: string; status?: number; code?: string }) {
  if (error.name === "AuthRetryableFetchError") return true;
  if (typeof error.status === "number" && (error.status >= 500 || error.status === 429)) return true;
  return !error.code && /failed to fetch|fetch failed|networkerror|load failed|network request failed/i.test(error.message || "");
}
const FIELD_NAMES: Partial<Record<keyof Entry, string>> = {
  description: "descrição", payee: "estabelecimento", amount_cents: "valor", date: "data", due_date: "vencimento",
  kind: "tipo", category: "categoria", subcategory: "subcategoria", area: "área", status: "situação", payment: "forma de pagamento",
  card_id: "cartão", account_id: "conta", target_account_id: "conta de destino", debt_id: "dívida",
  debt_installment_number: "parcela da dívida", installments: "parcelas", invoice_month: "fatura",
  first_invoice_month: "primeira fatura", shared: "compartilhamento", invoice_debt: "dívida antiga de fatura",
};
export interface EntryChange { field: keyof Entry; name: string; before: unknown; after: unknown }
/** O que mudou entre duas versões do mesmo lançamento, só com campos que a pessoa reconhece. */
export function entryChanges(before: Partial<Entry>, after: Partial<Entry>): EntryChange[] {
  return (Object.keys(FIELD_NAMES) as (keyof Entry)[])
    .filter((field) => (before[field] ?? null) !== (after[field] ?? null) && !(field === "invoice_debt" && !before[field] && !after[field]))
    .map((field) => ({ field, name: FIELD_NAMES[field]!, before: before[field] ?? null, after: after[field] ?? null }));
}
export function conflictMessage(before: Entry, now: Entry) {
  const names = entryChanges(before, now).map((change) => change.name);
  return `Nada foi salvo: este lançamento foi alterado por outra pessoa ou em outro aparelho enquanto você editava${names.length ? ` (${names.join(", ")})` : ""}. Feche para ver como está agora. Se salvar de novo, vale a sua versão.`;
}
export class FamilyAPI {
  client: ReturnType<typeof createSupabaseClient> | null = null;
  demo = false;
  userId = "";
  data: Data | null = null;
  private demoStore: Data | null = null;
  private demoPreferences = new Map<string, Preferences>();
  preferences: Preferences = defaultPreferences();
  preferencesRevision = 0;
  privateNotes: Array<{ id: string; text: string; done_at: string | null }> = [];
  /** A última gravação deu certo, mas a leitura seguinte falhou: a tela está atrás do banco. */
  outdated = false;
  private loadTurn = 0;
  private unsent: { content: string; id: string } | null = null;
  constructor() {
    const url = import.meta.env.VITE_SUPABASE_URL,
      key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
    if (url && key)
      this.client = createSupabaseClient(url, key, "financeiro360-family-auth");
  }
  get me() {
    return this.data?.members.find((m) => m.user_id === this.userId)!;
  }
  allowed(p: Permission) {
    return this.me?.role === "admin" || this.me?.permissions[p] === true;
  }
  async restore() {
    if (!this.client) return false;
    const { data, error } = await this.client.auth.getUser();
    if (error && isNetworkError(error))
      throw Error("Sem conexão com o banco agora. Você continua conectado neste aparelho: atualize a página quando a internet voltar.");
    if (error || !data.user) return false;
    this.userId = data.user.id;
    await this.load();
    return true;
  }
  async login(email: string, password: string) {
    if (!this.client)
      throw Error(
        "O banco familiar ainda precisa ser ativado. Você pode explorar a demonstração com dados fictícios.",
      );
    const { data, error } = await this.client.auth.signInWithPassword({
      email,
      password,
    });
    if (error)
      throw Error(
        "Não foi possível entrar. Confira suas credenciais e a disponibilidade do banco.",
      );
    this.userId = data.user.id;
    await this.load();
  }
  async sendRecoveryEmail(email: string) {
    if (!this.client) throw Error("O banco familiar não está configurado.");
    const redirectTo = new URL(import.meta.env.BASE_URL + "?redefinir=1", window.location.origin).toString();
    const { error } = await this.client.auth.resetPasswordForEmail(email, { redirectTo });
    if (error) throw Error("Não foi possível enviar a solicitação. Tente novamente mais tarde.");
  }
  async resetRecoveredPassword(password: string) {
    if (!this.client) throw Error("O banco familiar não está configurado.");
    if (password.length < 8) throw Error("Use ao menos 8 caracteres.");
    const { data, error } = await this.client.auth.getSession();
    if (error || !data.session) throw Error("O link expirou ou é inválido. Solicite outra recuperação.");
    const updated = await this.client.auth.updateUser({ password });
    if (updated.error) throw Error("Não foi possível redefinir a senha. Solicite outro link.");
    await this.client.auth.signOut();
    this.userId = "";
    this.data = null;
    this.demo = false;
  }
  startDemo() {
    this.demo = true;
    this.demoStore = demoData();
    this.userId = ADMIN;
    return this.load();
  }
  switchDemo() {
    this.userId = this.userId === ADMIN ? MEMBER : ADMIN;
    return this.load();
  }
  /** Lê tudo do banco e troca os dados da tela. */
  async load() {
    if (!this.demo) {
      const turn = ++this.loadTurn;
      const next = await this.fetchAll();
      // Uma leitura mais nova já começou: esta resposta pode estar velha.
      if (turn === this.loadTurn) this.apply(next);
      return;
    }
    {
      const d = structuredClone(this.demoStore!);
      const admin = this.userId === ADMIN;
      for (const key of [
        "accounts",
        "cards",
        "entries",
        "debts",
        "goals",
        "documents",
        "recurring",
      ] as const)
        d[key] = d[key].filter(
          (x) => admin || x.owner_id === this.userId || x.shared,
        ) as never;
      d.category_presets = d.category_presets.filter((item) => item.owner_id === this.userId || item.shared);
      d.entries = d.entries.filter((entry) => entryVisibleTo(
        entry,
        this.userId,
        admin ? "admin" : "member",
        d.members,
      ));
      d.invoice_alignments = d.invoice_alignments.filter((item) => admin || item.owner_id === this.userId);
      d.invoice_alignment_exceptions = d.invoice_alignment_exceptions.filter((item) => admin || item.owner_id === this.userId);
      d.account_balance_checks = d.account_balance_checks.filter((item) => admin || item.owner_id === this.userId);
      if (!admin) d.audit = [];
      if (!admin) d.accounts = d.accounts.map((account) => ({
        ...account,
        current_balance_cents: account.owner_id === this.userId || account.share_balance
          ? balance(this.demoStore!, account) : null,
        opening_cents: account.owner_id === this.userId ? account.opening_cents : null,
        balance_date: account.owner_id === this.userId ? account.balance_date : null,
      }));
      this.data = d;
      this.preferences = this.demoPreferences.get(this.userId) || defaultPreferences();
      this.preferencesRevision = 0;
      this.privateNotes = [];
    }
  }
  /**
   * Depois de gravar. Se só a leitura falhar, a gravação continua valendo: nunca
   * vira erro de salvamento, para ninguém salvar de novo e duplicar.
   */
  private async reload() {
    if (this.demo) return this.load();
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Internet ruim não pode prender a tela: depois de 4 s segue, e a atualização vem em segundo plano.
    const limit = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(Error("Leitura demorada")), 4000); });
    try {
      await Promise.race([this.load(), limit]);
    } catch {
      this.loadTurn++;
      this.outdated = true;
    } finally {
      clearTimeout(timer);
    }
  }
  /**
   * Atualização em segundo plano. `accept` é consultado depois da resposta: se a
   * pessoa começou a digitar ou salvar nesse meio-tempo, o resultado é descartado.
   */
  async refresh(accept: () => boolean): Promise<"changed" | "same" | "skipped" | "offline" | "expired"> {
    if (this.demo || !this.client || !this.data) return "skipped";
    const turn = ++this.loadTurn;
    try {
      const next = await this.fetchAll();
      if (turn !== this.loadTurn || !accept()) return "skipped";
      const before = JSON.stringify([this.data, this.preferences, this.privateNotes]);
      this.apply(next);
      return before === JSON.stringify([this.data, this.preferences, this.privateNotes]) ? "same" : "changed";
    } catch {
      return (await this.accessLost()) ? "expired" : "offline";
    }
  }
  /** Só confirma a perda de acesso com resposta clara do servidor; falha de rede não conta. */
  private async accessLost() {
    const { data, error } = await this.client!.auth.getUser();
    if (error) return !isNetworkError(error);
    const member = await this.client!.from("fin_members").select("user_id")
      .eq("user_id", data.user.id).eq("active", true).limit(1).maybeSingle();
    return !member.error && !member.data;
  }
  private apply(next: Awaited<ReturnType<FamilyAPI["fetchAll"]>>) {
    this.preferences = next.preferences;
    this.preferencesRevision = next.preferencesRevision;
    this.privateNotes = next.privateNotes;
    this.data = next.data;
    this.outdated = false;
  }
  private async fetchAll() {
    if (!this.client) throw Error("Banco indisponível.");
    const mem = await this.client
      .from("fin_members")
      .select("*")
      .eq("user_id", this.userId)
      .eq("active", true)
      .limit(1)
      .maybeSingle();
    if (mem.error)
      throw Error("A estrutura familiar ainda não foi ativada neste banco.");
    if (!mem.data)
      throw Error(
        "Sua conta ainda não tem acesso à família. Peça ao administrador para cadastrar seu usuário.",
      );
    const hid = mem.data.home_id;
    const tables = [
      "fin_homes",
      "fin_members",
      "fin_accounts",
      "fin_cards",
      "fin_entries",
      "fin_debts",
      "fin_goals",
      "fin_pantry",
      "fin_shopping",
      "fin_documents",
      "fin_audit",
      "fin_recurring",
      "fin_reminders",
      "fin_invoice_alignments",
      "fin_invoice_alignment_exceptions",
      "fin_account_balance_checks",
      "fin_category_presets",
    ];
    const results = await Promise.all(
      tables.map(async (t) => {
        if (t === "fin_homes")
          return this.client!.from(t).select("*").eq("id", hid);
        if (t === "fin_accounts") {
          const accounts = await this.client!.rpc("fin_account_overview", { p_home: hid });
          return accounts;
        }
        if (t === "fin_audit")
          return this.client!.from(t)
            .select("*")
            .eq("home_id", hid)
            .order("created_at", { ascending: false })
            .order("id")
            .limit(100);
        const rows: Record<string, unknown>[] = [];
        for (let offset = 0; ; offset += 500) {
          const r = await this.client!.from(t)
            .select("*")
            .eq("home_id", hid)
            .order(t === "fin_members" ? "user_id" : "id")
            .range(offset, offset + 499);
          if (r.error) return r;
          rows.push(...r.data);
          if (r.data.length < 500) break;
        }
        return { data: rows, error: null };
      }),
    );
    if (results.some((r) => r.error))
      throw Error("Não foi possível carregar todos os dados. Tente atualizar.");
    const preference = await this.client.from("fin_preferences")
      .select("*")
      .eq("user_id", this.userId)
      .maybeSingle();
    if (preference.error)
      throw Error("Não foi possível carregar sua aparência pessoal. Tente atualizar.");
    let privateNotes: FamilyAPI["privateNotes"] = [];
    // fin_inbox is private per owner via RLS; never load or display it for other members.
    if (mem.data.role === "admin") {
      const notes = await this.client.from("fin_inbox")
        .select("id,text,done_at")
        .eq("owner_id", this.userId)
        .is("done_at", null)
        .order("created_at", { ascending: false })
        .limit(20);
      // An optional private note must never block access to the financial app.
      privateNotes = notes.error ? [] : (notes.data || []);
    }
    const data = {
      home: results[0].data![0],
      members: results[1].data!,
      accounts: results[2].data!,
      cards: results[3].data!,
      entries: results[4].data!,
      debts: results[5].data!,
      goals: results[6].data!,
      pantry: results[7].data!,
      shopping: results[8].data!,
      documents: results[9].data!,
      audit: results[10].data!,
      recurring: results[11].data!,
      reminders: results[12].data!,
      invoice_alignments: results[13].data!,
      invoice_alignment_exceptions: results[14].data!,
      account_balance_checks: results[15].data!,
      category_presets: results[16].data!,
    } as Data;
    return {
      data,
      privateNotes,
      preferences: normalizePreferences(preference.data || {}),
      preferencesRevision: (preference.data?.revision as number) || 0,
    };
  }
  async savePreferences(next: Partial<Preferences>) {
    const settings = normalizePreferences({ ...this.preferences, ...next });
    if (this.demo) {
      this.demoPreferences.set(this.userId, settings);
      this.preferences = settings;
      return;
    }
    if (!this.client || !this.userId) throw Error("Entre na sua conta para salvar a aparência.");
    const result = this.preferencesRevision
      ? await this.client.from("fin_preferences")
          .update(settings)
          .eq("user_id", this.userId)
          .eq("revision", this.preferencesRevision)
          .select("revision")
          .maybeSingle()
      : await this.client.from("fin_preferences")
          .insert({ user_id: this.userId, ...settings })
          .select("revision")
          .single();
    if (result.error || !result.data)
      throw Error(result.error?.code === "23505"
        ? "A aparência foi alterada em outro dispositivo. Atualize antes de salvar novamente."
        : result.error?.message || "A aparência mudou em outro dispositivo. Atualize antes de salvar novamente.");
    this.preferences = settings;
    this.preferencesRevision = result.data.revision;
  }
  async alignInvoice(cardId: string, invoiceMonth: string, cutoffOn: string, totalCents: number, note: string) {
    const card = this.data!.cards.find((item) => item.id === cardId);
    if (!card || card.archived_at || !/^\d{4}-(0[1-9]|1[0-2])$/.test(invoiceMonth) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(cutoffOn) || !Number.isSafeInteger(totalCents) || totalCents < 0)
      throw Error("Confira o cartão, a fatura, a data e o total.");
    if (this.demo) {
      this.demoStore!.invoice_alignments.forEach((item) => {
        if (item.card_id === cardId && item.invoice_month === invoiceMonth) item.active = false;
      });
      this.demoStore!.invoice_alignments.push({ id: crypto.randomUUID(), home_id: card.home_id,
        owner_id: card.owner_id, card_id: cardId, invoice_month: invoiceMonth, cutoff_on: cutoffOn,
        total_cents: totalCents, note, active: true, created_at: new Date().toISOString() });
    } else {
      const { error } = await this.client!.rpc("fin_align_invoice", { p_card: cardId, p_month: invoiceMonth,
        p_cutoff: cutoffOn, p_total: totalCents, p_note: note });
      if (error) throw Error(error.message);
    }
    await this.reload();
  }
  async setAlignmentException(alignmentId: string, entryId: string, countAfter: boolean) {
    const alignment = this.data!.invoice_alignments.find((item) => item.id === alignmentId && item.active);
    const entry = this.data!.entries.find((item) => item.id === entryId);
    if (!alignment || !entry || entry.card_id !== alignment.card_id) throw Error("Compra ou alinhamento indisponível.");
    const existing = this.data!.invoice_alignment_exceptions.find((item) => item.alignment_id === alignmentId && item.entry_id === entryId);
    if (this.demo) {
      const list = this.demoStore!.invoice_alignment_exceptions;
      const row = list.find((item) => item.id === existing?.id);
      if (row) row.count_after = countAfter;
      else list.push({ id: crypto.randomUUID(), home_id: alignment.home_id, owner_id: alignment.owner_id,
        alignment_id: alignmentId, entry_id: entryId, count_after: countAfter });
    } else {
      const result = existing
        ? await this.client!.from("fin_invoice_alignment_exceptions").update({ count_after: countAfter }).eq("id", existing.id)
        : await this.client!.from("fin_invoice_alignment_exceptions").insert({ home_id: alignment.home_id,
          owner_id: alignment.owner_id, alignment_id: alignmentId, entry_id: entryId, count_after: countAfter });
      if (result.error) throw Error(result.error.message);
    }
    await this.reload();
  }
  async mergeCards(sourceId: string, targetId: string) {
    const source = this.data!.cards.find((item) => item.id === sourceId);
    const target = this.data!.cards.find((item) => item.id === targetId);
    if (!source || !target || source.id === target.id || source.owner_id !== target.owner_id ||
      source.home_id !== target.home_id || source.closing_day !== target.closing_day || source.due_day !== target.due_day ||
      source.archived_at || target.archived_at || this.data!.invoice_alignments.some((item) => item.card_id === sourceId))
      throw Error("Escolha dois cartões ativos do mesmo titular, com o mesmo fechamento e vencimento. Revise alinhamentos do duplicado antes de unir.");
    if (this.demo) {
      this.demoStore!.entries.forEach((item) => { if (item.card_id === sourceId) item.card_id = targetId; });
      this.demoStore!.documents.forEach((item) => { if (item.card_id === sourceId) item.card_id = targetId; });
      const card = this.demoStore!.cards.find((item) => item.id === sourceId)!;
      card.archived_at = new Date().toISOString();
      card.merged_into_id = targetId;
    } else {
      const { error } = await this.client!.rpc("fin_merge_cards", { p_source: sourceId, p_target: targetId });
      if (error) throw Error(error.message);
    }
    await this.reload();
  }
  async save(collection: keyof Data, record: Record<string, unknown>) {
    const base = collection === "pantry" || collection === "shopping"
      ? { home_id: this.data!.home.id }
      : collection === "reminders"
        ? { home_id: this.data!.home.id, owner_id: this.userId }
        : { home_id: this.data!.home.id, owner_id: this.userId, shared: false };
    const previous = record.id
      ? (this.data![collection] as unknown as Record<string, unknown>[]).find(
          (x) => x.id === record.id,
        )
      : null;
    const payload: Record<string, unknown> = { ...(previous || base), ...record };
    if (collection === "entries" && this.me?.role === "member" && payload.area !== "personal")
      payload.shared = true;
    if (collection === "entries") {
      Object.assign(payload, normalizeCardStatus(payload as unknown as Entry));
      const entry = validateEntry(payload as unknown as Entry);
      if (entry.debt_installment_number != null) {
        const debt = this.data!.debts.find((item) => item.id === entry.debt_id);
        if (!debt?.installment_count || entry.debt_installment_number > debt.installment_count)
          throw Error("Esta parcela não pertence ao plano do empréstimo.");
      }
    }
    if (this.demo) {
      const list = this.demoStore![collection] as unknown as Record<
        string,
        unknown
      >[];
      const index = list.findIndex((x) => x.id === record.id);
      if (collection === "accounts" && index >= 0) {
        const before = list[index] as unknown as Data["accounts"][number];
        const after = payload as unknown as Data["accounts"][number];
        if (before.opening_cents !== after.opening_cents || before.balance_date !== after.balance_date)
          this.demoStore!.account_balance_checks.push({ id: crypto.randomUUID(), home_id: before.home_id,
            owner_id: before.owner_id, account_id: before.id, previous_cents: before.opening_cents,
            previous_date: before.balance_date, balance_cents: after.opening_cents,
            balance_date: after.balance_date, created_at: new Date().toISOString() });
      }
      if (collection === "cards" && index >= 0) {
        const previousCard = list[index] as unknown as Data["cards"][number];
        const nextCard = payload as unknown as Data["cards"][number];
        if (previousCard.closing_day !== nextCard.closing_day)
          this.demoStore!.entries.forEach((entry) => {
            if (entry.card_id === previousCard.id && entry.kind === "expense" && entry.payment === "card" && !entry.first_invoice_month)
              entry.first_invoice_month = invoiceMonth(entry.date, previousCard.closing_day);
          });
      }
      if (collection === "entries") {
        const entry = payload as unknown as Entry;
        if (entry.kind === "expense" && entry.payment === "card" && !entry.first_invoice_month) {
          const card = this.demoStore!.cards.find((item) => item.id === entry.card_id);
          if (card) entry.first_invoice_month = invoiceMonth(entry.date, card.closing_day);
        }
      }
      if (index >= 0) list[index] = { ...list[index], ...payload };
      else list.push({ id: crypto.randomUUID(), ...payload });
      await this.reload();
      return;
    }
    // Se a resposta de uma inclusão se perder no caminho, a nova tentativa com o mesmo
    // conteúdo usa o mesmo id: o banco recusa a segunda cópia em vez de duplicar.
    const content = JSON.stringify([collection, payload]);
    const newId = this.unsent?.content === content ? this.unsent.id : crypto.randomUUID();
    // Lançamento: só grava se ninguém alterou desde que esta tela leu. Sem isso, a última
    // gravação apagaria em silêncio a alteração da outra pessoa.
    const version = collection === "entries" ? previous?.updated_at as string | null | undefined : undefined;
    const update = () => {
      const query = this.client!.from("fin_" + collection)
        .update(record, { count: "exact" })
        .eq("id", record.id)
        .eq("home_id", this.data!.home.id);
      return version === undefined ? query : version === null ? query.is("updated_at", null) : query.eq("updated_at", version);
    };
    const { error, count } = record.id
      ? await update()
      : { count: null, error: await this.insertOnce("fin_" + collection, { ...payload, id: newId }) };
    if (!record.id) this.unsent = error && isNetworkError(error) ? { content, id: newId } : null;
    if (error && isNetworkError(error))
      throw Error("Sem conexão: não deu para confirmar se foi salvo. Tente de novo quando a internet voltar; o app não vai duplicar.");
    if (count === 0) {
      await this.reload();
      const now = (this.data![collection] as unknown as Record<string, unknown>[]).find((item) => item.id === record.id);
      if (this.outdated)
        throw Error("Não deu para confirmar se foi salvo: a internet falhou. Espere a tela atualizar e confira o lançamento.");
      // A primeira tentativa gravou e só a resposta se perdeu: já está como a pessoa pediu.
      if (now && version !== undefined && now.updated_at !== version && Object.keys(record).every((key) => key === "updated_at" || (now[key] ?? null) === (record[key] ?? null)))
        return;
      if (now && version !== undefined && now.updated_at !== version)
        throw Error(conflictMessage(previous as unknown as Entry, now as unknown as Entry));
      throw Error(now
        ? "Nada foi salvo: você não tem permissão para esta alteração."
        : "Nada foi salvo: este registro foi excluído ou deixou de ser compartilhado com você.");
    }
    if (error)
      throw Error(
        error.code === "42501"
          ? "Você não tem permissão para esta alteração."
          : error.code === "23503"
            ? "Este registro tem vínculos. Confira as contas, cartões e lançamentos."
            : error.message,
      );
    await this.reload();
  }
  /** Alterações guardadas de um lançamento, da mais nova para a mais antiga. */
  async history(entryId: string): Promise<EntryHistory[]> {
    if (this.demo || !this.client) return [];
    const { data, error } = await this.client.from("fin_entry_history")
      .select("id,entry_id,actor_id,action,before,after,created_at")
      .eq("home_id", this.data!.home.id).eq("entry_id", entryId)
      .order("created_at", { ascending: false }).limit(20);
    if (error) throw Error("Não foi possível abrir o histórico agora. Tente de novo.");
    return data as EntryHistory[];
  }
  /** Inclui e trata "este id já existe" como sucesso: é a mesma inclusão, já gravada antes. */
  private async insertOnce(table: string, row: Record<string, unknown>) {
    const { error } = await this.client!.from(table).insert(row);
    return error?.code === "23505" && error.message.includes(`${table}_pkey`) ? null : error;
  }
  async share(collection: keyof Data, id: string, shared: boolean) {
    if (this.me.role !== "admin") {
      const entry = collection === "entries"
        ? this.data!.entries.find((item) => item.id === id)
        : undefined;
      if (collection !== "entries" || !entry || entry.owner_id !== this.userId || entry.area !== "personal")
        throw Error("Essa opção só está disponível para seus gastos pessoais.");
    }
    await this.save(collection, { id, shared, ...(collection === "accounts" && !shared ? { share_balance: false } : {}) });
  }
  async remove(collection: keyof Data, id: string) {
    if (this.demo) {
      const list = this.demoStore![collection] as unknown as { id: string }[];
      list.splice(
        list.findIndex((x) => x.id === id),
        1,
      );
      await this.reload();
      return;
    }
    const { error, count } = await this.client!.from("fin_" + collection)
      .delete({ count: "exact" })
      .eq("id", id)
      .eq("home_id", this.data!.home.id);
    if (error)
      throw Error(
        "Não foi possível excluir. Verifique se há registros vinculados.",
      );
    await this.reload();
    if (count === 0 && (this.data![collection] as unknown as { id: string }[]).some((item) => item.id === id))
      throw Error("Nada foi excluído: você não tem permissão para apagar este registro.");
  }
  async member(input: {
    email?: string;
    password?: string;
    name?: string;
    user_id?: string;
    permissions?: Member["permissions"];
    active?: boolean;
  }) {
    if (this.demo) {
      if (input.user_id) {
        const m = this.demoStore!.members.find(
          (m) => m.user_id === input.user_id,
        )!;
        if (input.permissions) m.permissions = input.permissions;
        if (input.active !== undefined) m.active = input.active;
      } else
        throw Error("Criação de conta real disponível após ativar o banco.");
      await this.reload();
      return;
    }
    const { data, error } = await this.client!.functions.invoke(
      "fin-family-admin",
      { body: { home_id: this.data!.home.id, ...input } },
    );
    if (error || data?.error)
      throw Error(data?.error || "Não foi possível administrar o usuário.");
    await this.reload();
  }
  async password(current: string, password: string) {
    if (password.length < 8) throw Error("Use ao menos 8 caracteres.");
    if (this.demo) throw Error("Troca de senha disponível na conta real.");
    const user = await this.client!.auth.getUser();
    const verified = await this.client!.auth.signInWithPassword({
      email: user.data.user!.email!,
      password: current,
    });
    if (verified.error) throw Error("Senha atual incorreta.");
    const { error } = await this.client!.auth.updateUser({ password });
    if (error) throw Error(error.message);
    const res = await this.client!.functions.invoke("fin-family-admin", {
      body: { home_id: this.data!.home.id, action: "password_changed" },
    });
    if (res.error)
      throw Error(
        "Senha alterada. Entre novamente para concluir a atualização.",
      );
    await this.reload();
  }
  async upload(
    file: File,
    parent: { entry_id: string | null; card_id: string | null; category: string; subcategory: string | null },
  ) {
    if (this.demo)
      throw Error("Anexos reais ficam disponíveis após ativar o banco.");
    if (
      !["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(
        file.type,
      ) ||
      file.size > 10485760 ||
      file.size === 0
    )
      throw Error("Use PDF, JPG, PNG ou WebP de até 10 MB.");
    const id = crypto.randomUUID();
    const path = `${this.data!.home.id}/${this.userId}/${id}`;
    const row = {
      id,
      home_id: this.data!.home.id,
      owner_id: this.userId,
      shared: false,
      name: file.name.slice(0, 200),
      path,
      ...parent,
      mime: file.type,
      size: file.size,
    };
    const inserted = await this.client!.from("fin_documents").insert(row);
    if (inserted.error)
      throw Error("Não foi possível registrar o comprovante.");
    const uploaded = await this.client!.storage.from(
      "fin-family-private",
    ).upload(path, file, { contentType: file.type, upsert: false });
    if (uploaded.error) {
      await this.client!.from("fin_documents").delete().eq("id", id);
      throw Error("Upload não concluído. Tente novamente.");
    }
    await this.reload();
  }
  async download(doc: Document) {
    const { data, error } = await this.client!.storage.from(
      "fin-family-private",
    ).createSignedUrl(doc.path, 60);
    if (error) throw Error("Documento indisponível ou acesso revogado.");
    window.open(data.signedUrl, "_blank", "noopener,noreferrer");
  }
  async purchase(
    ids: string[],
    total: number,
    date: string,
    account: string | null,
  ) {
    if (this.demo) {
      const list = this.demoStore!.shopping.filter(
        (s) => ids.includes(s.id) && !s.bought,
      );
      if (list.length !== ids.length) throw Error("Lista já concluída.");
      await this.save("entries", {
        description: "Compra de mercado",
        amount_cents: total,
        date,
        kind: "expense",
        category: "Mercado",
        subcategory: null,
        area: "household",
        status: "paid",
        payment: "cash",
        account_id: account,
        card_id: null,
        target_account_id: null,
        debt_id: null,
        installments: 1,
        due_date: null,
        invoice_month: null,
        source_ref: null,
      });
      for (const s of list) {
        s.bought = true;
        const p = this.demoStore!.pantry.find((p) => p.id === s.pantry_id);
        if (p) {
          p.quantity += s.quantity;
          p.updated_at = new Date().toISOString();
        }
      }
      await this.reload();
      return;
    }
    const { error } = await this.client!.rpc("fin_complete_purchase", {
      shopping_ids: ids,
      total_cents: total,
      purchase_date: date,
      account,
    });
    if (error)
      throw Error(
        "Compra não concluída. Confira as permissões e atualize a lista.",
      );
    await this.reload();
  }
  async setBudget(budget_cents: number, name: string) {
    if (this.demo) {
      this.demoStore!.home.budget_cents = budget_cents;
      this.demoStore!.home.name = name;
      await this.reload();
      return;
    }
    const { error } = await this.client!.from("fin_homes")
      .update({ budget_cents, name })
      .eq("id", this.data!.home.id);
    if (error) throw Error("Não foi possível salvar o planejamento.");
    await this.reload();
  }

  async importEntries(rows: Partial<Entry>[]) {
    const payload = rows.map((row) =>
      validateEntry({
        home_id: this.data!.home.id,
        owner_id: this.userId,
        shared: false,
        ...row,
      } as Entry),
    );
    if (this.demo) {
      this.demoStore!.entries.push(
        ...payload.map((p) => ({ ...p, id: crypto.randomUUID() })),
      );
      await this.reload();
      return;
    }
    const r = await this.client!.from("fin_entries").insert(payload);
    if (r.error)
      throw Error(
        "Importação não concluída. Nenhum registro deste lote foi adicionado.",
      );
    await this.reload();
  }
  async planMonth(month: string) {
    if (this.demo) {
      const d = this.demoStore!;
      for (const r of d.recurring.filter((r) => r.start_month <= month)) {
        if (recurringLaunched(d.entries, r.id, month)) continue;
        const last = new Date(
          Number(month.slice(0, 4)),
          Number(month.slice(5)),
          0,
        ).getDate();
        const date =
          month + "-" + String(Math.min(r.day, last)).padStart(2, "0");
        await this.save("entries", {
          description: r.name,
          amount_cents: r.amount_cents,
          date,
          due_date: date,
          kind: r.kind || "expense",
          category: r.category,
          area: r.area,
          status: "pending",
          payment: "cash",
          card_id: null,
          account_id: null,
          target_account_id: null,
          debt_id: null,
          installments: 1,
          invoice_month: null,
          source_ref: null,
          recurring_id: r.id,
          recurring_month: month,
        });
      }
      return;
    }
    const r = await this.client!.rpc("fin_plan_month", {
      h: this.data!.home.id,
      m: month,
    });
    if (r.error) throw Error("Não foi possível gerar as contas do mês.");
    await this.reload();
  }
  async logout() {
    if (this.client && !this.demo)
      await this.client.auth.signOut({ scope: "local" });
    this.loadTurn++;
    this.outdated = false;
    this.unsent = null;
    this.data = null;
    this.userId = "";
    this.demo = false;
    this.demoStore = null;
    this.demoPreferences.clear();
    this.preferences = defaultPreferences();
    this.preferencesRevision = 0;
    this.privateNotes = [];
  }
}
