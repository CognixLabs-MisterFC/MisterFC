export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      account_deletion_requests: {
        Row: {
          affected_membership_ids: string[]
          cancelled_at: string | null
          completed_at: string | null
          deadline_at: string
          entitlement_suspended_at: string | null
          id: string
          profile_id: string
          reason: string | null
          requested_at: string
          status: string
        }
        Insert: {
          affected_membership_ids?: string[]
          cancelled_at?: string | null
          completed_at?: string | null
          deadline_at: string
          entitlement_suspended_at?: string | null
          id?: string
          profile_id: string
          reason?: string | null
          requested_at?: string
          status?: string
        }
        Update: {
          affected_membership_ids?: string[]
          cancelled_at?: string | null
          completed_at?: string | null
          deadline_at?: string
          entitlement_suspended_at?: string | null
          id?: string
          profile_id?: string
          reason?: string | null
          requested_at?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "account_deletion_requests_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      announcements: {
        Row: {
          author_profile_id: string
          body: string
          club_id: string
          created_at: string
          expires_at: string | null
          id: string
          pinned: boolean
          team_id: string | null
          title: string
          updated_at: string
        }
        Insert: {
          author_profile_id: string
          body: string
          club_id: string
          created_at?: string
          expires_at?: string | null
          id?: string
          pinned?: boolean
          team_id?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          author_profile_id?: string
          body?: string
          club_id?: string
          created_at?: string
          expires_at?: string | null
          id?: string
          pinned?: boolean
          team_id?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "announcements_author_profile_id_fkey"
            columns: ["author_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "announcements_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "announcements_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      assessment_campaigns: {
        Row: {
          club_id: string
          created_at: string
          created_by: string
          due_date: string
          id: string
          launched_at: string | null
          period: string
          published_at: string | null
          season_id: string
          status: string
          updated_at: string
        }
        Insert: {
          club_id: string
          created_at?: string
          created_by: string
          due_date: string
          id?: string
          launched_at?: string | null
          period: string
          published_at?: string | null
          season_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          club_id?: string
          created_at?: string
          created_by?: string
          due_date?: string
          id?: string
          launched_at?: string | null
          period?: string
          published_at?: string | null
          season_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "assessment_deadlines_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assessment_deadlines_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assessment_deadlines_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          actor_profile_id: string
          club_id: string
          id: string
          ip: unknown
          occurred_at: string
          reason: string | null
          target_id: string
          target_kind: string
          user_agent: string | null
        }
        Insert: {
          action: string
          actor_profile_id: string
          club_id: string
          id?: string
          ip?: unknown
          occurred_at?: string
          reason?: string | null
          target_id: string
          target_kind: string
          user_agent?: string | null
        }
        Update: {
          action?: string
          actor_profile_id?: string
          club_id?: string
          id?: string
          ip?: unknown
          occurred_at?: string
          reason?: string | null
          target_id?: string
          target_kind?: string
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_actor_profile_id_fkey"
            columns: ["actor_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_log_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      callup_decisions: {
        Row: {
          decided_at: string
          decided_by: string
          decision: Database["public"]["Enums"]["callup_decision_kind"]
          event_id: string
          player_id: string
          reason: string | null
          updated_at: string
        }
        Insert: {
          decided_at?: string
          decided_by: string
          decision: Database["public"]["Enums"]["callup_decision_kind"]
          event_id: string
          player_id: string
          reason?: string | null
          updated_at?: string
        }
        Update: {
          decided_at?: string
          decided_by?: string
          decision?: Database["public"]["Enums"]["callup_decision_kind"]
          event_id?: string
          player_id?: string
          reason?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "callup_decisions_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "callup_decisions_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "callup_decisions_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "callup_decisions_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players_sporting"
            referencedColumns: ["id"]
          },
        ]
      }
      callup_responses: {
        Row: {
          event_id: string
          id: string
          player_id: string
          reason: string | null
          responded_at: string
          responded_by: string
          status: Database["public"]["Enums"]["callup_response_status"]
          updated_at: string
        }
        Insert: {
          event_id: string
          id?: string
          player_id: string
          reason?: string | null
          responded_at?: string
          responded_by: string
          status: Database["public"]["Enums"]["callup_response_status"]
          updated_at?: string
        }
        Update: {
          event_id?: string
          id?: string
          player_id?: string
          reason?: string | null
          responded_at?: string
          responded_by?: string
          status?: Database["public"]["Enums"]["callup_response_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "callup_responses_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "callup_responses_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "callup_responses_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players_sporting"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "callup_responses_responded_by_fkey"
            columns: ["responded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          break_minutes: number
          club_id: string
          created_at: string
          half_duration_minutes: number
          id: string
          is_standard: boolean
          kind: string | null
          name: string
          period_count: number
        }
        Insert: {
          break_minutes?: number
          club_id: string
          created_at?: string
          half_duration_minutes?: number
          id?: string
          is_standard?: boolean
          kind?: string | null
          name: string
          period_count?: number
        }
        Update: {
          break_minutes?: number
          club_id?: string
          created_at?: string
          half_duration_minutes?: number
          id?: string
          is_standard?: boolean
          kind?: string | null
          name?: string
          period_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "categories_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      club_partners: {
        Row: {
          active: boolean
          club_id: string
          created_at: string
          id: string
          kind: string
          logo_path: string
          name: string
          sort_order: number
          tagline: string | null
          updated_at: string
          url: string
        }
        Insert: {
          active?: boolean
          club_id: string
          created_at?: string
          id?: string
          kind: string
          logo_path: string
          name: string
          sort_order?: number
          tagline?: string | null
          updated_at?: string
          url: string
        }
        Update: {
          active?: boolean
          club_id?: string
          created_at?: string
          id?: string
          kind?: string
          logo_path?: string
          name?: string
          sort_order?: number
          tagline?: string | null
          updated_at?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "club_partners_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      club_settings: {
        Row: {
          club_id: string
          created_at: string
          evaluations_player_visibility: boolean
          updated_at: string
        }
        Insert: {
          club_id: string
          created_at?: string
          evaluations_player_visibility?: boolean
          updated_at?: string
        }
        Update: {
          club_id?: string
          created_at?: string
          evaluations_player_visibility?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "club_settings_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: true
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      clubs: {
        Row: {
          created_at: string
          id: string
          is_public: boolean
          locale: string
          logo_path: string | null
          name: string
          owner_profile_id: string | null
          primary_color: string | null
          settings: Json
          slug: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_public?: boolean
          locale?: string
          logo_path?: string | null
          name: string
          owner_profile_id?: string | null
          primary_color?: string | null
          settings?: Json
          slug: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_public?: boolean
          locale?: string
          logo_path?: string | null
          name?: string
          owner_profile_id?: string | null
          primary_color?: string | null
          settings?: Json
          slug?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "clubs_owner_profile_id_fkey"
            columns: ["owner_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      coach_formations: {
        Row: {
          club_id: string
          created_at: string
          format: string
          id: string
          name: string
          owner_profile_id: string
          positions: Json
          updated_at: string
        }
        Insert: {
          club_id: string
          created_at?: string
          format: string
          id?: string
          name: string
          owner_profile_id: string
          positions: Json
          updated_at?: string
        }
        Update: {
          club_id?: string
          created_at?: string
          format?: string
          id?: string
          name?: string
          owner_profile_id?: string
          positions?: Json
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "coach_formations_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coach_formations_owner_profile_id_fkey"
            columns: ["owner_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      consents: {
        Row: {
          accepted_at: string
          consent_type: Database["public"]["Enums"]["consent_type"]
          created_at: string
          granted: boolean
          id: string
          ip: unknown
          legal_document_id: string
          legal_document_version: number
          player_id: string | null
          season_id: string
          seq: number
          tutor_profile_id: string
          user_agent: string | null
        }
        Insert: {
          accepted_at?: string
          consent_type: Database["public"]["Enums"]["consent_type"]
          created_at?: string
          granted: boolean
          id?: string
          ip?: unknown
          legal_document_id: string
          legal_document_version: number
          player_id?: string | null
          season_id: string
          seq?: never
          tutor_profile_id: string
          user_agent?: string | null
        }
        Update: {
          accepted_at?: string
          consent_type?: Database["public"]["Enums"]["consent_type"]
          created_at?: string
          granted?: boolean
          id?: string
          ip?: unknown
          legal_document_id?: string
          legal_document_version?: number
          player_id?: string | null
          season_id?: string
          seq?: never
          tutor_profile_id?: string
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "consents_legal_document_id_fkey"
            columns: ["legal_document_id"]
            isOneToOne: false
            referencedRelation: "legal_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consents_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consents_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players_sporting"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consents_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consents_tutor_profile_id_fkey"
            columns: ["tutor_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          club_id: string
          coach_profile_id: string
          created_at: string
          id: string
          last_message_at: string
          player_id: string
        }
        Insert: {
          club_id: string
          coach_profile_id: string
          created_at?: string
          id?: string
          last_message_at?: string
          player_id: string
        }
        Update: {
          club_id?: string
          coach_profile_id?: string
          created_at?: string
          id?: string
          last_message_at?: string
          player_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversations_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_coach_profile_id_fkey"
            columns: ["coach_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players_sporting"
            referencedColumns: ["id"]
          },
        ]
      }
      development_reports: {
        Row: {
          club_id: string
          comment_overall: string | null
          created_at: string
          created_by: string
          id: string
          period: string
          player_id: string
          scores: Json
          season_id: string
          team_id: string
          team_report_id: string | null
          updated_at: string
          visibility: string
        }
        Insert: {
          club_id: string
          comment_overall?: string | null
          created_at?: string
          created_by: string
          id?: string
          period: string
          player_id: string
          scores?: Json
          season_id: string
          team_id: string
          team_report_id?: string | null
          updated_at?: string
          visibility?: string
        }
        Update: {
          club_id?: string
          comment_overall?: string | null
          created_at?: string
          created_by?: string
          id?: string
          period?: string
          player_id?: string
          scores?: Json
          season_id?: string
          team_id?: string
          team_report_id?: string | null
          updated_at?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "development_reports_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "development_reports_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "development_reports_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "development_reports_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players_sporting"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "development_reports_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "development_reports_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "development_reports_team_report_id_fkey"
            columns: ["team_report_id"]
            isOneToOne: false
            referencedRelation: "team_development_reports"
            referencedColumns: ["id"]
          },
        ]
      }
      erasure_requests: {
        Row: {
          account_deletion_id: string | null
          club_id: string
          created_by_account_deletion: boolean
          decided_at: string | null
          decided_by: string | null
          id: string
          player_id: string
          reason: string | null
          requested_at: string
          requested_by: string
          status: string
        }
        Insert: {
          account_deletion_id?: string | null
          club_id: string
          created_by_account_deletion?: boolean
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          player_id: string
          reason?: string | null
          requested_at?: string
          requested_by: string
          status?: string
        }
        Update: {
          account_deletion_id?: string | null
          club_id?: string
          created_by_account_deletion?: boolean
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          player_id?: string
          reason?: string | null
          requested_at?: string
          requested_by?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "erasure_requests_account_deletion_id_fkey"
            columns: ["account_deletion_id"]
            isOneToOne: false
            referencedRelation: "account_deletion_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "erasure_requests_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "erasure_requests_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "erasure_requests_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "erasure_requests_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players_sporting"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "erasure_requests_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      evaluation_private_notes: {
        Row: {
          club_id: string
          created_at: string
          created_by: string
          event_id: string
          note: string
          player_id: string
          team_id: string
          updated_at: string
        }
        Insert: {
          club_id: string
          created_at?: string
          created_by: string
          event_id: string
          note: string
          player_id: string
          team_id: string
          updated_at?: string
        }
        Update: {
          club_id?: string
          created_at?: string
          created_by?: string
          event_id?: string
          note?: string
          player_id?: string
          team_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "evaluation_private_notes_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "evaluation_private_notes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "evaluation_private_notes_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "evaluation_private_notes_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "evaluation_private_notes_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players_sporting"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "evaluation_private_notes_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      evaluations: {
        Row: {
          club_id: string
          comment: string | null
          created_at: string
          created_by: string
          event_id: string
          event_type: string
          is_mvp: boolean
          player_id: string
          rating: number | null
          team_id: string
          updated_at: string
        }
        Insert: {
          club_id: string
          comment?: string | null
          created_at?: string
          created_by: string
          event_id: string
          event_type: string
          is_mvp?: boolean
          player_id: string
          rating?: number | null
          team_id: string
          updated_at?: string
        }
        Update: {
          club_id?: string
          comment?: string | null
          created_at?: string
          created_by?: string
          event_id?: string
          event_type?: string
          is_mvp?: boolean
          player_id?: string
          rating?: number | null
          team_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "evaluations_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "evaluations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "evaluations_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "evaluations_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "evaluations_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players_sporting"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "evaluations_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          all_day: boolean
          approval_status: string | null
          approved_at: string | null
          approved_by: string | null
          cancellation_reason: string | null
          cancellation_source: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          cancelled_holiday_id: string | null
          category_id: string | null
          club_id: string
          created_at: string
          created_by: string
          ends_at: string | null
          ffcv_match_code: string | null
          ffcv_round: number | null
          id: string
          location_address: string | null
          location_name: string | null
          notes: string | null
          opponent_name: string | null
          parent_event_id: string | null
          recurrence_rule: Json | null
          rejection_reason: string | null
          round: number | null
          starts_at: string
          team_id: string | null
          title: string
          tournament_id: string | null
          type: string
          updated_at: string
        }
        Insert: {
          all_day?: boolean
          approval_status?: string | null
          approved_at?: string | null
          approved_by?: string | null
          cancellation_reason?: string | null
          cancellation_source?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          cancelled_holiday_id?: string | null
          category_id?: string | null
          club_id: string
          created_at?: string
          created_by: string
          ends_at?: string | null
          ffcv_match_code?: string | null
          ffcv_round?: number | null
          id?: string
          location_address?: string | null
          location_name?: string | null
          notes?: string | null
          opponent_name?: string | null
          parent_event_id?: string | null
          recurrence_rule?: Json | null
          rejection_reason?: string | null
          round?: number | null
          starts_at: string
          team_id?: string | null
          title: string
          tournament_id?: string | null
          type: string
          updated_at?: string
        }
        Update: {
          all_day?: boolean
          approval_status?: string | null
          approved_at?: string | null
          approved_by?: string | null
          cancellation_reason?: string | null
          cancellation_source?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          cancelled_holiday_id?: string | null
          category_id?: string | null
          club_id?: string
          created_at?: string
          created_by?: string
          ends_at?: string | null
          ffcv_match_code?: string | null
          ffcv_round?: number | null
          id?: string
          location_address?: string | null
          location_name?: string | null
          notes?: string | null
          opponent_name?: string | null
          parent_event_id?: string | null
          recurrence_rule?: Json | null
          rejection_reason?: string | null
          round?: number | null
          starts_at?: string
          team_id?: string | null
          title?: string
          tournament_id?: string | null
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "events_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_cancelled_by_fkey"
            columns: ["cancelled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_cancelled_holiday_id_fkey"
            columns: ["cancelled_holiday_id"]
            isOneToOne: false
            referencedRelation: "holidays"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_parent_event_id_fkey"
            columns: ["parent_event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      exercises: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          archived_at: string | null
          base_duration: number | null
          categories: string[]
          club_id: string
          coaching_points: string | null
          created_at: string
          description: string | null
          diagram: Json | null
          id: string
          intensity: string | null
          name: string
          objective: string | null
          owner_profile_id: string
          phases: string[]
          physical_focus: string | null
          players: string | null
          rejection_reason: string | null
          space_dimensions: string | null
          space_type: string | null
          status: string
          tactical_objectives: string[]
          technical_objectives: string[]
          updated_at: string
          variants: string | null
        }
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          archived_at?: string | null
          base_duration?: number | null
          categories?: string[]
          club_id: string
          coaching_points?: string | null
          created_at?: string
          description?: string | null
          diagram?: Json | null
          id?: string
          intensity?: string | null
          name: string
          objective?: string | null
          owner_profile_id: string
          phases?: string[]
          physical_focus?: string | null
          players?: string | null
          rejection_reason?: string | null
          space_dimensions?: string | null
          space_type?: string | null
          status?: string
          tactical_objectives?: string[]
          technical_objectives?: string[]
          updated_at?: string
          variants?: string | null
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          archived_at?: string | null
          base_duration?: number | null
          categories?: string[]
          club_id?: string
          coaching_points?: string | null
          created_at?: string
          description?: string | null
          diagram?: Json | null
          id?: string
          intensity?: string | null
          name?: string
          objective?: string | null
          owner_profile_id?: string
          phases?: string[]
          physical_focus?: string | null
          players?: string | null
          rejection_reason?: string | null
          space_dimensions?: string | null
          space_type?: string | null
          status?: string
          tactical_objectives?: string[]
          technical_objectives?: string[]
          updated_at?: string
          variants?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "exercises_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exercises_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exercises_owner_profile_id_fkey"
            columns: ["owner_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      expo_push_tickets: {
        Row: {
          created_at: string
          notification_id: string | null
          ticket_id: string
          token: string
        }
        Insert: {
          created_at?: string
          notification_id?: string | null
          ticket_id: string
          token: string
        }
        Update: {
          created_at?: string
          notification_id?: string | null
          ticket_id?: string
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "expo_push_tickets_notification_id_fkey"
            columns: ["notification_id"]
            isOneToOne: false
            referencedRelation: "notifications"
            referencedColumns: ["id"]
          },
        ]
      }
      expo_push_tokens: {
        Row: {
          created_at: string
          device_info: string | null
          id: string
          last_seen_at: string
          platform: string
          token: string
          user_id: string
        }
        Insert: {
          created_at?: string
          device_info?: string | null
          id?: string
          last_seen_at?: string
          platform?: string
          token: string
          user_id: string
        }
        Update: {
          created_at?: string
          device_info?: string | null
          id?: string
          last_seen_at?: string
          platform?: string
          token?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "expo_push_tokens_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ffcv_club_sources: {
        Row: {
          club_id: string
          source: string
          updated_at: string
          updated_by: string | null
          web_base_url: string | null
        }
        Insert: {
          club_id: string
          source: string
          updated_at?: string
          updated_by?: string | null
          web_base_url?: string | null
        }
        Update: {
          club_id?: string
          source?: string
          updated_at?: string
          updated_by?: string | null
          web_base_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ffcv_club_sources_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: true
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ffcv_club_sources_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ffcv_group_matches: {
        Row: {
          acta_code: string
          away_goals: number | null
          away_team_code: string | null
          away_team_name: string
          group_id: string
          home_goals: number | null
          home_team_code: string | null
          home_team_name: string
          id: string
          kickoff_time: string | null
          match_date: string | null
          round: number
          status: string
          updated_at: string
        }
        Insert: {
          acta_code: string
          away_goals?: number | null
          away_team_code?: string | null
          away_team_name: string
          group_id: string
          home_goals?: number | null
          home_team_code?: string | null
          home_team_name: string
          id?: string
          kickoff_time?: string | null
          match_date?: string | null
          round: number
          status: string
          updated_at?: string
        }
        Update: {
          acta_code?: string
          away_goals?: number | null
          away_team_code?: string | null
          away_team_name?: string
          group_id?: string
          home_goals?: number | null
          home_team_code?: string | null
          home_team_name?: string
          id?: string
          kickoff_time?: string | null
          match_date?: string | null
          round?: number
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ffcv_group_matches_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "ffcv_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      ffcv_group_sanctions: {
        Row: {
          group_id: string
          id: string
          matches_banned: number | null
          person_kind: string
          person_name: string
          reason: string | null
          round: number | null
          sanctioned_on: string | null
          team_code: string
          updated_at: string
        }
        Insert: {
          group_id: string
          id?: string
          matches_banned?: number | null
          person_kind: string
          person_name: string
          reason?: string | null
          round?: number | null
          sanctioned_on?: string | null
          team_code: string
          updated_at?: string
        }
        Update: {
          group_id?: string
          id?: string
          matches_banned?: number | null
          person_kind?: string
          person_name?: string
          reason?: string | null
          round?: number | null
          sanctioned_on?: string | null
          team_code?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ffcv_group_sanctions_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "ffcv_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      ffcv_group_standings: {
        Row: {
          drawn: number
          goals_against: number
          goals_for: number
          group_id: string
          lost: number
          played: number
          points: number
          position: number
          team_code: string | null
          team_name: string
          updated_at: string
          won: number
        }
        Insert: {
          drawn: number
          goals_against: number
          goals_for: number
          group_id: string
          lost: number
          played: number
          points: number
          position: number
          team_code?: string | null
          team_name: string
          updated_at?: string
          won: number
        }
        Update: {
          drawn?: number
          goals_against?: number
          goals_for?: number
          group_id?: string
          lost?: number
          played?: number
          points?: number
          position?: number
          team_code?: string | null
          team_name?: string
          updated_at?: string
          won?: number
        }
        Relationships: [
          {
            foreignKeyName: "ffcv_group_standings_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "ffcv_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      ffcv_groups: {
        Row: {
          competition_code: string
          created_at: string
          group_code: string
          id: string
          season_code: string
        }
        Insert: {
          competition_code: string
          created_at?: string
          group_code: string
          id?: string
          season_code: string
        }
        Update: {
          competition_code?: string
          created_at?: string
          group_code?: string
          id?: string
          season_code?: string
        }
        Relationships: []
      }
      ffcv_sync_runs: {
        Row: {
          club_id: string
          created: number | null
          error: string | null
          finished_at: string | null
          id: string
          omitted: number | null
          read_count: number | null
          scope: string
          section: string
          source: string
          started_at: string
          status: string
          teams_failed: number | null
          teams_ok: number | null
          triggered_by: string | null
          unchanged: number | null
          updated: number | null
        }
        Insert: {
          club_id: string
          created?: number | null
          error?: string | null
          finished_at?: string | null
          id?: string
          omitted?: number | null
          read_count?: number | null
          scope: string
          section: string
          source: string
          started_at?: string
          status?: string
          teams_failed?: number | null
          teams_ok?: number | null
          triggered_by?: string | null
          unchanged?: number | null
          updated?: number | null
        }
        Update: {
          club_id?: string
          created?: number | null
          error?: string | null
          finished_at?: string | null
          id?: string
          omitted?: number | null
          read_count?: number | null
          scope?: string
          section?: string
          source?: string
          started_at?: string
          status?: string
          teams_failed?: number | null
          teams_ok?: number | null
          triggered_by?: string | null
          unchanged?: number | null
          updated?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "ffcv_sync_runs_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ffcv_sync_runs_triggered_by_fkey"
            columns: ["triggered_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      holidays: {
        Row: {
          club_id: string
          created_at: string
          created_by: string | null
          date: string
          id: string
          reason: string
        }
        Insert: {
          club_id: string
          created_at?: string
          created_by?: string | null
          date: string
          id?: string
          reason: string
        }
        Update: {
          club_id?: string
          created_at?: string
          created_by?: string | null
          date?: string
          id?: string
          reason?: string
        }
        Relationships: [
          {
            foreignKeyName: "holidays_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "holidays_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      invitations: {
        Row: {
          accepted_at: string | null
          club_id: string
          created_at: string
          created_by: string | null
          delivery_at: string | null
          delivery_detail: string | null
          delivery_message_id: string | null
          delivery_state: string | null
          email: string
          expires_at: string
          id: string
          invited_user_id: string | null
          player_id: string | null
          player_relation: string | null
          role: string
          team_id: string | null
          team_staff_role: string | null
          token: string
        }
        Insert: {
          accepted_at?: string | null
          club_id: string
          created_at?: string
          created_by?: string | null
          delivery_at?: string | null
          delivery_detail?: string | null
          delivery_message_id?: string | null
          delivery_state?: string | null
          email: string
          expires_at?: string
          id?: string
          invited_user_id?: string | null
          player_id?: string | null
          player_relation?: string | null
          role: string
          team_id?: string | null
          team_staff_role?: string | null
          token?: string
        }
        Update: {
          accepted_at?: string | null
          club_id?: string
          created_at?: string
          created_by?: string | null
          delivery_at?: string | null
          delivery_detail?: string | null
          delivery_message_id?: string | null
          delivery_state?: string | null
          email?: string
          expires_at?: string
          id?: string
          invited_user_id?: string | null
          player_id?: string | null
          player_relation?: string | null
          role?: string
          team_id?: string | null
          team_staff_role?: string | null
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "invitations_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invitations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invitations_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invitations_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players_sporting"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invitations_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      invite_accept_attempts: {
        Row: {
          allowed: boolean
          created_at: string
          id: number
          ip: unknown
          token: string
          token_known: boolean
        }
        Insert: {
          allowed: boolean
          created_at?: string
          id?: never
          ip?: unknown
          token: string
          token_known: boolean
        }
        Update: {
          allowed?: boolean
          created_at?: string
          id?: never
          ip?: unknown
          token?: string
          token_known?: boolean
        }
        Relationships: []
      }
      legal_documents: {
        Row: {
          body: string
          club_id: string
          created_at: string
          doc_type: Database["public"]["Enums"]["legal_document_type"]
          id: string
          published_at: string
          title: string
          version: number
        }
        Insert: {
          body: string
          club_id: string
          created_at?: string
          doc_type: Database["public"]["Enums"]["legal_document_type"]
          id?: string
          published_at?: string
          title: string
          version: number
        }
        Update: {
          body?: string
          club_id?: string
          created_at?: string
          doc_type?: Database["public"]["Enums"]["legal_document_type"]
          id?: string
          published_at?: string
          title?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "legal_documents_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      lineup_positions: {
        Row: {
          created_at: string
          id: string
          lineup_id: string
          location: string
          player_id: string
          position_code: string | null
          updated_at: string
          x_pct: number | null
          y_pct: number | null
        }
        Insert: {
          created_at?: string
          id?: string
          lineup_id: string
          location?: string
          player_id: string
          position_code?: string | null
          updated_at?: string
          x_pct?: number | null
          y_pct?: number | null
        }
        Update: {
          created_at?: string
          id?: string
          lineup_id?: string
          location?: string
          player_id?: string
          position_code?: string | null
          updated_at?: string
          x_pct?: number | null
          y_pct?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "lineup_positions_lineup_id_fkey"
            columns: ["lineup_id"]
            isOneToOne: false
            referencedRelation: "lineups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lineup_positions_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lineup_positions_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players_sporting"
            referencedColumns: ["id"]
          },
        ]
      }
      lineup_tactical_notes: {
        Row: {
          lineup_id: string
          notes: string
          updated_at: string
        }
        Insert: {
          lineup_id: string
          notes: string
          updated_at?: string
        }
        Update: {
          lineup_id?: string
          notes?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lineup_tactical_notes_lineup_id_fkey"
            columns: ["lineup_id"]
            isOneToOne: true
            referencedRelation: "lineups"
            referencedColumns: ["id"]
          },
        ]
      }
      lineups: {
        Row: {
          created_at: string
          created_by: string
          event_id: string
          formation_code: string
          id: string
          is_official: boolean
          name: string
          updated_at: string
          visibility: string
        }
        Insert: {
          created_at?: string
          created_by: string
          event_id: string
          formation_code: string
          id?: string
          is_official?: boolean
          name: string
          updated_at?: string
          visibility?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          event_id?: string
          formation_code?: string
          id?: string
          is_official?: boolean
          name?: string
          updated_at?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "lineups_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lineups_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      match_absences: {
        Row: {
          created_at: string
          event_id: string
          player_id: string
        }
        Insert: {
          created_at?: string
          event_id: string
          player_id: string
        }
        Update: {
          created_at?: string
          event_id?: string
          player_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_absences_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_absences_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_absences_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players_sporting"
            referencedColumns: ["id"]
          },
        ]
      }
      match_callup_meta: {
        Row: {
          created_at: string
          event_id: string
          meeting_address: string | null
          meeting_at: string
          meeting_location: string
          notes_general: string | null
          published_at: string | null
          published_by: string | null
          transport_mode: Database["public"]["Enums"]["transport_mode"] | null
          transport_notes: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          event_id: string
          meeting_address?: string | null
          meeting_at: string
          meeting_location: string
          notes_general?: string | null
          published_at?: string | null
          published_by?: string | null
          transport_mode?: Database["public"]["Enums"]["transport_mode"] | null
          transport_notes?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          event_id?: string
          meeting_address?: string | null
          meeting_at?: string
          meeting_location?: string
          notes_general?: string | null
          published_at?: string | null
          published_by?: string | null
          transport_mode?: Database["public"]["Enums"]["transport_mode"] | null
          transport_notes?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_callup_meta_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: true
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_callup_meta_published_by_fkey"
            columns: ["published_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      match_events: {
        Row: {
          clock_seconds: number
          club_id: string
          created_at: string
          created_by: string
          display_minute: number | null
          event_id: string
          id: string
          metadata: Json
          period: string
          player_id: string | null
          related_player_id: string | null
          rival_dorsal: number | null
          side: string
          type: string
          updated_at: string
          x_pct: number | null
          y_pct: number | null
        }
        Insert: {
          clock_seconds: number
          club_id: string
          created_at?: string
          created_by: string
          display_minute?: number | null
          event_id: string
          id?: string
          metadata?: Json
          period?: string
          player_id?: string | null
          related_player_id?: string | null
          rival_dorsal?: number | null
          side: string
          type: string
          updated_at?: string
          x_pct?: number | null
          y_pct?: number | null
        }
        Update: {
          clock_seconds?: number
          club_id?: string
          created_at?: string
          created_by?: string
          display_minute?: number | null
          event_id?: string
          id?: string
          metadata?: Json
          period?: string
          player_id?: string | null
          related_player_id?: string | null
          rival_dorsal?: number | null
          side?: string
          type?: string
          updated_at?: string
          x_pct?: number | null
          y_pct?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "match_events_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_events_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_events_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_events_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_events_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players_sporting"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_events_related_player_id_fkey"
            columns: ["related_player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_events_related_player_id_fkey"
            columns: ["related_player_id"]
            isOneToOne: false
            referencedRelation: "players_sporting"
            referencedColumns: ["id"]
          },
        ]
      }
      match_periods: {
        Row: {
          accumulated_seconds: number
          base_offset_seconds: number
          created_at: string
          ended: boolean
          event_id: string
          id: string
          last_started_at: string | null
          ordinal: number
          period: string
          running: boolean
          updated_at: string
        }
        Insert: {
          accumulated_seconds?: number
          base_offset_seconds?: number
          created_at?: string
          ended?: boolean
          event_id: string
          id?: string
          last_started_at?: string | null
          ordinal: number
          period: string
          running?: boolean
          updated_at?: string
        }
        Update: {
          accumulated_seconds?: number
          base_offset_seconds?: number
          created_at?: string
          ended?: boolean
          event_id?: string
          id?: string
          last_started_at?: string | null
          ordinal?: number
          period?: string
          running?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_periods_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      match_player_stats: {
        Row: {
          assists: number
          club_id: string
          computed_at: string
          event_id: string
          fouls_committed: number
          fouls_received: number
          goals: number
          minutes_played: number
          penalties_missed: number
          penalties_scored: number
          player_id: string
          red_cards: number
          shots: number
          started: boolean
          team_id: string
          yellow_cards: number
        }
        Insert: {
          assists?: number
          club_id: string
          computed_at?: string
          event_id: string
          fouls_committed?: number
          fouls_received?: number
          goals?: number
          minutes_played?: number
          penalties_missed?: number
          penalties_scored?: number
          player_id: string
          red_cards?: number
          shots?: number
          started?: boolean
          team_id: string
          yellow_cards?: number
        }
        Update: {
          assists?: number
          club_id?: string
          computed_at?: string
          event_id?: string
          fouls_committed?: number
          fouls_received?: number
          goals?: number
          minutes_played?: number
          penalties_missed?: number
          penalties_scored?: number
          player_id?: string
          red_cards?: number
          shots?: number
          started?: boolean
          team_id?: string
          yellow_cards?: number
        }
        Relationships: [
          {
            foreignKeyName: "match_player_stats_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_player_stats_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_player_stats_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_player_stats_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players_sporting"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_player_stats_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      match_rival_highlights: {
        Row: {
          created_at: string
          dorsal: number
          event_id: string
          note: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          dorsal: number
          event_id: string
          note: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          dorsal?: number
          event_id?: string
          note?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_rival_highlights_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      match_starters: {
        Row: {
          created_at: string
          event_id: string
          player_id: string
          position_code: string | null
        }
        Insert: {
          created_at?: string
          event_id: string
          player_id: string
          position_code?: string | null
        }
        Update: {
          created_at?: string
          event_id?: string
          player_id?: string
          position_code?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "match_starters_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_starters_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_starters_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players_sporting"
            referencedColumns: ["id"]
          },
        ]
      }
      match_state: {
        Row: {
          closed_at: string | null
          closed_by: string | null
          club_id: string
          created_at: string
          event_id: string
          goals_against: number | null
          goals_for: number | null
          live_formation_code: string | null
          live_positions: Json
          lock_heartbeat_at: string | null
          operator_profile_id: string | null
          post_match_done: boolean
          post_match_notes: string | null
          reopened_count: number
          shootout_against: number | null
          shootout_for: number | null
          started_at: string | null
          status: string
          updated_at: string
        }
        Insert: {
          closed_at?: string | null
          closed_by?: string | null
          club_id: string
          created_at?: string
          event_id: string
          goals_against?: number | null
          goals_for?: number | null
          live_formation_code?: string | null
          live_positions?: Json
          lock_heartbeat_at?: string | null
          operator_profile_id?: string | null
          post_match_done?: boolean
          post_match_notes?: string | null
          reopened_count?: number
          shootout_against?: number | null
          shootout_for?: number | null
          started_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          closed_at?: string | null
          closed_by?: string | null
          club_id?: string
          created_at?: string
          event_id?: string
          goals_against?: number | null
          goals_for?: number | null
          live_formation_code?: string | null
          live_positions?: Json
          lock_heartbeat_at?: string | null
          operator_profile_id?: string | null
          post_match_done?: boolean
          post_match_notes?: string | null
          reopened_count?: number
          shootout_against?: number | null
          shootout_for?: number | null
          started_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_state_closed_by_fkey"
            columns: ["closed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_state_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_state_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: true
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_state_operator_profile_id_fkey"
            columns: ["operator_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      memberships: {
        Row: {
          club_id: string
          contact_email: string | null
          created_at: string
          id: string
          left_at: string | null
          left_reason: string | null
          phone: string | null
          profile_id: string
          role: string
        }
        Insert: {
          club_id: string
          contact_email?: string | null
          created_at?: string
          id?: string
          left_at?: string | null
          left_reason?: string | null
          phone?: string | null
          profile_id: string
          role: string
        }
        Update: {
          club_id?: string
          contact_email?: string | null
          created_at?: string
          id?: string
          left_at?: string | null
          left_reason?: string | null
          phone?: string | null
          profile_id?: string
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "memberships_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memberships_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          body: string
          conversation_id: string
          id: string
          read_at: string | null
          sender_profile_id: string
          sent_at: string
        }
        Insert: {
          body: string
          conversation_id: string
          id?: string
          read_at?: string | null
          sender_profile_id: string
          sent_at?: string
        }
        Update: {
          body?: string
          conversation_id?: string
          id?: string
          read_at?: string | null
          sender_profile_id?: string
          sent_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_sender_profile_id_fkey"
            columns: ["sender_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_preferences: {
        Row: {
          channel: Database["public"]["Enums"]["notification_channel"]
          enabled: boolean
          type: Database["public"]["Enums"]["notification_type"]
          updated_at: string
          user_id: string
        }
        Insert: {
          channel: Database["public"]["Enums"]["notification_channel"]
          enabled?: boolean
          type: Database["public"]["Enums"]["notification_type"]
          updated_at?: string
          user_id: string
        }
        Update: {
          channel?: Database["public"]["Enums"]["notification_channel"]
          enabled?: boolean
          type?: Database["public"]["Enums"]["notification_type"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_preferences_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          channel: Database["public"]["Enums"]["notification_channel"]
          created_at: string
          dedupe_key: string
          id: string
          payload: Json
          sent_at: string | null
          status: Database["public"]["Enums"]["notification_status"]
          type: Database["public"]["Enums"]["notification_type"]
          user_id: string
        }
        Insert: {
          channel: Database["public"]["Enums"]["notification_channel"]
          created_at?: string
          dedupe_key: string
          id?: string
          payload?: Json
          sent_at?: string | null
          status?: Database["public"]["Enums"]["notification_status"]
          type: Database["public"]["Enums"]["notification_type"]
          user_id: string
        }
        Update: {
          channel?: Database["public"]["Enums"]["notification_channel"]
          created_at?: string
          dedupe_key?: string
          id?: string
          payload?: Json
          sent_at?: string | null
          status?: Database["public"]["Enums"]["notification_status"]
          type?: Database["public"]["Enums"]["notification_type"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      password_recovery_attempts: {
        Row: {
          account_known: boolean
          allowed: boolean
          created_at: string
          email: string
          id: number
          ip: unknown
        }
        Insert: {
          account_known: boolean
          allowed: boolean
          created_at?: string
          email: string
          id?: never
          ip?: unknown
        }
        Update: {
          account_known?: boolean
          allowed?: boolean
          created_at?: string
          email?: string
          id?: never
          ip?: unknown
        }
        Relationships: []
      }
      planned_substitutions: {
        Row: {
          created_at: string
          id: string
          lineup_id: string
          minute_planned: number
          player_in_id: string
          player_out_id: string
          position_code_target: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          lineup_id: string
          minute_planned: number
          player_in_id: string
          player_out_id: string
          position_code_target?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          lineup_id?: string
          minute_planned?: number
          player_in_id?: string
          player_out_id?: string
          position_code_target?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "planned_substitutions_lineup_id_fkey"
            columns: ["lineup_id"]
            isOneToOne: false
            referencedRelation: "lineups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "planned_substitutions_player_in_id_fkey"
            columns: ["player_in_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "planned_substitutions_player_in_id_fkey"
            columns: ["player_in_id"]
            isOneToOne: false
            referencedRelation: "players_sporting"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "planned_substitutions_player_out_id_fkey"
            columns: ["player_out_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "planned_substitutions_player_out_id_fkey"
            columns: ["player_out_id"]
            isOneToOne: false
            referencedRelation: "players_sporting"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_admins: {
        Row: {
          granted_at: string
          granted_by: string | null
          profile_id: string
        }
        Insert: {
          granted_at?: string
          granted_by?: string | null
          profile_id: string
        }
        Update: {
          granted_at?: string
          granted_by?: string | null
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "platform_admins_granted_by_fkey"
            columns: ["granted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "platform_admins_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      player_accounts: {
        Row: {
          adult_declared_at: string | null
          created_at: string
          id: string
          player_id: string
          profile_id: string
          relation: string
        }
        Insert: {
          adult_declared_at?: string | null
          created_at?: string
          id?: string
          player_id: string
          profile_id: string
          relation: string
        }
        Update: {
          adult_declared_at?: string | null
          created_at?: string
          id?: string
          player_id?: string
          profile_id?: string
          relation?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_accounts_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_accounts_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players_sporting"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_accounts_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      player_medical: {
        Row: {
          allergies: string | null
          emergency_contact: string | null
          medical_conditions: string | null
          medication: string | null
          player_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          allergies?: string | null
          emergency_contact?: string | null
          medical_conditions?: string | null
          medication?: string | null
          player_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          allergies?: string | null
          emergency_contact?: string | null
          medical_conditions?: string | null
          medication?: string | null
          player_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "player_medical_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: true
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_medical_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: true
            referencedRelation: "players_sporting"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_medical_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      player_notes: {
        Row: {
          author_profile_id: string
          club_id: string
          created_at: string
          id: string
          match_event_id: string | null
          note: string
          player_id: string
          team_id: string | null
          updated_at: string
        }
        Insert: {
          author_profile_id: string
          club_id: string
          created_at?: string
          id?: string
          match_event_id?: string | null
          note: string
          player_id: string
          team_id?: string | null
          updated_at?: string
        }
        Update: {
          author_profile_id?: string
          club_id?: string
          created_at?: string
          id?: string
          match_event_id?: string | null
          note?: string
          player_id?: string
          team_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_notes_author_profile_id_fkey"
            columns: ["author_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_notes_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_notes_match_event_id_fkey"
            columns: ["match_event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_notes_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_notes_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players_sporting"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_notes_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      player_objectives: {
        Row: {
          club_id: string
          created_at: string
          created_period: string
          description: string | null
          id: string
          player_id: string
          review_comment: string | null
          season_id: string
          status: string
          team_id: string
          title: string
          updated_at: string
        }
        Insert: {
          club_id: string
          created_at?: string
          created_period: string
          description?: string | null
          id?: string
          player_id: string
          review_comment?: string | null
          season_id: string
          status?: string
          team_id: string
          title: string
          updated_at?: string
        }
        Update: {
          club_id?: string
          created_at?: string
          created_period?: string
          description?: string | null
          id?: string
          player_id?: string
          review_comment?: string | null
          season_id?: string
          status?: string
          team_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_objectives_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_objectives_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_objectives_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players_sporting"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_objectives_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_objectives_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      player_promotions: {
        Row: {
          club_id: string
          created_at: string
          created_by: string | null
          event_id: string
          id: string
          kind: string
          player_id: string
          team_id: string
        }
        Insert: {
          club_id: string
          created_at?: string
          created_by?: string | null
          event_id: string
          id?: string
          kind: string
          player_id: string
          team_id: string
        }
        Update: {
          club_id?: string
          created_at?: string
          created_by?: string | null
          event_id?: string
          id?: string
          kind?: string
          player_id?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_promotions_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_promotions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_promotions_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_promotions_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_promotions_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players_sporting"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_promotions_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      player_spectators: {
        Row: {
          created_at: string
          id: string
          invited_by_profile_id: string | null
          player_id: string
          spectator_profile_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          invited_by_profile_id?: string | null
          player_id: string
          spectator_profile_id: string
        }
        Update: {
          created_at?: string
          id?: string
          invited_by_profile_id?: string | null
          player_id?: string
          spectator_profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_spectators_invited_by_profile_id_fkey"
            columns: ["invited_by_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_spectators_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_spectators_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players_sporting"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_spectators_spectator_profile_id_fkey"
            columns: ["spectator_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      players: {
        Row: {
          club_id: string
          created_at: string
          date_of_birth: string
          dorsal: number | null
          erased_at: string | null
          erased_by: string | null
          first_name: string
          foot: string | null
          height_cm: number | null
          id: string
          invite_email: string | null
          last_name: string | null
          last_name_blocked: string | null
          left_club_at: string | null
          left_club_reason: string | null
          origin: string | null
          phone: string | null
          photo_url: string | null
          position_main: string | null
          positions_secondary: string[]
          updated_at: string
          weight_kg: number | null
        }
        Insert: {
          club_id: string
          created_at?: string
          date_of_birth: string
          dorsal?: number | null
          erased_at?: string | null
          erased_by?: string | null
          first_name: string
          foot?: string | null
          height_cm?: number | null
          id?: string
          invite_email?: string | null
          last_name?: string | null
          last_name_blocked?: string | null
          left_club_at?: string | null
          left_club_reason?: string | null
          origin?: string | null
          phone?: string | null
          photo_url?: string | null
          position_main?: string | null
          positions_secondary?: string[]
          updated_at?: string
          weight_kg?: number | null
        }
        Update: {
          club_id?: string
          created_at?: string
          date_of_birth?: string
          dorsal?: number | null
          erased_at?: string | null
          erased_by?: string | null
          first_name?: string
          foot?: string | null
          height_cm?: number | null
          id?: string
          invite_email?: string | null
          last_name?: string | null
          last_name_blocked?: string | null
          left_club_at?: string | null
          left_club_reason?: string | null
          origin?: string | null
          phone?: string | null
          photo_url?: string | null
          position_main?: string | null
          positions_secondary?: string[]
          updated_at?: string
          weight_kg?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "players_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "players_erased_by_fkey"
            columns: ["erased_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      plays: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          archived_at: string | null
          club_id: string
          created_at: string
          description: string | null
          id: string
          name: string | null
          owner_profile_id: string
          play: Json
          rejection_reason: string | null
          source_play_id: string | null
          status: string
          strategy_type: string | null
          updated_at: string
        }
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          archived_at?: string | null
          club_id: string
          created_at?: string
          description?: string | null
          id?: string
          name?: string | null
          owner_profile_id: string
          play: Json
          rejection_reason?: string | null
          source_play_id?: string | null
          status?: string
          strategy_type?: string | null
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          archived_at?: string | null
          club_id?: string
          created_at?: string
          description?: string | null
          id?: string
          name?: string | null
          owner_profile_id?: string
          play?: Json
          rejection_reason?: string | null
          source_play_id?: string | null
          status?: string
          strategy_type?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "plays_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plays_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plays_owner_profile_id_fkey"
            columns: ["owner_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plays_source_play_id_fkey"
            columns: ["source_play_id"]
            isOneToOne: false
            referencedRelation: "plays"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          date_of_birth: string | null
          deleted_at: string | null
          full_name: string | null
          id: string
          locale: string
          phone: string | null
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          date_of_birth?: string | null
          deleted_at?: string | null
          full_name?: string | null
          id: string
          locale?: string
          phone?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          date_of_birth?: string | null
          deleted_at?: string | null
          full_name?: string | null
          id?: string
          locale?: string
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          last_seen_at: string
          p256dh: string
          user_agent: string | null
          user_id: string
        }
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          last_seen_at?: string
          p256dh: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          last_seen_at?: string
          p256dh?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      revenuecat_deletion_queue: {
        Row: {
          app_user_id: string
          attempts: number
          done_at: string | null
          enqueued_at: string
          last_error: string | null
          profile_id: string
        }
        Insert: {
          app_user_id: string
          attempts?: number
          done_at?: string | null
          enqueued_at?: string
          last_error?: string | null
          profile_id: string
        }
        Update: {
          app_user_id?: string
          attempts?: number
          done_at?: string | null
          enqueued_at?: string
          last_error?: string | null
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "revenuecat_deletion_queue_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      seasons: {
        Row: {
          club_id: string
          created_at: string
          id: string
          label: string
          status: string
          updated_at: string
        }
        Insert: {
          club_id: string
          created_at?: string
          id?: string
          label: string
          status?: string
          updated_at?: string
        }
        Update: {
          club_id?: string
          created_at?: string
          id?: string
          label?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "seasons_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      session_block_exercises: {
        Row: {
          block_id: string
          club_id: string
          duration_min: number | null
          exercise_id: string
          id: string
          notes: string | null
          order_idx: number
          series: string | null
          session_id: string
        }
        Insert: {
          block_id: string
          club_id: string
          duration_min?: number | null
          exercise_id: string
          id?: string
          notes?: string | null
          order_idx: number
          series?: string | null
          session_id: string
        }
        Update: {
          block_id?: string
          club_id?: string
          duration_min?: number | null
          exercise_id?: string
          id?: string
          notes?: string | null
          order_idx?: number
          series?: string | null
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "session_block_exercises_block_id_fkey"
            columns: ["block_id"]
            isOneToOne: false
            referencedRelation: "session_blocks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "session_block_exercises_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "session_block_exercises_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "session_block_exercises_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      session_block_plays: {
        Row: {
          block_id: string
          club_id: string
          duration_min: number | null
          id: string
          notes: string | null
          order_idx: number
          play_id: string
          session_id: string
        }
        Insert: {
          block_id: string
          club_id: string
          duration_min?: number | null
          id?: string
          notes?: string | null
          order_idx: number
          play_id: string
          session_id: string
        }
        Update: {
          block_id?: string
          club_id?: string
          duration_min?: number | null
          id?: string
          notes?: string | null
          order_idx?: number
          play_id?: string
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "session_block_plays_block_id_fkey"
            columns: ["block_id"]
            isOneToOne: false
            referencedRelation: "session_blocks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "session_block_plays_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "session_block_plays_play_id_fkey"
            columns: ["play_id"]
            isOneToOne: false
            referencedRelation: "plays"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "session_block_plays_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      session_blocks: {
        Row: {
          block_type: string
          club_id: string
          id: string
          notes: string | null
          order_idx: number
          session_id: string
          title: string | null
        }
        Insert: {
          block_type: string
          club_id: string
          id?: string
          notes?: string | null
          order_idx: number
          session_id: string
          title?: string | null
        }
        Update: {
          block_type?: string
          club_id?: string
          id?: string
          notes?: string | null
          order_idx?: number
          session_id?: string
          title?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "session_blocks_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "session_blocks_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      sessions: {
        Row: {
          club_id: string
          created_at: string
          event_id: string | null
          id: string
          is_template: boolean
          mesocycle: string | null
          microcycle: string | null
          objective_physical: string | null
          owner_profile_id: string
          session_date: string | null
          tactical_objectives: string[]
          team_id: string | null
          technical_objectives: string[]
          title: string | null
          total_minutes: number | null
          updated_at: string
          visibility: string
        }
        Insert: {
          club_id: string
          created_at?: string
          event_id?: string | null
          id?: string
          is_template?: boolean
          mesocycle?: string | null
          microcycle?: string | null
          objective_physical?: string | null
          owner_profile_id: string
          session_date?: string | null
          tactical_objectives?: string[]
          team_id?: string | null
          technical_objectives?: string[]
          title?: string | null
          total_minutes?: number | null
          updated_at?: string
          visibility?: string
        }
        Update: {
          club_id?: string
          created_at?: string
          event_id?: string | null
          id?: string
          is_template?: boolean
          mesocycle?: string | null
          microcycle?: string | null
          objective_physical?: string | null
          owner_profile_id?: string
          session_date?: string | null
          tactical_objectives?: string[]
          team_id?: string | null
          technical_objectives?: string[]
          title?: string | null
          total_minutes?: number | null
          updated_at?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "sessions_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sessions_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sessions_owner_profile_id_fkey"
            columns: ["owner_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sessions_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_conversation_reads: {
        Row: {
          conversation_id: string
          last_read_at: string
          profile_id: string
        }
        Insert: {
          conversation_id: string
          last_read_at?: string
          profile_id: string
        }
        Update: {
          conversation_id?: string
          last_read_at?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_conversation_reads_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "staff_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_conversation_reads_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_conversations: {
        Row: {
          club_id: string
          created_at: string
          id: string
          last_message_at: string
          profile_a: string
          profile_b: string
        }
        Insert: {
          club_id: string
          created_at?: string
          id?: string
          last_message_at?: string
          profile_a: string
          profile_b: string
        }
        Update: {
          club_id?: string
          created_at?: string
          id?: string
          last_message_at?: string
          profile_a?: string
          profile_b?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_conversations_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_conversations_profile_a_fkey"
            columns: ["profile_a"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_conversations_profile_b_fkey"
            columns: ["profile_b"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_messages: {
        Row: {
          body: string
          conversation_id: string
          created_at: string
          id: string
          sender_profile_id: string
        }
        Insert: {
          body: string
          conversation_id: string
          created_at?: string
          id?: string
          sender_profile_id: string
        }
        Update: {
          body?: string
          conversation_id?: string
          created_at?: string
          id?: string
          sender_profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "staff_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_messages_sender_profile_id_fkey"
            columns: ["sender_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_entitlements: {
        Row: {
          access_until: string | null
          billing_issue_detected_at: string | null
          created_at: string
          expires_at: string | null
          grace_period_expires_at: string | null
          last_event_at: string | null
          last_event_id: string | null
          product_id: string | null
          profile_id: string
          rc_customer_id: string | null
          reconciled_at: string | null
          store: string | null
          store_transaction_id: string | null
          unlinked_at: string | null
          updated_at: string
        }
        Insert: {
          access_until?: string | null
          billing_issue_detected_at?: string | null
          created_at?: string
          expires_at?: string | null
          grace_period_expires_at?: string | null
          last_event_at?: string | null
          last_event_id?: string | null
          product_id?: string | null
          profile_id: string
          rc_customer_id?: string | null
          reconciled_at?: string | null
          store?: string | null
          store_transaction_id?: string | null
          unlinked_at?: string | null
          updated_at?: string
        }
        Update: {
          access_until?: string | null
          billing_issue_detected_at?: string | null
          created_at?: string
          expires_at?: string | null
          grace_period_expires_at?: string | null
          last_event_at?: string | null
          last_event_id?: string | null
          product_id?: string | null
          profile_id?: string
          rc_customer_id?: string | null
          reconciled_at?: string | null
          store?: string | null
          store_transaction_id?: string | null
          unlinked_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscription_entitlements_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_events: {
        Row: {
          app_user_id: string
          applied: boolean
          environment: string
          event_at: string
          event_id: string
          payload: Json
          profile_id: string | null
          received_at: string
          skipped_reason: string | null
          store: string | null
          type: string
        }
        Insert: {
          app_user_id: string
          applied?: boolean
          environment: string
          event_at: string
          event_id: string
          payload: Json
          profile_id?: string | null
          received_at?: string
          skipped_reason?: string | null
          store?: string | null
          type: string
        }
        Update: {
          app_user_id?: string
          applied?: boolean
          environment?: string
          event_at?: string
          event_id?: string
          payload?: Json
          profile_id?: string | null
          received_at?: string
          skipped_reason?: string | null
          store?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscription_events_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_grants: {
        Row: {
          created_at: string
          motivo: string
          profile_id: string
          valid_until: string
        }
        Insert: {
          created_at?: string
          motivo: string
          profile_id: string
          valid_until: string
        }
        Update: {
          created_at?: string
          motivo?: string
          profile_id?: string
          valid_until?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscription_grants_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_test_profiles: {
        Row: {
          created_at: string
          motivo: string
          profile_id: string
          valid_until: string
        }
        Insert: {
          created_at?: string
          motivo: string
          profile_id: string
          valid_until: string
        }
        Update: {
          created_at?: string
          motivo?: string
          profile_id?: string
          valid_until?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscription_test_profiles_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_wall: {
        Row: {
          enabled: boolean
          enabled_at: string | null
          id: boolean
          note: string | null
          updated_at: string
        }
        Insert: {
          enabled?: boolean
          enabled_at?: string | null
          id?: boolean
          note?: string | null
          updated_at?: string
        }
        Update: {
          enabled?: boolean
          enabled_at?: string | null
          id?: boolean
          note?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      substitution_regimes: {
        Row: {
          allow_reentry: boolean
          category_kind: string
          division: string
          max_subs: number | null
          ordinal: number
          regime_type: string
        }
        Insert: {
          allow_reentry: boolean
          category_kind: string
          division: string
          max_subs?: number | null
          ordinal?: number
          regime_type: string
        }
        Update: {
          allow_reentry?: boolean
          category_kind?: string
          division?: string
          max_subs?: number | null
          ordinal?: number
          regime_type?: string
        }
        Relationships: []
      }
      team_chat_participation: {
        Row: {
          mode: string
          profile_id: string
          team_id: string
          updated_at: string
        }
        Insert: {
          mode?: string
          profile_id: string
          team_id: string
          updated_at?: string
        }
        Update: {
          mode?: string
          profile_id?: string
          team_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_chat_participation_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_chat_participation_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      team_conversation_reads: {
        Row: {
          last_read_at: string
          profile_id: string
          team_conversation_id: string
        }
        Insert: {
          last_read_at?: string
          profile_id: string
          team_conversation_id: string
        }
        Update: {
          last_read_at?: string
          profile_id?: string
          team_conversation_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_conversation_reads_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_conversation_reads_team_conversation_id_fkey"
            columns: ["team_conversation_id"]
            isOneToOne: false
            referencedRelation: "team_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      team_conversations: {
        Row: {
          club_id: string
          created_at: string
          id: string
          kind: string
          last_message_at: string
          team_id: string
        }
        Insert: {
          club_id: string
          created_at?: string
          id?: string
          kind?: string
          last_message_at?: string
          team_id: string
        }
        Update: {
          club_id?: string
          created_at?: string
          id?: string
          kind?: string
          last_message_at?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_conversations_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_conversations_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: true
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      team_development_reports: {
        Row: {
          club_id: string
          comment: string | null
          created_at: string
          created_by: string
          id: string
          period: string
          scores: Json
          season_id: string
          team_id: string
          updated_at: string
          visibility: string
        }
        Insert: {
          club_id: string
          comment?: string | null
          created_at?: string
          created_by: string
          id?: string
          period: string
          scores?: Json
          season_id: string
          team_id: string
          updated_at?: string
          visibility?: string
        }
        Update: {
          club_id?: string
          comment?: string | null
          created_at?: string
          created_by?: string
          id?: string
          period?: string
          scores?: Json
          season_id?: string
          team_id?: string
          updated_at?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_development_reports_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_development_reports_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_development_reports_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_development_reports_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      team_evaluations: {
        Row: {
          club_id: string
          comment: string | null
          created_at: string
          created_by: string
          event_id: string
          rating: number
          team_id: string
          updated_at: string
        }
        Insert: {
          club_id: string
          comment?: string | null
          created_at?: string
          created_by: string
          event_id: string
          rating: number
          team_id: string
          updated_at?: string
        }
        Update: {
          club_id?: string
          comment?: string | null
          created_at?: string
          created_by?: string
          event_id?: string
          rating?: number
          team_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_evaluations_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_evaluations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_evaluations_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: true
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_evaluations_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      team_follows: {
        Row: {
          created_at: string
          profile_id: string
          team_id: string
        }
        Insert: {
          created_at?: string
          profile_id: string
          team_id: string
        }
        Update: {
          created_at?: string
          profile_id?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_follows_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_follows_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      team_members: {
        Row: {
          created_at: string
          dorsal_in_team: number | null
          id: string
          joined_at: string
          left_at: string | null
          player_id: string
          position_in_team: string | null
          team_id: string
        }
        Insert: {
          created_at?: string
          dorsal_in_team?: number | null
          id?: string
          joined_at?: string
          left_at?: string | null
          player_id: string
          position_in_team?: string | null
          team_id: string
        }
        Update: {
          created_at?: string
          dorsal_in_team?: number | null
          id?: string
          joined_at?: string
          left_at?: string | null
          player_id?: string
          position_in_team?: string | null
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_members_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_members_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players_sporting"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_members_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      team_messages: {
        Row: {
          body: string
          created_at: string
          id: string
          sender_profile_id: string
          team_conversation_id: string
        }
        Insert: {
          body: string
          created_at?: string
          id?: string
          sender_profile_id: string
          team_conversation_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          sender_profile_id?: string
          team_conversation_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_messages_sender_profile_id_fkey"
            columns: ["sender_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_messages_team_conversation_id_fkey"
            columns: ["team_conversation_id"]
            isOneToOne: false
            referencedRelation: "team_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      team_objectives: {
        Row: {
          club_id: string
          created_at: string
          created_period: string
          description: string | null
          id: string
          review_comment: string | null
          season_id: string
          status: string
          team_id: string
          title: string
          updated_at: string
        }
        Insert: {
          club_id: string
          created_at?: string
          created_period?: string
          description?: string | null
          id?: string
          review_comment?: string | null
          season_id: string
          status?: string
          team_id: string
          title: string
          updated_at?: string
        }
        Update: {
          club_id?: string
          created_at?: string
          created_period?: string
          description?: string | null
          id?: string
          review_comment?: string | null
          season_id?: string
          status?: string
          team_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_objectives_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_objectives_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_objectives_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      team_plays: {
        Row: {
          added_by: string | null
          club_id: string
          created_at: string
          id: string
          play_id: string
          shared_with_family: boolean
          signal_id: string | null
          team_id: string
        }
        Insert: {
          added_by?: string | null
          club_id: string
          created_at?: string
          id?: string
          play_id: string
          shared_with_family?: boolean
          signal_id?: string | null
          team_id: string
        }
        Update: {
          added_by?: string | null
          club_id?: string
          created_at?: string
          id?: string
          play_id?: string
          shared_with_family?: boolean
          signal_id?: string | null
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_plays_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_plays_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_plays_play_id_fkey"
            columns: ["play_id"]
            isOneToOne: false
            referencedRelation: "plays"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_plays_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      team_staff: {
        Row: {
          created_at: string
          id: string
          joined_at: string
          left_at: string | null
          membership_id: string
          staff_role: string
          team_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          joined_at?: string
          left_at?: string | null
          membership_id: string
          staff_role: string
          team_id: string
        }
        Update: {
          created_at?: string
          id?: string
          joined_at?: string
          left_at?: string | null
          membership_id?: string
          staff_role?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_staff_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_staff_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      teams: {
        Row: {
          category_id: string
          club_id: string
          color: string
          created_at: string
          division: string | null
          ffcv_competition_code: string | null
          ffcv_group_code: string | null
          ffcv_season_code: string | null
          ffcv_team_code: string | null
          format: string
          id: string
          name: string
          season: string
        }
        Insert: {
          category_id: string
          club_id: string
          color?: string
          created_at?: string
          division?: string | null
          ffcv_competition_code?: string | null
          ffcv_group_code?: string | null
          ffcv_season_code?: string | null
          ffcv_team_code?: string | null
          format: string
          id?: string
          name: string
          season: string
        }
        Update: {
          category_id?: string
          club_id?: string
          color?: string
          created_at?: string
          division?: string | null
          ffcv_competition_code?: string | null
          ffcv_group_code?: string | null
          ffcv_season_code?: string | null
          ffcv_team_code?: string | null
          format?: string
          id?: string
          name?: string
          season?: string
        }
        Relationships: [
          {
            foreignKeyName: "teams_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teams_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      training_attendance: {
        Row: {
          code: Database["public"]["Enums"]["attendance_code"]
          event_id: string
          id: string
          notes: string | null
          player_id: string
          recorded_at: string
          recorded_by: string
          updated_at: string
        }
        Insert: {
          code: Database["public"]["Enums"]["attendance_code"]
          event_id: string
          id?: string
          notes?: string | null
          player_id: string
          recorded_at?: string
          recorded_by: string
          updated_at?: string
        }
        Update: {
          code?: Database["public"]["Enums"]["attendance_code"]
          event_id?: string
          id?: string
          notes?: string | null
          player_id?: string
          recorded_at?: string
          recorded_by?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "training_attendance_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "training_attendance_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "training_attendance_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players_sporting"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "training_attendance_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      players_sporting: {
        Row: {
          club_id: string | null
          dorsal: number | null
          first_name: string | null
          foot: string | null
          id: string | null
          last_name: string | null
          position_main: string | null
          positions_secondary: string[] | null
        }
        Insert: {
          club_id?: string | null
          dorsal?: number | null
          first_name?: string | null
          foot?: string | null
          id?: string | null
          last_name?: string | null
          position_main?: string | null
          positions_secondary?: string[] | null
        }
        Update: {
          club_id?: string | null
          dorsal?: number | null
          first_name?: string | null
          foot?: string | null
          id?: string | null
          last_name?: string | null
          position_main?: string | null
          positions_secondary?: string[] | null
        }
        Relationships: [
          {
            foreignKeyName: "players_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      accept_pending_invitations: {
        Args: {
          p_accept_privacy?: boolean
          p_accept_terms?: boolean
          p_children?: Json
          p_clicked_token: string
          p_ip?: string
          p_medical?: Json
          p_user_agent?: string
        }
        Returns: number
      }
      account_deletion_holds: {
        Args: never
        Returns: {
          club_id: string
          club_name: string
          estado: string
          first_name: string
          hold_player_id: string
          last_name: string
        }[]
      }
      account_deletions_auth_pending: {
        Args: never
        Returns: {
          completed_at: string
          profile_id: string
          reason: string
          request_id: string
        }[]
      }
      account_deletions_due: {
        Args: never
        Returns: {
          due_reason: string
          profile_id: string
          request_id: string
        }[]
      }
      active_season_id: { Args: { p_club_id: string }; Returns: string }
      admin_update_staff_contact: {
        Args: {
          p_club_id: string
          p_contact_email: string
          p_phone: string
          p_target_profile_id: string
        }
        Returns: undefined
      }
      admin_update_staff_profile: {
        Args: {
          p_club_id: string
          p_full_name: string
          p_target_profile_id: string
        }
        Returns: undefined
      }
      admin_update_staff_role: {
        Args: {
          p_club_id: string
          p_new_role: string
          p_target_profile_id: string
        }
        Returns: undefined
      }
      apply_invitation_delivery_event: {
        Args: {
          p_at: string
          // `| null` A MANO: el generador escribe todos los argumentos como no nulos,
          // pero `p_detail text` SÍ acepta NULL y es el caso normal (un `delivered` no
          // trae motivo). Ojo: un `pnpm db:types` completo lo borra (ver PR #404).
          p_detail: string | null
          p_message_id: string
          p_state: string
        }
        Returns: number
      }
      apply_subscription_event: {
        Args: {
          p_app_user_id: string
          p_environment: string
          p_event_at: string
          p_event_id: string
          p_expires_at: string
          p_grace_period_expires_at: string
          p_payload: Json
          p_product_id: string
          p_rc_customer_id: string
          p_store: string
          p_store_transaction_id: string
          p_type: string
        }
        Returns: string
      }
      audit_get_conversation: {
        Args: { p_conversation_id: string; p_reason: string }
        Returns: {
          body: string
          message_id: string
          read_at: string
          sender_profile_id: string
          sent_at: string
        }[]
      }
      cancel_account_deletion: { Args: never; Returns: undefined }
      cancel_event: {
        Args: { p_event_id: string; p_reason?: string }
        Returns: undefined
      }
      category_kind_ordinal: { Args: { p_kind: string }; Returns: number }
      clone_session: {
        Args: {
          p_is_template: boolean
          p_session_date?: string
          p_source_id: string
          p_team_id?: string
          p_title?: string
        }
        Returns: string
      }
      club_evaluations_visible: {
        Args: { p_club_id: string }
        Returns: boolean
      }
      club_member_by_email: {
        Args: { p_club_id: string; p_email: string }
        Returns: {
          full_name: string
          membership_id: string
          profile_id: string
          role: string
        }[]
      }
      club_staff_login_emails: {
        Args: { p_club_id: string }
        Returns: {
          email: string
          membership_id: string
        }[]
      }
      club_pending_invitation_by_email: {
        Args: { p_club_id: string; p_email: string }
        Returns: {
          created_at: string
          invitation_id: string
          player_id: string
          role: string
        }[]
      }
      consent_document_type: {
        Args: { p_consent_type: Database["public"]["Enums"]["consent_type"] }
        Returns: Database["public"]["Enums"]["legal_document_type"]
      }
      current_legal_version: {
        Args: {
          p_club_id: string
          p_doc_type: Database["public"]["Enums"]["legal_document_type"]
        }
        Returns: number
      }
      current_user_email: { Args: never; Returns: string }
      decide_event_approval: {
        Args: { p_approve: boolean; p_event_id: string; p_reason?: string }
        Returns: Json
      }
      decide_player_erasure: {
        Args: { p_approve: boolean; p_reason?: string; p_request_id: string }
        Returns: string
      }
      development_report_shared_for_player: {
        Args: { p_player_id: string; p_season_id: string }
        Returns: boolean
      }
      development_report_shared_for_team: {
        Args: { p_season_id: string; p_team_id: string }
        Returns: boolean
      }
      family_conversation_recipients: {
        Args: { p_player_id: string }
        Returns: {
          conversation_id: string
          full_name: string
          kind: string
          profile_id: string
          staff_role: string
          team_id: string
          team_name: string
        }[]
      }
      family_start_conversation: {
        Args: { p_player_id: string; p_recipient_profile_id: string }
        Returns: string
      }
      finalize_account_deletion: {
        Args: { p_profile_id: string }
        Returns: string
      }
      finalize_active_season: {
        Args: { p_club_id: string; p_cutoff: string }
        Returns: string
      }
      get_legal_document_body: {
        Args: { p_legal_document_id: string }
        Returns: {
          body: string
          title: string
        }[]
      }
      get_my_phone: { Args: never; Returns: string }
      get_player_medical: {
        Args: { p_ip?: string; p_player_id: string; p_user_agent?: string }
        Returns: {
          allergies: string
          emergency_contact: string
          medical_conditions: string
          medication: string
        }[]
      }
      get_player_phone: {
        Args: { p_ip?: string; p_player_id: string; p_user_agent?: string }
        Returns: string
      }
      get_player_tutors_contact: {
        Args: { p_ip?: string; p_player_id: string; p_user_agent?: string }
        Returns: {
          email: string
          full_name: string
          phone: string
          relation: string
          tutor_profile_id: string
        }[]
      }
      get_public_club_by_slug: {
        Args: { p_slug: string }
        Returns: {
          id: string
          logo_path: string
          name: string
          slug: string
        }[]
      }
      get_tutor_consent_options: {
        Args: { p_club_id: string }
        Returns: {
          consent_type: Database["public"]["Enums"]["consent_type"]
          current_document_id: string
          current_document_title: string
          decided_at: string
          player_id: string
          player_name: string
          signed_document_id: string
          signed_document_title: string
          state: string
        }[]
      }
      get_tutor_consents: {
        Args: { p_club_id: string }
        Returns: {
          accepted_at: string
          consent_type: Database["public"]["Enums"]["consent_type"]
          granted: boolean
          legal_document_id: string
          player_id: string
          player_name: string
          title: string
        }[]
      }
      grant_player_consent: {
        Args: {
          p_consent_type: Database["public"]["Enums"]["consent_type"]
          p_ip?: string
          p_legal_document_id: string
          p_player_id: string
          p_user_agent?: string
        }
        Returns: undefined
      }
      has_paid_access: { Args: never; Returns: boolean }
      invite_player_self: {
        Args: { p_email: string; p_player_id: string }
        Returns: {
          email: string
          id: string
          token: string
        }[]
      }
      invite_spectator: {
        Args: { p_email: string; p_player_id: string }
        Returns: {
          email: string
          id: string
          token: string
        }[]
      }
      is_promotion_target_superior: {
        Args: { p_event_id: string; p_player_id: string }
        Returns: boolean
      }
      is_reserved_slug: { Args: { p_slug: string }; Returns: boolean }
      is_spectator: { Args: never; Returns: boolean }
      is_spectator_of_club: { Args: { p_club_id: string }; Returns: boolean }
      is_spectator_of_event_club: {
        Args: { p_event_id: string }
        Returns: boolean
      }
      is_spectator_of_player: {
        Args: { p_player_id: string }
        Returns: boolean
      }
      is_spectator_of_players_club: {
        Args: { p_player_id: string }
        Returns: boolean
      }
      is_spectator_of_team: { Args: { p_team_id: string }; Returns: boolean }
      is_superadmin: { Args: never; Returns: boolean }
      list_player_spectators: {
        Args: { p_player_id: string }
        Returns: {
          created_at: string
          email: string
          full_name: string
          spectator_profile_id: string
        }[]
      }
      list_public_clubs: {
        Args: never
        Returns: {
          id: string
          logo_path: string
          name: string
          slug: string
        }[]
      }
      mark_holiday: {
        Args: { p_club_id: string; p_date: string; p_reason: string }
        Returns: Json
      }
      match_assert_event: {
        Args: { p_event_id: string }
        Returns: {
          all_day: boolean
          approval_status: string | null
          approved_at: string | null
          approved_by: string | null
          cancellation_reason: string | null
          cancellation_source: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          cancelled_holiday_id: string | null
          category_id: string | null
          club_id: string
          created_at: string
          created_by: string
          ends_at: string | null
          ffcv_match_code: string | null
          ffcv_round: number | null
          id: string
          location_address: string | null
          location_name: string | null
          notes: string | null
          opponent_name: string | null
          parent_event_id: string | null
          recurrence_rule: Json | null
          rejection_reason: string | null
          round: number | null
          starts_at: string
          team_id: string | null
          title: string
          tournament_id: string | null
          type: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "events"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      match_assert_player_in_team: {
        Args: {
          p_event: Database["public"]["Tables"]["events"]["Row"]
          p_player_id: string
        }
        Returns: undefined
      }
      membership_role_is_high: { Args: { p_role: string }; Returns: boolean }
      move_session_task: {
        Args: { p_dest_ids: string[]; p_task_id: string; p_to_block_id: string }
        Returns: undefined
      }
      move_team_staff: {
        Args: {
          p_source_id: string
          p_staff_role: string
          p_target_team_id: string
        }
        Returns: undefined
      }
      my_account_deletion_status: {
        Args: never
        Returns: {
          deadline_at: string
          pending_players: number
          request_id: string
          requested_at: string
        }[]
      }
      my_removed_memberships: {
        Args: never
        Returns: {
          club_id: string
          club_name: string
          club_slug: string
          left_at: string
        }[]
      }
      my_subscription_status: {
        Args: never
        Returns: {
          access_until: string
          billing_issue: boolean
          has_access: boolean
          requires_subscription: boolean
          state: string
        }[]
      }
      notify_subscription_expiring: {
        Args: { p_days?: number }
        Returns: number
      }
      open_next_season: { Args: { p_club_id: string }; Returns: string }
      physically_erase_player: {
        Args: { p_player_id: string }
        Returns: undefined
      }
      place_players_in_upcoming: {
        Args: {
          p_club_id: string
          p_dest_team_id: string
          p_player_ids: string[]
        }
        Returns: number
      }
      platform_change_club_admin: {
        Args: { p_club_id: string; p_new_email: string }
        Returns: {
          email: string
          invitation_id: string
          token: string
        }[]
      }
      platform_club_breakdown: {
        Args: never
        Returns: {
          admin_club: number
          club_id: string
          club_name: string
          coordinador: number
          delegado: number
          director: number
          entrenador_principal: number
          equipos: number
          familiares: number
          jugadores: number
          preparador_fisico: number
          seguidores: number
          segundo_entrenador: number
        }[]
      }
      platform_club_metrics: {
        Args: never
        Returns: {
          admin_club: number
          club_id: string
          club_name: string
          coordinador: number
          director: number
          entrenador_ayudante: number
          entrenador_principal: number
          jugador: number
          members_total: number
          pending_invitations: number
          players: number
        }[]
      }
      platform_create_club: {
        Args: { p_locale?: string; p_name: string; p_slug: string }
        Returns: string
      }
      platform_invite_club_admin: {
        Args: { p_club_id: string; p_email: string }
        Returns: {
          email: string
          id: string
          token: string
        }[]
      }
      platform_list_clubs: {
        Args: never
        Returns: {
          created_at: string
          has_admin: boolean
          has_owner: boolean
          id: string
          locale: string
          logo_path: string
          name: string
          owner_name: string
          owner_profile_id: string
          slug: string
        }[]
      }
      platform_propose_slug: { Args: { p_name: string }; Returns: string }
      player_email_relation_conflict: {
        Args: {
          p_email: string
          p_exclude_invitation?: string
          p_player_id: string
          p_relation: string
        }
        Returns: boolean
      }
      player_has_other_tutor: {
        Args: { p_player_id: string; p_profile_id: string }
        Returns: boolean
      }
      player_is_minor: { Args: { p_player_id: string }; Returns: boolean }
      player_photo_visible: { Args: { p_player_id: string }; Returns: boolean }
      player_promoted_to_event: {
        Args: { p_event_id: string; p_player_id: string }
        Returns: boolean
      }
      player_self_account_status: {
        Args: { p_player_id: string }
        Returns: string
      }
      player_self_invite_blocker: {
        Args: { p_player_id: string }
        Returns: string
      }
      preview_account_deletion: {
        Args: never
        Returns: {
          club_id: string
          club_name: string
          first_name: string
          last_name: string
          player_id: string
        }[]
      }
      profile_is_club_owner: {
        Args: { p_club_id: string; p_profile_id: string }
        Returns: boolean
      }
      profile_is_minor: { Args: { p_profile_id: string }; Returns: boolean }
      profile_is_staff_of_club: {
        Args: { p_club_id: string; p_profile_id: string }
        Returns: boolean
      }
      promotion_candidates: {
        Args: { p_event_id: string }
        Returns: {
          base_category_name: string
          base_team_name: string
          dorsal: number
          first_name: string
          last_name: string
          player_id: string
        }[]
      }
      promotion_conflicts: {
        Args: { p_event_id: string; p_player_id: string }
        Returns: {
          ends_at: string
          event_id: string
          source: string
          starts_at: string
          team_name: string
          title: string
        }[]
      }
      publish_campaign: {
        Args: { p_period: string; p_season_id: string }
        Returns: {
          player_id: string
        }[]
      }
      publish_legal_document: {
        Args: {
          p_body: string
          p_club_id: string
          p_doc_type: Database["public"]["Enums"]["legal_document_type"]
        }
        Returns: {
          published: boolean
          version: number
        }[]
      }
      purge_invite_accept_attempts: { Args: never; Returns: number }
      purge_password_recovery_attempts: { Args: never; Returns: number }
      reconcile_subscription_entitlement: {
        Args: {
          p_billing_issue_at: string
          p_expires_at: string
          p_grace_period_expires_at: string
          p_product_id?: string
          p_profile_id: string
          p_rc_customer_id?: string
          p_store?: string
          p_store_transaction_id?: string
        }
        Returns: string
      }
      record_data_export: {
        Args: { p_ip?: string; p_player_id: string; p_user_agent?: string }
        Returns: undefined
      }
      record_season_reconsent: {
        Args: {
          p_accept_privacy?: boolean
          p_accept_terms?: boolean
          p_children?: Json
          p_club_id: string
          p_ip?: string
          p_user_agent?: string
        }
        Returns: undefined
      }
      register_expo_push_token: {
        Args: { p_device_info?: string; p_platform?: string; p_token: string }
        Returns: undefined
      }
      register_invite_accept_attempt: {
        Args: { p_ip?: unknown; p_token: string }
        Returns: {
          decision: string
          retry_after_seconds: number
        }[]
      }
      register_password_recovery_attempt: {
        Args: { p_email: string; p_ip?: unknown }
        Returns: {
          decision: string
          retry_after_seconds: number
        }[]
      }
      remove_spectator: {
        Args: { p_player_id: string; p_spectator_profile_id: string }
        Returns: undefined
      }
      reorder_session_block_plays: {
        Args: { p_block_id: string; p_play_ids: string[] }
        Returns: undefined
      }
      reorder_session_blocks: {
        Args: { p_block_ids: string[]; p_session_id: string }
        Returns: undefined
      }
      reorder_session_tasks: {
        Args: { p_block_id: string; p_task_ids: string[] }
        Returns: undefined
      }
      replace_play_with_proposal: {
        Args: { p_proposal_id: string }
        Returns: {
          original_id: string
          play_name: string
          proposal_owner_id: string
        }[]
      }
      request_account_deletion: {
        Args: { p_reason?: string }
        Returns: {
          blocking_players: number
          request_id: string
        }[]
      }
      request_player_erasure: {
        Args: { p_player_id: string; p_reason?: string }
        Returns: string
      }
      requires_subscription: {
        Args: { p_profile_id: string }
        Returns: boolean
      }
      revoke_player_consent: {
        Args: {
          p_consent_type: Database["public"]["Enums"]["consent_type"]
          p_ip?: string
          p_player_id: string
          p_user_agent?: string
        }
        Returns: undefined
      }
      revoke_player_self_account: {
        Args: { p_player_id: string }
        Returns: string
      }
      revoke_player_self_account_apply: {
        Args: { p_player_id: string }
        Returns: string
      }
      seed_club_legal_documents: {
        Args: { p_club_id: string }
        Returns: undefined
      }
      seed_standard_categories: { Args: { p_club_id: string }; Returns: number }
      session_exercise_meta: {
        Args: { p_session_id: string }
        Returns: {
          exercise_id: string
          name: string
          tactical_objectives: string[]
          technical_objectives: string[]
        }[]
      }
      set_club_color: {
        Args: { p_club_id: string; p_color: string }
        Returns: undefined
      }
      set_club_logo: {
        Args: { p_club_id: string; p_path: string }
        Returns: undefined
      }
      set_membership_left: {
        Args: {
          p_club_id: string
          p_left_at: string
          p_reason: string
          p_target_profile_id: string
        }
        Returns: string
      }
      set_player_left_club: {
        Args: {
          p_club_id: string
          p_left_at: string
          p_player_id: string
          p_reason: string
        }
        Returns: string
      }
      set_player_medical: {
        Args: {
          p_allergies: string
          p_emergency_contact: string
          p_medical_conditions: string
          p_medication: string
          p_player_id: string
        }
        Returns: undefined
      }
      set_player_photo: {
        Args: { p_path: string; p_player_id: string }
        Returns: undefined
      }
      set_session_shared: {
        Args: { p_session_id: string; p_shared: boolean }
        Returns: undefined
      }
      staff_conversation_directory: {
        Args: { p_club_id: string }
        Returns: {
          full_name: string
          profile_id: string
          role: string
        }[]
      }
      staff_conversation_players: {
        Args: { p_club_id: string }
        Returns: {
          first_name: string
          id: string
          last_name: string
        }[]
      }
      subscription_access_state: {
        Args: { p_profile_id: string }
        Returns: string
      }
      subscription_grants_access: {
        Args: { p_profile_id: string }
        Returns: boolean
      }
      subscription_reconcile_candidates: {
        Args: { p_limit?: number; p_soon_days?: number; p_stale_days?: number }
        Returns: {
          access_until: string
          app_user_id: string
          billing_issue: boolean
          priority: string
          profile_id: string
          rc_customer_id: string
          reconciled_at: string
        }[]
      }
      subscription_wall_mirror: {
        Args: never
        Returns: {
          access_until: string
          clubs: string
          full_name: string
          hijos: number
          profile_id: string
          roles: string
          sigue: number
          state: string
          ultimo_evento_at: string
          would_be_denied: boolean
        }[]
      }
      team_chat_member_profile_ids: {
        Args: { p_team_id: string }
        Returns: string[]
      }
      team_chat_member_roles: {
        Args: { p_team_id: string }
        Returns: {
          audience: string
          profile_id: string
        }[]
      }
      team_chat_unread_counts: {
        Args: never
        Returns: {
          team_conversation_id: string
          unread: number
        }[]
      }
      team_club_id: { Args: { p_team_id: string }; Returns: string }
      tutor_needs_reconsent: { Args: { p_club_id: string }; Returns: boolean }
      unaccent: { Args: { "": string }; Returns: string }
      uncancel_event: { Args: { p_event_id: string }; Returns: undefined }
      unmark_holiday: { Args: { p_holiday_id: string }; Returns: Json }
      unplace_player_from_upcoming: {
        Args: { p_club_id: string; p_player_id: string; p_team_id: string }
        Returns: number
      }
      user_active_team_for_staff: {
        Args: { p_club_id: string }
        Returns: string
      }
      user_belongs_to_event_club: {
        Args: { p_event_id: string }
        Returns: boolean
      }
      user_belongs_to_team_club: {
        Args: { p_team_id: string }
        Returns: boolean
      }
      user_can_access_player_contact: {
        Args: { p_player_id: string }
        Returns: boolean
      }
      user_can_access_player_medical: {
        Args: { p_player_id: string }
        Returns: boolean
      }
      user_can_access_player_notes: {
        Args: { p_player_id: string }
        Returns: boolean
      }
      user_can_approve_plays: { Args: { p_club_id: string }; Returns: boolean }
      user_can_create_coach_formations: {
        Args: { p_club_id: string }
        Returns: boolean
      }
      user_can_create_development_reports: {
        Args: { p_team_id: string }
        Returns: boolean
      }
      user_can_create_exercises: {
        Args: { p_club_id: string }
        Returns: boolean
      }
      user_can_create_plays: { Args: { p_club_id: string }; Returns: boolean }
      user_can_create_sessions: {
        Args: { p_club_id: string }
        Returns: boolean
      }
      user_can_edit_session: {
        Args: { p_session_id: string }
        Returns: boolean
      }
      user_can_manage_callup: { Args: { p_event_id: string }; Returns: boolean }
      user_can_manage_event: {
        Args: { p_club_id: string; p_team_id: string }
        Returns: boolean
      }
      user_can_manage_lineup: { Args: { p_event_id: string }; Returns: boolean }
      user_can_open_conversation_with: {
        Args: { p_player_id: string }
        Returns: boolean
      }
      user_can_post_team_chat: { Args: { p_team_id: string }; Returns: boolean }
      user_can_post_team_chat_by_conversation: {
        Args: { p_conversation_id: string }
        Returns: boolean
      }
      user_can_publish_methodology: {
        Args: { p_club_id: string }
        Returns: boolean
      }
      user_can_record_attendance: {
        Args: { p_event_id: string }
        Returns: boolean
      }
      user_can_record_match: { Args: { p_event_id: string }; Returns: boolean }
      user_can_see_player: { Args: { p_player_id: string }; Returns: boolean }
      user_can_see_session: { Args: { p_session_id: string }; Returns: boolean }
      user_can_see_shared_lineup: {
        Args: { p_event_id: string }
        Returns: boolean
      }
      user_can_see_team_report_via_published: {
        Args: { p_team_report_id: string }
        Returns: boolean
      }
      user_coordinates_team: { Args: { p_team_id: string }; Returns: boolean }
      user_has_medical_consent_read: {
        Args: { p_player_id: string }
        Returns: boolean
      }
      user_has_medical_consent_write: {
        Args: { p_player_id: string }
        Returns: boolean
      }
      user_is_account_of_player: {
        Args: { p_player_id: string }
        Returns: boolean
      }
      user_is_admin_or_director: {
        Args: { p_club_id: string }
        Returns: boolean
      }
      user_is_club_owner: { Args: { p_club_id: string }; Returns: boolean }
      user_is_conversation_participant: {
        Args: { p_conversation_id: string }
        Returns: boolean
      }
      user_is_player_self: { Args: { p_player_id: string }; Returns: boolean }
      user_is_principal_of_assistant_team: {
        Args: { p_membership_id: string }
        Returns: boolean
      }
      user_is_principal_of_team: {
        Args: { p_team_id: string }
        Returns: boolean
      }
      user_is_staff_conversation_participant: {
        Args: { p_conversation_id: string }
        Returns: boolean
      }
      user_is_staff_of_club: { Args: { p_club_id: string }; Returns: boolean }
      user_is_staff_of_team: { Args: { p_team_id: string }; Returns: boolean }
      user_is_team_chat_member: {
        Args: { p_team_id: string }
        Returns: boolean
      }
      user_is_team_chat_member_by_conversation: {
        Args: { p_conversation_id: string }
        Returns: boolean
      }
      user_is_team_member_account: {
        Args: { p_team_id: string }
        Returns: boolean
      }
      user_is_team_staff: { Args: { p_team_id: string }; Returns: boolean }
      user_is_tutor_of_player: {
        Args: { p_player_id: string }
        Returns: boolean
      }
      user_manages_player: { Args: { p_player_id: string }; Returns: boolean }
      user_manages_player_sensitive: {
        Args: { p_player_id: string }
        Returns: boolean
      }
      user_owns_player_account: {
        Args: { p_player_id: string }
        Returns: boolean
      }
      user_role_in_club: { Args: { p_club_id: string }; Returns: string }
      user_team_ids_in_club: { Args: { p_club_id: string }; Returns: string[] }
      user_unread_conversations_count: { Args: never; Returns: number }
      user_wants_notification: {
        Args: {
          p_channel: Database["public"]["Enums"]["notification_channel"]
          p_type: Database["public"]["Enums"]["notification_type"]
          p_user_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      attendance_code:
        | "presente"
        | "ausente"
        | "ausente_con_aviso"
        | "entreno_diferenciado"
        | "lesionado"
        | "enfermo"
        | "partido_oficial"
        | "viaje"
        | "sancionado"
        | "descanso"
      callup_decision_kind: "called_up" | "discarded"
      callup_response_status: "yes" | "maybe" | "no"
      consent_type:
        | "privacy_policy"
        | "terms_conditions"
        | "image_internal"
        | "image_social"
        | "medical_data_processing"
      legal_document_type:
        | "privacy_policy"
        | "terms_conditions"
        | "image_internal"
        | "image_social"
        | "medical_informed_consent"
      notification_channel: "in_app" | "push" | "email"
      notification_status: "pending" | "sent" | "failed" | "skipped"
      notification_type:
        | "match_callup_reminder"
        | "attendance_pending_reminder"
        | "new_message"
        | "new_announcement"
        | "callup_published"
        | "training_reminder"
        | "callup_updated"
        | "exercise_rejected"
        | "play_published"
        | "event_updated"
        | "development_report_published"
        | "evaluation_campaign_launched"
        | "play_approved"
        | "play_rejected"
        | "play_updated"
        | "player_promoted"
        | "goal"
        | "training_cancelled"
        | "training_reinstated"
        | "training_approval_requested"
        | "training_approved"
        | "training_rejected"
        | "erasure_requested"
        | "coach_invitation_accepted"
        | "account_deletion_requested"
        | "account_deletion_completed"
        | "tutor_unlinked"
        | "subscription_expiring"
        | "image_consent_revoked"
        | "ffcv_sanction_new"
      transport_mode: "club" | "individual" | "mixed"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      attendance_code: [
        "presente",
        "ausente",
        "ausente_con_aviso",
        "entreno_diferenciado",
        "lesionado",
        "enfermo",
        "partido_oficial",
        "viaje",
        "sancionado",
        "descanso",
      ],
      callup_decision_kind: ["called_up", "discarded"],
      callup_response_status: ["yes", "maybe", "no"],
      consent_type: [
        "privacy_policy",
        "terms_conditions",
        "image_internal",
        "image_social",
        "medical_data_processing",
      ],
      legal_document_type: [
        "privacy_policy",
        "terms_conditions",
        "image_internal",
        "image_social",
        "medical_informed_consent",
      ],
      notification_channel: ["in_app", "push", "email"],
      notification_status: ["pending", "sent", "failed", "skipped"],
      notification_type: [
        "match_callup_reminder",
        "attendance_pending_reminder",
        "new_message",
        "new_announcement",
        "callup_published",
        "training_reminder",
        "callup_updated",
        "exercise_rejected",
        "play_published",
        "event_updated",
        "development_report_published",
        "evaluation_campaign_launched",
        "play_approved",
        "play_rejected",
        "play_updated",
        "player_promoted",
        "goal",
        "training_cancelled",
        "training_reinstated",
        "training_approval_requested",
        "training_approved",
        "training_rejected",
        "erasure_requested",
        "coach_invitation_accepted",
        "account_deletion_requested",
        "account_deletion_completed",
        "tutor_unlinked",
        "subscription_expiring",
        "image_consent_revoked",
        "ffcv_sanction_new",
      ],
      transport_mode: ["club", "individual", "mixed"],
    },
  },
} as const
