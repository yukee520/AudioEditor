import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Dimensions, Pressable, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Svg, { Line, Rect, Text as SvgText } from 'react-native-svg';
import Ionicons from 'react-native-vector-icons/Ionicons';

export interface TimelineSegment {
  id: string;
  startMs: number;
  endMs: number;
  kind: 'narration' | 'breath';
}

export interface TimelineSelectorProps {
  durationMs: number;
  currentMs: number;
  segments: TimelineSegment[];
  onSeek: (ms: number) => void;
  onAddSegment: (startMs: number, endMs: number, kind: 'narration' | 'breath') => void;
  onUpdateSegment: (id: string, patch: Partial<TimelineSegment>) => void;
  onRemoveSegment: (id: string) => void;
}

const TIMELINE_HEIGHT = 90;
const SEGMENT_BAR_HEIGHT = 22;
const SEGMENT_BAR_TOP = 34;
const HANDLE_WIDTH = 14;
const MIN_SEGMENT_MS = 200;

type ZoomLevel = 1 | 2 | 4 | 8 | 16 | 32;
const ZOOM_LEVELS: ZoomLevel[] = [1, 2, 4, 8, 16, 32];

type DragMode = 'none' | 'scrub' | 'handle-start' | 'handle-end' | 'move';

interface DragState {
  mode: DragMode;
  segmentId: string | null;
  startX: number;
  origStartMs: number;
  origEndMs: number;
  viewStartMs: number;
}

export default function TimelineSelector({
  durationMs,
  currentMs,
  segments,
  onSeek,
  onAddSegment,
  onUpdateSegment,
  onRemoveSegment,
}: TimelineSelectorProps): React.ReactElement {
  const [zoom, setZoom] = useState<ZoomLevel>(1);
  const [viewStartMs, setViewStartMs] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [marking, setMarking] = useState<{ startMs: number } | null>(null);
  const [markKind, setMarkKind] = useState<'narration' | 'breath'>('narration');

  const screenWidth = Dimensions.get('window').width - 32; // card padding
  const visibleSpanMs = useMemo(() => {
    if (durationMs <= 0) return 1000;
    return durationMs / zoom;
  }, [durationMs, zoom]);

  const msToX = useCallback(
    (ms: number): number => {
      const rel = ms - viewStartMs;
      return (rel / visibleSpanMs) * screenWidth;
    },
    [screenWidth, viewStartMs, visibleSpanMs],
  );

  const xToMs = useCallback(
    (x: number): number => {
      const rel = (x / screenWidth) * visibleSpanMs;
      return Math.max(0, Math.min(durationMs, viewStartMs + rel));
    },
    [durationMs, screenWidth, viewStartMs, visibleSpanMs],
  );

  const dragRef = useRef<DragState>({
    mode: 'none',
    segmentId: null,
    startX: 0,
    origStartMs: 0,
    origEndMs: 0,
    viewStartMs: 0,
  });

  const panGesture = Gesture.Pan()
    .onBegin((e) => {
      const x = e.x;
      const ms = xToMs(x);
      let mode: DragMode = 'scrub';
      let segId: string | null = null;

      for (const seg of segments) {
        const sx = msToX(seg.startMs);
        const ex = msToX(seg.endMs);
        if (x >= sx - HANDLE_WIDTH && x <= sx + HANDLE_WIDTH) {
          mode = 'handle-start';
          segId = seg.id;
          break;
        }
        if (x >= ex - HANDLE_WIDTH && x <= ex + HANDLE_WIDTH) {
          mode = 'handle-end';
          segId = seg.id;
          break;
        }
        if (x >= sx && x <= ex) {
          mode = 'move';
          segId = seg.id;
          break;
        }
      }

      dragRef.current = {
        mode,
        segmentId: segId,
        startX: x,
        origStartMs: segId ? (segments.find((s) => s.id === segId)?.startMs ?? 0) : ms,
        origEndMs: segId ? (segments.find((s) => s.id === segId)?.endMs ?? 0) : ms,
        viewStartMs,
      };

      if (mode === 'scrub') {
        onSeek(ms);
      } else if (segId) {
        setSelectedId(segId);
      }
    })
    .onUpdate((e) => {
      const st = dragRef.current;
      if (st.mode === 'none') return;
      if (st.mode === 'scrub') {
        onSeek(xToMs(e.x));
        return;
      }
      if (st.mode === 'handle-start' && st.segmentId) {
        const newStart = Math.min(
          xToMs(e.x),
          st.origEndMs - MIN_SEGMENT_MS,
        );
        onUpdateSegment(st.segmentId, { startMs: Math.max(0, newStart) });
      } else if (st.mode === 'handle-end' && st.segmentId) {
        const newEnd = Math.max(xToMs(e.x), st.origStartMs + MIN_SEGMENT_MS);
        onUpdateSegment(st.segmentId, { endMs: Math.min(durationMs, newEnd) });
      } else if (st.mode === 'move' && st.segmentId) {
        const dxMs = xToMs(e.x) - xToMs(st.startX);
        const segLen = st.origEndMs - st.origStartMs;
        let newStart = st.origStartMs + dxMs;
        newStart = Math.max(0, Math.min(durationMs - segLen, newStart));
        onUpdateSegment(st.segmentId, {
          startMs: newStart,
          endMs: newStart + segLen,
        });
      }
    })
    .onEnd(() => {
      dragRef.current.mode = 'none';
    });

  const handleZoomIn = useCallback(() => {
    const idx = ZOOM_LEVELS.indexOf(zoom);
    if (idx < ZOOM_LEVELS.length - 1) {
      const nextZoom = ZOOM_LEVELS[idx + 1];
      const centerMs = viewStartMs + visibleSpanMs / 2;
      const newSpan = durationMs / nextZoom;
      const newStart = Math.max(0, Math.min(durationMs - newSpan, centerMs - newSpan / 2));
      setZoom(nextZoom);
      setViewStartMs(newStart);
    }
  }, [durationMs, viewStartMs, visibleSpanMs, zoom]);

  const handleZoomOut = useCallback(() => {
    const idx = ZOOM_LEVELS.indexOf(zoom);
    if (idx > 0) {
      const prevZoom = ZOOM_LEVELS[idx - 1];
      const centerMs = viewStartMs + visibleSpanMs / 2;
      const newSpan = durationMs / prevZoom;
      const newStart = Math.max(0, Math.min(durationMs - newSpan, centerMs - newSpan / 2));
      setZoom(prevZoom);
      setViewStartMs(newStart);
    }
  }, [durationMs, viewStartMs, visibleSpanMs, zoom]);

  const handleFitAll = useCallback(() => {
    setZoom(1);
    setViewStartMs(0);
  }, []);

  const handlePanLeft = useCallback(() => {
    const step = visibleSpanMs * 0.5;
    setViewStartMs((prev) => Math.max(0, prev - step));
  }, [visibleSpanMs]);

  const handlePanRight = useCallback(() => {
    const step = visibleSpanMs * 0.5;
    setViewStartMs((prev) => Math.min(Math.max(0, durationMs - visibleSpanMs), prev + step));
  }, [durationMs, visibleSpanMs]);

  const handleStartMark = useCallback(() => {
    if (marking === null) {
      setMarking({ startMs: currentMs });
    } else {
      const startMs = Math.min(marking.startMs, currentMs);
      const endMs = Math.max(marking.startMs, currentMs);
      if (endMs - startMs >= MIN_SEGMENT_MS) {
        onAddSegment(startMs, endMs, markKind);
      }
      setMarking(null);
    }
  }, [currentMs, markKind, marking, onAddSegment]);

  const handleDeleteSelected = useCallback(() => {
    if (selectedId) {
      onRemoveSegment(selectedId);
      setSelectedId(null);
    }
  }, [onRemoveSegment, selectedId]);

  const tickIntervalMs = useMemo(() => {
    const seconds = visibleSpanMs / 1000;
    if (seconds <= 10) return 1000;
    if (seconds <= 30) return 2000;
    if (seconds <= 60) return 5000;
    if (seconds <= 180) return 10000;
    return 30000;
  }, [visibleSpanMs]);

  const ticks = useMemo(() => {
    const arr: number[] = [];
    const start = Math.floor(viewStartMs / tickIntervalMs) * tickIntervalMs;
    const end = viewStartMs + visibleSpanMs;
    for (let ms = start; ms <= end; ms += tickIntervalMs) {
      if (ms >= 0 && ms <= durationMs) arr.push(ms);
    }
    return arr;
  }, [durationMs, tickIntervalMs, viewStartMs, visibleSpanMs]);

  const playheadX = msToX(currentMs);
  const showPlayhead = playheadX >= 0 && playheadX <= screenWidth;

  const fmt = (s: number) => `${Math.floor(s / 60)}:${Math.floor(s % 60).toString().padStart(2, '0')}`;

  return (
    <View>
      <View className="mb-2">
        <Text className="text-xs text-muted dark:text-dark-muted mb-1">
          Timeline (tap to seek, drag handles to adjust segments)
        </Text>
        <GestureDetector gesture={panGesture}>
          <View
            style={{ width: screenWidth, height: TIMELINE_HEIGHT }}
            className="bg-background dark:bg-dark-bg rounded-xl border border-border dark:border-dark-border overflow-hidden"
          >
            <Svg width={screenWidth} height={TIMELINE_HEIGHT}>
              {/* background grid lines */}
              {ticks.map((ms) => {
                const x = msToX(ms);
                if (x < -1 || x > screenWidth + 1) return null;
                return (
                  <React.Fragment key={ms}>
                    <Line
                      x1={x} y1={0} x2={x} y2={TIMELINE_HEIGHT}
                      stroke="#E2E8F0" strokeWidth={1}
                      strokeDasharray="2,3"
                    />
                  </React.Fragment>
                );
              })}

              {/* segments */}
              {segments.map((seg) => {
                const sx = msToX(seg.startMs);
                const ex = msToX(seg.endMs);
                const w = Math.max(4, ex - sx);
                if (ex < 0 || sx > screenWidth) return null;
                const isSelected = seg.id === selectedId;
                const fill = seg.kind === 'narration' ? '#EF4444' : '#F59E0B';
                return (
                  <React.Fragment key={seg.id}>
                    <Rect
                      x={sx}
                      y={SEGMENT_BAR_TOP}
                      width={w}
                      height={SEGMENT_BAR_HEIGHT}
                      rx={4}
                      fill={fill}
                      opacity={isSelected ? 0.85 : 0.55}
                    />
                    {/* start handle */}
                    <Rect
                      x={sx - HANDLE_WIDTH / 2}
                      y={SEGMENT_BAR_TOP - 4}
                      width={HANDLE_WIDTH}
                      height={SEGMENT_BAR_HEIGHT + 8}
                      rx={3}
                      fill={fill}
                    />
                    {/* end handle */}
                    <Rect
                      x={ex - HANDLE_WIDTH / 2}
                      y={SEGMENT_BAR_TOP - 4}
                      width={HANDLE_WIDTH}
                      height={SEGMENT_BAR_HEIGHT + 8}
                      rx={3}
                      fill={fill}
                    />
                    {w > 40 ? (
                      <SvgText
                        x={sx + w / 2}
                        y={SEGMENT_BAR_TOP + SEGMENT_BAR_HEIGHT / 2 + 4}
                        fontSize={10}
                        fill="#FFFFFF"
                        fontWeight="bold"
                        textAnchor="middle"
                      >
                        {seg.kind === 'narration' ? 'N' : 'B'}
                      </SvgText>
                    ) : null}
                  </React.Fragment>
                );
              })}

              {/* tick labels */}
              {ticks.map((ms) => {
                const x = msToX(ms);
                if (x < 0 || x > screenWidth - 30) return null;
                return (
                  <SvgText
                    key={`label-${ms}`}
                    x={x + 2}
                    y={TIMELINE_HEIGHT - 4}
                    fontSize={9}
                    fill="#64748B"
                  >
                    {fmt(ms / 1000)}
                  </SvgText>
                );
              })}

              {/* playhead */}
              {showPlayhead ? (
                <Line
                  x1={playheadX} y1={0} x2={playheadX} y2={TIMELINE_HEIGHT}
                  stroke="#2563EB" strokeWidth={2}
                />
              ) : null}
            </Svg>
          </View>
        </GestureDetector>
      </View>

      {/* Controls */}
      <View className="flex-row items-center justify-between mb-2">
        <View className="flex-row items-center gap-2">
          <Pressable
            onPress={handlePanLeft}
            className="px-3 py-1.5 rounded-lg bg-muted/10 dark:bg-dark-border active:opacity-60"
          >
            <Ionicons name="chevron-back" size={16} color="#64748B" />
          </Pressable>
          <Pressable
            onPress={handlePanRight}
            className="px-3 py-1.5 rounded-lg bg-muted/10 dark:bg-dark-border active:opacity-60"
          >
            <Ionicons name="chevron-forward" size={16} color="#64748B" />
          </Pressable>
          <Pressable
            onPress={handleFitAll}
            className="px-3 py-1.5 rounded-lg bg-muted/10 dark:bg-dark-border active:opacity-60"
          >
            <Text className="text-xs text-muted dark:text-dark-muted">Fit</Text>
          </Pressable>
        </View>

        <View className="flex-row items-center gap-2">
          <Pressable
            onPress={handleZoomOut}
            disabled={zoom === ZOOM_LEVELS[0]}
            className={[
              'px-3 py-1.5 rounded-lg bg-muted/10 dark:bg-dark-border active:opacity-60',
              zoom === ZOOM_LEVELS[0] ? 'opacity-40' : '',
            ].join(' ')}
          >
            <Ionicons name="remove" size={16} color="#64748B" />
          </Pressable>
          <Text className="text-xs text-muted dark:text-dark-muted w-10 text-center">
            {zoom}x
          </Text>
          <Pressable
            onPress={handleZoomIn}
            disabled={zoom === ZOOM_LEVELS[ZOOM_LEVELS.length - 1]}
            className={[
              'px-3 py-1.5 rounded-lg bg-muted/10 dark:bg-dark-border active:opacity-60',
              zoom === ZOOM_LEVELS[ZOOM_LEVELS.length - 1] ? 'opacity-40' : '',
            ].join(' ')}
          >
            <Ionicons name="add" size={16} color="#64748B" />
          </Pressable>
        </View>
      </View>

      {/* Mark controls */}
      <View className="flex-row items-center justify-between mb-2">
        <View className="flex-row gap-2">
          <Pressable
            onPress={() => setMarkKind('narration')}
            className={[
              'px-3 py-1.5 rounded-lg border',
              markKind === 'narration'
                ? 'bg-danger/20 border-danger'
                : 'bg-card dark:bg-dark-card border-border dark:border-dark-border',
            ].join(' ')}
          >
            <Text className={markKind === 'narration' ? 'text-xs font-semibold text-danger' : 'text-xs text-muted dark:text-dark-muted'}>
              Narration
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setMarkKind('breath')}
            className={[
              'px-3 py-1.5 rounded-lg border',
              markKind === 'breath'
                ? 'bg-warning/20 border-warning'
                : 'bg-card dark:bg-dark-card border-border dark:border-dark-border',
            ].join(' ')}
          >
            <Text className={markKind === 'breath' ? 'text-xs font-semibold text-warning' : 'text-xs text-muted dark:text-dark-muted'}>
              Breath
            </Text>
          </Pressable>
        </View>

        <View className="flex-row gap-2">
          <Pressable
            onPress={handleStartMark}
            className={[
              'px-3 py-1.5 rounded-lg border flex-row items-center',
              marking !== null
                ? 'bg-danger/20 border-danger'
                : 'bg-card dark:bg-dark-card border-border dark:border-dark-border',
            ].join(' ')}
          >
            <Ionicons
              name={marking !== null ? 'stop-circle-outline' : 'flag-outline'}
              size={14}
              color={marking !== null ? '#EF4444' : '#64748B'}
            />
            <Text className={marking !== null ? 'text-xs font-semibold text-danger ml-1' : 'text-xs text-muted dark:text-dark-muted ml-1'}>
              {marking !== null ? 'Set End' : 'Set Start'}
            </Text>
          </Pressable>
          {selectedId ? (
            <Pressable
              onPress={handleDeleteSelected}
              className="px-3 py-1.5 rounded-lg bg-danger/20 border border-danger active:opacity-60"
            >
              <Ionicons name="trash-outline" size={14} color="#EF4444" />
            </Pressable>
          ) : null}
        </View>
      </View>

      {marking !== null ? (
        <View className="bg-danger/10 dark:bg-danger/20 rounded-lg px-3 py-2 mb-2">
          <Text className="text-xs text-danger dark:text-danger text-center">
            Marking {markKind} from {fmt(marking.startMs / 1000)}. Tap Set End at the end point.
          </Text>
        </View>
      ) : null}
    </View>
  );
}
