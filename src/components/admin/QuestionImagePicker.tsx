import React, { useRef, useState } from 'react';
import { isSafeImageBannerUrl, isUploadedMediaBanner } from '../../utils/banners';
import { uploadBannerImageFromFile } from '../../firebase/mediaService';
import { BannerImage } from '../common/BannerImage';
import { Image as ImageIcon, Loader2, Upload, X } from 'lucide-react';

interface QuestionImagePickerProps {
  value: string;
  onChange: (next: string) => void;
  label?: string;
  compact?: boolean;
}

/** Compact image picker for Question diagrams (supports Gallery Upload & HTTPS URL) */
export const QuestionImagePicker: React.FC<QuestionImagePickerProps> = ({
  value,
  onChange,
  label = 'Question Image / Diagram (Optional)',
  compact = false,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const safeImg = isSafeImageBannerUrl(value);
  const isGalleryImg = isUploadedMediaBanner(value);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError(null);
    setInfo(null);
    setUploading(true);
    try {
      const res = await uploadBannerImageFromFile(file, 'question');
      onChange(res.uri);
      setInfo(`Uploaded (${Math.max(1, Math.round(res.sizeBytes / 1024))} KB · ${res.width}×${res.height})`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload question image.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className={`${compact ? 'p-2.5' : 'p-3.5'} rounded-xl bg-slate-50 border border-slate-200/80 space-y-2`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-xs font-bold text-slate-900 inline-flex items-center gap-1.5">
          <ImageIcon className="w-3.5 h-3.5 text-emerald-600" />
          {label}
        </label>
        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="h-7 px-2.5 rounded-lg bg-slate-900 hover:bg-emerald-600 disabled:opacity-60 text-white text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            {uploading ? (
              <>
                <Loader2 className="w-3 h-3 animate-spin" />
                <span>Uploading...</span>
              </>
            ) : (
              <>
                <Upload className="w-3 h-3" />
                <span>Upload Image</span>
              </>
            )}
          </button>
          {value && (
            <button
              type="button"
              onClick={() => {
                setError(null);
                setInfo(null);
                onChange('');
              }}
              className="text-[11px] font-medium text-slate-500 hover:text-rose-600 inline-flex items-center gap-0.5 cursor-pointer"
            >
              <X className="w-3 h-3" />
              Clear
            </button>
          )}
        </div>
      </div>

      {value && safeImg && (
        <div className="rounded-lg overflow-hidden border border-slate-200 bg-white p-2 flex items-center justify-center">
          <BannerImage
            src={value}
            alt="Question diagram preview"
            className={`${compact ? 'max-h-28' : 'max-h-40'} w-auto object-contain rounded`}
          />
        </div>
      )}

      <input
        type="url"
        maxLength={500}
        value={isGalleryImg ? '' : value}
        onChange={e => {
          setError(null);
          setInfo(null);
          onChange(e.target.value);
        }}
        placeholder={
          isGalleryImg
            ? 'Using uploaded gallery image (or paste HTTPS image URL to replace)'
            : 'Or paste HTTPS diagram/image URL (optional)'
        }
        className="w-full h-8 px-3 bg-white border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-emerald-500"
      />

      {error && (
        <p className="text-[11px] font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1">
          {error}
        </p>
      )}
      {info && !error && (
        <p className="text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1">
          {info}
        </p>
      )}
    </div>
  );
};
