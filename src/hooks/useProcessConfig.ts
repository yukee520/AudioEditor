import { useCallback, useMemo, useState } from 'react';
import type { BreathAttenuation, ProcessConfig, ProcessMode } from '@/types/process';

export interface ProcessConfigValidation {
  isValid: boolean;
  errors: string[];
}

export interface UseProcessConfigResult {
  config: ProcessConfig;
  validation: ProcessConfigValidation;
  setMode: (mode: ProcessMode) => void;
  setTargetLufs: (value: number) => void;
  setTruePeakDb: (value: number) => void;
  setLoudnessRange: (value: number) => void;
  setRemoveVocals: (value: boolean) => void;
  setSuppressBreath: (value: boolean) => void;
  setBreathAttenuation: (value: BreathAttenuation) => void;
  setOutputBitrateKbps: (value: number) => void;
  setSampleRateHz: (value: number) => void;
  setHighQualitySeparation: (value: boolean) => void;
  reset: () => void;
}

function modeDefaults(base: ProcessConfig, mode: ProcessMode): ProcessConfig {
  switch (mode) {
    case 'normalize_only':
      return { ...base, mode, removeVocals: false, suppressBreath: false };
    case 'instrumental':
      return { ...base, mode, removeVocals: true, suppressBreath: false };
    case 'full_pipeline':
      return { ...base, mode, removeVocals: true, suppressBreath: true };
    default:
      return base;
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function useProcessConfig(initial: ProcessConfig): UseProcessConfigResult {
  const [config, setConfig] = useState<ProcessConfig>(initial);

  const validation = useMemo<ProcessConfigValidation>(() => {
    const errors: string[] = [];
    if (config.targetLufs < -30 || config.targetLufs > -5) {
      errors.push('Target loudness must be between -30 and -5 LUFS.');
    }
    if (config.truePeakDb < -6 || config.truePeakDb > 0) {
      errors.push('True peak must be between -6 and 0 dBTP.');
    }
    if (config.loudnessRange < 1 || config.loudnessRange > 20) {
      errors.push('Loudness range must be between 1 and 20 LU.');
    }
    if (config.outputBitrateKbps < 128 || config.outputBitrateKbps > 320) {
      errors.push('Bitrate must be between 128 and 320 kbps.');
    }
    if (config.sampleRateHz !== 44100 && config.sampleRateHz !== 48000) {
      errors.push('Sample rate must be 44.1 kHz or 48 kHz.');
    }
    return { isValid: errors.length === 0, errors };
  }, [config]);

  const setMode = useCallback((mode: ProcessMode): void => {
    setConfig((current) => modeDefaults(current, mode));
  }, []);

  const setTargetLufs = useCallback((value: number): void => {
    setConfig((current) => ({ ...current, targetLufs: clamp(value, -30, -5) }));
  }, []);

  const setTruePeakDb = useCallback((value: number): void => {
    setConfig((current) => ({ ...current, truePeakDb: clamp(value, -6, 0) }));
  }, []);

  const setLoudnessRange = useCallback((value: number): void => {
    setConfig((current) => ({ ...current, loudnessRange: clamp(value, 1, 20) }));
  }, []);

  const setRemoveVocals = useCallback((value: boolean): void => {
    setConfig((current) => ({ ...current, removeVocals: value }));
  }, []);

  const setSuppressBreath = useCallback((value: boolean): void => {
    setConfig((current) => ({ ...current, suppressBreath: value }));
  }, []);

  const setBreathAttenuation = useCallback((value: BreathAttenuation): void => {
    setConfig((current) => ({ ...current, breathAttenuation: value }));
  }, []);

  const setOutputBitrateKbps = useCallback((value: number): void => {
    setConfig((current) => ({ ...current, outputBitrateKbps: clamp(value, 128, 320) }));
  }, []);

  const setSampleRateHz = useCallback((value: number): void => {
    setConfig((current) => ({ ...current, sampleRateHz: value === 44100 ? 44100 : 48000 }));
  }, []);

  const setHighQualitySeparation = useCallback((value: boolean): void => {
    setConfig((current) => ({ ...current, highQualitySeparation: value }));
  }, []);

  const reset = useCallback((): void => {
    setConfig(initial);
  }, [initial]);

  return {
    config,
    validation,
    setMode,
    setTargetLufs,
    setTruePeakDb,
    setLoudnessRange,
    setRemoveVocals,
    setSuppressBreath,
    setBreathAttenuation,
    setOutputBitrateKbps,
    setSampleRateHz,
    setHighQualitySeparation,
    reset,
  };
}