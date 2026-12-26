# Publish Bolo

## 1. GitHub

Push the clean release branch to a private GitHub repository. Do not upload data/, .env files or credentials. The GitHub Actions workflow builds React and tests the Dockerized PHP API with disposable PostgreSQL. Check that it passes before proceeding.

## 2. Render

Open [Render Blueprints](https://dashboard.render.com/blueprints), connect the repository and select render.yaml on main. Review the plan before creating resources. This blueprint specifies a free PHP web service and free PostgreSQL in Singapore. A free database expires after 30 days. For longer use, arrange a lasting database and backups before entering important data. See [Render free limits](https://render.com/docs/free).

The blueprint sets DATABASE_URL on the backend. Never place this value in the frontend. Verify that the service URL followed by `/api.php?health=1` returns `{"ok":true}`. Copy the HTTPS service origin without the path.

## 3. Vercel

Import the same repository at [Vercel New Project](https://vercel.com/new). Keep the repository root. The included vercel.json builds dist/ and routes /api.php through the server-side function api/bolo.mjs. Set RENDER_API_ORIGIN to the actual Render HTTPS origin, for example `https://bolo-voice-api-xxxx.onrender.com`. Deploy, or redeploy if this setting changes.

## Verify

1. On the Vercel URL, open `/api.php?health=1` and verify the same JSON response.
2. Sign up with a new account. Hosted accounts start empty. PHP sessions may require signing in again after a backend restart.
3. In Chrome allow microphone access. Say “Assign task to Arnav” and tap Done. Check the task and audible confirmation.
4. Log out, log back in and check the task. Say “Delete Arnav” and verify Undo.

The free service may take time to wake up. The app has no email verification or password recovery. Use test data for a trial deployment.
