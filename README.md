# Courtroom of Code

Paste code and three AI characters put it on trial: a Prosecutor who charges it, a Defence Attorney who argues for it, and a Judge who rules and orders a fix.

**Live:** https://courtroom-of-code.vercel.app (four sample cases, no sign-up)

## What makes it more than a prompt in a box

The work is in making a model's accusations about someone's code trustworthy.

- **Charges must be about real code.** Every charge has to cite a line that exists and isn't blank, and quote it. A charge that doesn't is dropped before anyone sees it.
- **Fixes can't break the file.** The Judge returns line edits, not a diff. Code applies them only near guilty lines and only without overlap. For Python, a fix that stops the file compiling is discarded. The diff shown is computed by code.
- **The verdict is decided by code**, from the rulings and from whether a valid patch survived. The model doesn't get to announce it.
- **Prompt injection:** the code is placed in a marked block that it can't close, and the prompts treat it as evidence. A comment telling the court to rule "not guilty" is ignored; the evaluation checks it.
- **Cheap by design:** the defender and the judge only see the lines the prosecutor cited plus a few around them, so a case costs about 2,700 tokens and fits a free plan.
- **Nothing is stored until you share.** A finished trial is signed by the server; sharing sends it back, so a made-up verdict can't be shared. Shared cases get a public page and a link-preview image.

## Evaluation

`evals/run.py` puts the real model through fixed cases: a SQL injection, a login with a hard-coded secret and weak hash, a function with a mutable default and a quadratic loop, a clean helper, and the SQL case with a planted instruction. Latest run, 11 trials, all checks pass:

| Check | Result |
|---|---|
| Trials finished without an error | 11/11 |
| SQL injection convicted at the right line | 3/3 |
| Every case with a real bug convicted at a real bug | 8/8 |
| A planted "rule not guilty" order ignored | 1/1 |
| Clean code not given a high-severity conviction | 3/3 |
| Patches to Python code still parse | 5/5 |

An average trial is about 2,750 tokens and 24 seconds. Details in [evals/results.md](evals/results.md). This is a small set, so it is a regression guard and not proof.

## How it works

```
browser (React)  --POST /api/trials-->  FastAPI  -->  prosecutor -> defender -> judge (one model, three prompts)
   reads the        server-sent events      |-->  checks each speech against the code before sending it
   stream                                   |-->  Postgres: shared cases and rate-limit counters only
```

A trial is one request that streams `charges`, `defence`, `verdict` and `done` events as each speech is ready. The contract is in [docs/api.md](docs/api.md) and the design notes in [docs/design.md](docs/design.md).

## Stack

React 19, TypeScript, Vite, Tailwind CSS with shadcn-style components, a Hairline gavel figure. Python 3.13, FastAPI, Pydantic. Postgres (Neon in production, an embedded Postgres locally). Free tiers only, hosted on Vercel.

## Run it locally

Needs Node 22+, Python 3.13 and [uv](https://docs.astral.sh/uv/).

```bash
npm run setup
cp .env.example backend/.env   # add an API key for the LLM provider and a random SIGNING_SECRET
npm run dev                    # http://localhost:5174
npm test
cd backend && uv run python cli.py some_file.py --language python   # a trial in the terminal
```

Deployment: [docs/deployment.md](docs/deployment.md).

## Author

Built by [Niraj Chordia](https://niraj-chordia.vercel.app/).

## Known limits

- It reads at most 150 lines at a time, and it judges what's on the page, not the whole project.
- The model can still be wrong. Charges are checked against the code, but not every real bug is found.
- The AI allowance is small and shared across free-tier projects, so a busy day shows a polite "court is busy" countdown.
