import React, { useCallback, useState } from 'react';
import { Alert, FlatList, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { CompositeNavigationProp } from '@react-navigation/native';
import type { RootStackParamList, TabParamList } from '@/types/navigation';
import type { AudioFile } from '@/types/audio';
import { useAudioPicker } from '@/hooks/useAudioPicker';
import { separateAudio } from '@/api/tasks';
import { useJobStore } from '@/store/useJobStore';
import { getErrorMessage } from '@/utils/error';
import { formatBytes, formatDuration } from '@/utils/format';
import ScreenHeader from '@/components/ScreenHeader';
import AppButton from '@/components/AppButton';
import AppCard from '@/components/AppCard';
import EmptyState from '@/components/EmptyState';
import AudioFileListItem from '@/components/AudioFileListItem';
import LoadingOverlay from '@/components/LoadingOverlay';

type FilePickerNavigation = CompositeNavigationProp<
  NativeStackNavigationProp<RootStackParamList, 'FilePicker'>,
  BottomTabNavigationProp<TabParamList>
>;

export default function FilePickerScreen(): React.ReactElement {
  const navigation = useNavigation<FilePickerNavigation>();
  const { isPicking, pickAudioFiles } = useAudioPicker();
  const upsertJob = useJobStore((state) => state.upsertJob);
  const [selected, setSelected] = useState<AudioFile | null>(null);
  const [isUploading, setIsUploading] = useState<boolean>(false);

  const handlePick = useCallback(async (): Promise<void> => {
    const picked = await pickAudioFiles();
    if (picked.length > 0) {
      setSelected(picked[0] ?? null);
    }
  }, [pickAudioFiles]);

  const handleRemove = useCallback((): void => {
    setSelected(null);
  }, []);

  const handleUpload = useCallback(async (): Promise<void> => {
    if (!selected) {
      return;
    }
    setIsUploading(true);
    try {
      const result = await separateAudio(selected.uri, selected.name, selected.mimeType);
      const now = Date.now();
      upsertJob({
        jobId: result.jobId,
        fileName: selected.name,
        sourceUri: selected.uri,
        status: 'separated',
        vocalsUrl: result.vocalsUrl,
        accompanimentUrl: result.accompanimentUrl,
        outputUrl: null,
        error: null,
        ranges: [],
        createdAt: now,
        updatedAt: now,
      });
      setSelected(null);
      navigation.navigate('Tabs', { screen: 'Tasks' });
    } catch (error) {
      Alert.alert('Upload failed', getErrorMessage(error));
    } finally {
      setIsUploading(false);
    }
  }, [navigation, selected, upsertJob]);

  const handleBack = useCallback((): void => {
    navigation.goBack();
  }, [navigation]);

  const renderHeader = (): React.ReactElement => (
    <View>
      <AppCard className="mb-3">
        <Text className="text-sm font-semibold text-text dark:text-dark-text">
          How it works
        </Text>
        <Text className="text-xs text-muted dark:text-dark-muted mt-1 leading-5">
          1. Pick one audio file from your device.{'\n'}
          2. Upload it to the backend for stem separation.{'\n'}
          3. The task appears in the Tasks tab. Open it to mark narration.
        </Text>
      </AppCard>
      <AppButton
        label={selected ? 'Pick a different file' : 'Pick audio file'}
        onPress={() => {
          void handlePick();
        }}
        iconName="folder-open-outline"
        variant="secondary"
        fullWidth
      />
      <View className="mt-4">
        <Text className="text-sm font-semibold uppercase tracking-wide text-muted dark:text-dark-muted">
          Selected file
        </Text>
      </View>
    </View>
  );

  const renderEmpty = (): React.ReactElement => (
    <EmptyState
      iconName="musical-notes-outline"
      title="No file selected"
      description="Pick an audio file to upload and process."
      actionLabel="Pick audio file"
      onActionPress={() => {
        void handlePick();
      }}
    />
  );

  const renderFooter = (): React.ReactElement | null => {
    if (!selected) {
      return null;
    }
    return (
      <View className="pt-4">
        <AppCard className="mb-3">
          <Text className="text-xs text-muted dark:text-dark-muted">File size</Text>
          <Text className="text-sm font-medium text-text dark:text-dark-text mt-0.5">
            {formatBytes(selected.sizeBytes)}
          </Text>
          <Text className="text-xs text-muted dark:text-dark-muted mt-2">Duration</Text>
          <Text className="text-sm font-medium text-text dark:text-dark-text mt-0.5">
            {formatDuration(selected.durationMs)}
          </Text>
        </AppCard>
        <AppButton
          label="Upload & separate"
          onPress={() => {
            void handleUpload();
          }}
          iconName="cloud-upload-outline"
          fullWidth
          size="lg"
        />
      </View>
    );
  };

  return (
    <SafeAreaView className="flex-1 bg-background dark:bg-dark-bg" edges={['top', 'left', 'right']}>
      <ScreenHeader
        title="Select audio"
        subtitle="Upload one file to the backend"
        onBack={handleBack}
      />
      <FlatList<AudioFile>
        data={selected ? [selected] : []}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <AudioFileListItem file={item} onRemove={handleRemove} />}
        ListHeaderComponent={renderHeader}
        ListEmptyComponent={renderEmpty}
        ListFooterComponent={renderFooter}
        contentContainerClassName="px-4 pt-4 pb-8"
      />
      <LoadingOverlay
        visible={isPicking || isUploading}
        message={isUploading ? 'Uploading and separating stems…' : 'Opening picker…'}
      />
    </SafeAreaView>
  );
      }
