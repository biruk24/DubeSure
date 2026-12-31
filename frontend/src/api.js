async function request(path, options = {}) {
  const method = options.method || 'GET';
  const csrfCookie = document.cookie.split('; ').find((cookie) => cookie.startsWith('XSRF-TOKEN='));
  const csrfToken = csrfCookie ? decodeURIComponent(csrfCookie.slice('XSRF-TOKEN='.length)) : '';
  const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
  const response = await fetch(`${apiBaseUrl}/api${path}`, {
    credentials: 'include',
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(method !== 'GET' && csrfToken ? { 'X-XSRF-TOKEN': csrfToken } : {}),
      ...options.headers,
    },
  });
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const body = await response.json();
      message = body.detail || body.message || body.error || message;
    } catch {
      message = response.statusText || message;
    }
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }
  if (response.status === 204) return null;
  return response.json();
}

export const api = {
  csrf: () => request('/auth/csrf'),
  me: () => request('/auth/me'),
  register: (shop) => request('/auth/register', {
    method: 'POST',
    body: JSON.stringify(shop),
  }),
  login: (email, password) => request('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ username: email, password }),
  }),
  logout: () => request('/auth/logout', { method: 'POST' }),
  dashboard: () => request('/dashboard'),
  customers: () => request('/customers'),
  entries: () => request('/entries'),
  addCustomer: (customer) => request('/customers', {
    method: 'POST',
    body: JSON.stringify(customer),
  }),
  deleteCustomer: (customerId) => request(`/customers/${customerId}`, { method: 'DELETE' }),
  addEntry: (entry) => request('/entries', {
    method: 'POST',
    body: JSON.stringify(entry),
  }),
  respond: (id, status) => request(`/entries/${id}/confirmation`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  }),
};
