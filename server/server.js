require('dotenv').config();
const express = require('express');
const path = require('path');
const pool = require('./db');

const app = express();
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, '..', 'public')));

const asyncRoute = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

app.get('/api/health', asyncRoute(async (_req, res) => {
  const result = await pool.query('SELECT NOW() AS server_time, current_database() AS database');
  res.json({ ok: true, ...result.rows[0] });
}));

app.get('/api/dashboard', asyncRoute(async (_req, res) => {
  const [books, members, issued, fines] = await Promise.all([
    pool.query('SELECT COUNT(*)::int AS count, COALESCE(SUM(total_copies),0)::int AS copies FROM books'),
    pool.query('SELECT COUNT(*)::int AS count FROM members'),
    pool.query("SELECT COUNT(*)::int AS count FROM issue_records WHERE status='Issued'"),
    pool.query('SELECT COALESCE(SUM(amount),0)::numeric(10,2) AS amount FROM fines WHERE paid=false')
  ]);
  res.json({ books: books.rows[0], members: members.rows[0], issued: issued.rows[0].count, unpaidFines: fines.rows[0].amount });
}));

app.get('/api/books', asyncRoute(async (_req, res) => {
  const { rows } = await pool.query('SELECT * FROM books ORDER BY id DESC');
  res.json(rows);
}));
app.post('/api/books', asyncRoute(async (req, res) => {
  const { title, author, category='General', isbn=null, total_copies=1 } = req.body;
  if (!title?.trim() || !author?.trim()) return res.status(400).json({ error: 'Title and author are required.' });
  const total = Number(total_copies);
  if (!Number.isInteger(total) || total < 1) return res.status(400).json({ error: 'Total copies must be a positive whole number.' });
  const { rows } = await pool.query(
    'INSERT INTO books(title,author,category,isbn,total_copies,available_copies) VALUES($1,$2,$3,$4,$5,$5) RETURNING *',
    [title.trim(), author.trim(), category.trim(), isbn?.trim() || null, total]
  );
  res.status(201).json(rows[0]);
}));
app.put('/api/books/:id', asyncRoute(async (req, res) => {
  const { title, author, category='General', isbn=null, total_copies } = req.body;
  const total = Number(total_copies);
  if (!title?.trim() || !author?.trim() || !Number.isInteger(total) || total < 1) return res.status(400).json({ error: 'Valid title, author and total copies are required.' });
  const { rows } = await pool.query(
    `UPDATE books SET title=$1, author=$2, category=$3, isbn=$4,
     total_copies=$5, available_copies=available_copies + ($5-total_copies)
     WHERE id=$6 AND available_copies + ($5-total_copies) >= 0 RETURNING *`,
    [title.trim(), author.trim(), category.trim(), isbn?.trim() || null, total, req.params.id]
  );
  if (!rows[0]) return res.status(404).json({ error: 'Book not found or total copies cannot be less than currently issued copies.' });
  res.json(rows[0]);
}));
app.delete('/api/books/:id', asyncRoute(async (req, res) => {
  const result = await pool.query('DELETE FROM books WHERE id=$1 AND available_copies=total_copies', [req.params.id]);
  if (!result.rowCount) return res.status(409).json({ error: 'Book not found or some copies are currently issued.' });
  res.json({ ok: true });
}));

app.get('/api/members', asyncRoute(async (_req, res) => {
  const { rows } = await pool.query('SELECT * FROM members ORDER BY id DESC');
  res.json(rows);
}));
app.post('/api/members', asyncRoute(async (req, res) => {
  const { name, email, phone=null } = req.body;
  if (!name?.trim() || !email?.trim()) return res.status(400).json({ error: 'Name and email are required.' });
  const { rows } = await pool.query('INSERT INTO members(name,email,phone) VALUES($1,$2,$3) RETURNING *', [name.trim(), email.trim().toLowerCase(), phone?.trim() || null]);
  res.status(201).json(rows[0]);
}));
app.put('/api/members/:id', asyncRoute(async (req, res) => {
  const { name, email, phone=null } = req.body;
  if (!name?.trim() || !email?.trim()) return res.status(400).json({ error: 'Name and email are required.' });
  const { rows } = await pool.query('UPDATE members SET name=$1,email=$2,phone=$3 WHERE id=$4 RETURNING *', [name.trim(), email.trim().toLowerCase(), phone?.trim() || null, req.params.id]);
  if (!rows[0]) return res.status(404).json({ error: 'Member not found.' });
  res.json(rows[0]);
}));
app.delete('/api/members/:id', asyncRoute(async (req, res) => {
  try {
    const result = await pool.query('DELETE FROM members WHERE id=$1', [req.params.id]);
    if (!result.rowCount) return res.status(404).json({ error: 'Member not found.' });
    res.json({ ok: true });
  } catch (e) {
    if (e.code === '23503') return res.status(409).json({ error: 'Cannot delete a member with issue history.' });
    throw e;
  }
}));

app.get('/api/issues', asyncRoute(async (_req, res) => {
  const { rows } = await pool.query(`
    SELECT ir.*, b.title AS book_title, m.name AS member_name,
    COALESCE(f.amount, GREATEST(0, CURRENT_DATE-ir.due_date)*5)::numeric(10,2) AS fine_amount,
    COALESCE(f.paid,false) AS fine_paid
    FROM issue_records ir JOIN books b ON b.id=ir.book_id
    JOIN members m ON m.id=ir.member_id LEFT JOIN fines f ON f.issue_id=ir.id
    ORDER BY ir.id DESC`);
  res.json(rows);
}));
app.post('/api/issues', asyncRoute(async (req, res) => {
  const { book_id, member_id, due_date } = req.body;
  if (!book_id || !member_id || !due_date) return res.status(400).json({ error: 'Book, member and due date are required.' });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const book = await client.query('SELECT * FROM books WHERE id=$1 FOR UPDATE', [book_id]);
    if (!book.rows[0]) throw Object.assign(new Error('Book not found.'), { status: 404 });
    if (book.rows[0].available_copies < 1) throw Object.assign(new Error('No available copies.'), { status: 409 });
    const member = await client.query('SELECT id FROM members WHERE id=$1', [member_id]);
    if (!member.rows[0]) throw Object.assign(new Error('Member not found.'), { status: 404 });
    const issue = await client.query(
      "INSERT INTO issue_records(book_id,member_id,due_date) VALUES($1,$2,$3) RETURNING *",
      [book_id, member_id, due_date]
    );
    await client.query('UPDATE books SET available_copies=available_copies-1 WHERE id=$1', [book_id]);
    await client.query('COMMIT');
    res.status(201).json(issue.rows[0]);
  } catch (e) { await client.query('ROLLBACK'); throw e; }
  finally { client.release(); }
}));
app.post('/api/issues/:id/return', asyncRoute(async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const issue = await client.query("SELECT * FROM issue_records WHERE id=$1 AND status='Issued' FOR UPDATE", [req.params.id]);
    if (!issue.rows[0]) throw Object.assign(new Error('Active issue record not found.'), { status: 404 });
    const returned = await client.query("UPDATE issue_records SET status='Returned', return_date=CURRENT_DATE WHERE id=$1 RETURNING *", [req.params.id]);
    await client.query('UPDATE books SET available_copies=available_copies+1 WHERE id=$1', [issue.rows[0].book_id]);
    const fine = await client.query(
      `INSERT INTO fines(issue_id,days_late,amount)
       VALUES($1,GREATEST(0,CURRENT_DATE-$2),GREATEST(0,CURRENT_DATE-$2)*5)
       ON CONFLICT(issue_id) DO UPDATE SET days_late=EXCLUDED.days_late,amount=EXCLUDED.amount
       RETURNING *`, [req.params.id, issue.rows[0].due_date]
    );
    await client.query('COMMIT');
    res.json({ issue: returned.rows[0], fine: fine.rows[0] });
  } catch (e) { await client.query('ROLLBACK'); throw e; }
  finally { client.release(); }
}));
app.get('/api/fines', asyncRoute(async (_req, res) => {
  const { rows } = await pool.query(`
    SELECT f.*, ir.member_id, m.name AS member_name, b.title AS book_title
    FROM fines f JOIN issue_records ir ON ir.id=f.issue_id
    JOIN members m ON m.id=ir.member_id JOIN books b ON b.id=ir.book_id
    ORDER BY f.id DESC`);
  res.json(rows);
}));
app.post('/api/fines/:id/pay', asyncRoute(async (req, res) => {
  const { rows } = await pool.query('UPDATE fines SET paid=true WHERE id=$1 RETURNING *', [req.params.id]);
  if (!rows[0]) return res.status(404).json({ error: 'Fine not found.' });
  res.json(rows[0]);
}));

app.get('*', (_req, res) => res.sendFile(path.join(__dirname, '..', 'public', 'index.html')));
app.use((err, _req, res, _next) => {
  console.error(err);
  if (err.code === '23505') return res.status(409).json({ error: 'That email or ISBN already exists.' });
  if (err.code === '23503') return res.status(409).json({ error: 'This record is linked to existing issue history.' });
  res.status(err.status || 500).json({ error: err.message || 'Internal server error.' });
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`Library Management System running at http://localhost:${port}`));
