const API = {
  gateway: 'http://localhost:3000',

  getToken() {
    return localStorage.getItem('token');
  },

  setToken(token) {
    localStorage.setItem('token', token);
  },

  clearToken() {
    localStorage.removeItem('token');
    localStorage.removeItem('usuario');
  },

  getUsuario() {
    const u = localStorage.getItem('usuario');
    return u ? JSON.parse(u) : null;
  },

  setUsuario(u) {
    localStorage.setItem('usuario', JSON.stringify(u));
  },

  async request(service, endpoint, options = {}) {
    const url = `${this.gateway}${service}${endpoint}`;
    const headers = { 'Content-Type': 'application/json' };
    const token = this.getToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    try {
      const res = await fetch(url, { ...options, headers: { ...headers, ...options.headers } });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Error en la solicitud');
      }
      return data;
    } catch (err) {
      if (err.message.includes('Token')) {
        this.clearToken();
        window.location.href = '/soa/frontend/';
      }
      throw err;
    }
  },

  get(service, endpoint) {
    return this.request(service, endpoint, { method: 'GET' });
  },

  post(service, endpoint, body) {
    return this.request(service, endpoint, { method: 'POST', body: JSON.stringify(body) });
  },

  put(service, endpoint, body) {
    return this.request(service, endpoint, { method: 'PUT', body: JSON.stringify(body) });
  },

  del(service, endpoint) {
    return this.request(service, endpoint, { method: 'DELETE' });
  },

  async login(username, password) {
    const data = await this.post('/users', '/api/login', { username, password });
    this.setToken(data.token);
    this.setUsuario(data.usuario);
    return data;
  },

  logout() {
    this.clearToken();
    window.location.href = '/soa/frontend/';
  },

  redirectIfNotLogged() {
    if (!this.getToken()) {
      window.location.href = '/soa/frontend/';
    }
  }
};
