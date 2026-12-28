import React, { useRef } from 'react';
import { Camera, Image as ImageIcon, Folder } from 'lucide-react';
import type { Asset, PersonalGroup } from '../types.js';

interface CaptureBarProps {
  groups: PersonalGroup[];
  assets: Asset[];
  activeGroupId: string | null;
  onSelectGroup: (groupId: string) => void;
  onFilesSelected: (files: File[]) => void;
  onOpenLiveCamera: () => void;
  /** Uploader rights or higher may pick files. Users and viewers only take camera photos. */
  canUploadFiles: boolean;
  /** A photo from the phone's own camera app, filed in the person's own folder. */
  onNativeCameraFile: (file: File) => void;
}

export const CaptureBar: React.FC<CaptureBarProps> = ({
  groups,
  assets,
  activeGroupId,
  onSelectGroup,
  onFilesSelected,
  onOpenLiveCamera,
  canUploadFiles,
  onNativeCameraFile,
}) => {
  const nativeCameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const latestPhoto = [...assets]
    .filter((asset) => asset.isPersonal && asset.personalGroupId === activeGroupId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];

  const handleNativeCameraChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onNativeCameraFile(e.target.files[0]!);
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
        {/* Gallery picker: everyone signed in (users and viewers into their own folder only) */}
        {canUploadFiles && (
          <button
            type="button"
            className="capture-bar-btn"
            onClick={() => galleryInputRef.current?.click()}
            title="Tuo galleriasta / tiedostoista"
          >
            {latestPhoto?.previewUrl ? (
              <img
                className="capture-gallery-thumbnail"
                src={latestPhoto.previewUrl}
                alt=""
                aria-hidden="true"
              />
            ) : (
              <ImageIcon size={20} />
            )}
            <span className="btn-text">Galleria</span>
          </button>
        )}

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
            aria-label="Valitse oma kansio"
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
