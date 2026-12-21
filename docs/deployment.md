# Deploying Courtroom of Code

Everything here is free. About 25 minutes. If any service asks for a credit card, stop and don't enter one.

You need GitHub (a new, empty repository for this project), Neon (the database) and Vercel (the website). The AI
account you already use for Roast My Resume works here too, with one catch: **both projects share its daily
allowance**, so busy days on one slow the other.

```
visitor -> Vercel -> website   (the courtroom)
                  -> API       (FastAPI: the trial, sharing, case pages)
                       |-> Neon         (only shared cases, plus rate-limit counters)
                       |-> AI provider  (the three speeches)
```

## 1. GitHub

Create an empty repository named `courtroom-of-code` (no README, no licence), then from this folder:

```
git remote add origin https://github.com/YOUR-NAME/courtroom-of-code.git
git push -u origin main
```

## 2. Neon (the database)

1. In the Neon console choose **New Project**. Name it `courtroom-of-code`, region **AWS US East (N. Virginia)** (it sits next to Vercel's default region).
2. Click **Connect**, switch **Connection pooling** on, and copy the connection string. The host contains `-pooler`.
3. Open **SQL Editor**, paste all of `backend/schema.sql`, and run it. This creates the two tables.
4. Keep the string private for step 4. Never paste it into chat or a file in the repo.

## 3. Make the secret

The signing secret proves a finished trial came from this server, and scrambles visitors' addresses. Make one:

```
python -c "import secrets; print(secrets.token_hex(32))"
```

## 4. Vercel

1. vercel.com, sign in with GitHub, **Hobby** plan.
2. **Add New, Project**, pick `courtroom-of-code`. Framework preset **Other**. Leave the Root Directory and commands alone: `vercel.json` already describes the website and API as two services.
3. Add these environment variables for **Production**:

| Name | Value |
|---|---|
| `GROQ_API_KEY` | the AI provider key (or a new one named `courtroom`) |
| `DATABASE_URL` | the pooled Neon string from step 2 |
| `SIGNING_SECRET` | the random text from step 3 |
| `TRUST_PROXY` | `1` |

4. **Deploy.** Then, **Settings, Deployment Protection**: turn **Vercel Authentication** off, or visitors will be asked to log in to Vercel.

## 5. Check it works

Open `https://YOUR-SITE/api/ready`. You want all five lines `true`:

```
{"ai_key":true,"signing_secret":true,"visitor_ip":true,"assets":true,"database":true}
```

A `false` names exactly what to fix: `ai_key` and `signing_secret` mean a variable is missing, `visitor_ip` means `TRUST_PROXY` isn't `1`, `assets` means fonts or templates are missing from the bundle, `database` means a wrong connection string or step 2.3 wasn't run. After changing a variable, **Redeploy**.

Then, on the site: run a sample case, check that the speeches arrive one at a time (this proves streaming works on Vercel), share a case, open the link in a private window, and paste it into LinkedIn's Post Inspector.

## 6. Afterwards

- Every push to `main` redeploys. Add the live link and a screenshot to the README.
- Set up Google Search Console as in [seo.md](seo.md) if you want it indexed.
- A custom domain later: set `SITE_URL` to it in Vercel and redeploy.
- Free limits: about 30 cases a day (the AI allowance), Neon 1 GB, Vercel 4 CPU hours a month. The limits live in settings (`trials_per_day` and friends) and the site tells visitors politely when they are reached.

## If something goes wrong

| Symptom | Likely cause |
|---|---|
| Build fails on `services` | The beta isn't enabled for your account. Send me the error. Fallback: two Vercel projects. |
| The verdict appears all at once, not speech by speech | The host is buffering the stream. Tell me; there is a fallback. |
| "The court is hearing other cases" | More than two cases in a minute site-wide. It clears in under a minute. |
| "Today's docket is full" | The day's cases are used up. It resets at midnight UTC. |
| Share preview is an old image | LinkedIn caches previews. Re-run the Post Inspector. |
