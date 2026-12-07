// Relatos feitos pelo botão flutuante "Relatar problema".
//
// Destino: tabela public.fin_feedback (migração 20261207120000_family_feedback.sql).
// Se a tabela ainda não existir no banco, ou a internet cair, o relato fica numa
// fila no aparelho (localStorage) e é reenviado sozinho na próxima abertura do app.
// Nada de relato se perde por falta de conexão.
import type { FamilyAPI } from "./api.ts";

export type FeedbackKind = "problem" | "suggestion" | "question" | "correction";
export type FeedbackStatus = "new" | "in_progress" | "done" | "wont_fix";
export interface Feedback {
  id: string;
  home_id: string;
  owner_id: string;
  kind: FeedbackKind;
  message: string;
  context: Record<string, unknown>;
  status: FeedbackStatus;
  resolution: string | null;
  created_at: string;
  pending?: boolean; // ainda só no aparelho
}
export const feedbackKinds: Record<FeedbackKind, string> = {
  problem: "Algo está errado",
  suggestion: "Sugestão de melhoria",
  question: "Dúvida",
  correction: "Correção feita",
};
export const feedbackStatus: Record<FeedbackStatus, string> = {
  new: "Recebido",
  in_progress: "Em análise",
  done: "Resolvido",
  wont_fix: "Não será feito",
};

const QUEUE = "fin-feedback-fila";
const demoList: Feedback[] = [];
const readQueue = (): Feedback[] => {
  try { return JSON.parse(localStorage.getItem(QUEUE) || "[]"); } catch { return []; }
};
const writeQueue = (items: Feedback[]) => {
  try { localStorage.setItem(QUEUE, JSON.stringify(items.slice(-50))); } catch { /* armazenamento cheio: segue */ }
};

/** Lê os relatos visíveis (os próprios; o administrador vê todos) + os que ainda estão na fila do aparelho. */
export async function listFeedback(api: FamilyAPI): Promise<{ items: Feedback[]; online: boolean }> {
  const queued = readQueue().filter((item) => item.owner_id === api.userId);
  if (api.demo || !api.client) return { items: [...queued, ...demoList], online: true };
  const { data, error } = await api.client.from("fin_feedback").select("*").order("created_at", { ascending: false }).limit(100);
  if (error) return { items: queued, online: false };
  return { items: [...queued, ...(data as Feedback[])], online: true };
}

/** Grava um relato. Se o banco recusar ou estiver fora, guarda na fila do aparelho. */
export async function sendFeedback(api: FamilyAPI, kind: FeedbackKind, message: string, context: Record<string, unknown>) {
  const text = message.trim();
  if (text.length < 3) throw Error("Escreva o que aconteceu (pelo menos algumas palavras).");
  if (text.length > 4000) throw Error("O texto passou de 4.000 caracteres. Divida em dois relatos.");
  const item: Feedback = {
    id: crypto.randomUUID(), home_id: api.data!.home.id, owner_id: api.userId, kind, message: text,
    context, status: "new", resolution: null, created_at: new Date().toISOString(),
  };
  if (api.demo || !api.client) { demoList.unshift(item); return "sent" as const; }
  const { error } = await api.client.from("fin_feedback").insert({
    id: item.id, home_id: item.home_id, owner_id: item.owner_id, kind, message: text, context,
  });
  if (!error) return "sent" as const;
  writeQueue([...readQueue(), { ...item, pending: true }]);
  return "queued" as const;
}

/** Reenvia o que ficou na fila do aparelho. Devolve quantos foram enviados. */
export async function flushFeedbackQueue(api: FamilyAPI) {
  if (api.demo || !api.client) return 0;
  const queue = readQueue();
  if (!queue.length) return 0;
  const left: Feedback[] = [];
  let sent = 0;
  for (const item of queue) {
    if (item.owner_id !== api.userId) { left.push(item); continue; }
    const { error } = await api.client.from("fin_feedback").insert({
      id: item.id, home_id: item.home_id, owner_id: item.owner_id, kind: item.kind, message: item.message, context: item.context,
    });
    // 23505 = já existe (enviado antes): pode tirar da fila.
    if (!error || error.code === "23505") sent++;
    else left.push(item);
  }
  writeQueue(left);
  return sent;
}

/** Só o administrador: muda a situação e escreve a solução que a pessoa vai ler. */
export async function updateFeedback(api: FamilyAPI, id: string, status: FeedbackStatus, resolution: string) {
  if (api.demo || !api.client) {
    const item = demoList.find((entry) => entry.id === id);
    if (item) Object.assign(item, { status, resolution: resolution || null });
    return;
  }
  const { error } = await api.client.from("fin_feedback")
    .update({ status, resolution: resolution.trim() || null, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) throw Error("Não foi possível salvar. Confira a conexão e tente de novo.");
}
