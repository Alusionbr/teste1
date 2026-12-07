alter table public.fin_documents
  add column category text check (category is null or length(trim(category)) between 1 and 80);
