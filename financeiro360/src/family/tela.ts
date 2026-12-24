// Cuidados com a tela quando os dados chegam em segundo plano.
type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

/** Campo com conteúdo diferente do que a tela desenhou: há algo digitado que se perderia. */
export function isDirty(field: Field) {
  if (field instanceof HTMLSelectElement) {
    const options = Array.from(field.options);
    const initial = options.reduce((found, option, index) => option.defaultSelected ? index : found, -1);
    return field.selectedIndex !== (initial < 0 ? (options.length ? 0 : -1) : initial);
  }
  if (field instanceof HTMLInputElement) {
    if (field.type === "file") return !!field.files?.length;
    if (field.type === "checkbox" || field.type === "radio") return field.checked !== field.defaultChecked;
    if (field.type === "hidden") return false;
  }
  return field.value !== field.defaultValue;
}

export function isTyping(root: HTMLElement) {
  const active = document.activeElement;
  if (active instanceof HTMLSelectElement && root.contains(active)) return true;
  if (document.body.classList.contains("dragging-entry")) return true;
  return Array.from(root.querySelectorAll<Field>("input, select, textarea")).some(isDirty);
}

const labelOf = (details: HTMLDetailsElement) => {
  const summary = details.querySelector("summary");
  return summary?.getAttribute("aria-label") || summary?.textContent?.trim() || "";
};
/** Chave de cada bloco que abre e fecha: texto do título e a ordem entre os iguais. */
function detailsByKey(root: HTMLElement) {
  const seen = new Map<string, number>();
  return Array.from(root.querySelectorAll("details")).map((details) => {
    const label = labelOf(details), order = seen.get(label) || 0;
    seen.set(label, order + 1);
    return { key: `${label}#${order}`, details };
  });
}
const FOCUS_ATTRS = ["id", "name", "data-action", "data-id", "data-page", "data-key", "data-cycle", "data-dir", "data-month"];
const focusKey = (element: Element) => element.tagName + FOCUS_ATTRS.map((name) => `|${element.getAttribute(name) ?? ""}`).join("");

/** Redesenha mantendo rolagem, blocos abertos e foco. */
export function keepView(root: HTMLElement, draw: () => void) {
  const x = window.scrollX, y = window.scrollY;
  const open = new Map(detailsByKey(root).map(({ key, details }) => [key, details.open]));
  const active = document.activeElement;
  const focused = active && active !== document.body && root.contains(active) ? focusKey(active) : "";
  const caret = active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement ? active.selectionStart : null;
  draw();
  detailsByKey(root).forEach(({ key, details }) => {
    const before = open.get(key);
    if (before !== undefined) details.open = before;
  });
  if (focused) {
    const target = Array.from(root.querySelectorAll<HTMLElement>(active!.tagName)).find((item) => focusKey(item) === focused);
    target?.focus({ preventScroll: true });
    if (caret !== null && (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) {
      try { target.setSelectionRange(caret, caret); } catch { /* campos de data e número não têm cursor */ }
    }
  }
  window.scrollTo(x, y);
}
