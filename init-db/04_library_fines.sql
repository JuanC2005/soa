CREATE DATABASE IF NOT EXISTS library_fines;
USE library_fines;

CREATE TABLE multas (
    id INT AUTO_INCREMENT PRIMARY KEY,
    prestamo_id INT NOT NULL,
    miembro_id INT NOT NULL,
    miembro_nombre VARCHAR(100) NOT NULL,
    monto DECIMAL(10,2) NOT NULL,
    dias_retraso INT NOT NULL,
    fecha_generacion DATE NOT NULL,
    pagado BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE pagos (
    id INT AUTO_INCREMENT PRIMARY KEY,
    multa_id INT NOT NULL,
    monto DECIMAL(10,2) NOT NULL,
    fecha_pago DATETIME DEFAULT CURRENT_TIMESTAMP,
    metodo_pago VARCHAR(50) DEFAULT 'efectivo',
    FOREIGN KEY (multa_id) REFERENCES multas(id)
);
