# Bolo

Double-click Start-Bolo.cmd on Windows and open the address it prints in Chrome. Keep the terminal open. The built React app is included.

## Running locally

- For PHP 8.1+ run `php -S 127.0.0.1:8000 -t public` and open http://127.0.0.1:8000. PHP needs write access to data/ above the document root and a writable PHP session directory. Only serve the public directory.
- For Node 22.15+ run `node preview.mjs` and open http://localhost:5173. The preview stores accounts and tasks in data/preview.sqlite. Restarting the preview signs everyone out.
- Choose Sign up, enter your name, email and a password of at least eight characters (up to 72 bytes). Enter the six-digit code from your inbox before the account is created. Existing users can log in directly with their email and Bolo password without an OTP. With a matching Gmail or Workspace identity, select Continue with Google and confirm the existing Bolo password. Google-only accounts can add a Bolo password after Google sign-in. Set up email delivery first with Setup-Login.cmd on Windows or see DEPLOY.md. Google sign-in needs a Google web client. Use Log out in the header when done. Return with Log in.
- Each new account starts empty. New assignments to invited members are shared. For tasks created before inviting, select the matching tasks in the invitation form or choose Team > Share task beside an existing member. Other tasks stay private. Verified employees can accept invitations directly in Assigned to me. PHP and Node have separate accounts and storage. Legacy unowned browser tasks and data/tasks.json remain untouched.
- The Node preview is local only. For hosting, use the PHP API on Render and the React site on Vercel as described in [DEPLOY.md](DEPLOY.md).

## Commands

Say “Assign task to Arnav” and tap Done to create a task titled “Details pending”. If you keep speaking, Bolo waits up to three seconds after the name for the task description. A name-only command also saves automatically after that pause.

Tap Done or pause briefly. After a successful assignment, Bolo says “Assigning task to” followed by the assignee’s name. Replay confirmation repeats the audio without creating another task. Starting a new recording stops playback.

English (India) is selected by default. Choose Hinglish for Hindi speech. Press Start speaking and allow microphone access. Browser speech recognition may send audio to the browser provider and require internet. Start every new assignment with “Assign task” in both English and Hinglish. Deletion uses its own command. Speak one command at a time. The live transcript follows browser recognition. Assignments save three seconds after the last transcript change, even if the browser never sends a final result. Done ends the pause early. If recognition fails, tap the mic to retry.

- Assign task to Shivem to develop an HTML page
- Assign task design review to Priya tomorrow high priority
- Assign task Priya ko kal report banana
- Assign task Rahul ko kal report bhejna hai
- Delete Shivem development task
- Delete Shruti stop development
- Delete Shivem

You can pause after saying “Delete”, say the person's name, then say the task title. Bolo listens for up to ten seconds between incomplete parts and shows matching titles. A unique title match is deleted automatically after a short pause. Use Undo to restore it.

The app uses browser speech recognition and local command rules. A unique first name can expand to an existing full name. Hindi speech is converted to Roman letters. Check the saved task for spelling errors. To delete by voice, say Delete followed by the assignee’s name. Include words from the task title if they have several tasks. Only a unique match is deleted, without a second confirmation. Undo restores the last voice deletion until you dismiss it, reload, sign out or delete another task by voice. Click a title or status to edit it. Tick the box to complete a task.

## Development

Install packages with `npm install` and rebuild with `npm run build`. Run `npm test` for parser, account, team, email, UI and proxy checks. Run `node tests/smoke.cjs` for a simulated speech test. Use `node tests/browser.mjs` for Edge layout and interaction checks. The Edge test uses an isolated in-memory database and test mailbox.



## Employee dashboard

1. In Team enter the employee's name and email, select Invite employee and copy the invitation link. The link expires in seven days. Renew invite invalidates the old link.
2. For a local test open the link in a private window on the same computer. Sign up or log in with the invited email and select Accept invitation.
3. In the manager window say "Assign task to Shivem Sharma to develop an HTML page" and click Done. Use the full invited name if several people share a first name.
4. In Assigned to me the employee can accept, start, complete and reopen work. The manager receives updates under the bell. Views refresh on focus and every ten seconds while visible.

The bell shows invitation and assignment email previews by default. See DEPLOY.md for outbound email settings.
On Windows run Setup-Email.cmd with a verified Resend sender and API key. The Node preview reloads .env.local automatically. Keep this plaintext file private. For a previously shared task, open Edit and select Resend saved task email. Pending invitations can be corrected with Team > Edit email. Copy the new link after correction.
