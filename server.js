const express = require('express');
const session = require('express-session');
const FileStore = require('session-file-store')(session);
const bcrypt = require('bcryptjs');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const app = express();
app.set('trust proxy', 1);
// Carrega .env sem depender de pacote extra
const ENV_FILE = path.join(__dirname, '.env');
if (fs.existsSync(ENV_FILE)) {
  for (const line of fs.readFileSync(ENV_FILE, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (match && !process.env[match[1]]) process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, '');
  }
}
const PORT = process.env.PORT || 3000;
const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'database.json');
fs.mkdirSync(DATA_DIR, { recursive: true });

function loadDB() {
  try { return JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); }
  catch { return { users: [], skills: [], requests: [], messages: [], favorites: [] }; }
}
let db = loadDB();
function saveDB() {
  const temp = DB_FILE + '.tmp';
  fs.writeFileSync(temp, JSON.stringify(db, null, 2));
  fs.renameSync(temp, DB_FILE);
}
const uid = () => crypto.randomUUID();
const clean = value => String(value ?? '').trim();
const publicUser = user => ({ id: user.id, name: user.name, email: user.email, bio: user.bio || '', createdAt: user.createdAt });
const publicSkill = skill => ({ ...skill, owner: publicUser(db.users.find(u => u.id === skill.userId) || { id: skill.userId, name: 'Usuário', email: '', createdAt: '' }) });
const requireAuth = (req, res, next) => req.session.userId ? next() : res.status(401).json({ error: 'Entre na sua conta para continuar.' });

app.use(express.json({ limit: '150kb' }));
app.use(session({
  name: 'nexo.sid',
  secret: process.env.SESSION_SECRET || 'dev-only-change-this-secret-before-deploying',
  resave: false,
  saveUninitialized: false,
  store: new FileStore({ path: path.join(DATA_DIR, 'sessions'), retries: 0, logFn: () => {} }),
  cookie: { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 7 * 24 * 60 * 60 * 1000 }
}));

app.get('/api/health', (req, res) => res.json({ ok: true, name: 'NEXO API' }));
app.get('/api/me', (req, res) => {
  const user = db.users.find(u => u.id === req.session.userId);
  res.json({ user: user ? publicUser(user) : null });
});
app.post('/api/register', async (req, res) => {
  const name = clean(req.body.name), email = clean(req.body.email).toLowerCase(), password = String(req.body.password || '');
  if (name.length < 2 || name.length > 60) return res.status(400).json({ error: 'Informe um nome entre 2 e 60 caracteres.' });
  if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 120) return res.status(400).json({ error: 'Informe um e-mail válido.' });
  if (password.length < 8 || password.length > 100) return res.status(400).json({ error: 'A senha precisa ter pelo menos 8 caracteres.' });
  if (db.users.some(u => u.email === email)) return res.status(409).json({ error: 'Este e-mail já tem uma conta.' });
  const user = { id: uid(), name, email, passwordHash: await bcrypt.hash(password, 12), bio: '', createdAt: new Date().toISOString() };
  db.users.push(user); saveDB(); req.session.userId = user.id;
  res.status(201).json({ user: publicUser(user) });
});
app.post('/api/login', async (req, res) => {
  const email = clean(req.body.email).toLowerCase(), password = String(req.body.password || '');
  const user = db.users.find(u => u.email === email);
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) return res.status(401).json({ error: 'E-mail ou senha incorretos.' });
  req.session.regenerate(err => {
    if (err) return res.status(500).json({ error: 'Não foi possível iniciar a sessão.' });
    req.session.userId = user.id;
    res.json({ user: publicUser(user) });
  });
});
app.post('/api/logout', (req, res) => req.session.destroy(() => res.clearCookie('nexo.sid').json({ ok: true })));
app.patch('/api/profile', requireAuth, (req, res) => {
  const user = db.users.find(u => u.id === req.session.userId);
  const bio = clean(req.body.bio);
  if (bio.length > 240) return res.status(400).json({ error: 'A apresentação pode ter até 240 caracteres.' });
  user.bio = bio; saveDB(); res.json({ user: publicUser(user) });
});

app.get('/api/skills', (req, res) => {
  const q = clean(req.query.q).toLowerCase(), category = clean(req.query.category);
  const list = db.skills.filter(s => s.active !== false && (!q || [s.title, s.category, s.description, s.wants].some(v => String(v).toLowerCase().includes(q))) && (!category || category === 'Todas' || s.category === category));
  res.json({ skills: list.map(publicSkill) });
});
app.post('/api/skills', requireAuth, (req, res) => {
  const title = clean(req.body.title), category = clean(req.body.category), wants = clean(req.body.wants), description = clean(req.body.description);
  if (title.length < 2 || title.length > 70) return res.status(400).json({ error: 'A habilidade deve ter de 2 a 70 caracteres.' });
  if (!['Tecnologia', 'Idiomas', 'Arte & criação', 'Vida prática', 'Estudos', 'Esportes', 'Outros'].includes(category)) return res.status(400).json({ error: 'Escolha uma categoria válida.' });
  if (wants.length < 2 || wants.length > 70) return res.status(400).json({ error: 'Informe o que deseja aprender (2 a 70 caracteres).' });
  if (description.length > 280) return res.status(400).json({ error: 'A descrição pode ter até 280 caracteres.' });
  const skill = { id: uid(), userId: req.session.userId, title, category, wants, description, createdAt: new Date().toISOString(), active: true };
  db.skills.unshift(skill); saveDB(); res.status(201).json({ skill: publicSkill(skill) });
});
app.delete('/api/skills/:id', requireAuth, (req, res) => {
  const skill = db.skills.find(s => s.id === req.params.id && s.userId === req.session.userId);
  if (!skill) return res.status(404).json({ error: 'Habilidade não encontrada.' });
  skill.active = false; saveDB(); res.json({ ok: true });
});

app.get('/api/favorites', requireAuth, (req, res) => {
  const ids = db.favorites.filter(f => f.userId === req.session.userId).map(f => f.skillId);
  res.json({ favorites: ids });
});
app.post('/api/favorites/:skillId', requireAuth, (req, res) => {
  const skill = db.skills.find(s => s.id === req.params.skillId && s.active !== false);
  if (!skill) return res.status(404).json({ error: 'Habilidade não encontrada.' });
  const idx = db.favorites.findIndex(f => f.userId === req.session.userId && f.skillId === skill.id);
  if (idx >= 0) db.favorites.splice(idx, 1); else db.favorites.push({ userId: req.session.userId, skillId: skill.id });
  saveDB(); res.json({ favorited: idx < 0 });
});

app.post('/api/requests', requireAuth, (req, res) => {
  const skill = db.skills.find(s => s.id === req.body.skillId && s.active !== false);
  if (!skill) return res.status(404).json({ error: 'Essa habilidade não está disponível.' });
  if (skill.userId === req.session.userId) return res.status(400).json({ error: 'Você não pode pedir troca com sua própria habilidade.' });
  const existing = db.requests.find(r => r.skillId === skill.id && r.fromUserId === req.session.userId && !['declined', 'cancelled'].includes(r.status));
  if (existing) return res.status(409).json({ error: 'Você já enviou um pedido para essa habilidade.' });
  const request = { id: uid(), skillId: skill.id, fromUserId: req.session.userId, toUserId: skill.userId, offer: clean(req.body.offer).slice(0, 70), message: clean(req.body.message).slice(0, 500), status: 'pending', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
  db.requests.push(request); saveDB(); res.status(201).json({ request });
});
app.get('/api/requests', requireAuth, (req, res) => {
  const userId = req.session.userId;
  const requests = db.requests.filter(r => r.fromUserId === userId || r.toUserId === userId).map(r => ({ ...r, skill: publicSkill(db.skills.find(s => s.id === r.skillId) || { id: r.skillId, userId: r.toUserId, title: 'Habilidade removida', category: '', wants: '', description: '', active: false }), from: publicUser(db.users.find(u => u.id === r.fromUserId)), to: publicUser(db.users.find(u => u.id === r.toUserId)), direction: r.fromUserId === userId ? 'sent' : 'received' }));
  res.json({ requests });
});
app.patch('/api/requests/:id', requireAuth, (req, res) => {
  const request = db.requests.find(r => r.id === req.params.id);
  if (!request) return res.status(404).json({ error: 'Pedido não encontrado.' });
  const action = req.body.action;
  if (action === 'accept' || action === 'decline') {
    if (request.toUserId !== req.session.userId) return res.status(403).json({ error: 'Só quem recebeu o pedido pode responder.' });
    if (request.status !== 'pending') return res.status(400).json({ error: 'Este pedido já foi respondido.' });
    request.status = action === 'accept' ? 'accepted' : 'declined';
  } else if (action === 'complete') {
    if (![request.fromUserId, request.toUserId].includes(req.session.userId)) return res.status(403).json({ error: 'Você não participa desta troca.' });
    if (request.status !== 'accepted') return res.status(400).json({ error: 'Aceite o pedido antes de concluir.' });
    request.status = 'completed';
  } else if (action === 'cancel') {
    if (request.fromUserId !== req.session.userId || request.status !== 'pending') return res.status(403).json({ error: 'Não é possível cancelar este pedido.' });
    request.status = 'cancelled';
  } else return res.status(400).json({ error: 'Ação inválida.' });
  request.updatedAt = new Date().toISOString(); saveDB(); res.json({ request });
});
app.get('/api/requests/:id/messages', requireAuth, (req, res) => {
  const request = db.requests.find(r => r.id === req.params.id && [r.fromUserId, r.toUserId].includes(req.session.userId));
  if (!request) return res.status(404).json({ error: 'Troca não encontrada.' });
  res.json({ messages: db.messages.filter(m => m.requestId === request.id).map(m => ({ ...m, author: publicUser(db.users.find(u => u.id === m.userId)) })) });
});
app.post('/api/requests/:id/messages', requireAuth, (req, res) => {
  const request = db.requests.find(r => r.id === req.params.id && [r.fromUserId, r.toUserId].includes(req.session.userId));
  if (!request) return res.status(404).json({ error: 'Troca não encontrada.' });
  if (!['accepted', 'completed'].includes(request.status)) return res.status(400).json({ error: 'A conversa fica disponível após o pedido ser aceito.' });
  const text = clean(req.body.text);
  if (!text || text.length > 1000) return res.status(400).json({ error: 'A mensagem deve ter de 1 a 1000 caracteres.' });
  const message = { id: uid(), requestId: request.id, userId: req.session.userId, text, createdAt: new Date().toISOString() };
  db.messages.push(message); saveDB(); res.status(201).json({ message: { ...message, author: publicUser(db.users.find(u => u.id === message.userId)) } });
});

app.use(express.static(path.join(__dirname, 'public')));
app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.listen(PORT, '0.0.0.0', () => console.log(`NEXO rodando em http://localhost:${PORT}`));
