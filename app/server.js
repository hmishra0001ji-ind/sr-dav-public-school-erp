import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { URL } from 'node:url';
import crypto from 'node:crypto';
import { db, initDb, now, id, hashPassword, verifyPassword, audit, q, get, run, cleanupExpiredSessions } from './db.js';

initDb();
const PORT = process.env.PORT || 3000;
const COOKIE_SECURE = process.env.COOKIE_SECURE === '1' ? '; Secure' : '';
const PUBLIC_DIR = path.join(import.meta.dirname, 'public');

const SCHOOL = {
  name: 'S.R. DAV Public School, Pundag',
  location: 'Pundag, PO-Pundag, Ranchi - 834004, Jharkhand',
  phone: '+91-9264431294',
  email: 'srdavpundag@yahoo.in',
  website: 'https://srdavpundag.org/',
  affiliation: 'CBSE Affiliation No. 3430254 | School Code 66448',
  affNo: '3430254',
  schoolCode: '66448',
  udise: '20140108706',
  principal: 'Dr. Tapas Ghosh',
};

function esc(s='') { return String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function fmtDate(s){ if(!s) return ''; return String(s).slice(0,10); }
function clip(v,max=200){ return String(v||'').trim().slice(0,max); }
function parseBody(req){
  return new Promise((resolve,reject)=>{
    let data=''; req.on('data',c=>{ data+=c; if(data.length>1e6){reject(new Error('Body too large')); req.destroy(); }});
    req.on('end',()=>{ const ct=(req.headers['content-type']||''); if(ct.includes('application/json')){ try{resolve(JSON.parse(data||'{}'));}catch(e){resolve({});} } else { const params=new URLSearchParams(data); const obj={}; for(const [k,v] of params) obj[k]=v; resolve(obj);} });
  });
}
function parseCookies(req){ const out={}; const raw=req.headers.cookie||''; raw.split(';').forEach(p=>{ const i=p.indexOf('='); if(i>0) out[p.slice(0,i).trim()]=decodeURIComponent(p.slice(i+1).trim()); }); return out; }
const SECURITY_HEADERS = {
  'x-content-type-options':'nosniff',
  'x-frame-options':'DENY',
  'referrer-policy':'same-origin',
  'permissions-policy':'geolocation=(), microphone=(), camera=()',
  'content-security-policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; frame-src https://www.google.com https://maps.google.com; script-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
};
function send(res, status, html, headers={}){ const body=Buffer.from(html); res.writeHead(status,{ 'content-type':'text/html; charset=utf-8','content-length':body.length, ...SECURITY_HEADERS, ...headers }); res.end(body); }
function redirect(res, location, headers={}){ res.writeHead(302,{Location:location,...headers}); res.end(); }
function json(res,status,obj){ const body=Buffer.from(JSON.stringify(obj)); res.writeHead(status,{ 'content-type':'application/json','content-length':body.length}); res.end(body); }

function getSession(req){
  const cookies=parseCookies(req); const sid=cookies.sid; if(!sid) return null;
  const sess=get(`SELECT s.*, u.id as uid, u.username,u.name,u.role,u.status as user_status, u.must_change_password FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.id=?`, sid);
  if(!sess) return null;
  if(new Date(sess.expires_at) < new Date() || sess.user_status!=='active') { run(`DELETE FROM sessions WHERE id=?`, sid); return null; }
  return { id:sess.id, csrf:sess.csrf, user:{id:sess.uid, username:sess.username, name:sess.name, role:sess.role, must_change_password:!!sess.must_change_password} };
}
function requireAuth(req,res){ const s=getSession(req); if(!s){ redirect(res,'/login?next='+encodeURIComponent(req.url||'/erp')); return null;} return s; }
function requireRole(session, roles){ return session && roles.includes(session.user.role); }

function layout({title, body, session, flash='', publicPage=false, activePath=''}){
  const user = session?.user;
  const navLink = (href,label,extra='') => {
    const active = activePath === href || (href !== '/' && href !== '/erp' && activePath.startsWith(href));
    const cls = `nav-link${active?' active':''}`;
    const aria = active ? ' aria-current="page"' : '';
    return `<a href="${href}" class="${cls}"${aria} ${extra}>${label}</a>`;
  };
  const role = user?.role || '';
  const staffNav = [];
  const add = (href,label,roles)=>{ if(!roles || roles.includes(role)) staffNav.push(navLink(href,label)); };
  add('/erp','Dashboard',['admin','principal','teacher','accountant','guard','staff']);
  add('/erp/teacher','Teacher Workspace',['admin','principal','teacher']);
  add('/erp/students','Students',['admin','principal','teacher','accountant']);
  add('/erp/attendance','Attendance',['admin','principal','teacher']);
  add('/erp/homework','Homework/Notes',['admin','principal','teacher','accountant']);
  add('/erp/transport','Transport',['admin','principal','guard','teacher']);
  add('/erp/fees','Fees',['admin','principal','accountant']);
  add('/erp/admissions','Admissions',['admin','principal','accountant']);
  add('/erp/contact-messages','Messages',['admin','principal']);
  add('/erp/tickets','Tickets',['admin','principal','teacher','accountant','guard','staff']);
  add('/erp/notices','Notices',['admin','principal','teacher','accountant','guard','staff']);
  add('/erp/reports','Reports',['admin','principal','accountant']);
  add('/erp/notifications','Notifications',['admin','principal']);
  add('/erp/emergency','Emergency',['admin','principal','teacher','guard','staff']);
  add('/erp/staff','Staff',['admin','principal']);
  add('/erp/masters','Masters',['admin','principal']);
  add('/erp/timetable','Timetable',['admin','principal','teacher']);
  add('/erp/exams','Exams',['admin','principal','teacher']);
  add('/erp/certificates','Certificates',['admin','principal','accountant']);
  add('/erp/library','Library',['admin','principal','teacher']);
  add('/erp/assets','Assets',['admin','principal']);
  add('/erp/leaves','Leaves',['admin','principal','teacher','accountant','guard','staff']);
  add('/erp/audit','Audit Log',['admin','principal']);
  add('/erp/users','Users',['admin']);
  staffNav.push(navLink('/erp/change-password','Change Password'));
  staffNav.push(navLink('/','Public Site','style="margin-left:auto"'));
  const nav = publicPage ? `
    ${navLink('/','Home')}
    ${navLink('/about','About')}
    ${navLink('/academics','Academics &amp; Fees')}
    ${navLink('/admission','Admission')}
    ${navLink('/disclosure','Mandatory Disclosure')}
    ${navLink('/gallery','Gallery')}
    ${navLink('/contact','Contact')}
    ${user
      ? navLink((role==='parent'||role==='student')?'/portal':'/erp', (role==='parent'||role==='student')?'My Portal':'ERP Dashboard', 'style="margin-left:auto"')
      : navLink('/login','ERP Login','style="margin-left:auto"')}
  ` : (user && (role==='parent'||role==='student')) ? `
    ${navLink('/portal','My Portal')}
    ${navLink('/','Public Site','style="margin-left:auto"')}
  ` : staffNav.join('');
  const breadcrumb = publicPage ? (() => {
    const map = {'/':'Home','/about':'About','/academics':'Academics & Fees','/admission':'Admission','/disclosure':'Mandatory Disclosure','/contact':'Contact','/gallery':'Gallery','/login':'ERP Login'};
    const label = map[activePath] || title;
    if(!activePath || activePath === '/') return '';
    return `<div class="breadcrumb" aria-label="Breadcrumb"><a href="/">Home</a><span aria-hidden="true">/</span><span>${esc(label)}</span></div>`;
  })() : '';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
  <title>${esc(title)} | ${esc(SCHOOL.name)}</title>
  <style>
    :root{--nav:#0b3d66;--nav2:#083152;--bg:#f5f7fb;--card:#fff;--line:#d9e2ef;--accent:#f6b21a;--accent2:#d97706;--danger:#b42318;--ok:#157347;--muted:#5f7185;--ink:#1d2a39;--focus:#1a73e8;}
    *{box-sizing:border-box} html{scroll-behavior:smooth}
    body{margin:0;font-family:Segoe UI,Arial,sans-serif;background:var(--bg);color:var(--ink);min-height:100vh;display:flex;flex-direction:column;-webkit-font-smoothing:antialiased}
    a{color:#0b5aa2}
    a:focus-visible,button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible,summary:focus-visible{outline:3px solid rgba(246,178,26,.45);outline-offset:2px}
    .skip-link{position:absolute;left:-9999px;top:auto;width:1px;height:1px;overflow:hidden}
    .skip-link:focus{left:12px;top:12px;width:auto;height:auto;padding:10px 14px;background:#fff;color:#0b3d66;border-radius:8px;z-index:9999;box-shadow:0 4px 16px rgba(0,0,0,.18)}
    .top-accent{display:none}
    header{background:linear-gradient(180deg,var(--nav),var(--nav2));color:#fff;padding:18px 20px 10px;box-shadow:0 2px 10px rgba(0,0,0,.10);border-bottom:3px solid rgba(246,178,26,.85)}
    header .top{display:flex;gap:18px;align-items:center;justify-content:space-between;flex-wrap:wrap}
    .brand-wrap{display:flex;gap:14px;align-items:center;min-width:0}
    .logo{width:60px;height:60px;flex:0 0 60px;border-radius:50%;box-shadow:0 0 0 2px rgba(246,178,26,.35);background:#fff}
    .brand{min-width:0}
    .brand h1{margin:0;font-size:clamp(20px,2.4vw,28px);line-height:1.2;font-weight:700;letter-spacing:.01em}
    .meta-badges{margin-top:8px;display:flex;gap:8px;flex-wrap:wrap}
    .meta-badge{display:inline-flex;align-items:center;padding:4px 10px;border-radius:999px;background:rgba(255,255,255,.10);border:1px solid rgba(255,255,255,.16);font-size:12px;color:#edf5ff;line-height:1.3}
    .userbox{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
    .nav-bar{margin-top:14px;display:flex;gap:10px;align-items:flex-start}
    .nav-toggle-input{position:absolute;opacity:0;width:1px;height:1px;pointer-events:none}.nav-toggle{display:none;border:1px solid rgba(255,255,255,.28);background:rgba(255,255,255,.10);color:#fff;padding:10px 12px;border-radius:8px;font:inherit;cursor:pointer;min-height:44px;user-select:none}
    nav{display:flex;gap:8px;flex-wrap:wrap;align-items:center;flex:1}
    nav a.nav-link{color:#eaf2fb;text-decoration:none;padding:10px 4px;margin:0 6px;border-bottom:2px solid transparent;font-size:14px;transition:color .15s,border-color .15s;white-space:nowrap;min-height:42px;display:inline-flex;align-items:center}
    nav a.nav-link:hover{color:#fff;border-bottom-color:rgba(246,178,26,.75)}
    nav a.nav-link.active{color:#fff;border-bottom-color:var(--accent);font-weight:700}
    .wrap{max-width:1200px;margin:22px auto;padding:0 16px;flex:1;width:100%}
    .breadcrumb{font-size:13px;color:var(--muted);margin:2px 0 14px;display:flex;gap:8px;align-items:center;flex-wrap:wrap}
    .breadcrumb a{color:#0b5aa2;text-decoration:none}.breadcrumb a:hover{text-decoration:underline}
    .card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:24px;margin-bottom:18px;box-shadow:0 1px 2px rgba(16,24,40,.03)}
    .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px}
    .stat{padding:16px;border-radius:10px;background:#fff;border:1px solid var(--line)} .stat .n{font-size:28px;font-weight:700;color:var(--nav);font-variant-numeric:tabular-nums}
    table{width:100%;border-collapse:collapse} th,td{padding:10px 8px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top;font-size:14px}
    th{background:#f0f5fb;color:#29445f}
    .btn{display:inline-flex;align-items:center;justify-content:center;padding:10px 14px;border-radius:8px;border:1px solid var(--nav);background:var(--nav);color:#fff;text-decoration:none;cursor:pointer;font-size:14px;font-weight:600;min-height:44px}
    .btn:hover{filter:brightness(1.05)}
    .btn.accent{background:var(--accent);border-color:var(--accent);color:#1a2a3a}
    .btn.alt{background:#fff;color:var(--nav)} .btn.danger{background:var(--danger);border-color:var(--danger)}
    input,select,textarea{width:100%;padding:10px 11px;border:1px solid #bfd0e3;border-radius:8px;font:inherit;background:#fff;color:var(--ink);min-height:44px}
    textarea{min-height:110px}
    label{display:block;margin:10px 0 5px;font-weight:600;font-size:14px;color:#334a61}
    form.inline{display:inline} .row{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}
    .flash{padding:10px 12px;border-radius:8px;margin-bottom:12px;background:#e8f5ee;color:#155724;border:1px solid #b7dfc8}
    .muted{color:var(--muted);font-size:13px}
    .pill{display:inline-block;padding:4px 10px;border-radius:999px;font-size:12px;background:#eef4fb;border:1px solid #d5e3f3;color:#29445f}
    .warn{background:#fff8e6;border:1px solid #f2df9a;padding:10px;border-radius:8px}
    .contact-grid{display:grid;grid-template-columns:1.1fr .9fr;gap:24px}
    .contact-item{display:flex;gap:12px;align-items:flex-start;padding:12px 0;border-bottom:1px solid #edf2f7}
    .contact-item:last-child{border-bottom:none}
    .icon{width:40px;height:40px;border-radius:10px;background:#fff8e1;color:#b7791f;display:flex;align-items:center;justify-content:center;font-size:18px;flex:0 0 40px}
    .label{font-size:12px;color:var(--muted);text-transform:uppercase;letter-spacing:.04em;margin-bottom:4px}
    .value{font-size:15px;color:var(--ink);font-weight:600;line-height:1.55;overflow-wrap:anywhere}
    .map{width:100%;min-height:320px;border:0;border-radius:10px;background:#eef3f8}
    footer{margin-top:30px;background:#102a43;color:#dbe7f3;padding:28px 16px}
    .footer-inner{max-width:1200px;margin:0 auto;display:grid;grid-template-columns:1.5fr 1fr 1fr;gap:24px}
    .footer-inner h4{margin:0 0 10px;color:#fff;font-size:15px}
    .footer-inner a{color:#f6d37a;text-decoration:none} .footer-inner a:hover{text-decoration:underline}
    .footer-bottom{max-width:1200px;margin:18px auto 0;padding-top:14px;border-top:1px solid rgba(255,255,255,.12);font-size:13px;color:#c6d6e6;display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap}
    @media (max-width:900px){.contact-grid,.footer-inner{grid-template-columns:1fr}}
    @media (max-width:760px){
      header{padding:14px 14px 10px}
      .brand h1{font-size:20px}
      .nav-toggle{display:inline-flex;align-items:center;gap:8px}
      .nav-bar{flex-direction:column;align-items:stretch}
      nav{display:none;flex-direction:column;align-items:stretch;width:100%}
      .nav-toggle-input:checked ~ nav{display:flex}
      nav a.nav-link{width:100%;white-space:normal}
      .meta-badge{font-size:11px}
      .card{padding:18px}
    }
    @media print{
      header,.nav-bar,.btn,.no-print,form,iframe.map{display:none !important}
      body{background:#fff}
      .card{box-shadow:none;border:1px solid #ccc}
      a{color:#000;text-decoration:none}
    }
  </style></head><body>
  <a class="skip-link" href="#main-content">Skip to content</a>
  <header><div class="top"><div class="brand-wrap"><img class="logo" src="/public/logo.png" alt="S.R. DAV Public School logo" width="60" height="60"/><div class="brand"><h1>${esc(SCHOOL.name)}</h1><div class="meta-badges" aria-label="School details">
    <span class="meta-badge">${esc(SCHOOL.location)}</span>
    <span class="meta-badge">CBSE Affiliation No. ${esc(SCHOOL.affNo)}</span>
    <span class="meta-badge">School Code ${esc(SCHOOL.schoolCode)}</span>
    <span class="meta-badge">UDISE ${esc(SCHOOL.udise)}</span>
  </div></div></div>
  <div class="userbox">${user?`<span class="pill">${esc(user.name)} (${esc(user.role)})</span> <form class="inline" method="post" action="/logout"><input type="hidden" name="csrf" value="${esc(session.csrf)}"/><button class="btn alt" style="padding:8px 12px;min-height:40px">Logout</button></form>`:`<span class="muted" style="color:#d7e6f5">Authorized school portal</span>`}</div></div>
  <div class="nav-bar"><input type="checkbox" id="nav-toggle" class="nav-toggle-input" /><label for="nav-toggle" class="nav-toggle" aria-label="Open menu"><span aria-hidden="true">☰</span> Menu</label><nav id="main-nav">${nav}</nav></div></header>
  <div class="wrap" id="main-content" tabindex="-1">${breadcrumb}${flash?`<div class="flash">${esc(flash)}</div>`:''}${body}</div>
  <footer>
    <div class="footer-inner">
      <div><h4>${esc(SCHOOL.name)}</h4><div>${esc(SCHOOL.location)}</div><div style="margin-top:8px">Phone: <a href="tel:+919264431294">${esc(SCHOOL.phone)}</a></div><div>Email: <a href="mailto:${esc(SCHOOL.email)}">${esc(SCHOOL.email)}</a></div></div>
      <div><h4>Quick Links</h4><div><a href="/admission">Admission</a></div><div style="margin-top:6px"><a href="/disclosure">Mandatory Disclosure</a></div><div style="margin-top:6px"><a href="/academics">Academics &amp; Fees</a></div><div style="margin-top:6px"><a href="/contact">Contact</a></div></div>
      <div><h4>School Hours</h4><div>Mon - Sat: 8:00 AM - 2:00 PM</div><div style="margin-top:6px">Office: 9:00 AM - 1:00 PM</div><div style="margin-top:6px;color:#c6d6e6">Sunday &amp; public holidays: Closed</div></div>
    </div>
    <div class="footer-bottom"><div>© ${new Date().getFullYear()} ${esc(SCHOOL.name)}. All rights reserved.</div><div>Managed by DAV College Managing Committee</div></div>
  </footer>
  </body></html>`;
}

function pagePublic(title, content, session, flash='', activePath=''){ return layout({title, body:content, session, flash, publicPage:true, activePath}); }
function pageErp(title, content, session, flash='', activePath=''){ return layout({title, body:content, session, flash, publicPage:false, activePath}); }

function requireCsrf(reqSession, body){ return body && body.csrf && body.csrf === reqSession.csrf; }

const rateBuckets = new Map(); // key -> {count, ts}
function allowRate(key, limit, windowMs){
  const nowMs=Date.now(); const item=rateBuckets.get(key)||{count:0,ts:nowMs};
  if(nowMs-item.ts > windowMs){ item.count=0; item.ts=nowMs; }
  item.count++; rateBuckets.set(key,item);
  return item.count <= limit;
}
const allowLogin = (ip)=>allowRate('login:'+ip, 15, 15*60*1000);
const allowPublicInquiry = (ip)=>allowRate('inquiry:'+ip, 10, 10*60*1000);
const allowContact = (ip)=>allowRate('contact:'+ip, 10, 10*60*1000);
function renderLogin(session, msg='', csrfToken=''){
  return pagePublic('Login', `<div class="card" style="max-width:480px;margin:30px auto"><h2>ERP Login</h2>
  <p class="muted">Use your school-issued account. Contact the school admin if you need access.</p>
  ${msg?`<div class="flash" style="background:#fdecea;color:#8a1c1c;border-color:#f5c2c0">${esc(msg)}</div>`:''}
  <form method="post" action="/login"><input type="hidden" name="csrf" value="${esc(csrfToken)}"/>
  <label>Username</label><input name="username" autocomplete="username" required />
  <label>Password</label><input name="password" type="password" autocomplete="current-password" required />
  <div style="margin-top:14px"><button class="btn accent">Login</button></div></form></div>`, session, '', '/login');
}

function dashboard(session){
  const role = session.user.role;
  const today = fmtDate(now());
  const stats = {
    students: get(`SELECT COUNT(*) c FROM students WHERE deleted_at IS NULL`).c,
    staff: get(`SELECT COUNT(*) c FROM staff WHERE status='active'`).c,
    admissions: get(`SELECT COUNT(*) c FROM admissions`).c,
    due: get(`SELECT COALESCE(SUM(net_amount),0) c FROM fee_invoices WHERE deleted_at IS NULL AND status!='paid'`).c,
    collected: get(`SELECT COALESCE(SUM(amount),0) c FROM payments WHERE status='success'`).c,
    openTickets: get(`SELECT COUNT(*) c FROM tickets WHERE deleted_at IS NULL AND status NOT IN ('closed','verified')`).c,
    todayPresent: get(`SELECT COUNT(*) c FROM attendance WHERE date=? AND status='present'`, today).c,
    absencesToday: get(`SELECT COUNT(*) c FROM absence_cases WHERE date=?`, today).c,
    homework: get(`SELECT COUNT(*) c FROM homework`).c,
    notifications: get(`SELECT COUNT(*) c FROM notifications`).c,
    transportLate: get(`SELECT COUNT(*) c FROM bus_trips WHERE trip_date=? AND status='late'`, today).c,
  };
  const recent = q(`SELECT * FROM audit_log ORDER BY created_at DESC LIMIT 8`);
  const notices = q(`SELECT * FROM notices WHERE status='published' ORDER BY published_at DESC LIMIT 5`);
  const roleLabel = {admin:'Admin',principal:'Principal',teacher:'Teacher',accountant:'Accounts',guard:'Guard/Transport',staff:'Staff'}[role] || role;
  const commonCards = `
      <div class="stat"><div class="n">${stats.students}</div><div>Active Students</div></div>
      <div class="stat"><div class="n">${stats.todayPresent}</div><div>Present Today</div></div>
      <div class="stat"><div class="n">${stats.absencesToday}</div><div>Absence Cases Today</div></div>
      <div class="stat"><div class="n">${stats.openTickets}</div><div>Open Tickets</div></div>`;

  let roleCards = '';
  let roleActions = '';
  let roleNote = '';
  if(role === 'teacher'){
    const me = getTeacherForUser(session);
    const myHw = me ? get(`SELECT COUNT(*) c FROM homework WHERE teacher_id=?`, me.id).c : 0;
    const myAssignments = me ? get(`SELECT COUNT(*) c FROM teacher_assignments WHERE teacher_id=?`, me.id).c : 0;
    roleCards = `
      <div class="stat"><div class="n">${myAssignments}</div><div>My Assignments</div></div>
      <div class="stat"><div class="n">${myHw}</div><div>My Homework/Notes</div></div>
      <div class="stat"><div class="n">${stats.homework}</div><div>Total Homework/Notes</div></div>
      <div class="stat"><div class="n">${stats.notifications}</div><div>Parent Alerts Queued</div></div>`;
    roleActions = `<a class="btn accent" href="/erp/teacher">Open Teacher Workspace</a> <a class="btn alt" href="/erp/attendance">Attendance</a> <a class="btn alt" href="/erp/homework">Homework/Notes</a> <a class="btn alt" href="/erp/notices">Notices</a>`;
    roleNote = `Teacher view: mark attendance, post homework/classwork/notes, and view your assigned classes. Admin-only controls are hidden.`;
  } else if(role === 'accountant'){
    roleCards = `
      <div class="stat"><div class="n">₹${Number(stats.collected).toFixed(2)}</div><div>Fee Collected</div></div>
      <div class="stat"><div class="n">₹${Number(stats.due).toFixed(2)}</div><div>Fee Due</div></div>
      <div class="stat"><div class="n">${stats.admissions}</div><div>Admission Inquiries</div></div>
      <div class="stat"><div class="n">${stats.students}</div><div>Active Students</div></div>`;
    roleActions = `<a class="btn accent" href="/erp/fees">Open Fees</a> <a class="btn alt" href="/erp/admissions">Admissions</a> <a class="btn alt" href="/erp/reports">Reports</a> <a class="btn alt" href="/erp/export/payments.csv">Export Payments CSV</a>`;
    roleNote = `Accounts view: fee invoices, receipts, dues, admissions and reports.`;
  } else if(role === 'guard'){
    roleCards = `
      <div class="stat"><div class="n">${stats.transportLate}</div><div>Late Buses Today</div></div>
      <div class="stat"><div class="n">${stats.notifications}</div><div>Alerts Queued</div></div>
      <div class="stat"><div class="n">${stats.openTickets}</div><div>Open Tickets</div></div>
      <div class="stat"><div class="n">${stats.absencesToday}</div><div>Absence Cases Today</div></div>`;
    roleActions = `<a class="btn accent" href="/erp/transport">Open Transport</a> <a class="btn alt" href="/erp/emergency">Emergency</a> <a class="btn alt" href="/erp/tickets">Tickets</a> <a class="btn alt" href="/erp/notices">Notices</a>`;
    roleNote = `Guard/transport view: bus status updates, emergency info, tickets and notices.`;
  } else if(role === 'principal'){
    roleCards = `
      <div class="stat"><div class="n">₹${Number(stats.collected).toFixed(2)}</div><div>Fee Collected</div></div>
      <div class="stat"><div class="n">₹${Number(stats.due).toFixed(2)}</div><div>Fee Due</div></div>
      <div class="stat"><div class="n">${stats.staff}</div><div>Active Staff</div></div>
      <div class="stat"><div class="n">${stats.admissions}</div><div>Admission Inquiries</div></div>`;
    roleActions = `<a class="btn accent" href="/erp/reports">Reports</a> <a class="btn alt" href="/erp/staff">Staff</a> <a class="btn alt" href="/erp/audit">Audit Log</a> <a class="btn alt" href="/erp/notices">Notices</a> <a class="btn alt" href="/erp/emergency">Emergency</a>`;
    roleNote = `Principal view: oversight across academics, fees, staff, transport, safety and audit.`;
  } else { // admin
    roleCards = `
      <div class="stat"><div class="n">₹${Number(stats.collected).toFixed(2)}</div><div>Fee Collected</div></div>
      <div class="stat"><div class="n">₹${Number(stats.due).toFixed(2)}</div><div>Fee Due</div></div>
      <div class="stat"><div class="n">${stats.staff}</div><div>Active Staff</div></div>
      <div class="stat"><div class="n">${stats.admissions}</div><div>Admission Inquiries</div></div>`;
    roleActions = `<a class="btn accent" href="/erp/users">Manage Users</a> <a class="btn alt" href="/erp/staff">Staff</a> <a class="btn alt" href="/erp/reports">Reports</a> <a class="btn alt" href="/erp/export/students.csv">Export Students</a> <a class="btn alt" href="/erp/export/payments.csv">Export Payments</a>
      <form method="post" action="/erp/backup" class="inline" style="display:inline-block;margin-left:4px"><input type="hidden" name="csrf" value="${esc(session.csrf)}"/><button class="btn" type="submit">Create Backup</button></form>`;
    roleNote = `Admin view: full system control, user management, backups, reports and audit.`;
  }

  const recentHtml = (role==='admin' || role==='principal') ? `
    <div class="card" style="margin-top:16px"><h3>Recent Audit Activity</h3>
      <table><tr><th>Time</th><th>User</th><th>Action</th><th>Entity</th></tr>
      ${recent.map(r=>`<tr><td>${esc(fmtDate(r.created_at))} ${esc(String(r.created_at).slice(11,19))}</td><td>${esc(r.actor_name||'')}</td><td>${esc(r.action)}</td><td>${esc(r.entity_type||'')} ${esc(r.entity_id||'')}</td></tr>`).join('') || '<tr><td colspan="4">No activity yet.</td></tr>'}
      </table></div>` : `
    <div class="card" style="margin-top:16px"><h3>Latest Notices</h3><ul>${notices.map(n=>`<li><b>${esc(n.title)}</b> <span class="muted">(${esc(fmtDate(n.published_at))})</span><div>${esc(n.body)}</div></li>`).join('')||'<li>No notices.</li>'}</ul></div>`;

  return pageErp(`${roleLabel} Dashboard`, `
    <div class="card"><h2>${esc(roleLabel)} Dashboard</h2><p class="muted">${esc(roleNote)}</p>
    <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap">${roleActions}</div></div>
    <div class="grid">${commonCards}${roleCards}</div>
    ${recentHtml}
  `, session, '', '/erp');
}

function studentsPage(session, msg=''){
  const rows=q(`SELECT * FROM students WHERE deleted_at IS NULL ORDER BY class_name, section, name`);
  return pageErp('Students', `<div class="card"><h2>Students (Master Record)</h2><p class="muted">L1 record: student master. Soft delete enabled; audit logged. <a href="/erp/export/students.csv">Export CSV</a></p>${msg?`<div class="flash">${esc(msg)}</div>`:''}
  ${can(session,['admin','principal','teacher','accountant'])?`<details ${rows.length===0?'open':''}><summary class="btn alt">Add Student</summary>
  <form method="post" action="/erp/students/create" style="margin-top:12px"><input type="hidden" name="csrf" value="${esc(session.csrf)}"/>
    <div class="row"><div><label>Admission No*</label><input name="admission_no" required /></div><div><label>Name*</label><input name="name" required /></div>
    <div><label>Class*</label><input name="class_name" required placeholder="e.g. VI" /></div><div><label>Section*</label><input name="section" required placeholder="A" /></div>
    <div><label>DOB</label><input name="dob" type="date" /></div><div><label>Guardian Name</label><input name="guardian_name" /></div>
    <div><label>Guardian Phone</label><input name="guardian_phone" /></div><div><label>Status</label><select name="status"><option>active</option><option>inactive</option></select></div></div>
    <label>Address</label><textarea name="address" rows="2"></textarea><div style="margin-top:10px"><button class="btn">Save Student</button></div></form></details>`:''}
  </div>
  <div class="card"><table><tr><th>Admission No</th><th>Name</th><th>Class</th><th>Guardian</th><th>Phone</th><th>Status</th><th>Action</th></tr>
  ${rows.map(r=>`<tr><td>${esc(r.admission_no)}</td><td>${esc(r.name)}</td><td>${esc(r.class_name)}-${esc(r.section)}</td><td>${esc(r.guardian_name||'')}</td><td>${esc(r.guardian_phone||'')}</td><td><span class="pill">${esc(r.status)}</span></td>
  <td>${can(session,['admin','principal'])?`<form class="inline" method="post" action="/erp/students/delete" onsubmit="return confirm('Soft delete this student?')"><input type="hidden" name="csrf" value="${esc(session.csrf)}"/><input type="hidden" name="id" value="${esc(r.id)}"/><button class="btn danger">Delete</button></form>`:''}</td></tr>`).join('') || '<tr><td colspan="7">No students.</td></tr>'}
  </table></div>`, session);
}

function can(session, roles){ return !!session && roles.includes(session.user.role); }

function attendancePage(session, msg=''){
  const students=q(`SELECT id,admission_no,name,class_name,section FROM students WHERE deleted_at IS NULL ORDER BY class_name,section,name`);
  const rows=q(`SELECT a.*, s.name student_name, s.admission_no FROM attendance a JOIN students s ON s.id=a.student_id ORDER BY a.date DESC LIMIT 200`);
  const canMark = can(session,['admin','principal','teacher']);
  const markForm = canMark ? `<form method="post" action="/erp/attendance/mark"><input type="hidden" name="csrf" value="${esc(session.csrf)}"/><div class="row">
    <div><label>Student</label><select name="student_id">${students.map(s=>`<option value="${esc(s.id)}">${esc(s.admission_no)} - ${esc(s.name)} (${esc(s.class_name)}-${esc(s.section)})</option>`).join('')}</select></div>
    <div><label>Date</label><input type="date" name="date" value="${esc(fmtDate(now()))}" required/></div>
    <div><label>Status</label><select name="status"><option>present</option><option>absent</option><option>late</option><option>leave</option></select></div>
  </div><label>Remarks</label><input name="remarks"/><div style="margin-top:10px"><button class="btn">Mark Attendance</button></div></form>` : `<p class="muted">You have read-only access. Teachers should use Teacher Workspace for class/period attendance.</p>`;
  return pageErp('Attendance', `<div class="card"><h2>Attendance</h2><p class="muted">Daily attendance records.</p>${msg?`<div class="flash">${esc(msg)}</div>`:''}
  ${markForm}</div>
  <div class="card"><table><tr><th>Date</th><th>Admission No</th><th>Student</th><th>Status</th><th>Remarks</th></tr>
  ${rows.map(r=>`<tr><td>${esc(r.date)}</td><td>${esc(r.admission_no)}</td><td>${esc(r.student_name)}</td><td>${esc(r.status)}</td><td>${esc(r.remarks||'')}</td></tr>`).join('')||'<tr><td colspan="5">No records.</td></tr>'}</table></div>`, session, '', '/erp/attendance');
}

function feesPage(session, msg=''){
  const students=q(`SELECT id,admission_no,name,class_name,section FROM students WHERE deleted_at IS NULL ORDER BY name`);
  const invoices=q(`SELECT i.*, s.name student_name, s.admission_no FROM fee_invoices i JOIN students s ON s.id=i.student_id WHERE i.deleted_at IS NULL ORDER BY i.created_at DESC LIMIT 100`);
  const payments=q(`SELECT p.*, s.name student_name, i.invoice_no FROM payments p JOIN students s ON s.id=p.student_id JOIN fee_invoices i ON i.id=p.invoice_id ORDER BY p.received_at DESC LIMIT 100`);
  return pageErp('Fees', `<div class="card"><h2>Fees (Finance Process)</h2><p class="muted">Hardened: separate invoice/payment/receipt records, idempotency key, no hard delete, audit log, server-side role check.</p>${msg?`<div class="flash">${esc(msg)}</div>`:''}
  <details open><summary class="btn alt">Create Invoice</summary><form method="post" action="/erp/fees/invoice" style="margin-top:10px"><input type="hidden" name="csrf" value="${esc(session.csrf)}"/>
  <div class="row"><div><label>Student</label><select name="student_id">${students.map(s=>`<option value="${esc(s.id)}">${esc(s.admission_no)} - ${esc(s.name)}</option>`).join('')}</select></div>
  <div><label>Session</label><input name="session_name" value="2026-27" required/></div><div><label>Month/Head</label><input name="month_name" value="April" required/></div>
  <div><label>Due Date</label><input type="date" name="due_date"/></div><div><label>Amount (Rs)</label><input name="amount_due" type="number" step="0.01" required/></div>
  <div><label>Discount (Rs)</label><input name="discount" type="number" step="0.01" value="0"/></div></div><div style="margin-top:10px"><button class="btn">Create Invoice</button></div></form></details></div>
  <div class="card"><h3>Invoices</h3><table><tr><th>Invoice</th><th>Student</th><th>Session</th><th>Month</th><th>Net</th><th>Status</th><th>Action</th></tr>
  ${invoices.map(i=>`<tr><td>${esc(i.invoice_no)}</td><td>${esc(i.student_name)} (${esc(i.admission_no)})</td><td>${esc(i.session_name)}</td><td>${esc(i.month_name)}</td><td>₹${Number(i.net_amount).toFixed(2)}</td><td>${esc(i.status)}</td>
  <td>${i.status!=='paid'?`<form class="inline" method="post" action="/erp/fees/pay"><input type="hidden" name="csrf" value="${esc(session.csrf)}"/><input type="hidden" name="invoice_id" value="${esc(i.id)}"/><input type="hidden" name="idempotency_key" value="${esc(id('paykey_'))}"/><select name="mode" style="width:auto"><option>Cash</option><option>UPI</option><option>Cheque</option><option>Online</option></select> <input name="reference" placeholder="Ref/UTR" style="width:130px"/> <button class="btn">Receive Payment</button></form>`:'-'}</td></tr>`).join('')||'<tr><td colspan="7">No invoices.</td></tr>'}</table></div>
  <div class="card"><h3>Receipts / Payments <a class="btn alt" href="/erp/export/payments.csv" style="margin-left:8px">Export CSV</a></h3><table><tr><th>Receipt</th><th>Invoice</th><th>Student</th><th>Amount</th><th>Mode</th><th>Ref</th><th>Date</th></tr>
  ${payments.map(p=>`<tr><td>${esc(p.receipt_no)}</td><td>${esc(p.invoice_no)}</td><td>${esc(p.student_name)}</td><td>₹${Number(p.amount).toFixed(2)}</td><td>${esc(p.mode)}</td><td>${esc(p.reference||'')}</td><td>${esc(fmtDate(p.received_at))}</td></tr>`).join('')||'<tr><td colspan="7">No payments.</td></tr>'}</table></div>`, session);
}

function ticketsPage(session, msg=''){
  const rows=q(`SELECT * FROM tickets WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 100`);
  return pageErp('Tickets / Maintenance', `<div class="card"><h2>Maintenance Tickets (Process + Coordination)</h2><p class="muted">Use for electricity, plumbing, civil, IT, housekeeping, transport issues. Status flow: reported → assigned → in_progress → resolved → verified → closed.</p>${msg?`<div class="flash">${esc(msg)}</div>`:''}
  <form method="post" action="/erp/tickets/create"><input type="hidden" name="csrf" value="${esc(session.csrf)}"/>
  <div class="row"><div><label>Category</label><select name="category"><option>Electrical</option><option>Plumbing</option><option>Civil</option><option>IT</option><option>Housekeeping</option><option>Transport</option><option>Security</option><option>Other</option></select></div>
  <div><label>Priority</label><select name="priority"><option>low</option><option selected>medium</option><option>high</option><option>critical</option></select></div>
  <div><label>Location</label><input name="location" required placeholder="Block/Floor/Room"/></div><div><label>Asset Tag (optional)</label><input name="asset_tag"/></div></div>
  <label>Issue Title</label><input name="title" required placeholder="e.g. Classroom fan not working"/>
  <label>Description</label><textarea name="description" rows="2"></textarea><div style="margin-top:10px"><button class="btn">Create Ticket</button></div></form></div>
  <div class="card"><table><tr><th>Ticket</th><th>Category</th><th>Location</th><th>Issue</th><th>Priority</th><th>Status</th><th>Update</th></tr>
  ${rows.map(t=>`<tr><td>${esc(t.ticket_no)}</td><td>${esc(t.category)}</td><td>${esc(t.location)}</td><td><b>${esc(t.title)}</b><div class="muted">${esc(t.description||'')}</div></td><td>${esc(t.priority)}</td><td>${esc(t.status)}</td>
  <td>${can(session,['admin','principal','teacher','accountant'])?`<form method="post" action="/erp/tickets/status" class="inline"><input type="hidden" name="csrf" value="${esc(session.csrf)}"/><input type="hidden" name="id" value="${esc(t.id)}"/>
  <select name="status" style="width:auto"><option ${t.status==='reported'?'selected':''}>reported</option><option ${t.status==='assigned'?'selected':''}>assigned</option><option ${t.status==='in_progress'?'selected':''}>in_progress</option><option ${t.status==='resolved'?'selected':''}>resolved</option><option ${t.status==='verified'?'selected':''}>verified</option><option ${t.status==='closed'?'selected':''}>closed</option></select>
  <button class="btn alt">Save</button></form>`:'<span class="muted">View only</span>'}</td></tr>`).join('')||'<tr><td colspan="7">No tickets.</td></tr>'}</table></div>`, session, '', '/erp/tickets');
}

function contactMessagesPage(session,msg=''){
  const rows=q(`SELECT * FROM contact_messages ORDER BY created_at DESC LIMIT 200`);
  return pageErp('Contact Messages', `<div class="card"><h2>Contact Messages / Inbox</h2><p class="muted">Messages submitted from the public Contact page.</p>${msg?`<div class="flash">${esc(msg)}</div>`:''}</div>
  <div class="card"><table><tr><th>Time</th><th>Name</th><th>Phone</th><th>Message</th><th>Status</th><th>Update</th></tr>
  ${rows.map(r=>`<tr><td>${esc(String(r.created_at||'').slice(0,19).replace('T',' '))}</td><td>${esc(r.name||'')}</td><td><a href="tel:${esc(String(r.phone||'').replace(/[^+\d]/g,''))}">${esc(r.phone||'')}</a></td><td>${esc(r.message||'')}</td><td>${esc(r.status||'new')}</td>
  <td><form method="post" action="/erp/contact-messages/status" class="inline"><input type="hidden" name="csrf" value="${esc(session.csrf)}"/><input type="hidden" name="id" value="${esc(r.id)}"/><select name="status" style="width:auto"><option ${r.status==='new'?'selected':''}>new</option><option ${r.status==='called'?'selected':''}>called</option><option ${r.status==='closed'?'selected':''}>closed</option></select> <button class="btn alt">Save</button></form></td></tr>`).join('')||'<tr><td colspan="6">No messages.</td></tr>'}</table></div>`, session, '', '/erp/contact-messages');
}

function admissionsPage(session,msg=''){
  const rows=q(`SELECT * FROM admissions ORDER BY created_at DESC LIMIT 100`);
  return pageErp('Admissions', `<div class="card"><h2>Admissions / Inquiry (Process)</h2>${msg?`<div class="flash">${esc(msg)}</div>`:''}
  <form method="post" action="/erp/admissions/create"><input type="hidden" name="csrf" value="${esc(session.csrf)}"/>
  <div class="row"><div><label>Student Name</label><input name="student_name" required/></div><div><label>Class Applied</label><input name="class_applied" required/></div>
  <div><label>Guardian Name</label><input name="guardian_name"/></div><div><label>Phone</label><input name="phone"/></div></div>
  <label>Address/Notes</label><textarea name="notes" rows="2"></textarea><div style="margin-top:10px"><button class="btn">Save Inquiry</button></div></form></div>
  <div class="card"><table><tr><th>Inquiry No</th><th>Student</th><th>Class</th><th>Guardian</th><th>Phone</th><th>Status</th><th>Update</th></tr>
  ${rows.map(r=>`<tr><td>${esc(r.inquiry_no)}</td><td>${esc(r.student_name)}</td><td>${esc(r.class_applied)}</td><td>${esc(r.guardian_name||'')}</td><td>${esc(r.phone||'')}</td><td>${esc(r.status)}</td>
  <td><form method="post" action="/erp/admissions/status" class="inline"><input type="hidden" name="csrf" value="${esc(session.csrf)}"/><input type="hidden" name="id" value="${esc(r.id)}"/>
  <select name="status" style="width:auto"><option ${r.status==='inquiry'?'selected':''}>inquiry</option><option ${r.status==='applied'?'selected':''}>applied</option><option ${r.status==='verified'?'selected':''}>verified</option><option ${r.status==='approved'?'selected':''}>approved</option><option ${r.status==='rejected'?'selected':''}>rejected</option><option ${r.status==='enrolled'?'selected':''}>enrolled</option></select>
  <button class="btn alt">Save</button></form></td></tr>`).join('')||'<tr><td colspan="7">No inquiries.</td></tr>'}</table></div>`, session);
}

function noticesPage(session,msg=''){
  const rows=q(`SELECT * FROM notices ORDER BY published_at DESC LIMIT 100`);
  return pageErp('Notices', `<div class="card"><h2>Notices / Communication</h2>${msg?`<div class="flash">${esc(msg)}</div>`:''}
  ${can(session,['admin','principal'])?`<form method="post" action="/erp/notices/create"><input type="hidden" name="csrf" value="${esc(session.csrf)}"/>
  <label>Title</label><input name="title" required/><label>Audience</label><select name="audience"><option>all</option><option>students</option><option>parents</option><option>staff</option><option>public</option></select>
  <label>Body</label><textarea name="body" rows="3" required></textarea><div style="margin-top:10px"><button class="btn">Publish Notice</button></div></form>`:'<p class="muted">Only admin/principal can publish notices.</p>'}</div>
  <div class="card"><table><tr><th>Date</th><th>Audience</th><th>Title</th><th>Body</th></tr>
  ${rows.map(n=>`<tr><td>${esc(fmtDate(n.published_at))}</td><td>${esc(n.audience)}</td><td>${esc(n.title)}</td><td>${esc(n.body)}</td></tr>`).join('')||'<tr><td colspan="4">No notices.</td></tr>'}</table></div>`, session);
}

function auditPage(session){
  const rows=q(`SELECT * FROM audit_log ORDER BY created_at DESC LIMIT 200`);
  return pageErp('Audit Log', `<div class="card"><h2>Audit Log (Control & Reliability)</h2><p class="muted">Append-only log. Tracks who changed what.</p>
  <table><tr><th>Time</th><th>User</th><th>Action</th><th>Entity</th><th>Old</th><th>New</th><th>Reason</th></tr>
  ${rows.map(r=>`<tr><td>${esc(String(r.created_at).replace('T',' ').slice(0,19))}</td><td>${esc(r.actor_name||'')}</td><td>${esc(r.action)}</td><td>${esc(r.entity_type||'')} ${esc(r.entity_id||'')}</td><td><small>${esc((r.old_value||'').slice(0,80))}</small></td><td><small>${esc((r.new_value||'').slice(0,80))}</small></td><td>${esc(r.reason||'')}</td></tr>`).join('')||'<tr><td colspan="7">No audit entries.</td></tr>'}</table></div>`, session);
}

function usersPage(session,msg=''){
  const rows=q(`SELECT id,username,name,role,email,phone,status,created_at FROM users WHERE deleted_at IS NULL ORDER BY role,name`);
  return pageErp('Users / Roles', `<div class="card"><h2>Users & Roles (RBAC)</h2><p class="muted">Admin creates real staff/parent/student users here. Password must be changed on first login.</p>${msg?`<div class="flash">${esc(msg)}</div>`:''}
  <details open><summary class="btn alt">Create User</summary>
  <form method="post" action="/erp/users/create" style="margin-top:12px"><input type="hidden" name="csrf" value="${esc(session.csrf)}"/>
    <div class="row"><div><label>Name</label><input name="name" required/></div><div><label>Username</label><input name="username" required/></div>
    <div><label>Role</label><select name="role"><option value="teacher">Teacher</option><option value="principal">Principal</option><option value="accountant">Accounts</option><option value="guard">Guard</option><option value="admin">Admin</option><option value="parent">Parent</option><option value="student">Student</option></select></div>
    <div><label>Phone</label><input name="phone"/></div><div><label>Email</label><input name="email"/></div><div><label>Temp Password</label><input name="password" type="password" required minlength="8"/></div></div>
    <div style="margin-top:10px"><button class="btn">Create User</button></div></form></details></div>
  <details><summary class="btn alt">Link Parent/Student User to Student</summary>
  <form method="post" action="/erp/users/map-student" style="margin-top:12px"><input type="hidden" name="csrf" value="${esc(session.csrf)}"/>
    <div class="row"><div><label>User</label><select name="user_id">${rows.filter(u=>['parent','student'].includes(u.role)).map(u=>`<option value="${esc(u.id)}">${esc(u.name)} (${esc(u.username)} / ${esc(u.role)})</option>`).join('')}</select></div>
    <div><label>Student</label><select name="student_id">${q(`SELECT id,admission_no,name,class_name,section FROM students WHERE deleted_at IS NULL ORDER BY class_name,section,name`).map(st=>`<option value="${esc(st.id)}">${esc(st.admission_no)} - ${esc(st.name)} (${esc(st.class_name)}-${esc(st.section)})</option>`).join('')}</select></div>
    <div><label>Relation</label><select name="relation"><option value="parent">parent</option><option value="student">student</option><option value="guardian">guardian</option></select></div></div>
    <div style="margin-top:10px"><button class="btn">Link Account</button></div></form></details></div>
  <div class="card"><table><tr><th>Name</th><th>Username</th><th>Role</th><th>Email</th><th>Status</th><th>Reset Password</th></tr>
  ${rows.map(u=>`<tr><td>${esc(u.name)}</td><td>${esc(u.username)}</td><td>${esc(u.role)}</td><td>${esc(u.email||'')}</td><td>${esc(u.status)}</td>
  <td><form method="post" action="/erp/users/reset-password" class="inline"><input type="hidden" name="csrf" value="${esc(session.csrf)}"/><input type="hidden" name="id" value="${esc(u.id)}"/><input name="new_password" type="password" placeholder="New password" required style="width:160px"/><button class="btn alt">Reset</button></form></td></tr>`).join('')}</table></div>`, session);
}

function getTeacherForUser(session){
  const byUser = get(`SELECT t.* FROM teachers t WHERE t.user_id=?`, session.user.id);
  if (byUser) return byUser;
  // fallback by matching username/email to staff/teacher record name is unsafe; require admin mapping
  return null;
}
function teacherPage(session,msg=''){
  const teacher=getTeacherForUser(session);
  const assigns=q(`SELECT ta.*, s.name subject_name FROM teacher_assignments ta JOIN subjects s ON s.id=ta.subject_id WHERE ta.teacher_id=? ORDER BY ta.class_name,ta.section`, teacher?.id||'');
  const homework=q(`SELECT h.*, s.name subject_name FROM homework h JOIN subjects s ON s.id=h.subject_id WHERE h.teacher_id=? ORDER BY h.created_at DESC LIMIT 20`, teacher?.id||'');
  return pageErp('Teacher Workspace', `<div class="card"><h2>Teacher Workspace (Paperless)</h2><p class="muted">Teacher: <b>${esc(teacher?.name||session.user.name)}</b>. Yahan se attendance, homework/classwork/notes/assignment, aur absent reason handle hota hai.</p>${msg?`<div class="flash">${esc(msg)}</div>`:''}</div>
  <div class="card"><h3>My Class Assignments</h3><table><tr><th>Class</th><th>Subject</th><th>Period</th><th>Action</th></tr>
  ${assigns.map(a=>`<tr><td>${esc(a.class_name)}-${esc(a.section)}</td><td>${esc(a.subject_name)}</td><td>${esc(a.period_name||'')}</td><td><a class="btn" href="/erp/attendance/class?assignment_id=${encodeURIComponent(a.id)}">Mark Attendance</a></td></tr>`).join('')||'<tr><td colspan="4">No assignments. Ask admin to add teacher assignments.</td></tr>'}</table></div>
  <div class="card"><h3>Post Homework / Classwork / Notes / Assignment</h3>
  <form method="post" action="/erp/homework/create"><input type="hidden" name="csrf" value="${esc(session.csrf)}"/>
    <div class="row"><div><label>Assignment</label><select name="assignment_id" required>${assigns.map(a=>`<option value="${esc(a.id)}">${esc(a.class_name)}-${esc(a.section)} / ${esc(a.subject_name)}</option>`).join('')}</select></div>
    <div><label>Type</label><select name="type"><option>Homework</option><option>Classwork</option><option>Notes</option><option>Assignment</option></select></div>
    <div><label>Due Date</label><input type="date" name="due_date"/></div></div>
    <label>Title</label><input name="title" required placeholder="e.g. Hindi Chapter 3 questions"/>
    <label>Description / Notes</label><textarea name="description" rows="3" placeholder="Classwork/homework details"></textarea>
    <div style="margin-top:10px"><button class="btn">Publish</button></div></form></div>
  <div class="card"><h3>Recent Homework/Notes</h3><table><tr><th>Date</th><th>Class</th><th>Type</th><th>Title</th><th>Due</th></tr>
  ${homework.map(h=>`<tr><td>${esc(fmtDate(h.created_at))}</td><td>${esc(h.class_name)}-${esc(h.section)} (${esc(h.subject_name)})</td><td>${esc(h.type)}</td><td>${esc(h.title)}<div class="muted">${esc(h.description||'')}</div></td><td>${esc(h.due_date||'')}</td></tr>`).join('')||'<tr><td colspan="5">No homework yet.</td></tr>'}</table></div>`, session);
}

function classAttendancePage(session, assignmentId, msg=''){
  const a=get(`SELECT ta.*, s.name subject_name, t.name teacher_name FROM teacher_assignments ta JOIN subjects s ON s.id=ta.subject_id JOIN teachers t ON t.id=ta.teacher_id WHERE ta.id=?`, assignmentId);
  if(!a) return pageErp('Attendance','<div class="card">Assignment not found.</div>',session);
  if(session.user.role==='teacher'){ const me=getTeacherForUser(session); if(!me || me.id !== a.teacher_id) return pageErp('Forbidden','<div class="card">Access denied for this assignment.</div>',session); }
  const students=q(`SELECT * FROM students WHERE deleted_at IS NULL AND class_name=? AND section=? ORDER BY name`, a.class_name, a.section);
  const today=fmtDate(now());
  const rows=students.map(st=>`<tr><td>${esc(st.admission_no)}</td><td>${esc(st.name)}</td>
    <td><select name="status_${esc(st.id)}"><option value="present">Present</option><option value="absent">Absent</option><option value="late">Late</option><option value="leave">Leave</option></select></td>
    <td><select name="reason_${esc(st.id)}"><option value="">-</option><option>Home</option><option>Sick</option><option>Bus missed</option><option>Bus late</option><option>On leave</option><option>School activity</option><option>Unknown</option></select></td>
    <td><input name="remark_${esc(st.id)}" placeholder="optional note / bus delay etc"/></td></tr>`).join('');
  return pageErp('Mark Class Attendance', `<div class="card"><h2>Mark Attendance (Class/Period)</h2>
  <p class="muted">Class: <b>${esc(a.class_name)}-${esc(a.section)}</b> | Subject: <b>${esc(a.subject_name)}</b> | Teacher: ${esc(a.teacher_name)} | Period: ${esc(a.period_name||'-')}</p>
  ${msg?`<div class="flash">${esc(msg)}</div>`:''}
  <form method="post" action="/erp/attendance/class"><input type="hidden" name="csrf" value="${esc(session.csrf)}"/><input type="hidden" name="assignment_id" value="${esc(a.id)}"/>
  <div class="row"><div><label>Date</label><input type="date" name="date" value="${today}" required/></div><div><label>Period</label><input name="period_name" value="${esc(a.period_name||'Period 1')}"/></div></div>
  <table style="margin-top:10px"><tr><th>Admission</th><th>Student</th><th>Status</th><th>Absent Reason</th><th>Remark</th></tr>${rows||'<tr><td colspan="5">No students in this class.</td></tr>'}</table>
  <div style="margin-top:10px"><button class="btn">Submit Attendance</button></div></form></div>`, session);
}

function homeworkPage(session,msg=''){
  const rows=q(`SELECT h.*, s.name subject_name FROM homework h JOIN subjects s ON s.id=h.subject_id ORDER BY h.created_at DESC LIMIT 100`);
  return pageErp('Homework / Notes', `<div class="card"><h2>Homework / Classwork / Notes / Assignments</h2>${msg?`<div class="flash">${esc(msg)}</div>`:''}
  <p class="muted">Teachers post work here. Parents/students see this in portal (and SMS/app notification can be queued).</p></div>
  <div class="card"><table><tr><th>Date</th><th>Class</th><th>Subject</th><th>Type</th><th>Title</th><th>Due</th><th>Teacher</th></tr>
  ${rows.map(h=>`<tr><td>${esc(fmtDate(h.created_at))}</td><td>${esc(h.class_name)}-${esc(h.section)}</td><td>${esc(h.subject_name)}</td><td>${esc(h.type)}</td><td>${esc(h.title)}<div class="muted">${esc(h.description||'')}</div></td><td>${esc(h.due_date||'')}</td><td>${esc(h.teacher_name||'')}</td></tr>`).join('')||'<tr><td colspan="7">No records.</td></tr>'}</table></div>`, session);
}

function notificationsPage(session,msg=''){
  const rows=q(`SELECT n.*, st.name student_name FROM notifications n LEFT JOIN students st ON st.id=n.student_id ORDER BY n.created_at DESC LIMIT 200`);
  const queued = rows.filter(n=> (n.status||'queued')==='queued').length;
  return pageErp('Notifications / SMS Log', `<div class="card"><h2>Notifications / SMS Log</h2><p class="muted">Notification outbox for parent alerts (absence, homework, transport). Demo mode: you can simulate sending queued SMS/WhatsApp notifications.</p>${msg?`<div class="flash">${esc(msg)}</div>`:''}
  <div style="display:flex;gap:10px;flex-wrap:wrap;margin:10px 0"><form method="post" action="/erp/notifications/send-demo" class="inline"><input type="hidden" name="csrf" value="${esc(session.csrf)}"/><button class="btn" type="submit">Send Queued (Demo)</button></form><span class="pill">Queued: ${queued}</span></div>
  <details style="margin:10px 0"><summary class="btn alt">Create Demo SMS</summary>
    <form method="post" action="/erp/notifications/create-demo" style="margin-top:10px"><input type="hidden" name="csrf" value="${esc(session.csrf)}"/>
      <div class="row"><div><label>To (name/phone)</label><input name="recipient" placeholder="Parent name / 98xxxxxxxx" required/></div><div><label>Channel</label><select name="channel"><option>sms</option><option>whatsapp</option><option>app</option></select></div></div>
      <label>Message</label><textarea name="message" required placeholder="Demo message..."></textarea>
      <div style="margin-top:10px"><button class="btn">Queue Demo Notification</button></div>
    </form>
  </details>
  <table><tr><th>Time</th><th>Channel</th><th>To</th><th>Student</th><th>Message</th><th>Status</th></tr>
  ${rows.map(n=>`<tr><td>${esc(String(n.created_at||'').slice(0,19).replace('T',' '))}</td><td>${esc(n.channel||'')}</td><td>${esc(n.recipient||n.to_phone||'')}</td><td>${esc(n.student_name||'')}</td><td>${esc(n.message||n.body||'')}</td><td><span class="pill">${esc(n.status||'queued')}</span></td></tr>`).join('')||'<tr><td colspan="6">No notifications.</td></tr>'}</table></div>`, session, '', '/erp/notifications');
}

function staffPage(session,msg=''){
  const rows=q(`SELECT * FROM staff WHERE status!='deleted' ORDER BY name`);
  return pageErp('Staff Management', `<div class="card"><h2>Staff Management</h2><p class="muted">Teaching and non-teaching staff records. Link staff users from Users page for role-based login.</p>${msg?`<div class="flash">${esc(msg)}</div>`:''}</div>
  ${can(session,['admin','principal'])?`<details ${rows.length===0?'open':''}><summary class="btn alt">Add Staff</summary>
  <form method="post" action="/erp/staff/create" style="margin-top:12px"><input type="hidden" name="csrf" value="${esc(session.csrf)}"/>
    <div class="row"><div><label>Name</label><input name="name" required/></div><div><label>Role</label><select name="role"><option>Teacher</option><option>Accountant</option><option>Principal</option><option>Guard</option><option>Office Staff</option><option>Librarian</option><option>Driver</option></select></div><div><label>Phone</label><input name="phone"/></div></div>
    <div class="row"><div><label>Email</label><input name="email" type="email"/></div><div><label>Qualification</label><input name="qualification"/></div><div><label>Status</label><select name="status"><option>active</option><option>inactive</option></select></div></div>
    <div style="margin-top:10px"><button class="btn">Save Staff</button></div>
  </form></details>`:''}
  <div class="card"><table><tr><th>Name</th><th>Role</th><th>Phone</th><th>Email</th><th>Qualification</th><th>Status</th></tr>
  ${rows.map(r=>`<tr><td>${esc(r.name)}</td><td>${esc(r.role||'')}</td><td>${esc(r.phone||'')}</td><td>${esc(r.email||'')}</td><td>${esc(r.qualification||'')}</td><td><span class="pill">${esc(r.status||'active')}</span></td></tr>`).join('')||'<tr><td colspan="6">No staff records.</td></tr>'}</table></div>`, session, '', '/erp/staff');
}

function emergencyPage(session,msg=''){
  const contacts = [
    {label:'School Office', value:SCHOOL.phone, href:`tel:${SCHOOL.phone.replace(/[^+\d]/g,'')}`},
    {label:'School Email', value:SCHOOL.email, href:`mailto:${SCHOOL.email}`},
    {label:'Principal', value:SCHOOL.principal, href:''},
    {label:'Police (Emergency)', value:'112 / 100', href:'tel:112'},
    {label:'Ambulance', value:'108', href:'tel:108'},
    {label:'Fire', value:'101', href:'tel:101'},
    {label:'Child Helpline', value:'1098', href:'tel:1098'},
  ];
  const recent = q(`SELECT * FROM tickets WHERE (category='emergency' OR priority='high' OR category='safety' OR category='medical') AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 20`);
  return pageErp('Emergency & Safety', `<div class="card"><h2>Emergency & Safety</h2><p class="muted">Emergency contacts and high-priority incidents. For real incidents, contact authorities immediately and log the ticket.</p>${msg?`<div class="flash">${esc(msg)}</div>`:''}</div>
  <div class="grid">${contacts.map(c=>`<div class="stat"><div class="label">${esc(c.label)}</div><div class="value" style="margin-top:6px">${c.href?`<a href="${esc(c.href)}">${esc(c.value)}</a>`:esc(c.value)}</div></div>`).join('')}</div>
  <div class="card" style="margin-top:16px"><h3>Log Emergency / Safety Ticket</h3>
    <form method="post" action="/erp/tickets/create"><input type="hidden" name="csrf" value="${esc(session.csrf)}"/>
      <div class="row"><div><label>Title</label><input name="title" required placeholder="Emergency / safety issue"/></div>
      <div><label>Category</label><select name="category"><option value="emergency">Emergency</option><option value="safety">Safety</option><option value="transport">Transport</option><option value="medical">Medical</option></select></div>
      <div><label>Priority</label><select name="priority"><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></select></div></div>
      <div class="row"><div><label>Location</label><input name="location" required placeholder="Gate / Classroom / Bus / Campus area"/></div></div>
      <label>Details</label><textarea name="description" required placeholder="What happened, who is involved, immediate action taken"></textarea>
      <div style="margin-top:10px"><button class="btn danger">Log Emergency Ticket</button></div>
    </form></div>
  <div class="card"><h3>Recent Emergency / High Priority Tickets</h3><table><tr><th>Time</th><th>Category</th><th>Priority</th><th>Status</th><th>Message</th></tr>
  ${recent.map(t=>`<tr><td>${esc(fmtDate(t.created_at))}</td><td>${esc(t.category)}</td><td>${esc(t.priority||'')}</td><td>${esc(t.status)}</td><td>${esc(t.message||'')}</td></tr>`).join('')||'<tr><td colspan="5">No emergency tickets.</td></tr>'}</table></div>`, session, '', '/erp/emergency');
}

function transportPage(session,msg=''){
  const routes=q(`SELECT * FROM bus_routes ORDER BY route_name`);
  const trips=q(`SELECT t.*, r.route_name, r.bus_no FROM bus_trips t JOIN bus_routes r ON r.id=t.route_id ORDER BY t.updated_at DESC LIMIT 100`);
  return pageErp('Transport', `<div class="card"><h2>Transport / Bus Monitoring</h2><p class="muted">Bus late/missed/breakdown status yahan update hota hai. Absence reason me bus status link hota hai.</p>${msg?`<div class="flash">${esc(msg)}</div>`:''}
  <form method="post" action="/erp/transport/trip"><input type="hidden" name="csrf" value="${esc(session.csrf)}"/>
    <div class="row"><div><label>Route</label><select name="route_id">${routes.map(r=>`<option value="${esc(r.id)}">${esc(r.route_name)} (${esc(r.bus_no||'')})</option>`).join('')}</select></div>
    <div><label>Date</label><input type="date" name="trip_date" value="${fmtDate(now())}"/></div>
    <div><label>Direction</label><select name="direction"><option>Morning</option><option>Afternoon</option></select></div>
    <div><label>Status</label><select name="status"><option>On Time</option><option>Delayed</option><option>Breakdown</option><option>Cancelled</option></select></div>
    <div><label>Delay Minutes</label><input type="number" name="delay_minutes" value="0"/></div></div>
    <label>Reason</label><input name="reason" placeholder="Traffic / breakdown / weather"/>
    <div style="margin-top:10px"><button class="btn">Update Trip Status</button></div></form></div>
  <div class="card"><h3>Recent Trips</h3><table><tr><th>Date</th><th>Route</th><th>Bus</th><th>Direction</th><th>Status</th><th>Delay</th><th>Reason</th></tr>
  ${trips.map(t=>`<tr><td>${esc(t.trip_date)}</td><td>${esc(t.route_name)}</td><td>${esc(t.bus_no||'')}</td><td>${esc(t.direction)}</td><td>${esc(t.status)}</td><td>${esc(String(t.delay_minutes||0))} min</td><td>${esc(t.reason||'')}</td></tr>`).join('')||'<tr><td colspan="7">No trips.</td></tr>'}</table></div>`, session);
}

function reportsPage(session){
  const absent=q(`SELECT ac.*, st.name student_name, st.admission_no FROM absence_cases ac JOIN students st ON st.id=ac.student_id ORDER BY ac.created_at DESC LIMIT 100`);
  const dueHw=q(`SELECT h.*, s.name subject_name FROM homework h JOIN subjects s ON s.id=h.subject_id WHERE h.due_date >= date('now') ORDER BY h.due_date ASC LIMIT 100`);
  const summary = {
    students:get(`SELECT COUNT(*) c FROM students WHERE deleted_at IS NULL`).c,
    absentToday:get(`SELECT COUNT(*) c FROM absence_cases WHERE date=?`, fmtDate(now())).c,
    homework:get(`SELECT COUNT(*) c FROM homework`).c,
    notices:get(`SELECT COUNT(*) c FROM notifications`).c,
    openTickets:get(`SELECT COUNT(*) c FROM tickets WHERE status NOT IN ('closed','verified') AND deleted_at IS NULL`).c,
  };
  return pageErp('Reports', `<div class="card"><h2>Reports / Monitoring</h2><p class="muted">Principal/Admin monitoring: attendance, absence reasons, homework, transport, tickets, notifications.</p></div>
  <div class="grid"><div class="stat"><div class="n">${summary.students}</div><div>Students</div></div><div class="stat"><div class="n">${summary.absentToday}</div><div>Absent Cases Today</div></div><div class="stat"><div class="n">${summary.homework}</div><div>Homework/Notes</div></div><div class="stat"><div class="n">${summary.notices}</div><div>Notifications</div></div><div class="stat"><div class="n">${summary.openTickets}</div><div>Open Tickets</div></div></div>
  <div class="card" style="margin-top:16px"><h3>Absence Cases (with reason)</h3><table><tr><th>Date</th><th>Student</th><th>Class</th><th>Subject</th><th>Reason</th><th>Details</th><th>Bus</th></tr>
  ${absent.map(a=>`<tr><td>${esc(a.date)}</td><td>${esc(a.student_name)} (${esc(a.admission_no)})</td><td>${esc(a.class_name)}-${esc(a.section)}</td><td>${esc(a.subject_name||'')}</td><td>${esc(a.reason)}</td><td>${esc(a.details||'')}</td><td>${esc(a.bus_status||'')}</td></tr>`).join('')||'<tr><td colspan="7">No absence cases.</td></tr>'}</table></div>
  <div class="card"><h3>Upcoming Homework / Assignments</h3><table><tr><th>Due</th><th>Class</th><th>Subject</th><th>Type</th><th>Title</th></tr>
  ${dueHw.map(h=>`<tr><td>${esc(h.due_date||'')}</td><td>${esc(h.class_name)}-${esc(h.section)}</td><td>${esc(h.subject_name)}</td><td>${esc(h.type)}</td><td>${esc(h.title)}</td></tr>`).join('')||'<tr><td colspan="5">No upcoming homework.</td></tr>'}</table></div>`, session);
}

function publicHome(session){
  const notices=q(`SELECT * FROM notices WHERE status='published' ORDER BY published_at DESC LIMIT 5`);
  const heroImg = '/public/school-bg.jpg';
  return pagePublic('Home', `
  <div class="card" style="padding:0;overflow:hidden;border:none">
    <div style="position:relative;min-height:340px;display:flex;align-items:end;background:#0b3d66">
      <img src="${esc(heroImg)}" alt="S.R. DAV Public School Pundag campus" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;filter:brightness(.45)" onerror="this.style.display='none'"/>
      <div style="position:relative;z-index:1;padding:34px 28px;max-width:760px;color:#fff">
        <div style="display:inline-block;background:rgba(246,178,26,.95);color:#1a2a3a;padding:6px 10px;border-radius:999px;font-size:12px;font-weight:700;margin-bottom:12px">CBSE Affiliated | Est. 1987</div>
        <h2 style="margin:0 0 10px;font-size:clamp(28px,4vw,42px);line-height:1.15;color:#fff">Welcome to ${esc(SCHOOL.name)}</h2>
        <p style="margin:0 0 16px;font-size:16px;line-height:1.6;opacity:.96">A trusted DAV institution in Ranchi focused on academics, values, safety, and holistic development.</p>
        <div style="display:flex;gap:10px;flex-wrap:wrap"><a class="btn accent" href="/admission">Apply / Inquiry</a> <a class="btn alt" href="/gallery">View Gallery</a> <a class="btn alt" href="/contact">Contact School</a></div>
      </div>
    </div>
  </div>
  <div class="grid">
    <div class="stat"><div class="n">2500+</div><div>Students</div></div>
    <div class="stat"><div class="n">80</div><div>Teachers</div></div>
    <div class="stat"><div class="n">55</div><div>Classrooms</div></div>
    <div class="stat"><div class="n">12</div><div>Labs</div></div>
  </div>
  <div class="card" style="margin-top:16px"><h3>Latest Notices</h3><ul>${notices.map(n=>`<li style="margin-bottom:10px"><b>${esc(n.title)}</b> <span class="muted">(${esc(fmtDate(n.published_at))})</span><div>${esc(n.body)}</div></li>`).join('')||'<li>No notices.</li>'}</ul></div>
  <div class="card"><h3>Principal's Message</h3><p><b>${esc(SCHOOL.principal)}</b> <span class="muted">(Principal cum ARO, JH Zone-J)</span></p><p class="muted" style="font-size:15px;line-height:1.7">“True education is not about filling minds with facts, but about igniting a lifelong flame of curiosity, courage, and compassion.”</p><a class="btn alt" href="/about">Read More</a></div>
  <div class="card"><h3>Location & Contact</h3>
    <div class="contact-grid">
      <div>
        <p><b>${esc(SCHOOL.name)}</b><br/>${esc(SCHOOL.location)}</p>
        <p>Phone: <a href="tel:+919264431294">${esc(SCHOOL.phone)}</a><br/>Email: <a href="mailto:${esc(SCHOOL.email)}">${esc(SCHOOL.email)}</a></p>
        <p class="muted">Office: 9:00 AM - 1:00 PM (Mon-Sat)</p>
        <p><a class="btn alt" href="/contact">Open Contact Page</a></p>
      </div>
      <div><iframe class="map" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://www.google.com/maps?q=${encodeURIComponent(SCHOOL.name + ', ' + SCHOOL.location)}&output=embed" title="School location map"></iframe></div>
    </div>
  </div>
  `, session, '', '/');
}
function aboutPage(session){ return pagePublic('About', `<div class="card"><h2>About School</h2>
<p>S.R. DAV Public School, Pundag is a prestigious co-educational institution in Ranchi, Jharkhand. Established in 1987, it offers classes I to XII under CBSE affiliation (3430254).</p>
<p>The school focuses on all-round development through Vedic values and modern education, with qualified teachers and child-centered learning.</p>
<h3>Facilities</h3><ul><li>Library</li><li>Physics, Chemistry, Biology, Mathematics & Computer Labs</li><li>Art & Craft, Sports Room, Music Room</li><li>Smart class / computer facilities</li><li>Transport facility</li><li>Games & sports</li></ul>
<h3>Vision & Mission</h3><p>To impart quality education while nurturing moral values, discipline, and holistic development.</p></div>`, session); }
function academicsPage(session){ return pagePublic('Academics & Fees', `<div class="card"><h2>Academics</h2><p>Classes I-XII (CBSE). Co-curricular activities, sports, labs, library, and value-based education.</p></div>
<div class="card"><h2>Fee Structure (2025-26, as published)</h2>
<table><tr><th>Particular</th><th>Amount</th></tr>
<tr><td>Admission Fee LKG-III (New)</td><td>Rs 27,000</td></tr>
<tr><td>Admission Fee IV-XI (New)</td><td>Rs 30,000</td></tr>
<tr><td>Tuition (LKG-II)</td><td>Rs 3,000 / month</td></tr>
<tr><td>Tuition (III-V)</td><td>Rs 3,050 / month</td></tr>
<tr><td>Tuition (VI-VIII)</td><td>Rs 3,500 / month</td></tr>
<tr><td>Tuition (IX-X)</td><td>Rs 4,050 / month</td></tr>
<tr><td>Tuition (XI-XII)</td><td>Rs 4,250 / month</td></tr>
<tr><td>Science Fee (IX-X)</td><td>Rs 100 / month</td></tr>
<tr><td>Science Fee (XI-XII)</td><td>Rs 300 / month</td></tr>
<tr><td>Computer/Smart (VI-VIII)</td><td>Rs 100 / month</td></tr>
<tr><td>Computer/Smart (IX-X)</td><td>Rs 150 / month</td></tr>
<tr><td>Computer/Smart (XI-XII)</td><td>Rs 300 / month</td></tr>
</table><p class="muted">*Confirm latest fee schedule and other heads with school office.</p></div>`, session); }
function admissionPage(session,msg='',csrf=''){ return pagePublic('Admission', `<div class="card"><h2>Admission Inquiry</h2><p>Submit an inquiry. School office will contact you. (Online form also available on official site.)</p>${msg?`<div class="flash">${esc(msg)}</div>`:''}
<form method="post" action="/admission"><input type="hidden" name="csrf" value="${esc(csrf)}"/><label>Student Name*</label><input name="student_name" required/>
<div class="row"><div><label>Class Applied*</label><input name="class_applied" required/></div><div><label>Guardian Name</label><input name="guardian_name"/></div><div><label>Phone</label><input name="phone"/></div></div>
<label>Address / Notes</label><textarea name="notes" rows="3"></textarea><div style="margin-top:10px"><button class="btn">Submit Inquiry</button></div></form></div>`, session); }
function disclosurePage(session){ return pagePublic('Mandatory Disclosure', `<div class="card"><h2>Mandatory Public Disclosure (Summary)</h2>
<table><tr><th>Field</th><th>Details</th></tr>
<tr><td>School Name</td><td>S.R. DAV PUBLIC SCHOOL</td></tr>
<tr><td>Affiliation No.</td><td>3430254</td></tr>
<tr><td>School Code</td><td>66448</td></tr>
<tr><td>Address</td><td>Pundag, PO-Pundag, Ranchi-4, Jharkhand - 834004</td></tr>
<tr><td>Principal</td><td>Dr. Tapas Ghosh (M.Sc, B.Ed., PhD)</td></tr>
<tr><td>Contact</td><td>9264431294 / 9431772415 | srdavpundag@yahoo.in</td></tr>
<tr><td>Trust/Society</td><td>DAV College Managing Committee, New Delhi</td></tr>
<tr><td>Campus Area</td><td>13,355 sq mtr</td></tr>
<tr><td>Classes/Infrastructure</td><td>55 classrooms, 12 labs, 50 girls toilets, 40 boys toilets, internet: Yes</td></tr>
</table>
<p class="muted">For official certificates/documents, see school website Documents page.</p></div>`, session); }

function galleryPage(session){
  const cats = [
    {name:'AISSCE/AISSE RESULT 2021-22', img:'https://srdavpundag.org/File/8868/Photo_Big_2d81a16e-f4bb-4502-ae9a-3327e4bbb136_WhatsApp%20Image%202022-07-23%20at%203.47.11%20PM.jpeg'},
    {name:'Annual Sports Junior 2024', img:'https://srdavpundag.org/File/8868/FolderImageNotFound.png'},
    {name:'Art & Craft', img:'https://srdavpundag.org/File/8868/Photo_Big_375405e4-f25f-4221-8bd3-103d0cc19cab_IMG-20230511-WA0011.jpg'},
    {name:'Art and Craft Exhibition 2024', img:'https://srdavpundag.org/File/8868/Photo_Big_156125b0-14a8-49b5-a117-db28cead3a0a_data17.jpg'},
    {name:'DAV Sports 2024', img:'https://srdavpundag.org/File/8868/Photo_Big_c42d3032-0176-4265-84b7-6ffca08ca680_WhatsApp%20Image%202024-08-30%20at%208.14.17%20AM.jpeg'},
    {name:'Earth and Mango Day Celebration', img:'https://srdavpundag.org/File/8868/Photo_Big_c9015245-a72b-4ee8-a737-d5f7c5b17b33_bb.jpg'},
    {name:'Events', img:'https://srdavpundag.org/File/8868/Photo_Big_2bac63f2-8b3b-4394-b9fb-1347cf3ae9d8_WhatsApp%20Image%202022-08-27%20at%209.54.28%20PM.jpeg'},
    {name:'Events 2024', img:'https://srdavpundag.org/File/8868/Photo_Big_73527ca9-df67-4e6f-b9cf-626d95fc70f9_4.jpg'},
    {name:'Farewell 2024', img:'https://srdavpundag.org/File/8868/Photo_Big_7c881c34-5a1b-4c09-b0e7-d359313652f8_FB_IMG_1713612731819.jpg'},
    {name:'Hawan', img:'https://srdavpundag.org/File/8868/Photo_Big_8a2a5d6f-ff93-43da-ab30-5efcc45a13ec_DSC_0851.JPG'},
    {name:'Home Page Gallery', img:'https://srdavpundag.org/File/8868/Photo_Big_632776bf-9a49-4713-8425-c205b55fcb15_gallery3.jpeg'},
    {name:'Maharishi Dayanand Jayanti', img:'https://srdavpundag.org/File/8868/Photo_Big_a1329276-a0a5-43e6-8244-63c428873625_FB_IMG_1713614764986.jpg'},
    {name:'Mahatma Hansraj Jayanti', img:'https://srdavpundag.org/File/8868/Photo_Big_53c20ca7-9151-4969-bd1e-3beddad1e06f_FB_IMG_1713612481532.jpg'},
    {name:'Philately Exhibition', img:'https://srdavpundag.org/File/8868/Photo_Big_f623bbbd-527d-44c2-9916-9b1d14bf8c0c_WhatsApp%20Image%202024-05-03%20at%206.41.38%20AM.jpeg'},
    {name:'Republic Day 2024', img:'https://srdavpundag.org/File/8868/Photo_Big_6e7a14aa-34e6-4191-9bf5-078f1d5bf038_FB_IMG_1713612763406.jpg'},
    {name:'Yoga Day 2023', img:'https://srdavpundag.org/File/8868/Photo_Big_16dc3da4-4b16-42da-b928-3a5a8b1a0785_WhatsApp%20Image%202023-06-21%20at%201.23.13%20PM.jpg'},
  ];
  const cards = cats.map(c=>`
    <div class="card" style="padding:0;overflow:hidden">
      <img src="${esc(c.img)}" alt="${esc(c.name)}" loading="lazy" style="width:100%;height:220px;object-fit:cover;display:block;background:#e9eef5" onerror="this.style.display='none'"/>
      <div style="padding:14px 16px">
        <div style="font-weight:700;color:#0b3d66;margin-bottom:6px">${esc(c.name)}</div>
        <div class="muted">Photo category from official school gallery.</div>
      </div>
    </div>`).join('');
  return pagePublic('Gallery', `
    <div class="card" style="background:linear-gradient(135deg,rgba(11,61,102,.96),rgba(23,79,128,.92));color:#fff">
      <h2 style="margin:0 0 8px;color:#fff">Events & Photo Gallery</h2>
      <p style="margin:0;opacity:.95">School events, celebrations, achievements and activities. Source: official S.R. DAV Pundag gallery.</p>
      <div style="margin-top:14px"><a class="btn accent" href="https://srdavpundag.org/Full/Photo/all" target="_blank" rel="noopener noreferrer">Open Official Full Gallery</a></div>
    </div>
    <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px">${cards}</div>
    <div class="card"><p class="muted" style="margin:0">Photos are referenced from the official school website gallery. For complete albums, use the official gallery link above.</p></div>
  `, session, '', '/gallery');
}
function contactPage(session,msg='',csrf=''){
  const mapQ = encodeURIComponent(SCHOOL.name + ', ' + SCHOOL.location);
  const mapSrc = `https://www.google.com/maps?q=${mapQ}&output=embed`;
  const tel = SCHOOL.phone.replace(/[^+\d]/g,'');
  return pagePublic('Contact', `<div class="card"><div style="display:flex;justify-content:space-between;gap:12px;align-items:flex-end;flex-wrap:wrap;margin-bottom:6px"><div><h2 style="margin:0 0 6px">Contact Us</h2><p class="muted" style="margin:0">We're here to help with admissions, academics, and general enquiries.</p></div><a class="btn alt" href="${esc(SCHOOL.website)}" target="_blank" rel="noopener">Visit Official Website</a></div>
  <div class="contact-grid">
    <div>
      <div class="contact-item"><div class="icon" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s7-5.4 7-11a7 7 0 1 0-14 0c0 5.6 7 11 7 11Z"/><circle cx="12" cy="11" r="2.5"/></svg></div><div><div class="label">Address</div><div class="value">${esc(SCHOOL.name)}<br/><span style="font-weight:500;color:#425a70">${esc(SCHOOL.location)}</span></div></div></div>
      <div class="contact-item"><div class="icon" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 16.9v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.17 12.81 19.8 19.8 0 0 1 1.11 4.16 2 2 0 0 1 3.09 2h3a2 2 0 0 1 2 1.72c.13 1 .37 1.98.72 2.92a2 2 0 0 1-.45 2.11L7.09 10a16 16 0 0 0 6.91 6.91l1.27-1.27a2 2 0 0 1 2.11-.45c.94.35 1.92.59 2.92.72A2 2 0 0 1 22 16.9Z"/></svg></div><div><div class="label">Phone</div><div class="value"><a href="tel:${esc(tel)}" style="color:#0b3d66;text-decoration:none">${esc(SCHOOL.phone)}</a></div><div class="muted">Call during school office hours</div></div></div>
      <div class="contact-item"><div class="icon" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h16v16H4z" fill="none" opacity="0"/><path d="M22 6l-10 7L2 6"/><rect x="2" y="4" width="20" height="16" rx="2"/></svg></div><div><div class="label">Email</div><div class="value"><a href="mailto:${esc(SCHOOL.email)}" style="color:#0b3d66;text-decoration:none">${esc(SCHOOL.email)}</a></div></div></div>
      <div class="contact-item"><div class="icon" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10Z"/></svg></div><div><div class="label">Website</div><div class="value"><a href="${esc(SCHOOL.website)}" target="_blank" rel="noopener" style="color:#0b3d66;text-decoration:none">${esc(SCHOOL.website.replace(/^https?:\/\//,''))}</a></div></div></div>
      <div class="contact-item"><div class="icon" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg></div><div><div class="label">Office Hours</div><div class="value">Mon - Sat: 8:00 AM - 2:00 PM</div><div class="muted">Office: 9:00 AM - 1:00 PM (Sunday closed)</div></div></div>
    </div>
    <div>
      <div style="border:1px solid var(--line);border-radius:12px;padding:16px;background:#fbfdff">
        <h3 style="margin:0 0 4px;color:#0b3d66">Send a Message</h3>
        <p class="muted" style="margin:0 0 12px">Have a question? Send it here and the school office can follow up.</p>
        ${msg?`<div class="flash">${esc(msg)}</div>`:''}
        <form method="post" action="/contact">
          <input type="hidden" name="csrf" value="${esc(csrf)}"/>
          <label for="cname">Name</label><input id="cname" name="name" required maxlength="80" placeholder="Your full name"/>
          <label for="cphone">Phone</label><input id="cphone" name="phone" required maxlength="20" placeholder="Mobile number"/>
          <label for="cmsg">Message</label><textarea id="cmsg" name="message" rows="4" required maxlength="1000" placeholder="How can we help?"></textarea>
          <div style="margin-top:12px;display:flex;gap:10px;align-items:center;flex-wrap:wrap"><button class="btn accent" type="submit">Send Message</button><span class="muted">We usually respond during office hours.</span></div>
        </form>
      </div>
      <div style="margin-top:14px">
        <iframe class="map" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="${mapSrc}" title="School location map"></iframe>
        <div class="muted" style="margin-top:8px"><a href="https://www.google.com/maps/search/?api=1&query=${mapQ}" target="_blank" rel="noopener noreferrer">Open in Google Maps</a></div>
      </div>
    </div>
  </div>
  <div class="grid" style="margin-top:18px">
    <div class="stat"><div class="label">CBSE Affiliation No.</div><div class="n" style="font-size:24px">${esc(SCHOOL.affNo)}</div></div>
    <div class="stat"><div class="label">School Code</div><div class="n" style="font-size:24px">${esc(SCHOOL.schoolCode)}</div></div>
    <div class="stat"><div class="label">UDISE</div><div class="n" style="font-size:24px">${esc(SCHOOL.udise)}</div></div>
    <div class="stat"><div class="label">Managed By</div><div class="value" style="margin-top:6px">DAV College Managing Committee, New Delhi</div></div>
  </div></div>`, session, '', '/contact');
}

function getMappedStudents(userId){
  return q(`SELECT s.* FROM user_student_map m JOIN students s ON s.id=m.student_id WHERE m.user_id=? AND s.deleted_at IS NULL`, userId);
}
function portalPage(session,msg=''){
  const students = getMappedStudents(session.user.id);
  const ids = students.map(s=>s.id);
  const notices=q(`SELECT * FROM notices WHERE status='published' AND audience IN ('all','public','parents','students') ORDER BY published_at DESC LIMIT 10`);
  let attendance=[], homework=[], payments=[], absenceCases=[], transport=[];
  if(ids.length){
    const ph = ids.map(()=>'?').join(',');
    attendance = q(`SELECT a.*, s.name student_name FROM attendance a JOIN students s ON s.id=a.student_id WHERE a.student_id IN (${ph}) ORDER BY a.date DESC LIMIT 30`, ...ids);
    absenceCases = q(`SELECT ac.*, s.name student_name FROM absence_cases ac JOIN students s ON s.id=ac.student_id WHERE ac.student_id IN (${ph}) ORDER BY ac.created_at DESC LIMIT 20`, ...ids);
    payments = q(`SELECT p.*, i.invoice_no, s.name student_name FROM payments p JOIN fee_invoices i ON i.id=p.invoice_id JOIN students s ON s.id=p.student_id WHERE p.student_id IN (${ph}) ORDER BY p.received_at DESC LIMIT 20`, ...ids);
    const classes=[...new Set(students.map(s=>s.class_name+'||'+s.section))];
    homework = q(`SELECT h.*, sub.name subject_name FROM homework h JOIN subjects sub ON sub.id=h.subject_id ORDER BY h.created_at DESC LIMIT 20`);
    homework = homework.filter(h=>classes.includes(h.class_name+'||'+h.section));
  }
  transport = q(`SELECT t.*, r.route_name, r.bus_no FROM bus_trips t JOIN bus_routes r ON r.id=t.route_id ORDER BY t.updated_at DESC LIMIT 10`);
  const studentCards = students.map(s=>`<div class="stat"><div class="n">${esc(s.class_name)}-${esc(s.section)}</div><div>${esc(s.name)} (${esc(s.admission_no)})</div></div>`).join('') || '<div class="card">No student linked to this account yet. Contact school admin.</div>';
  return pageErp('Parent/Student Portal', `<div class="card"><h2>Parent / Student Portal</h2><p class="muted">Yahan attendance, homework, absence reason, fees, transport aur notices dekhein.</p>${msg?`<div class="flash">${esc(msg)}</div>`:''}</div>
  <div class="grid">${studentCards}</div>
  <div class="card" style="margin-top:16px"><h3>Attendance</h3><table><tr><th>Date</th><th>Student</th><th>Status</th><th>Remark</th></tr>${attendance.map(a=>`<tr><td>${esc(a.date)}</td><td>${esc(a.student_name)}</td><td>${esc(a.status)}</td><td>${esc(a.remark||'')}</td></tr>`).join('')||'<tr><td colspan="4">No records.</td></tr>'}</table></div>
  <div class="card"><h3>Absence / Reason Alerts</h3><table><tr><th>Date</th><th>Student</th><th>Class</th><th>Reason</th><th>Details</th></tr>${absenceCases.map(a=>`<tr><td>${esc(a.date)}</td><td>${esc(a.student_name)}</td><td>${esc(a.class_name)}-${esc(a.section)} ${esc(a.subject_name||'')}</td><td>${esc(a.reason)}</td><td>${esc(a.details||a.bus_status||'')}</td></tr>`).join('')||'<tr><td colspan="5">No absence cases.</td></tr>'}</table></div>
  <div class="card"><h3>Homework / Notes / Assignments</h3><table><tr><th>Due</th><th>Class</th><th>Subject</th><th>Type</th><th>Title</th></tr>${homework.map(h=>`<tr><td>${esc(h.due_date||'')}</td><td>${esc(h.class_name)}-${esc(h.section)}</td><td>${esc(h.subject_name)}</td><td>${esc(h.type)}</td><td>${esc(h.title)}<div class="muted">${esc(h.description||'')}</div></td></tr>`).join('')||'<tr><td colspan="5">No homework.</td></tr>'}</table></div>
  <div class="card"><h3>Fee Receipts</h3><table><tr><th>Date</th><th>Receipt</th><th>Invoice</th><th>Amount</th><th>Mode</th></tr>${payments.map(p=>`<tr><td>${esc(fmtDate(p.received_at))}</td><td>${esc(p.receipt_no)}</td><td>${esc(p.invoice_no)}</td><td>₹${Number(p.amount).toFixed(2)}</td><td>${esc(p.mode)}</td></tr>`).join('')||'<tr><td colspan="5">No payments.</td></tr>'}</table></div>
  <div class="card"><h3>Transport Updates</h3><table><tr><th>Date</th><th>Route</th><th>Status</th><th>Delay</th><th>Reason</th></tr>${transport.map(t=>`<tr><td>${esc(t.trip_date)}</td><td>${esc(t.route_name)} (${esc(t.bus_no||'')})</td><td>${esc(t.status)}</td><td>${esc(String(t.delay_minutes||0))} min</td><td>${esc(t.reason||'')}</td></tr>`).join('')||'<tr><td colspan="5">No updates.</td></tr>'}</table></div>
  <div class="card"><h3>Notices</h3><ul>${notices.map(n=>`<li><b>${esc(n.title)}</b> <span class="muted">(${esc(fmtDate(n.published_at))})</span><div>${esc(n.body)}</div></li>`).join('')||'<li>No notices.</li>'}</ul></div>`, session, '', '/portal');
}


function mastersPage(session,msg=''){
  const classes=q(`SELECT * FROM classes ORDER BY sort_order, name`);
  const sections=q(`SELECT * FROM sections ORDER BY class_name, name`);
  const subjects=q(`SELECT * FROM subjects ORDER BY name`);
  const feeHeads=q(`SELECT * FROM fee_heads ORDER BY class_name, name`);
  return pageErp('Masters / Setup', `<div class="card"><h2>Masters / Setup</h2><p class="muted">Core school setup: classes, sections, subjects, fee heads. This is required for real ERP use.</p>${msg?`<div class="flash">${esc(msg)}</div>`:''}</div>
  <div class="card"><h3>Add Class</h3><form method="post" action="/erp/masters/class"><input type="hidden" name="csrf" value="${esc(session.csrf)}"/><div class="row"><div><label>Class Name</label><input name="name" required placeholder="e.g. Nursery / 1 / 10 / 12"/></div><div><label>Sort Order</label><input name="sort_order" type="number" value="0"/></div></div><div style="margin-top:10px"><button class="btn">Save Class</button></div></form>
  <table style="margin-top:10px"><tr><th>Class</th><th>Order</th></tr>${classes.map(c=>`<tr><td>${esc(c.name)}</td><td>${esc(String(c.sort_order||0))}</td></tr>`).join('')||'<tr><td colspan="2">No classes.</td></tr>'}</table></div>
  <div class="card"><h3>Add Section</h3><form method="post" action="/erp/masters/section"><input type="hidden" name="csrf" value="${esc(session.csrf)}"/><div class="row"><div><label>Class</label><input name="class_name" required placeholder="e.g. 5"/></div><div><label>Section</label><input name="name" required placeholder="A"/></div></div><div style="margin-top:10px"><button class="btn">Save Section</button></div></form>
  <table style="margin-top:10px"><tr><th>Class</th><th>Section</th></tr>${sections.map(x=>`<tr><td>${esc(x.class_name)}</td><td>${esc(x.name)}</td></tr>`).join('')||'<tr><td colspan="2">No sections.</td></tr>'}</table></div>
  <div class="card"><h3>Add Subject</h3><form method="post" action="/erp/masters/subject"><input type="hidden" name="csrf" value="${esc(session.csrf)}"/><div class="row"><div><label>Subject Name</label><input name="name" required/></div><div><label>Code</label><input name="code"/></div></div><div style="margin-top:10px"><button class="btn">Save Subject</button></div></form>
  <table style="margin-top:10px"><tr><th>Subject</th></tr>${subjects.map(x=>`<tr><td>${esc(x.name)}</td></tr>`).join('')||'<tr><td colspan="1">No subjects.</td></tr>'}</table></div>
  <div class="card"><h3>Add Fee Head</h3><form method="post" action="/erp/masters/fee-head"><input type="hidden" name="csrf" value="${esc(session.csrf)}"/><div class="row"><div><label>Name</label><input name="name" required placeholder="Tuition Fee"/></div><div><label>Amount</label><input name="amount" type="number" step="0.01" required/></div><div><label>Class (optional)</label><input name="class_name" placeholder="All or class name"/></div><div><label>Frequency</label><select name="frequency"><option>monthly</option><option>quarterly</option><option>annual</option><option>one-time</option></select></div></div><div style="margin-top:10px"><button class="btn">Save Fee Head</button></div></form>
  <table style="margin-top:10px"><tr><th>Name</th><th>Amount</th><th>Class</th><th>Frequency</th></tr>${feeHeads.map(x=>`<tr><td>${esc(x.name)}</td><td>₹${Number(x.amount||0).toFixed(2)}</td><td>${esc(x.class_name||'All')}</td><td>${esc(x.frequency||'')}</td></tr>`).join('')||'<tr><td colspan="4">No fee heads.</td></tr>'}</table></div>`, session, '', '/erp/masters');
}

function examsPage(session,msg=''){
  const exams=q(`SELECT * FROM exams ORDER BY created_at DESC LIMIT 100`);
  const marks=q(`SELECT m.*, e.name exam_name, st.name student_name, sub.name subject_name FROM exam_marks m LEFT JOIN exams e ON e.id=m.exam_id LEFT JOIN students st ON st.id=m.student_id LEFT JOIN subjects sub ON sub.id=m.subject_id ORDER BY m.id DESC LIMIT 100`);
  const students=q(`SELECT id,name,admission_no,class_name,section FROM students WHERE deleted_at IS NULL ORDER BY class_name,section,name`);
  const subjects=q(`SELECT id,name FROM subjects ORDER BY name`);
  return pageErp('Exams & Marks', `<div class="card"><h2>Exams & Marks</h2><p class="muted">Basic exam and marks entry module (foundation). Add exams, then enter marks.</p>${msg?`<div class="flash">${esc(msg)}</div>`:''}</div>
  <div class="card"><h3>Create Exam</h3><form method="post" action="/erp/exams/create"><input type="hidden" name="csrf" value="${esc(session.csrf)}"/><div class="row"><div><label>Exam Name</label><input name="name" required placeholder="Unit Test 1"/></div><div><label>Session</label><input name="session_name" placeholder="2026-27"/></div><div><label>Class</label><input name="class_name" placeholder="10"/></div><div><label>Term</label><input name="term" placeholder="Term 1"/></div></div><div style="margin-top:10px"><button class="btn">Create Exam</button></div></form></div>
  <div class="card"><h3>Enter Marks</h3><form method="post" action="/erp/exams/marks"><input type="hidden" name="csrf" value="${esc(session.csrf)}"/><div class="row"><div><label>Exam</label><select name="exam_id">${exams.map(e=>`<option value="${esc(e.id)}">${esc(e.name)} (${esc(e.class_name||'All')})</option>`).join('')}</select></div><div><label>Student</label><select name="student_id">${students.map(st=>`<option value="${esc(st.id)}">${esc(st.admission_no)} - ${esc(st.name)} (${esc(st.class_name)}-${esc(st.section)})</option>`).join('')}</select></div><div><label>Subject</label><select name="subject_id">${subjects.map(sub=>`<option value="${esc(sub.id)}">${esc(sub.name)}</option>`).join('')}</select></div></div><div class="row"><div><label>Marks Obtained</label><input name="marks_obtained" type="number" step="0.01" required/></div><div><label>Max Marks</label><input name="max_marks" type="number" step="0.01" value="100"/></div><div><label>Grade</label><input name="grade"/></div></div><label>Remarks</label><input name="remarks"/><div style="margin-top:10px"><button class="btn">Save Marks</button></div></form></div>
  <div class="card"><h3>Exams</h3><table><tr><th>Name</th><th>Session</th><th>Class</th><th>Term</th><th>Status</th></tr>${exams.map(e=>`<tr><td>${esc(e.name)}</td><td>${esc(e.session_name||'')}</td><td>${esc(e.class_name||'')}</td><td>${esc(e.term||'')}</td><td>${esc(e.status||'')}</td></tr>`).join('')||'<tr><td colspan="5">No exams.</td></tr>'}</table></div>
  <div class="card"><h3>Recent Marks</h3><table><tr><th>Exam</th><th>Student</th><th>Subject</th><th>Marks</th><th>Grade</th></tr>${marks.map(m=>`<tr><td>${esc(m.exam_name||'')}</td><td>${esc(m.student_name||'')}</td><td>${esc(m.subject_name||'')}</td><td>${esc(String(m.marks_obtained))}/${esc(String(m.max_marks))}</td><td>${esc(m.grade||'')}</td></tr>`).join('')||'<tr><td colspan="5">No marks.</td></tr>'}</table></div>`, session, '', '/erp/exams');
}

function certificatesPage(session,msg=''){
  const rows=q(`SELECT c.*, s.name student_name, s.admission_no FROM certificates c LEFT JOIN students s ON s.id=c.student_id ORDER BY c.created_at DESC LIMIT 200`);
  const students=q(`SELECT id,name,admission_no,class_name,section FROM students WHERE deleted_at IS NULL ORDER BY class_name,section,name`);
  return pageErp('Certificates', `<div class="card"><h2>Certificates / TC</h2><p class="muted">Issue and track Transfer Certificate, Bonafide, Character and other certificates.</p>${msg?`<div class="flash">${esc(msg)}</div>`:''}</div>
  <div class="card"><h3>Issue Certificate</h3><form method="post" action="/erp/certificates/create"><input type="hidden" name="csrf" value="${esc(session.csrf)}"/><div class="row"><div><label>Student</label><select name="student_id"><option value="">(none)</option>${students.map(st=>`<option value="${esc(st.id)}">${esc(st.admission_no)} - ${esc(st.name)}</option>`).join('')}</select></div><div><label>Type</label><select name="cert_type"><option>Transfer Certificate (TC)</option><option>Bonafide Certificate</option><option>Character Certificate</option><option>Fee Certificate</option><option>Study Certificate</option></select></div><div><label>Issue Date</label><input name="issue_date" type="date" value="${esc(fmtDate(now()))}"/></div></div><label>Remarks</label><input name="remarks"/><div style="margin-top:10px"><button class="btn">Issue Certificate</button></div></form></div>
  <div class="card"><table><tr><th>Cert No</th><th>Type</th><th>Student</th><th>Date</th><th>Status</th><th>Remarks</th></tr>${rows.map(r=>`<tr><td>${esc(r.cert_no)}</td><td>${esc(r.cert_type)}</td><td>${esc(r.student_name||'')} ${r.admission_no?`<span class="muted">(${esc(r.admission_no)})</span>`:''}</td><td>${esc(r.issue_date||'')}</td><td>${esc(r.status||'')}</td><td>${esc(r.remarks||'')}</td></tr>`).join('')||'<tr><td colspan="6">No certificates.</td></tr>'}</table></div>`, session, '', '/erp/certificates');
}

function timetablePage(session,msg=''){
  const rows=q(`SELECT tt.*, sub.name subject_name, t.name teacher_name FROM timetable tt LEFT JOIN subjects sub ON sub.id=tt.subject_id LEFT JOIN teachers t ON t.id=tt.teacher_id ORDER BY tt.class_name,tt.section,tt.day_of_week,tt.start_time`);
  const subjects=q(`SELECT id,name FROM subjects ORDER BY name`);
  const teachers=q(`SELECT id,name FROM teachers ORDER BY name`);
  return pageErp('Timetable', `<div class="card"><h2>Timetable</h2><p class="muted">Class period timetable (foundation).</p>${msg?`<div class="flash">${esc(msg)}</div>`:''}</div>
  ${can(session,['admin','principal'])?`<div class="card"><h3>Add Period</h3><form method="post" action="/erp/timetable/create"><input type="hidden" name="csrf" value="${esc(session.csrf)}"/><div class="row"><div><label>Class</label><input name="class_name" required/></div><div><label>Section</label><input name="section" required/></div><div><label>Day</label><select name="day_of_week"><option>Monday</option><option>Tuesday</option><option>Wednesday</option><option>Thursday</option><option>Friday</option><option>Saturday</option></select></div></div><div class="row"><div><label>Period</label><input name="period_name" placeholder="Period 1"/></div><div><label>Subject</label><select name="subject_id"><option value="">-</option>${subjects.map(x=>`<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</select></div><div><label>Teacher</label><select name="teacher_id"><option value="">-</option>${teachers.map(x=>`<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</select></div></div><div class="row"><div><label>Start</label><input name="start_time" type="time"/></div><div><label>End</label><input name="end_time" type="time"/></div><div><label>Room</label><input name="room"/></div></div><div style="margin-top:10px"><button class="btn">Save</button></div></form></div>`:''}
  <div class="card"><table><tr><th>Class</th><th>Day</th><th>Period</th><th>Subject</th><th>Teacher</th><th>Time</th><th>Room</th></tr>${rows.map(r=>`<tr><td>${esc(r.class_name)}-${esc(r.section)}</td><td>${esc(r.day_of_week)}</td><td>${esc(r.period_name||'')}</td><td>${esc(r.subject_name||'')}</td><td>${esc(r.teacher_name||'')}</td><td>${esc(r.start_time||'')}-${esc(r.end_time||'')}</td><td>${esc(r.room||'')}</td></tr>`).join('')||'<tr><td colspan="7">No timetable entries.</td></tr>'}</table></div>`, session, '', '/erp/timetable');
}

function libraryPage(session,msg=''){
  const books=q(`SELECT * FROM books ORDER BY title`);
  const issues=q(`SELECT bi.*, b.title book_title, s.name student_name FROM book_issues bi LEFT JOIN books b ON b.id=bi.book_id LEFT JOIN students s ON s.id=bi.student_id ORDER BY bi.issued_on DESC LIMIT 100`);
  const students=q(`SELECT id,name,admission_no FROM students WHERE deleted_at IS NULL ORDER BY name`);
  return pageErp('Library', `<div class="card"><h2>Library</h2><p class="muted">Books and issue/return tracking (foundation).</p>${msg?`<div class="flash">${esc(msg)}</div>`:''}</div>
  <div class="card"><h3>Add Book</h3><form method="post" action="/erp/library/books/create"><input type="hidden" name="csrf" value="${esc(session.csrf)}"/><div class="row"><div><label>Title</label><input name="title" required/></div><div><label>Author</label><input name="author"/></div><div><label>ISBN</label><input name="isbn"/></div><div><label>Copies</label><input name="copies_total" type="number" value="1" min="1"/></div></div><div style="margin-top:10px"><button class="btn">Add Book</button></div></form></div>
  <div class="card"><h3>Issue Book</h3><form method="post" action="/erp/library/issue"><input type="hidden" name="csrf" value="${esc(session.csrf)}"/><div class="row"><div><label>Book</label><select name="book_id">${books.map(b=>`<option value="${esc(b.id)}">${esc(b.title)} (${esc(String(b.copies_available||0))} avail)</option>`).join('')}</select></div><div><label>Student</label><select name="student_id">${students.map(st=>`<option value="${esc(st.id)}">${esc(st.admission_no)} - ${esc(st.name)}</option>`).join('')}</select></div><div><label>Due Date</label><input name="due_on" type="date"/></div></div><div style="margin-top:10px"><button class="btn">Issue</button></div></form></div>
  <div class="card"><h3>Books</h3><table><tr><th>Title</th><th>Author</th><th>ISBN</th><th>Available/Total</th></tr>${books.map(b=>`<tr><td>${esc(b.title)}</td><td>${esc(b.author||'')}</td><td>${esc(b.isbn||'')}</td><td>${esc(String(b.copies_available||0))}/${esc(String(b.copies_total||0))}</td></tr>`).join('')||'<tr><td colspan="4">No books.</td></tr>'}</table></div>
  <div class="card"><h3>Issues</h3><table><tr><th>Book</th><th>Student</th><th>Issued</th><th>Due</th><th>Status</th><th>Action</th></tr>${issues.map(i=>`<tr><td>${esc(i.book_title||'')}</td><td>${esc(i.student_name||'')}</td><td>${esc(i.issued_on||'')}</td><td>${esc(i.due_on||'')}</td><td>${esc(i.status||'')}</td><td>${i.status!=='returned'?`<form method="post" action="/erp/library/return" class="inline"><input type="hidden" name="csrf" value="${esc(session.csrf)}"/><input type="hidden" name="id" value="${esc(i.id)}"/><input type="hidden" name="book_id" value="${esc(i.book_id)}"/><button class="btn alt">Return</button></form>`:'-'}</td></tr>`).join('')||'<tr><td colspan="6">No issues.</td></tr>'}</table></div>`, session, '', '/erp/library');
}

function assetsPage(session,msg=''){
  const rows=q(`SELECT * FROM assets ORDER BY created_at DESC LIMIT 200`);
  return pageErp('Inventory / Assets', `<div class="card"><h2>Inventory / Assets</h2><p class="muted">Track school assets (furniture, lab, IT, sports, etc.).</p>${msg?`<div class="flash">${esc(msg)}</div>`:''}</div>
  <div class="card"><h3>Add Asset</h3><form method="post" action="/erp/assets/create"><input type="hidden" name="csrf" value="${esc(session.csrf)}"/><div class="row"><div><label>Name</label><input name="name" required/></div><div><label>Category</label><input name="category" placeholder="IT / Furniture / Lab"/></div><div><label>Location</label><input name="location"/></div><div><label>Quantity</label><input name="quantity" type="number" value="1" min="1"/></div></div><div style="margin-top:10px"><button class="btn">Save Asset</button></div></form></div>
  <div class="card"><table><tr><th>Name</th><th>Category</th><th>Location</th><th>Qty</th><th>Condition</th><th>Status</th></tr>${rows.map(r=>`<tr><td>${esc(r.name)}</td><td>${esc(r.category||'')}</td><td>${esc(r.location||'')}</td><td>${esc(String(r.quantity||1))}</td><td>${esc(r.condition_status||'')}</td><td>${esc(r.status||'')}</td></tr>`).join('')||'<tr><td colspan="6">No assets.</td></tr>'}</table></div>`, session, '', '/erp/assets');
}

function leavesPage(session,msg=''){
  const rows=q(`SELECT * FROM leave_requests ORDER BY created_at DESC LIMIT 200`);
  return pageErp('Leave Requests', `<div class="card"><h2>Leave Requests</h2><p class="muted">Staff/student leave requests (foundation).</p>${msg?`<div class="flash">${esc(msg)}</div>`:''}</div>
  <div class="card"><h3>Submit Leave Request</h3><form method="post" action="/erp/leaves/create"><input type="hidden" name="csrf" value="${esc(session.csrf)}"/><div class="row"><div><label>Name</label><input name="name" required value="${esc(session.user.name)}"/></div><div><label>Role</label><input name="role" value="${esc(session.user.role)}" readonly/></div><div><label>From</label><input name="from_date" type="date" required/></div><div><label>To</label><input name="to_date" type="date" required/></div></div><label>Reason</label><textarea name="reason" required></textarea><div style="margin-top:10px"><button class="btn">Submit Request</button></div></form></div>
  <div class="card"><table><tr><th>Name</th><th>Role</th><th>From</th><th>To</th><th>Reason</th><th>Status</th>${can(session,['admin','principal'])?'<th>Action</th>':''}</tr>${rows.map(r=>`<tr><td>${esc(r.name||'')}</td><td>${esc(r.role||'')}</td><td>${esc(r.from_date||'')}</td><td>${esc(r.to_date||'')}</td><td>${esc(r.reason||'')}</td><td>${esc(r.status||'')}</td>${can(session,['admin','principal'])?`<td><form method="post" action="/erp/leaves/status" class="inline"><input type="hidden" name="csrf" value="${esc(session.csrf)}"/><input type="hidden" name="id" value="${esc(r.id)}"/><select name="status"><option ${r.status==='pending'?'selected':''}>pending</option><option ${r.status==='approved'?'selected':''}>approved</option><option ${r.status==='rejected'?'selected':''}>rejected</option></select><button class="btn alt">Update</button></form></td>`:''}</tr>`).join('')||`<tr><td colspan="${can(session,['admin','principal'])?7:6}">No leave requests.</td></tr>`}</table></div>`, session, '', '/erp/leaves');
}
async function handler(req,res){
  cleanupExpiredSessions();
  const url = new URL(req.url, `http://${req.headers.host||'localhost'}`);
  const pathname = url.pathname;
  const method = req.method.toUpperCase();
  const session = getSession(req);
  const ip = req.socket.remoteAddress || '';

  // static
  if (method==='GET' && pathname.startsWith('/public/')) {
    const file = path.join(PUBLIC_DIR, pathname.replace('/public/',''));
    if (file.startsWith(PUBLIC_DIR) && fs.existsSync(file) && fs.statSync(file).isFile()) {
      const ext=path.extname(file).toLowerCase();
      const types={'.css':'text/css','.js':'application/javascript','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml'};
      const buf=fs.readFileSync(file); res.writeHead(200,{'content-type':types[ext]||'application/octet-stream'}); return res.end(buf);
    }
  }

  // portal (parent/student)
  if (pathname === '/portal') {
    const s=requireAuth(req,res); if(!s) return;
    if(!['parent','student','admin','principal'].includes(s.user.role)) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s));
    if (s.user.must_change_password) {
      if (method==='GET') return send(res,200,changePasswordPage(s, 'Please change your password before continuing.'));
      if (method==='POST' && pathname==='/portal') return send(res,405,pageErp('Method','<div class="card">Not allowed.</div>',s));
    }
    if(method==='GET') return send(res,200,portalPage(s));
    return send(res,405,pageErp('Method','<div class="card">Not allowed.</div>',s));
  }

  // public routes
  if (method==='GET' && (pathname==='/index.html' || pathname==='/index.htm')) return redirect(res,'/');
  if (method==='GET' && pathname==='/health') return json(res,200,{ok:true,service:'sr-dav-erp',time:now()});
  if (method==='GET' && pathname==='/') return send(res,200,publicHome(session));
  if (method==='GET' && pathname==='/about') return send(res,200,aboutPage(session));
  if (method==='GET' && pathname==='/academics') return send(res,200,academicsPage(session));
  if (method==='GET' && pathname==='/admission') { const csrf=crypto.randomBytes(16).toString('hex'); return send(res,200,admissionPage(session,'',csrf), {'Set-Cookie':`pub_csrf=${encodeURIComponent(csrf)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=900${COOKIE_SECURE}`}); }
  if (method==='GET' && pathname==='/disclosure') return send(res,200,disclosurePage(session));
  if (method==='GET' && pathname==='/gallery') return send(res,200,galleryPage(session));
  if (method==='GET' && pathname==='/contact') { const csrf=crypto.randomBytes(16).toString('hex'); return send(res,200,contactPage(session,'',csrf), {'Set-Cookie':`pub_csrf=${encodeURIComponent(csrf)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=900${COOKIE_SECURE}`}); }
  if (method==='GET' && pathname==='/login') {
    const csrf=crypto.randomBytes(16).toString('hex');
    return send(res,200,renderLogin(session, url.searchParams.get('err')||'', csrf), { 'Set-Cookie':`login_csrf=${encodeURIComponent(csrf)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=900${COOKIE_SECURE}` });
  }

  if (method==='POST' && pathname==='/admission') {
    if(!allowPublicInquiry(ip)) return send(res,429,admissionPage(session,'Too many requests. Please try later.', crypto.randomBytes(16).toString('hex')));
    const b=await parseBody(req);
    const cookies=parseCookies(req);
    if(!b.csrf || !cookies.pub_csrf || b.csrf !== cookies.pub_csrf) return send(res,403,admissionPage(session,'Invalid form token. Refresh and try again.', crypto.randomBytes(16).toString('hex')));

    const name=clip(b.student_name,120); const cls=clip(b.class_applied || b.class_applying,40);
    if(!name||!cls) return send(res,400,admissionPage(session,'Name and class are required.', crypto.randomBytes(16).toString('hex')), {'Set-Cookie':`pub_csrf=${encodeURIComponent(crypto.randomBytes(16).toString('hex'))}; HttpOnly; Path=/; SameSite=Lax; Max-Age=900${COOKIE_SECURE}`});
    const guardian=clip(b.guardian_name || b.parent_name,120); const phone=clip(b.phone,30); const notes=clip(b.notes || b.address || b.previous_school,500);
    const no='INQ-'+Date.now().toString().slice(-8);
    run(`INSERT INTO admissions (id,inquiry_no,student_name,class_applied,guardian_name,phone,notes,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)`,
      id('inq_'), no, name, cls, guardian, phone, notes, 'inquiry', now(), now());
    audit({actor:session?.user, action:'admission.inquiry.create', entityType:'admission', entityId:no, newValue:{name,cls}, ip});
    const csrf=crypto.randomBytes(16).toString('hex');
    return send(res,200,admissionPage(session,'Inquiry submitted successfully. Reference: '+no, csrf), {'Set-Cookie':`pub_csrf=${encodeURIComponent(csrf)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=900${COOKIE_SECURE}`});
  }

  if (method==='POST' && pathname==='/contact') {
    if(!allowContact(ip)) { const csrf=crypto.randomBytes(16).toString('hex'); return send(res,429,contactPage(session,'Too many requests. Please try later.', csrf), {'Set-Cookie':`pub_csrf=${encodeURIComponent(csrf)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=900${COOKIE_SECURE}`}); }
    const b=await parseBody(req);
    const cookies=parseCookies(req);
    if(!b.csrf || !cookies.pub_csrf || b.csrf !== cookies.pub_csrf) { const csrf=crypto.randomBytes(16).toString('hex'); return send(res,403,contactPage(session,'Invalid form token. Refresh and try again.', csrf), {'Set-Cookie':`pub_csrf=${encodeURIComponent(csrf)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=900${COOKIE_SECURE}`}); }
    const name=clip(b.name,80); const phone=clip(b.phone,20); const message=clip(b.message,1000);
    if(!name || !phone || !message) { const csrf=crypto.randomBytes(16).toString('hex'); return send(res,400,contactPage(session,'Name, phone, and message are required.', csrf), {'Set-Cookie':`pub_csrf=${encodeURIComponent(csrf)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=900${COOKIE_SECURE}`}); }
    run(`INSERT INTO contact_messages (id,name,phone,message,source,status,created_at) VALUES (?,?,?,?,?,?,?)`, id('msg_'), name, phone, message, 'website', 'new', now());
    audit({actor:session?.user, action:'contact.message.create', entityType:'contact_message', entityId:phone, newValue:{name,phone}, ip});
    const csrf=crypto.randomBytes(16).toString('hex');
    return send(res,200,contactPage(session,'Thank you. Your message has been received. School office will contact you.', csrf), {'Set-Cookie':`pub_csrf=${encodeURIComponent(csrf)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=900${COOKIE_SECURE}`});
  }

  if (method==='POST' && pathname==='/login') {
    const b=await parseBody(req);
    const cookies=parseCookies(req);
    if(!b.csrf || !cookies.login_csrf || b.csrf !== cookies.login_csrf) return send(res,403,renderLogin(session,'Invalid login token. Refresh and try again.', crypto.randomBytes(16).toString('hex')));
    if(!allowLogin(ip)) return send(res,429,renderLogin(session,'Too many login attempts. Try later.', crypto.randomBytes(16).toString('hex')));
    const username=String(b.username||'').trim().toLowerCase(); const password=String(b.password||'');
    const user=get(`SELECT * FROM users WHERE username=? AND deleted_at IS NULL`, username);
    if(!user || user.status!=='active' || !verifyPassword(password, user.password_hash)) {
      audit({actor:{name:username}, action:'auth.login.failed', entityType:'user', entityId:username, ip});
      const csrf=crypto.randomBytes(16).toString('hex');
      return send(res,401,renderLogin(session,'Invalid username/password.', csrf), { 'Set-Cookie':`login_csrf=${encodeURIComponent(csrf)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=900${COOKIE_SECURE}` });
    }
    const sid=id('sess_'); const csrf=crypto.randomBytes(16).toString('hex'); const expires=new Date(Date.now()+8*60*60*1000).toISOString();
    run(`INSERT INTO sessions (id,user_id,csrf,created_at,expires_at,ip,ua) VALUES (?,?,?,?,?,?,?)`, sid,user.id,csrf,now(),expires,ip,req.headers['user-agent']||'');
    audit({actor:user, action:'auth.login.success', entityType:'user', entityId:user.id, ip});
    let dest = '/erp';
    if (user.role==='parent' || user.role==='student') dest = '/portal';
    else if (user.role==='teacher') dest = '/erp/teacher';
    else if (user.role==='guard') dest = '/erp/transport';
    else if (user.role==='accountant') dest = '/erp/fees';
    else if (user.role==='principal') dest = '/erp';
    else if (user.role==='admin') dest = '/erp';
    return redirect(res,dest,{ 'Set-Cookie':[`sid=${encodeURIComponent(sid)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=28800${COOKIE_SECURE}`, `login_csrf=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${COOKIE_SECURE}`] });
  }
  if (method==='POST' && pathname==='/logout') {
    const b=await parseBody(req); if(!session || !requireCsrf(session,b)) return redirect(res,'/login');
    run(`DELETE FROM sessions WHERE id=?`, session.id);
    audit({actor:session.user, action:'auth.logout', entityType:'user', entityId:session.user.id, ip});
    return redirect(res,'/',{ 'Set-Cookie':`sid=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${COOKIE_SECURE}` });
  }

  // ERP auth guard
  if (pathname.startsWith('/erp')) {
    const s=requireAuth(req,res); if(!s) return;
    if (s.user.must_change_password && !(method==='GET' && pathname==='/erp/change-password') && !(method==='POST' && pathname==='/erp/change-password') && !(method==='POST' && pathname==='/logout')) {
      return redirect(res,'/erp/change-password');
    }
    if ((s.user.role==='parent' || s.user.role==='student') && pathname === '/erp') {
      return redirect(res,'/portal');
    }
    // GET pages
    if (method==='GET' && pathname==='/erp') return send(res,200,dashboard(s));
    if (method==='GET' && pathname==='/erp/teacher') { if(!can(s,['admin','principal','teacher'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s)); return send(res,200,teacherPage(s)); }
    if (method==='GET' && pathname==='/erp/students') { if(!can(s,['admin','principal','teacher','accountant'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s)); return send(res,200,studentsPage(s)); }
    if (method==='GET' && pathname==='/erp/attendance') { if(!can(s,['admin','principal','teacher','accountant'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s)); return send(res,200,attendancePage(s)); }
    if (method==='GET' && pathname==='/erp/attendance/class') { if(!can(s,['admin','principal','teacher'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s)); return send(res,200,classAttendancePage(s, url.searchParams.get('assignment_id')||'')); }
    if (method==='GET' && pathname==='/erp/homework') { if(!can(s,['admin','principal','teacher','accountant'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s)); return send(res,200,homeworkPage(s)); }
    if (method==='GET' && pathname==='/erp/transport') { if(!can(s,['admin','principal','teacher','guard','accountant'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s)); return send(res,200,transportPage(s)); }
    if (method==='GET' && pathname==='/erp/notifications') { if(!can(s,['admin','principal'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s)); return send(res,200,notificationsPage(s)); }
    if (method==='POST' && pathname==='/erp/notifications/send-demo') {
      if(!can(s,['admin','principal'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s));
      const rows=q(`SELECT id FROM notifications WHERE status='queued' OR status IS NULL OR status=''`);
      for(const r of rows){ try { run(`UPDATE notifications SET status='sent_demo' WHERE id=?`, r.id); } catch(e) { run(`UPDATE notifications SET status=? WHERE id=?`, 'sent_demo', r.id); } }
      audit({actor:s.user,action:'notifications.demo.send',entityType:'notification',entityId:'bulk',newValue:{count:rows.length},ip});
      return send(res,200,notificationsPage(s, `Demo send complete: ${rows.length} notification(s) marked as sent_demo.`));
    }
    if (method==='GET' && pathname==='/erp/staff') { if(!can(s,['admin','principal'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s)); return send(res,200,staffPage(s)); }
    if (method==='GET' && pathname==='/erp/emergency') { if(!can(s,['admin','principal','teacher','guard','staff'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s)); return send(res,200,emergencyPage(s)); }
    if (method==='GET' && pathname==='/erp/masters') { if(!can(s,['admin','principal'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s)); return send(res,200,mastersPage(s)); }
    if (method==='GET' && pathname==='/erp/timetable') { if(!can(s,['admin','principal','teacher'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s)); return send(res,200,timetablePage(s)); }
    if (method==='GET' && pathname==='/erp/exams') { if(!can(s,['admin','principal','teacher','accountant'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s)); return send(res,200,examsPage(s)); }
    if (method==='GET' && pathname==='/erp/certificates') { if(!can(s,['admin','principal','accountant'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s)); return send(res,200,certificatesPage(s)); }
    if (method==='GET' && pathname==='/erp/library') { if(!can(s,['admin','principal','teacher','accountant'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s)); return send(res,200,libraryPage(s)); }
    if (method==='GET' && pathname==='/erp/assets') { if(!can(s,['admin','principal'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s)); return send(res,200,assetsPage(s)); }
    if (method==='GET' && pathname==='/erp/leaves') { if(!can(s,['admin','principal','teacher','accountant','guard','staff'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s)); return send(res,200,leavesPage(s)); }
    if (method==='GET' && pathname==='/erp/reports') { if(!can(s,['admin','principal','accountant'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s)); return send(res,200,reportsPage(s)); }
    if (method==='GET' && pathname==='/erp/fees') { if(!can(s,['admin','principal','accountant'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s)); return send(res,200,feesPage(s)); }
    if (method==='GET' && pathname==='/erp/tickets') { if(!can(s,['admin','principal','teacher','accountant','guard'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s)); return send(res,200,ticketsPage(s)); }
    if (method==='GET' && pathname==='/erp/admissions') { if(!can(s,['admin','principal','accountant'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s)); return send(res,200,admissionsPage(s)); }
    if (method==='GET' && pathname==='/erp/contact-messages') { if(!can(s,['admin','principal'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s)); return send(res,200,contactMessagesPage(s)); }
    if (method==='GET' && pathname==='/erp/notices') { if(!can(s,['admin','principal','teacher','accountant','guard'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s)); return send(res,200,noticesPage(s)); }
    if (method==='GET' && pathname==='/erp/audit') { if(!can(s,['admin','principal'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s)); return send(res,200,auditPage(s)); }
    if (method==='GET' && pathname==='/erp/users') { if(!can(s,['admin'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied (admin only).</div>',s)); return send(res,200,usersPage(s)); }
    if (method==='GET' && pathname==='/erp/change-password') { return send(res,200,pageErp('Change Password', `<div class="card" style="max-width:520px"><h2>Change Password</h2><p class="muted">For security, please change your password before continuing.</p><form method="post" action="/erp/change-password"><input type="hidden" name="csrf" value="${esc(s.csrf)}"/><label>New Password (min 8 chars)</label><input type="password" name="new_password" required/><label>Confirm Password</label><input type="password" name="confirm_password" required/><div style="margin-top:10px"><button class="btn">Update Password</button></div></form></div>`, s)); }
    if (method==='GET' && pathname==='/erp/export/students.csv') {
      if(!can(s,['admin','principal','accountant','teacher'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s));
      const rows=q(`SELECT admission_no,name,class_name,section,dob,guardian_name,guardian_phone,address,status FROM students WHERE deleted_at IS NULL ORDER BY class_name,section,name`);
      const csv=['admission_no,name,class,section,dob,guardian_name,guardian_phone,address,status', ...rows.map(r=>[r.admission_no,r.name,r.class_name,r.section,r.dob||'',r.guardian_name||'',r.guardian_phone||'',r.address||'',r.status].map(v=>`"${String(v).replace(/"/g,'""')}"`).join(','))].join('\n');
      const body=Buffer.from(csv); res.writeHead(200,{...SECURITY_HEADERS,'content-type':'text/csv; charset=utf-8','content-disposition':'attachment; filename="students.csv"'}); return res.end(body);
    }
    if (method==='GET' && pathname==='/erp/export/payments.csv') {
      if(!can(s,['admin','principal','accountant'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s));
      const rows=q(`SELECT p.receipt_no,i.invoice_no,s.admission_no,s.name student_name,p.amount,p.mode,p.reference,p.status,p.received_at FROM payments p JOIN fee_invoices i ON i.id=p.invoice_id JOIN students s ON s.id=p.student_id ORDER BY p.received_at DESC`);
      const csv=['receipt_no,invoice_no,admission_no,student_name,amount,mode,reference,status,received_at', ...rows.map(r=>[r.receipt_no,r.invoice_no,r.admission_no,r.student_name,r.amount,r.mode,r.reference||'',r.status,r.received_at].map(v=>`"${String(v).replace(/"/g,'""')}"`).join(','))].join('\n');
      const body=Buffer.from(csv); res.writeHead(200,{...SECURITY_HEADERS,'content-type':'text/csv; charset=utf-8','content-disposition':'attachment; filename="payments.csv"'}); return res.end(body);
    }


    // POST actions
    const b = await parseBody(req);
    if(!requireCsrf(s,b)) return send(res,403,pageErp('Security','<div class="card">Invalid CSRF token. Refresh and try again.</div>',s));

    if (method==='POST' && pathname==='/erp/students/create') {
      if(!can(s,['admin','principal','teacher','accountant'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s));
      const adm=String(b.admission_no||'').trim(); const name=String(b.name||'').trim();
      if(!adm||!name||!b.class_name||!b.section) return send(res,400,studentsPage(s,'Admission no, name, class, section required.'));
      try {
        const sid=id('stu_');
        run(`INSERT INTO students (id,admission_no,name,class_name,section,dob,guardian_name,guardian_phone,address,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
          sid,adm,name,String(b.class_name).trim(),String(b.section).trim(),b.dob||null,String(b.guardian_name||'').trim(),String(b.guardian_phone||'').trim(),String(b.address||'').trim(),b.status==='inactive'?'inactive':'active',now(),now());
        audit({actor:s.user, action:'student.create', entityType:'student', entityId:sid, newValue:{admission_no:adm,name}, ip});
        return redirect(res,'/erp/students');
      } catch(e){ console.error(e); return send(res,400,studentsPage(s,'Could not save student. Check admission number is unique and fields are valid.')); }
    }

    if (method==='POST' && pathname==='/erp/students/delete') {
      if(!can(s,['admin','principal'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s));
      const row=get(`SELECT * FROM students WHERE id=? AND deleted_at IS NULL`, b.id);
      if(row){ run(`UPDATE students SET deleted_at=?, updated_at=? WHERE id=?`, now(), now(), b.id); audit({actor:s.user, action:'student.soft_delete', entityType:'student', entityId:b.id, oldValue:row, reason:'soft delete by admin/principal', ip}); }
      return redirect(res,'/erp/students');
    }

    if (method==='POST' && pathname==='/erp/attendance/mark') {
      if(!can(s,['admin','principal','teacher'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s));
      const date=String(b.date||'').slice(0,10); const sid=String(b.student_id||''); const status=String(b.status||'present');
      if(!date||!sid) return send(res,400,attendancePage(s,'Date and student required.'));
      const stu=get(`SELECT id,class_name,section FROM students WHERE id=? AND deleted_at IS NULL`, sid);
      if(!stu) return send(res,400,attendancePage(s,'Student not found.'));
      if(s.user.role==='teacher'){
        const me=getTeacherForUser(s);
        const allowed = me && get(`SELECT id FROM teacher_assignments WHERE teacher_id=? AND class_name=? AND section=?`, me.id, stu.class_name, stu.section);
        if(!allowed) return send(res,403,pageErp('Forbidden','<div class="card">You can mark attendance only for your assigned class/section.</div>',s));
      }
      const existing=get(`SELECT * FROM attendance WHERE student_id=? AND date=?`, sid, date);
      if(existing){ run(`UPDATE attendance SET status=?, remark=?, marked_by=? WHERE id=?`, status, String(b.remark||''), s.user.name, existing.id); audit({actor:s.user, action:'attendance.update', entityType:'attendance', entityId:existing.id, oldValue:existing, newValue:{status,remark:b.remark}, ip}); }
      else { const aid=id('att_'); run(`INSERT INTO attendance (id,student_id,date,status,remark,marked_by,created_at) VALUES (?,?,?,?,?,?,?)`, aid,sid,date,status,String(b.remark||''),s.user.name,now()); audit({actor:s.user, action:'attendance.mark', entityType:'attendance', entityId:aid, newValue:{student_id:sid,date,status}, ip}); }
      return redirect(res,'/erp/attendance');
    }

    if (method==='POST' && pathname==='/erp/fees/invoice') {
      if(!can(s,['admin','principal','accountant'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s));
      const amt=Number(b.amount_due||0); const disc=Number(b.discount||0); if(!(amt>0) || disc<0 || disc>amt) return send(res,400,feesPage(s,'Invalid amount/discount.'));
      const invNo='INV-'+Date.now().toString().slice(-10);
      const iid=id('inv_'); const net=(amt-disc).toFixed(2);
      run(`INSERT INTO fee_invoices (id,invoice_no,student_id,session_name,month_name,due_date,amount_due,discount,net_amount,status,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        iid,invNo,String(b.student_id),String(b.session_name||'2026-27'),String(b.month_name||''),b.due_date||null,amt.toFixed(2),disc.toFixed(2),net,'issued',s.user.name,now(),now());
      audit({actor:s.user, action:'fee.invoice.create', entityType:'fee_invoice', entityId:iid, newValue:{invoice_no:invNo,net}, ip});
      return redirect(res,'/erp/fees');
    }

    if (method==='POST' && pathname==='/erp/fees/pay') {
      if(!can(s,['admin','principal','accountant'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s));
      const inv=get(`SELECT * FROM fee_invoices WHERE id=? AND deleted_at IS NULL`, b.invoice_id);
      if(!inv) return send(res,404,feesPage(s,'Invoice not found.'));
      if(inv.status==='paid') return send(res,400,feesPage(s,'Invoice already paid (idempotent guard).'));
      const idem=String(b.idempotency_key||'').trim();
      if(idem){ const existing=get(`SELECT id FROM payments WHERE idempotency_key=?`, idem); if(existing) return redirect(res,'/erp/fees'); }
      const receipt='RCPT-'+Date.now().toString().slice(-10);
      const pid=id('pay_');
      const mode=clip(b.mode||'Cash',20); if(!['Cash','UPI','Cheque','Online'].includes(mode)) return send(res,400,feesPage(s,'Invalid payment mode.'));
      const ref=clip(b.reference,80);
      run(`INSERT INTO payments (id,receipt_no,invoice_id,student_id,amount,mode,reference,idempotency_key,status,received_by,received_at,notes) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
        pid,receipt,inv.id,inv.student_id,inv.net_amount,mode,ref,idem||null,'success',s.user.name,now(),'');
      run(`UPDATE fee_invoices SET status='paid', updated_at=? WHERE id=?`, now(), inv.id);
      audit({actor:s.user, action:'fee.payment.receive', entityType:'payment', entityId:pid, newValue:{receipt,invoice_id:inv.id,amount:inv.net_amount,mode:b.mode,reference:b.reference}, ip});
      return redirect(res,'/erp/fees');
    }

    if (method==='POST' && pathname==='/erp/masters/class') {
      if(!can(s,['admin','principal'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s));
      const name=clip(b.name,40); if(!name) return send(res,400,mastersPage(s,'Class name required.'));
      run(`INSERT OR IGNORE INTO classes (id,name,sort_order,status) VALUES (?,?,?,?)`, id('cls_'), name, Number(b.sort_order||0), 'active');
      audit({actor:s.user,action:'class.create',entityType:'class',entityId:name,ip}); return redirect(res,'/erp/masters');
    }
    if (method==='POST' && pathname==='/erp/masters/section') {
      if(!can(s,['admin','principal'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s));
      const class_name=clip(b.class_name,40); const name=clip(b.name,20);
      if(!class_name||!name) return send(res,400,mastersPage(s,'Class and section required.'));
      run(`INSERT OR IGNORE INTO sections (id,class_name,name,status) VALUES (?,?,?,?)`, id('sec_'), class_name, name, 'active');
      audit({actor:s.user,action:'section.create',entityType:'section',entityId:class_name+'-'+name,ip}); return redirect(res,'/erp/masters');
    }
    if (method==='POST' && pathname==='/erp/masters/subject') {
      if(!can(s,['admin','principal'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s));
      const name=clip(b.name,80); if(!name) return send(res,400,mastersPage(s,'Subject name required.'));
      run(`INSERT OR IGNORE INTO subjects (id,name,code) VALUES (?,?,?)`, id('sub_'), name, clip(b.code,30));
      audit({actor:s.user,action:'subject.create',entityType:'subject',entityId:name,ip}); return redirect(res,'/erp/masters');
    }
    if (method==='POST' && pathname==='/erp/timetable/create') {
      if(!can(s,['admin','principal'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s));
      run(`INSERT INTO timetable (id,class_name,section,day_of_week,period_name,subject_id,teacher_id,start_time,end_time,room) VALUES (?,?,?,?,?,?,?,?,?,?)`,
        id('tt_'), clip(b.class_name,40), clip(b.section,20), clip(b.day_of_week,20), clip(b.period_name,40), clip(b.subject_id,80)||null, clip(b.teacher_id,80)||null, clip(b.start_time,20), clip(b.end_time,20), clip(b.room,40));
      audit({actor:s.user,action:'timetable.create',entityType:'timetable',entityId:clip(b.class_name,40),ip});
      return redirect(res,'/erp/timetable');
    }
    if (method==='POST' && pathname==='/erp/masters/fee-head') {
      if(!can(s,['admin','principal'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s));
      const name=clip(b.name,80); const amount=Number(b.amount||0);
      if(!name||!(amount>=0)) return send(res,400,mastersPage(s,'Fee head name/amount required.'));
      run(`INSERT INTO fee_heads (id,name,amount,frequency,class_name,session_name,status) VALUES (?,?,?,?,?,?,?)`, id('fh_'), name, amount, clip(b.frequency,30)||'monthly', clip(b.class_name,40), clip(b.session_name,20), 'active');
      audit({actor:s.user,action:'fee_head.create',entityType:'fee_head',entityId:name,newValue:{amount},ip}); return redirect(res,'/erp/masters');
    }
    if (method==='POST' && pathname==='/erp/exams/create') {
      if(!can(s,['admin','principal','teacher'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s));
      const name=clip(b.name,120); if(!name) return send(res,400,examsPage(s,'Exam name required.'));
      run(`INSERT INTO exams (id,name,session_name,class_name,term,status,created_at) VALUES (?,?,?,?,?,?,?)`, id('ex_'), name, clip(b.session_name,20), clip(b.class_name,40), clip(b.term,40), 'draft', now());
      audit({actor:s.user,action:'exam.create',entityType:'exam',entityId:name,ip}); return redirect(res,'/erp/exams');
    }
    if (method==='POST' && pathname==='/erp/exams/marks') {
      if(!can(s,['admin','principal','teacher'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s));
      const exam_id=clip(b.exam_id,80); const student_id=clip(b.student_id,80); const subject_id=clip(b.subject_id,80);
      if(!exam_id||!student_id||!subject_id) return send(res,400,examsPage(s,'Exam, student, subject required.'));
      run(`INSERT INTO exam_marks (id,exam_id,student_id,subject_id,marks_obtained,max_marks,grade,remarks) VALUES (?,?,?,?,?,?,?,?)
           ON CONFLICT(exam_id,student_id,subject_id) DO UPDATE SET marks_obtained=excluded.marks_obtained,max_marks=excluded.max_marks,grade=excluded.grade,remarks=excluded.remarks`,
        id('mk_'), exam_id, student_id, subject_id, Number(b.marks_obtained||0), Number(b.max_marks||100), clip(b.grade,20), clip(b.remarks,200));
      audit({actor:s.user,action:'exam.marks.save',entityType:'exam_marks',entityId:exam_id,newValue:{student_id,subject_id},ip}); return redirect(res,'/erp/exams');
    }
    if (method==='POST' && pathname==='/erp/certificates/create') {
      if(!can(s,['admin','principal','accountant'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s));
      const cert_type=clip(b.cert_type,80); if(!cert_type) return send(res,400,certificatesPage(s,'Certificate type required.'));
      const cert_no='CERT-'+Date.now().toString().slice(-8);
      run(`INSERT INTO certificates (id,student_id,cert_type,cert_no,issue_date,status,remarks,created_at) VALUES (?,?,?,?,?,?,?,?)`, id('cert_'), clip(b.student_id,80)||null, cert_type, cert_no, clip(b.issue_date,20)||fmtDate(now()), 'issued', clip(b.remarks,300), now());
      audit({actor:s.user,action:'certificate.create',entityType:'certificate',entityId:cert_no,newValue:{cert_type},ip}); return redirect(res,'/erp/certificates');
    }
    if (method==='POST' && pathname==='/erp/library/books/create') {
      if(!can(s,['admin','principal'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s));
      const title=clip(b.title,160); if(!title) return send(res,400,libraryPage(s,'Book title required.'));
      const copies=Math.max(1, Number(b.copies_total||1));
      run(`INSERT INTO books (id,title,author,isbn,copies_total,copies_available,status,created_at) VALUES (?,?,?,?,?,?,?,?)`, id('bk_'), title, clip(b.author,120), clip(b.isbn,40), copies, copies, 'active', now());
      audit({actor:s.user,action:'book.create',entityType:'book',entityId:title,ip}); return redirect(res,'/erp/library');
    }
    if (method==='POST' && pathname==='/erp/library/return') {
      if(!can(s,['admin','principal','teacher'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s));
      const idv=clip(b.id,80); const bookId=clip(b.book_id,80);
      const row=get(`SELECT * FROM book_issues WHERE id=?`, idv);
      if(row && row.status!=='returned'){
        run(`UPDATE book_issues SET status='returned', returned_on=? WHERE id=?`, fmtDate(now()), idv);
        run(`UPDATE books SET copies_available = copies_available + 1 WHERE id=?`, bookId);
        audit({actor:s.user,action:'book.return',entityType:'book_issue',entityId:idv,ip});
      }
      return redirect(res,'/erp/library');
    }
    if (method==='POST' && pathname==='/erp/library/issue') {
      if(!can(s,['admin','principal','teacher'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s));
      const book_id=clip(b.book_id,80); const student_id=clip(b.student_id,80);
      const book=get(`SELECT * FROM books WHERE id=?`, book_id);
      if(!book || (book.copies_available||0) < 1) return send(res,400,libraryPage(s,'Book not available.'));
      run(`INSERT INTO book_issues (id,book_id,student_id,issued_on,due_on,status) VALUES (?,?,?,?,?,?)`, id('bi_'), book_id, student_id, fmtDate(now()), clip(b.due_on,20)||null, 'issued');
      run(`UPDATE books SET copies_available = MAX(0, copies_available-1) WHERE id=?`, book_id);
      audit({actor:s.user,action:'book.issue',entityType:'book_issue',entityId:book_id,newValue:{student_id},ip}); return redirect(res,'/erp/library');
    }
    if (method==='POST' && pathname==='/erp/assets/create') {
      if(!can(s,['admin','principal'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s));
      const name=clip(b.name,120); if(!name) return send(res,400,assetsPage(s,'Asset name required.'));
      run(`INSERT INTO assets (id,name,category,location,quantity,condition_status,status,created_at) VALUES (?,?,?,?,?,?,?,?)`, id('ast_'), name, clip(b.category,60), clip(b.location,120), Math.max(1,Number(b.quantity||1)), 'ok', 'active', now());
      audit({actor:s.user,action:'asset.create',entityType:'asset',entityId:name,ip}); return redirect(res,'/erp/assets');
    }
    if (method==='POST' && pathname==='/erp/leaves/create') {
      if(!session) return redirect(res,'/login');
      const name=clip(b.name,100)||session.user.name; const from_date=clip(b.from_date,20); const to_date=clip(b.to_date,20);
      if(!from_date||!to_date) return send(res,400,leavesPage(s,'From/to date required.'));
      run(`INSERT INTO leave_requests (id,user_id,role,name,from_date,to_date,reason,status,created_at) VALUES (?,?,?,?,?,?,?,?,?)`, id('lv_'), session.user.id, session.user.role, name, from_date, to_date, clip(b.reason,500), 'pending', now());
      audit({actor:s.user,action:'leave.create',entityType:'leave_request',entityId:session.user.id,ip}); return redirect(res,'/erp/leaves');
    }
    if (method==='POST' && pathname==='/erp/leaves/status') {
      if(!can(s,['admin','principal'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s));
      const idv=clip(b.id,80); const st=clip(b.status,20);
      if(!['pending','approved','rejected'].includes(st)) return send(res,400,leavesPage(s,'Invalid status.'));
      run(`UPDATE leave_requests SET status=? WHERE id=?`, st, idv);
      audit({actor:s.user,action:'leave.status',entityType:'leave_request',entityId:idv,newValue:{status:st},ip}); return redirect(res,'/erp/leaves');
    }
    if (method==='POST' && pathname==='/erp/staff/create') {
      if(!can(s,['admin','principal'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s));
      const name=clip(b.name,100); if(!name) return send(res,400,staffPage(s,'Name is required.'));
      run(`INSERT INTO staff (id,name,role,phone,email,qualification,status,created_at) VALUES (?,?,?,?,?,?,?,?)`, id('stf_'), name, clip(b.role,40), clip(b.phone,30), clip(b.email,120), clip(b.qualification,120), ['active','inactive'].includes(b.status)?b.status:'active', now());
      audit({actor:s.user, action:'staff.create', entityType:'staff', entityId:name, ip});
      return redirect(res,'/erp/staff');
    }
    if (method==='POST' && pathname==='/erp/tickets/create') {
      if(!can(s,['admin','principal','teacher','accountant','guard'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s));
      const title=clip(b.title,150); const location=clip(b.location,120);
      if(!title||!location) return send(res,400,ticketsPage(s,'Title and location required.'));
      const tno='TKT-'+Date.now().toString().slice(-8);
      const tid=id('tkt_');
      run(`INSERT INTO tickets (id,ticket_no,category,location,asset_tag,title,description,priority,status,reported_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        tid,tno,clip(b.category,40)||'Other',location,clip(b.asset_tag,60),title,clip(b.description,1000),clip(b.priority,20)||'medium','reported',s.user.name,now(),now());
      audit({actor:s.user, action:'ticket.create', entityType:'ticket', entityId:tid, newValue:{ticket_no:tno,title:b.title,category:b.category}, ip});
      return redirect(res,'/erp/tickets');
    }
    if (method==='POST' && pathname==='/erp/tickets/status') {
      if(!can(s,['admin','principal','teacher','accountant'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s));
      const row=get(`SELECT * FROM tickets WHERE id=?`, b.id);
      if(row){
        const allowed=['reported','assigned','in_progress','resolved','verified','closed'];
        const status=clip(b.status||row.status,30);
        if(!allowed.includes(status)) return send(res,400,ticketsPage(s,'Invalid ticket status.'));
        run(`UPDATE tickets SET status=?, updated_at=?, closed_at=? WHERE id=?`, status, now(), status==='closed'?now():row.closed_at, b.id);
        audit({actor:s.user, action:'ticket.status.update', entityType:'ticket', entityId:b.id, oldValue:{status:row.status}, newValue:{status}, ip});
      }
      return redirect(res,'/erp/tickets');
    }

    if (method==='POST' && pathname==='/erp/contact-messages/status') {
      if(!can(s,['admin','principal'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s));
      const idv=clip(b.id,80); const st=clip(b.status,20);
      if(!['new','called','closed'].includes(st)) return send(res,400,contactMessagesPage(s,'Invalid status.'));
      run(`UPDATE contact_messages SET status=? WHERE id=?`, st, idv);
      audit({actor:s.user,action:'contact.status.update',entityType:'contact_message',entityId:idv,newValue:{status:st},ip});
      return redirect(res,'/erp/contact-messages');
    }
    if (method==='POST' && pathname==='/erp/admissions/create') {
      if(!can(s,['admin','principal','accountant','teacher'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s));
      const name=clip(b.student_name,120); const cls=clip(b.class_applied,40);
      if(!name||!cls) return send(res,400,admissionsPage(s,'Student name and class required.'));
      const no='INQ-'+Date.now().toString().slice(-8);
      run(`INSERT INTO admissions (id,inquiry_no,student_name,class_applied,guardian_name,phone,notes,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)`,
        id('inq_'), no, name, cls, clip(b.guardian_name,120), clip(b.phone,30), clip(b.notes,500), 'inquiry', now(), now());
      audit({actor:s.user, action:'admission.create', entityType:'admission', entityId:no, newValue:{student_name:b.student_name,class_applied:b.class_applied}, ip});
      return redirect(res,'/erp/admissions');
    }
    if (method==='POST' && pathname==='/erp/admissions/status') {
      if(!can(s,['admin','principal','accountant'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s));
      const row=get(`SELECT * FROM admissions WHERE id=?`, b.id);
      if(row){
        const allowed=['inquiry','applied','verified','approved','rejected','enrolled'];
        const status=clip(b.status||row.status,30);
        if(!allowed.includes(status)) return send(res,400,admissionsPage(s,'Invalid admission status.'));
        run(`UPDATE admissions SET status=?, updated_at=? WHERE id=?`, status, now(), b.id);
        audit({actor:s.user, action:'admission.status.update', entityType:'admission', entityId:row.inquiry_no, oldValue:{status:row.status}, newValue:{status}, ip});
      }
      return redirect(res,'/erp/admissions');
    }

    if (method==='POST' && pathname==='/erp/notices/create') {
      if(!can(s,['admin','principal'])) return send(res,403,pageErp('Forbidden','<div class="card">Only admin/principal can publish notices.</div>',s));
      run(`INSERT INTO notices (id,title,body,audience,status,published_at,created_by) VALUES (?,?,?,?,?,?,?)`, id('ntc_'), String(b.title||'').trim(), String(b.body||'').trim(), String(b.audience||'all'), 'published', now(), s.user.name);
      audit({actor:s.user, action:'notice.publish', entityType:'notice', newValue:{title:b.title,audience:b.audience}, ip});
      return redirect(res,'/erp/notices');
    }

    if (method==='POST' && pathname==='/erp/attendance/class') {
      if(!can(s,['admin','principal','teacher'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s));
      const a=get(`SELECT ta.*, sub.name subject_name, t.name teacher_name FROM teacher_assignments ta JOIN subjects sub ON sub.id=ta.subject_id JOIN teachers t ON t.id=ta.teacher_id WHERE ta.id=?`, b.assignment_id);
      if(!a) return send(res,404,pageErp('Not found','<div class="card">Assignment not found.</div>',s));
      if(s.user.role==='teacher'){ const me=getTeacherForUser(s); if(!me || me.id !== a.teacher_id) return send(res,403,pageErp('Forbidden','<div class="card">You can only post for your own assignment.</div>',s)); }
      if(s.user.role==='teacher'){ const me=getTeacherForUser(s); if(!me || me.id !== a.teacher_id) return send(res,403,pageErp('Forbidden','<div class="card">You can only mark attendance for your own assignment.</div>',s)); }
      const date=clip(b.date,10); const period=clip(b.period_name||a.period_name||'Period',40);
      if(!date) return send(res,400,classAttendancePage(s,a.id,'Date required.'));
      const sessId=id('atts_');
      run(`INSERT INTO attendance_sessions (id,date,class_name,section,subject_id,period_name,teacher_id,teacher_name,created_at) VALUES (?,?,?,?,?,?,?,?,?)`, sessId,date,a.class_name,a.section,a.subject_id,period,a.teacher_id,a.teacher_name,now());
      const students=q(`SELECT * FROM students WHERE deleted_at IS NULL AND class_name=? AND section=?`, a.class_name,a.section);
      let absent=0, present=0;
      for(const st of students){
        const status=clip(b['status_'+st.id]||'present',20);
        const safe=['present','absent','late','leave'].includes(status)?status:'present';
        const remark=clip(b['remark_'+st.id]||'',200);
        const reason=clip(b['reason_'+st.id]||'',60);
        const entryId=id('atte_');
        run(`INSERT OR REPLACE INTO attendance_entries (id,session_id,student_id,status,remark,created_at) VALUES (?,?,?,?,?,?)`, entryId,sessId,st.id,safe,remark,now());
        // also keep simple daily attendance table
        const existing=get(`SELECT id FROM attendance WHERE student_id=? AND date=?`, st.id, date);
        if(existing) run(`UPDATE attendance SET status=?, remark=?, marked_by=? WHERE id=?`, safe, remark, s.user.name, existing.id);
        else run(`INSERT INTO attendance (id,student_id,date,status,remark,marked_by,created_at) VALUES (?,?,?,?,?,?,?)`, id('att_'),st.id,date,safe,remark,s.user.name,now());
        if(safe==='present') present++; else absent++;
        if(safe==='absent' || safe==='late'){
          const caseId=id('abs_');
          const busStatus = (reason==='Bus missed'||reason==='Bus late') ? (remark||reason) : '';
          run(`INSERT INTO absence_cases (id,attendance_entry_id,student_id,date,class_name,section,subject_name,reason,details,bus_status,parent_phone,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
            caseId,entryId,st.id,date,a.class_name,a.section,a.subject_name,reason|| (safe==='late'?'Late':'Unknown'),remark,busStatus,st.guardian_phone||'', 'open', now(), now());
          const msg = `${st.name} (${a.class_name}-${a.section}) ${safe} in ${a.subject_name} on ${date} ${period}. Reason: ${reason||'Not specified'}. ${busStatus?('Bus: '+busStatus):''}`.trim();
          run(`INSERT INTO notifications (id,channel,recipient_type,recipient,student_id,message,ref_type,ref_id,status,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)`,
            id('ntf_'),'SMS','parent',st.guardian_phone||'',st.id,msg,'absence_case',caseId,'queued',now());
        }
      }
      audit({actor:s.user, action:'attendance.class.submit', entityType:'attendance_session', entityId:sessId, newValue:{class:a.class_name,section:a.section,subject:a.subject_name,date,present,absent}, ip});
      return send(res,200,pageErp('Attendance Saved', `<div class="card"><h2>Attendance Submitted</h2><p>Class ${esc(a.class_name)}-${esc(a.section)} ${esc(a.subject_name)} (${esc(date)}) saved.</p><p><b>Present:</b> ${present} &nbsp; <b>Absent/Late/Leave:</b> ${absent}</p><p class="muted">Parent SMS/app notifications queued for absent/late students.</p><a class="btn" href="/erp/teacher">Back to Teacher Workspace</a> <a class="btn alt" href="/erp/notifications">View SMS Log</a></div>`, s));
    }

    if (method==='POST' && pathname==='/erp/homework/create') {
      if(!can(s,['admin','principal','teacher'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s));
      const a=get(`SELECT ta.*, sub.name subject_name, t.name teacher_name FROM teacher_assignments ta JOIN subjects sub ON sub.id=ta.subject_id JOIN teachers t ON t.id=ta.teacher_id WHERE ta.id=?`, b.assignment_id);
      if(!a) return send(res,404,pageErp('Not found','<div class="card">Assignment not found.</div>',s));
      const title=clip(b.title,150); if(!title) return send(res,400,teacherPage(s,'Title required.'));
      const type=clip(b.type,30); const allowed=['Homework','Classwork','Notes','Assignment']; const safeType=allowed.includes(type)?type:'Homework';
      const hid=id('hw_');
      run(`INSERT INTO homework (id,class_name,section,subject_id,teacher_id,teacher_name,type,title,description,due_date,status,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
        hid,a.class_name,a.section,a.subject_id,a.teacher_id,a.teacher_name,safeType,title,clip(b.description,2000),clip(b.due_date,10)||null,'published',now());
      // notify parents of class (demo: one summary notification)
      const students=q(`SELECT * FROM students WHERE deleted_at IS NULL AND class_name=? AND section=?`, a.class_name,a.section);
      for(const st of students){
        const msg = `${safeType} posted for ${a.class_name}-${a.section} ${a.subject_name}: ${title}. Due: ${clip(b.due_date,10)||'N/A'}.`;
        run(`INSERT INTO notifications (id,channel,recipient_type,recipient,student_id,message,ref_type,ref_id,status,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)`,
          id('ntf_'),'SMS','parent',st.guardian_phone||'',st.id,msg,'homework',hid,'queued',now());
      }
      audit({actor:s.user, action:'homework.create', entityType:'homework', entityId:hid, newValue:{class:a.class_name,section:a.section,title,type:safeType}, ip});
      return redirect(res,'/erp/teacher');
    }

    if (method==='POST' && pathname==='/erp/transport/trip') {
      if(!can(s,['admin','principal','teacher','guard'])) return send(res,403,pageErp('Forbidden','<div class="card">Access denied.</div>',s));
      const route=get(`SELECT * FROM bus_routes WHERE id=?`, b.route_id); if(!route) return send(res,400,transportPage(s,'Route not found.'));
      const status=clip(b.status,30); const allowed=['On Time','Delayed','Breakdown','Cancelled'];
      if(!allowed.includes(status)) return send(res,400,transportPage(s,'Invalid status.'));
      run(`INSERT INTO bus_trips (id,route_id,trip_date,direction,status,delay_minutes,reason,updated_at) VALUES (?,?,?,?,?,?,?,?)`,
        id('trip_'), route.id, clip(b.trip_date,10)||fmtDate(now()), clip(b.direction,20)||'Morning', status, Number(b.delay_minutes||0), clip(b.reason,200), now());
      audit({actor:s.user, action:'transport.trip.update', entityType:'bus_trip', entityId:route.id, newValue:{route:route.route_name,status,delay:b.delay_minutes}, ip});
      return redirect(res,'/erp/transport');
    }

    if (method==='POST' && pathname==='/erp/backup') {
      if(!can(s,['admin'])) return send(res,403,pageErp('Forbidden','<div class="card">Admin only.</div>',s));
      const dataDir=path.join(import.meta.dirname,'data'); const dbPath=path.join(dataDir,'erp.db'); const backupsDir=path.join(dataDir,'backups');
      fs.mkdirSync(backupsDir,{recursive:true}); const ts=new Date().toISOString().replace(/[:.]/g,'-'); const out=path.join(backupsDir,`erp-backup-${ts}.db`);
      try {
        db.exec(`VACUUM INTO '${out.replace(/'/g,"''")}'`);
      } catch(e) {
        fs.copyFileSync(dbPath,out); for(const ext of ['-wal','-shm']){ if(fs.existsSync(dbPath+ext)) fs.copyFileSync(dbPath+ext,out+ext); }
      }
      audit({actor:s.user, action:'system.backup.create', entityType:'backup', entityId:path.basename(out), newValue:{file:out}, ip});
      return send(res,200,pageErp('Backup', `<div class="card"><h2>Backup Created</h2><p>File: <code>${esc(out)}</code></p><p class="muted">Backup created (VACUUM INTO when supported). Restore test: stop server, replace app/data/erp.db with backup copy, start server, verify login/data.</p><a class="btn" href="/erp">Back</a></div>`, s));
    }
    if (method==='POST' && pathname==='/erp/change-password') {
      const pw=String(b.new_password||''); const cp=String(b.confirm_password||'');
      if(pw.length < 8) return send(res,400,pageErp('Change Password','<div class="card">Password must be at least 8 characters.</div>',s));
      if(pw!==cp) return send(res,400,pageErp('Change Password','<div class="card">Passwords do not match.</div>',s));
      run(`UPDATE users SET password_hash=?, must_change_password=0, updated_at=? WHERE id=?`, hashPassword(pw), now(), s.user.id);
      run(`DELETE FROM sessions WHERE user_id=? AND id<>?`, s.user.id, s.id);
      audit({actor:s.user, action:'user.password.change', entityType:'user', entityId:s.user.id, ip});
      let dest='/erp';
      if (s.user.role==='parent' || s.user.role==='student') dest='/portal';
      else if (s.user.role==='teacher') dest='/erp/teacher';
      else if (s.user.role==='guard') dest='/erp/transport';
      else if (s.user.role==='accountant') dest='/erp/fees';
      return redirect(res,dest);
    }
    if (method==='POST' && pathname==='/erp/users/map-student') {
      if(!can(s,['admin'])) return send(res,403,pageErp('Forbidden','<div class="card">Admin only.</div>',s));
      const uid=clip(b.user_id,80); const sid=clip(b.student_id,80); const rel=clip(b.relation,30)||'parent';
      const u=get(`SELECT id FROM users WHERE id=?`,uid); const st=get(`SELECT id FROM students WHERE id=?`,sid);
      if(!u||!st) return send(res,400,usersPage(s,'User/student not found.'));
      try { run(`INSERT OR IGNORE INTO user_student_map (id,user_id,student_id,relation,created_at) VALUES (?,?,?,?,?)`, id('map_'),uid,sid,rel,now()); audit({actor:s.user,action:'user.student.map',entityType:'user_student_map',entityId:uid,newValue:{student_id:sid,relation:rel},ip}); } catch(e){ console.error(e); }
      return redirect(res,'/erp/users');
    }
    if (method==='POST' && pathname==='/erp/users/create') {
      if(!can(s,['admin'])) return send(res,403,pageErp('Forbidden','<div class="card">Admin only.</div>',s));
      const username=clip(b.username,40).toLowerCase(); const name=clip(b.name,120); const role=clip(b.role,30);
      const pw=String(b.password||'');
      const allowed=['admin','principal','teacher','accountant','guard','parent','student'];
      if(!username||!name||!allowed.includes(role)) return send(res,400,usersPage(s,'Valid name, username, role required.'));
      if(pw.length < 8) return send(res,400,usersPage(s,'Password must be at least 8 characters.'));
      try {
        const uid=id('usr_');
        run(`INSERT INTO users (id,username,name,role,password_hash,email,phone,status,must_change_password,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
          uid,username,name,role,hashPassword(pw),clip(b.email,120),clip(b.phone,30),'active',1,now(),now());
        audit({actor:s.user, action:'user.create', entityType:'user', entityId:uid, newValue:{username,role,name}, ip});
        return redirect(res,'/erp/users');
      } catch(e){ console.error(e); return send(res,400,usersPage(s,'Could not create user. Username may already exist.')); }
    }
    if (method==='POST' && pathname==='/erp/users/reset-password') {
      if(!can(s,['admin'])) return send(res,403,pageErp('Forbidden','<div class="card">Admin only.</div>',s));
      const pw=String(b.new_password||''); if(pw.length < 8) return send(res,400,usersPage(s,'Password must be at least 8 characters.'));
      const u=get(`SELECT * FROM users WHERE id=?`, b.id); if(u){ run(`UPDATE users SET password_hash=?, must_change_password=1, updated_at=? WHERE id=?`, hashPassword(pw), now(), u.id); run(`DELETE FROM sessions WHERE user_id=?`, u.id); audit({actor:s.user, action:'user.password.reset', entityType:'user', entityId:u.id, newValue:{username:u.username}, ip}); }
      return redirect(res,'/erp/users');
    }

    return send(res,404,pageErp('Not Found','<div class="card">Page not found.</div>',s));
  }

  return send(res,404,pagePublic('Not Found','<div class="card">Page not found.</div>',session,'',''));
}

const server = http.createServer((req,res)=>{ handler(req,res).catch(err=>{ console.error(err); if(!res.headersSent) send(res,500,pagePublic('Error','<div class="card"><h2>Something went wrong</h2><p class="muted">Unexpected error. Please try again or contact admin.</p></div>',null,'','')); }); });
server.listen(PORT, ()=> console.log(`SR DAV ERP running at http://localhost:${PORT}`));
