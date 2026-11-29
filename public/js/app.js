const $ = (id) => document.getElementById(id);
const money = (n) => Number(n || 0).toFixed(2);
async function api(url, options={}) {
  const response = await fetch(url, { headers:{'Content-Type':'application/json'}, ...options });
  const data = await response.json().catch(()=>({}));
  if (!response.ok) throw new Error(data.error || 'Request failed');
  return data;
}
function msg(text) { $('message').textContent = text; setTimeout(()=>{ if ($('message').textContent===text) $('message').textContent=''; }, 4500); }
function table(headers, rows) {
  if (!rows.length) return '<p>No records yet.</p>';
  return `<table><thead><tr>${headers.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
}
function esc(s='') { return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
let books=[], members=[], issues=[], fines=[];
async function loadAll() {
  [books,members,issues,fines] = await Promise.all([api('/api/books'),api('/api/members'),api('/api/issues'),api('/api/fines')]);
  render();
}
async function dashboard() {
  const d=await api('/api/dashboard');
  $('bookCount').textContent=d.books.count; $('copyCount').textContent=d.books.copies;
  $('memberCount').textContent=d.members.count; $('issuedCount').textContent=d.issued;
  $('fineTotal').textContent=money(d.unpaidFines);
}
function render() {
  $('booksTable').innerHTML=table(['ID','Title','Author','Category','ISBN','Available / Total','Action'],books.map(b=>`<tr><td>${b.id}</td><td>${esc(b.title)}</td><td>${esc(b.author)}</td><td>${esc(b.category)}</td><td>${esc(b.isbn||'—')}</td><td>${b.available_copies} / ${b.total_copies}</td><td><button class="danger" onclick="deleteBook(${b.id})">Delete</button></td></tr>`));
  $('membersTable').innerHTML=table(['ID','Name','Email','Phone','Joined','Action'],members.map(m=>`<tr><td>${m.id}</td><td>${esc(m.name)}</td><td>${esc(m.email)}</td><td>${esc(m.phone||'—')}</td><td>${String(m.joined_at).slice(0,10)}</td><td><button class="danger" onclick="deleteMember(${m.id})">Delete</button></td></tr>`));
  $('issueBook').innerHTML='<option value="">Select book</option>'+books.filter(b=>b.available_copies>0).map(b=>`<option value="${b.id}">${esc(b.title)} (${b.available_copies} available)</option>`).join('');
  $('issueMember').innerHTML='<option value="">Select member</option>'+members.map(m=>`<option value="${m.id}">${esc(m.name)}</option>`).join('');
  $('issuesTable').innerHTML=table(['ID','Book','Member','Issued','Due','Returned','Status','Fine'],issues.map(i=>`<tr><td>${i.id}</td><td>${esc(i.book_title)}</td><td>${esc(i.member_name)}</td><td>${String(i.issue_date).slice(0,10)}</td><td>${String(i.due_date).slice(0,10)}</td><td>${i.return_date?String(i.return_date).slice(0,10):'—'}</td><td>${i.status}</td><td>₹${money(i.fine_amount)} ${i.status==='Issued'?`<button onclick="returnBook(${i.id})">Return</button>`:''}</td></tr>`));
  $('finesTable').innerHTML=table(['ID','Member','Book','Days late','Amount','Payment'],fines.map(f=>`<tr><td>${f.id}</td><td>${esc(f.member_name)}</td><td>${esc(f.book_title)}</td><td>${f.days_late}</td><td>₹${money(f.amount)}</td><td>${f.paid?'Paid':`<button onclick="payFine(${f.id})">Mark paid</button>`}</td></tr>`));
  dashboard().catch(e=>msg(e.message));
}
$('bookForm').addEventListener('submit',async e=>{e.preventDefault();const d=Object.fromEntries(new FormData(e.target));d.total_copies=Number(d.total_copies);try{await api('/api/books',{method:'POST',body:JSON.stringify(d)});e.target.reset();e.target.elements.category.value='General';await loadAll();msg('Book added.');}catch(x){msg(x.message);}});
$('memberForm').addEventListener('submit',async e=>{e.preventDefault();const d=Object.fromEntries(new FormData(e.target));try{await api('/api/members',{method:'POST',body:JSON.stringify(d)});e.target.reset();await loadAll();msg('Member added.');}catch(x){msg(x.message);}});
$('issueForm').addEventListener('submit',async e=>{e.preventDefault();const d=Object.fromEntries(new FormData(e.target));d.book_id=Number(d.book_id);d.member_id=Number(d.member_id);try{await api('/api/issues',{method:'POST',body:JSON.stringify(d)});e.target.reset();await loadAll();msg('Book issued.');}catch(x){msg(x.message);}});
window.deleteBook=async id=>{if(!confirm('Delete this book?'))return;try{await api('/api/books/'+id,{method:'DELETE'});await loadAll();msg('Book deleted.');}catch(e){msg(e.message);}};
window.deleteMember=async id=>{if(!confirm('Delete this member?'))return;try{await api('/api/members/'+id,{method:'DELETE'});await loadAll();msg('Member deleted.');}catch(e){msg(e.message);}};
window.returnBook=async id=>{try{const r=await api(`/api/issues/${id}/return`,{method:'POST',body:'{}'});await loadAll();msg(`Book returned. Fine: ₹${money(r.fine.amount)}.`);}catch(e){msg(e.message);}};
window.payFine=async id=>{try{await api(`/api/fines/${id}/pay`,{method:'POST',body:'{}'});await loadAll();msg('Fine marked as paid.');}catch(e){msg(e.message);}};
document.querySelectorAll('.tab').forEach(btn=>btn.addEventListener('click',()=>{document.querySelectorAll('.tab').forEach(b=>b.classList.remove('active'));btn.classList.add('active');document.querySelectorAll('.view').forEach(v=>v.classList.add('hidden'));$(btn.dataset.view).classList.remove('hidden');}));
(async()=>{try{await api('/api/health');$('dbStatus').textContent='Neon connected';await loadAll();}catch(e){$('dbStatus').textContent='Database connection error';msg(e.message);}})();
