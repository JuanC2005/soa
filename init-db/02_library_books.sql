CREATE DATABASE IF NOT EXISTS library_books;
USE library_books;

CREATE TABLE autores (
    id INT AUTO_INCREMENT PRIMARY KEY,
    nombre VARCHAR(150) NOT NULL,
    nacionalidad VARCHAR(100)
);

CREATE TABLE categorias (
    id INT AUTO_INCREMENT PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL UNIQUE,
    descripcion VARCHAR(255)
);

CREATE TABLE libros (
    id INT AUTO_INCREMENT PRIMARY KEY,
    titulo VARCHAR(200) NOT NULL,
    isbn VARCHAR(20) UNIQUE,
    anio_publicacion INT,
    autor_id INT,
    categoria_id INT,
    descripcion TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (autor_id) REFERENCES autores(id),
    FOREIGN KEY (categoria_id) REFERENCES categorias(id)
);

CREATE TABLE copias (
    id INT AUTO_INCREMENT PRIMARY KEY,
    libro_id INT NOT NULL,
    codigo_ejemplar VARCHAR(30) NOT NULL UNIQUE,
    estado ENUM('disponible', 'prestado', 'dañado', 'perdido') DEFAULT 'disponible',
    FOREIGN KEY (libro_id) REFERENCES libros(id)
);

INSERT INTO autores (nombre, nacionalidad) VALUES
('Gabriel García Márquez', 'Colombiana'),
('J.K. Rowling', 'Británica'),
('George Orwell', 'Británica');

INSERT INTO categorias (nombre, descripcion) VALUES
('Novela', 'Novelas literarias'),
('Ciencia Ficción', 'Literatura de ciencia ficción'),
('Fantasía', 'Literatura fantástica');

INSERT INTO libros (titulo, isbn, anio_publicacion, autor_id, categoria_id) VALUES
('Cien Años de Soledad', '978-0307474728', 1967, 1, 1),
('Harry Potter y la Piedra Filosofal', '978-0747532699', 1997, 2, 3),
('1984', '978-0451524935', 1949, 3, 2);

INSERT INTO copias (libro_id, codigo_ejemplar, estado) VALUES
(1, 'LIB-001-A', 'disponible'),
(1, 'LIB-001-B', 'disponible'),
(2, 'LIB-002-A', 'disponible'),
(3, 'LIB-003-A', 'disponible');
