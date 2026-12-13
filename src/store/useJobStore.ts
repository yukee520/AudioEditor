import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { RemoteJobStatus, AutoSpeechRange } from '@/api/jobs';
import type { TimeRange } from '@/types/narration';

export interface LocalJob {
  jobId: string;
  fileName: string;
  sourceUri: string;
  status: RemoteJobStatus;
  vocalsUrl: string | null;
  accompanimentUrl: string | null;
  outputUrl: string | null;
  autoSpeechRanges: AutoSpeechRange[];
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
      upsertJob: (job: LocalJob): void => {
        set((state) => {
          const index = state.jobs.findIndex((j) => j.jobId === job.jobId);
          if (index === -1) {
            return { jobs: [job, ...state.jobs] };
          }
          const next = [...state.jobs];
          next[index] = { ...next[index], ...job, updatedAt: Date.now() };
          return { jobs: next };
        });
      },
      updateJob: (jobId: string, patch: Partial<LocalJob>): void => {
        set((state) => ({
          jobs: state.jobs.map((job) =>
            job.jobId === jobId ? { ...job, ...patch, updatedAt: Date.now() } : job,
          ),
        }));
      },
      removeJob: (jobId: string): void => {
        set((state) => ({ jobs: state.jobs.filter((job) => job.jobId !== jobId) }));
      },
      clearJobs: (): void => {
        set({ jobs: [] });
      },
      getJob: (jobId: string): LocalJob | undefined => {
        return get().jobs.find((job) => job.jobId === jobId);
      },
    }),
    {
      name: 'job-store',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ jobs: state.jobs }),
    },
  ),
);
