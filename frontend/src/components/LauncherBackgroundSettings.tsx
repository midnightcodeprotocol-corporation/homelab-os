import { useRef, useState, type ChangeEvent } from 'react';
import { Check, Image, Palette, RotateCcw, Save, Trash2, Upload } from 'lucide-react';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { fetchBackgroundUrl, uploadBackground } from '../services/api';
import {
  BACKGROUND_PRESETS,
  normalizeWallpaperUrl,
  useLauncherPrefs,
  type LauncherAppearance,
} from '../stores/viewMode';
import { saveLauncherPreferences } from '../stores/viewMode';

function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new window.Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const maxDim = 1920;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas not supported'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

interface LauncherBackgroundSettingsProps {
  csrfToken?: string;
}

export function LauncherBackgroundSettings({ csrfToken }: LauncherBackgroundSettingsProps) {
  const {
    wallpaperUrl,
    recentWallpapers,
    showSideWidgets,
    appearance,
    setWallpaperUrl,
    removeRecentWallpaper,
    setShowSideWidgets,
    updateAppearance,
    resetAppearance,
  } = useLauncherPrefs();

  const [draftUrl, setDraftUrl] = useState(wallpaperUrl);
  const [draftAppearance, setDraftAppearance] = useState<LauncherAppearance>(appearance);
  const [draftSideWidgets, setDraftSideWidgets] = useState(showSideWidgets);
  const [previewError, setPreviewError] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const normalizedDraftUrl = normalizeWallpaperUrl(draftUrl);
  const activePreset =
    BACKGROUND_PRESETS.find((p) => p.id === draftAppearance.presetId) ?? BACKGROUND_PRESETS[0];

  function handleUrlInput(val: string) {
    setDraftUrl(val);
    setPreviewError(false);
    setSavedMsg(null);
    const extracted = normalizeWallpaperUrl(val);
    if (extracted) {
      setDraftAppearance((prev) => ({ ...prev, backgroundType: 'image' }));
    }
  }

  async function handleFileUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setSavedMsg(null);
    try {
      if (csrfToken) {
        const asset = await uploadBackground(file, csrfToken);
        setDraftUrl(asset.url_path);
      } else {
        const dataUrl = await compressImageToDataUrl(file);
        setDraftUrl(dataUrl);
      }
      setPreviewError(false);
      setDraftAppearance((prev) => ({ ...prev, backgroundType: 'image' }));
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : 'Failed to process image');
    } finally {
      e.target.value = '';
    }
  }

  async function handleSaveAndApply() {
    const cleanUrl = normalizeWallpaperUrl(draftUrl);
    let persistedUrl = cleanUrl;
    if (csrfToken && /^https?:\/\//i.test(cleanUrl)) {
      try {
        const asset = await fetchBackgroundUrl(cleanUrl, csrfToken);
        persistedUrl = asset.url_path;
      } catch (err: unknown) {
        setUploadError(err instanceof Error ? err.message : 'Failed to fetch background URL');
        return;
      }
    }
    setDraftUrl(persistedUrl);
    if (persistedUrl) {
      setWallpaperUrl(persistedUrl);
    } else if (draftAppearance.backgroundType === 'gradient') {
      setWallpaperUrl('');
    }
    updateAppearance(draftAppearance);
    setShowSideWidgets(draftSideWidgets);
    if (csrfToken) {
      try {
        await saveLauncherPreferences(csrfToken);
      } catch (err: unknown) {
        setUploadError(err instanceof Error ? err.message : 'Failed to save App Hub preferences');
        return;
      }
    }
    setSavedMsg('Background & glass settings saved and applied to App Hub.');
  }

  function handleReset() {
    resetAppearance();
    setDraftUrl('');
    setDraftAppearance({
      backgroundType: 'gradient',
      presetId: 'aurora',
      blurPx: 12,
      overlayOpacity: 35,
      cardOpacity: 46,
      tileOpacity: 8,
    });
    setPreviewError(false);
    setSavedMsg('Reset to default Aurora background.');
  }

  return (
    <Card
      title="App Hub Background & Glass"
      subtitle="Upload an image, pick a gradient, or paste a direct URL — then click Save & Apply"
      action={
        <button
          type="button"
          onClick={handleReset}
          className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface-elevated px-3 py-1.5 text-xs font-medium text-muted hover:text-text cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Reset Default</span>
        </button>
      }
    >
      <div className="space-y-6">
        {savedMsg && (
          <div className="status-banner-ok rounded-xl p-3 text-xs flex items-center gap-2" role="status" aria-live="polite">
            <Check className="h-4 w-4 shrink-0" />
            <span>{savedMsg}</span>
          </div>
        )}

        {/* Live Preview */}
        <div className="relative h-36 w-full rounded-2xl overflow-hidden border border-border">
          {draftAppearance.backgroundType === 'image' && normalizedDraftUrl && !previewError ? (
            <img
              src={normalizedDraftUrl}
              alt="Wallpaper preview"
              onError={() => setPreviewError(true)}
              style={{ filter: `blur(${draftAppearance.blurPx}px)` }}
              className="h-full w-full object-cover scale-105"
            />
          ) : (
            <div className="h-full w-full" style={{ background: activePreset.css }} />
          )}
          <div
            className="absolute inset-0 flex items-center justify-center p-4"
            style={{
              backgroundColor: `rgba(0,0,0,${(draftAppearance.overlayOpacity / 100).toFixed(2)})`,
            }}
          >
            <div
              className="rounded-xl px-5 py-2.5 border border-white/15 text-xs font-medium text-white backdrop-blur-md"
              style={{
                background: `rgba(15, 23, 36, ${(draftAppearance.cardOpacity / 100).toFixed(2)})`,
              }}
            >
              Live Glass Preview · Blur {draftAppearance.blurPx}px · Overlay{' '}
              {draftAppearance.overlayOpacity}%
            </div>
          </div>
        </div>

        {/* Background Mode */}
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => {
              setDraftAppearance((prev) => ({ ...prev, backgroundType: 'gradient' }));
              setSavedMsg(null);
            }}
            className={`flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium cursor-pointer transition-colors ${
              draftAppearance.backgroundType === 'gradient'
                ? 'border-accent bg-accent/15 text-accent'
                : 'border-border bg-surface-elevated text-muted hover:text-text'
            }`}
          >
            <Palette className="h-4 w-4" />
            <span>Gradient Preset</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setDraftAppearance((prev) => ({ ...prev, backgroundType: 'image' }));
              setSavedMsg(null);
            }}
            className={`flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium cursor-pointer transition-colors ${
              draftAppearance.backgroundType === 'image'
                ? 'border-accent bg-accent/15 text-accent'
                : 'border-border bg-surface-elevated text-muted hover:text-text'
            }`}
          >
            <Image className="h-4 w-4" />
            <span>Image / Upload</span>
          </button>
        </div>

        {/* Gradient Presets */}
        {draftAppearance.backgroundType === 'gradient' && (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {BACKGROUND_PRESETS.map((preset) => {
              const active = draftAppearance.presetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setDraftAppearance((prev) => ({
                      ...prev,
                      backgroundType: 'gradient',
                      presetId: preset.id,
                    }));
                    setSavedMsg(null);
                  }}
                  className={`rounded-xl border p-1.5 text-left cursor-pointer transition-all ${
                    active ? 'border-accent ring-2 ring-accent/30' : 'border-border hover:border-accent/50'
                  }`}
                >
                  <div className="h-12 w-full rounded-lg mb-1.5" style={{ background: preset.css }} />
                  <span className="block text-xs font-medium text-center truncate">
                    {preset.label}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Image Upload & URL */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="settings-wallpaper-url" className="text-sm font-medium">
              Wallpaper URL or Upload File
            </label>
            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handleFileUpload(e)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-accent/40 bg-accent/10 px-3 py-1.5 text-xs font-medium text-accent hover:bg-accent/20 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Upload Image</span>
              </button>
              {draftUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setDraftUrl('');
                    setPreviewError(false);
                  }}
                  className="text-xs text-muted hover:text-text cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

            <input
            id="settings-wallpaper-url"
            type="text"
            value={draftUrl}
            onChange={(e) => handleUrlInput(e.target.value)}
            placeholder="https://images.pexels.com/... or Google Images link"
            className="w-full rounded-xl border border-border bg-bg px-3.5 py-2 text-sm"
          />

          {uploadError && <p className="text-xs text-[var(--color-status-error-text)]">{uploadError}</p>}
          {previewError && normalizedDraftUrl && (
            <p className="text-xs text-[var(--color-status-warn-text)]">
              Image failed to load in preview (URL may be a webpage or blocked by CORS/hotlink). Try
              Upload Image or a direct .jpg/.png link.
            </p>
          )}
        </div>

        {/* Recent Images Gallery */}
        {recentWallpapers.length > 0 && (
          <div className="space-y-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted block">
              Recent Wallpapers
            </span>
            <div className="grid grid-cols-4 sm:grid-cols-6 gap-2.5">
              {recentWallpapers.map((url, idx) => {
                const selected = normalizedDraftUrl === url;
                return (
                  <div
                    key={idx}
                    className={`group relative h-14 rounded-xl overflow-hidden border cursor-pointer ${
                      selected ? 'border-accent ring-2 ring-accent/40' : 'border-border'
                    }`}
                  >
                    <img
                      src={url}
                      alt={`Recent ${idx + 1}`}
                      onClick={() => {
                        setDraftUrl(url);
                        setPreviewError(false);
                        setDraftAppearance((prev) => ({ ...prev, backgroundType: 'image' }));
                        setSavedMsg(null);
                      }}
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => removeRecentWallpaper(url)}
                      aria-label="Remove recent wallpaper"
                      className="absolute top-1 right-1 p-1 rounded-md bg-black/70 text-white opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Sliders: Blur & Opacity */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-2 border-t border-border/60">
          <label className="block space-y-2">
            <div className="flex items-center justify-between text-xs font-medium">
              <span>Background Blur</span>
              <span className="font-mono text-accent">{draftAppearance.blurPx}px</span>
            </div>
            <input
              type="range"
              min={0}
              max={24}
              step={1}
              value={draftAppearance.blurPx}
              onChange={(e) =>
                setDraftAppearance((p) => ({ ...p, blurPx: Number(e.target.value) }))
              }
              className="w-full accent-[var(--color-accent)] cursor-pointer"
            />
          </label>

          <label className="block space-y-2">
            <div className="flex items-center justify-between text-xs font-medium">
              <span>Dark Overlay Opacity</span>
              <span className="font-mono text-accent">{draftAppearance.overlayOpacity}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={85}
              step={5}
              value={draftAppearance.overlayOpacity}
              onChange={(e) =>
                setDraftAppearance((p) => ({ ...p, overlayOpacity: Number(e.target.value) }))
              }
              className="w-full accent-[var(--color-accent)] cursor-pointer"
            />
          </label>

          <label className="block space-y-2">
            <div className="flex items-center justify-between text-xs font-medium">
              <span>Widget &amp; Search Opacity</span>
              <span className="font-mono text-accent">{draftAppearance.cardOpacity}%</span>
            </div>
            <input
              type="range"
              min={10}
              max={85}
              step={2}
              value={draftAppearance.cardOpacity}
              onChange={(e) =>
                setDraftAppearance((p) => ({ ...p, cardOpacity: Number(e.target.value) }))
              }
              className="w-full accent-[var(--color-accent)] cursor-pointer"
            />
          </label>

          <label className="block space-y-2">
            <div className="flex items-center justify-between text-xs font-medium">
              <span>Service Tile Opacity</span>
              <span className="font-mono text-accent">{draftAppearance.tileOpacity}%</span>
            </div>
            <input
              type="range"
              min={4}
              max={40}
              step={2}
              value={draftAppearance.tileOpacity}
              onChange={(e) =>
                setDraftAppearance((p) => ({ ...p, tileOpacity: Number(e.target.value) }))
              }
              className="w-full accent-[var(--color-accent)] cursor-pointer"
            />
          </label>
        </div>

        {/* Side Widgets Toggle + Save & Apply */}
        <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-border/60">
          <label className="flex items-center gap-3 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={draftSideWidgets}
              onChange={(e) => setDraftSideWidgets(e.target.checked)}
              className="h-4 w-4 accent-[var(--color-accent)]"
            />
            <span>Show Side Widgets on Wide Screens</span>
          </label>

          <Button type="button" onClick={handleSaveAndApply}>
            <Save className="h-4 w-4" />
            <span>Save &amp; Apply</span>
          </Button>
        </div>
      </div>
    </Card>
  );
}
