const express = require('express');
const cors = require('cors');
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
  database: process.env.DB_NAME || 'library_books',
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
    jwt.verify(header.split(' ')[1], JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Token inválido' });
  }
}

// LIBROS
app.get('/api/libros', authMiddleware, async (req, res) => {
  try {
    let sql = `SELECT l.*, a.nombre AS autor_nombre, c.nombre AS categoria_nombre
               FROM libros l
               LEFT JOIN autores a ON l.autor_id = a.id
               LEFT JOIN categorias c ON l.categoria_id = c.id`;
    const params = [];
    if (req.query.search) {
      sql += ' WHERE l.titulo LIKE ? OR l.isbn LIKE ?';
      params.push(`%${req.query.search}%`, `%${req.query.search}%`);
    }
    sql += ' ORDER BY l.titulo';
    const [rows] = await pool.query(sql, params);
    for (let libro of rows) {
      const [copias] = await pool.query('SELECT * FROM copias WHERE libro_id = ?', [libro.id]);
      libro.copias = copias;
    }
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/libros/:id', authMiddleware, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT l.*, a.nombre AS autor_nombre, c.nombre AS categoria_nombre
       FROM libros l
       LEFT JOIN autores a ON l.autor_id = a.id
       LEFT JOIN categorias c ON l.categoria_id = c.id
       WHERE l.id = ?`, [req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Libro no encontrado' });
    const [copias] = await pool.query('SELECT * FROM copias WHERE libro_id = ?', [req.params.id]);
    rows[0].copias = copias;
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/libros', authMiddleware, async (req, res) => {
  try {
    const { titulo, isbn, anio_publicacion, autor_id, categoria_id, descripcion, copias } = req.body;
    const [result] = await pool.query(
      'INSERT INTO libros (titulo, isbn, anio_publicacion, autor_id, categoria_id, descripcion) VALUES (?, ?, ?, ?, ?, ?)',
      [titulo, isbn || null, anio_publicacion || null, autor_id || null, categoria_id || null, descripcion || null]
    );
    if (copias && Array.isArray(copias)) {
      for (const c of copias) {
        await pool.query('INSERT INTO copias (libro_id, codigo_ejemplar, estado) VALUES (?, ?, ?)',
          [result.insertId, c.codigo_ejemplar, c.estado || 'disponible']);
      }
    }
    res.status(201).json({ id: result.insertId, message: 'Libro creado' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/libros/:id', authMiddleware, async (req, res) => {
  try {
    const { titulo, isbn, anio_publicacion, autor_id, categoria_id, descripcion } = req.body;
    await pool.query(
      'UPDATE libros SET titulo=?, isbn=?, anio_publicacion=?, autor_id=?, categoria_id=?, descripcion=? WHERE id=?',
      [titulo, isbn || null, anio_publicacion || null, autor_id || null, categoria_id || null, descripcion || null, req.params.id]
    );
    res.json({ message: 'Libro actualizado' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/libros/:id', authMiddleware, async (req, res) => {
  try {
    await pool.query('DELETE FROM copias WHERE libro_id = ?', [req.params.id]);
    await pool.query('DELETE FROM libros WHERE id = ?', [req.params.id]);
    res.json({ message: 'Libro eliminado' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// AUTORES
app.get('/api/autores', authMiddleware, async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM autores ORDER BY nombre');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/autores', authMiddleware, async (req, res) => {
  try {
    const { nombre, nacionalidad } = req.body;
    const [result] = await pool.query('INSERT INTO autores (nombre, nacionalidad) VALUES (?, ?)', [nombre, nacionalidad || null]);
    res.status(201).json({ id: result.insertId, message: 'Autor creado' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// CATEGORIAS
app.get('/api/categorias', authMiddleware, async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM categorias ORDER BY nombre');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/categorias', authMiddleware, async (req, res) => {
  try {
    const { nombre, descripcion } = req.body;
    const [result] = await pool.query('INSERT INTO categorias (nombre, descripcion) VALUES (?, ?)', [nombre, descripcion || null]);
    res.status(201).json({ id: result.insertId, message: 'Categoría creada' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// COPIAS
app.put('/api/copias/estado', authMiddleware, async (req, res) => {
  try {
    const { copia_id, estado } = req.body;
    await pool.query('UPDATE copias SET estado=? WHERE id=?', [estado, copia_id]);
    res.json({ message: 'Estado actualizado' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/copias/disponibles', authMiddleware, async (req, res) => {
  try {
    const { ids } = req.body;
    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ error: 'Se requiere un array de copia_ids' });
    }
    const placeholders = ids.map(() => '?').join(',');
    const [rows] = await pool.query(
      `SELECT * FROM copias WHERE id IN (${placeholders}) AND estado = 'disponible'`, ids
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/copias/:id', authMiddleware, async (req, res) => {
  try {
    const { estado } = req.body;
    await pool.query('UPDATE copias SET estado=? WHERE id=?', [estado, req.params.id]);
    res.json({ message: 'Copia actualizada' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 3002;
app.listen(PORT, () => {
  console.log(`Books service running on port ${PORT}`);
});
