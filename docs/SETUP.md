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
3. Do the same with `supabase/migrations/0002_cards.sql`, in a new query.
4. And with `supabase/migrations/0003_cards_edit.sql` (lets users edit their cards).

`0001` creates the `user_roles` table (roles `user` and `admin`) with Row-Level Security,
and gives every new sign-up the `user` role automatically. `0002` creates the `cards` table
behind the upload page's card picker: bank, card type and last 4 digits only, own rows only.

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

```bash
cp .env.example .env.local   # then fill in the two NEXT_PUBLIC_SUPABASE_* values
npm install
npm run dev
```

Open <http://localhost:3000>, click **Sign in with Google**, and you should land on `/dashboard`.

## 6. Make yourself admin

After you've signed in once, run this in the Supabase SQL Editor with your own email:

```sql
update public.user_roles set role = 'admin', updated_at = now()
where user_id = (select id from auth.users where email = 'you@example.com');
```

Reload `/dashboard`: an **Admin** link appears, leading to `/admin`.
Roles can only be changed this way (SQL editor / service role); nobody can promote
themselves from the app. Admins still can't see other users' financial data.

## 7. Deploy to Vercel

1. <https://vercel.com/new> → import the `credit-wise` GitHub repo (framework: Next.js).
2. **Environment Variables**: add `NEXT_PUBLIC_SUPABASE_URL` and
   `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` for Production and Preview.
3. Deploy, then add the new `https://<your-app>.vercel.app` URL to:
   - Supabase **URL Configuration**: Site URL, and Redirect URL `https://<your-app>.vercel.app/auth/callback`
   - Google client **Authorized JavaScript origins**.
4. Optional, for preview deploys: add `https://*-<your-team>.vercel.app/**` to Supabase Redirect URLs.
