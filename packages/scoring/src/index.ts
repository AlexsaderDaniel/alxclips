export type { ChatEvent, ChatWindow } from "./types";
export { isLaugh } from "./laugh";
export { ChatAggregator } from "./aggregator";
export { scoreWindow, thresholdFor, DEFAULT_SCORING } from "./score";
export type { ScoredWindow, ScoringConfig } from "./score";
export { MomentDetector } from "./detector";
export type { DetectedMoment, DetectorProfile } from "./detector";
export { AudioPeakDetector, thresholdDbFor, DEFAULT_AUDIO } from "./audio";
export type { AudioSegment, AudioConfig } from "./audio";
