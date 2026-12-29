import React, { useRef, useState } from 'react';
import {
  BANNER_PRESETS,
  getBannerPreset,
  isPresetBanner,
  isSafeImageBannerUrl,
  isUploadedMediaBanner,
  PRESET_PREFIX,
} from '../../utils/banners';
import { MediaPurpose, uploadBannerImageFromFile } from '../../firebase/mediaService';
import { BannerImage } from '../common/BannerImage';
import { Image as ImageIcon, Loader2, Upload, X } from 'lucide-react';

interface BannerPickerProps {
  value: string;
  onChange: (next: string) => void;
  label?: string;
  purpose?: MediaPurpose;
}

export const BannerPicker: React.FC<BannerPickerProps> = ({
  value,
  onChange,
  label = 'Banner Image or Theme',
  purpose = 'general',
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadedInfo, setUploadedInfo] = useState<string | null>(null);

  const safeImg = isSafeImageBannerUrl(value);
  const isGalleryImage = isUploadedMediaBanner(value);
  const preset = getBannerPreset(value);
  const activePresetId = isPresetBanner(value) ? value.slice(PRESET_PREFIX.length) : '';

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset input so choosing the same file again still triggers onChange
    e.target.value = '';
    if (!file) return;

    setUploadError(null);
    setUploadedInfo(null);
    setUploading(true);
    try {
      const res = await uploadBannerImageFromFile(file, purpose);
      onChange(res.uri);
      setUploadedInfo(
        `Gallery image uploaded (${Math.max(1, Math.round(res.sizeBytes / 1024))} KB · ${res.width}×${res.height})`
      );
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Failed to upload image from gallery.'
      );
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-xs font-bold text-slate-900 inline-flex items-center gap-1.5">
          <ImageIcon className="w-3.5 h-3.5 text-slate-500" />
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
                <span>Upload from Gallery</span>
              </>
            )}
          </button>
          {value && (
            <button
              type="button"
              onClick={() => {
                setUploadError(null);
                setUploadedInfo(null);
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

      {/* Live Preview */}
      {value ? (
        <div className="relative h-24 rounded-xl overflow-hidden border border-slate-200 bg-slate-900">
          {safeImg ? (
            <BannerImage
              src={value}
              alt="Banner preview"
              className="w-full h-full object-cover"
            />
          ) : (
            <div className={`w-full h-full ${preset.gradientClass} flex items-center px-4`}>
              <span className={`text-xs font-bold tracking-wide ${preset.accentTextClass}`}>
                {preset.label} Banner
              </span>
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/55 via-transparent to-transparent pointer-events-none" />
          <span className="absolute bottom-2 left-3 text-[10px] font-semibold text-white/95">
            {isGalleryImage ? 'Gallery Image · Live Preview' : 'Live Preview'}
          </span>
        </div>
      ) : (
        <button
          type="button"
          disabled={uploading}
          onClick={() => fileInputRef.current?.click()}
          className="w-full h-16 rounded-xl border border-dashed border-slate-300 hover:border-emerald-500 bg-white flex flex-col items-center justify-center gap-0.5 text-[11px] text-slate-600 transition-colors cursor-pointer"
        >
          <span className="font-semibold text-slate-800">
            Tap to upload banner from your gallery
          </span>
          <span className="text-[10px] text-slate-500">
            JPG, PNG or WebP · Auto-compressed for fast loading
          </span>
        </button>
      )}

      {uploadError && (
        <p className="text-[11px] font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
          {uploadError}
        </p>
      )}
      {uploadedInfo && !uploadError && (
        <p className="text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
          {uploadedInfo}
        </p>
      )}

      <input
        type="url"
        maxLength={500}
        value={isPresetBanner(value) || isGalleryImage ? '' : value}
        onChange={e => {
          setUploadError(null);
          setUploadedInfo(null);
          onChange(e.target.value);
        }}
        placeholder={
          isGalleryImage
            ? 'Using uploaded gallery image (or paste HTTPS URL to replace)'
            : 'Or paste an HTTPS banner image URL (optional)'
        }
        className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-emerald-500"
      />

      <div className="flex flex-wrap gap-1.5">
        {BANNER_PRESETS.map(item => {
          const isSelected = activePresetId === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setUploadError(null);
                setUploadedInfo(null);
                onChange(`${PRESET_PREFIX}${item.id}`);
              }}
              className={`h-7 px-2.5 rounded-lg text-[10px] font-semibold text-white flex items-center gap-1.5 transition-all cursor-pointer ${item.gradientClass} ${
                isSelected ? 'ring-2 ring-emerald-500 ring-offset-1' : 'opacity-85 hover:opacity-100'
              }`}
            >
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
