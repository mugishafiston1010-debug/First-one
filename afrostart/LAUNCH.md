# Put AfroStart online

Everything is built. These steps connect it to a database, to your contacts and to the account where customers pay.

## 1. Create the project on Vercel

1. Vercel → **Add New → Project** → import this repository.
2. **Root Directory:** `afrostart` (important: the repository also contains `web/`).
3. If the code is on a branch, choose it in **Settings → Environments → Production → Branch Tracking** before you deploy.
4. Add these environment variables:

| Name | Value |
|---|---|
| `SESSION_SECRET` | at least 32 random characters (`openssl rand -base64 48`) |
| `IP_HASH_SALT` | random characters |
| `SETUP_TOKEN` | at least 16 random characters. You type it once in step 3 |
| `NEXT_PUBLIC_SITE_URL` | only if you use your own domain, e.g. `https://example.com` |

5. **Deploy.** The build also works before a database exists, but pages show an error until step 2.

Vercel's free Hobby plan is for non-commercial use. Move the project to a paid plan, or to another host, before you take payments.

## 2. Connect the database

Vercel → your project → **Storage → Create Database → Neon (Postgres)** → connect it to the project → **Deployments → Redeploy**.
The deploy creates the tables, guides, cities and starting packages by itself. Later deploys never overwrite your changes.

## 3. Create your owner account

Open `/setup`, type the `SETUP_TOKEN`, choose an email and a password. The page closes after the first account. Delete `SETUP_TOKEN` from Vercel afterwards.

## 4. Fill in the panel

- **Settings:** contacts, who helps, the scholarship status and the date you checked it.
- **Prices & payment:** check every price and text, then add the account where customers pay. **Orders stay closed until an account exists.**
- **Guides:** read each guide, check its sources and set *Last verified*.
- **Opportunities:** the two drafts need current official links. The old address `education-in-russia.com` was reported closed in December 2026.
- **First week in Tomsk** is hidden. Switch it on only after you have confirmed that your visa and registration allow this work.

## 5. Test it once yourself

Open `/help` on your phone, order the cheapest package, send a real small payment, enter the transaction ID, then confirm it in **Orders**. Afterwards cancel the order, send the money back and mark it as refunded.

## Phone message for every order (optional)

Create a bot with @BotFather in Telegram, press **Start** in your bot, and set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_ADMIN_CHAT_ID`. Redeploy.

## Every day (10 minutes)

1. **Orders → Needs action:** accept new requests, check payments, answer messages.
2. **Contacts → New:** write to each person once, then press *Contacted*.
3. Confirm a payment only when you see the money in your own account history. A screenshot is not proof.

## Know which group or friend brings people

Add `?from=name` to any link: `/check?from=kigali-school-1`. The **Overview** page shows contacts, paid orders and income for each name. Use letters, numbers, `-` and `_`.

## Before you advertise

Have a lawyer read `/terms` and `/privacy`, and check which business registration and personal data rules apply to you.
