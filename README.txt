LIBRARY MANAGEMENT SYSTEM — NEON POSTGRESQL

REQUIREMENTS
- Node.js LTS installed
- Neon account (free tier may be available; check current plan limits)
- VS Code or any text editor

1) CREATE A NEON DATABASE
- Open https://neon.com/ and sign in.
- Create a project, e.g. LibraryManagement.
- Choose a region close to your users (for example, a region in Asia if offered).
- Keep the default branch, database (often neondb), and owner role.
- Open the project and click Connect.
- Select the branch, database, and role.
- Keep Connection pooling enabled and copy the connection string.
- Treat this string like a password. Do not paste it into public chats or commit it.

2) CONFIGURE THIS PROJECT
- Extract the ZIP.
- Open the extracted folder in VS Code.
- Rename/copy .env.example to .env.
- Paste the copied connection string as DATABASE_URL="...".
- Do not put the connection string in public/js or index.html.
- Open VS Code terminal in the project folder and run:
    npm install
    npm start
- Open http://localhost:3000 in your browser.

3) CREATE TABLES IN NEON
- In Neon Console, open SQL Editor for your project/branch/database.
- Open this project's database.sql, copy all SQL, paste it in SQL Editor, and click Run.
- Refresh the website. The status should say "Neon connected".

4) USE THE WEBSITE
- Add books and members.
- Issue a book by choosing a book, member and due date.
- Return it from Issue / Return.
- Fine is ₹5 per late day and is created when a book is returned.
- Mark fines paid in Fines.

IMPORTANT
- This project uses Neon PostgreSQL through an Express backend. It is NOT a static double-click HTML app.
- Node.js must be installed and the server must be running while you use it.
- Keep .env private. If the connection string is exposed, reset the database role password in Neon.
- The app has no login system in this starter version. Do not deploy it publicly with real student/member data until authentication and authorization are added.
- database.sql can be run in Neon SQL Editor; it is not automatically run by the website.
