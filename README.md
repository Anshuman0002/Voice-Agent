# Bolo

Double-click Start-Bolo.cmd on Windows and open the address it prints in Chrome. Keep the terminal open. The built React app is included.

## Running locally

- For PHP 8.1+ run `php -S 127.0.0.1:8000 -t public` and open http://127.0.0.1:8000. PHP needs write access to data/ above the document root and a writable PHP session directory. Only serve the public directory.
- For Node 22.15+ run `node preview.mjs` and open http://127.0.0.1:5173. The preview stores accounts and tasks in data/preview.sqlite. Restarting the preview signs everyone out.
- Choose Sign up, enter your name, email and a password of at least eight characters (up to 72 bytes). Signup opens your personal dashboard. Use Log out in the header when done. Return with Log in.
- Each new account starts empty. Assigning a name labels a task within your account. It does not send tasks to other accounts. PHP and Node have separate accounts and storage. Legacy unowned browser tasks and data/tasks.json remain untouched.
- The Node preview is local only. For hosting, use the PHP API on Render and the React site on Vercel as described in [DEPLOY.md](DEPLOY.md).

## Commands

Say “Assign task to Arnav” and tap Done to create a task titled “Details pending”. If you keep speaking, Bolo waits up to six seconds after the name for the task description. A name-only command also saves automatically after that pause.

Tap Done or pause briefly. After a successful assignment, Bolo says “Assigning task to” followed by the assignee’s name. Replay confirmation repeats the audio without creating another task. Starting a new recording stops playback.

English (India) is selected by default. Choose Hinglish for Hindi speech. Press Start speaking and allow microphone access. Browser speech recognition may send audio to the browser provider and require internet. Start every new assignment with “Assign task” in both English and Hinglish. Deletion uses its own command. Speak one command at a time. The live transcript follows browser recognition. Complete commands finish after about a second of silence. Incomplete commands get a longer pause. Done ends the pause early. If recognition fails, tap the mic to retry.

- Assign task to Shivem to develop an HTML page
- Assign task design review to Priya tomorrow high priority
- Assign task Priya ko kal report banana
- Assign task Rahul ko kal report bhejna hai
- Delete Shivem development task
- Delete Shivem

The app uses browser speech recognition and local command rules. A unique first name can expand to an existing full name. Hindi speech is converted to Roman letters. Check the saved task for spelling errors. To delete by voice, say Delete followed by the assignee’s name. Include words from the task title if they have several tasks. Only a unique match is deleted, without a second confirmation. Undo restores the last voice deletion until you dismiss it, reload, sign out or delete another task by voice. Click a title or status to edit it. Tick the box to complete a task.

## Development

Install packages with `npm install` and rebuild with `npm run build`. Run `npm test` for parser and account checks. Run `node tests/smoke.cjs` for a simulated speech test. With the Node preview running, use `node tests/browser.mjs` for Edge layout and interaction checks. The Edge test creates a disposable account in the preview database.


