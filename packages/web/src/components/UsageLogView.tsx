import React from 'react';
import type { UsageLog } from '../types.js';
import { Sparkles, Globe, Printer, CheckCircle, Clock } from 'lucide-react';

interface UsageLogViewProps {
  logs: UsageLog[];
}

export const UsageLogView: React.FC<UsageLogViewProps> = ({ logs }) => {
  const formatTime = (isoString: string) => {
    try {
      const date = new Date(isoString);
      return new Intl.DateTimeFormat('fi-FI', {
        day: 'numeric',
        month: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(date);
    } catch {
      return isoString;
    }
  };

  return (
    <div>
      <div className="section-header">
        <h2>Käyttö- ja auditointiloki</h2>
        <p>
          Seurakunnan mediatiedostojen käyttöhistoria Canvassa, verkkosivustolla ja painotuotteissa (
          {logs.length} tapahtumaa).
        </p>
      </div>

      <div className="log-table-wrapper">
        <table className="log-table">
          <thead>
            <tr>
              <th>Mediatiedosto</th>
              <th>Kanava</th>
              <th>Canva-julkaisu / Tunniste</th>
              <th>Käyttäjä</th>
              <th>Aikaleima</th>
              <th>Auditointi</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((log) => {
              const channelLower = (log.channel || '').toLowerCase();
              let channelClass = 'channel-web';
              let ChannelIcon = Globe;

              if (channelLower === 'canva') {
                channelClass = 'channel-canva';
                ChannelIcon = Sparkles;
              } else if (channelLower === 'print') {
                channelClass = 'channel-print';
                ChannelIcon = Printer;
              }

              return (
                <tr key={log.id}>
                  {/* Asset info */}
                  <td>
                    <div
                      style={{
                        fontWeight: 600,
                        color: 'var(--color-navy)',
                        marginBottom: '0.15rem',
                      }}
                    >
                      {log.assetTitle || log.assetId}
                    </div>
                    {log.assetFormat && (
                      <span
                        className="tag-pill"
                        style={{ textTransform: 'uppercase', fontSize: '0.65rem' }}
                      >
                        {log.assetFormat}
                      </span>
                    )}
                  </td>

                  {/* Channel badge */}
                  <td>
                    <span className={`channel-badge ${channelClass}`}>
                      <ChannelIcon size={12} />
                      {log.channel}
                    </span>
                  </td>

                  {/* Canva Design or Title */}
                  <td>
                    {log.canvaDesignTitle ? (
                      <div>
                        <div style={{ fontWeight: 500 }}>{log.canvaDesignTitle}</div>
                        {log.canvaDesignId && (
                          <span className="design-title-code">{log.canvaDesignId}</span>
                        )}
                      </div>
                    ) : log.canvaDesignId ? (
                      <span className="design-title-code">{log.canvaDesignId}</span>
                    ) : (
                      <span style={{ color: 'var(--color-text-muted)' }}>—</span>
                    )}
                  </td>

                  {/* User */}
                  <td>
                    <div style={{ fontWeight: 500, color: 'var(--color-text-primary)' }}>
                      {log.userName}
                    </div>
                    {log.userEmail && (
                      <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                        {log.userEmail}
                      </div>
                    )}
                  </td>

                  {/* Timestamp */}
                  <td style={{ whiteSpace: 'nowrap', fontSize: '0.825rem' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                      <Clock size={13} style={{ color: 'var(--color-text-muted)' }} />
                      {formatTime(log.timestamp)}
                    </span>
                  </td>

                  {/* Audit status */}
                  <td>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                        fontSize: '0.75rem',
                        color: 'var(--color-success)',
                        fontWeight: 500,
                      }}
                    >
                      <CheckCircle size={14} />
                      Vahvistettu
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
