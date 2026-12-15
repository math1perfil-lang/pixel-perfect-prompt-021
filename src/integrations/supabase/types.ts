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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      activities: {
        Row: {
          accessible: boolean | null
          address: string | null
          best_periods: string[]
          category_id: string | null
          city: string
          cover_image_url: string | null
          created_at: string
          created_by: string | null
          crowd: string
          description: string | null
          duration_max_minutes: number
          duration_min_minutes: number
          energy: string
          external_url: string | null
          family_friendly: boolean
          group_friendly: boolean
          group_key: string
          id: string
          indoor: boolean
          is_active: boolean
          is_demo: boolean
          is_sponsored: boolean
          is_verified: boolean
          last_verified_at: string | null
          lat: number | null
          lng: number | null
          neighborhood: string | null
          price_is_estimate: boolean
          price_level: number | null
          price_max: number | null
          price_min: number | null
          solo_friendly: boolean
          source_id: string | null
          state: string
          title: string
          updated_at: string
          vibe_tags: string[]
        }
        ComputedFields: never
        Insert: {
          accessible?: boolean | null
          address?: string | null
          best_periods?: string[]
          category_id?: string | null
          city?: string
          cover_image_url?: string | null
          created_at?: string
          created_by?: string | null
          crowd?: string
          description?: string | null
          duration_max_minutes?: number
          duration_min_minutes?: number
          energy?: string
          external_url?: string | null
          family_friendly?: boolean
          group_friendly?: boolean
          group_key: string
          id?: string
          indoor?: boolean
          is_active?: boolean
          is_demo?: boolean
          is_sponsored?: boolean
          is_verified?: boolean
          last_verified_at?: string | null
          lat?: number | null
          lng?: number | null
          neighborhood?: string | null
          price_is_estimate?: boolean
          price_level?: number | null
          price_max?: number | null
          price_min?: number | null
          solo_friendly?: boolean
          source_id?: string | null
          state?: string
          title: string
          updated_at?: string
          vibe_tags?: string[]
        }
        Update: {
          accessible?: boolean | null
          address?: string | null
          best_periods?: string[]
          category_id?: string | null
          city?: string
          cover_image_url?: string | null
          created_at?: string
          created_by?: string | null
          crowd?: string
          description?: string | null
          duration_max_minutes?: number
          duration_min_minutes?: number
          energy?: string
          external_url?: string | null
          family_friendly?: boolean
          group_friendly?: boolean
          group_key?: string
          id?: string
          indoor?: boolean
          is_active?: boolean
          is_demo?: boolean
          is_sponsored?: boolean
          is_verified?: boolean
          last_verified_at?: string | null
          lat?: number | null
          lng?: number | null
          neighborhood?: string | null
          price_is_estimate?: boolean
          price_level?: number | null
          price_max?: number | null
          price_min?: number | null
          solo_friendly?: boolean
          source_id?: string | null
          state?: string
          title?: string
          updated_at?: string
          vibe_tags?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "activities_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "activity_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activities_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "data_sources"
            referencedColumns: ["id"]
          },
        ]
      }
      activity_categories: {
        Row: {
          group_key: string
          id: string
          is_active: boolean
          name: string
          slug: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          group_key: string
          id?: string
          is_active?: boolean
          name: string
          slug: string
          sort_order?: number
        }
        Update: {
          group_key?: string
          id?: string
          is_active?: boolean
          name?: string
          slug?: string
          sort_order?: number
        }
        Relationships: []
      }
      activity_images: {
        Row: {
          activity_id: string
          caption: string | null
          created_at: string
          id: string
          sort_order: number
          url: string
        }
        ComputedFields: never
        Insert: {
          activity_id: string
          caption?: string | null
          created_at?: string
          id?: string
          sort_order?: number
          url: string
        }
        Update: {
          activity_id?: string
          caption?: string | null
          created_at?: string
          id?: string
          sort_order?: number
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_images_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "activities"
            referencedColumns: ["id"]
          },
        ]
      }
      activity_interactions: {
        Row: {
          activity_id: string
          context: string | null
          created_at: string
          id: string
          kind: Database["public"]["Enums"]["interaction_kind"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          activity_id: string
          context?: string | null
          created_at?: string
          id?: string
          kind: Database["public"]["Enums"]["interaction_kind"]
          user_id?: string
        }
        Update: {
          activity_id?: string
          context?: string | null
          created_at?: string
          id?: string
          kind?: Database["public"]["Enums"]["interaction_kind"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_interactions_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "activities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_interactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      activity_opening_hours: {
        Row: {
          activity_id: string
          closes: string
          created_at: string
          id: string
          is_verified: boolean
          opens: string
          weekday: number
        }
        ComputedFields: never
        Insert: {
          activity_id: string
          closes: string
          created_at?: string
          id?: string
          is_verified?: boolean
          opens: string
          weekday: number
        }
        Update: {
          activity_id?: string
          closes?: string
          created_at?: string
          id?: string
          is_verified?: boolean
          opens?: string
          weekday?: number
        }
        Relationships: [
          {
            foreignKeyName: "activity_opening_hours_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "activities"
            referencedColumns: ["id"]
          },
        ]
      }
      completed_experiences: {
        Row: {
          activity_id: string | null
          completed_at: string
          created_at: string
          group_key: string | null
          highlight: string | null
          id: string
          is_favorite: boolean
          notes: string | null
          rating: number | null
          spent: number | null
          title: string
          updated_at: string
          user_id: string
          would_recommend: boolean | null
          would_repeat: boolean | null
        }
        ComputedFields: never
        Insert: {
          activity_id?: string | null
          completed_at?: string
          created_at?: string
          group_key?: string | null
          highlight?: string | null
          id?: string
          is_favorite?: boolean
          notes?: string | null
          rating?: number | null
          spent?: number | null
          title: string
          updated_at?: string
          user_id?: string
          would_recommend?: boolean | null
          would_repeat?: boolean | null
        }
        Update: {
          activity_id?: string | null
          completed_at?: string
          created_at?: string
          group_key?: string | null
          highlight?: string | null
          id?: string
          is_favorite?: boolean
          notes?: string | null
          rating?: number | null
          spent?: number | null
          title?: string
          updated_at?: string
          user_id?: string
          would_recommend?: boolean | null
          would_repeat?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "completed_experiences_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "activities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "completed_experiences_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_members: {
        Row: {
          conversation_id: string
          joined_at: string
          last_read_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          joined_at?: string
          last_read_at?: string
          user_id: string
        }
        Update: {
          conversation_id?: string
          joined_at?: string
          last_read_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_members_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_messages: {
        Row: {
          body: string | null
          conversation_id: string
          created_at: string
          id: string
          sender_id: string
          share_kind: string | null
          share_payload: Json | null
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          conversation_id: string
          created_at?: string
          id?: string
          sender_id: string
          share_kind?: string | null
          share_payload?: Json | null
        }
        Update: {
          body?: string | null
          conversation_id?: string
          created_at?: string
          id?: string
          sender_id?: string
          share_kind?: string | null
          share_payload?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "conversation_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          is_group: boolean
          title: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_group?: boolean
          title?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_group?: boolean
          title?: string | null
        }
        Relationships: []
      }
      data_sources: {
        Row: {
          created_at: string
          id: string
          kind: string
          last_updated_at: string
          name: string
          notes: string | null
          url: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind?: string
          last_updated_at?: string
          name: string
          notes?: string | null
          url?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          last_updated_at?: string
          name?: string
          notes?: string | null
          url?: string | null
        }
        Relationships: []
      }
      dm_messages: {
        Row: {
          body: string | null
          created_at: string
          id: string
          sender_id: string
          share_kind: string | null
          share_payload: Json | null
          thread_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          sender_id: string
          share_kind?: string | null
          share_payload?: Json | null
          thread_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          sender_id?: string
          share_kind?: string | null
          share_payload?: Json | null
          thread_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dm_messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "dm_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      dm_reads: {
        Row: {
          last_read_at: string
          thread_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          last_read_at?: string
          thread_id: string
          user_id: string
        }
        Update: {
          last_read_at?: string
          thread_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dm_reads_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "dm_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      dm_threads: {
        Row: {
          created_at: string
          id: string
          user_a: string
          user_b: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          user_a: string
          user_b: string
        }
        Update: {
          created_at?: string
          id?: string
          user_a?: string
          user_b?: string
        }
        Relationships: []
      }
      events: {
        Row: {
          address: string | null
          category_id: string | null
          city: string
          created_at: string
          created_by: string | null
          description: string | null
          ends_at: string | null
          external_url: string | null
          group_key: string
          id: string
          image_url: string | null
          is_active: boolean
          is_demo: boolean
          is_free: boolean
          is_verified: boolean
          lat: number | null
          lng: number | null
          price_max: number | null
          price_min: number | null
          publish_until: string | null
          source_id: string | null
          starts_at: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          category_id?: string | null
          city?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          ends_at?: string | null
          external_url?: string | null
          group_key?: string
          id?: string
          image_url?: string | null
          is_active?: boolean
          is_demo?: boolean
          is_free?: boolean
          is_verified?: boolean
          lat?: number | null
          lng?: number | null
          price_max?: number | null
          price_min?: number | null
          publish_until?: string | null
          source_id?: string | null
          starts_at: string
          title: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          category_id?: string | null
          city?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          ends_at?: string | null
          external_url?: string | null
          group_key?: string
          id?: string
          image_url?: string | null
          is_active?: boolean
          is_demo?: boolean
          is_free?: boolean
          is_verified?: boolean
          lat?: number | null
          lng?: number | null
          price_max?: number | null
          price_min?: number | null
          publish_until?: string | null
          source_id?: string | null
          starts_at?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "events_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "activity_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "data_sources"
            referencedColumns: ["id"]
          },
        ]
      }
      favorite_places: {
        Row: {
          address: string | null
          created_at: string
          group_key: string | null
          id: string
          maps_url: string | null
          name: string
          photo_name: string | null
          place_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          created_at?: string
          group_key?: string | null
          id?: string
          maps_url?: string | null
          name: string
          photo_name?: string | null
          place_id: string
          user_id?: string
        }
        Update: {
          address?: string | null
          created_at?: string
          group_key?: string | null
          id?: string
          maps_url?: string | null
          name?: string
          photo_name?: string | null
          place_id?: string
          user_id?: string
        }
        Relationships: []
      }
      itinerary_items: {
        Row: {
          activity_id: string | null
          created_at: string
          day_date: string
          estimated_cost: number | null
          id: string
          itinerary_id: string
          label: string
          notes: string | null
          sort_order: number
          start_time: string | null
          travel_minutes: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          activity_id?: string | null
          created_at?: string
          day_date: string
          estimated_cost?: number | null
          id?: string
          itinerary_id: string
          label: string
          notes?: string | null
          sort_order?: number
          start_time?: string | null
          travel_minutes?: number | null
          user_id?: string
        }
        Update: {
          activity_id?: string | null
          created_at?: string
          day_date?: string
          estimated_cost?: number | null
          id?: string
          itinerary_id?: string
          label?: string
          notes?: string | null
          sort_order?: number
          start_time?: string | null
          travel_minutes?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "itinerary_items_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "activities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "itinerary_items_itinerary_id_fkey"
            columns: ["itinerary_id"]
            isOneToOne: false
            referencedRelation: "personal_itineraries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "itinerary_items_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      leisure_budgets: {
        Row: {
          amount: number
          created_at: string
          group_key: string
          id: string
          period: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          group_key?: string
          id?: string
          period: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          amount?: number
          created_at?: string
          group_key?: string
          id?: string
          period?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "leisure_budgets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          id: string
          kind: string
          link: string | null
          read_at: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          kind: string
          link?: string | null
          read_at?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          kind?: string
          link?: string | null
          read_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      personal_itineraries: {
        Row: {
          created_at: string
          deleted_at: string | null
          end_date: string
          free_days: string[]
          id: string
          is_public: boolean
          kind: string
          notes: string | null
          people_count: number
          start_date: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_at?: string | null
          end_date: string
          free_days?: string[]
          id?: string
          is_public?: boolean
          kind?: string
          notes?: string | null
          people_count?: number
          start_date: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          end_date?: string
          free_days?: string[]
          id?: string
          is_public?: boolean
          kind?: string
          notes?: string | null
          people_count?: number
          start_date?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "personal_itineraries_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          allow_invites: boolean
          avatar_url: string | null
          birth_date: string | null
          city: string | null
          created_at: string
          deleted_at: string | null
          full_name: string | null
          id: string
          is_active: boolean
          is_public: boolean
          location_consent: boolean
          onboarding_completed: boolean
          plan: string
          share_activities: boolean
          share_availability: boolean
          share_favorites: boolean
          state: string | null
          terms_accepted_at: string | null
          tribe_visible: boolean
          updated_at: string
          username: string | null
        }
        ComputedFields: never
        Insert: {
          allow_invites?: boolean
          avatar_url?: string | null
          birth_date?: string | null
          city?: string | null
          created_at?: string
          deleted_at?: string | null
          full_name?: string | null
          id: string
          is_active?: boolean
          is_public?: boolean
          location_consent?: boolean
          onboarding_completed?: boolean
          plan?: string
          share_activities?: boolean
          share_availability?: boolean
          share_favorites?: boolean
          state?: string | null
          terms_accepted_at?: string | null
          tribe_visible?: boolean
          updated_at?: string
          username?: string | null
        }
        Update: {
          allow_invites?: boolean
          avatar_url?: string | null
          birth_date?: string | null
          city?: string | null
          created_at?: string
          deleted_at?: string | null
          full_name?: string | null
          id?: string
          is_active?: boolean
          is_public?: boolean
          location_consent?: boolean
          onboarding_completed?: boolean
          plan?: string
          share_activities?: boolean
          share_availability?: boolean
          share_favorites?: boolean
          state?: string | null
          terms_accepted_at?: string | null
          tribe_visible?: boolean
          updated_at?: string
          username?: string | null
        }
        Relationships: []
      }
      recommendation_logs: {
        Row: {
          accepted: boolean | null
          activity_id: string | null
          created_at: string
          id: string
          reasons: string[]
          score: number | null
          surface: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          accepted?: boolean | null
          activity_id?: string | null
          created_at?: string
          id?: string
          reasons?: string[]
          score?: number | null
          surface: string
          user_id?: string
        }
        Update: {
          accepted?: boolean | null
          activity_id?: string | null
          created_at?: string
          id?: string
          reasons?: string[]
          score?: number | null
          surface?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "recommendation_logs_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "activities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recommendation_logs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      recommendation_weights: {
        Row: {
          key: string
          label: string
          updated_at: string
          weight: number
        }
        ComputedFields: never
        Insert: {
          key: string
          label: string
          updated_at?: string
          weight: number
        }
        Update: {
          key?: string
          label?: string
          updated_at?: string
          weight?: number
        }
        Relationships: []
      }
      role_invites: {
        Row: {
          created_at: string
          ends_at: string | null
          group_id: string
          id: string
          maps_url: string | null
          message: string | null
          place_address: string | null
          place_group: string | null
          place_id: string | null
          place_name: string
          recipient_id: string
          responded_at: string | null
          sender_id: string
          starts_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ends_at?: string | null
          group_id?: string
          id?: string
          maps_url?: string | null
          message?: string | null
          place_address?: string | null
          place_group?: string | null
          place_id?: string | null
          place_name: string
          recipient_id: string
          responded_at?: string | null
          sender_id: string
          starts_at?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          ends_at?: string | null
          group_id?: string
          id?: string
          maps_url?: string | null
          message?: string | null
          place_address?: string | null
          place_group?: string | null
          place_id?: string | null
          place_name?: string
          recipient_id?: string
          responded_at?: string | null
          sender_id?: string
          starts_at?: string | null
          status?: string
        }
        Relationships: []
      }
      saved_activities: {
        Row: {
          activity_id: string
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          activity_id: string
          created_at?: string
          user_id?: string
        }
        Update: {
          activity_id?: string
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_activities_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "activities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saved_activities_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      tribe_connections: {
        Row: {
          addressee_category: string
          addressee_id: string
          created_at: string
          id: string
          requester_category: string
          requester_id: string
          responded_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          addressee_category?: string
          addressee_id: string
          created_at?: string
          id?: string
          requester_category?: string
          requester_id: string
          responded_at?: string | null
          status?: string
        }
        Update: {
          addressee_category?: string
          addressee_id?: string
          created_at?: string
          id?: string
          requester_category?: string
          requester_id?: string
          responded_at?: string | null
          status?: string
        }
        Relationships: []
      }
      user_availability: {
        Row: {
          end_time: string
          id: string
          start_time: string
          user_id: string
          weekday: number
        }
        ComputedFields: never
        Insert: {
          end_time: string
          id?: string
          start_time: string
          user_id: string
          weekday: number
        }
        Update: {
          end_time?: string
          id?: string
          start_time?: string
          user_id?: string
          weekday?: number
        }
        Relationships: []
      }
      user_calendar_events: {
        Row: {
          activity_id: string | null
          created_at: string
          deleted_at: string | null
          ends_at: string
          estimated_cost: number | null
          id: string
          kind: Database["public"]["Enums"]["calendar_kind"]
          notes: string | null
          recurrence: string
          starts_at: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          activity_id?: string | null
          created_at?: string
          deleted_at?: string | null
          ends_at: string
          estimated_cost?: number | null
          id?: string
          kind?: Database["public"]["Enums"]["calendar_kind"]
          notes?: string | null
          recurrence?: string
          starts_at: string
          title: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          activity_id?: string | null
          created_at?: string
          deleted_at?: string | null
          ends_at?: string
          estimated_cost?: number | null
          id?: string
          kind?: Database["public"]["Enums"]["calendar_kind"]
          notes?: string | null
          recurrence?: string
          starts_at?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_calendar_events_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "activities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_calendar_events_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_interests: {
        Row: {
          category_id: string
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category_id: string
          created_at?: string
          user_id: string
        }
        Update: {
          category_id?: string
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_interests_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "activity_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      user_preferences: {
        Row: {
          budget_per_experience: string
          company: string[]
          created_at: string
          crowd: string[]
          max_distance_km: number
          novelty: string
          pace: string[]
          planning: string[]
          price_openness: string[]
          sleep_time: string | null
          updated_at: string
          user_id: string
          weekday_leisure: boolean
          weekend_leisure: boolean
        }
        ComputedFields: never
        Insert: {
          budget_per_experience?: string
          company?: string[]
          created_at?: string
          crowd?: string[]
          max_distance_km?: number
          novelty?: string
          pace?: string[]
          planning?: string[]
          price_openness?: string[]
          sleep_time?: string | null
          updated_at?: string
          user_id: string
          weekday_leisure?: boolean
          weekend_leisure?: boolean
        }
        Update: {
          budget_per_experience?: string
          company?: string[]
          created_at?: string
          crowd?: string[]
          max_distance_km?: number
          novelty?: string
          pace?: string[]
          planning?: string[]
          price_openness?: string[]
          sleep_time?: string | null
          updated_at?: string
          user_id?: string
          weekday_leisure?: boolean
          weekend_leisure?: boolean
        }
        Relationships: []
      }
      user_recurring_commitments: {
        Row: {
          end_time: string
          id: string
          is_active: boolean
          kind: string
          start_time: string
          title: string
          user_id: string
          weekdays: number[]
        }
        ComputedFields: never
        Insert: {
          end_time: string
          id?: string
          is_active?: boolean
          kind?: string
          start_time: string
          title: string
          user_id: string
          weekdays?: number[]
        }
        Update: {
          end_time?: string
          id?: string
          is_active?: boolean
          kind?: string
          start_time?: string
          title?: string
          user_id?: string
          weekdays?: number[]
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      _user_free: { Args: { _d: string; _uid: string }; Returns: unknown }
      admin_list_users: {
        Args: Record<PropertyKey, never>
        Returns: {
          city: string
          created_at: string
          full_name: string
          id: string
          is_active: boolean
          is_admin: boolean
          onboarding_completed: boolean
          state: string
        }[]
      }
      admin_metrics: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_set_user_active: {
        Args: { _active: boolean; _user_id: string }
        Returns: undefined
      }
      are_in_tribe: { Args: { _a: string; _b: string }; Returns: boolean }
      can_view_avatar: { Args: { _owner: string }; Returns: boolean }
      conv_add_members: {
        Args: { _conv: string; _members: string[] }
        Returns: undefined
      }
      conv_create_group: {
        Args: { _members: string[]; _title: string }
        Returns: string
      }
      conv_list: { Args: Record<PropertyKey, never>; Returns: Json }
      conv_mark_read: { Args: { _conv: string }; Returns: undefined }
      conv_messages: { Args: { _conv: string }; Returns: Json }
      conv_open_direct: { Args: { _other: string }; Returns: string }
      conv_send: {
        Args: {
          _body: string
          _conv: string
          _share_kind: string
          _share_payload: Json
        }
        Returns: string
      }
      conv_unread_total: { Args: Record<PropertyKey, never>; Returns: number }
      dm_mark_read: { Args: { _thread: string }; Returns: undefined }
      dm_messages_get: { Args: { _thread: string }; Returns: Json }
      dm_send: {
        Args: {
          _body: string
          _share_kind: string
          _share_payload: Json
          _thread: string
        }
        Returns: string
      }
      dm_start: { Args: { _other: string }; Returns: string }
      dm_threads_list: { Args: Record<PropertyKey, never>; Returns: Json }
      dm_unread_total: { Args: Record<PropertyKey, never>; Returns: number }
      friends_favorites: {
        Args: { _place_ids: string[] }
        Returns: {
          full_name: string
          place_id: string
          user_id: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_conv_member: {
        Args: { _conv: string; _uid: string }
        Returns: boolean
      }
      make_username: { Args: { _name: string }; Returns: string }
      my_role_invites: { Args: Record<PropertyKey, never>; Returns: Json }
      notifications_list: { Args: Record<PropertyKey, never>; Returns: Json }
      notifications_mark_all_read: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      notifications_unread_count: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      remove_tribe_connection: { Args: { _id: string }; Returns: undefined }
      respond_role_invite: {
        Args: { _id: string; _status: string }
        Returns: undefined
      }
      respond_tribe_invite: {
        Args: { _accept: boolean; _category?: string; _id: string }
        Returns: undefined
      }
      search_tribe_users: {
        Args: { _q: string }
        Returns: {
          avatar_url: string
          city: string
          full_name: string
          id: string
          relation: string
          state: string
          username: string
        }[]
      }
      send_role_invite: {
        Args: {
          _ends: string
          _maps_url: string
          _message: string
          _place_address: string
          _place_group: string
          _place_id: string
          _place_name: string
          _recipients: string[]
          _starts: string
        }
        Returns: number
      }
      send_tribe_invite: {
        Args: { _category?: string; _target: string }
        Returns: string
      }
      set_tribe_category: {
        Args: { _category: string; _id: string }
        Returns: undefined
      }
      set_username: { Args: { _username: string }; Returns: string }
      tribe_common_slots: {
        Args: { _days?: number; _member: string }
        Returns: {
          day: string
          ends: string
          starts: string
        }[]
      }
      tribe_favorites: { Args: Record<PropertyKey, never>; Returns: Json }
      tribe_free_slots: {
        Args: { _days?: number; _member: string }
        Returns: {
          day: string
          ends: string
          starts: string
        }[]
      }
      tribe_overview: { Args: Record<PropertyKey, never>; Returns: Json }
    }
    Enums: {
      app_role: "admin" | "user"
      calendar_kind:
        | "work"
        | "study"
        | "commitment"
        | "exercise"
        | "leisure"
        | "rest"
      interaction_kind:
        | "viewed"
        | "saved"
        | "scheduled"
        | "completed"
        | "ignored"
        | "disliked"
        | "shared"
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
      app_role: ["admin", "user"],
      calendar_kind: [
        "work",
        "study",
        "commitment",
        "exercise",
        "leisure",
        "rest",
      ],
      interaction_kind: [
        "viewed",
        "saved",
        "scheduled",
        "completed",
        "ignored",
        "disliked",
        "shared",
      ],
    },
  },
} as const
