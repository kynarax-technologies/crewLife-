import { useRef, useState } from 'react';
import { Camera, RefreshCw, Trash2, Upload } from 'lucide-react';
import { Modal } from './Modal';
import { UserAvatar } from './UserAvatar';
import { authFetch } from '../../lib/firebase';

const MAX_RAW_FILE_BYTES = 8 * 1024 * 1024;
const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];

function cropImageToSquareDataUrl(file: File, targetSize = 256): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = targetSize;
        canvas.height = targetSize;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Unable to process image in this browser.'));
          return;
        }
        const side = Math.min(img.width, img.height);
        const sx = (img.width - side) / 2;
        const sy = (img.height - side) / 2;
        ctx.drawImage(img, sx, sy, side, side, 0, 0, targetSize, targetSize);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

interface AvatarUploadModalProps {
  open: boolean;
  onClose: () => void;
  avatarUrl: string;
  fullName: string;
  email: string;
  hasProviderPhoto: boolean;
  onUpdated: () => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export function AvatarUploadModal({
  open,
  onClose,
  avatarUrl,
  fullName,
  email,
  hasProviderPhoto,
  onUpdated,
  onNotify,
}: AvatarUploadModalProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const displayedUrl = previewUrl ?? avatarUrl;

  const resetAndClose = () => {
    setPreviewUrl(null);
    if (inputRef.current) inputRef.current.value = '';
    onClose();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!ALLOWED_TYPES.includes(file.type.toLowerCase())) {
      onNotify('Please choose a PNG, JPEG, or WebP image.', 'error');
      return;
    }
    if (file.size > MAX_RAW_FILE_BYTES) {
      onNotify('Please select an image smaller than 8 MB.', 'error');
      return;
    }
    try {
      const processed = await cropImageToSquareDataUrl(file, 256);
      setPreviewUrl(processed);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load image.', 'error');
    }
  };

  const handleSave = async () => {
    if (!previewUrl) return;
    setBusy(true);
    try {
      const res = await authFetch('/api/me/avatar', {
        method: 'POST',
        body: JSON.stringify({ dataUrl: previewUrl }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update profile photo.');
      await onUpdated();
      onNotify('Profile photo updated.');
      resetAndClose();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Upload failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (restoreProvider: boolean) => {
    setBusy(true);
    try {
      const res = await authFetch(`/api/me/avatar${restoreProvider ? '?restore=1' : ''}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update profile photo.');
      await onUpdated();
      onNotify(restoreProvider ? 'Restored your email profile photo.' : 'Profile photo removed.');
      resetAndClose();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Action failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={resetAndClose} title="Profile picture" maxWidth="max-w-md">
      <div className="space-y-5">
        <div className="flex flex-col items-center gap-3 py-2">
          <UserAvatar
            avatarUrl={displayedUrl}
            fullName={fullName}
            email={email}
            size="xl"
            showOnlineDot
          />
          <div className="text-center">
            <p className="text-sm font-semibold text-cl-text">{fullName || 'Crew Member'}</p>
            <p className="text-xs text-cl-muted">{email}</p>
          </div>
        </div>

        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={handleFileChange}
          className="hidden"
          aria-label="Choose profile photo file"
        />

        <div className="space-y-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
            className="w-full cl-btn-secondary px-4 py-2.5 text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Upload className="w-4 h-4 text-cl-purple" />
            <span>{previewUrl ? 'Choose a different image' : 'Upload photo from device'}</span>
          </button>

          {hasProviderPhoto && (
            <button
              type="button"
              disabled={busy}
              onClick={() => handleDelete(true)}
              className="w-full cl-btn-secondary px-4 py-2 text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Use email / Google profile photo</span>
            </button>
          )}

          {avatarUrl && !previewUrl && (
            <button
              type="button"
              disabled={busy}
              onClick={() => handleDelete(false)}
              className="w-full px-4 py-2 rounded-xl border border-cl-error/35 text-xs font-medium text-cl-error hover:bg-cl-error/12 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Remove photo</span>
            </button>
          )}
        </div>

        <p className="text-[11px] text-cl-muted text-center">
          PNG, JPEG, or WebP. Photos are automatically cropped to a clean square before saving.
        </p>

        <div className="flex justify-end gap-2.5 pt-2 border-t border-cl-border/60">
          <button
            type="button"
            onClick={resetAndClose}
            className="cl-btn-secondary px-4 py-2 text-xs cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!previewUrl || busy}
            onClick={handleSave}
            className="cl-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5" />
            <span>{busy ? 'Saving…' : 'Save photo'}</span>
          </button>
        </div>
      </div>
    </Modal>
  );
}
