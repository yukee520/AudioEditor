import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { RemoteJobStatus, AutoSpeechRange, JobMode, TranscriptSegment } from '@/api/jobs';
import type { TimeRange } from '@/types/narration';

export interface LocalJob {
  jobId: string;
  mergedId: string | null;
  fileName: string;
  sourceUri: string;
  mode: JobMode;
  status: RemoteJobStatus;
  vocalsUrl: string | null;
  accompanimentUrl: string | null;
  fullMixUrl: string | null;
  outputUrl: string | null;
  autoSpeechRanges: AutoSpeechRange[];
  transcript: TranscriptSegment[];
  error: string | null;
  ranges: TimeRange[];
  createdAt: number;
  updatedAt: number;
}

interface JobState {
  jobs: LocalJob[];
  upsertJob: (job: LocalJob) => void;
  updateJob: (jobId: string, patch: Partial<LocalJob>) => void;
  removeJob: (jobId: string) => void;
  clearJobs: () => void;
  getJob: (jobId: string) => LocalJob | undefined;
}

export const useJobStore = create<JobState>()(
  persist(
    (set, get) => ({
      jobs: [],
      upsertJob: (job) => set((s) => {
        const idx = s.jobs.findIndex((j) => j.jobId === job.jobId);
        if (idx === -1) return { jobs: [job, ...s.jobs] };
        const next = [...s.jobs];
        next[idx] = { ...next[idx], ...job, updatedAt: Date.now() };
        return { jobs: next };
      }),
      updateJob: (jobId, patch) => set((s) => ({
        jobs: s.jobs.map((j) => (j.jobId === jobId ? { ...j, ...patch, updatedAt: Date.now() } : j)),
      })),
      removeJob: (jobId) => set((s) => ({ jobs: s.jobs.filter((j) => j.jobId !== jobId) })),
      clearJobs: () => set({ jobs: [] }),
      getJob: (jobId) => get().jobs.find((j) => j.jobId === jobId),
    }),
    {
      name: 'job-store',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ jobs: s.jobs }),
    },
  ),
);
