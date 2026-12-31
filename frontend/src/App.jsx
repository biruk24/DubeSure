import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft, ArrowUpRight, Bell, BookOpen, Check, CheckCheck, ChevronDown,
  CircleHelp, Clock3, Coffee, FileClock, Filter, LayoutDashboard,
  LockKeyhole, LogOut, Mail, Menu, Plus, Search, Settings, ShieldCheck, Trash2,
  Smartphone, Store, Users, WalletCards, X,
} from 'lucide-react';
import { api } from './api.js';

const money = (amount) => `ETB ${Number(amount || 0).toLocaleString('en-ET', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})}`;

const shortDate = (date) => date ? new Date(date).toLocaleDateString('en-ET', {
  month: 'short',
  day: 'numeric',
}) : 'No activity yet';

function Avatar({ name, small = false }) {
  const initials = name.split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase();
  return <span className={`avatar ${small ? 'avatar-small' : ''}`}>{initials}</span>;
}

function App() {
  const [account, setAccount] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authMode, setAuthMode] = useState('login');
  const [authError, setAuthError] = useState('');
  const [authSaving, setAuthSaving] = useState(false);
  const [dashboard, setDashboard] = useState(null);
  const [customers, setCustomers] = useState([]);
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('All activity');
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [customerToArchive, setCustomerToArchive] = useState(null);
  const [modal, setModal] = useState('');
  const [modalError, setModalError] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [mobileNav, setMobileNav] = useState(false);
  const [showAllEntries, setShowAllEntries] = useState(false);
  const [showAllCustomers, setShowAllCustomers] = useState(false);

  const refresh = useCallback(async () => {
    setError('');
    try {
      const [nextDashboard, nextCustomers, nextEntries] = await Promise.all([
        api.dashboard(), api.customers(), api.entries(),
      ]);
      setDashboard(nextDashboard);
      setCustomers(nextCustomers);
      setEntries(nextEntries);
    } catch (requestError) {
      setError(requestError.message || 'Could not connect to DubeSure.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function loadAccount() {
      try {
        await api.csrf();
        const currentAccount = await api.me().catch((requestError) => {
          if (requestError.status === 401) return null;
          throw requestError;
        });
        if (active) setAccount(currentAccount);
      } catch (requestError) {
        if (active) setAuthError(requestError.message || 'Could not connect to DubeSure.');
      } finally {
        if (active) setAuthLoading(false);
      }
    }
    loadAccount();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (account) refresh();
  }, [account, refresh]);

  const filteredCustomers = useMemo(() => customers.filter((customer) =>
    `${customer.name} ${customer.phone}`.toLowerCase().includes(search.toLowerCase())), [customers, search]);

  const filteredEntries = useMemo(() => {
    const query = search.toLowerCase();
    return entries.filter((entry) => {
      const matchesSearch = `${entry.customerName} ${entry.description || ''}`.toLowerCase().includes(query);
      const matchesFilter = filter === 'All activity'
        || (filter === 'Credit added' && entry.type === 'CREDIT')
        || (filter === 'Payments' && entry.type === 'PAYMENT')
        || (filter === 'Needs confirmation' && entry.status === 'WAITING');
      return matchesSearch && matchesFilter;
    });
  }, [entries, filter, search]);
  const todayLabel = new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());
  const greeting = new Date().getHours() < 12
    ? 'Good morning'
    : new Date().getHours() < 18 ? 'Good afternoon' : 'Good evening';

  async function submitAuth(values) {
    setAuthSaving(true);
    setAuthError('');
    try {
      await api.csrf();
      if (authMode === 'register') await api.register(values);
      await api.login(values.email, values.password);
      await api.csrf();
      setAccount(await api.me());
    } catch (requestError) {
      setAuthError(requestError.message || 'Could not complete sign in.');
    } finally {
      setAuthSaving(false);
    }
  }

  async function signOut() {
    try {
      await api.logout();
      await api.csrf();
      setAccount(null);
      setDashboard(null);
      setCustomers([]);
      setEntries([]);
    } catch (requestError) {
      setError(requestError.message || 'Could not sign out.');
    }
  }

  async function saveCustomer(values) {
    setSaving(true);
    try {
      await api.addCustomer(values);
      setModal('');
      setNotice(`${values.name} added to your book.`);
      await refresh();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  async function archiveCustomer(customer) {
    setSaving(true);
    setModalError('');
    try {
      await api.deleteCustomer(customer.id);
      setModal('');
      setCustomerToArchive(null);
      if (selectedCustomer?.id === customer.id) setSelectedCustomer(null);
      setNotice(`${customer.name} removed from your active customers. Ledger history was kept.`);
      await refresh();
    } catch (requestError) {
      setModalError(requestError.message || 'Could not remove this customer.');
    } finally {
      setSaving(false);
    }
  }

  async function saveEntry(values) {
    setSaving(true);
    try {
      await api.addEntry(values);
      setModal('');
      setNotice(values.type === 'CREDIT' ? 'Credit added. Confirmation is waiting.' : 'Payment recorded.');
      await refresh();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  async function respond(entry, status) {
    try {
      await api.respond(entry.id, status);
      setNotice(status === 'CONFIRMED' ? 'Entry marked as confirmed.' : 'Entry marked as disputed.');
      await refresh();
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  const openNewEntry = (type) => {
    if (!customers.length) {
      setModal('customer');
      return;
    }
    setModal(type);
  };

  if (authLoading) {
    return <div className="auth-loading"><span className="brand-mark"><BookOpen size={22} /></span><span>DubeSure</span><i /></div>;
  }

  if (!account) {
    return <AuthScreen mode={authMode} onModeChange={(mode) => { setAuthMode(mode); setAuthError(''); }}
      onSubmit={submitAuth} error={authError} saving={authSaving} />;
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileNav ? 'sidebar-open' : ''}`}>
        <a className="brand" href="#overview" aria-label="DubeSure home">
          <span className="brand-mark"><BookOpen size={21} strokeWidth={2.2} /></span>
        <span className="brand-name">Dube<span>Sure</span></span>
        </a>
        <div className="shop-switcher">
          <span className="shop-avatar"><Coffee size={18} /></span>
          <span className="shop-copy"><strong>{account.shopName}</strong><small>Shop account</small></span>
          <ChevronDown size={16} className="shop-chevron" />
        </div>
        <div className="nav-label">WORKSPACE</div>
        <nav className="nav-links">
          <a className="nav-item active" href="#overview" onClick={() => setMobileNav(false)}><LayoutDashboard size={18} /> Overview</a>
          <a className="nav-item" href="#customers" onClick={() => setMobileNav(false)}><Users size={18} /> Customers <span className="nav-count">{customers.length}</span></a>
          <a className="nav-item" href="#activity" onClick={() => setMobileNav(false)}><FileClock size={18} /> Ledger</a>
          <a className="nav-item" href="#confirmations" onClick={() => setMobileNav(false)}><CheckCheck size={18} /> Confirmations
            {dashboard?.waitingConfirmations > 0 && <span className="nav-dot" />}
          </a>
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card">
            <span className="help-icon"><CircleHelp size={17} /></span>
            <strong>Need a hand?</strong>
            <p>We’re here to help you keep things clear.</p>
            <span className="support-coming-soon">Support channel coming soon</span>
          </div>
          <a className="nav-item bottom-nav" href="#privacy"><Settings size={18} /> Data &amp; privacy</a>
          <div className="profile-row">
            <Avatar name={account.ownerName} small />
            <span className="profile-copy"><strong>{account.ownerName}</strong><small>Shop owner</small></span>
            <button className="icon-button profile-menu" aria-label="Sign out" title="Sign out" onClick={signOut}><LogOut size={17} /></button>
          </div>
        </div>
      </aside>

      <main className="main-content" id="overview">
        <header className="topbar">
          <button className="icon-button mobile-menu" aria-label="Open menu" onClick={() => setMobileNav(!mobileNav)}><Menu size={21} /></button>
          <div className="breadcrumb">Workspace <span>/</span> <strong>Overview</strong></div>
          <div className="top-actions">
            <span className={`sync-status ${error ? 'sync-offline' : ''}`}><span className="sync-dot" /> {error ? 'Connection issue' : loading ? 'Connecting…' : 'Ledger connected'}</span>
            <button className="icon-button notification-button" aria-label="Show pending confirmations" title="Show pending confirmations" onClick={() => { setFilter('Needs confirmation'); document.getElementById('activity')?.scrollIntoView({ behavior: 'smooth' }); }}><Bell size={19} /><i /></button>
            <div className="top-avatar"><Avatar name={account.ownerName} small /></div>
          </div>
        </header>

        <div className="page-wrap">
          <section className="welcome-row">
            <div>
              <div className="eyebrow"><span className="sparkle">✳</span> {todayLabel.toUpperCase()}</div>
              <h1>{greeting}, {account.ownerName.split(' ')[0]} <span className="wave">✦</span></h1>
              <p className="welcome-subtitle">Here’s what’s happening with your shop today.</p>
            </div>
            <div className="header-buttons">
              <button className="button button-outline" onClick={() => openNewEntry('PAYMENT')}><ArrowDownLeft size={17} /> Record payment</button>
              <button className="button button-primary" onClick={() => openNewEntry('CREDIT')}><Plus size={18} /> Add credit</button>
            </div>
          </section>

          {error && <div className="alert alert-error" role="alert">{error}<button onClick={refresh}>Try again</button></div>}
          {notice && <div className="alert alert-success" role="status"><Check size={16} />{notice}<button className="alert-close" onClick={() => setNotice('')} aria-label="Dismiss"><X size={15} /></button></div>}
          {loading && <div className="loading-line">Connecting to your book…</div>}

          <section className="stats-grid" aria-label="Shop summary">
            <article className="stat-card">
              <div className="stat-top"><span className="stat-icon green"><WalletCards size={18} /></span><span className="stat-period">All time <ChevronDown size={13} /></span></div>
              <div className="stat-label">Total outstanding</div>
              <div className="stat-value">{money(dashboard?.outstandingBalance)}</div>
              <div className="stat-foot"><span className="foot-dot green-dot" /> Across <strong>{dashboard?.customerCount ?? 0} customers</strong></div>
            </article>
            <article className="stat-card">
              <div className="stat-top"><span className="stat-icon lilac"><Users size={18} /></span><span className="stat-period">Your book</span></div>
              <div className="stat-label">Active customers</div>
              <div className="stat-value">{dashboard?.customerCount ?? 0}</div>
              <div className="stat-foot"><span className="foot-dot lilac-dot" /> People you trust</div>
            </article>
            <article className="stat-card">
              <div className="stat-top"><span className="stat-icon orange"><Clock3 size={18} /></span><span className="stat-period">Needs a reply</span></div>
              <div className="stat-label">Awaiting confirmation</div>
              <div className="stat-value">{dashboard?.waitingConfirmations ?? 0}<span className="stat-unit"> entries</span></div>
              <div className="stat-foot"><span className="foot-dot orange-dot" /> Demo confirmations; no SMS sent</div>
            </article>
            <article className="stat-card">
              <div className="stat-top"><span className="stat-icon blue"><ArrowUpRight size={18} /></span><span className="stat-period">This month</span></div>
              <div className="stat-label">Credit given</div>
              <div className="stat-value">{money(dashboard?.creditThisMonth)}</div>
              <div className="stat-foot"><span className="foot-dot blue-dot" /> Keep every entry clear</div>
            </article>
          </section>

          <section className="content-grid">
            <div className="panel activity-panel" id="activity">
              <div className="panel-heading">
                <div><h2>Recent activity</h2><p>Your latest credits and payments</p></div>
                <button className="text-button" onClick={() => { setFilter('All activity'); document.getElementById('activity')?.scrollIntoView({ behavior: 'smooth' }); }}>View ledger <span>→</span></button>
              </div>
              <div className="table-controls">
                <label className="search-box"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name or note..." /></label>
                <label className="filter-select"><Filter size={15} /><select value={filter} onChange={(event) => setFilter(event.target.value)}>
                  <option>All activity</option><option>Credit added</option><option>Payments</option><option>Needs confirmation</option>
                </select><ChevronDown size={13} /></label>
              </div>
              <div className="activity-table">
                <div className="table-head"><span>CUSTOMER</span><span>DETAILS</span><span>DATE</span><span>AMOUNT</span><span>STATUS</span><span /></div>
                {filteredEntries.length ? filteredEntries.slice(0, showAllEntries ? filteredEntries.length : 8).map((entry) => (
                  <div className="table-row" key={entry.id}>
                    <div className="customer-cell"><Avatar name={entry.customerName} small /><span>{entry.customerName}</span></div>
                    <div className="details-cell"><span className={`entry-type ${entry.type === 'CREDIT' ? 'type-credit' : 'type-payment'}`}>{entry.type === 'CREDIT' ? <ArrowUpRight size={14} /> : <ArrowDownLeft size={14} />}</span><span>{entry.description || (entry.type === 'CREDIT' ? 'Credit added' : 'Payment received')}</span></div>
                    <div className="date-cell">{shortDate(entry.createdAt)}</div>
                    <div className={`amount-cell ${entry.type === 'PAYMENT' ? 'amount-payment' : ''}`}>{entry.type === 'PAYMENT' ? '+' : '−'} {money(entry.amount)}</div>
                    <div><Status status={entry.status} /></div>
                    <div className="row-action">
                      {entry.status === 'WAITING' ? <div className="response-actions">
                        <button className="respond-button" title="Mark as confirmed" aria-label={`Confirm ${entry.customerName}'s entry`} onClick={() => respond(entry, 'CONFIRMED')}><Check size={15} /></button>
                        <button className="dispute-button" title="Mark as disputed" aria-label={`Dispute ${entry.customerName}'s entry`} onClick={() => respond(entry, 'DISPUTED')}><X size={14} /></button>
                      </div> : null}
                    </div>
                  </div>
                )) : <div className="empty-table"><span className="empty-icon"><FileClock size={20} /></span><strong>No activity found</strong><span>Try a different search or record a new entry.</span></div>}
              </div>
              <div className="table-footer">
                <span>Showing <strong>{Math.min(filteredEntries.length, showAllEntries ? filteredEntries.length : 8)}</strong> of <strong>{filteredEntries.length}</strong> entries</span>
                <button className="button button-small" onClick={() => setShowAllEntries(!showAllEntries)}>{showAllEntries ? 'Show fewer' : 'Show all activity'}</button>
              </div>
            </div>

            <div className="right-column">
              <section className="panel customers-panel" id="customers">
                <div className="panel-heading customer-heading">
                  <div><h2>Your customers</h2><p>The people in your book</p></div>
                  <button className="icon-button add-customer-button" aria-label="Add customer" onClick={() => setModal('customer')}><Plus size={18} /></button>
                </div>
                <div className="mini-customer-list">
                  {filteredCustomers.slice(0, showAllCustomers ? filteredCustomers.length : 4).map((customer) => (
                    <div className="customer-list-item" key={customer.id}>
                      <button className={`mini-customer ${selectedCustomer?.id === customer.id ? 'customer-selected' : ''}`} onClick={() => setSelectedCustomer(customer)}>
                        <Avatar name={customer.name} small />
                        <span className="mini-customer-copy"><strong>{customer.name}</strong><small>{customer.phone}</small></span>
                        <span className="mini-balance"><strong>{money(customer.balance)}</strong><small>balance</small></span>
                      </button>
                      <button className="icon-button customer-archive-button" aria-label={`Delete ${customer.name}`} title="Remove customer" onClick={() => { setCustomerToArchive(customer); setModalError(''); setModal('archive'); }}>
                        <Trash2 size={15} />
                      </button>
                    </div>
                  ))}
                  {!filteredCustomers.length && <div className="customer-empty">No customers yet. Add one to start your book.</div>}
                </div>
                <button className="customer-list-link" onClick={() => setShowAllCustomers(!showAllCustomers)}>{showAllCustomers ? 'Show fewer' : 'See all customers'} <span>→</span></button>
              </section>

              <section className="confirm-card" id="confirmations">
                <div className="confirm-topline"><span className="confirm-icon"><ShieldCheck size={18} /></span><span className="confirm-kicker">A CLEARER WAY TO KEEP DUBE</span></div>
                <h3>Good records.<br />Stronger trust.</h3>
                <p>This prototype does not send SMS yet. Shop owners can review and mark entries here.</p>
                <div className="confirm-legend"><span><i className="legend-dot confirmed" /> Confirmed</span><span><i className="legend-dot waiting" /> Waiting</span></div>
                <div className="confirm-decoration"><Smartphone size={58} strokeWidth={1.2} /></div>
              </section>

              <section className="tip-card" id="privacy">
                <span className="tip-icon"><ShieldCheck size={17} /></span>
                <div><strong>Prototype data only</strong><p>Authentication is enabled; avoid real customer data until production security review.</p></div>
              </section>
            </div>
          </section>

          <footer className="page-footer"><span><span className="footer-mark">D</span> DubeSure <span className="footer-separator">·</span> Clear records, closer neighbours.</span><span><ShieldCheck size={14} /> Prototype · do not use real customer data</span></footer>
        </div>
      </main>
      {mobileNav && <button className="mobile-backdrop" onClick={() => setMobileNav(false)} aria-label="Close menu" />}
      {modal && <Modal key={modal} type={modal} customers={customers} selectedCustomer={selectedCustomer} customerToArchive={customerToArchive} onClose={() => setModal('')} onCustomer={saveCustomer} onEntry={saveEntry} onArchive={archiveCustomer} actionError={modalError} saving={saving} />}
    </div>
  );
}

function AuthScreen({ mode, onModeChange, onSubmit, error, saving }) {
  const registering = mode === 'register';
  const [values, setValues] = useState({
    shopName: '',
    ownerName: '',
    email: '',
    phone: '',
    password: '',
  });

  function submit(event) {
    event.preventDefault();
    onSubmit(values);
  }

  return (
    <main className="auth-page">
      <div className="auth-orb auth-orb-one" />
      <div className="auth-orb auth-orb-two" />
      <section className="auth-story">
        <a className="brand auth-brand" href="#auth">
          <span className="brand-mark"><BookOpen size={21} /></span>
          <span className="brand-name">Dube<span>Sure</span></span>
        </a>
        <div className="auth-story-copy">
          <span className="auth-eyebrow"><span /> YOUR SHOP, IN GOOD HANDS</span>
          <h1>Trust is built<br />one clear record<br />at a time.</h1>
          <p>Keep customer credit and repayments together in one simple shop ledger.</p>
        </div>
        <div className="auth-story-foot"><ShieldCheck size={16} /> Private shop accounts · Ethiopian birr</div>
        <div className="auth-glass-card">
          <div className="glass-card-top"><span className="glass-mark"><CheckCheck size={17} /></span><span>YOUR LEDGER, AT A GLANCE</span><i /></div>
          <div className="glass-amount">ETB 2,450.00</div>
          <div className="glass-caption">Clear balances. Better conversations.</div>
          <div className="glass-bars"><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /></div>
        </div>
      </section>
      <section className="auth-form-side" id="auth">
        <div className="auth-card">
          <div className="auth-mobile-brand">
            <span className="brand-mark"><BookOpen size={20} /></span>
            <span className="brand-name">Dube<span>Sure</span></span>
          </div>
          <div className="auth-form-heading">
            <span className="auth-form-icon">{registering ? <Store size={19} /> : <LockKeyhole size={19} />}</span>
            <h2>{registering ? 'Open your shop account' : 'Welcome back'}</h2>
            <p>{registering ? 'Create a secure account for your shop.' : 'Sign in to pick up where you left off.'}</p>
          </div>
          <div className="auth-tabs" role="tablist" aria-label="Account access">
            <button type="button" className={!registering ? 'auth-tab-active' : ''} onClick={() => onModeChange('login')}>Sign in</button>
            <button type="button" className={registering ? 'auth-tab-active' : ''} onClick={() => onModeChange('register')}>Create account</button>
          </div>
          <form className="auth-form" onSubmit={submit}>
            {registering && <>
              <label>Shop name<input autoComplete="organization" required maxLength="100" value={values.shopName} onChange={(event) => setValues({ ...values, shopName: event.target.value })} placeholder="e.g. Abebe’s Mini Mart" /></label>
              <label>Owner’s full name<input autoComplete="name" required maxLength="100" value={values.ownerName} onChange={(event) => setValues({ ...values, ownerName: event.target.value })} placeholder="Your name" /></label>
            </>}
            <label>Email address<span className="auth-input-wrap"><Mail size={16} /><input type="email" autoComplete="email" required maxLength="160" value={values.email} onChange={(event) => setValues({ ...values, email: event.target.value })} placeholder="you@yourshop.com" /></span></label>
            {registering && <label>Phone number<input type="tel" autoComplete="tel" required maxLength="30" value={values.phone} onChange={(event) => setValues({ ...values, phone: event.target.value })} placeholder="+251 9XX XXX XXX" /></label>}
            <label>Password<input type="password" autoComplete={registering ? 'new-password' : 'current-password'} required minLength={registering ? 10 : 1} maxLength="72" value={values.password} onChange={(event) => setValues({ ...values, password: event.target.value })} placeholder={registering ? 'At least 10 characters' : 'Enter your password'} /></label>
            {error && <div className="auth-error" role="alert">{error}</div>}
            <button className="button button-primary auth-submit" type="submit" disabled={saving}>{saving ? 'Please wait…' : registering ? 'Create my shop account' : 'Sign in to DubeSure'}<span>→</span></button>
          </form>
          {!registering && <div className="demo-login"><strong>Try the demo</strong><span>demo@dubesure.app</span><span>DubeSureDemo2026!</span><button type="button" onClick={() => setValues({ ...values, email: 'demo@dubesure.app', password: 'DubeSureDemo2026!' })}>Use demo account</button></div>}
          <p className="auth-legal">By continuing, you agree to keep customer information private. This prototype is for demo data only.</p>
        </div>
        <div className="auth-bottom-note"><span className="auth-live-dot" /> A calmer way to keep dube records clear</div>
      </section>
    </main>
  );
}

function Status({ status }) {
  const labels = { WAITING: 'Waiting', CONFIRMED: 'Confirmed', DISPUTED: 'Disputed' };
  return <span className={`status-pill status-${status.toLowerCase()}`}><i />{labels[status] || status}</span>;
}

function Modal({ type, customers, selectedCustomer, customerToArchive, onClose, onCustomer, onEntry, onArchive, actionError, saving }) {
  const isCustomer = type === 'customer';
  const isArchive = type === 'archive';
  const [form, setForm] = useState({
    customerId: selectedCustomer?.id || customers[0]?.id || '',
    type: type === 'PAYMENT' ? 'PAYMENT' : 'CREDIT',
    amount: '',
    description: '',
    name: '',
    phone: '',
    creditLimit: '0',
  });
  const [formError, setFormError] = useState('');

  function submit(event) {
    event.preventDefault();
    setFormError('');
    if (isArchive) {
      onArchive(customerToArchive);
      return;
    }
    if (isCustomer) {
      if (!form.name.trim() || !form.phone.trim()) return setFormError('Add a name and phone number to continue.');
      onCustomer({ name: form.name.trim(), phone: form.phone.trim(), creditLimit: Number(form.creditLimit || 0) });
      return;
    }
    if (!form.customerId) return setFormError('Choose a customer.');
    if (!Number(form.amount) || Number(form.amount) <= 0) return setFormError('Enter an amount greater than zero.');
    onEntry({
      customerId: Number(form.customerId),
      type: form.type,
      amount: Number(form.amount),
      description: form.description.trim(),
    });
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <div className="modal-header">
          <span className={`modal-icon ${isCustomer ? 'modal-icon-lilac' : ''} ${isArchive ? 'modal-icon-danger' : ''}`}>{isArchive ? <Trash2 size={19} /> : isCustomer ? <Users size={19} /> : form.type === 'CREDIT' ? <ArrowUpRight size={19} /> : <ArrowDownLeft size={19} />}</span>
          <button className="icon-button" onClick={onClose} aria-label="Close dialog"><X size={19} /></button>
        </div>
        <h2 id="modal-title">{isArchive ? 'Remove this customer?' : isCustomer ? 'Add a customer' : form.type === 'CREDIT' ? 'Add credit' : 'Record a payment'}</h2>
        <p className="modal-subtitle">{isArchive ? `${customerToArchive?.name} will be removed from your active customer list.` : isCustomer ? 'Keep their details handy for your next dube entry.' : form.type === 'CREDIT' ? 'Add what your customer is taking today.' : 'Record money your customer has paid back.'}</p>
        <form onSubmit={submit} className="entry-form">
          {isArchive ? <div className="confirmation-note archive-warning"><ShieldCheck size={16} /><span>Past ledger entries and balances are preserved. No new credit or payments can be recorded for this customer.</span></div> : isCustomer ? <>
            <label>Customer name<input autoFocus value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="e.g. Hana Bekele" maxLength="100" /></label>
            <label>Phone number<input value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} placeholder="+251 9XX XXX XXX" maxLength="30" /></label>
            <label>Credit limit <span className="optional">(optional · 0 means no limit)</span><div className="amount-input"><span>ETB</span><input type="number" min="0" step="0.01" value={form.creditLimit} onChange={(event) => setForm({ ...form, creditLimit: event.target.value })} /></div></label>
          </> : <>
            <div className="type-toggle" aria-label="Entry type">
              <button type="button" className={form.type === 'CREDIT' ? 'toggle-active' : ''} onClick={() => setForm({ ...form, type: 'CREDIT' })}><ArrowUpRight size={16} /> Credit</button>
              <button type="button" className={form.type === 'PAYMENT' ? 'toggle-active' : ''} onClick={() => setForm({ ...form, type: 'PAYMENT' })}><ArrowDownLeft size={16} /> Payment</button>
            </div>
            <label>Customer<select value={form.customerId} onChange={(event) => setForm({ ...form, customerId: event.target.value })}>
              {customers.map((customer) => <option value={customer.id} key={customer.id}>{customer.name} · {money(customer.balance)}</option>)}
            </select></label>
            <label>Amount<div className="amount-input"><span>ETB</span><input autoFocus type="number" min="0.01" step="0.01" value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })} placeholder="0.00" /></div></label>
            <label>Note <span className="optional">(optional)</span><input value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder={form.type === 'CREDIT' ? 'What did they take?' : 'Payment note'} maxLength="240" /></label>
            {form.type === 'CREDIT' && <div className="confirmation-note"><ShieldCheck size={16} /><span>This entry will be marked <strong>Waiting</strong> for customer confirmation.</span></div>}
          </>}
          {(formError || actionError) && <div className="form-error" role="alert">{formError || actionError}</div>}
          <div className="modal-actions"><button type="button" className="button button-outline" onClick={onClose}>Cancel</button><button type="submit" className={`button ${isArchive ? 'button-danger' : 'button-primary'}`} disabled={saving}>{saving ? 'Please wait…' : isArchive ? 'Remove customer' : isCustomer ? 'Add customer' : form.type === 'CREDIT' ? 'Save credit' : 'Save payment'}</button></div>
        </form>
      </section>
    </div>
  );
}

export default App;
