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

The free service may take time to wake up. Configure email verification before rollout. Password recovery is not included. Use test data for a trial deployment.

## Employee email

For Brevo, verify the sender address in Brevo, activate transactional email, and create an API v3 key. On Render set BREVO_API_KEY and BOLO_MAIL_FROM (the plain verified email address). Keep BOLO_APP_URL set to the Vercel site origin. Save and deploy. Brevo takes precedence when both keys are set. Do not use an SMTP password or paste secrets into Git. Free sender addresses may be rewritten by Brevo. Test signup with an inbox you control.

Set BOLO_APP_URL on the backend to the frontend origin (for example https://voice-agent-ashen-eta.vercel.app) so invitation links open the correct app. For the local Node preview use http://localhost:5173. Local links only work on the same computer.

To send invitation and new assignment emails set RESEND_API_KEY and BOLO_MAIL_FROM (a verified sender such as Bolo <tasks@yourdomain.com>) alongside BOLO_APP_URL in the backend environment. Restart the service. Keep credentials out of frontend variables and source control. If any setting is missing, the manager sees previews under Notifications and no email is sent. Provider acceptance does not guarantee inbox delivery. Check delivery failures under Notifications and share the invitation link directly if needed.

## Verified login

Run Setup-Login.cmd for the local Node preview. It saves secrets in .env.local, which Git ignores. For PHP use environment variables on the backend. Never put these secrets in React, Git or chat.

1. Set RESEND_API_KEY and BOLO_MAIL_FROM to enable verification email. Existing password logins work independently of email delivery. Unverified password accounts can also verify through a matching Google identity and their existing Bolo password. Verification codes expire after 10 minutes, allow five guesses, and can be requested once per minute up to five times per hour per address. Restarting Node clears pending codes.
2. In Google Cloud configure the OAuth consent screen and add test users if required. Create a Web application OAuth client. Add http://localhost:5173 and your actual HTTPS frontend origin to Authorized JavaScript origins for the environments you use. Register the matching origins for the popup code exchange. Use the exact origin without a trailing slash for BOLO_APP_URL.
3. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET on the backend. Google sign-in uses a popup with openid, email and profile scopes. It does not grant Gmail sending access. Only verified Gmail or Workspace identities are supported. Other email providers can use password signup and email verification.
4. Restart the deployed service and reload the frontend. Test signup, code entry, logout and Google sign-in with the same verified account. Confirm tasks are preserved. For an unverified account, choose Continue with Google and enter the existing Bolo password once. New Google users can add a separate Bolo password during sign-in.
