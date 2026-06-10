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
  database: process.env.DB_NAME || 'library_fines',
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

app.post('/api/multas', authMiddleware, async (req, res) => {
  try {
    const { prestamo_id, miembro_id, miembro_nombre, monto, dias_retraso } = req.body;
    const hoy = new Date().toISOString().split('T')[0];
    const [result] = await pool.query(
      'INSERT INTO multas (prestamo_id, miembro_id, miembro_nombre, monto, dias_retraso, fecha_generacion) VALUES (?, ?, ?, ?, ?, ?)',
      [prestamo_id, miembro_id, miembro_nombre, monto, dias_retraso, hoy]
    );
    res.status(201).json({ id: result.insertId, message: 'Multa generada' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/multas', authMiddleware, async (req, res) => {
  try {
    let sql = 'SELECT * FROM multas';
    const params = [];
    if (req.query.miembro_id) {
      sql += ' WHERE miembro_id = ?';
      params.push(req.query.miembro_id);
    }
    if (req.query.pagado !== undefined) {
      sql += params.length > 0 ? ' AND' : ' WHERE';
      sql += ' pagado = ?';
      params.push(req.query.pagado === 'true' ? 1 : 0);
    }
    sql += ' ORDER BY created_at DESC';
    const [rows] = await pool.query(sql, params);
    for (let m of rows) {
      const [pagos] = await pool.query('SELECT * FROM pagos WHERE multa_id = ?', [m.id]);
      m.pagos = pagos;
    }
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/multas/:id', authMiddleware, async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM multas WHERE id = ?', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Multa no encontrada' });
    const [pagos] = await pool.query('SELECT * FROM pagos WHERE multa_id = ?', [req.params.id]);
    rows[0].pagos = pagos;
    const [total] = await pool.query('SELECT COALESCE(SUM(monto),0) AS total_pagado FROM pagos WHERE multa_id = ?', [req.params.id]);
    rows[0].total_pagado = total[0].total_pagado;
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/pagos', authMiddleware, async (req, res) => {
  try {
    const { multa_id, monto, metodo_pago } = req.body;
    if (!multa_id || !monto) {
      return res.status(400).json({ error: 'multa_id y monto requeridos' });
    }
    const [multaRows] = await pool.query('SELECT * FROM multas WHERE id = ?', [multa_id]);
    if (multaRows.length === 0) return res.status(404).json({ error: 'Multa no encontrada' });
    const multa = multaRows[0];
    const [totalPagado] = await pool.query('SELECT COALESCE(SUM(monto),0) AS total FROM pagos WHERE multa_id = ?', [multa_id]);
    const restante = multa.monto - totalPagado[0].total;
    if (monto > restante) {
      return res.status(400).json({ error: 'El monto excede el saldo pendiente' });
    }
    await pool.query(
      'INSERT INTO pagos (multa_id, monto, metodo_pago) VALUES (?, ?, ?)',
      [multa_id, monto, metodo_pago || 'efectivo']
    );
    if (monto === restante) {
      await pool.query('UPDATE multas SET pagado = TRUE WHERE id = ?', [multa_id]);
    }
    res.status(201).json({ message: 'Pago registrado' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/multas/miembro/:miembro_id/pendiente', authMiddleware, async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT COALESCE(SUM(monto),0) AS total FROM multas WHERE miembro_id = ? AND pagado = FALSE',
      [req.params.miembro_id]
    );
    res.json({ miembro_id: parseInt(req.params.miembro_id), total_pendiente: rows[0].total });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 3004;
app.listen(PORT, () => {
  console.log(`Fines service running on port ${PORT}`);
});
