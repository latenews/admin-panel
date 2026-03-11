const express = require('express');
const mysql = require('mysql2/promise');
const path = require('path');

const app = express();
app.use(express.json());
app.use('/admin', express.static(path.join(__dirname, 'public')));
app.use(express.static(path.join(__dirname, 'public')));
app.get('/admin', (req, res) => res.redirect('/admin/'));
app.get('/admin/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

const pool = mysql.createPool({
  socketPath: '/var/lib/mysql/mysql.sock',
  user: 'root',
  password: '02010110',
  database: 'my_member_db',
  waitForConnections: true,
  connectionLimit: 10,
});

pool.getConnection()
  .then(conn => { console.log('✓ DB 연결 성공'); conn.release(); })
  .catch(err => console.error('✗ DB 연결 실패:', err.message));

// ── MEMBERS ──
// 이름으로 검색
app.get('/admin/api/members', async (req, res) => {
  const { search } = req.query;
  try {
    let query = 'SELECT user_id, user_name, email, phone, address_base, created_at FROM members';
    let params = [];
    if (search) {
      query += ' WHERE user_name LIKE ?';
      params.push(`%${search}%`);
    }
    query += ' ORDER BY created_at DESC';
    const [rows] = await pool.query(query, params);
    res.json({ success: true, data: rows });
  } catch (err) { res.status(500).json({ success: false, error: err.message }); }
});

// 회원 등록
app.post('/admin/api/members', async (req, res) => {
  const { user_name, email, password, phone, zip_code, address_base, address_detail, org_code } = req.body;
  if (!user_name || !email || !password)
    return res.status(400).json({ success: false, error: '이름, 이메일, 비밀번호는 필수입니다' });
  try {
    const [exists] = await pool.query('SELECT user_id FROM members WHERE email=?', [email]);
    if (exists.length) return res.status(400).json({ success: false, error: '이미 사용 중인 이메일입니다' });
    const bcrypt = require('bcrypt');
    const hashed = await bcrypt.hash(password, 10);
    const [result] = await pool.query(
      'INSERT INTO members (user_name, email, password, phone, zip_code, address_base, address_detail, org_code) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [user_name, email, hashed, phone||null, zip_code||null, address_base||null, address_detail||null, org_code||null]
    );
    res.json({ success: true, user_id: result.insertId });
  } catch (err) { res.status(500).json({ success: false, error: err.message }); }
});

// 회원 수정
app.put('/admin/api/members/:id', async (req, res) => {
  const { user_name, email, phone, zip_code, address_base, address_detail, org_code } = req.body;
  if (!user_name || !email)
    return res.status(400).json({ success: false, error: '이름과 이메일은 필수입니다' });
  try {
    await pool.query(
      'UPDATE members SET user_name=?, email=?, phone=?, zip_code=?, address_base=?, address_detail=?, org_code=? WHERE user_id=?',
      [user_name, email, phone||null, zip_code||null, address_base||null, address_detail||null, org_code||null, req.params.id]
    );
    res.json({ success: true });
  } catch (err) {
    const msg = err.code==='ER_DUP_ENTRY' ? '이미 사용 중인 이메일입니다' : err.message;
    res.status(500).json({ success: false, error: msg });
  }
});

// 회원 삭제
app.delete('/admin/api/members/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM members WHERE user_id=?', [req.params.id]);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ success: false, error: err.message }); }
});

const PORT = process.env.PORT || 4001;
app.listen(PORT, () => console.log(`서버 실행: http://localhost:${PORT}`));

// ── ITEMS ──
app.get('/admin/api/items', async (req, res) => {
  const { search } = req.query;
  try {
    let query = `
      SELECT i.item_id, i.item_name, i.brand, i.volume, i.price,
             i.maker_id, m.maker_name, i.created_at
      FROM items i
      LEFT JOIN makers m ON i.maker_id = m.maker_id`;
    let params = [];
    if (search) { query += ' WHERE i.item_name LIKE ?'; params.push(`%${search}%`); }
    query += ' ORDER BY i.item_id DESC';
    const [rows] = await pool.query(query, params);
    res.json({ success: true, data: rows });
  } catch (err) { res.status(500).json({ success: false, error: err.message }); }
});

app.get('/admin/api/makers/list', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT maker_id, maker_name FROM makers ORDER BY maker_name');
    res.json({ success: true, data: rows });
  } catch (err) { res.status(500).json({ success: false, error: err.message }); }
});

app.post('/admin/api/items', async (req, res) => {
  const { item_name, brand, volume, price, maker_id } = req.body;
  if (!item_name || !price) return res.status(400).json({ success: false, error: '상품명과 가격은 필수입니다' });
  try {
    const [result] = await pool.query(
      'INSERT INTO items (item_name, brand, volume, price, maker_id) VALUES (?, ?, ?, ?, ?)',
      [item_name, brand||null, volume||null, price, maker_id||null]
    );
    res.json({ success: true, item_id: result.insertId });
  } catch (err) { res.status(500).json({ success: false, error: err.message }); }
});

app.put('/admin/api/items/:id', async (req, res) => {
  const { item_name, brand, volume, price, maker_id } = req.body;
  if (!item_name || !price) return res.status(400).json({ success: false, error: '상품명과 가격은 필수입니다' });
  try {
    await pool.query(
      'UPDATE items SET item_name=?, brand=?, volume=?, price=?, maker_id=? WHERE item_id=?',
      [item_name, brand||null, volume||null, price, maker_id||null, req.params.id]
    );
    res.json({ success: true });
  } catch (err) { res.status(500).json({ success: false, error: err.message }); }
});

app.delete('/admin/api/items/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM items WHERE item_id=?', [req.params.id]);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ success: false, error: err.message }); }
});

// ── MAKERS ──
app.get('/admin/api/makers', async (req, res) => {
  const { search } = req.query;
  try {
    let query = 'SELECT * FROM makers';
    let params = [];
    if (search) { query += ' WHERE maker_name LIKE ?'; params.push(`%${search}%`); }
    query += ' ORDER BY maker_id DESC';
    const [rows] = await pool.query(query, params);
    res.json({ success: true, data: rows });
  } catch (err) { res.status(500).json({ success: false, error: err.message }); }
});

app.post('/admin/api/makers', async (req, res) => {
  const { maker_name, email, phone, zip_code, address_base, address_detail } = req.body;
  if (!maker_name || !email) return res.status(400).json({ success: false, error: '제조사명과 이메일은 필수입니다' });
  try {
    const [result] = await pool.query(
      'INSERT INTO makers (maker_name, email, phone, zip_code, address_base, address_detail) VALUES (?, ?, ?, ?, ?, ?)',
      [maker_name, email, phone||null, zip_code||null, address_base||null, address_detail||null]
    );
    res.json({ success: true, maker_id: result.insertId });
  } catch (err) {
    const msg = err.code==='ER_DUP_ENTRY' ? '이미 사용 중인 이메일입니다' : err.message;
    res.status(500).json({ success: false, error: msg });
  }
});

app.put('/admin/api/makers/:id', async (req, res) => {
  const { maker_name, email, phone, zip_code, address_base, address_detail } = req.body;
  if (!maker_name || !email) return res.status(400).json({ success: false, error: '제조사명과 이메일은 필수입니다' });
  try {
    await pool.query(
      'UPDATE makers SET maker_name=?, email=?, phone=?, zip_code=?, address_base=?, address_detail=? WHERE maker_id=?',
      [maker_name, email, phone||null, zip_code||null, address_base||null, address_detail||null, req.params.id]
    );
    res.json({ success: true });
  } catch (err) {
    const msg = err.code==='ER_DUP_ENTRY' ? '이미 사용 중인 이메일입니다' : err.message;
    res.status(500).json({ success: false, error: msg });
  }
});

app.delete('/admin/api/makers/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM makers WHERE maker_id=?', [req.params.id]);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ success: false, error: err.message }); }
});
