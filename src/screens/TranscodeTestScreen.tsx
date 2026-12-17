import React, { useCallback, useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '@/types/navigation';
import { Media } from 'react-native-transcoder';
import { AudioContext } from 'react-native-audio-api';
import RNFS from 'react-native-fs';
import { useAudioPicker } from '@/hooks/useAudioPicker';
import ScreenHeader from '@/components/ScreenHeader';
import AppButton from '@/components/AppButton';
import AppCard from '@/components/AppCard';

type Nav = NativeStackNavigationProp<RootStackParamList>;

export default function TranscodeTestScreen(): React.ReactElement {
  const navigation = useNavigation<Nav>();
  const { isPicking, pickAudioFiles } = useAudioPicker();
  const [log, setLog] = useState<string[]>([]);

  const append = useCallback((line: string) => {
    setLog((prev) => [...prev, line]);
  }, []);

  const testAudioApi = useCallback(() => {
    try {
      const ctx = new AudioContext();
      append(`AudioAPI OK: sampleRate=${ctx.sampleRate}, state=${ctx.state}`);
      ctx.close();
    } catch (e) {
      append(`AudioAPI FAILED: ${String(e)}`);
    }
  }, [append]);

  const testTranscoder = useCallback(async () => {
    const picked = await pickAudioFiles();
    if (picked.length === 0) return;
    const inputUri = picked[0]!.uri.replace('file://', '');

    try {
      append('Opening source…');
      const source = await Media.openFileSource({ uri: inputUri });

      const outputUri = `${RNFS.DocumentDirectoryPath}/transcode_test_${Date.now()}.m4a`;
      const destination = await Media.openFileDestination({
        uri: outputUri,
        overwrite: 'replace-atomically',
      });

      append('Creating job…');
      const job = await Media.createTranscodeJob(source, destination, {
        audio: {
          mode: 'encode',
          codec: 'aac',
          container: 'm4a',
          quality: { mode: 'bitrate', bitsPerSecond: 128000, bitRateMode: 'vbr' },
        },
      });

      append('Running…');
      const report = await job.run();
      append(`didCommitOutput=${report.didCommitOutput}`);
      append(`outputUri=${report.outputUri ?? 'null'}`);
      append(`outputByteSize=${report.outputByteSize}`);

      job.close();
      destination.close();
      source.close();
    } catch (e) {
      append(`Transcoder FAILED: ${String(e)}`);
    }
  }, [append, pickAudioFiles]);

  return (
    <SafeAreaView className="flex-1 bg-background dark:bg-dark-bg" edges={['top', 'left', 'right']}>
      <ScreenHeader title="Transcode Test" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerClassName="px-4 pt-4 pb-8">
        <AppCard className="mb-3">
          <AppButton label="Test AudioAPI" onPress={testAudioApi} fullWidth />
        </AppCard>
        <AppCard className="mb-3">
          <AppButton label="Pick & Test Transcoder" onPress={() => void testTranscoder()} fullWidth />
        </AppCard>
        <AppCard>
          {log.map((line, i) => (
            <Text key={i} className="text-xs text-text dark:text-dark-text mb-1">
              {line}
            </Text>
          ))}
        </AppCard>
      </ScrollView>
    </SafeAreaView>
  );
}
