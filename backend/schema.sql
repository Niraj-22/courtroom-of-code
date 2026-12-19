-- Nothing is stored about a trial until its visitor shares it. A row here is a public case file.
create table if not exists cases (
    id uuid primary key default gen_random_uuid(),
    language text not null,
    verdict text not null check (verdict in ('not_guilty', 'guilty', 'guilty_with_fixes')),
    headline text not null,
    result jsonb not null,
    created_at timestamptz not null default now()
);

-- Rate-limit counters. Visitor keys are salted hashes, never raw IP addresses.
create table if not exists usage (
    key text not null,
    window_start timestamptz not null,
    count int not null,
    primary key (key, window_start)
);
