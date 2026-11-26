import React, { useRef } from 'react';
import { Camera, Image as ImageIcon, Folder } from 'lucide-react';
import type { PersonalGroup } from '../types.js';

interface CaptureBarProps {
  groups: PersonalGroup[];
  activeGroupId: string | null;
  onSelectGroup: (groupId: string) => void;
  onFilesSelected: (files: File[]) => void;
  onOpenLiveCamera: () => void;
}

export const CaptureBar: React.FC<CaptureBarProps> = ({
  groups,
  activeGroupId,
  onSelectGroup,
  onFilesSelected,
  onOpenLiveCamera,
}) => {
  const nativeCameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const handleNativeCameraChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onFilesSelected(Array.from(e.target.files));
      e.target.value = '';
    }
  };

  const handleGalleryChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onFilesSelected(Array.from(e.target.files));
      e.target.value = '';
    }
  };

  return (
    <aside className="capture-bar-floating" aria-label="Pikakuvaus ja lataus">
      {/* Hidden file inputs */}
      <input
        ref={nativeCameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleNativeCameraChange}
        style={{ display: 'none' }}
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleGalleryChange}
        style={{ display: 'none' }}
      />

      <div className="capture-bar-pill">
        {/* Gallery picker */}
        <button
          type="button"
          className="capture-bar-btn"
          onClick={() => galleryInputRef.current?.click()}
          title="Tuo galleriasta / tiedostoista"
        >
          <ImageIcon size={20} />
          <span className="btn-text">Galleria</span>
        </button>

        {/* Center Large Shutter Button */}
        <button
          type="button"
          className="capture-shutter-btn"
          onClick={() => {
            if (
              typeof navigator !== 'undefined' &&
              !!navigator.mediaDevices &&
              typeof navigator.mediaDevices.getUserMedia === 'function'
            ) {
              onOpenLiveCamera();
            } else {
              nativeCameraInputRef.current?.click();
            }
          }}
          title="Ota valokuva suoraan kameraan"
        >
          <div className="shutter-inner">
            <Camera size={26} />
          </div>
        </button>

        {/* Group Selector */}
        <div className="group-selector-dropdown">
          <Folder size={18} style={{ color: 'var(--color-navy-muted)' }} />
          <select
            value={activeGroupId || ''}
            onChange={(e) => onSelectGroup(e.target.value)}
            title="Valitse oma kansio"
          >
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </div>
      </div>
    </aside>
  );
};
