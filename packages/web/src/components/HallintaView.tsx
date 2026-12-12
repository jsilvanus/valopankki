import React, { useEffect, useState } from 'react';
import type { UserProfile } from '../types.js';
import { TenantManagementView as OriginalTenantManagement } from './TenantManagementView.js';
import { ShieldCheck, Building2, Users, CloudDownload } from 'lucide-react';
import {
  createResourceSpaceConnection,
  createResourceSpaceLink,
  deleteResourceSpaceLink,
  fetchResourceSpaceCollections,
  fetchResourceSpaceConnections,
  fetchResourceSpaceLinks,
  fetchValopankkiCollections,
  syncResourceSpaceLink,
  testResourceSpaceConnection,
  type ResourceSpaceCollectionApi,
  type ResourceSpaceConnectionApi,
  type ResourceSpaceLinkApi,
} from '../api.js';
import type { Collection } from '../types.js';

interface HallintaViewProps {
  user: UserProfile;
  onTenantChanged: (slug: string) => void;
  showToast: (msg: string) => void;
}

export const HallintaView: React.FC<HallintaViewProps> = ({ user, onTenantChanged, showToast }) => {
  const [activeSubTab, setActiveSubTab] = useState<'tenant' | 'superadmin'>('tenant');
  const [connections, setConnections] = useState<ResourceSpaceConnectionApi[]>([]);
  const [links, setLinks] = useState<ResourceSpaceLinkApi[]>([]);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [remoteCollections, setRemoteCollections] = useState<ResourceSpaceCollectionApi[]>([]);
  const [connectionId, setConnectionId] = useState('');
  const [collectionId, setCollectionId] = useState('');
  const [remoteCollectionRef, setRemoteCollectionRef] = useState('');
  const [remoteCollectionName, setRemoteCollectionName] = useState('');
  const [linkMode, setLinkMode] = useState<'snapshot' | 'live'>('snapshot');
  const [connectionName, setConnectionName] = useState('');
  const [baseUrl, setBaseUrl] = useState('https://evl.resourcespace.com');
  const [authType, setAuthType] = useState<'public' | 'api_key' | 'password'>('public');
  const [username, setUsername] = useState('');
  const [secret, setSecret] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all([
      fetchResourceSpaceConnections(),
      fetchResourceSpaceLinks(),
      fetchValopankkiCollections(),
    ])
      .then(([nextConnections, nextLinks, nextCollections]) => {
        setConnections(nextConnections);
        setLinks(nextLinks);
        setCollections(nextCollections);
      })
      .catch(() => {
        showToast('ResourceSpace-tietoja ei voitu ladata.');
      });
  }, []);

  const refreshResourceSpace = async () => {
    const [nextConnections, nextLinks] = await Promise.all([
      fetchResourceSpaceConnections(),
      fetchResourceSpaceLinks(),
    ]);
    setConnections(nextConnections);
    setLinks(nextLinks);
  };

  const handleCreateConnection = async () => {
    if (!connectionName.trim() || !baseUrl.trim()) {
      showToast('Anna yhteyden nimi ja ResourceSpace-palvelimen osoite.');
      return;
    }
    setBusy(true);
    try {
      const input = {
        name: connectionName.trim(),
        baseUrl: baseUrl.trim(),
        authType,
        ...(authType === 'public' ? {} : { username: username.trim(), secret }),
      };
      const created = await createResourceSpaceConnection(input);
      setConnections((previous) => [...previous, created]);
      setConnectionId(created.id);
      setSecret('');
      showToast(`ResourceSpace-yhteys "${created.name}" luotu.`);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Yhteyden luonti epäonnistui.');
    } finally {
      setBusy(false);
    }
  };

  const handleTestConnection = async (id: string) => {
    setBusy(true);
    try {
      await testResourceSpaceConnection(id);
      await refreshResourceSpace();
      showToast('ResourceSpace-yhteys toimii.');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Yhteystesti epäonnistui.');
    } finally {
      setBusy(false);
    }
  };

  const handleBrowseCollections = async (id: string) => {
    setConnectionId(id);
    setBusy(true);
    try {
      setRemoteCollections(await fetchResourceSpaceCollections(id));
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Kokoelmien selaus epäonnistui.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateLink = async () => {
    if (!connectionId || !collectionId || !remoteCollectionRef) {
      showToast('Valitse kohdekansio, ResourceSpace-yhteys ja etäkokoelma.');
      return;
    }
    setBusy(true);
    try {
      await createResourceSpaceLink({
        collectionId,
        connectionId,
        remoteCollectionRef,
        remoteCollectionName:
          remoteCollectionName.trim() || `ResourceSpace-kokoelma ${remoteCollectionRef}`,
        mode: linkMode,
      });
      await refreshResourceSpace();
      showToast(
        linkMode === 'live'
          ? 'Live-linkki luotu.'
          : 'Snapshot-linkki luotu. Käynnistä päivitys synkronoidaksesi aineistot.',
      );
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Linkin luonti epäonnistui.');
    } finally {
      setBusy(false);
    }
  };

  const handleSyncLink = async (id: string) => {
    setBusy(true);
    try {
      const result = await syncResourceSpaceLink(id);
      await refreshResourceSpace();
      showToast(
        `Synkronointi valmis: ${result.imported} uutta, ${result.updated} päivitettyä, ${result.archived} arkistoitua.`,
      );
    } catch (error) {
      await refreshResourceSpace();
      showToast(error instanceof Error ? error.message : 'Synkronointi epäonnistui.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="hallinta-workspace">
      {/* Subtab navigation */}
      <div className="subnav-container">
        <button
          type="button"
          className={`subnav-pill ${activeSubTab === 'tenant' ? 'active' : ''}`}
          onClick={() => setActiveSubTab('tenant')}
        >
          <Building2 size={16} />
          <span>Seurakunnan ylläpito ({user.parishName || 'Riihimäki'})</span>
        </button>

        {user.isSuperAdmin && (
          <button
            type="button"
            className={`subnav-pill ${activeSubTab === 'superadmin' ? 'active' : ''}`}
            onClick={() => setActiveSubTab('superadmin')}
          >
            <ShieldCheck size={16} />
            <span>Pääkäyttäjä &amp; Alusta (Superadmin)</span>
          </button>
        )}
      </div>

      {/* Tenant Admin View */}
      {activeSubTab === 'tenant' && (
        <div className="tenant-admin-panel">
          <div className="section-header">
            <h2>Seurakunnan hallintapaneeli</h2>
            <p>
              Hallinnoi oman seurakuntasi käyttäjäoikeuksia, henkilökohtaisia kirjastoja ja
              virallisia aineistokansioita.
            </p>
          </div>

          <div className="admin-grid-cards">
            {/* User Rights */}
            <div className="admin-feature-card">
              <div className="card-top">
                <Users size={22} className="card-icon" />
                <h3>Käyttäjät &amp; Oikeustasot</h3>
              </div>
              <p>
                Käyttäjäoikeudet määräytyvät Tunnus OIDC -rooleista. Voit tarkastella työntekijöiden
                oikeuksia (viewer, user, uploader, editor, admin).
              </p>
              <div className="user-role-list">
                <div className="role-item">
                  <span className="role-badge role-admin">admin</span>
                  <span>Täydet oikeudet ja aineistojen poisto</span>
                </div>
                <div className="role-item">
                  <span className="role-badge role-editor">editor</span>
                  <span>Brändikitin muokkaus ja luokittelu</span>
                </div>
                <div className="role-item">
                  <span className="role-badge role-user">user</span>
                  <span>Omat kuvat &amp; lataus täydellä resoluutiolla</span>
                </div>
              </div>
            </div>

            {/* Official Church Resource Sync */}
            <div className="admin-feature-card">
              <div className="card-top">
                <CloudDownload size={22} className="card-icon" />
                <h3>ResourceSpace-linkit</h3>
              </div>
              <div className="resourcespace-admin-form">
                <h4>Uusi yhteys</h4>
                <input
                  className="form-input"
                  value={connectionName}
                  onChange={(event) => setConnectionName(event.target.value)}
                  placeholder="Yhteyden nimi"
                />
                <input
                  className="form-input"
                  value={baseUrl}
                  onChange={(event) => setBaseUrl(event.target.value)}
                  placeholder="https://resource-space.example.com"
                />
                <select
                  className="form-input"
                  value={authType}
                  onChange={(event) =>
                    setAuthType(event.target.value as 'public' | 'api_key' | 'password')
                  }
                >
                  <option value="public">Julkinen / anonyymi</option>
                  <option value="api_key">API-avain</option>
                  <option value="password">Käyttäjätunnus + salasana</option>
                </select>
                {authType !== 'public' && (
                  <>
                    <input
                      className="form-input"
                      value={username}
                      onChange={(event) => setUsername(event.target.value)}
                      placeholder="Käyttäjätunnus"
                      autoComplete="username"
                    />
                    <input
                      className="form-input"
                      type="password"
                      value={secret}
                      onChange={(event) => setSecret(event.target.value)}
                      placeholder="Salainen avain tai salasana"
                      autoComplete="new-password"
                    />
                  </>
                )}
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleCreateConnection}
                  disabled={busy}
                >
                  Lisää yhteys
                </button>
              </div>

              {connections.length > 0 && (
                <div className="resourcespace-admin-list">
                  <h4>Yhteydet</h4>
                  {connections.map((connection) => (
                    <div key={connection.id} className="resourcespace-admin-row">
                      <div>
                        <strong>{connection.name}</strong>
                        <span>{connection.authType}</span>
                      </div>
                      <div className="resourcespace-admin-actions">
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleTestConnection(connection.id)}
                          disabled={busy}
                        >
                          Testaa
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleBrowseCollections(connection.id)}
                          disabled={busy}
                        >
                          Selaa
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {remoteCollections.length > 0 && (
                <div className="resourcespace-admin-list">
                  <h4>Etäkokoelmat</h4>
                  {remoteCollections.map((remote) => (
                    <button
                      type="button"
                      key={remote.ref}
                      className={`resourcespace-remote-row ${remoteCollectionRef === remote.ref ? 'active' : ''}`}
                      onClick={() => {
                        setRemoteCollectionRef(remote.ref);
                        setRemoteCollectionName(remote.name);
                      }}
                    >
                      <span>{remote.name}</span>
                      <small>#{remote.ref}</small>
                    </button>
                  ))}
                </div>
              )}

              <div className="resourcespace-admin-form">
                <h4>Etäkokoelma käsin</h4>
                <input
                  className="form-input"
                  value={remoteCollectionRef}
                  onChange={(event) => setRemoteCollectionRef(event.target.value.trim())}
                  placeholder="Kokoelman ResourceSpace-ref (esim. 123)"
                  inputMode="numeric"
                />
                <input
                  className="form-input"
                  value={remoteCollectionName}
                  onChange={(event) => setRemoteCollectionName(event.target.value)}
                  placeholder="Kokoelman nimi"
                />
                <small>
                  Löydät ref-luvun osoitteen <code>ref=</code>- tai
                  <code>collection=</code>-parametrista.
                </small>
              </div>

              {(remoteCollectionRef || collections.length > 0) && (
                <div className="resourcespace-admin-form">
                  <h4>Lisää linkki</h4>
                  <select
                    className="form-input"
                    value={collectionId}
                    onChange={(event) => setCollectionId(event.target.value)}
                  >
                    <option value="">Valitse Valopankki-kokoelma</option>
                    {collections.map((collection) => (
                      <option key={collection.id} value={collection.id}>
                        {collection.name}
                      </option>
                    ))}
                  </select>
                  <select
                    className="form-input"
                    value={linkMode}
                    onChange={(event) => setLinkMode(event.target.value as 'snapshot' | 'live')}
                  >
                    <option value="snapshot">Snapshot — synkronoidaan Valopankkiin</option>
                    <option value="live">Live — haetaan suoraan ResourceSpacesta</option>
                  </select>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={handleCreateLink}
                    disabled={busy || !connectionId || !collectionId || !remoteCollectionRef}
                  >
                    Luo linkki
                  </button>
                </div>
              )}

              {links.length > 0 && (
                <div className="resourcespace-admin-list">
                  <h4>Linkitetyt kokoelmat</h4>
                  {links.map((link) => (
                    <div key={link.id} className="resourcespace-admin-row">
                      <div>
                        <strong>{link.collection.name}</strong>
                        <span>
                          {link.remoteCollectionName} · {link.mode} · {link.syncStatus}
                        </span>
                      </div>
                      <div className="resourcespace-admin-actions">
                        {link.mode === 'snapshot' && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleSyncLink(link.id)}
                            disabled={busy}
                          >
                            Päivitä
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-ghost-danger btn-sm"
                          onClick={async () => {
                            await deleteResourceSpaceLink(link.id);
                            await refreshResourceSpace();
                            showToast('ResourceSpace-linkki poistettu.');
                          }}
                        >
                          Poista
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Platform Superuser View */}
      {activeSubTab === 'superadmin' && user.isSuperAdmin && (
        <OriginalTenantManagement onTenantChanged={onTenantChanged} showToast={showToast} />
      )}
    </div>
  );
};
