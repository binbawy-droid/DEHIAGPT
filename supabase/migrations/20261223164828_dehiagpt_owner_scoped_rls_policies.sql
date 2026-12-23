drop policy if exists "provider_keys_owner_all" on dehiagpt.provider_keys;
create policy "provider_keys_owner_all" on dehiagpt.provider_keys
for all to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

drop policy if exists "models_owner_all" on dehiagpt.models;
create policy "models_owner_all" on dehiagpt.models
for all to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

drop policy if exists "conversations_owner_all" on dehiagpt.conversations;
create policy "conversations_owner_all" on dehiagpt.conversations
for all to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

drop policy if exists "messages_owner_all" on dehiagpt.messages;
create policy "messages_owner_all" on dehiagpt.messages
for all to authenticated
using (
  user_id = (select auth.uid())
  and exists (
    select 1 from dehiagpt.conversations c
    where c.id = messages.conversation_id
      and c.user_id = (select auth.uid())
  )
)
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from dehiagpt.conversations c
    where c.id = messages.conversation_id
      and c.user_id = (select auth.uid())
  )
);
