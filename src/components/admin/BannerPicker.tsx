import React from 'react';
import {
  BANNER_PRESETS,
  getBannerPreset,
  isPresetBanner,
  isSafeImageBannerUrl,
  PRESET_PREFIX,
} from '../../utils/banners';
import { Image as ImageIcon, X } from 'lucide-react';

interface BannerPickerProps {
  value: string;
  onChange: (next: string) => void;
  label?: string;
}

export const BannerPicker: React.FC<BannerPickerProps> = ({
  value,
  onChange,
  label = 'Banner Image or Theme',
}) => {
  const safeImg = isSafeImageBannerUrl(value);
  const preset = getBannerPreset(value);
  const activePresetId = isPresetBanner(value) ? value.slice(PRESET_PREFIX.length) : '';

  return (
    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-bold text-slate-900 inline-flex items-center gap-1.5">
          <ImageIcon className="w-3.5 h-3.5 text-slate-500" />
          {label}
        </label>
        {value && (
          <button
            type="button"
            onClick={() => onChange('')}
            className="text-[11px] font-medium text-slate-500 hover:text-rose-600 inline-flex items-center gap-0.5 cursor-pointer"
          >
            <X className="w-3 h-3" />
            Clear
          </button>
        )}
      </div>

      {/* Live Preview */}
      {value ? (
        <div className="relative h-20 rounded-xl overflow-hidden border border-slate-200 bg-slate-900">
          {safeImg ? (
            <img
              src={value}
              alt="Banner preview"
              className="w-full h-full object-cover"
              onError={e => {
                (e.currentTarget as HTMLImageElement).style.display = 'none';
              }}
            />
          ) : (
            <div className={`w-full h-full ${preset.gradientClass} flex items-center px-4`}>
              <span className={`text-xs font-bold tracking-wide ${preset.accentTextClass}`}>
                {preset.label} Banner
              </span>
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/50 via-transparent to-transparent pointer-events-none" />
          <span className="absolute bottom-2 left-3 text-[10px] font-semibold text-white/90">
            Live Preview
          </span>
        </div>
      ) : (
        <div className="h-14 rounded-xl border border-dashed border-slate-300 bg-white flex items-center justify-center text-[11px] text-slate-500">
          Paste an HTTPS banner image URL or choose a preset theme below
        </div>
      )}

      <input
        type="url"
        maxLength={500}
        value={isPresetBanner(value) ? '' : value}
        onChange={e => onChange(e.target.value)}
        placeholder="https://example.com/batch-banner.jpg (optional)"
        className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-emerald-500"
      />

      <div className="flex flex-wrap gap-1.5">
        {BANNER_PRESETS.map(item => {
          const isSelected = activePresetId === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChange(`${PRESET_PREFIX}${item.id}`)}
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
