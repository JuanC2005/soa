CREATE DATABASE IF NOT EXISTS library_loans;
USE library_loans;

CREATE TABLE prestamos (
    id INT AUTO_INCREMENT PRIMARY KEY,
    miembro_id INT NOT NULL,
    miembro_nombre VARCHAR(100) NOT NULL,
    usuario_id INT NOT NULL,
    usuario_nombre VARCHAR(100) NOT NULL,
    fecha_prestamo DATETIME DEFAULT CURRENT_TIMESTAMP,
    fecha_limite DATE NOT NULL,
    fecha_devolucion DATETIME,
    estado ENUM('activo', 'devuelto', 'vencido') DEFAULT 'activo',
    observaciones TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE detalle_prestamo (
    id INT AUTO_INCREMENT PRIMARY KEY,
    prestamo_id INT NOT NULL,
    copia_id INT NOT NULL,
    libro_id INT NOT NULL,
    libro_titulo VARCHAR(200) NOT NULL,
    codigo_ejemplar VARCHAR(30) NOT NULL,
    FOREIGN KEY (prestamo_id) REFERENCES prestamos(id)
);
