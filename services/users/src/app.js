const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const mysql = require('mysql2/promise');

require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'library_users',
  waitForConnections: true,
  connectionLimit: 10,
});

const JWT_SECRET = process.env.JWT_SECRET || 'soa-biblioteca-secret-key-2026';

function authMiddleware(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Token requerido' });
  }
  try {
    const decoded = jwt.verify(header.split(' ')[1], JWT_SECRET);
    req.usuario = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'Token inválido' });
  }
}

app.post('/api/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    const [rows] = await pool.query(
      `SELECT u.*, r.nombre AS rol_nombre FROM usuarios u
       JOIN roles r ON u.rol_id = r.id
       WHERE u.username = ? AND u.activo = TRUE`, [username]
    );
    if (rows.length === 0) {
      return res.status(401).json({ error: 'Credenciales inválidas' });
    }
    const user = rows[0];
    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Credenciales inválidas' });
    }
    const token = jwt.sign(
      { id: user.id, username: user.username, nombre: user.nombre, rol: user.rol_nombre },
      JWT_SECRET,
      { expiresIn: '8h' }
    );
    res.json({ token, usuario: { id: user.id, nombre: user.nombre, username: user.username, rol: user.rol_nombre } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/miembros', authMiddleware, async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM miembros ORDER BY nombre');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/miembros/:id', authMiddleware, async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM miembros WHERE id = ?', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Miembro no encontrado' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/miembros', authMiddleware, async (req, res) => {
  try {
    const { codigo, nombre, email, telefono, direccion } = req.body;
    const [result] = await pool.query(
      'INSERT INTO miembros (codigo, nombre, email, telefono, direccion) VALUES (?, ?, ?, ?, ?)',
      [codigo, nombre, email, telefono, direccion]
    );
    res.status(201).json({ id: result.insertId, message: 'Miembro creado' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/miembros/:id', authMiddleware, async (req, res) => {
  try {
    const { codigo, nombre, email, telefono, direccion, activo } = req.body;
    await pool.query(
      'UPDATE miembros SET codigo=?, nombre=?, email=?, telefono=?, direccion=?, activo=? WHERE id=?',
      [codigo, nombre, email, telefono, direccion, activo, req.params.id]
    );
    res.json({ message: 'Miembro actualizado' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/miembros/:id', authMiddleware, async (req, res) => {
  try {
    await pool.query('DELETE FROM miembros WHERE id = ?', [req.params.id]);
    res.json({ message: 'Miembro eliminado' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/usuarios', authMiddleware, async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT u.id, u.username, u.nombre, u.email, r.nombre AS rol FROM usuarios u JOIN roles r ON u.rol_id = r.id WHERE u.activo = TRUE'
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/verificar', authMiddleware, (req, res) => {
  res.json({ valido: true, usuario: req.usuario });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`Users service running on port ${PORT}`);
});
