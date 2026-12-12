import React, { useId, useState } from 'react';
import { Info, X } from 'lucide-react';

interface InfoDialogProps {
  label: string;
  children: React.ReactNode;
  className?: string;
}

export const InfoDialog: React.FC<InfoDialogProps> = ({ label, children, className = '' }) => {
  const [open, setOpen] = useState(false);
  const titleId = useId();

  return (
    <>
      <button
        type="button"
        className={`info-dialog-trigger ${className}`}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={(event) => {
          event.stopPropagation();
          setOpen(true);
        }}
        title={label}
      >
        <Info size={15} />
      </button>
      {open && (
        <div
          className="info-dialog-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setOpen(false);
          }}
        >
          <div className="info-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
            <div className="info-dialog-header">
              <h3 id={titleId}>{label}</h3>
              <button
                type="button"
                className="info-dialog-close"
                aria-label="Sulje"
                onClick={() => setOpen(false)}
              >
                <X size={18} />
              </button>
            </div>
            <div className="info-dialog-body">{children}</div>
          </div>
        </div>
      )}
    </>
  );
};
