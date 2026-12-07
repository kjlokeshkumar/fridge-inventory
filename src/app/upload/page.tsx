"use client";

import { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { Capacitor } from '@capacitor/core';
import './upload.css';
import { UI_TRANSLATIONS } from '@/lib/translations';
import { getIngredientImage } from '@/lib/produce-styles';

interface ScannedReviewItem {
  id?: number;
  name: string;
  sourashtraName?: string;
  quantity?: number;
  category?: string;
  imageUrl?: string;
  needsReview?: boolean;
  confidence?: string;
  alternatives?: string[];
  customTypedName?: string;
}

export default function UploadPage() {
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progressMsg, setProgressMsg] = useState<string>('');
  const [language, setLanguage] = useState('English');
  const [isNativePlatform, setIsNativePlatform] = useState(false);
  const [reviewItems, setReviewItems] = useState<ScannedReviewItem[]>([]);
  const [deletedItemIds, setDeletedItemIds] = useState<number[]>([]);
  const [isSavingReview, setIsSavingReview] = useState(false);
  const [scanTarget, setScanTarget] = useState<'auto' | 'fridge' | 'pantry'>('auto');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  useEffect(() => {
    const stored = localStorage.getItem('appLanguage') || 'English';
    setLanguage(stored);
    setIsNativePlatform(Capacitor.isNativePlatform());
  }, []);

  const handleTakePhoto = async () => {
    try {
      const photo = await Camera.getPhoto({
        quality: 90,
        resultType: CameraResultType.Uri,
        source: CameraSource.Camera,
      });

      if (!photo.webPath) {
        throw new Error('The camera did not return a photo.');
      }

      const response = await fetch(photo.webPath);
      if (!response.ok) {
        throw new Error('Could not read the captured photo.');
      }

      const blob = await response.blob();
      const file = new File(
        [blob],
        `fridge-photo-${Date.now()}.${photo.format}`,
        { type: blob.type || `image/${photo.format}` }
      );
      setFiles((current) => [...current, file]);
      setPreviews((current) => [...current, URL.createObjectURL(file)]);
      setError(null);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Camera access failed.';
      if (!/cancel/i.test(message)) {
        setError(`Could not take a photo: ${message}`);
      }
    }
  };

  const compressImage = async (file: File, maxWidth = 800): Promise<File> => {
    
    // First, Check if we need to convert HEIC to JPEG.
    let fileToCompress = file;
    if (file.type === 'image/heic' || file.name.toLowerCase().endsWith('.heic')) {
       try {
         // Dynamically import heic2any ONLY on the client to avoid SSR "window is not defined" crashes
         const heic2anyModule = (await import('heic2any')).default;
         const conversionResult = await heic2anyModule({ blob: file, toType: "image/jpeg", quality: 0.8 });
         const jpegBlob = Array.isArray(conversionResult) ? conversionResult[0] : conversionResult;
         
         // Create a new file object for the Canvas
         fileToCompress = new File([jpegBlob], file.name.replace(/\.[^/.]+$/, ".jpg"), {
            type: 'image/jpeg',
            lastModified: Date.now(),
         });
       } catch (err) {
         console.error(`HEIC conversion failed for ${file.name}. Falling back to raw file.`, err);
         return file; 
       }
    }

    return new Promise((resolve, reject) => {
      const image = new Image();
      image.src = URL.createObjectURL(fileToCompress);
      image.onload = () => {
        const canvas = document.createElement('canvas');
        let width = image.width;
        let height = image.height;
        
        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }
        
        canvas.width = width;
        canvas.height = height;
        
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error("Could not get canvas context"));
          return;
        }
        
        // Fill white background for transparent images turning to JPEG
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(image, 0, 0, width, height);
        
        // Compress to JPEG with 0.7 quality
        canvas.toBlob((blob) => {
          if (!blob) {
            reject(new Error("Canvas to Blob failed"));
            return;
          }
          const compressedFile = new File([blob], file.name.replace(/\.[^/.]+$/, ".jpg"), {
            type: 'image/jpeg',
            lastModified: Date.now(),
          });
          resolve(compressedFile);
        }, 'image/jpeg', 0.5);
      };
      
      // If the image fails to load into the canvas (e.g. unsupported metadata 
      // or CORS taint), we log the error and just return the originally processed file.
      // This prevents the entire upload batch from failing.
      image.onerror = (err) => {
        console.warn(`Failed to compress image ${fileToCompress.name}, using original file instead:`, err);
        resolve(fileToCompress);
      };
    });
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files || []);
    if (selectedFiles.length > 0) {
      setFiles(selectedFiles);
      setPreviews(selectedFiles.map(f => URL.createObjectURL(f)));
      setError(null);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const droppedFiles = Array.from(e.dataTransfer.files || []).filter(f => f.type.startsWith('image/') || f.name.toLowerCase().match(/\.(jpg|jpeg|png|webp|heic)$/));
    if (droppedFiles.length > 0) {
      setFiles(droppedFiles);
      setPreviews(droppedFiles.map(f => URL.createObjectURL(f)));
      setError(null);
    } else {
      setError('Please upload valid image files.');
    }
  };

  const handleUpload = async () => {
    if (files.length === 0) return;

    setIsAnalyzing(true);
    setError(null);
    setProgressMsg(t.compressing);

    try {
      // 1. Compress all files
      const compressedFiles = await Promise.all(files.map(f => compressImage(f)));
      
      // 2. Chunk files to stay under 2MB limit to safely pass Vercel's proxy
      const MAX_CHUNK_SIZE = 2 * 1024 * 1024; // 2MB
      const chunks: File[][] = [];
      let currentChunk: File[] = [];
      let currentChunkSize = 0;

      for (const file of compressedFiles) {
        if (currentChunkSize + file.size > MAX_CHUNK_SIZE && currentChunk.length > 0) {
          chunks.push(currentChunk);
          currentChunk = [];
          currentChunkSize = 0;
        }
        currentChunk.push(file);
        currentChunkSize += file.size;
      }
      if (currentChunk.length > 0) {
        chunks.push(currentChunk);
      }

      // 3. Upload chunks sequentially to avoid rate limits
      const allScannedItems: ScannedReviewItem[] = [];
      for (let i = 0; i < chunks.length; i++) {
        setProgressMsg(`${t.analyzingBatch} ${i + 1} ${t.of} ${chunks.length}...`);
        
        // Convert chunk files to base64 Data URLs so we bypass Next.js buggy FormData parser entirely
        const base64Images = await Promise.all(chunks[i].map(file => {
          return new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result as string);
            reader.onerror = reject;
            reader.readAsDataURL(file);
          });
        }));

        const response = await fetch('/api/analyze-image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ images: base64Images }),
        });

        if (!response.ok) {
          const errText = await response.text();
          console.error("Vercel API raw response:", errText);
          let errData: Record<string, string> = {};
          try { errData = JSON.parse(errText); } catch {}
          if (response.status === 422 || errData.error === 'no_food_detected') {
            throw new Error(t.noFoodDetected || errData.message || 'No edible food items or groceries detected.');
          }
          throw new Error(errData.error || errData.message || `API rejected batch ${i + 1} with status ${response.status}. See console for raw response.`);
        }

        const batchResult = await response.json();
        if (Array.isArray(batchResult.items)) {
          allScannedItems.push(...batchResult.items);
        }
        if (Array.isArray(batchResult.suggestions) && batchResult.suggestions.length > 0) {
          try {
            const existing = JSON.parse(localStorage.getItem('pendingFridgeSuggestions') || '[]');
            const existingNames = new Set(existing.map((s: { name: string }) => s.name.toLowerCase()));
            const toAdd = batchResult.suggestions.filter((s: { name: string }) => !existingNames.has(s.name.toLowerCase()));
            localStorage.setItem('pendingFridgeSuggestions', JSON.stringify([...existing, ...toAdd]));
          } catch {
            localStorage.setItem('pendingFridgeSuggestions', JSON.stringify(batchResult.suggestions));
          }
        }
      }
      
      if (allScannedItems.length > 0) {
        setReviewItems(
          allScannedItems.map((item) => ({
            ...item,
            category:
              scanTarget === 'pantry'
                ? 'Pantry'
                : scanTarget === 'fridge' && (item.category || '').toLowerCase() === 'pantry'
                  ? 'Produce'
                  : item.category || 'Produce',
            imageUrl: item.imageUrl || getIngredientImage(item.name || ''),
            customTypedName: ''
          }))
        );
      } else {
        setProgressMsg(t.completeRedirecting);
        await new Promise((r) => setTimeout(r, 800));
        router.push('/');
      }
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : 'Failed to analyze images. Please try again.');
    } finally {
      setIsAnalyzing(false);
      setProgressMsg('');
    }
  };

  const handleSelectAlternative = (index: number, newName: string) => {
    setReviewItems((prev) =>
      prev.map((item, i) => {
        if (i !== index) return item;
        return {
          ...item,
          name: newName,
          imageUrl: getIngredientImage(newName),
          needsReview: false
        };
      })
    );
  };

  const handleApplyCustomName = (index: number) => {
    setReviewItems((prev) =>
      prev.map((item, i) => {
        if (i !== index) return item;
        const custom = (item.customTypedName || '').trim();
        if (!custom) return item;
        return {
          ...item,
          name: custom,
          imageUrl: getIngredientImage(custom),
          needsReview: false,
          customTypedName: ''
        };
      })
    );
  };

  const handleRemoveReviewItem = (index: number) => {
    setReviewItems((prev) => {
      const target = prev[index];
      if (target?.id) {
        setDeletedItemIds((del) => [...del, target.id!]);
      }
      return prev.filter((_, i) => i !== index);
    });
  };

  const handleConfirmReview = async () => {
    setIsSavingReview(true);
    try {
      for (const delId of deletedItemIds) {
        await fetch('/api/inventory', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: delId })
        }).catch(() => {});
      }

      for (const item of reviewItems) {
        if (item.id) {
          await fetch('/api/inventory', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              id: item.id,
              name: item.name,
              category: item.category,
              imageUrl: getIngredientImage(item.name)
            })
          }).catch(() => {});
        }
      }
      router.push('/');
    } catch {
      router.push('/');
    } finally {
      setIsSavingReview(false);
    }
  };

  const t = UI_TRANSLATIONS[language] || UI_TRANSLATIONS.English;

  return (
    <div className="upload-container">
      <header className="dashboard-header">
        <h1 className="page-title">
          {reviewItems.length > 0
            ? (t.verifyScannedTitle || '✨ Verify Scanned Ingredients')
            : (language === 'Tamil' ? 'ஃபிரிட்ஜ் & மளிகை ஸ்கேன்' : 'Scan Fridge & Pantry')}
        </h1>
        <p className="page-subtitle">
          {reviewItems.length > 0
            ? (t.verifyScannedSub || 'Review the items identified by AI and choose Fridge or Pantry storage:')
            : (language === 'Tamil' ? 'காய்கறிகள், மளிகைப் பொருட்கள் அல்லது ரசீதுகளைப் புகைப்படம் எடுக்கவும்' : 'Snap a photo of your fridge, pantry shelf, or grocery receipt to stock your kitchen.')}
        </p>
        {reviewItems.length === 0 && (
          <div style={{ display: 'inline-flex', gap: '6px', marginTop: '10px', background: '#f6eadb', padding: '4px', borderRadius: '10px', border: '1px solid rgba(45,110,119,0.2)' }}>
            {([
              { id: 'auto', label: language === 'Tamil' ? '✨ தானியங்கி' : '✨ Auto' },
              { id: 'fridge', label: language === 'Tamil' ? '🧊 ஃபிரிட்ஜ்' : '🧊 Fridge' },
              { id: 'pantry', label: language === 'Tamil' ? '🧂 மளிகை' : '🧂 Pantry' },
            ] as const).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setScanTarget(opt.id)}
                style={{
                  padding: '6px 12px',
                  borderRadius: '7px',
                  border: 'none',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  background: scanTarget === opt.id ? '#245961' : 'transparent',
                  color: scanTarget === opt.id ? '#ffffff' : '#5c4d42',
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </header>

      <div className="upload-content">
        {reviewItems.length > 0 ? (
          <div className="scanned-review-panel">
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {reviewItems.map((item, idx) => (
                <div key={item.id || idx} className={`scanned-review-card ${item.needsReview ? 'needs-review' : ''}`}>
                  <div className="scanned-review-header">
                    <img
                      src={item.imageUrl || getIngredientImage(item.name)}
                      alt={item.name}
                      className="scanned-review-thumb"
                    />
                    <div className="scanned-review-info">
                      <h3 className="scanned-review-name">{item.name}</h3>
                      <p className="scanned-review-sub">
                        Category: {item.category || 'Produce'} {item.quantity ? `• Qty: ${item.quantity}` : ''}
                      </p>
                      <div style={{ display: 'inline-flex', gap: '4px', marginTop: '6px' }}>
                        <button
                          type="button"
                          onClick={() =>
                            setReviewItems((prev) =>
                              prev.map((it, i) =>
                                i === idx ? { ...it, category: (it.category || '').toLowerCase() === 'pantry' ? 'Produce' : (it.category || 'Produce') } : it
                              )
                            )
                          }
                          style={{
                            padding: '3px 8px',
                            borderRadius: '6px',
                            border: '1px solid rgba(45,110,119,0.3)',
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            background: (item.category || '').toLowerCase() !== 'pantry' ? '#245961' : '#ffffff',
                            color: (item.category || '').toLowerCase() !== 'pantry' ? '#ffffff' : '#1f1a17',
                          }}
                        >
                          🧊 Fridge
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setReviewItems((prev) =>
                              prev.map((it, i) => (i === idx ? { ...it, category: 'Pantry' } : it))
                            )
                          }
                          style={{
                            padding: '3px 8px',
                            borderRadius: '6px',
                            border: '1px solid rgba(45,110,119,0.3)',
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            background: (item.category || '').toLowerCase() === 'pantry' ? '#245961' : '#ffffff',
                            color: (item.category || '').toLowerCase() === 'pantry' ? '#ffffff' : '#1f1a17',
                          }}
                        >
                          🧂 Pantry
                        </button>
                      </div>
                      {item.needsReview && (
                        <span className="scanned-review-badge">
                          🔍 Verify Food Identity
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      className="scanned-remove-btn"
                      onClick={() => handleRemoveReviewItem(idx)}
                    >
                      🗑️ {t.removeScannedItem || 'Remove'}
                    </button>
                  </div>

                  {item.alternatives && item.alternatives.length > 0 && (
                    <div className="scanned-alternatives-box">
                      <p className="scanned-alternatives-title">
                        {t.didWeGetThisRight || 'Is this correct? Or pick alternative:'}
                      </p>
                      <div className="scanned-alternatives-chips">
                        {item.alternatives.map((alt, aIdx) => {
                          const isActive = item.name.toLowerCase() === alt.toLowerCase();
                          return (
                            <button
                              key={aIdx}
                              type="button"
                              className={`scanned-alt-chip ${isActive ? 'active' : ''}`}
                              onClick={() => handleSelectAlternative(idx, alt)}
                            >
                              {isActive ? '✓ ' : ''}{alt}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="scanned-custom-input-row">
                    <input
                      type="text"
                      className="scanned-custom-input"
                      placeholder={t.typeCustomFood || 'Or type food name...'}
                      value={item.customTypedName || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setReviewItems((prev) =>
                          prev.map((it, i) => (i === idx ? { ...it, customTypedName: val } : it))
                        );
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleApplyCustomName(idx);
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="btn-secondary btn-sm"
                      onClick={() => handleApplyCustomName(idx)}
                      disabled={!item.customTypedName?.trim()}
                    >
                      {t.changeNameBtn || 'Apply'}
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="scanned-review-confirm-bar">
              <button
                type="button"
                className="btn-primary"
                style={{ width: '100%', minHeight: '48px', fontSize: '1rem', fontWeight: 700 }}
                onClick={handleConfirmReview}
                disabled={isSavingReview}
              >
                {isSavingReview ? (
                  <span>Saving to Inventory...</span>
                ) : (
                  <span>{t.confirmAndSave || '✅ Confirm & Save to Inventory'} ({reviewItems.length})</span>
                )}
              </button>
            </div>
          </div>
        ) : previews.length === 0 ? (
          <div 
            className="drop-zone glass-pane"
            onClick={() => fileInputRef.current?.click()}
            onDragOver={handleDragOver}
            onDrop={handleDrop}
          >
            <div className="drop-zone-icon">📷</div>
            <h3>{t.clickOrDrag}</h3>
            <p>{t.supports}</p>
            <input 
              type="file" 
              accept="image/*"
              multiple
              className="hidden-input" 
              ref={fileInputRef}
              onChange={handleFileSelect}
            />
            {isNativePlatform && (
              <button
                type="button"
                className="btn-secondary"
                style={{ marginTop: '16px' }}
                onClick={(event) => {
                  event.stopPropagation();
                  void handleTakePhoto();
                }}
              >
                📷 {t.takePhoto}
              </button>
            )}
          </div>
        ) : (
          <div className="preview-container glass-pane">
            <div className="preview-grid">
              {previews.map((preview, index) => (
                <div key={index} className="preview-item-card">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img 
                    src={preview} 
                    alt={`Upload preview ${index + 1}`} 
                    className="preview-image" 
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                      e.currentTarget.parentElement?.querySelector('.fallback-icon')?.classList.remove('hidden');
                    }}
                  />
                  <div className="fallback-icon hidden" style={{ width: '96px', height: '96px', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.06)', borderRadius: '8px', border: '1px dashed rgba(45,110,119,0.3)', fontSize: '2rem' }}>
                    📄
                  </div>
                  <span className="preview-filename">
                    {files[index]?.name}
                  </span>
                </div>
              ))}
            </div>

            <div className="preview-action-row">
              <button 
                type="button"
                className="btn-secondary" 
                onClick={() => fileInputRef.current?.click()}
                disabled={isAnalyzing}
              >
                ➕ Add More
              </button>
              {isNativePlatform && (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => void handleTakePhoto()}
                  disabled={isAnalyzing}
                >
                  📷 {t.takePhoto}
                </button>
              )}
              <button 
                type="button"
                className="btn-danger" 
                onClick={() => {
                  setFiles([]);
                  setPreviews([]);
                }}
                disabled={isAnalyzing}
              >
                🗑️ {t.retakeAll}
              </button>
            </div>

            <input 
              type="file" 
              accept="image/*"
              multiple
              className="hidden-input" 
              ref={fileInputRef}
              onChange={(e) => {
                const newFiles = Array.from(e.target.files || []);
                if (newFiles.length > 0) {
                  setFiles(prev => [...prev, ...newFiles]);
                  setPreviews(prev => [...prev, ...newFiles.map(f => URL.createObjectURL(f))]);
                }
              }}
            />
          </div>
        )}

        {error && <div className="error-message">{error}</div>}

        {previews.length > 0 && (
          <div className="upload-submit-container">
            {isAnalyzing ? (
              <div className="analyzing-progress-banner" role="status" aria-live="polite">
                <span className="spinner" aria-hidden="true" />
                <div className="analyzing-progress-text">
                  <strong>{t.analyzingBatch}...</strong>
                  {progressMsg ? (
                    <p>{progressMsg}</p>
                  ) : (
                    <p>Identifying ingredients, categories, and freshness with AI…</p>
                  )}
                </div>
              </div>
            ) : (
              <button 
                type="button"
                className="btn-primary scan-analyze-btn" 
                onClick={handleUpload}
                disabled={files.length === 0}
              >
                ✨ {t.analyzeWithAi} ({previews.length})
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
