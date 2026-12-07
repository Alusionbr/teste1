alter table public.fin_documents
  add column subcategory text check (subcategory is null or length(trim(subcategory)) between 1 and 80);
