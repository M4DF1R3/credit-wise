# Setup: Supabase, Google sign-in, Vercel

Do these once. You need a Google account, a Supabase account and a Vercel account.
Never paste keys into code or commit them: they go in `.env.local` and Vercel settings only.

## 1. Create the Supabase project

1. Go to <https://supabase.com/dashboard> → **New project**.
2. Name it `credit-wise`, set a strong database password (store it in a password manager),
   and pick **Region: Canada (Central)** so data stays in Canada.
3. When it's ready, open **Project Settings → API Keys** and note:
   - **Project URL** → `NEXT_PUBLIC_SUPABASE_URL`
   - **Publishable key** (`sb_publishable_...`) → `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - Do **not** copy the secret / service-role key yet; nothing needs it in this step.

## 2. Run the migrations

1. Supabase dashboard → **SQL Editor** → **New query**.
2. Paste all of `supabase/migrations/0001_roles.sql` and click **Run**.
3. Do the same with each later file in `supabase/migrations/`, in order (`0002_…` through `0010_…`),
   each in a new query. `0003_cards_edit.sql` lets users edit their cards.

`0001` creates the `user_roles` table (roles `user` and `admin`) with Row-Level Security,
and gives every new sign-up the `user` role automatically. `0002` creates the `cards` table
behind the upload page's card picker: bank, card type and last 4 digits only, own rows only.
`0004_fix_card_cap.sql` fixes adding a card (the 50-card limit tripped a Postgres policy
recursion error). `0005_transactions.sql` creates saved transactions (merchant text encrypted by the app), each
user's wrapped encryption key, per-statement import records (also a 20-saves-per-hour limit),
per-user category overrides, and the shared merchant → category cache (server-only).
`0006_grants_no_card_cap.sql` grants the app's database roles access to these tables (new Supabase
projects no longer do this automatically, so without it every query fails with "permission denied")
and removes the card limit. `0007_transaction_notes.sql` adds an encrypted private note to each transaction. `0008_clothes_category.sql` adds the Clothes category.
`0009_net_worth.sql` creates the accounts, balances and bank transactions behind the Net worth page.
`0010_merge_categories.sql` moves Gas & fuel into Transportation (renamed Gas & Transportation) and Home & garden, Alcohol and Gifts & donations into Shopping.
On a live site, run it after deploying the app version that includes it, not before.

**Adding a table later?** Supabase won't expose it to the app on its own: add a `grant` for
`authenticated` (matching its policies) in the same migration.

## 3. Create the Google OAuth client

1. Go to <https://console.cloud.google.com/> and create a project called `credit-wise`.
2. **Google Auth Platform → Branding**: app name "Credit Wise", your support email.
   **Audience**: External. While in "Testing", add your own Google account as a test user.
3. **Data Access**: keep only the default `openid`, `email` and `profile` scopes.
4. **Clients → Create client** → *Web application*:
   - **Authorized JavaScript origins**: `http://localhost:3000` (add your Vercel URL later)
   - **Authorized redirect URIs**: `https://<your-project-ref>.supabase.co/auth/v1/callback`
     (Supabase shows the exact value in the Google provider panel, next step).
5. Copy the **Client ID** and **Client secret**.

## 4. Turn on Google in Supabase

1. Supabase → **Authentication → Sign In / Providers → Google** → enable.
2. Paste the Client ID and Client secret, save.
3. **Authentication → URL Configuration**:
   - **Site URL**: `http://localhost:3000` for now (switch to the Vercel URL once deployed).
   - **Redirect URLs**: add `http://localhost:3000/auth/callback` and,
     once deployed, `https://<your-app>.vercel.app/auth/callback`.

## 5. Run locally

Create `.env.local` in the project root (it's git-ignored) with the two public Supabase values:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

The server-only secrets for step 6 go in the same file. Then:

```bash
npm install
npm run dev
```

Open <http://localhost:3000>, click **Sign in with Google**, and you should land on `/dashboard`.

## 6. Server secrets: encryption, categorization

Saving transactions needs these in `.env.local` (and in Vercel, step 8). They are server-only:
never prefix them with `NEXT_PUBLIC_`, never commit them.

| Variable | Where to get it | Needed for |
| --- | --- | --- |
| `ENCRYPTION_MASTER_KEY` | Run `openssl rand -base64 32` once | Saving at all. Encrypts each user's data key. |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API Keys → **Secret key** (`sb_secret_...`) | The shared merchant category cache. |
| `ANTHROPIC_API_KEY` | <https://platform.claude.com/settings/keys> → Create key | AI categorization of merchants the rules don't know. |

**Keep `ENCRYPTION_MASTER_KEY` safe and never change it** once real data is saved: store a copy in
your password manager. If it's lost or replaced, every saved merchant description becomes unreadable.
Use the same value in local, Preview and Production only if they share one Supabase project.

Without `ANTHROPIC_API_KEY` or `SUPABASE_SERVICE_ROLE_KEY`, saving still works: merchants the keyword
rules don't know are saved as "Uncategorized". Only unique merchant names are ever sent to Anthropic
(no amounts, dates, card numbers or user details), and each one at most once thanks to the cache.
In the Anthropic Console, consider setting a monthly spend limit for the key.

## 7. Make yourself admin

After you've signed in once, run this in the Supabase SQL Editor with your own email:

```sql
update public.user_roles set role = 'admin', updated_at = now()
where user_id = (select id from auth.users where email = 'you@example.com');
```

Reload `/dashboard`: an **Admin** link appears, leading to `/admin`.
Roles can only be changed this way (SQL editor / service role); nobody can promote
themselves from the app. Admins still can't see other users' financial data.

## 8. Deploy to Vercel

1. <https://vercel.com/new> → import the `credit-wise` GitHub repo (framework: Next.js).
2. **Environment Variables**: add `NEXT_PUBLIC_SUPABASE_URL` and
   `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, plus the three server secrets from step 6, for
   Production and Preview. Mark the secrets **Sensitive**.
3. Deploy, then add the new `https://<your-app>.vercel.app` URL to:
   - Supabase **URL Configuration**: Site URL, and Redirect URL `https://<your-app>.vercel.app/auth/callback`
   - Google client **Authorized JavaScript origins**.
4. Optional, for preview deploys: add `https://*-<your-team>.vercel.app/**` to Supabase Redirect URLs.
