#!/usr/bin/env node
/**
 * Writes the SQL migration that mirrors the fweta_app_store document into one
 * real table per collection (schema fweta_data). Run after adding a collection:
 *
 *   node scripts/generate-relational-mirror.mjs > supabase/migrations/<stamp>_relational_mirror.sql
 *
 * Every table keeps the full record in `data` and exposes typed, generated columns
 * for querying. Generated columns follow `data`, so they can never drift from it.
 */

/** [collection key in the document, table name, key field, columns]. Column: [sql name, json field, sql type]. */
const T = "text";
const B = "bigint";
const COLLECTIONS = [
  ["profiles", "profiles", "id", [["email", "email", T], ["display_name", "displayName", T], ["primary_role", "primaryRole", T], ["created_at", "createdAt", T]]],
  ["campaigns", "campaigns", "id", [["brand_id", "brandId", T], ["workspace_id", "workspaceId", T], ["title", "title", T], ["type", "type", T], ["pay_model", "payModel", T], ["status", "status", T], ["budget_total_cents", "budgetTotalCents", B], ["budget_spent_cents", "budgetSpentCents", B], ["cpm_cents", "cpmCents", B], ["created_at", "createdAt", T]]],
  ["submissions", "submissions", "id", [["campaign_id", "campaignId", T], ["clipper_id", "clipperId", T], ["platform", "platform", T], ["status", "status", T], ["payout_state", "payoutState", T], ["views", "views", B], ["earnings_cents", "earningsCents", B], ["created_at", "createdAt", T]]],
  ["viewSnapshots", "view_snapshots", "id", [["submission_id", "submissionId", T], ["views", "views", B], ["status", "status", T], ["source", "source", T], ["recorded_at", "recordedAt", T]]],
  ["wallets", "wallets", "userId", [["available_cents", "availableCents", B], ["pending_cents", "pendingCents", B], ["updated_at", "updatedAt", T]]],
  ["ledgerEntries", "ledger_entries", "id", [["user_id", "userId", T], ["type", "type", T], ["amount_cents", "amountCents", B], ["reference_type", "referenceType", T], ["reference_id", "referenceId", T], ["balance_after_available_cents", "balanceAfterAvailableCents", B], ["balance_after_pending_cents", "balanceAfterPendingCents", B], ["created_at", "createdAt", T]]],
  ["payoutMethods", "payout_methods", "id", [["user_id", "userId", T], ["created_at", "createdAt", T]]],
  ["withdrawalRequests", "withdrawal_requests", "id", [["user_id", "userId", T], ["amount_cents", "amountCents", B], ["status", "status", T], ["created_at", "createdAt", T]]],
  ["influencerProfiles", "influencer_profiles", "id", [["user_id", "userId", T], ["slug", "slug", T], ["created_at", "createdAt", T]]],
  ["rateCards", "rate_cards", "id", [["influencer_profile_id", "influencerProfileId", T], ["type", "type", T], ["price_cents", "priceCents", B], ["created_at", "createdAt", T]]],
  ["bookings", "bookings", "id", [["brand_id", "brandId", T], ["influencer_profile_id", "influencerProfileId", T], ["kind", "kind", T], ["status", "status", T], ["amount_cents", "amountCents", B], ["created_at", "createdAt", T]]],
  ["brandDeposits", "brand_deposits", "id", [["brand_id", "brandId", T], ["amount_cents", "amountCents", B], ["status", "status", T], ["created_at", "createdAt", T]]],
  ["fraudFlags", "fraud_flags", "id", [["submission_id", "submissionId", T], ["kind", "kind", T], ["status", "status", T], ["created_at", "createdAt", T]]],
  ["notifications", "notifications", "id", [["user_id", "userId", T], ["kind", "kind", T], ["created_at", "createdAt", T]]],
  ["notificationDispatches", "notification_dispatches", "id", [["created_at", "createdAt", T]]],
  ["linkedAccounts", "linked_accounts", "id", [["user_id", "userId", T], ["platform", "platform", T], ["created_at", "createdAt", T]]],
  ["socialAccounts", "social_accounts", "id", [["user_id", "userId", T], ["platform", "platform", T], ["status", "status", T], ["created_at", "createdAt", T]]],
  ["workspaces", "workspaces", "id", [["name", "name", T], ["created_at", "createdAt", T]]],
  ["workspaceMembers", "workspace_members", "id", [["workspace_id", "workspaceId", T], ["user_id", "userId", T], ["role", "role", T], ["status", "status", T], ["created_at", "createdAt", T]]],
  ["savedCampaigns", "saved_campaigns", "id", [["user_id", "userId", T], ["campaign_id", "campaignId", T], ["created_at", "createdAt", T]]],
  ["supportTickets", "support_tickets", "id", [["user_id", "userId", T], ["status", "status", T], ["created_at", "createdAt", T]]],
  ["supportMessages", "support_messages", "id", [["ticket_id", "ticketId", T], ["created_at", "createdAt", T]]],
  ["auditLog", "audit_log", "id", [["actor_id", "actorId", T], ["action", "action", T], ["target_type", "targetType", T], ["target_id", "targetId", T], ["created_at", "createdAt", T]]],
  ["prizeAwards", "prize_awards", "id", [["user_id", "userId", T], ["campaign_id", "campaignId", T], ["amount_cents", "amountCents", B], ["created_at", "createdAt", T]]],
  ["platformSettings", "platform_settings", "id", []],
  ["ugcBriefs", "ugc_briefs", "id", [["brand_id", "brandId", T], ["workspace_id", "workspaceId", T], ["status", "status", T], ["created_at", "createdAt", T]]],
  ["ugcApplications", "ugc_applications", "id", [["brief_id", "briefId", T], ["creator_id", "creatorId", T], ["status", "status", T], ["created_at", "createdAt", T]]],
  ["ugcDeliveries", "ugc_deliveries", "id", [["brief_id", "briefId", T], ["creator_id", "creatorId", T], ["status", "status", T], ["created_at", "createdAt", T]]],
  ["contentLicenses", "content_licenses", "id", [["brief_id", "briefId", T], ["brand_id", "brandId", T], ["creator_id", "creatorId", T], ["created_at", "createdAt", T]]],
  ["licenseDisputes", "license_disputes", "id", [["status", "status", T], ["created_at", "createdAt", T]]],
  ["creatorPortfolios", "creator_portfolios", "userId", [["updated_at", "updatedAt", T]]],
  ["businessListings", "business_listings", "id", [["brand_id", "brandId", T], ["slug", "slug", T], ["status", "status", T], ["created_at", "createdAt", T]]],
  ["creatorReviews", "creator_reviews", "id", [["creator_id", "creatorId", T], ["status", "status", T], ["created_at", "createdAt", T]]],
  ["rateLimits", "rate_limits", "key", []],
];

/** Bigints come from JSON numbers. A non-integer value becomes null instead of failing the sync. */
function column([name, field, type]) {
  const value = `data ->> '${field}'`;
  const expr = type === B ? `case when (${value}) ~ '^-?[0-9]{1,18}$' then (${value})::bigint end` : `${value}`;
  return `  ${name} ${type} generated always as (${expr}) stored`;
}

const out = [];
out.push(`-- Generated by scripts/generate-relational-mirror.mjs. Edit the script, not this file.
--
-- One real table per collection in schema fweta_data, kept in step with the
-- fweta_app_store document by a trigger in the same transaction as each save.
--
-- * The document stays the source of truth. Money actions still commit atomically
--   with compare-and-swap. The tables are a mirror for SQL, reporting, and backups.
-- * fweta_data is not exposed by the Data API. anon and authenticated get no access.
-- * A failed mirror never blocks a save. It is logged in fweta_data.sync_log and
--   fweta_data.resync() rebuilds every table from the current document.

create schema if not exists fweta_data;
revoke all on schema fweta_data from public;
`);
for (const [, table, key, cols] of COLLECTIONS) {
  const lines = [`  id text primary key`, `  data jsonb not null`, ...cols.map(column), `  synced_revision bigint not null`, `  synced_at timestamptz not null default now()`];
  out.push(`create table if not exists fweta_data.${table} (\n${lines.join(",\n")}\n);`);
  for (const [name] of cols.filter(([n]) => n.endsWith("_id") || n === "status" || n === "email" || n === "slug")) {
    out.push(`create index if not exists ${table}_${name}_idx on fweta_data.${table} (${name});`);
  }
  out.push("");
  void key;
}

out.push(`create table if not exists fweta_data.sync_state (
  id boolean primary key default true check (id),
  revision bigint,
  synced_at timestamptz,
  rows_total bigint
);

create table if not exists fweta_data.sync_log (
  id bigint generated always as identity primary key,
  revision bigint,
  error text not null,
  logged_at timestamptz not null default now()
);

-- Which document array fills which table, and the field that is each row's key.
create table if not exists fweta_data.collections (
  table_name text primary key,
  doc_key text not null unique,
  key_field text not null
);
insert into fweta_data.collections (table_name, doc_key, key_field) values
${COLLECTIONS.map(([collection, table, key]) => `  ('${table}', '${collection}', '${key}')`).join(",\n")}
on conflict (table_name) do update set doc_key = excluded.doc_key, key_field = excluded.key_field;

-- Replace every mirror table with the rows in one document. Rows that did not change keep
-- their synced_revision, so it shows when a record last changed.
create or replace function fweta_data.apply_document(doc jsonb, rev bigint)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
  rows jsonb;
  total bigint := 0;
  n bigint;
begin
  for c in select table_name, doc_key, key_field from fweta_data.collections order by table_name loop
    rows := case when jsonb_typeof(doc -> c.doc_key) = 'array' then doc -> c.doc_key else '[]'::jsonb end;
    execute format(
      'delete from fweta_data.%1$I t where t.id not in (select e ->> %2$L from jsonb_array_elements($1) e where e ->> %2$L is not null)',
      c.table_name, c.key_field) using rows;
    execute format(
      'insert into fweta_data.%1$I (id, data, synced_revision)
       select distinct on (e ->> %2$L) e ->> %2$L, e, $2 from jsonb_array_elements($1) e where length(e ->> %2$L) > 0
       on conflict (id) do update set data = excluded.data, synced_revision = excluded.synced_revision, synced_at = now()
       where fweta_data.%1$I.data is distinct from excluded.data',
      c.table_name, c.key_field) using rows, rev;
    execute format('select count(*) from fweta_data.%I', c.table_name) into n;
    total := total + n;
  end loop;
  insert into fweta_data.sync_state (id, revision, synced_at, rows_total)
  values (true, rev, now(), total)
  on conflict (id) do update set revision = excluded.revision, synced_at = excluded.synced_at, rows_total = excluded.rows_total;
  return total;
end;
$$;

-- Runs inside the save. Errors are caught so a mirror problem can never block a payment.
create or replace function fweta_data.mirror_app_store()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  begin
    perform fweta_data.apply_document(new.data, new.revision);
  exception when others then
    insert into fweta_data.sync_log (revision, error) values (new.revision, sqlerrm);
  end;
  return new;
end;
$$;

drop trigger if exists fweta_mirror_app_store on public.fweta_app_store;
create trigger fweta_mirror_app_store
  after insert or update of data on public.fweta_app_store
  for each row
  when (new.id = 'default')
  execute function fweta_data.mirror_app_store();

-- Rebuild every table from the current document. Returns the number of mirrored rows.
create or replace function fweta_data.resync()
returns bigint
language sql
security definer
set search_path = ''
as $$
  select fweta_data.apply_document(data, revision) from public.fweta_app_store where id = 'default';
$$;

-- Health for /api/health/store. Public schema so the service role can call it over the Data API.
create or replace function public.fweta_mirror_status()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'documentRevision', (select revision from public.fweta_app_store where id = 'default'),
    'mirrorRevision', (select revision from fweta_data.sync_state),
    'mirrorRows', (select rows_total from fweta_data.sync_state),
    'lastError', (select error from fweta_data.sync_log order by id desc limit 1),
    'lastErrorAt', (select logged_at from fweta_data.sync_log order by id desc limit 1)
  );
$$;
revoke all on function public.fweta_mirror_status() from public;

-- Lock everything down: only the service role and the database owner can read the mirror.
revoke all on all tables in schema fweta_data from public;
revoke all on all functions in schema fweta_data from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on schema fweta_data from anon, authenticated';
    execute 'revoke all on all tables in schema fweta_data from anon, authenticated';
    execute 'revoke all on all functions in schema fweta_data from anon, authenticated';
    execute 'revoke all on function public.fweta_mirror_status() from anon, authenticated';
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant usage on schema fweta_data to service_role';
    execute 'grant select on all tables in schema fweta_data to service_role';
    execute 'grant execute on function fweta_data.resync() to service_role';
    execute 'grant execute on function public.fweta_mirror_status() to service_role';
  end if;
end;
$$;

-- First fill from the document as it is now.
select fweta_data.resync();
`);
process.stdout.write(out.join("\n"));
