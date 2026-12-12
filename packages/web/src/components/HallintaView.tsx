import React, { useState } from 'react';
import type { UserProfile } from '../types.js';
import { TenantManagementView as OriginalTenantManagement } from './TenantManagementView.js';
import { ShieldCheck, Building2, Users, CloudDownload, CheckCircle2 } from 'lucide-react';
import { syncChurchResources } from '../api.js';

interface HallintaViewProps {
  user: UserProfile;
  onTenantChanged: (slug: string) => void;
  showToast: (msg: string) => void;
}

export const HallintaView: React.FC<HallintaViewProps> = ({ user, onTenantChanged, showToast }) => {
  const [activeSubTab, setActiveSubTab] = useState<'tenant' | 'superadmin'>('tenant');
  const [syncingOfficial, setSyncingOfficial] = useState(false);
  const [syncSuccess, setSyncSuccess] = useState(false);

  const handleSyncOfficialAssets = async () => {
    setSyncingOfficial(true);
    setSyncSuccess(false);
    try {
      const result = await syncChurchResources();
      setSyncingOfficial(false);
      setSyncSuccess(true);
      showToast(
        result.resourceCount === null
          ? 'ResourceSpace-yhteys toimii!'
          : `ResourceSpace-yhteys toimii — ${result.resourceCount} aineistoa saatavilla.`,
      );
      setTimeout(() => setSyncSuccess(false), 4000);
    } catch (error) {
      setSyncingOfficial(false);
      showToast(
        error instanceof Error ? error.message : 'ResourceSpace-yhteyttä ei saatu avattua.',
      );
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
                <h3>Kirkon materiaalipankki (ResourceSpace)</h3>
              </div>
              <p>
                Päivitä seurakuntasi piktogrammit, taustakuviot ja viralliset logot suoraan Suomen
                ev.lut. kirkon virallisesta keskusvarastosta.
              </p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleSyncOfficialAssets}
                disabled={syncingOfficial}
              >
                {syncingOfficial ? (
                  <span>Päivitetään aineistoja...</span>
                ) : syncSuccess ? (
                  <>
                    <CheckCircle2 size={16} />
                    <span>Aineistot ajan tasalla!</span>
                  </>
                ) : (
                  <>
                    <CloudDownload size={16} />
                    <span>Päivitä kirkon piktogrammit ja grafiikat</span>
                  </>
                )}
              </button>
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
