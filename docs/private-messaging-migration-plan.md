# Private Messaging Migration Plan

## Current architecture

The current app is a thin client-side Next.js application:

- `app/page.tsx` handles sign-up and sign-in directly with `supabase.auth`.
- `app/chat/page.tsx` reads from and writes to `public.messages`.
- `lib/supabase.ts` exports a single browser client and must remain unchanged during the migration.

### Important constraints from the current code

- Login flow is currently working and should remain untouched.
- The chat page subscribes to realtime inserts on `public.messages`.
- The current `messages` table behaves like a shared feed, not a private conversation system.
- The current UI derives the left sidebar from message senders instead of real conversations.

## Why the old table cannot become private messaging by itself

The current legacy shape is effectively:

- `id`
- `content`
- `user_email`
- `created_at`

This does **not** contain:

- recipient
- conversation id
- participant list
- sender user id
- profile/settings linkage

Because of that, old rows cannot be safely reconstructed into real 1:1 conversations. They should be preserved, but not misclassified as private chat history.

## New target schema

Use the additive SQL migration in:

- `supabase/migrations/20260326_private_messaging_foundation.sql`

It creates:

- `public.profiles`
- `public.conversations`
- `public.conversation_participants`
- `public.conversation_messages`
- triggers for `updated_at`
- profile auto-creation from `auth.users`
- RLS policies
- realtime publication for the new messaging tables
- storage policies for the existing `avatars` bucket
- helper RPC: `public.create_direct_conversation(other_user_id uuid)`

## Migration strategy

### Phase 1: Add the new foundation

Create the new tables and policies without modifying the current pages.

Result:

- existing login keeps working
- `lib/supabase.ts` stays intact
- current realtime on legacy `messages` stays intact
- app remains runnable

### Phase 2: Backfill safe data only

Backfill `profiles` from `auth.users` using the trigger and the included insert statement.

Important choices:

- default username is generated from user id, so sign-up never fails because of username collisions
- default language stays `tr`
- email/phone remain owned by Supabase Auth, not by `profiles`

### Phase 3: Preserve legacy messages

Do **not** delete `public.messages`.

Recommended handling:

- keep `public.messages` as legacy data during transition
- optionally expose it later as a read-only "Legacy Sohbet" screen or import it into a single legacy group conversation
- do not pretend legacy rows are private conversations, because the schema does not support that inference

### Phase 4: Move the app to conversation-based reads and writes

When implementation starts, update the app in this order:

1. Read user profile from `profiles` after auth resolves.
2. Load conversation list from `conversations` + `conversation_participants`.
3. Load selected chat from `conversation_messages`.
4. Subscribe realtime to `conversation_messages` instead of the legacy `messages` feed.
5. Keep legacy `messages` subscription temporarily only if a fallback screen still needs it.

### Phase 5: Decommission legacy only after cutover

Only after the new UI and data flow are stable:

- stop writes to `public.messages`
- remove legacy realtime subscription from the app
- archive or migrate legacy rows deliberately
- drop the old table only after explicit validation

## Supabase objects to create

In Supabase, create or apply:

- the SQL migration in `supabase/migrations/20260326_private_messaging_foundation.sql`
- realtime publication membership for:
  - `public.conversations`
  - `public.conversation_participants`
  - `public.conversation_messages`
- storage policies for the existing `avatars` bucket

No change is needed to:

- current auth provider setup
- current anon key usage in `lib/supabase.ts`
- the existing `avatars` bucket itself

## Auth-specific rules

Email and phone updates must not be implemented by updating `profiles`.

Use Supabase Auth flows instead:

- email change: `supabase.auth.updateUser({ email: '...' })`
- phone change: the Supabase-supported phone update and verification flow
- password change: `supabase.auth.updateUser({ password: '...' })`

`profiles` should store messaging/profile preferences only:

- username
- display name
- bio
- avatar path
- theme
- language

## Recommended data conventions

- profile avatar path format: `<user_id>/avatar.<ext>`
- conversation type:
  - `direct` for 1:1 messaging
  - `group` for future group support
  - `system` for migration/system notices
- default language: `tr`
- username is the public identity for user discovery, not email

## Risks to keep in mind

- The current project exposes the Supabase URL and anon key directly in `lib/supabase.ts`. This works, but environment variables should be introduced later in a safe refactor.
- `app/page.tsx` and `app/chat/page.tsx` call Supabase directly from UI components, so a future data-access layer will help reduce coupling before larger feature work.
- Existing text shows encoding issues in some Turkish strings; this should be cleaned up later, but not mixed into the schema migration.
