Recall – UPSC CSE revision portal (static site, no build step)

Deploy on Vercel – Option A (no terminal, ~3 minutes):
 1. Create a new repository on github.com (Private is fine) named recall-upsc.
 2. On the repository page click "uploading an existing file", drag in EVERYTHING
    inside this folder (index.html, the .json files, vercel.json and the media folder), then Commit.
 3. Go to vercel.com/new, import the recall-upsc repository, leave all settings as they are
    (Framework: Other, no build command), and click Deploy.

Option B (terminal, needs Node.js):
    cd recall-upsc
    npx vercel --prod
 (log in when the browser opens; accept the defaults)

Login and saving:
 - The site asks for a Login ID and password (Vercel environment variables APP_USER and APP_PASSWORD).
 - Progress, stars, card edits, moves and Revise topic choices are saved to that ID in a private
   Vercel Blob store (api/state.js), so they appear on every device after signing in.
   The last 150 saves are kept under state/ in the store as backups.
