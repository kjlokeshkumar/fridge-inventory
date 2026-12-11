import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { type AppTheme, Fonts, HoverShadow, SoftShadow } from '@/constants/Theme';
import { AppIcon, type AppIconName } from '@/components/AppIcon';
import { useMobileCopy } from '@/lib/i18n';
import {
  analyzeImageFile,
  deleteInventoryItem,
  updateInventoryItem,
} from '@/lib/api';

type ScanTarget = 'auto' | 'fridge' | 'pantry';

interface SelectedPhoto {
  uri: string;
  fileName: string;
  mimeType: string;
  base64?: string | null;
}

interface ScannedReviewItem {
  id?: number;
  name: string;
  quantity: number;
  category: string;
  fridgeCategory: string;
  alternatives: string[];
  needsReview: boolean;
  modified: boolean;
}

const TARGET_OPTIONS: ReadonlyArray<{ id: ScanTarget; icon: AppIconName; label: string }> = [
  { id: 'auto', icon: 'kitchen', label: 'Auto' },
  { id: 'fridge', icon: 'fridge', label: 'Fridge' },
  { id: 'pantry', icon: 'pantry', label: 'Pantry' },
];

export default function ScanScreen() {
  const router = useRouter();
  const { copy, theme } = useMobileCopy();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [scanTarget, setScanTarget] = useState<ScanTarget>('auto');
  const [photo, setPhoto] = useState<SelectedPhoto | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [reviewItems, setReviewItems] = useState<ScannedReviewItem[]>([]);
  const [deletedIds, setDeletedIds] = useState<number[]>([]);

  const applySelectedAsset = (asset: ImagePicker.ImagePickerAsset) => {
    setPhoto({
      uri: asset.uri,
      fileName: asset.fileName || `scan-${Date.now()}.jpg`,
      mimeType: asset.mimeType || 'image/jpeg',
      base64: asset.base64,
    });
    setReviewItems([]);
    setDeletedIds([]);
  };

  const handleTakePhoto = async () => {
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          'Camera Permission Needed',
          'Please allow camera access in Settings to take a photo of your fridge or pantry.'
        );
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 0.6,
        base64: true,
      });

      if (!result.canceled && result.assets[0]) {
        applySelectedAsset(result.assets[0]);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to open camera.';
      Alert.alert('Camera Error', msg);
    }
  };

  const handleChooseFromLibrary = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          'Photo Library Permission Needed',
          'Please allow photo library access in Settings to choose an image.'
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.6,
        base64: true,
      });

      if (!result.canceled && result.assets[0]) {
        applySelectedAsset(result.assets[0]);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to open photo library.';
      Alert.alert('Photo Library Error', msg);
    }
  };

  const handleAnalyzePhoto = async () => {
    if (!photo || isAnalyzing) return;

    setIsAnalyzing(true);
    try {
      const res = await analyzeImageFile(
        photo.uri,
        photo.fileName,
        photo.mimeType,
        photo.base64,
        scanTarget
      );
      const rawItems = res.items ?? [];

      if (rawItems.length === 0) {
        Alert.alert(
          'No Items Detected',
          'No edible food items were detected. Please try a clearer photo of your groceries.'
        );
        return;
      }

      const mapped: ScannedReviewItem[] = rawItems.map((item) => {
        const aiCategory = item.category || 'Produce';
        const isAiPantry = aiCategory.toLowerCase() === 'pantry';
        const fridgeCategory = isAiPantry ? 'Produce' : aiCategory;

        let resolvedCategory = aiCategory;
        if (scanTarget === 'pantry') {
          resolvedCategory = 'Pantry';
        } else if (scanTarget === 'fridge' && isAiPantry) {
          resolvedCategory = 'Produce';
        }

        const targetOverrodeCategory = resolvedCategory !== aiCategory;

        return {
          id: item.id,
          name: item.name,
          quantity: item.quantity ?? 1,
          category: resolvedCategory,
          fridgeCategory,
          alternatives: Array.isArray(item.alternatives) ? item.alternatives : [],
          needsReview: Boolean(item.needsReview),
          modified: targetOverrodeCategory,
        };
      });

      setReviewItems(mapped);
      setDeletedIds([]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Image analysis failed. Please try again.';
      Alert.alert('Scan Failed', msg);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSelectAlternative = (index: number, altName: string) => {
    setReviewItems((prev) =>
      prev.map((item, i) =>
        i === index
          ? { ...item, name: altName, needsReview: false, modified: true }
          : item
      )
    );
  };

  const handleToggleStorage = (index: number, target: 'fridge' | 'pantry') => {
    setReviewItems((prev) =>
      prev.map((item, i) => {
        if (i !== index) return item;
        const nextCategory = target === 'pantry' ? 'Pantry' : item.fridgeCategory || 'Produce';
        if (nextCategory === item.category) return item;
        return { ...item, category: nextCategory, modified: true };
      })
    );
  };

  const handleRemoveItem = (index: number) => {
    setReviewItems((prev) => {
      const target = prev[index];
      if (target?.id) {
        const idToDelete = target.id;
        setDeletedIds((ids) => (ids.includes(idToDelete) ? ids : [...ids, idToDelete]));
      }
      return prev.filter((_, i) => i !== index);
    });
  };

  const handleSaveToKitchen = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      await Promise.all([
        ...deletedIds.map((id) => deleteInventoryItem(id)),
        ...reviewItems
          .filter((item) => item.id && item.modified)
          .map((item) =>
            updateInventoryItem({
              id: item.id!,
              name: item.name,
              category: item.category,
              quantity: item.quantity,
            })
          ),
      ]);

      setPhoto(null);
      setReviewItems([]);
      setDeletedIds([]);
      router.push('/(tabs)');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save changes to kitchen.';
      Alert.alert('Save Failed', msg);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.contentContainer}
    >
      <View style={styles.header}>
        <Text style={styles.title}>
          {reviewItems.length > 0 ? 'Verify Scanned Items' : 'Scan Fridge & Pantry'}
        </Text>
        <Text style={styles.subtitle}>
          {reviewItems.length > 0
            ? 'Review detected groceries, adjust storage location, or remove unwanted items.'
            : 'Snap a photo or choose one from your library to stock your kitchen.'}
        </Text>
      </View>

      {reviewItems.length === 0 && (
        <View style={styles.segmentedBar} accessibilityRole="tablist">
          {TARGET_OPTIONS.map((opt) => {
            const active = scanTarget === opt.id;
            return (
              <Pressable
                key={opt.id}
                onPress={() => setScanTarget(opt.id)}
                style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
              >
                <AppIcon name={opt.icon} size={18} />
                <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}

      {reviewItems.length === 0 && (
        <View style={styles.actionRow}>
          <Pressable
            onPress={handleTakePhoto}
            disabled={isAnalyzing}
            style={({ pressed }) => [
              styles.actionBtn,
              styles.primaryActionBtn,
              pressed && styles.pressed,
            ]}
          >
            <AppIcon name="scan" size={22} />
            <Text style={styles.primaryActionText}>{copy.takePhoto}</Text>
          </Pressable>

          <Pressable
            onPress={handleChooseFromLibrary}
            disabled={isAnalyzing}
            style={({ pressed }) => [
              styles.actionBtn,
              styles.secondaryActionBtn,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.secondaryActionText}>🖼️ {copy.chooseLibrary}</Text>
          </Pressable>
        </View>
      )}

      {photo && reviewItems.length === 0 && (
        <View style={styles.previewCard}>
          <Image source={{ uri: photo.uri }} style={styles.previewImage} resizeMode="cover" />
          <View style={styles.previewActions}>
            <Pressable
              onPress={handleAnalyzePhoto}
              disabled={isAnalyzing}
              style={({ pressed }) => [
                styles.analyzeBtn,
                isAnalyzing && styles.disabledBtn,
                pressed && !isAnalyzing && styles.pressed,
              ]}
            >
              {isAnalyzing ? (
                <View style={styles.spinnerRow}>
                  <ActivityIndicator color="#FFFFFF" size="small" />
                  <Text style={styles.analyzeBtnText}>{copy.analyzingPhoto}</Text>
                </View>
              ) : (
                <Text style={styles.analyzeBtnText}>✨ {copy.analyzePhoto}</Text>
              )}
            </Pressable>

            {!isAnalyzing && (
              <Pressable
                onPress={() => setPhoto(null)}
                style={({ pressed }) => [styles.clearBtn, pressed && styles.pressed]}
              >
                <Text style={styles.clearBtnText}>{copy.clearPhoto}</Text>
              </Pressable>
            )}
          </View>
        </View>
      )}

      {reviewItems.length > 0 && (
        <View style={styles.reviewSection}>
          {reviewItems.map((item, idx) => {
            const isPantry = item.category.toLowerCase() === 'pantry';
            return (
              <View
                key={item.id ?? `${item.name}-${idx}`}
                style={[styles.reviewCard, item.needsReview && styles.reviewCardWarn]}
              >
                <View style={styles.reviewTopRow}>
                  <View style={styles.reviewInfo}>
                    <Text style={styles.itemName}>{item.name}</Text>
                    <Text style={styles.itemMeta}>
                      Qty: {item.quantity} • {item.category}
                    </Text>
                  </View>

                  <Pressable
                    onPress={() => handleRemoveItem(idx)}
                    style={({ pressed }) => [styles.removeBtn, pressed && styles.pressed]}
                  >
                    <Text style={styles.removeBtnText}>Remove</Text>
                  </Pressable>
                </View>

                <View style={styles.storageToggleRow}>
                  <Pressable
                    onPress={() => handleToggleStorage(idx, 'fridge')}
                    style={[styles.pillBtn, !isPantry && styles.pillBtnActive]}
                  >
                    <AppIcon name="fridge" size={18} />
                    <Text style={[styles.pillText, !isPantry && styles.pillTextActive]}>
                      Fridge
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => handleToggleStorage(idx, 'pantry')}
                    style={[styles.pillBtn, isPantry && styles.pillBtnActive]}
                  >
                    <AppIcon name="pantry" size={18} />
                    <Text style={[styles.pillText, isPantry && styles.pillTextActive]}>
                      Pantry
                    </Text>
                  </Pressable>
                </View>

                {item.alternatives.length > 0 && (
                  <View style={styles.altSection}>
                    <Text style={styles.altLabel}>Did we get this right? Alternatives:</Text>
                    <View style={styles.altChipsRow}>
                      {item.alternatives.map((alt, altIdx) => {
                        const isSelected = item.name.toLowerCase() === alt.toLowerCase();
                        return (
                          <Pressable
                            key={`${alt}-${altIdx}`}
                            onPress={() => handleSelectAlternative(idx, alt)}
                            style={[styles.altChip, isSelected && styles.altChipActive]}
                          >
                            <Text style={[styles.altChipText, isSelected && styles.altChipTextActive]}>
                              {isSelected ? `✓ ${alt}` : alt}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                )}
              </View>
            );
          })}

          <Pressable
            onPress={handleSaveToKitchen}
            disabled={isSaving}
            style={({ pressed }) => [
              styles.saveBtn,
              isSaving && styles.disabledBtn,
              pressed && !isSaving && styles.pressed,
            ]}
          >
            {isSaving ? (
              <View style={styles.spinnerRow}>
                <ActivityIndicator color="#FFFFFF" size="small" />
                <Text style={styles.saveBtnText}>Saving to Kitchen...</Text>
              </View>
            ) : (
              <Text style={styles.saveBtnText}>
                Save to Kitchen ({reviewItems.length})
              </Text>
            )}
          </Pressable>
        </View>
      )}
    </ScrollView>
  );
}

const createStyles = (Theme: AppTheme) =>
  StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Theme.bgMain,
  },
  contentContainer: {
    padding: 16,
    paddingBottom: 36,
    gap: 16,
  },
  header: {
    gap: 4,
  },
  title: {
    fontSize: 24,
    fontFamily: Fonts.headingBold,
    letterSpacing: 0.3,
    color: Theme.textMain,
  },
  subtitle: {
    fontSize: 16,
    fontFamily: Fonts.regular,
    lineHeight: 22,
    color: Theme.textMuted,
  },
  segmentedBar: {
    flexDirection: 'row',
    backgroundColor: Theme.bgInput,
    borderRadius: 12,
    padding: 4,
    borderWidth: 1,
    borderColor: Theme.border,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    minHeight: 44,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  segmentBtnActive: {
    backgroundColor: Theme.teal,
  },
  segmentText: {
    fontSize: 14,
    fontWeight: '600',
    color: Theme.textMuted,
  },
  segmentTextActive: {
    color: '#FFFFFF',
  },
  actionRow: {
    gap: 12,
  },
  actionBtn: {
    flexDirection: 'row',
    gap: 8,
    minHeight: 54,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderWidth: 1.5,
    ...HoverShadow,
  },
  primaryActionBtn: {
    backgroundColor: Theme.teal,
    borderColor: Theme.teal,
  },
  secondaryActionBtn: {
    backgroundColor: Theme.bgCard,
    borderColor: Theme.border,
  },
  primaryActionText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  secondaryActionText: {
    color: Theme.textMain,
    fontSize: 16,
    fontWeight: '700',
  },
  previewCard: {
    backgroundColor: Theme.bgCard,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Theme.border,
    overflow: 'hidden',
  },
  previewImage: {
    width: '100%',
    height: 240,
    backgroundColor: Theme.bgInput,
  },
  previewActions: {
    padding: 14,
    gap: 10,
  },
  analyzeBtn: {
    minHeight: 48,
    borderRadius: 10,
    backgroundColor: Theme.teal,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    ...HoverShadow,
  },
  analyzeBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  clearBtn: {
    minHeight: 44,
    borderRadius: 10,
    backgroundColor: Theme.bgInput,
    alignItems: 'center',
    justifyContent: 'center',
    ...SoftShadow,
  },
  clearBtnText: {
    color: Theme.textMuted,
    fontSize: 14,
    fontWeight: '600',
  },
  spinnerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  reviewSection: {
    gap: 12,
  },
  reviewCard: {
    backgroundColor: Theme.bgCard,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Theme.border,
    padding: 14,
    gap: 12,
  },
  reviewCardWarn: {
    borderColor: Theme.warning,
    backgroundColor: Theme.warningBg,
  },
  reviewTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  reviewInfo: {
    flex: 1,
    gap: 2,
  },
  itemName: {
    fontSize: 16,
    fontWeight: '700',
    color: Theme.textMain,
  },
  itemMeta: {
    fontSize: 13,
    color: Theme.textMuted,
    fontWeight: '500',
  },
  removeBtn: {
    minHeight: 44,
    minWidth: 72,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: Theme.dangerBg,
    borderWidth: 1,
    borderColor: Theme.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeBtnText: {
    color: Theme.danger,
    fontSize: 13,
    fontWeight: '700',
  },
  storageToggleRow: {
    flexDirection: 'row',
    gap: 8,
  },
  pillBtn: {
    flexDirection: 'row',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: Theme.border,
    backgroundColor: Theme.bgMain,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillBtnActive: {
    backgroundColor: Theme.teal,
    borderColor: Theme.teal,
  },
  pillText: {
    fontSize: 13,
    fontWeight: '700',
    color: Theme.textMain,
  },
  pillTextActive: {
    color: '#FFFFFF',
  },
  altSection: {
    gap: 8,
  },
  altLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: Theme.textMuted,
  },
  altChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  altChip: {
    minHeight: 38,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Theme.border,
    backgroundColor: Theme.tealLight,
    justifyContent: 'center',
  },
  altChipActive: {
    backgroundColor: Theme.teal,
    borderColor: Theme.teal,
  },
  altChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: Theme.teal,
  },
  altChipTextActive: {
    color: '#FFFFFF',
  },
  saveBtn: {
    minHeight: 50,
    borderRadius: 12,
    backgroundColor: Theme.teal,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    ...HoverShadow,
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  disabledBtn: {
    opacity: 0.7,
  },
  pressed: {
    opacity: 0.85,
  },
});
