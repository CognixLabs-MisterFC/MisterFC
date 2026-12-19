/**
 * F7 — API pública del módulo de partido en vivo (motor de reloj, §6).
 */

export {
  PERIOD_KINDS,
  asPeriodCount,
  periodOrder,
  periodLabelKey,
  periodClockSeconds,
  clockSecondsAt,
  currentPeriod,
  isClockRunning,
  isAtBreak,
  nextPeriodAfter,
  reconstructedPeriods,
  regularPeriods,
  EXTRA_PERIODS,
  isRegularPeriod,
  isExtraPeriod,
  nextRegularPeriod,
  nextExtraPeriod,
  canFinishMatch,
  buildNextPeriod,
  pauseClockPatch,
  resumeClockPatch,
  endPeriodPatch,
  adjustClockPatch,
  formatClock,
  displayMinute,
} from './clock';
export type { PeriodCount, PeriodKind, ClockPeriod, ClockMutation, NewPeriod } from './clock';

export {
  PLAYER_EVENT_TYPES,
  isPlayerEventType,
  FIELD_EVENT_TYPES,
  isFieldEventType,
  PLAYER_FIELD_EVENT_TYPES,
  isPlayerFieldEventType,
  RIVAL_EVENT_TYPES,
  isRivalEventType,
  playerEventClockFields,
  resolveCardOutcome,
  isExpelled,
  mergeLiveEvents,
  deriveExpelledPlayers,
} from './event';
export type {
  PlayerEventType,
  FieldEventType,
  PlayerFieldEventType,
  RivalEventType,
  PlayerEventClockFields,
  CardOutcome,
} from './event';

export { deriveSquad } from './squad';
export type { FieldSlot, Sub, BenchStatus, BenchEntry, Squad, DeriveSquadParams } from './squad';
export {
  countSubs,
  deriveLiveSquad,
  getLiveSquadInputsFromClient,
  getSubstitutionRegimeFromClient,
} from './live-squad';
export type { LiveSquadInputs } from './live-squad';

// Nota: `clampPct` ya se exporta desde lineups (coach-formations); aquí solo lo
// usamos internamente en tactics, no lo re-exportamos para evitar el choque.
export { moveLivePlayer, assignPlayersToFormation } from './tactics';
export type { LivePosition, LivePositions, FieldPlayerPos } from './tactics';

export {
  ROLLING_REGIME,
  DEFAULT_REGIME,
  limitedRegime,
  canRegisterSubstitution,
  subsRemaining,
} from './regime';
export type { RegimeType, SubstitutionRegime } from './regime';

export {
  computePlayingSeconds,
  countPlayerEvents,
  computePlayerMatchStats,
  flagLowPlaytime,
  leastPlayedIds,
} from './playing-time';
export type {
  MatchEventLite,
  PlayingTimeInput,
  PlayerEventCounts,
  PlayerMatchStats,
} from './playing-time';
export {
  PLAYER_STATS_EVENT_TYPES,
  getPlayerStatsInputsFromClient,
  playerStatsEventsWithQueue,
} from './player-stats-inputs';
export type { PlayerStatsEvent, PlayerStatsInputs } from './player-stats-inputs';

export {
  PENALTY_OUTCOMES,
  isPenaltyOutcome,
  SHOOTOUT_OUTCOMES,
  isShootoutOutcome,
  isMatchGoal,
  isOwnGoal,
  canBeOwnGoal,
  isRivalOwnGoal,
  canBeRivalOwnGoal,
  rivalActorLabel,
  computeScore,
  computeShootout,
} from './score';
export type {
  Side,
  PenaltyOutcome,
  ShootoutOutcome,
  ScoreEvent,
  MatchScore,
  ShootoutTally,
} from './score';

export {
  FOUL_KINDS,
  isFoulKind,
  CORNER_SIDES,
  isCornerSide,
  computeTeamEventTallies,
  foulsByPlayer,
  foulsReceivedByPlayer,
  aggregateMatchTeamStats,
} from './team-events';
export type {
  FoulKind,
  CornerSide,
  TeamEventLite,
  TeamEventTallies,
  MatchTeamStatEvent,
  MatchSidePair,
  MatchTeamStats,
} from './team-events';

export { periodAtClock, clockFieldsForMinute, sortTimeline, findTimelineIssues } from './timeline';
export type {
  MinuteClockFields,
  TimelineOrderable,
  TimelineEventLite,
  TimelineContext,
  TimelineIssueCode,
  TimelineIssue,
} from './timeline';

export { consolidateMatch } from './consolidation';
export type {
  ConsolidationEvent,
  ConsolidatedPlayerStat,
  MatchConsolidation,
  ConsolidationInput,
} from './consolidation';

export { matchPhase, matchHasStarted, phaseShowsMinute } from './phase';
export type { MatchStatus, MatchPhaseKind, MatchPhaseInput, MatchPhaseResult } from './phase';
export * from './week-matches';
export * from './staff-matches';
export * from './detail';
export * from './post-match';
export * from './family-stats';
export * from './closed-matches';

// O2-9a — ESCRITURA del reloj/estado del directo (staff).
export {
  prepareMatchSheetFromClient,
  startMatchFromClient,
  pauseClockFromClient,
  resumeClockFromClient,
  endPeriodFromClient,
  startNextPeriodFromClient,
  adjustClockFromClient,
  finishMatchFromClient,
  reopenMatchFromClient,
  consolidateMatchAndPersistFromClient,
  userCanRecordMatchFromClient,
} from './state-writes';
export type { ClockWriteError, ClockWriteOutcome } from './state-writes';

// O2-9b — COLA DE ESCRITURA OFFLINE de los EVENTOS del directo (staff). La ÚNICA
// escritura offline de la app (excepción acotada al ADR-0020). Puro + primitivo
// de subida idempotente; la persistencia/orquestación viven en apps/native.
export {
  buildMatchEventRow,
  enqueueEvent,
  pendingForDrain,
  countPending,
  countFailed,
  hasUnconfirmed,
  applyDrainResult,
  pruneConfirmed,
  resetFailedToPending,
  overlayRows,
  dropFailedEntry,
  failedEntries,
  upsertMatchEventFromClient,
  EMPTY_QUEUE,
  MAX_DRAIN_ATTEMPTS,
} from './event-queue';
export type {
  QueuedMatchEventRow,
  QuickEntryInput,
  BuildEventContext,
  QueuedEventStatus,
  QueuedEvent,
  EventQueue,
  DrainResult,
  UploadOutcome,
  EventQueueError,
} from './event-queue';

export {
  actorPatchFor,
  addMatchEventFromClient,
  buildTimelineEventRow,
  eventEditAvailability,
  reconsolidateMatchFromClient,
  deleteMatchEventFromClient,
  updateMatchEventActorFromClient,
  updateMatchEventMinuteFromClient,
} from './event-edits';
export type {
  ActorPatch,
  EventEditAvailability,
  EventEditError,
  EventEditOutcome,
  TimelineEventRow,
} from './event-edits';
