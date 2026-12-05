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
      cron_auth: {
        Row: {
          created_at: string
          id: boolean
          token: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: boolean
          token: string
        }
        Update: {
          created_at?: string
          id?: boolean
          token?: string
        }
        Relationships: []
      }
      custom_sources: {
        Row: {
          base_url: string
          created_at: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          base_url: string
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          base_url?: string
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      favorites: {
        Row: {
          created_at: string
          id: string
          manga_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          manga_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          manga_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "favorites_manga_id_fkey"
            columns: ["manga_id"]
            isOneToOne: false
            referencedRelation: "library"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "favorites_manga_id_fkey"
            columns: ["manga_id"]
            isOneToOne: false
            referencedRelation: "library_list"
            referencedColumns: ["id"]
          },
        ]
      }
      library: {
        Row: {
          chapter_count: number
          chapters: NonNullable<Json>
          col: number
          cover: string | null
          created_at: string
          genre: string
          id: string
          is_completed: boolean
          is_new: boolean
          is_paused: boolean
          is_x_manhwa: boolean
          last_chapter_at: string
          last_checked_at: string | null
          stars: number
          title: string
          update_source: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          chapter_count?: number
          chapters?: NonNullable<Json>
          col?: number
          cover?: string | null
          created_at?: string
          genre: string
          id?: string
          is_completed?: boolean
          is_new?: boolean
          is_paused?: boolean
          is_x_manhwa?: boolean
          last_chapter_at?: string
          last_checked_at?: string | null
          stars?: number
          title: string
          update_source?: string | null
          updated_at?: string
        }
        Update: {
          chapter_count?: number
          chapters?: NonNullable<Json>
          col?: number
          cover?: string | null
          created_at?: string
          genre?: string
          id?: string
          is_completed?: boolean
          is_new?: boolean
          is_paused?: boolean
          is_x_manhwa?: boolean
          last_chapter_at?: string
          last_checked_at?: string | null
          stars?: number
          title?: string
          update_source?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string | null
          id: string
          is_premium: boolean
          premium_until: string | null
          updated_at: string
          username: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          id: string
          is_premium?: boolean
          premium_until?: string | null
          updated_at?: string
          username?: string | null
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          id?: string
          is_premium?: boolean
          premium_until?: string | null
          updated_at?: string
          username?: string | null
        }
        Relationships: []
      }
      reading_history: {
        Row: {
          chapter_index: number
          id: string
          manga_id: string
          page_index: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          chapter_index?: number
          id?: string
          manga_id: string
          page_index?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          chapter_index?: number
          id?: string
          manga_id?: string
          page_index?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reading_history_manga_id_fkey"
            columns: ["manga_id"]
            isOneToOne: false
            referencedRelation: "library"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reading_history_manga_id_fkey"
            columns: ["manga_id"]
            isOneToOne: false
            referencedRelation: "library_list"
            referencedColumns: ["id"]
          },
        ]
      }
      reviews: {
        Row: {
          comment: string | null
          created_at: string
          id: string
          manga_id: string
          rating: number
          updated_at: string
          user_id: string
          username: string | null
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          created_at?: string
          id?: string
          manga_id: string
          rating?: number
          updated_at?: string
          user_id: string
          username?: string | null
        }
        Update: {
          comment?: string | null
          created_at?: string
          id?: string
          manga_id?: string
          rating?: number
          updated_at?: string
          user_id?: string
          username?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reviews_manga_id_fkey"
            columns: ["manga_id"]
            isOneToOne: false
            referencedRelation: "library"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_manga_id_fkey"
            columns: ["manga_id"]
            isOneToOne: false
            referencedRelation: "library_list"
            referencedColumns: ["id"]
          },
        ]
      }
      update_runs: {
        Row: {
          created_at: string
          cursor: number
          details: NonNullable<Json>
          failed: number
          finished_at: string | null
          id: string
          include_completed: boolean
          new_chapters: number
          notified: boolean
          started_at: string
          status: string
          succeeded: number
          target_ids: NonNullable<Json>
          total: number
          trigger: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          cursor?: number
          details?: NonNullable<Json>
          failed?: number
          finished_at?: string | null
          id?: string
          include_completed?: boolean
          new_chapters?: number
          notified?: boolean
          started_at?: string
          status?: string
          succeeded?: number
          target_ids?: NonNullable<Json>
          total?: number
          trigger?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          cursor?: number
          details?: NonNullable<Json>
          failed?: number
          finished_at?: string | null
          id?: string
          include_completed?: boolean
          new_chapters?: number
          notified?: boolean
          started_at?: string
          status?: string
          succeeded?: number
          target_ids?: NonNullable<Json>
          total?: number
          trigger?: string
          updated_at?: string
        }
        Relationships: []
      }
      update_schedule: {
        Row: {
          created_at: string
          enabled: boolean
          hour_utc: number
          id: boolean
          include_completed: boolean
          interval_hours: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enabled?: boolean
          hour_utc?: number
          id?: boolean
          include_completed?: boolean
          interval_hours?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          enabled?: boolean
          hour_utc?: number
          id?: boolean
          include_completed?: boolean
          interval_hours?: number
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      library_list: {
        Row: {
          chapter_count: number | null
          col: number | null
          cover: string | null
          genre: string | null
          id: string | null
          is_completed: boolean | null
          is_new: boolean | null
          is_paused: boolean | null
          is_x_manhwa: boolean | null
          last_chapter_at: string | null
          stars: number | null
          title: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          chapter_count?: number | null
          col?: number | null
          cover?: string | null
          genre?: string | null
          id?: string | null
          is_completed?: boolean | null
          is_new?: boolean | null
          is_paused?: boolean | null
          is_x_manhwa?: boolean | null
          last_chapter_at?: string | null
          stars?: number | null
          title?: string | null
          updated_at?: string | null
        }
        Update: {
          chapter_count?: number | null
          col?: number | null
          cover?: string | null
          genre?: string | null
          id?: string | null
          is_completed?: boolean | null
          is_new?: boolean | null
          is_paused?: boolean | null
          is_x_manhwa?: boolean | null
          last_chapter_at?: string | null
          stars?: number | null
          title?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      reviews_public: {
        Row: {
          comment: string | null
          created_at: string | null
          id: string | null
          manga_id: string | null
          rating: number | null
          updated_at: string | null
          username: string | null
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          created_at?: string | null
          id?: string | null
          manga_id?: string | null
          rating?: number | null
          updated_at?: string | null
          username?: string | null
        }
        Update: {
          comment?: string | null
          created_at?: string | null
          id?: string | null
          manga_id?: string | null
          rating?: number | null
          updated_at?: string | null
          username?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reviews_manga_id_fkey"
            columns: ["manga_id"]
            isOneToOne: false
            referencedRelation: "library"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_manga_id_fkey"
            columns: ["manga_id"]
            isOneToOne: false
            referencedRelation: "library_list"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      get_library_chapters: { Args: { _id: string }; Returns: Json }
    }
    Enums: {
      app_role: "admin" | "user"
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
    },
  },
} as const
