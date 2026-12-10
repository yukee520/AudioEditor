import React, { useCallback, useMemo } from 'react';
import { FlatList, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '@/types/navigation';
import type { AudioFile } from '@/types/audio';
import { useAudioPicker } from '@/hooks/useAudioPicker';
import { useFileSelection } from '@/hooks/useFileSelection';
import { formatBytes } from '@/utils/format';
import ScreenHeader from '@/components/ScreenHeader';
import AppButton from '@/components/AppButton';
import AudioFileListItem from '@/components/AudioFileListItem';
import EmptyState from '@/components/EmptyState';
import LoadingOverlay from '@/components/LoadingOverlay';

type FilePickerNavigation = NativeStackNavigationProp<RootStackParamList, 'FilePicker'>;

export default function FilePickerScreen(): React.ReactElement {
  const navigation = useNavigation<FilePickerNavigation>();
  const { isPicking, pickAudioFiles } = useAudioPicker();
  const { files, count, totalSizeBytes, addFiles, removeFile, clear } = useFileSelection();

  const handlePick = useCallback(async (): Promise<void> => {
    const picked = await pickAudioFiles();
    if (picked.length > 0) {
      addFiles(picked);
    }
  }, [addFiles, pickAudioFiles]);

  const handleContinue = useCallback((): void => {
    if (count === 0) {
      return;
    }
    navigation.navigate('ProcessConfig');
  }, [count, navigation]);

  const handleBack = useCallback((): void => {
    navigation.goBack();
  }, [navigation]);

  const summary = useMemo<string>(
    () => `${count} file${count === 1 ? '' : 's'} · ${formatBytes(totalSizeBytes)}`,
    [count, totalSizeBytes],
  );

  const renderFooter = (): React.ReactElement => (
    <View className="pt-4">
      <AppButton
        label={count > 0 ? `Continue with ${count} file${count === 1 ? '' : 's'}` : 'Continue'}
        onPress={handleContinue}
        iconName="arrow-forward"
        fullWidth
        size="lg"
        disabled={count === 0}
      />
    </View>
  );

  const renderEmpty = (): React.ReactElement => (
    <EmptyState
      iconName="folder-open-outline"
      title="No files selected"
      description="Pick audio files from your device to start a new processing batch."
      actionLabel="Pick audio files"
      onActionPress={() => {
        void handlePick();
      }}
    />
  );

  return (
    <SafeAreaView className="flex-1 bg-background dark:bg-dark-bg" edges={['top', 'left', 'right']}>
      <ScreenHeader
        title="Select audio files"
        subtitle={count > 0 ? summary : 'Choose one or more audio files'}
        onBack={handleBack}
        rightIconName={count > 0 ? 'trash-outline' : undefined}
        onRightPress={count > 0 ? clear : undefined}
        rightLabel={undefined}
      />
      <FlatList<AudioFile>
        data={files}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <AudioFileListItem file={item} onRemove={removeFile} />}
        ListHeaderComponent={
          files.length > 0 ? (
            <View className="flex-row items-center justify-between py-3">
              <Text className="text-sm text-muted dark:text-dark-muted">{summary}</Text>
              <AppButton
                label="Add more"
                onPress={() => {
                  void handlePick();
                }}
                iconName="add"
                variant="ghost"
                size="sm"
              />
            </View>
          ) : null
        }
        ListEmptyComponent={renderEmpty}
        ListFooterComponent={files.length > 0 ? renderFooter : null}
        contentContainerClassName="px-4 pb-8"
      />
      <LoadingOverlay visible={isPicking} message="Opening your media library…" />
    </SafeAreaView>
  );
}