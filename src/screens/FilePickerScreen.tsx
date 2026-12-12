import React, { useCallback, useState } from 'react';
import { Alert, FlatList, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '@/types/navigation';
import type { AudioFile } from '@/types/audio';
import { useAudioPicker } from '@/hooks/useAudioPicker';
import { separateAudio } from '@/api/tasks';
import { getErrorMessage } from '@/utils/error';
import ScreenHeader from '@/components/ScreenHeader';
import AppButton from '@/components/AppButton';
import AudioFileListItem from '@/components/AudioFileListItem';
import EmptyState from '@/components/EmptyState';
import LoadingOverlay from '@/components/LoadingOverlay';

type Nav = NativeStackNavigationProp<RootStackParamList, 'FilePicker'>;

export default function FilePickerScreen(): React.ReactElement {
  const navigation = useNavigation<Nav>();
  const { isPicking, pickAudioFiles } = useAudioPicker();
  const [selected, setSelected] = useState<AudioFile | null>(null);
  const [uploading, setUploading] = useState<boolean>(false);

  const handlePick = useCallback(async (): Promise<void> => {
    const picked = await pickAudioFiles();
    if (picked.length > 0) {
      setSelected(picked[0]);
    }
  }, [pickAudioFiles]);

  const handleUpload = useCallback(async (): Promise<void> => {
    if (!selected) return;
    setUploading(true);
    try {
      const result = await separateAudio(selected.uri, selected.name, selected.mimeType);
      navigation.navigate('NarrationMarker', {
        audioFile: selected,
        existingMarker: null,
        jobId: result.jobId,
        vocalsUrl: result.vocalsUrl,
        accompanimentUrl: result.accompanimentUrl,
      });
    } catch (error) {
      Alert.alert('Upload failed', getErrorMessage(error));
    } finally {
      setUploading(false);
    }
  }, [navigation, selected]);

  return (
    <SafeAreaView className="flex-1 bg-background dark:bg-dark-bg" edges={['top', 'left', 'right']}>
      <ScreenHeader title="Select audio" subtitle="Upload one file to the backend" onBack={() => navigation.goBack()} />
      <FlatList<AudioFile>
        data={selected ? [selected] : []}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <AudioFileListItem file={item} onRemove={() => setSelected(null)} />}
        ListHeaderComponent={
          <View className="py-3">
            <AppButton label="Pick audio file" onPress={() => { void handlePick(); }} iconName="folder-open-outline" fullWidth />
          </View>
        }
        ListEmptyComponent={
          <EmptyState
            iconName="musical-notes-outline"
            title="No file selected"
            description="Pick an audio file to upload and process."
            actionLabel="Pick audio file"
            onActionPress={() => { void handlePick(); }}
          />
        }
        ListFooterComponent={
          selected ? (
            <View className="pt-4">
              <AppButton label="Upload & separate" onPress={() => { void handleUpload(); }} iconName="cloud-upload-outline" fullWidth size="lg" />
            </View>
          ) : null
        }
        contentContainerClassName="px-4 pb-8"
      />
      <LoadingOverlay visible={isPicking || uploading} message={uploading ? 'Uploading and separating…' : 'Opening picker…'} />
    </SafeAreaView>
  );
      }
