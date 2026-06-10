const express = require('express');
const cors = require('cors');
const http = require('http');

const app = express();
app.use(cors());

const services = {
  '/users': { host: 'localhost', port: 3001 },
  '/books': { host: 'localhost', port: 3002 },
  '/loans': { host: 'localhost', port: 3003 },
  '/fines': { host: 'localhost', port: 3004 },
};

function proxyRequest(req, res, target) {
  const options = {
    hostname: target.host,
    port: target.port,
    path: req.url,
    method: req.method,
    headers: { ...req.headers },
  };
  delete options.headers.host;

  const proxyReq = http.request(options, (proxyRes) => {
    res.writeHead(proxyRes.statusCode, proxyRes.headers);
    proxyRes.pipe(res);
  });

  proxyReq.on('error', (err) => {
    res.status(502).json({ error: 'Error de conexion con el servicio', detail: err.message });
  });

  req.pipe(proxyReq);
}

for (const [prefix, target] of Object.entries(services)) {
  app.use(prefix, (req, res) => proxyRequest(req, res, target));
}

app.get('/', (req, res) => {
  res.json({
    name: 'SOA Library API Gateway',
    services: Object.keys(services),
    endpoints: Object.fromEntries(
      Object.entries(services).map(([k, v]) => [k, `http://${v.host}:${v.port}`])
    ),
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`API Gateway running on port ${PORT}`);
  for (const [path, target] of Object.entries(services)) {
    console.log(`  ${path} -> ${target.host}:${target.port}`);
  }
});
