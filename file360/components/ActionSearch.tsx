"use client";

import { useId, useState } from "react";
import { searchActions } from "@/src/config/action-search";

const CATEGORY_LABEL = { image: "Imagem", pdf: "PDF", media: "Vídeo e áudio", archive: "Compactar" } as const;

export function ActionSearch({ files, onSelect }: { files: File[]; onSelect: (actionId: string) => void }) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listId = useId();
  const results = searchActions(query, files);
  const open = query.trim().length > 0;

  const choose = (actionId: string) => {
    setQuery("");
    setActive(0);
    onSelect(actionId);
  };

  return (
    <div className="action-search">
      <label className="sr-only" htmlFor={`${listId}-input`}>O que você quer fazer?</label>
      <input
        id={`${listId}-input`}
        type="search"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && results[active] ? `${listId}-${active}` : undefined}
        placeholder="Ex.: foto menor, tirar som"
        autoComplete="off"
        value={query}
        onChange={(event) => { setQuery(event.target.value); setActive(0); }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") { event.preventDefault(); setActive((index) => Math.min(index + 1, results.length - 1)); }
          else if (event.key === "ArrowUp") { event.preventDefault(); setActive((index) => Math.max(index - 1, 0)); }
          else if (event.key === "Enter" && results[active]) { event.preventDefault(); choose(results[active].id); }
          else if (event.key === "Escape") setQuery("");
        }}
      />
      <div className="action-results" id={listId} role="listbox" aria-label="Ferramentas encontradas" hidden={!open}>
        {results.map((action, index) => (
          <button
            key={action.id}
            id={`${listId}-${index}`}
            role="option"
            aria-selected={index === active}
            tabIndex={-1}
            onMouseEnter={() => setActive(index)}
            onClick={() => choose(action.id)}
          >
            <strong>{action.name}</strong><span>{CATEGORY_LABEL[action.category]}</span>
          </button>
        ))}
        {open && !results.length && <p role="status">{files.length ? "Nada encontrado para os arquivos selecionados." : "Nada encontrado. Tente “pdf”, “foto menor” ou “cortar áudio”."}</p>}
      </div>
    </div>
  );
}
