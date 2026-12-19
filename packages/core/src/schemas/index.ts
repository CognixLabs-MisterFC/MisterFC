/**
 * Zod schemas compartidos.
 */

export {
  signinSchema,
  signupSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  acceptInvitationWithProfileSchema,
  sendInvitationSchema,
} from './auth';
export type {
  SigninInput,
  SignupInput,
  ForgotPasswordInput,
  ResetPasswordInput,
  AcceptInvitationWithProfileInput,
  SendInvitationInput,
} from './auth';

export {
  PHONE_MAX_LENGTH,
  isValidPhone,
  normalizePhone,
  phoneDigits,
  phoneOptionalField,
  phoneRequiredField,
} from './phone';

export {
  updateProfileSchema,
  avatarUploadSchema,
  AVATAR_MIME_TYPES,
  AVATAR_MAX_BYTES,
} from './profile';
export type { UpdateProfileInput, AvatarUploadInput } from './profile';

export {
  categorySchema,
  categoryTemplateSchema,
  teamSchema,
  teamCreateSchema,
  TEAM_FORMATS,
  CATEGORY_KINDS,
  CATEGORY_KIND_ORDER,
  CATEGORY_KIND_ORDER_NULL,
  categoryKindOrdinal,
  currentSeason,
  assertCategoryDeletable,
  resolveCategoryUpdate,
  customOverlapsStandardKind,
  activeSeasonLabel,
  nextSeasonLabel,
  seasonEndDate,
  teamsInActiveSeason,
} from './club-structure';
export type {
  CategoryInput,
  CategoryTemplateInput,
  TeamInput,
  TeamCreateInput,
  CategoryKind,
  CategoryDeleteVerdict,
  SeasonStatus,
} from './club-structure';

export {
  createPlayerSchema,
  updatePlayerSchema,
  playerPhotoUploadSchema,
  assignPlayerToTeamSchema,
  invitePlayerTutorSchema,
  inviteSpectatorSchema,
  PLAYER_POSITIONS,
  PLAYER_FEET,
  PLAYER_ACCOUNT_RELATIONS,
  PLAYER_TUTOR_RELATIONS,
  INVITE_EMAIL_RE,
  PLAYER_PHOTO_MIME_TYPES,
  PLAYER_PHOTO_MAX_BYTES,
} from './player';
export type {
  CreatePlayerInput,
  UpdatePlayerInput,
  PlayerPhotoUploadInput,
  AssignPlayerToTeamInput,
  InvitePlayerTutorInput,
  PlayerPosition,
  PlayerFoot,
  PlayerAccountRelation,
  PlayerTutorRelation,
} from './player';

export { TEAM_STAFF_ROLES } from './staff';
export type { TeamStaffRole } from './staff';

export {
  PLAYER_IMPORT_COLUMNS,
  playerImportRowSchema,
  playerImportPayloadSchema,
  MAX_IMPORT_ROWS,
  normalizeDate,
  validateRow,
  detectDuplicates,
  dedupKey,
  summarize,
  mapHeaders,
  parseTabular,
  buildTeamNameIndex,
  resolveTeamName,
  applyTeamResolution,
} from '../import';

export {
  recurrenceRuleSchema,
  eventInputSchema,
  tournamentInputSchema,
  tournamentMatchInputSchema,
  updateEventModes,
  deleteEventModes,
  EVENT_TARGET_KINDS,
  APP_EVENT_TYPES,
  parseSingleTeamEventInput,
} from './event';
export type {
  RecurrenceRuleInput,
  EventInput,
  TournamentInput,
  TournamentMatchInput,
  UpdateEventMode,
  DeleteEventMode,
  AppEventType,
  SingleTeamEventInput,
  SingleTeamEventParse,
} from './event';

export {
  ATTENDANCE_CODES,
  ATTENDANCE_QUICK_CYCLE,
  ATTENDANCE_PRIMARY_CHIPS,
  ATTENDANCE_SECONDARY_CHIPS,
  ATTENDANCE_CODES_PRESENT,
  ATTENDANCE_CODES_JUSTIFIED,
  ATTENDANCE_CODES_UNJUSTIFIED,
  ATTENDANCE_CODES_PARTIAL,
  markAttendanceSchema,
  markAttendanceBulkSchema,
  nextQuickCycle,
  bucketOf,
  isPrimaryChip,
  otherChipLabel,
} from './attendance';
export type {
  AttendanceCode,
  MarkAttendanceInput,
  MarkAttendanceBulkInput,
  AttendanceBucket,
} from './attendance';
export type {
  PlayerImportColumn,
  PlayerImportRow,
  PlayerImportPayload,
  RowStatus,
  ValidatedRow,
  ExistingPlayer,
  ImportTeamRef,
  TeamResolution,
  ParsedTabular,
  ParseTabularError,
} from '../import';

export {
  startConversationSchema,
  sendMessageSchema,
  announcementInputSchema,
  announcementUpdateSchema,
  auditReasonSchema,
  MESSAGE_RATE_LIMIT,
} from './messaging';
export type {
  StartConversationInput,
  SendMessageInput,
  AnnouncementInput,
  AnnouncementUpdateInput,
} from './messaging';

export {
  TRANSPORT_MODES,
  CALLUP_RESPONSE_STATUSES,
  CALLUP_DECISION_KINDS,
  publishCallupSchema,
  upsertCallupResponseSchema,
  upsertCallupDecisionSchema,
} from './callup';
export type {
  TransportMode,
  CallupResponseStatus,
  CallupDecisionKind,
  PublishCallupInput,
  UpsertCallupResponseInput,
  UpsertCallupDecisionInput,
} from './callup';

export {
  createLineupSchema,
  createLineupFromClientSchema,
  setLineupFormationSchema,
  renameLineupSchema,
  setLineupOfficialSchema,
  setLineupVisibilitySchema,
  setTacticalNotesSchema,
  createPlannedSubSchema,
  deletePlannedSubSchema,
  deleteLineupPositionSchema,
  upsertLineupPositionSchema,
} from './lineup';
export type {
  CreateLineupInput,
  CreateLineupFromClientInput,
  SetLineupFormationInput,
  RenameLineupInput,
  SetLineupOfficialInput,
  SetLineupVisibilityInput,
  SetTacticalNotesInput,
  CreatePlannedSubInput,
  DeletePlannedSubInput,
  DeleteLineupPositionInput,
  UpsertLineupPositionInput,
} from './lineup';

export {
  COACH_FORMATION_FORMATS,
  coachFormationPositionSchema,
  createCoachFormationSchema,
  updateCoachFormationSchema,
  deleteCoachFormationSchema,
} from './coach-formation';
export type {
  CreateCoachFormationInput,
  UpdateCoachFormationInput,
  DeleteCoachFormationInput,
} from './coach-formation';

export {
  matchEventRefSchema,
  startNextPeriodSchema,
  adjustClockSchema,
} from './match-clock';
export type {
  MatchEventRefInput,
  StartNextPeriodInput,
  AdjustClockInput,
} from './match-clock';

export {
  registerPlayerEventSchema,
  registerFieldEventSchema,
  registerPlayerFieldEventSchema,
  registerSubstitutionSchema,
  setAbsenceSchema,
  registerRivalEventSchema,
  registerFoulSchema,
  registerCornerSchema,
  registerPenaltySchema,
  registerRivalPenaltySchema,
  registerShootoutKickSchema,
  movePlayerSchema,
  changeFormationSchema,
  deleteMatchEventSchema,
  updateEventMinuteSchema,
  updateEventActorSchema,
  addTimelineEventSchema,
  TIMELINE_ADD_TYPES,
  upsertRivalHighlightSchema,
  deleteRivalHighlightSchema,
  setMatchNotesSchema,
} from './match-event';

export {
  createPlayerNoteSchema,
  updatePlayerNoteSchema,
  deletePlayerNoteSchema,
} from './player-notes';
export type {
  CreatePlayerNoteInput,
  UpdatePlayerNoteInput,
  DeletePlayerNoteInput,
} from './player-notes';

export {
  RATING_MIN,
  RATING_MAX,
  EVALUATION_COMMENT_MAX,
  upsertEvaluationSchema,
  deleteEvaluationSchema,
  setPostMatchDoneSchema,
  upsertTeamEvaluationSchema,
  deleteTeamEvaluationSchema,
  upsertPrivateNoteSchema,
  deletePrivateNoteSchema,
  setEvaluationsVisibilitySchema,
} from './evaluation';
export type {
  UpsertEvaluationInput,
  DeleteEvaluationInput,
  SetPostMatchDoneInput,
  UpsertTeamEvaluationInput,
  DeleteTeamEvaluationInput,
  UpsertPrivateNoteInput,
  DeletePrivateNoteInput,
  SetEvaluationsVisibilityInput,
} from './evaluation';
export type {
  RegisterPlayerEventInput,
  RegisterFieldEventInput,
  RegisterPlayerFieldEventInput,
  RegisterSubstitutionInput,
  SetAbsenceInput,
  RegisterRivalEventInput,
  RegisterFoulInput,
  RegisterCornerInput,
  RegisterPenaltyInput,
  RegisterRivalPenaltyInput,
  RegisterShootoutKickInput,
  MovePlayerInput,
  ChangeFormationInput,
  DeleteMatchEventInput,
  UpdateEventMinuteInput,
  UpdateEventActorInput,
  AddTimelineEventInput,
  UpsertRivalHighlightInput,
  DeleteRivalHighlightInput,
  SetMatchNotesInput,
} from './match-event';
