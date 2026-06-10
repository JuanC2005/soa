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
  database: process.env.DB_NAME || 'library_loans',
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

const BOOKS_SERVICE = process.env.BOOKS_SERVICE || 'http://localhost:3002';
const FINES_SERVICE = process.env.FINES_SERVICE || 'http://localhost:3004';

async function fetchJson(url, options = {}) {
  const { headers: extraHeaders, ...rest } = options;
  const res = await fetch(url, {
    ...rest,
    headers: { 'Content-Type': 'application/json', ...extraHeaders },
  });
  return res.json();
}

app.post('/api/prestamos', authMiddleware, async (req, res) => {
  try {
    const { miembro_id, miembro_nombre, copias_ids, dias_prestamo } = req.body;
    if (!miembro_id || !miembro_nombre || !copias_ids || !Array.isArray(copias_ids) || copias_ids.length === 0) {
      return res.status(400).json({ error: 'Datos incompletos' });
    }

    const disponibles = await fetchJson(`${BOOKS_SERVICE}/api/copias/disponibles`, {
      method: 'POST',
      body: JSON.stringify({ ids: copias_ids }),
      headers: { 'Authorization': req.headers.authorization },
    });

    if (disponibles.error) {
      return res.status(500).json({ error: 'Error al verificar copias: ' + disponibles.error });
    }

    if (disponibles.length !== copias_ids.length) {
      return res.status(400).json({ error: 'Algunas copias no están disponibles' });
    }

    const usuario = jwt.verify(req.headers.authorization.split(' ')[1], JWT_SECRET);
    const dias = dias_prestamo || 7;
    const fechaLimite = new Date();
    fechaLimite.setDate(fechaLimite.getDate() + dias);

    const [result] = await pool.query(
      `INSERT INTO prestamos (miembro_id, miembro_nombre, usuario_id, usuario_nombre, fecha_limite, estado)
       VALUES (?, ?, ?, ?, ?, 'activo')`,
      [miembro_id, miembro_nombre, usuario.id, usuario.nombre, fechaLimite.toISOString().split('T')[0]]
    );
    const prestamoId = result.insertId;

    for (const copiaId of copias_ids) {
      const copiaInfo = disponibles.find(d => d.id === copiaId);
      await pool.query(
        `INSERT INTO detalle_prestamo (prestamo_id, copia_id, libro_id, libro_titulo, codigo_ejemplar)
         VALUES (?, ?, ?, ?, ?)`,
        [prestamoId, copiaId, copiaInfo.libro_id, 'Libro', copiaInfo.codigo_ejemplar]
      );

      await fetchJson(`${BOOKS_SERVICE}/api/copias/estado`, {
        method: 'PUT',
        body: JSON.stringify({ copia_id: copiaId, estado: 'prestado' }),
        headers: { 'Authorization': req.headers.authorization },
      });
    }

    res.status(201).json({ id: prestamoId, message: 'Préstamo registrado' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/devoluciones/:id', authMiddleware, async (req, res) => {
  try {
    const prestamo = await pool.query('SELECT * FROM prestamos WHERE id = ?', [req.params.id]);
    if (prestamo[0].length === 0) return res.status(404).json({ error: 'Préstamo no encontrado' });
    const p = prestamo[0][0];

    await pool.query(
      'UPDATE prestamos SET fecha_devolucion=NOW(), estado=? WHERE id=?',
      [p.fecha_limite < new Date().toISOString().split('T')[0] ? 'vencido' : 'devuelto', req.params.id]
    );

    const detalles = await pool.query('SELECT * FROM detalle_prestamo WHERE prestamo_id = ?', [req.params.id]);
    for (const det of detalles[0]) {
      await fetchJson(`${BOOKS_SERVICE}/api/copias/estado`, {
        method: 'PUT',
        body: JSON.stringify({ copia_id: det.copia_id, estado: 'disponible' }),
        headers: { 'Authorization': req.headers.authorization },
      });
    }

    if (p.fecha_limite < new Date().toISOString().split('T')[0]) {
      const diffDays = Math.floor((new Date() - new Date(p.fecha_limite)) / (1000 * 60 * 60 * 24));
      const monto = diffDays * 5;
      await fetchJson(`${FINES_SERVICE}/api/multas`, {
        method: 'POST',
        body: JSON.stringify({
          prestamo_id: p.id,
          miembro_id: p.miembro_id,
          miembro_nombre: p.miembro_nombre,
          monto, dias_retraso: diffDays,
        }),
        headers: { 'Authorization': req.headers.authorization },
      });
    }

    res.json({ message: 'Devolución registrada' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/prestamos', authMiddleware, async (req, res) => {
  try {
    let sql = `SELECT p.*,
               (SELECT COUNT(*) FROM detalle_prestamo d WHERE d.prestamo_id = p.id) AS num_libros
               FROM prestamos p`;
    const params = [];
    if (req.query.estado) {
      sql += ' WHERE p.estado = ?';
      params.push(req.query.estado);
    }
    sql += ' ORDER BY p.created_at DESC';
    const [rows] = await pool.query(sql, params);
    for (let p of rows) {
      const [det] = await pool.query('SELECT * FROM detalle_prestamo WHERE prestamo_id = ?', [p.id]);
      p.detalle = det;
    }
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/prestamos/:id', authMiddleware, async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM prestamos WHERE id = ?', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Préstamo no encontrado' });
    const [det] = await pool.query('SELECT * FROM detalle_prestamo WHERE prestamo_id = ?', [req.params.id]);
    rows[0].detalle = det;
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/prestamos/miembro/:miembro_id', authMiddleware, async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT * FROM prestamos WHERE miembro_id = ? ORDER BY created_at DESC',
      [req.params.miembro_id]
    );
    for (let p of rows) {
      const [det] = await pool.query('SELECT * FROM detalle_prestamo WHERE prestamo_id = ?', [p.id]);
      p.detalle = det;
    }
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 3003;
app.listen(PORT, () => {
  console.log(`Loans service running on port ${PORT}`);
});
