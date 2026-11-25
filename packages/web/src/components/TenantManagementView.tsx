import React, { useState, useEffect } from 'react';
import type { Tenant, NotificationHook, NotificationDelivery } from '../types.js';
import {
  fetchTenants,
  createTenant,
  fetchPlatformStats,
  fetchNotificationHooks,
  createNotificationHook,
  deleteNotificationHook,
  testNotificationHook,
  fetchNotificationDeliveries,
  getActiveParishSlug,
  setActiveParishSlug,
} from '../api.js';
import {
  Building2,
  Bell,
  Plus,
  Send,
  Trash2,
  CheckCircle,
  XCircle,
  Radio,
  Server,
  Layers,
  HardDrive,
  Activity,
} from 'lucide-react';

interface TenantManagementViewProps {
  onTenantChanged: (slug: string) => void;
  showToast: (msg: string) => void;
}

export const TenantManagementView: React.FC<TenantManagementViewProps> = ({
  onTenantChanged,
  showToast,
}) => {
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [hooks, setHooks] = useState<NotificationHook[]>([]);
  const [deliveries, setDeliveries] = useState<NotificationDelivery[]>([]);
  const [stats, setStats] = useState({
    totalTenants: 0,
    totalAssets: 0,
    totalUsages: 0,
    totalWebhookDeliveries: 0,
    totalStorageBytes: 0,
  });

  const [activeSlug, setActiveSlug] = useState(getActiveParishSlug());
  const [isCreateTenantOpen, setIsCreateTenantOpen] = useState(false);
  const [isAddHookOpen, setIsAddHookOpen] = useState(false);

  // Tenant form state
  const [newTenantName, setNewTenantName] = useState('');
  const [newTenantSlug, setNewTenantSlug] = useState('');
  const [isCreatingTenant, setIsCreatingTenant] = useState(false);

  // Hook form state
  const [newHookName, setNewHookName] = useState('');
  const [newHookUrl, setNewHookUrl] = useState('');
  const [selectedEvents, setSelectedEvents] = useState<string[]>(['asset.created', 'asset.used']);
  const [newHookSecret, setNewHookSecret] = useState('');
  const [isAddingHook, setIsAddingHook] = useState(false);
  const [testingHookId, setTestingHookId] = useState<string | null>(null);

  const loadData = async () => {
    try {
      const [tenantsData, statsData, hooksData, deliveriesData] = await Promise.all([
        fetchTenants(),
        fetchPlatformStats(),
        fetchNotificationHooks(),
        fetchNotificationDeliveries(),
      ]);
      setTenants(tenantsData);
      setStats(statsData);
      setHooks(hooksData);
      setDeliveries(deliveriesData);
    } catch (err) {
      console.warn('Error loading admin data:', err);
    }
  };

  useEffect(() => {
    loadData();
  }, [activeSlug]);

  const handleSwitchTenant = (slug: string) => {
    setActiveParishSlug(slug);
    setActiveSlug(slug);
    onTenantChanged(slug);
    showToast(`Aktiivinen seurakunta vaihdettu: ${slug}`);
  };

  const handleCreateTenantSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTenantName || !newTenantSlug) return;
    setIsCreatingTenant(true);
    try {
      const created = await createTenant({
        name: newTenantName,
        slug: newTenantSlug,
      });
      showToast(`Uusi seurakunta luotu: ${created.name}`);
      setIsCreateTenantOpen(false);
      setNewTenantName('');
      setNewTenantSlug('');
      await loadData();
      handleSwitchTenant(created.slug);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Virhe luotaessa';
      showToast(`Virhe: ${msg}`);
    } finally {
      setIsCreatingTenant(false);
    }
  };

  const handleCreateHookSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHookName || !newHookUrl) return;
    setIsAddingHook(true);
    try {
      await createNotificationHook({
        name: newHookName,
        url: newHookUrl,
        events: selectedEvents,
        secret: newHookSecret || undefined,
      });
      showToast(`Ilmoituskoukku lisätty: ${newHookName}`);
      setIsAddHookOpen(false);
      setNewHookName('');
      setNewHookUrl('');
      setNewHookSecret('');
      await loadData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Virhe';
      showToast(`Virhe: ${msg}`);
    } finally {
      setIsAddingHook(false);
    }
  };

  const handleDeleteHook = async (id: string, name: string) => {
    if (!window.confirm(`Haluatko varmasti poistaa koukun "${name}"?`)) return;
    try {
      await deleteNotificationHook(id);
      showToast('Koukku poistettu');
      await loadData();
    } catch {
      showToast('Virhe poistettaessa');
    }
  };

  const handleTestHook = async (id: string, name: string) => {
    setTestingHookId(id);
    try {
      const res = await testNotificationHook(id, 'asset.used');
      if (res.result.success) {
        showToast(`✔ Testi-ilmoitus lähetetty onnistuneesti koukkuun "${name}"`);
      } else {
        showToast(`✖ Testi epäonnistui: ${res.result.error || `HTTP ${res.result.statusCode}`}`);
      }
      await loadData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Virhe';
      showToast(`Virhe testatessa: ${msg}`);
    } finally {
      setTestingHookId(null);
    }
  };

  const toggleEventSelection = (event: string) => {
    setSelectedEvents((prev) =>
      prev.includes(event) ? prev.filter((e) => e !== event) : [...prev, event],
    );
  };

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const mb = bytes / (1024 * 1024);
    if (mb < 1000) return `${mb.toFixed(1)} MB`;
    return `${(mb / 1024).toFixed(2)} GB`;
  };

  return (
    <div className="admin-management-container">
      {/* Platform Summary Cards */}
      <div className="section-header">
        <div>
          <h2>Pääkäyttäjä & Seurakuntien hallinta</h2>
          <p className="section-description">
            Hallitse seurakuntia (multi-tenancy), vaihda aktiivista näkymää ja määritä aktiiviset
            ilmoituskoukut (Slack, Teams, Discord, Webhookit).
          </p>
        </div>
      </div>

      <div className="stats-grid" style={{ marginBottom: '2.5rem' }}>
        <div className="stat-card">
          <div className="stat-icon-wrapper" style={{ background: '#e0e7ff', color: '#4338ca' }}>
            <Building2 size={24} />
          </div>
          <div className="stat-value">{stats.totalTenants}</div>
          <div className="stat-label">Seurakuntaa (Tenants)</div>
        </div>
        <div className="stat-card">
          <div className="stat-icon-wrapper" style={{ background: '#ecfdf5', color: '#047857' }}>
            <Layers size={24} />
          </div>
          <div className="stat-value">{stats.totalAssets}</div>
          <div className="stat-label">Mediaa yhteensä</div>
        </div>
        <div className="stat-card">
          <div className="stat-icon-wrapper" style={{ background: '#fef3c7', color: '#b45309' }}>
            <Activity size={24} />
          </div>
          <div className="stat-value">{stats.totalUsages}</div>
          <div className="stat-label">Käyttökertaa (Canva/Verkko)</div>
        </div>
        <div className="stat-card">
          <div className="stat-icon-wrapper" style={{ background: '#fee2e2', color: '#b91c1c' }}>
            <HardDrive size={24} />
          </div>
          <div className="stat-value">{formatBytes(stats.totalStorageBytes)}</div>
          <div className="stat-label">Levytilaa käytössä</div>
        </div>
      </div>

      {/* Tenant Control Section */}
      <div className="brand-section-card" style={{ marginBottom: '2.5rem' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '1.25rem',
          }}
        >
          <div>
            <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Server size={20} style={{ color: 'var(--color-navy)' }} />
              Seurakunnat ja organisaatiot
            </h3>
            <p className="section-description" style={{ margin: '0.25rem 0 0' }}>
              Aktiivinen seurakunta:{' '}
              <strong style={{ color: 'var(--color-navy)' }}>{activeSlug}</strong>
            </p>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setIsCreateTenantOpen(true)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}
          >
            <Plus size={16} />
            Luo uusi seurakunta
          </button>
        </div>

        <div className="table-responsive">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Tila</th>
                <th>Seurakunnan nimi</th>
                <th>Tunniste (Slug)</th>
                <th>Mediaa</th>
                <th>Levytila</th>
                <th>Webhookit</th>
                <th>Toiminnot</th>
              </tr>
            </thead>
            <tbody>
              {tenants.map((t) => {
                const isActive = t.slug === activeSlug;
                return (
                  <tr
                    key={t.id}
                    style={{ background: isActive ? 'var(--color-warm-light)' : undefined }}
                  >
                    <td>
                      {isActive ? (
                        <span className="badge badge-active" title="Aktiivinen näkymä">
                          <Radio size={12} /> Aktiivinen
                        </span>
                      ) : (
                        <span className="badge badge-inactive">Ei valittu</span>
                      )}
                    </td>
                    <td>
                      <strong>{t.name}</strong>
                    </td>
                    <td>
                      <code>{t.slug}</code>
                    </td>
                    <td>{t.assetCount} kpl</td>
                    <td>{formatBytes(t.storageBytes)}</td>
                    <td>{t.webhookCount || 0} kpl</td>
                    <td>
                      {isActive ? (
                        <span
                          style={{
                            fontSize: '0.85rem',
                            color: 'var(--color-success)',
                            fontWeight: 600,
                          }}
                        >
                          Käytössä
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleSwitchTenant(t.slug)}
                        >
                          Vaihda tähän
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Active Notification Hooks Section */}
      <div className="brand-section-card">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '1.25rem',
          }}
        >
          <div>
            <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Bell size={20} style={{ color: 'var(--color-gold)' }} />
              Aktiiviset ilmoituskoukut ja Webhookit ({activeSlug})
            </h3>
            <p className="section-description" style={{ margin: '0.25rem 0 0' }}>
              Automaattiset ilmoitukset Slackiin, Discordiin tai omaan järjestelmään, kun mediaa
              lisätään, päivitetään tai käytetään Canvassa.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setIsAddHookOpen(true)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}
          >
            <Plus size={16} />
            Lisää ilmoituskoukku
          </button>
        </div>

        {hooks.length === 0 ? (
          <div
            style={{
              padding: '2rem',
              textAlign: 'center',
              background: '#f8f9fa',
              borderRadius: '8px',
            }}
          >
            <Bell size={32} style={{ color: '#94a3b8', margin: '0 auto 0.5rem' }} />
            <p style={{ margin: 0, color: '#64748b' }}>
              Seurakunnalla <strong>{activeSlug}</strong> ei ole vielä aktiivisia ilmoituskoukkuja.
            </p>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              style={{ marginTop: '0.75rem' }}
              onClick={() => setIsAddHookOpen(true)}
            >
              Lisää ensimmäinen webhook
            </button>
          </div>
        ) : (
          <div className="hook-list">
            {hooks.map((h) => (
              <div key={h.id} className="hook-card">
                <div className="hook-header">
                  <div className="hook-info">
                    <h4>{h.name}</h4>
                    <code className="hook-url">{h.url}</code>
                  </div>
                  <div className="hook-actions">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => handleTestHook(h.id, h.name)}
                      disabled={testingHookId === h.id}
                      title="Lähetä testi-ilmoitus"
                    >
                      <Send size={14} />
                      {testingHookId === h.id ? 'Lähetetään...' : 'Testaa'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => handleDeleteHook(h.id, h.name)}
                      title="Poista koukku"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                <div className="hook-meta">
                  <span className="badge badge-events">Tapahtumat: {h.events.join(', ')}</span>
                  {h.secret && <span className="badge badge-secret">HMAC suojattu</span>}
                  <span className="hook-deliveries">Lähetyksiä: {h._count?.deliveries ?? 0}</span>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Recent Deliveries Log */}
        {deliveries.length > 0 && (
          <div style={{ marginTop: '2.5rem' }}>
            <h4 style={{ fontSize: '1rem', marginBottom: '0.75rem' }}>Viimeisimmät lähetyslokit</h4>
            <div className="table-responsive">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Tila</th>
                    <th>Aika</th>
                    <th>Tapahtuma</th>
                    <th>Vastaanottaja</th>
                    <th>Vastauskoodi</th>
                    <th>Tiedot</th>
                  </tr>
                </thead>
                <tbody>
                  {deliveries.slice(0, 10).map((d) => (
                    <tr key={d.id}>
                      <td>
                        {d.success ? (
                          <span
                            style={{
                              color: 'var(--color-success)',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.25rem',
                            }}
                          >
                            <CheckCircle size={16} /> Onnistui
                          </span>
                        ) : (
                          <span
                            style={{
                              color: 'var(--color-danger)',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.25rem',
                            }}
                          >
                            <XCircle size={16} /> Epäonnistui
                          </span>
                        )}
                      </td>
                      <td>{new Date(d.createdAt).toLocaleTimeString('fi-FI')}</td>
                      <td>
                        <code>{d.event}</code>
                      </td>
                      <td>{d.hook?.name || d.hookId}</td>
                      <td>{d.statusCode || '-'}</td>
                      <td>{d.error || 'Toimitettu'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Modal: Create Tenant */}
      {isCreateTenantOpen && (
        <div className="modal-overlay" onClick={() => setIsCreateTenantOpen(false)}>
          <div
            className="modal-container"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: '480px' }}
          >
            <div className="modal-header">
              <h3>Luo uusi seurakunta (Tenant)</h3>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setIsCreateTenantOpen(false)}
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleCreateTenantSubmit} className="modal-body">
              <div className="form-group" style={{ marginBottom: '1rem' }}>
                <label className="form-label">Seurakunnan nimi *</label>
                <input
                  type="text"
                  className="form-input"
                  required
                  placeholder="esim. Hyvinkään seurakunta"
                  value={newTenantName}
                  onChange={(e) => setNewTenantName(e.target.value)}
                />
              </div>

              <div className="form-group" style={{ marginBottom: '1.5rem' }}>
                <label className="form-label">Tunniste (Slug) *</label>
                <input
                  type="text"
                  className="form-input"
                  required
                  placeholder="esim. hyvinkaa"
                  value={newTenantSlug}
                  onChange={(e) =>
                    setNewTenantSlug(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, '-'))
                  }
                />
                <small
                  style={{
                    color: '#64748b',
                    fontSize: '0.8rem',
                    marginTop: '0.25rem',
                    display: 'block',
                  }}
                >
                  Käytetään OIDC-ryhmissä:{' '}
                  <code>parish/{newTenantSlug || '<slug>'}/valopankki-...</code>
                </small>
              </div>

              <div className="modal-footer" style={{ padding: 0 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setIsCreateTenantOpen(false)}
                >
                  Peruuta
                </button>
                <button type="submit" className="btn btn-primary" disabled={isCreatingTenant}>
                  {isCreatingTenant ? 'Luodaan...' : 'Luo seurakunta'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add Webhook */}
      {isAddHookOpen && (
        <div className="modal-overlay" onClick={() => setIsAddHookOpen(false)}>
          <div
            className="modal-container"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: '520px' }}
          >
            <div className="modal-header">
              <h3>Lisää ilmoituskoukku ({activeSlug})</h3>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setIsAddHookOpen(false)}
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleCreateHookSubmit} className="modal-body">
              <div className="form-group" style={{ marginBottom: '1rem' }}>
                <label className="form-label">Koukun nimi *</label>
                <input
                  type="text"
                  className="form-input"
                  required
                  placeholder="esim. Viestintätiimin Slack tai Discord"
                  value={newHookName}
                  onChange={(e) => setNewHookName(e.target.value)}
                />
              </div>

              <div className="form-group" style={{ marginBottom: '1rem' }}>
                <label className="form-label">Webhook URL *</label>
                <input
                  type="url"
                  className="form-input"
                  required
                  placeholder="https://hooks.slack.com/... tai https://discord.com/api/webhooks/..."
                  value={newHookUrl}
                  onChange={(e) => setNewHookUrl(e.target.value)}
                />
                <small
                  style={{
                    color: '#64748b',
                    fontSize: '0.8rem',
                    marginTop: '0.25rem',
                    display: 'block',
                  }}
                >
                  Slack- ja Discord-linkit muotoillaan automaattisesti visuaalisiksi korteiksi.
                </small>
              </div>

              <div className="form-group" style={{ marginBottom: '1rem' }}>
                <label className="form-label">Tapahtumat joista ilmoitetaan</label>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: '0.5rem',
                    marginTop: '0.25rem',
                  }}
                >
                  {[
                    { id: 'asset.created', label: '✨ Uusi media lisätty' },
                    { id: 'asset.used', label: '🚀 Media otettu käyttöön' },
                    { id: 'asset.updated', label: '✏️ Mediaa muokattu' },
                    { id: 'asset.deleted', label: '🗑️ Media poistettu' },
                  ].map((evt) => (
                    <label
                      key={evt.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.5rem',
                        fontSize: '0.9rem',
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={selectedEvents.includes(evt.id)}
                        onChange={() => toggleEventSelection(evt.id)}
                      />
                      {evt.label}
                    </label>
                  ))}
                </div>
              </div>

              <div className="form-group" style={{ marginBottom: '1.5rem' }}>
                <label className="form-label">HMAC Salaisuus (valinnainen)</label>
                <input
                  type="password"
                  className="form-input"
                  placeholder="Valinnainen salaisuus X-Valopankki-Signature -tarkistukseen"
                  value={newHookSecret}
                  onChange={(e) => setNewHookSecret(e.target.value)}
                />
              </div>

              <div className="modal-footer" style={{ padding: 0 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setIsAddHookOpen(false)}
                >
                  Peruuta
                </button>
                <button type="submit" className="btn btn-primary" disabled={isAddingHook}>
                  {isAddingHook ? 'Tallennetaan...' : 'Tallenna koukku'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
