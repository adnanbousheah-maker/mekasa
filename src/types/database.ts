export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      ai_conversations: {
        Row: {
          created_at: string;
          id: string;
          staff_id: string;
          title: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          staff_id: string;
          title?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          staff_id?: string;
          title?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ai_conversations_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ai_conversations_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "v_staff_names";
            referencedColumns: ["id"];
          },
        ];
      };
      ai_messages: {
        Row: {
          content: NonNullable<Json>;
          conversation_id: string;
          created_at: string;
          id: number;
          role: string;
        };
        ComputedFields: never;
        Insert: {
          content: NonNullable<Json>;
          conversation_id: string;
          created_at?: string;
          id?: never;
          role: string;
        };
        Update: {
          content?: NonNullable<Json>;
          conversation_id?: string;
          created_at?: string;
          id?: never;
          role?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ai_messages_conversation_id_fkey";
            columns: ["conversation_id"];
            isOneToOne: false;
            referencedRelation: "ai_conversations";
            referencedColumns: ["id"];
          },
        ];
      };
      ai_usage_log: {
        Row: {
          count_id: string | null;
          created_at: string;
          duration_ms: number | null;
          error: string | null;
          feature: Database["public"]["Enums"]["ai_feature"];
          id: number;
          input_tokens: number | null;
          model: string;
          output_tokens: number | null;
          raw_response: Json | null;
          staff_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          count_id?: string | null;
          created_at?: string;
          duration_ms?: number | null;
          error?: string | null;
          feature: Database["public"]["Enums"]["ai_feature"];
          id?: never;
          input_tokens?: number | null;
          model: string;
          output_tokens?: number | null;
          raw_response?: Json | null;
          staff_id?: string | null;
        };
        Update: {
          count_id?: string | null;
          created_at?: string;
          duration_ms?: number | null;
          error?: string | null;
          feature?: Database["public"]["Enums"]["ai_feature"];
          id?: never;
          input_tokens?: number | null;
          model?: string;
          output_tokens?: number | null;
          raw_response?: Json | null;
          staff_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "ai_usage_log_count_id_fkey";
            columns: ["count_id"];
            isOneToOne: false;
            referencedRelation: "stock_counts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ai_usage_log_count_id_fkey";
            columns: ["count_id"];
            isOneToOne: false;
            referencedRelation: "v_count_consumption";
            referencedColumns: ["count_id"];
          },
          {
            foreignKeyName: "ai_usage_log_count_id_fkey";
            columns: ["count_id"];
            isOneToOne: false;
            referencedRelation: "v_count_list";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ai_usage_log_count_id_fkey";
            columns: ["count_id"];
            isOneToOne: false;
            referencedRelation: "v_count_slots_today";
            referencedColumns: ["count_id"];
          },
          {
            foreignKeyName: "ai_usage_log_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ai_usage_log_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "v_staff_names";
            referencedColumns: ["id"];
          },
        ];
      };
      alert_log: {
        Row: {
          id: string;
          kind: Database["public"]["Enums"]["notification_kind"];
          location_id: string | null;
          product_id: string | null;
          request_id: string | null;
          sent_at: string;
          slot_date: string | null;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          kind: Database["public"]["Enums"]["notification_kind"];
          location_id?: string | null;
          product_id?: string | null;
          request_id?: string | null;
          sent_at?: string;
          slot_date?: string | null;
        };
        Update: {
          id?: string;
          kind?: Database["public"]["Enums"]["notification_kind"];
          location_id?: string | null;
          product_id?: string | null;
          request_id?: string | null;
          sent_at?: string;
          slot_date?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "alert_log_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "alert_log_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "v_tasks_today";
            referencedColumns: ["location_id"];
          },
          {
            foreignKeyName: "alert_log_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "alert_log_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "alert_log_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products_before_kind";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "alert_log_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products_before_shelf_life";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "alert_log_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "stock_requests";
            referencedColumns: ["id"];
          },
        ];
      };
      app_settings: {
        Row: {
          branch_shelf_life_days: number;
          branch_transfers_enabled: boolean;
          count_late_after_minutes: number;
          count_reminder_minutes_before: number;
          default_pieces_per_cake: number;
          factory_dispatch_without_stock: boolean;
          factory_loose_pieces_enabled: boolean;
          factory_shelf_life_days: number;
          feature_request_mark_out: boolean;
          feature_tasks: boolean;
          id: boolean;
          order_approval_required: boolean;
          photo_count_enabled: boolean;
          preview_mode: boolean;
          returns_enabled: boolean;
          unreceived_alert_hours: number;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          branch_shelf_life_days?: number;
          branch_transfers_enabled?: boolean;
          count_late_after_minutes?: number;
          count_reminder_minutes_before?: number;
          default_pieces_per_cake?: number;
          factory_dispatch_without_stock?: boolean;
          factory_loose_pieces_enabled?: boolean;
          factory_shelf_life_days?: number;
          feature_request_mark_out?: boolean;
          feature_tasks?: boolean;
          id?: boolean;
          order_approval_required?: boolean;
          photo_count_enabled?: boolean;
          preview_mode?: boolean;
          returns_enabled?: boolean;
          unreceived_alert_hours?: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          branch_shelf_life_days?: number;
          branch_transfers_enabled?: boolean;
          count_late_after_minutes?: number;
          count_reminder_minutes_before?: number;
          default_pieces_per_cake?: number;
          factory_dispatch_without_stock?: boolean;
          factory_loose_pieces_enabled?: boolean;
          factory_shelf_life_days?: number;
          feature_request_mark_out?: boolean;
          feature_tasks?: boolean;
          id?: boolean;
          order_approval_required?: boolean;
          photo_count_enabled?: boolean;
          preview_mode?: boolean;
          returns_enabled?: boolean;
          unreceived_alert_hours?: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "app_settings_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "app_settings_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "v_staff_names";
            referencedColumns: ["id"];
          },
        ];
      };
      audit_log: {
        Row: {
          action: string;
          changed_at: string;
          changed_by: string | null;
          id: number;
          new_values: Json | null;
          old_values: Json | null;
          reason: string | null;
          row_id: string;
          table_name: string;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          changed_at?: string;
          changed_by?: string | null;
          id?: never;
          new_values?: Json | null;
          old_values?: Json | null;
          reason?: string | null;
          row_id: string;
          table_name: string;
        };
        Update: {
          action?: string;
          changed_at?: string;
          changed_by?: string | null;
          id?: never;
          new_values?: Json | null;
          old_values?: Json | null;
          reason?: string | null;
          row_id?: string;
          table_name?: string;
        };
        Relationships: [
          {
            foreignKeyName: "audit_log_changed_by_fkey";
            columns: ["changed_by"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "audit_log_changed_by_fkey";
            columns: ["changed_by"];
            isOneToOne: false;
            referencedRelation: "v_staff_names";
            referencedColumns: ["id"];
          },
        ];
      };
      batches: {
        Row: {
          created_at: string;
          day_number: number | null;
          id: string;
          is_frozen: boolean;
          product_id: string;
          production_date: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          day_number?: never;
          id?: string;
          is_frozen?: boolean;
          product_id: string;
          production_date: string;
        };
        Update: {
          created_at?: string;
          day_number?: never;
          id?: string;
          is_frozen?: boolean;
          product_id?: string;
          production_date?: string;
        };
        Relationships: [
          {
            foreignKeyName: "batches_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "batches_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "batches_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products_before_kind";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "batches_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products_before_shelf_life";
            referencedColumns: ["id"];
          },
        ];
      };
      count_approvals: {
        Row: {
          approved_at: string;
          approved_by: string;
          count_id: string;
          note: string | null;
        };
        ComputedFields: never;
        Insert: {
          approved_at?: string;
          approved_by: string;
          count_id: string;
          note?: string | null;
        };
        Update: {
          approved_at?: string;
          approved_by?: string;
          count_id?: string;
          note?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "count_approvals_approved_by_fkey";
            columns: ["approved_by"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "count_approvals_approved_by_fkey";
            columns: ["approved_by"];
            isOneToOne: false;
            referencedRelation: "v_staff_names";
            referencedColumns: ["id"];
          },
        ];
      };
      count_form_versions: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          location_id: string;
          product_ids: string[];
          version: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          location_id: string;
          product_ids: string[];
          version: number;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          location_id?: string;
          product_ids?: string[];
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "count_form_versions_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "count_form_versions_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "v_staff_names";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "count_form_versions_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "count_form_versions_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "v_tasks_today";
            referencedColumns: ["location_id"];
          },
        ];
      };
      count_schedules: {
        Row: {
          created_at: string;
          id: string;
          is_active: boolean;
          location_id: string;
          time_of_day: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          is_active?: boolean;
          location_id: string;
          time_of_day: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          is_active?: boolean;
          location_id?: string;
          time_of_day?: string;
        };
        Relationships: [
          {
            foreignKeyName: "count_schedules_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "count_schedules_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "v_tasks_today";
            referencedColumns: ["location_id"];
          },
        ];
      };
      cron_heartbeats: {
        Row: {
          last_gap_seconds: number | null;
          last_ok_at: string;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          last_gap_seconds?: number | null;
          last_ok_at: string;
          name: string;
        };
        Update: {
          last_gap_seconds?: number | null;
          last_ok_at?: string;
          name?: string;
        };
        Relationships: [];
      };
      dispatch_line_batches: {
        Row: {
          batch_id: string;
          dispatch_line_id: string;
          id: string;
          is_fefo_override: boolean;
          override_confirmed_by: string | null;
          qty_pieces: number;
        };
        ComputedFields: never;
        Insert: {
          batch_id: string;
          dispatch_line_id: string;
          id?: string;
          is_fefo_override?: boolean;
          override_confirmed_by?: string | null;
          qty_pieces: number;
        };
        Update: {
          batch_id?: string;
          dispatch_line_id?: string;
          id?: string;
          is_fefo_override?: boolean;
          override_confirmed_by?: string | null;
          qty_pieces?: number;
        };
        Relationships: [
          {
            foreignKeyName: "dispatch_line_batches_batch_id_fkey";
            columns: ["batch_id"];
            isOneToOne: false;
            referencedRelation: "batches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "dispatch_line_batches_batch_id_fkey";
            columns: ["batch_id"];
            isOneToOne: false;
            referencedRelation: "v_factory_batches";
            referencedColumns: ["batch_id"];
          },
          {
            foreignKeyName: "dispatch_line_batches_dispatch_line_id_fkey";
            columns: ["dispatch_line_id"];
            isOneToOne: false;
            referencedRelation: "dispatch_lines";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "dispatch_line_batches_override_confirmed_by_fkey";
            columns: ["override_confirmed_by"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "dispatch_line_batches_override_confirmed_by_fkey";
            columns: ["override_confirmed_by"];
            isOneToOne: false;
            referencedRelation: "v_staff_names";
            referencedColumns: ["id"];
          },
        ];
      };
      dispatch_lines: {
        Row: {
          dispatch_id: string;
          id: string;
          loose_pieces: number;
          pieces_per_cake_snapshot: number | null;
          product_id: string;
          qty_pieces: number | null;
          request_line_id: string | null;
          whole_cakes: number;
        };
        ComputedFields: never;
        Insert: {
          dispatch_id: string;
          id?: string;
          loose_pieces?: number;
          pieces_per_cake_snapshot?: number | null;
          product_id: string;
          qty_pieces?: never;
          request_line_id?: string | null;
          whole_cakes?: number;
        };
        Update: {
          dispatch_id?: string;
          id?: string;
          loose_pieces?: number;
          pieces_per_cake_snapshot?: number | null;
          product_id?: string;
          qty_pieces?: never;
          request_line_id?: string | null;
          whole_cakes?: number;
        };
        Relationships: [
          {
            foreignKeyName: "dispatch_lines_dispatch_id_fkey";
            columns: ["dispatch_id"];
            isOneToOne: false;
            referencedRelation: "dispatches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "dispatch_lines_dispatch_id_fkey";
            columns: ["dispatch_id"];
            isOneToOne: false;
            referencedRelation: "v_unreceived_dispatches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "dispatch_lines_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "dispatch_lines_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "dispatch_lines_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products_before_kind";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "dispatch_lines_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products_before_shelf_life";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "dispatch_lines_request_line_id_fkey";
            columns: ["request_line_id"];
            isOneToOne: false;
            referencedRelation: "stock_request_lines";
            referencedColumns: ["id"];
          },
        ];
      };
      dispatches: {
        Row: {
          dispatched_at: string;
          dispatched_by: string;
          driver_name: string | null;
          from_location_id: string;
          id: string;
          kind: Database["public"]["Enums"]["dispatch_kind"];
          note: string | null;
          request_id: string | null;
          status: Database["public"]["Enums"]["dispatch_status"];
          to_location_id: string;
        };
        ComputedFields: never;
        Insert: {
          dispatched_at?: string;
          dispatched_by: string;
          driver_name?: string | null;
          from_location_id: string;
          id?: string;
          kind: Database["public"]["Enums"]["dispatch_kind"];
          note?: string | null;
          request_id?: string | null;
          status?: Database["public"]["Enums"]["dispatch_status"];
          to_location_id: string;
        };
        Update: {
          dispatched_at?: string;
          dispatched_by?: string;
          driver_name?: string | null;
          from_location_id?: string;
          id?: string;
          kind?: Database["public"]["Enums"]["dispatch_kind"];
          note?: string | null;
          request_id?: string | null;
          status?: Database["public"]["Enums"]["dispatch_status"];
          to_location_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "dispatches_dispatched_by_fkey";
            columns: ["dispatched_by"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "dispatches_dispatched_by_fkey";
            columns: ["dispatched_by"];
            isOneToOne: false;
            referencedRelation: "v_staff_names";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "dispatches_from_location_id_fkey";
            columns: ["from_location_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "dispatches_from_location_id_fkey";
            columns: ["from_location_id"];
            isOneToOne: false;
            referencedRelation: "v_tasks_today";
            referencedColumns: ["location_id"];
          },
          {
            foreignKeyName: "dispatches_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "stock_requests";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "dispatches_to_location_id_fkey";
            columns: ["to_location_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "dispatches_to_location_id_fkey";
            columns: ["to_location_id"];
            isOneToOne: false;
            referencedRelation: "v_tasks_today";
            referencedColumns: ["location_id"];
          },
        ];
      };
      document_voids: {
        Row: {
          document_id: string;
          kind: string;
          location_id: string;
          reason: string;
          reversal_audit_id: number | null;
          voided_at: string;
          voided_by: string;
        };
        ComputedFields: never;
        Insert: {
          document_id: string;
          kind: string;
          location_id: string;
          reason: string;
          reversal_audit_id?: number | null;
          voided_at?: string;
          voided_by: string;
        };
        Update: {
          document_id?: string;
          kind?: string;
          location_id?: string;
          reason?: string;
          reversal_audit_id?: number | null;
          voided_at?: string;
          voided_by?: string;
        };
        Relationships: [
          {
            foreignKeyName: "document_voids_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "document_voids_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "v_tasks_today";
            referencedColumns: ["location_id"];
          },
          {
            foreignKeyName: "document_voids_voided_by_fkey";
            columns: ["voided_by"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "document_voids_voided_by_fkey";
            columns: ["voided_by"];
            isOneToOne: false;
            referencedRelation: "v_staff_names";
            referencedColumns: ["id"];
          },
        ];
      };
      emergency_pin_requests: {
        Row: {
          id: string;
          requested_at: string;
          staff_id: string;
          used_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          requested_at?: string;
          staff_id: string;
          used_at?: string | null;
        };
        Update: {
          id?: string;
          requested_at?: string;
          staff_id?: string;
          used_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "emergency_pin_requests_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "emergency_pin_requests_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "v_staff_names";
            referencedColumns: ["id"];
          },
        ];
      };
      locations: {
        Row: {
          code: string;
          created_at: string;
          id: string;
          is_active: boolean;
          kind: Database["public"]["Enums"]["location_kind"];
          name: string;
          parent_location_id: string | null;
          sort_order: number;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          kind: Database["public"]["Enums"]["location_kind"];
          name: string;
          parent_location_id?: string | null;
          sort_order?: number;
        };
        Update: {
          code?: string;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          kind?: Database["public"]["Enums"]["location_kind"];
          name?: string;
          parent_location_id?: string | null;
          sort_order?: number;
        };
        Relationships: [
          {
            foreignKeyName: "locations_parent_location_id_fkey";
            columns: ["parent_location_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "locations_parent_location_id_fkey";
            columns: ["parent_location_id"];
            isOneToOne: false;
            referencedRelation: "v_tasks_today";
            referencedColumns: ["location_id"];
          },
        ];
      };
      login_attempts: {
        Row: {
          attempted_at: string;
          id: number;
          ip: unknown;
          phone: string;
          succeeded: boolean;
        };
        ComputedFields: never;
        Insert: {
          attempted_at?: string;
          id?: never;
          ip?: unknown;
          phone: string;
          succeeded: boolean;
        };
        Update: {
          attempted_at?: string;
          id?: never;
          ip?: unknown;
          phone?: string;
          succeeded?: boolean;
        };
        Relationships: [];
      };
      lookup_lists: {
        Row: {
          allows_children: boolean;
          allows_roles: boolean;
          description: string | null;
          key: string;
          name: string;
          sort_order: number;
        };
        ComputedFields: never;
        Insert: {
          allows_children?: boolean;
          allows_roles?: boolean;
          description?: string | null;
          key: string;
          name: string;
          sort_order?: number;
        };
        Update: {
          allows_children?: boolean;
          allows_roles?: boolean;
          description?: string | null;
          key?: string;
          name?: string;
          sort_order?: number;
        };
        Relationships: [];
      };
      lookup_options: {
        Row: {
          allowed_roles: Database["public"]["Enums"]["app_role"][] | null;
          code: string | null;
          color: string | null;
          created_at: string;
          description: string | null;
          icon: string | null;
          id: string;
          is_active: boolean;
          list_key: string;
          name: string;
          parent_id: string | null;
          requires_note: boolean;
          sort_order: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          allowed_roles?: Database["public"]["Enums"]["app_role"][] | null;
          code?: string | null;
          color?: string | null;
          created_at?: string;
          description?: string | null;
          icon?: string | null;
          id?: string;
          is_active?: boolean;
          list_key: string;
          name: string;
          parent_id?: string | null;
          requires_note?: boolean;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          allowed_roles?: Database["public"]["Enums"]["app_role"][] | null;
          code?: string | null;
          color?: string | null;
          created_at?: string;
          description?: string | null;
          icon?: string | null;
          id?: string;
          is_active?: boolean;
          list_key?: string;
          name?: string;
          parent_id?: string | null;
          requires_note?: boolean;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "lookup_options_list_key_fkey";
            columns: ["list_key"];
            isOneToOne: false;
            referencedRelation: "lookup_lists";
            referencedColumns: ["key"];
          },
          {
            foreignKeyName: "lookup_options_parent_id_fkey";
            columns: ["parent_id"];
            isOneToOne: false;
            referencedRelation: "lookup_options";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "lookup_options_parent_id_fkey";
            columns: ["parent_id"];
            isOneToOne: false;
            referencedRelation: "v_lookup_options";
            referencedColumns: ["id"];
          },
        ];
      };
      monthly_counts: {
        Row: {
          created_at: string;
          every_day: boolean;
          id: string;
          is_active: boolean;
          location_id: string;
          scope: string;
          time_of_day: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          every_day?: boolean;
          id?: string;
          is_active?: boolean;
          location_id: string;
          scope: string;
          time_of_day: string;
        };
        Update: {
          created_at?: string;
          every_day?: boolean;
          id?: string;
          is_active?: boolean;
          location_id?: string;
          scope?: string;
          time_of_day?: string;
        };
        Relationships: [
          {
            foreignKeyName: "monthly_counts_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "monthly_counts_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "v_tasks_today";
            referencedColumns: ["location_id"];
          },
        ];
      };
      notification_log: {
        Row: {
          dispatch_id: string | null;
          id: number;
          kind: Database["public"]["Enums"]["notification_kind"];
          location_id: string | null;
          recipients: number;
          schedule_id: string | null;
          sent_at: string;
          slot_date: string | null;
        };
        ComputedFields: never;
        Insert: {
          dispatch_id?: string | null;
          id?: never;
          kind: Database["public"]["Enums"]["notification_kind"];
          location_id?: string | null;
          recipients?: number;
          schedule_id?: string | null;
          sent_at?: string;
          slot_date?: string | null;
        };
        Update: {
          dispatch_id?: string | null;
          id?: never;
          kind?: Database["public"]["Enums"]["notification_kind"];
          location_id?: string | null;
          recipients?: number;
          schedule_id?: string | null;
          sent_at?: string;
          slot_date?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "notification_log_dispatch_id_fkey";
            columns: ["dispatch_id"];
            isOneToOne: false;
            referencedRelation: "dispatches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notification_log_dispatch_id_fkey";
            columns: ["dispatch_id"];
            isOneToOne: false;
            referencedRelation: "v_unreceived_dispatches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notification_log_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notification_log_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "v_tasks_today";
            referencedColumns: ["location_id"];
          },
          {
            foreignKeyName: "notification_log_schedule_id_fkey";
            columns: ["schedule_id"];
            isOneToOne: false;
            referencedRelation: "count_schedules";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notification_log_schedule_id_fkey";
            columns: ["schedule_id"];
            isOneToOne: false;
            referencedRelation: "v_count_slots_today";
            referencedColumns: ["schedule_id"];
          },
        ];
      };
      notifications: {
        Row: {
          body: string | null;
          created_at: string;
          id: number;
          kind: string;
          read_at: string | null;
          staff_id: string;
          title: string;
          url: string | null;
        };
        ComputedFields: never;
        Insert: {
          body?: string | null;
          created_at?: string;
          id?: never;
          kind: string;
          read_at?: string | null;
          staff_id: string;
          title: string;
          url?: string | null;
        };
        Update: {
          body?: string | null;
          created_at?: string;
          id?: never;
          kind?: string;
          read_at?: string | null;
          staff_id?: string;
          title?: string;
          url?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "notifications_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notifications_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "v_staff_names";
            referencedColumns: ["id"];
          },
        ];
      };
      par_level_daily_min: {
        Row: {
          location_id: string;
          min_pieces: number | null;
          product_id: string;
          updated_at: string;
          updated_by: string | null;
          weekday: number;
        };
        ComputedFields: never;
        Insert: {
          location_id: string;
          min_pieces?: number | null;
          product_id: string;
          updated_at?: string;
          updated_by?: string | null;
          weekday: number;
        };
        Update: {
          location_id?: string;
          min_pieces?: number | null;
          product_id?: string;
          updated_at?: string;
          updated_by?: string | null;
          weekday?: number;
        };
        Relationships: [
          {
            foreignKeyName: "par_level_daily_min_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "par_level_daily_min_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "v_tasks_today";
            referencedColumns: ["location_id"];
          },
          {
            foreignKeyName: "par_level_daily_min_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "par_level_daily_min_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "par_level_daily_min_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products_before_kind";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "par_level_daily_min_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products_before_shelf_life";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "par_level_daily_min_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "par_level_daily_min_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "v_staff_names";
            referencedColumns: ["id"];
          },
        ];
      };
      par_levels: {
        Row: {
          location_id: string;
          min_pieces: number | null;
          par_pieces: number;
          product_id: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          location_id: string;
          min_pieces?: number | null;
          par_pieces: number;
          product_id: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          location_id?: string;
          min_pieces?: number | null;
          par_pieces?: number;
          product_id?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "par_levels_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "par_levels_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "v_tasks_today";
            referencedColumns: ["location_id"];
          },
          {
            foreignKeyName: "par_levels_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "par_levels_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "par_levels_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products_before_kind";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "par_levels_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products_before_shelf_life";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "par_levels_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "par_levels_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "v_staff_names";
            referencedColumns: ["id"];
          },
        ];
      };
      production_entries: {
        Row: {
          id: string;
          location_id: string;
          note: string | null;
          production_date: string;
          recorded_at: string;
          recorded_by: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          location_id: string;
          note?: string | null;
          production_date?: string;
          recorded_at?: string;
          recorded_by: string;
        };
        Update: {
          id?: string;
          location_id?: string;
          note?: string | null;
          production_date?: string;
          recorded_at?: string;
          recorded_by?: string;
        };
        Relationships: [
          {
            foreignKeyName: "production_entries_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "production_entries_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "v_tasks_today";
            referencedColumns: ["location_id"];
          },
          {
            foreignKeyName: "production_entries_recorded_by_fkey";
            columns: ["recorded_by"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "production_entries_recorded_by_fkey";
            columns: ["recorded_by"];
            isOneToOne: false;
            referencedRelation: "v_staff_names";
            referencedColumns: ["id"];
          },
        ];
      };
      production_lines: {
        Row: {
          batch_id: string;
          entry_id: string;
          id: string;
          loose_pieces: number;
          pieces_per_cake_snapshot: number | null;
          product_id: string;
          qty_pieces: number | null;
          whole_cakes: number;
        };
        ComputedFields: never;
        Insert: {
          batch_id: string;
          entry_id: string;
          id?: string;
          loose_pieces?: number;
          pieces_per_cake_snapshot?: number | null;
          product_id: string;
          qty_pieces?: never;
          whole_cakes?: number;
        };
        Update: {
          batch_id?: string;
          entry_id?: string;
          id?: string;
          loose_pieces?: number;
          pieces_per_cake_snapshot?: number | null;
          product_id?: string;
          qty_pieces?: never;
          whole_cakes?: number;
        };
        Relationships: [
          {
            foreignKeyName: "production_lines_batch_id_fkey";
            columns: ["batch_id"];
            isOneToOne: false;
            referencedRelation: "batches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "production_lines_batch_id_fkey";
            columns: ["batch_id"];
            isOneToOne: false;
            referencedRelation: "v_factory_batches";
            referencedColumns: ["batch_id"];
          },
          {
            foreignKeyName: "production_lines_entry_id_fkey";
            columns: ["entry_id"];
            isOneToOne: false;
            referencedRelation: "production_entries";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "production_lines_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "production_lines_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "production_lines_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products_before_kind";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "production_lines_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products_before_shelf_life";
            referencedColumns: ["id"];
          },
        ];
      };
      products: {
        Row: {
          category_id: string | null;
          created_at: string;
          id: string;
          image_path: string | null;
          is_active: boolean;
          kind: Database["public"]["Enums"]["product_kind"];
          name_ar: string | null;
          name_en: string;
          pieces_per_cake: number | null;
          sell_mode: Database["public"]["Enums"]["sell_mode"];
          shelf_life_days: number | null;
          sort_order: number;
          unit_label: string | null;
          updated_at: string;
          whole_unit_label: string | null;
        };
        ComputedFields: never;
        Insert: {
          category_id?: string | null;
          created_at?: string;
          id?: string;
          image_path?: string | null;
          is_active?: boolean;
          kind?: Database["public"]["Enums"]["product_kind"];
          name_ar?: string | null;
          name_en: string;
          pieces_per_cake?: number | null;
          sell_mode?: Database["public"]["Enums"]["sell_mode"];
          shelf_life_days?: number | null;
          sort_order?: number;
          unit_label?: string | null;
          updated_at?: string;
          whole_unit_label?: string | null;
        };
        Update: {
          category_id?: string | null;
          created_at?: string;
          id?: string;
          image_path?: string | null;
          is_active?: boolean;
          kind?: Database["public"]["Enums"]["product_kind"];
          name_ar?: string | null;
          name_en?: string;
          pieces_per_cake?: number | null;
          sell_mode?: Database["public"]["Enums"]["sell_mode"];
          shelf_life_days?: number | null;
          sort_order?: number;
          unit_label?: string | null;
          updated_at?: string;
          whole_unit_label?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "lookup_options";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "products_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "v_lookup_options";
            referencedColumns: ["id"];
          },
        ];
      };
      purchase_order_lines: {
        Row: {
          entered_qty: number;
          entered_unit_id: string | null;
          id: string;
          material_id: string;
          order_id: string;
          qty_base: number;
          request_line_id: string | null;
          unit_price: number | null;
        };
        ComputedFields: never;
        Insert: {
          entered_qty: number;
          entered_unit_id?: string | null;
          id?: string;
          material_id: string;
          order_id: string;
          qty_base: number;
          request_line_id?: string | null;
          unit_price?: number | null;
        };
        Update: {
          entered_qty?: number;
          entered_unit_id?: string | null;
          id?: string;
          material_id?: string;
          order_id?: string;
          qty_base?: number;
          request_line_id?: string | null;
          unit_price?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "purchase_order_lines_entered_unit_id_fkey";
            columns: ["entered_unit_id"];
            isOneToOne: false;
            referencedRelation: "raw_material_units";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchase_order_lines_material_id_fkey";
            columns: ["material_id"];
            isOneToOne: false;
            referencedRelation: "raw_materials";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchase_order_lines_material_id_fkey";
            columns: ["material_id"];
            isOneToOne: false;
            referencedRelation: "v_purchase_materials";
            referencedColumns: ["material_id"];
          },
          {
            foreignKeyName: "purchase_order_lines_material_id_fkey";
            columns: ["material_id"];
            isOneToOne: false;
            referencedRelation: "v_raw_stock";
            referencedColumns: ["material_id"];
          },
          {
            foreignKeyName: "purchase_order_lines_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "purchase_orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchase_order_lines_request_line_id_fkey";
            columns: ["request_line_id"];
            isOneToOne: false;
            referencedRelation: "purchase_request_lines";
            referencedColumns: ["id"];
          },
        ];
      };
      purchase_orders: {
        Row: {
          bought_on: string | null;
          closed_at: string | null;
          closed_by: string | null;
          closed_reason: string | null;
          created_at: string;
          created_by: string;
          expected_on: string | null;
          id: string;
          location_id: string;
          note: string | null;
          number: string;
          sent_at: string | null;
          sent_by: string | null;
          status: string;
          supplier_name: string;
          supplier_option_id: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          bought_on?: string | null;
          closed_at?: string | null;
          closed_by?: string | null;
          closed_reason?: string | null;
          created_at?: string;
          created_by: string;
          expected_on?: string | null;
          id?: string;
          location_id: string;
          note?: string | null;
          number?: string;
          sent_at?: string | null;
          sent_by?: string | null;
          status?: string;
          supplier_name: string;
          supplier_option_id?: string | null;
          updated_at?: string;
        };
        Update: {
          bought_on?: string | null;
          closed_at?: string | null;
          closed_by?: string | null;
          closed_reason?: string | null;
          created_at?: string;
          created_by?: string;
          expected_on?: string | null;
          id?: string;
          location_id?: string;
          note?: string | null;
          number?: string;
          sent_at?: string | null;
          sent_by?: string | null;
          status?: string;
          supplier_name?: string;
          supplier_option_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "purchase_orders_closed_by_fkey";
            columns: ["closed_by"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchase_orders_closed_by_fkey";
            columns: ["closed_by"];
            isOneToOne: false;
            referencedRelation: "v_staff_names";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchase_orders_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchase_orders_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "v_staff_names";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchase_orders_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchase_orders_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "v_tasks_today";
            referencedColumns: ["location_id"];
          },
          {
            foreignKeyName: "purchase_orders_sent_by_fkey";
            columns: ["sent_by"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchase_orders_sent_by_fkey";
            columns: ["sent_by"];
            isOneToOne: false;
            referencedRelation: "v_staff_names";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchase_orders_supplier_option_id_fkey";
            columns: ["supplier_option_id"];
            isOneToOne: false;
            referencedRelation: "lookup_options";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchase_orders_supplier_option_id_fkey";
            columns: ["supplier_option_id"];
            isOneToOne: false;
            referencedRelation: "v_lookup_options";
            referencedColumns: ["id"];
          },
        ];
      };
      purchase_request_lines: {
        Row: {
          entered_qty: number;
          entered_unit_id: string | null;
          id: string;
          material_id: string;
          note: string | null;
          qty_base: number;
          request_id: string;
          stock_at_request: number | null;
          urgent: boolean;
        };
        ComputedFields: never;
        Insert: {
          entered_qty: number;
          entered_unit_id?: string | null;
          id?: string;
          material_id: string;
          note?: string | null;
          qty_base: number;
          request_id: string;
          stock_at_request?: number | null;
          urgent?: boolean;
        };
        Update: {
          entered_qty?: number;
          entered_unit_id?: string | null;
          id?: string;
          material_id?: string;
          note?: string | null;
          qty_base?: number;
          request_id?: string;
          stock_at_request?: number | null;
          urgent?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "purchase_request_lines_entered_unit_id_fkey";
            columns: ["entered_unit_id"];
            isOneToOne: false;
            referencedRelation: "raw_material_units";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchase_request_lines_material_id_fkey";
            columns: ["material_id"];
            isOneToOne: false;
            referencedRelation: "raw_materials";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchase_request_lines_material_id_fkey";
            columns: ["material_id"];
            isOneToOne: false;
            referencedRelation: "v_purchase_materials";
            referencedColumns: ["material_id"];
          },
          {
            foreignKeyName: "purchase_request_lines_material_id_fkey";
            columns: ["material_id"];
            isOneToOne: false;
            referencedRelation: "v_raw_stock";
            referencedColumns: ["material_id"];
          },
          {
            foreignKeyName: "purchase_request_lines_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "purchase_requests";
            referencedColumns: ["id"];
          },
        ];
      };
      purchase_requests: {
        Row: {
          decided_at: string | null;
          decided_by: string | null;
          decision_note: string | null;
          id: string;
          location_id: string;
          note: string | null;
          requested_at: string;
          requested_by: string;
          seen_at: string | null;
          seen_by: string | null;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          decided_at?: string | null;
          decided_by?: string | null;
          decision_note?: string | null;
          id?: string;
          location_id: string;
          note?: string | null;
          requested_at?: string;
          requested_by: string;
          seen_at?: string | null;
          seen_by?: string | null;
          status?: string;
        };
        Update: {
          decided_at?: string | null;
          decided_by?: string | null;
          decision_note?: string | null;
          id?: string;
          location_id?: string;
          note?: string | null;
          requested_at?: string;
          requested_by?: string;
          seen_at?: string | null;
          seen_by?: string | null;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "purchase_requests_decided_by_fkey";
            columns: ["decided_by"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchase_requests_decided_by_fkey";
            columns: ["decided_by"];
            isOneToOne: false;
            referencedRelation: "v_staff_names";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchase_requests_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchase_requests_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "v_tasks_today";
            referencedColumns: ["location_id"];
          },
          {
            foreignKeyName: "purchase_requests_requested_by_fkey";
            columns: ["requested_by"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchase_requests_requested_by_fkey";
            columns: ["requested_by"];
            isOneToOne: false;
            referencedRelation: "v_staff_names";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchase_requests_seen_by_fkey";
            columns: ["seen_by"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchase_requests_seen_by_fkey";
            columns: ["seen_by"];
            isOneToOne: false;
            referencedRelation: "v_staff_names";
            referencedColumns: ["id"];
          },
        ];
      };
      push_subscriptions: {
        Row: {
          auth_key: string;
          created_at: string;
          endpoint: string;
          id: string;
          last_used_at: string | null;
          p256dh: string;
          staff_id: string;
          user_agent: string | null;
        };
        ComputedFields: never;
        Insert: {
          auth_key: string;
          created_at?: string;
          endpoint: string;
          id?: string;
          last_used_at?: string | null;
          p256dh: string;
          staff_id: string;
          user_agent?: string | null;
        };
        Update: {
          auth_key?: string;
          created_at?: string;
          endpoint?: string;
          id?: string;
          last_used_at?: string | null;
          p256dh?: string;
          staff_id?: string;
          user_agent?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "push_subscriptions_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "v_staff_names";
            referencedColumns: ["id"];
          },
        ];
      };
      raw_count_lines: {
        Row: {
          count_id: string;
          entered_parts: Json | null;
          entered_qty: number;
          entered_unit_id: string | null;
          id: string;
          material_id: string;
          qty_base: number;
        };
        ComputedFields: never;
        Insert: {
          count_id: string;
          entered_parts?: Json | null;
          entered_qty: number;
          entered_unit_id?: string | null;
          id?: string;
          material_id: string;
          qty_base: number;
        };
        Update: {
          count_id?: string;
          entered_parts?: Json | null;
          entered_qty?: number;
          entered_unit_id?: string | null;
          id?: string;
          material_id?: string;
          qty_base?: number;
        };
        Relationships: [
          {
            foreignKeyName: "raw_count_lines_count_id_fkey";
            columns: ["count_id"];
            isOneToOne: false;
            referencedRelation: "raw_counts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "raw_count_lines_entered_unit_id_fkey";
            columns: ["entered_unit_id"];
            isOneToOne: false;
            referencedRelation: "raw_material_units";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "raw_count_lines_material_id_fkey";
            columns: ["material_id"];
            isOneToOne: false;
            referencedRelation: "raw_materials";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "raw_count_lines_material_id_fkey";
            columns: ["material_id"];
            isOneToOne: false;
            referencedRelation: "v_purchase_materials";
            referencedColumns: ["material_id"];
          },
          {
            foreignKeyName: "raw_count_lines_material_id_fkey";
            columns: ["material_id"];
            isOneToOne: false;
            referencedRelation: "v_raw_stock";
            referencedColumns: ["material_id"];
          },
        ];
      };
      raw_counts: {
        Row: {
          business_date: string;
          confirmed_at: string | null;
          counted_by: string;
          created_at: string;
          id: string;
          location_id: string;
          started_at: string;
          status: Database["public"]["Enums"]["count_status"];
        };
        ComputedFields: never;
        Insert: {
          business_date?: string;
          confirmed_at?: string | null;
          counted_by: string;
          created_at?: string;
          id?: string;
          location_id: string;
          started_at?: string;
          status?: Database["public"]["Enums"]["count_status"];
        };
        Update: {
          business_date?: string;
          confirmed_at?: string | null;
          counted_by?: string;
          created_at?: string;
          id?: string;
          location_id?: string;
          started_at?: string;
          status?: Database["public"]["Enums"]["count_status"];
        };
        Relationships: [
          {
            foreignKeyName: "raw_counts_counted_by_fkey";
            columns: ["counted_by"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "raw_counts_counted_by_fkey";
            columns: ["counted_by"];
            isOneToOne: false;
            referencedRelation: "v_staff_names";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "raw_counts_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "raw_counts_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "v_tasks_today";
            referencedColumns: ["location_id"];
          },
        ];
      };
      raw_material_prices: {
        Row: {
          id: number;
          material_id: string;
          price: number;
          price_per_base: number;
          set_at: string;
          set_by: string | null;
          unit_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          id?: never;
          material_id: string;
          price: number;
          price_per_base: number;
          set_at?: string;
          set_by?: string | null;
          unit_id?: string | null;
        };
        Update: {
          id?: never;
          material_id?: string;
          price?: number;
          price_per_base?: number;
          set_at?: string;
          set_by?: string | null;
          unit_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "raw_material_prices_material_id_fkey";
            columns: ["material_id"];
            isOneToOne: false;
            referencedRelation: "raw_materials";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "raw_material_prices_material_id_fkey";
            columns: ["material_id"];
            isOneToOne: false;
            referencedRelation: "v_purchase_materials";
            referencedColumns: ["material_id"];
          },
          {
            foreignKeyName: "raw_material_prices_material_id_fkey";
            columns: ["material_id"];
            isOneToOne: false;
            referencedRelation: "v_raw_stock";
            referencedColumns: ["material_id"];
          },
          {
            foreignKeyName: "raw_material_prices_set_by_fkey";
            columns: ["set_by"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "raw_material_prices_set_by_fkey";
            columns: ["set_by"];
            isOneToOne: false;
            referencedRelation: "v_staff_names";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "raw_material_prices_unit_id_fkey";
            columns: ["unit_id"];
            isOneToOne: false;
            referencedRelation: "raw_material_units";
            referencedColumns: ["id"];
          },
        ];
      };
      raw_material_units: {
        Row: {
          factor_to_base: number;
          id: string;
          is_active: boolean;
          material_id: string;
          unit_name: string;
        };
        ComputedFields: never;
        Insert: {
          factor_to_base: number;
          id?: string;
          is_active?: boolean;
          material_id: string;
          unit_name: string;
        };
        Update: {
          factor_to_base?: number;
          id?: string;
          is_active?: boolean;
          material_id?: string;
          unit_name?: string;
        };
        Relationships: [
          {
            foreignKeyName: "raw_material_units_material_id_fkey";
            columns: ["material_id"];
            isOneToOne: false;
            referencedRelation: "raw_materials";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "raw_material_units_material_id_fkey";
            columns: ["material_id"];
            isOneToOne: false;
            referencedRelation: "v_purchase_materials";
            referencedColumns: ["material_id"];
          },
          {
            foreignKeyName: "raw_material_units_material_id_fkey";
            columns: ["material_id"];
            isOneToOne: false;
            referencedRelation: "v_raw_stock";
            referencedColumns: ["material_id"];
          },
        ];
      };
      raw_materials: {
        Row: {
          base_unit: string;
          branch_order_unit_id: string | null;
          branch_orderable: boolean;
          category_id: string | null;
          code: string | null;
          count_group: string | null;
          created_at: string;
          id: string;
          is_active: boolean;
          min_qty: number;
          name: string;
          sort_order: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          base_unit: string;
          branch_order_unit_id?: string | null;
          branch_orderable?: boolean;
          category_id?: string | null;
          code?: string | null;
          count_group?: string | null;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          min_qty?: number;
          name: string;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          base_unit?: string;
          branch_order_unit_id?: string | null;
          branch_orderable?: boolean;
          category_id?: string | null;
          code?: string | null;
          count_group?: string | null;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          min_qty?: number;
          name?: string;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "raw_materials_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "lookup_options";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "raw_materials_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "v_lookup_options";
            referencedColumns: ["id"];
          },
        ];
      };
      raw_movements: {
        Row: {
          correction_audit_id: number | null;
          created_by: string | null;
          entered_qty: number | null;
          entered_unit_id: string | null;
          id: number;
          invoice_photo_path: string | null;
          location_id: string;
          material_id: string;
          movement_type: Database["public"]["Enums"]["raw_movement_type"];
          occurred_at: string;
          purchase_order_line_id: string | null;
          qty_base: number;
          raw_count_line_id: string | null;
          raw_request_line_id: string | null;
          recorded_at: string;
          supplier_name: string | null;
          supplier_option_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          correction_audit_id?: number | null;
          created_by?: string | null;
          entered_qty?: number | null;
          entered_unit_id?: string | null;
          id?: never;
          invoice_photo_path?: string | null;
          location_id: string;
          material_id: string;
          movement_type: Database["public"]["Enums"]["raw_movement_type"];
          occurred_at: string;
          purchase_order_line_id?: string | null;
          qty_base: number;
          raw_count_line_id?: string | null;
          raw_request_line_id?: string | null;
          recorded_at?: string;
          supplier_name?: string | null;
          supplier_option_id?: string | null;
        };
        Update: {
          correction_audit_id?: number | null;
          created_by?: string | null;
          entered_qty?: number | null;
          entered_unit_id?: string | null;
          id?: never;
          invoice_photo_path?: string | null;
          location_id?: string;
          material_id?: string;
          movement_type?: Database["public"]["Enums"]["raw_movement_type"];
          occurred_at?: string;
          purchase_order_line_id?: string | null;
          qty_base?: number;
          raw_count_line_id?: string | null;
          raw_request_line_id?: string | null;
          recorded_at?: string;
          supplier_name?: string | null;
          supplier_option_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "raw_movements_correction_audit_id_fkey";
            columns: ["correction_audit_id"];
            isOneToOne: false;
            referencedRelation: "audit_log";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "raw_movements_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "raw_movements_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "v_staff_names";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "raw_movements_entered_unit_id_fkey";
            columns: ["entered_unit_id"];
            isOneToOne: false;
            referencedRelation: "raw_material_units";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "raw_movements_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "raw_movements_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "v_tasks_today";
            referencedColumns: ["location_id"];
          },
          {
            foreignKeyName: "raw_movements_material_id_fkey";
            columns: ["material_id"];
            isOneToOne: false;
            referencedRelation: "raw_materials";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "raw_movements_material_id_fkey";
            columns: ["material_id"];
            isOneToOne: false;
            referencedRelation: "v_purchase_materials";
            referencedColumns: ["material_id"];
          },
          {
            foreignKeyName: "raw_movements_material_id_fkey";
            columns: ["material_id"];
            isOneToOne: false;
            referencedRelation: "v_raw_stock";
            referencedColumns: ["material_id"];
          },
          {
            foreignKeyName: "raw_movements_purchase_order_line_id_fkey";
            columns: ["purchase_order_line_id"];
            isOneToOne: false;
            referencedRelation: "purchase_order_lines";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "raw_movements_raw_count_line_id_fkey";
            columns: ["raw_count_line_id"];
            isOneToOne: false;
            referencedRelation: "raw_count_lines";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "raw_movements_raw_request_line_id_fkey";
            columns: ["raw_request_line_id"];
            isOneToOne: false;
            referencedRelation: "raw_request_lines";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "raw_movements_supplier_option_id_fkey";
            columns: ["supplier_option_id"];
            isOneToOne: false;
            referencedRelation: "lookup_options";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "raw_movements_supplier_option_id_fkey";
            columns: ["supplier_option_id"];
            isOneToOne: false;
            referencedRelation: "v_lookup_options";
            referencedColumns: ["id"];
          },
        ];
      };
      raw_request_lines: {
        Row: {
          id: string;
          material_id: string;
          qty_base: number;
          received_qty_base: number | null;
          request_id: string;
          sent_qty_base: number | null;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          material_id: string;
          qty_base: number;
          received_qty_base?: number | null;
          request_id: string;
          sent_qty_base?: number | null;
        };
        Update: {
          id?: string;
          material_id?: string;
          qty_base?: number;
          received_qty_base?: number | null;
          request_id?: string;
          sent_qty_base?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "raw_request_lines_material_id_fkey";
            columns: ["material_id"];
            isOneToOne: false;
            referencedRelation: "raw_materials";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "raw_request_lines_material_id_fkey";
            columns: ["material_id"];
            isOneToOne: false;
            referencedRelation: "v_purchase_materials";
            referencedColumns: ["material_id"];
          },
          {
            foreignKeyName: "raw_request_lines_material_id_fkey";
            columns: ["material_id"];
            isOneToOne: false;
            referencedRelation: "v_raw_stock";
            referencedColumns: ["material_id"];
          },
          {
            foreignKeyName: "raw_request_lines_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "raw_requests";
            referencedColumns: ["id"];
          },
        ];
      };
      raw_requests: {
        Row: {
          branch_id: string;
          closed_at: string | null;
          closed_by: string | null;
          factory_id: string;
          id: string;
          note: string | null;
          receipt_tracked: boolean;
          received_at: string | null;
          received_by: string | null;
          requested_at: string;
          requested_by: string;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          branch_id: string;
          closed_at?: string | null;
          closed_by?: string | null;
          factory_id: string;
          id?: string;
          note?: string | null;
          receipt_tracked?: boolean;
          received_at?: string | null;
          received_by?: string | null;
          requested_at?: string;
          requested_by: string;
          status?: string;
        };
        Update: {
          branch_id?: string;
          closed_at?: string | null;
          closed_by?: string | null;
          factory_id?: string;
          id?: string;
          note?: string | null;
          receipt_tracked?: boolean;
          received_at?: string | null;
          received_by?: string | null;
          requested_at?: string;
          requested_by?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "raw_requests_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "raw_requests_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "v_tasks_today";
            referencedColumns: ["location_id"];
          },
          {
            foreignKeyName: "raw_requests_closed_by_fkey";
            columns: ["closed_by"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "raw_requests_closed_by_fkey";
            columns: ["closed_by"];
            isOneToOne: false;
            referencedRelation: "v_staff_names";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "raw_requests_factory_id_fkey";
            columns: ["factory_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "raw_requests_factory_id_fkey";
            columns: ["factory_id"];
            isOneToOne: false;
            referencedRelation: "v_tasks_today";
            referencedColumns: ["location_id"];
          },
          {
            foreignKeyName: "raw_requests_received_by_fkey";
            columns: ["received_by"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "raw_requests_received_by_fkey";
            columns: ["received_by"];
            isOneToOne: false;
            referencedRelation: "v_staff_names";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "raw_requests_requested_by_fkey";
            columns: ["requested_by"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "raw_requests_requested_by_fkey";
            columns: ["requested_by"];
            isOneToOne: false;
            referencedRelation: "v_staff_names";
            referencedColumns: ["id"];
          },
        ];
      };
      receipt_lines: {
        Row: {
          damage_waste_id: string | null;
          damaged_pieces: number;
          dispatch_line_id: string;
          id: string;
          loose_pieces: number;
          note: string | null;
          pieces_per_cake_snapshot: number | null;
          qty_pieces: number | null;
          receipt_id: string;
          resolution: Database["public"]["Enums"]["discrepancy_resolution"] | null;
          resolution_link: string | null;
          resolution_location_id: string | null;
          resolution_moves: Json | null;
          resolution_note: string | null;
          resolved_at: string | null;
          resolved_by: string | null;
          whole_cakes: number;
        };
        ComputedFields: never;
        Insert: {
          damage_waste_id?: string | null;
          damaged_pieces?: number;
          dispatch_line_id: string;
          id?: string;
          loose_pieces?: number;
          note?: string | null;
          pieces_per_cake_snapshot?: number | null;
          qty_pieces?: never;
          receipt_id: string;
          resolution?: Database["public"]["Enums"]["discrepancy_resolution"] | null;
          resolution_link?: string | null;
          resolution_location_id?: string | null;
          resolution_moves?: Json | null;
          resolution_note?: string | null;
          resolved_at?: string | null;
          resolved_by?: string | null;
          whole_cakes?: number;
        };
        Update: {
          damage_waste_id?: string | null;
          damaged_pieces?: number;
          dispatch_line_id?: string;
          id?: string;
          loose_pieces?: number;
          note?: string | null;
          pieces_per_cake_snapshot?: number | null;
          qty_pieces?: never;
          receipt_id?: string;
          resolution?: Database["public"]["Enums"]["discrepancy_resolution"] | null;
          resolution_link?: string | null;
          resolution_location_id?: string | null;
          resolution_moves?: Json | null;
          resolution_note?: string | null;
          resolved_at?: string | null;
          resolved_by?: string | null;
          whole_cakes?: number;
        };
        Relationships: [
          {
            foreignKeyName: "receipt_lines_damage_waste_id_fkey";
            columns: ["damage_waste_id"];
            isOneToOne: false;
            referencedRelation: "waste_records";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "receipt_lines_dispatch_line_id_fkey";
            columns: ["dispatch_line_id"];
            isOneToOne: true;
            referencedRelation: "dispatch_lines";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "receipt_lines_receipt_id_fkey";
            columns: ["receipt_id"];
            isOneToOne: false;
            referencedRelation: "receipts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "receipt_lines_resolution_link_fkey";
            columns: ["resolution_link"];
            isOneToOne: false;
            referencedRelation: "receipt_lines";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "receipt_lines_resolution_location_id_fkey";
            columns: ["resolution_location_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "receipt_lines_resolution_location_id_fkey";
            columns: ["resolution_location_id"];
            isOneToOne: false;
            referencedRelation: "v_tasks_today";
            referencedColumns: ["location_id"];
          },
          {
            foreignKeyName: "receipt_lines_resolved_by_fkey";
            columns: ["resolved_by"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "receipt_lines_resolved_by_fkey";
            columns: ["resolved_by"];
            isOneToOne: false;
            referencedRelation: "v_staff_names";
            referencedColumns: ["id"];
          },
        ];
      };
      receipts: {
        Row: {
          dispatch_id: string;
          id: string;
          location_id: string;
          received_at: string;
          received_by: string;
        };
        ComputedFields: never;
        Insert: {
          dispatch_id: string;
          id?: string;
          location_id: string;
          received_at?: string;
          received_by: string;
        };
        Update: {
          dispatch_id?: string;
          id?: string;
          location_id?: string;
          received_at?: string;
          received_by?: string;
        };
        Relationships: [
          {
            foreignKeyName: "receipts_dispatch_id_fkey";
            columns: ["dispatch_id"];
            isOneToOne: true;
            referencedRelation: "dispatches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "receipts_dispatch_id_fkey";
            columns: ["dispatch_id"];
            isOneToOne: true;
            referencedRelation: "v_unreceived_dispatches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "receipts_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "receipts_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "v_tasks_today";
            referencedColumns: ["location_id"];
          },
          {
            foreignKeyName: "receipts_received_by_fkey";
            columns: ["received_by"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "receipts_received_by_fkey";
            columns: ["received_by"];
            isOneToOne: false;
            referencedRelation: "v_staff_names";
            referencedColumns: ["id"];
          },
        ];
      };
      request_mark_outs: {
        Row: {
          marked_at: string;
          marked_by: string;
          previous_status: Database["public"]["Enums"]["request_status"];
          request_id: string;
        };
        ComputedFields: never;
        Insert: {
          marked_at?: string;
          marked_by: string;
          previous_status: Database["public"]["Enums"]["request_status"];
          request_id: string;
        };
        Update: {
          marked_at?: string;
          marked_by?: string;
          previous_status?: Database["public"]["Enums"]["request_status"];
          request_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "request_mark_outs_marked_by_fkey";
            columns: ["marked_by"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "request_mark_outs_marked_by_fkey";
            columns: ["marked_by"];
            isOneToOne: false;
            referencedRelation: "v_staff_names";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "request_mark_outs_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: true;
            referencedRelation: "stock_requests";
            referencedColumns: ["id"];
          },
        ];
      };
      return_dispositions: {
        Row: {
          decided_at: string;
          decided_by: string;
          id: string;
          receipt_line_id: string;
          to_stock_batch_id: string | null;
          to_stock_pieces: number;
          to_waste_pieces: number;
          waste_record_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          decided_at?: string;
          decided_by: string;
          id?: string;
          receipt_line_id: string;
          to_stock_batch_id?: string | null;
          to_stock_pieces?: number;
          to_waste_pieces?: number;
          waste_record_id?: string | null;
        };
        Update: {
          decided_at?: string;
          decided_by?: string;
          id?: string;
          receipt_line_id?: string;
          to_stock_batch_id?: string | null;
          to_stock_pieces?: number;
          to_waste_pieces?: number;
          waste_record_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "return_dispositions_decided_by_fkey";
            columns: ["decided_by"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "return_dispositions_decided_by_fkey";
            columns: ["decided_by"];
            isOneToOne: false;
            referencedRelation: "v_staff_names";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "return_dispositions_receipt_line_id_fkey";
            columns: ["receipt_line_id"];
            isOneToOne: false;
            referencedRelation: "receipt_lines";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "return_dispositions_to_stock_batch_id_fkey";
            columns: ["to_stock_batch_id"];
            isOneToOne: false;
            referencedRelation: "batches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "return_dispositions_to_stock_batch_id_fkey";
            columns: ["to_stock_batch_id"];
            isOneToOne: false;
            referencedRelation: "v_factory_batches";
            referencedColumns: ["batch_id"];
          },
          {
            foreignKeyName: "return_dispositions_waste_record_id_fkey";
            columns: ["waste_record_id"];
            isOneToOne: false;
            referencedRelation: "waste_records";
            referencedColumns: ["id"];
          },
        ];
      };
      staff: {
        Row: {
          created_at: string;
          created_by: string | null;
          failed_pin_attempts: number;
          full_name: string;
          id: string;
          is_active: boolean;
          last_login_at: string | null;
          location_id: string | null;
          locked_until: string | null;
          phone: string;
          requires_admin_reset: boolean;
          updated_at: string;
          username: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          failed_pin_attempts?: number;
          full_name: string;
          id: string;
          is_active?: boolean;
          last_login_at?: string | null;
          location_id?: string | null;
          locked_until?: string | null;
          phone: string;
          requires_admin_reset?: boolean;
          updated_at?: string;
          username?: string | null;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          failed_pin_attempts?: number;
          full_name?: string;
          id?: string;
          is_active?: boolean;
          last_login_at?: string | null;
          location_id?: string | null;
          locked_until?: string | null;
          phone?: string;
          requires_admin_reset?: boolean;
          updated_at?: string;
          username?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "staff_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "staff_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "v_staff_names";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "staff_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "staff_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "v_tasks_today";
            referencedColumns: ["location_id"];
          },
        ];
      };
      staff_roles: {
        Row: {
          granted_at: string;
          granted_by: string | null;
          role: Database["public"]["Enums"]["app_role"];
          staff_id: string;
        };
        ComputedFields: never;
        Insert: {
          granted_at?: string;
          granted_by?: string | null;
          role: Database["public"]["Enums"]["app_role"];
          staff_id: string;
        };
        Update: {
          granted_at?: string;
          granted_by?: string | null;
          role?: Database["public"]["Enums"]["app_role"];
          staff_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "staff_roles_granted_by_fkey";
            columns: ["granted_by"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "staff_roles_granted_by_fkey";
            columns: ["granted_by"];
            isOneToOne: false;
            referencedRelation: "v_staff_names";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "staff_roles_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "staff_roles_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "v_staff_names";
            referencedColumns: ["id"];
          },
        ];
      };
      stock_count_lines: {
        Row: {
          batch_id: string | null;
          count_id: string;
          created_at: string;
          id: string;
          loose_pieces: number;
          ocr_loose_pieces: number | null;
          ocr_pieces_confidence: number | null;
          ocr_whole_cakes: number | null;
          ocr_whole_confidence: number | null;
          pieces_per_cake_snapshot: number | null;
          product_id: string;
          qty_pieces: number | null;
          whole_cakes: number;
        };
        ComputedFields: never;
        Insert: {
          batch_id?: string | null;
          count_id: string;
          created_at?: string;
          id?: string;
          loose_pieces?: number;
          ocr_loose_pieces?: number | null;
          ocr_pieces_confidence?: number | null;
          ocr_whole_cakes?: number | null;
          ocr_whole_confidence?: number | null;
          pieces_per_cake_snapshot?: number | null;
          product_id: string;
          qty_pieces?: never;
          whole_cakes?: number;
        };
        Update: {
          batch_id?: string | null;
          count_id?: string;
          created_at?: string;
          id?: string;
          loose_pieces?: number;
          ocr_loose_pieces?: number | null;
          ocr_pieces_confidence?: number | null;
          ocr_whole_cakes?: number | null;
          ocr_whole_confidence?: number | null;
          pieces_per_cake_snapshot?: number | null;
          product_id?: string;
          qty_pieces?: never;
          whole_cakes?: number;
        };
        Relationships: [
          {
            foreignKeyName: "stock_count_lines_batch_id_fkey";
            columns: ["batch_id"];
            isOneToOne: false;
            referencedRelation: "batches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_count_lines_batch_id_fkey";
            columns: ["batch_id"];
            isOneToOne: false;
            referencedRelation: "v_factory_batches";
            referencedColumns: ["batch_id"];
          },
          {
            foreignKeyName: "stock_count_lines_count_id_fkey";
            columns: ["count_id"];
            isOneToOne: false;
            referencedRelation: "stock_counts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_count_lines_count_id_fkey";
            columns: ["count_id"];
            isOneToOne: false;
            referencedRelation: "v_count_consumption";
            referencedColumns: ["count_id"];
          },
          {
            foreignKeyName: "stock_count_lines_count_id_fkey";
            columns: ["count_id"];
            isOneToOne: false;
            referencedRelation: "v_count_list";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_count_lines_count_id_fkey";
            columns: ["count_id"];
            isOneToOne: false;
            referencedRelation: "v_count_slots_today";
            referencedColumns: ["count_id"];
          },
          {
            foreignKeyName: "stock_count_lines_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_count_lines_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_count_lines_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products_before_kind";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_count_lines_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products_before_shelf_life";
            referencedColumns: ["id"];
          },
        ];
      };
      stock_counts: {
        Row: {
          business_date: string;
          confirmed_at: string | null;
          counted_by: string;
          created_at: string;
          form_version_id: string | null;
          id: string;
          is_opening: boolean;
          location_id: string;
          method: Database["public"]["Enums"]["count_method"];
          photo_path: string | null;
          schedule_id: string | null;
          scope: string;
          started_at: string;
          status: Database["public"]["Enums"]["count_status"];
        };
        ComputedFields: never;
        Insert: {
          business_date?: string;
          confirmed_at?: string | null;
          counted_by: string;
          created_at?: string;
          form_version_id?: string | null;
          id?: string;
          is_opening?: boolean;
          location_id: string;
          method: Database["public"]["Enums"]["count_method"];
          photo_path?: string | null;
          schedule_id?: string | null;
          scope?: string;
          started_at?: string;
          status?: Database["public"]["Enums"]["count_status"];
        };
        Update: {
          business_date?: string;
          confirmed_at?: string | null;
          counted_by?: string;
          created_at?: string;
          form_version_id?: string | null;
          id?: string;
          is_opening?: boolean;
          location_id?: string;
          method?: Database["public"]["Enums"]["count_method"];
          photo_path?: string | null;
          schedule_id?: string | null;
          scope?: string;
          started_at?: string;
          status?: Database["public"]["Enums"]["count_status"];
        };
        Relationships: [
          {
            foreignKeyName: "stock_counts_counted_by_fkey";
            columns: ["counted_by"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_counts_counted_by_fkey";
            columns: ["counted_by"];
            isOneToOne: false;
            referencedRelation: "v_staff_names";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_counts_form_version_id_fkey";
            columns: ["form_version_id"];
            isOneToOne: false;
            referencedRelation: "count_form_versions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_counts_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_counts_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "v_tasks_today";
            referencedColumns: ["location_id"];
          },
          {
            foreignKeyName: "stock_counts_schedule_id_fkey";
            columns: ["schedule_id"];
            isOneToOne: false;
            referencedRelation: "count_schedules";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_counts_schedule_id_fkey";
            columns: ["schedule_id"];
            isOneToOne: false;
            referencedRelation: "v_count_slots_today";
            referencedColumns: ["schedule_id"];
          },
        ];
      };
      stock_movements: {
        Row: {
          batch_id: string | null;
          correction_audit_id: number | null;
          count_line_id: string | null;
          created_by: string | null;
          dispatch_line_id: string | null;
          id: number;
          location_id: string;
          movement_type: Database["public"]["Enums"]["movement_type"];
          occurred_at: string;
          product_id: string;
          production_line_id: string | null;
          qty_pieces: number;
          receipt_line_id: string | null;
          recorded_at: string;
          return_disposition_id: string | null;
          waste_record_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          batch_id?: string | null;
          correction_audit_id?: number | null;
          count_line_id?: string | null;
          created_by?: string | null;
          dispatch_line_id?: string | null;
          id?: never;
          location_id: string;
          movement_type: Database["public"]["Enums"]["movement_type"];
          occurred_at: string;
          product_id: string;
          production_line_id?: string | null;
          qty_pieces: number;
          receipt_line_id?: string | null;
          recorded_at?: string;
          return_disposition_id?: string | null;
          waste_record_id?: string | null;
        };
        Update: {
          batch_id?: string | null;
          correction_audit_id?: number | null;
          count_line_id?: string | null;
          created_by?: string | null;
          dispatch_line_id?: string | null;
          id?: never;
          location_id?: string;
          movement_type?: Database["public"]["Enums"]["movement_type"];
          occurred_at?: string;
          product_id?: string;
          production_line_id?: string | null;
          qty_pieces?: number;
          receipt_line_id?: string | null;
          recorded_at?: string;
          return_disposition_id?: string | null;
          waste_record_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "stock_movements_batch_id_fkey";
            columns: ["batch_id"];
            isOneToOne: false;
            referencedRelation: "batches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_batch_id_fkey";
            columns: ["batch_id"];
            isOneToOne: false;
            referencedRelation: "v_factory_batches";
            referencedColumns: ["batch_id"];
          },
          {
            foreignKeyName: "stock_movements_correction_audit_id_fkey";
            columns: ["correction_audit_id"];
            isOneToOne: false;
            referencedRelation: "audit_log";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_count_line_id_fkey";
            columns: ["count_line_id"];
            isOneToOne: false;
            referencedRelation: "stock_count_lines";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "v_staff_names";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_dispatch_line_id_fkey";
            columns: ["dispatch_line_id"];
            isOneToOne: false;
            referencedRelation: "dispatch_lines";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "v_tasks_today";
            referencedColumns: ["location_id"];
          },
          {
            foreignKeyName: "stock_movements_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products_before_kind";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products_before_shelf_life";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_production_line_id_fkey";
            columns: ["production_line_id"];
            isOneToOne: false;
            referencedRelation: "production_lines";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_receipt_line_id_fkey";
            columns: ["receipt_line_id"];
            isOneToOne: false;
            referencedRelation: "receipt_lines";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_return_disposition_id_fkey";
            columns: ["return_disposition_id"];
            isOneToOne: false;
            referencedRelation: "return_dispositions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_waste_record_id_fkey";
            columns: ["waste_record_id"];
            isOneToOne: false;
            referencedRelation: "waste_records";
            referencedColumns: ["id"];
          },
        ];
      };
      stock_request_lines: {
        Row: {
          id: string;
          loose_pieces: number;
          pieces_per_cake_snapshot: number | null;
          product_id: string;
          qty_pieces: number | null;
          request_id: string;
          suggested_pieces: number | null;
          whole_cakes: number;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          loose_pieces?: number;
          pieces_per_cake_snapshot?: number | null;
          product_id: string;
          qty_pieces?: never;
          request_id: string;
          suggested_pieces?: number | null;
          whole_cakes?: number;
        };
        Update: {
          id?: string;
          loose_pieces?: number;
          pieces_per_cake_snapshot?: number | null;
          product_id?: string;
          qty_pieces?: never;
          request_id?: string;
          suggested_pieces?: number | null;
          whole_cakes?: number;
        };
        Relationships: [
          {
            foreignKeyName: "stock_request_lines_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_request_lines_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_request_lines_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products_before_kind";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_request_lines_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products_before_shelf_life";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_request_lines_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "stock_requests";
            referencedColumns: ["id"];
          },
        ];
      };
      stock_request_missing: {
        Row: {
          product_id: string;
          request_id: string;
          suggested_pieces: number;
        };
        ComputedFields: never;
        Insert: {
          product_id: string;
          request_id: string;
          suggested_pieces: number;
        };
        Update: {
          product_id?: string;
          request_id?: string;
          suggested_pieces?: number;
        };
        Relationships: [
          {
            foreignKeyName: "stock_request_missing_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_request_missing_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_request_missing_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products_before_kind";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_request_missing_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products_before_shelf_life";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_request_missing_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "stock_requests";
            referencedColumns: ["id"];
          },
        ];
      };
      stock_requests: {
        Row: {
          approved_at: string | null;
          approved_by: string | null;
          id: string;
          letters: string | null;
          note: string | null;
          replaces_request_id: string | null;
          requested_at: string;
          requested_by: string;
          requesting_location_id: string;
          status: Database["public"]["Enums"]["request_status"];
          supplying_location_id: string;
        };
        ComputedFields: never;
        Insert: {
          approved_at?: string | null;
          approved_by?: string | null;
          id?: string;
          letters?: string | null;
          note?: string | null;
          replaces_request_id?: string | null;
          requested_at?: string;
          requested_by: string;
          requesting_location_id: string;
          status?: Database["public"]["Enums"]["request_status"];
          supplying_location_id: string;
        };
        Update: {
          approved_at?: string | null;
          approved_by?: string | null;
          id?: string;
          letters?: string | null;
          note?: string | null;
          replaces_request_id?: string | null;
          requested_at?: string;
          requested_by?: string;
          requesting_location_id?: string;
          status?: Database["public"]["Enums"]["request_status"];
          supplying_location_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "stock_requests_approved_by_fkey";
            columns: ["approved_by"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_requests_approved_by_fkey";
            columns: ["approved_by"];
            isOneToOne: false;
            referencedRelation: "v_staff_names";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_requests_replaces_request_id_fkey";
            columns: ["replaces_request_id"];
            isOneToOne: true;
            referencedRelation: "stock_requests";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_requests_requested_by_fkey";
            columns: ["requested_by"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_requests_requested_by_fkey";
            columns: ["requested_by"];
            isOneToOne: false;
            referencedRelation: "v_staff_names";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_requests_requesting_location_id_fkey";
            columns: ["requesting_location_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_requests_requesting_location_id_fkey";
            columns: ["requesting_location_id"];
            isOneToOne: false;
            referencedRelation: "v_tasks_today";
            referencedColumns: ["location_id"];
          },
          {
            foreignKeyName: "stock_requests_supplying_location_id_fkey";
            columns: ["supplying_location_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_requests_supplying_location_id_fkey";
            columns: ["supplying_location_id"];
            isOneToOne: false;
            referencedRelation: "v_tasks_today";
            referencedColumns: ["location_id"];
          },
        ];
      };
      submission_keys: {
        Row: {
          action: string;
          created_at: string;
          key: string;
          result: Json | null;
          staff_id: string;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          created_at?: string;
          key: string;
          result?: Json | null;
          staff_id: string;
          status?: string;
        };
        Update: {
          action?: string;
          created_at?: string;
          key?: string;
          result?: Json | null;
          staff_id?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "submission_keys_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "submission_keys_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "v_staff_names";
            referencedColumns: ["id"];
          },
        ];
      };
      task_runs: {
        Row: {
          done_at: string;
          done_by: string;
          due_date: string;
          id: string;
          location_id: string;
          note: string | null;
          photo_path: string | null;
          template_id: string;
        };
        ComputedFields: never;
        Insert: {
          done_at?: string;
          done_by: string;
          due_date: string;
          id?: string;
          location_id: string;
          note?: string | null;
          photo_path?: string | null;
          template_id: string;
        };
        Update: {
          done_at?: string;
          done_by?: string;
          due_date?: string;
          id?: string;
          location_id?: string;
          note?: string | null;
          photo_path?: string | null;
          template_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "task_runs_done_by_fkey";
            columns: ["done_by"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "task_runs_done_by_fkey";
            columns: ["done_by"];
            isOneToOne: false;
            referencedRelation: "v_staff_names";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "task_runs_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "task_runs_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "v_tasks_today";
            referencedColumns: ["location_id"];
          },
          {
            foreignKeyName: "task_runs_template_id_fkey";
            columns: ["template_id"];
            isOneToOne: false;
            referencedRelation: "task_templates";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "task_runs_template_id_fkey";
            columns: ["template_id"];
            isOneToOne: false;
            referencedRelation: "v_tasks_today";
            referencedColumns: ["template_id"];
          },
        ];
      };
      task_templates: {
        Row: {
          created_at: string;
          created_by: string | null;
          description: string | null;
          due_time: string;
          frequency: string;
          id: string;
          is_active: boolean;
          location_ids: string[] | null;
          month_day: number | null;
          requires_photo: boolean;
          role: Database["public"]["Enums"]["app_role"];
          sort_order: number;
          title: string;
          weekdays: number[] | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          due_time?: string;
          frequency?: string;
          id?: string;
          is_active?: boolean;
          location_ids?: string[] | null;
          month_day?: number | null;
          requires_photo?: boolean;
          role?: Database["public"]["Enums"]["app_role"];
          sort_order?: number;
          title: string;
          weekdays?: number[] | null;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          due_time?: string;
          frequency?: string;
          id?: string;
          is_active?: boolean;
          location_ids?: string[] | null;
          month_day?: number | null;
          requires_photo?: boolean;
          role?: Database["public"]["Enums"]["app_role"];
          sort_order?: number;
          title?: string;
          weekdays?: number[] | null;
        };
        Relationships: [
          {
            foreignKeyName: "task_templates_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "task_templates_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "v_staff_names";
            referencedColumns: ["id"];
          },
        ];
      };
      waste_records: {
        Row: {
          batch_id: string | null;
          created_at: string;
          entered_qty: number;
          entered_unit: Database["public"]["Enums"]["entry_unit"];
          id: string;
          location_id: string;
          occurred_at: string;
          photo_path: string | null;
          pieces_per_cake_snapshot: number | null;
          product_id: string;
          qty_pieces: number | null;
          reason: Database["public"]["Enums"]["waste_reason"];
          reason_note: string | null;
          reason_option_id: string | null;
          recorded_by: string;
        };
        ComputedFields: never;
        Insert: {
          batch_id?: string | null;
          created_at?: string;
          entered_qty: number;
          entered_unit: Database["public"]["Enums"]["entry_unit"];
          id?: string;
          location_id: string;
          occurred_at?: string;
          photo_path?: string | null;
          pieces_per_cake_snapshot?: number | null;
          product_id: string;
          qty_pieces?: never;
          reason: Database["public"]["Enums"]["waste_reason"];
          reason_note?: string | null;
          reason_option_id?: string | null;
          recorded_by: string;
        };
        Update: {
          batch_id?: string | null;
          created_at?: string;
          entered_qty?: number;
          entered_unit?: Database["public"]["Enums"]["entry_unit"];
          id?: string;
          location_id?: string;
          occurred_at?: string;
          photo_path?: string | null;
          pieces_per_cake_snapshot?: number | null;
          product_id?: string;
          qty_pieces?: never;
          reason?: Database["public"]["Enums"]["waste_reason"];
          reason_note?: string | null;
          reason_option_id?: string | null;
          recorded_by?: string;
        };
        Relationships: [
          {
            foreignKeyName: "waste_records_batch_id_fkey";
            columns: ["batch_id"];
            isOneToOne: false;
            referencedRelation: "batches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "waste_records_batch_id_fkey";
            columns: ["batch_id"];
            isOneToOne: false;
            referencedRelation: "v_factory_batches";
            referencedColumns: ["batch_id"];
          },
          {
            foreignKeyName: "waste_records_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "waste_records_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "v_tasks_today";
            referencedColumns: ["location_id"];
          },
          {
            foreignKeyName: "waste_records_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "waste_records_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "waste_records_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products_before_kind";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "waste_records_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products_before_shelf_life";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "waste_records_reason_option_id_fkey";
            columns: ["reason_option_id"];
            isOneToOne: false;
            referencedRelation: "lookup_options";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "waste_records_reason_option_id_fkey";
            columns: ["reason_option_id"];
            isOneToOne: false;
            referencedRelation: "v_lookup_options";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "waste_records_recorded_by_fkey";
            columns: ["recorded_by"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "waste_records_recorded_by_fkey";
            columns: ["recorded_by"];
            isOneToOne: false;
            referencedRelation: "v_staff_names";
            referencedColumns: ["id"];
          },
        ];
      };
      waste_voids: {
        Row: {
          location_id: string;
          reason: string;
          reversal_audit_id: number | null;
          voided_at: string;
          voided_by: string;
          waste_record_id: string;
        };
        ComputedFields: never;
        Insert: {
          location_id: string;
          reason: string;
          reversal_audit_id?: number | null;
          voided_at?: string;
          voided_by: string;
          waste_record_id: string;
        };
        Update: {
          location_id?: string;
          reason?: string;
          reversal_audit_id?: number | null;
          voided_at?: string;
          voided_by?: string;
          waste_record_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "waste_voids_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "waste_voids_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "v_tasks_today";
            referencedColumns: ["location_id"];
          },
          {
            foreignKeyName: "waste_voids_voided_by_fkey";
            columns: ["voided_by"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "waste_voids_voided_by_fkey";
            columns: ["voided_by"];
            isOneToOne: false;
            referencedRelation: "v_staff_names";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "waste_voids_waste_record_id_fkey";
            columns: ["waste_record_id"];
            isOneToOne: true;
            referencedRelation: "waste_records";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      v_below_min: {
        Row: {
          location_id: string | null;
          min_pieces: number | null;
          product_id: string | null;
          qty_pieces: number | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "par_levels_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "par_levels_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "v_tasks_today";
            referencedColumns: ["location_id"];
          },
          {
            foreignKeyName: "par_levels_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "par_levels_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "par_levels_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products_before_kind";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "par_levels_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products_before_shelf_life";
            referencedColumns: ["id"];
          },
        ];
      };
      v_branch_stock_age: {
        Row: {
          age_days: number | null;
          is_expired: boolean | null;
          location_id: string | null;
          near_expiry: boolean | null;
          oldest_receipt_at: string | null;
          product_id: string | null;
          qty_pieces: number | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "stock_movements_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "v_tasks_today";
            referencedColumns: ["location_id"];
          },
          {
            foreignKeyName: "stock_movements_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products_before_kind";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products_before_shelf_life";
            referencedColumns: ["id"];
          },
        ];
      };
      v_count_consumption: {
        Row: {
          business_date: string | null;
          consumed_pieces: number | null;
          count_id: string | null;
          location_id: string | null;
          product_id: string | null;
          started_at: string | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "stock_count_lines_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_count_lines_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_count_lines_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products_before_kind";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_count_lines_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products_before_shelf_life";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_counts_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_counts_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "v_tasks_today";
            referencedColumns: ["location_id"];
          },
        ];
      };
      v_count_list: {
        Row: {
          business_date: string | null;
          confirmed_at: string | null;
          consumed_cakes: number | null;
          consumed_loose_only: number | null;
          consumed_pieces: number | null;
          counted_by: string | null;
          id: string | null;
          impossible_lines: number | null;
          is_opening: boolean | null;
          is_voided: boolean | null;
          line_count: number | null;
          location_id: string | null;
          method: Database["public"]["Enums"]["count_method"] | null;
          photo_path: string | null;
          schedule_time: string | null;
          scope: string | null;
          staff_corrected_lines: number | null;
          started_at: string | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "stock_counts_counted_by_fkey";
            columns: ["counted_by"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_counts_counted_by_fkey";
            columns: ["counted_by"];
            isOneToOne: false;
            referencedRelation: "v_staff_names";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_counts_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_counts_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "v_tasks_today";
            referencedColumns: ["location_id"];
          },
        ];
      };
      v_count_slots_today: {
        Row: {
          confirmed_at: string | null;
          count_id: string | null;
          location_id: string | null;
          schedule_id: string | null;
          slot_at: string | null;
          status: string | null;
          time_of_day: string | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "count_schedules_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "count_schedules_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "v_tasks_today";
            referencedColumns: ["location_id"];
          },
        ];
      };
      v_factory_batches: {
        Row: {
          age_days: number | null;
          batch_id: string | null;
          day_number: number | null;
          expires_on: string | null;
          is_expired: boolean | null;
          is_frozen: boolean | null;
          is_last_day: boolean | null;
          location_id: string | null;
          product_id: string | null;
          production_date: string | null;
          qty_pieces: number | null;
          shelf_life_days: number | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "batches_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "batches_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "batches_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products_before_kind";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "batches_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products_before_shelf_life";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "v_tasks_today";
            referencedColumns: ["location_id"];
          },
        ];
      };
      v_lookup_options: {
        Row: {
          allowed_roles: Database["public"]["Enums"]["app_role"][] | null;
          code: string | null;
          color: string | null;
          created_at: string | null;
          description: string | null;
          icon: string | null;
          id: string | null;
          is_active: boolean | null;
          list_key: string | null;
          name: string | null;
          parent_id: string | null;
          requires_note: boolean | null;
          sort_order: number | null;
          updated_at: string | null;
          usage_count: number | null;
        };
        ComputedFields: never;
        Insert: {
          allowed_roles?: Database["public"]["Enums"]["app_role"][] | null;
          code?: string | null;
          color?: string | null;
          created_at?: string | null;
          description?: string | null;
          icon?: string | null;
          id?: string | null;
          is_active?: boolean | null;
          list_key?: string | null;
          name?: string | null;
          parent_id?: string | null;
          requires_note?: boolean | null;
          sort_order?: number | null;
          updated_at?: string | null;
          usage_count?: never;
        };
        Update: {
          allowed_roles?: Database["public"]["Enums"]["app_role"][] | null;
          code?: string | null;
          color?: string | null;
          created_at?: string | null;
          description?: string | null;
          icon?: string | null;
          id?: string | null;
          is_active?: boolean | null;
          list_key?: string | null;
          name?: string | null;
          parent_id?: string | null;
          requires_note?: boolean | null;
          sort_order?: number | null;
          updated_at?: string | null;
          usage_count?: never;
        };
        Relationships: [
          {
            foreignKeyName: "lookup_options_list_key_fkey";
            columns: ["list_key"];
            isOneToOne: false;
            referencedRelation: "lookup_lists";
            referencedColumns: ["key"];
          },
          {
            foreignKeyName: "lookup_options_parent_id_fkey";
            columns: ["parent_id"];
            isOneToOne: false;
            referencedRelation: "lookup_options";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "lookup_options_parent_id_fkey";
            columns: ["parent_id"];
            isOneToOne: false;
            referencedRelation: "v_lookup_options";
            referencedColumns: ["id"];
          },
        ];
      };
      v_monthly_counts_today: {
        Row: {
          done: boolean | null;
          every_day: boolean | null;
          id: string | null;
          location_id: string | null;
          scope: string | null;
          slot_at: string | null;
          status: string | null;
          time_of_day: string | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "monthly_counts_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "monthly_counts_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "v_tasks_today";
            referencedColumns: ["location_id"];
          },
        ];
      };
      v_products: {
        Row: {
          created_at: string | null;
          effective_pieces_per_cake: number | null;
          effective_shelf_life_days: number | null;
          id: string | null;
          image_path: string | null;
          is_active: boolean | null;
          kind: Database["public"]["Enums"]["product_kind"] | null;
          name_ar: string | null;
          name_en: string | null;
          pieces_per_cake: number | null;
          sell_mode: Database["public"]["Enums"]["sell_mode"] | null;
          shelf_life_days: number | null;
          sort_order: number | null;
          updated_at: string | null;
        };
        ComputedFields: never;
        Relationships: [];
      };
      v_products_before_kind: {
        Row: {
          created_at: string | null;
          effective_pieces_per_cake: number | null;
          id: string | null;
          image_path: string | null;
          is_active: boolean | null;
          name_ar: string | null;
          name_en: string | null;
          pieces_per_cake: number | null;
          sell_mode: Database["public"]["Enums"]["sell_mode"] | null;
          sort_order: number | null;
          updated_at: string | null;
        };
        ComputedFields: never;
        Relationships: [];
      };
      v_products_before_shelf_life: {
        Row: {
          created_at: string | null;
          effective_pieces_per_cake: number | null;
          id: string | null;
          image_path: string | null;
          is_active: boolean | null;
          kind: Database["public"]["Enums"]["product_kind"] | null;
          name_ar: string | null;
          name_en: string | null;
          pieces_per_cake: number | null;
          sell_mode: Database["public"]["Enums"]["sell_mode"] | null;
          sort_order: number | null;
          updated_at: string | null;
        };
        ComputedFields: never;
        Relationships: [];
      };
      v_purchase_materials: {
        Row: {
          avg_daily_issue: number | null;
          base_unit: string | null;
          below_min: boolean | null;
          category_id: string | null;
          code: string | null;
          days_left: number | null;
          last_received_at: string | null;
          last_supplier: string | null;
          material_id: string | null;
          min_qty: number | null;
          name: string | null;
          on_the_way: number | null;
          qty_base: number | null;
          requested: number | null;
          requested_urgent: boolean | null;
          sort_order: number | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "raw_materials_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "lookup_options";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "raw_materials_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "v_lookup_options";
            referencedColumns: ["id"];
          },
        ];
      };
      v_raw_material_prices: {
        Row: {
          material_id: string | null;
          price: number | null;
          price_per_base: number | null;
          set_at: string | null;
          set_by: string | null;
          unit_id: string | null;
          unit_name: string | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "raw_material_prices_material_id_fkey";
            columns: ["material_id"];
            isOneToOne: false;
            referencedRelation: "raw_materials";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "raw_material_prices_material_id_fkey";
            columns: ["material_id"];
            isOneToOne: false;
            referencedRelation: "v_purchase_materials";
            referencedColumns: ["material_id"];
          },
          {
            foreignKeyName: "raw_material_prices_material_id_fkey";
            columns: ["material_id"];
            isOneToOne: false;
            referencedRelation: "v_raw_stock";
            referencedColumns: ["material_id"];
          },
          {
            foreignKeyName: "raw_material_prices_set_by_fkey";
            columns: ["set_by"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "raw_material_prices_set_by_fkey";
            columns: ["set_by"];
            isOneToOne: false;
            referencedRelation: "v_staff_names";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "raw_material_prices_unit_id_fkey";
            columns: ["unit_id"];
            isOneToOne: false;
            referencedRelation: "raw_material_units";
            referencedColumns: ["id"];
          },
        ];
      };
      v_raw_stock: {
        Row: {
          avg_daily_issue: number | null;
          base_unit: string | null;
          below_min: boolean | null;
          days_left: number | null;
          location_id: string | null;
          material_id: string | null;
          min_qty: number | null;
          qty_base: number | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "raw_movements_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "raw_movements_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "v_tasks_today";
            referencedColumns: ["location_id"];
          },
        ];
      };
      v_staff_names: {
        Row: {
          full_name: string | null;
          id: string | null;
          location_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          full_name?: string | null;
          id?: string | null;
          location_id?: string | null;
        };
        Update: {
          full_name?: string | null;
          id?: string | null;
          location_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "staff_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "staff_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "v_tasks_today";
            referencedColumns: ["location_id"];
          },
        ];
      };
      v_stock_by_product: {
        Row: {
          last_movement_at: string | null;
          location_id: string | null;
          product_id: string | null;
          qty_pieces: number | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "stock_movements_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "v_tasks_today";
            referencedColumns: ["location_id"];
          },
          {
            foreignKeyName: "stock_movements_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products_before_kind";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products_before_shelf_life";
            referencedColumns: ["id"];
          },
        ];
      };
      v_stock_current: {
        Row: {
          batch_id: string | null;
          last_movement_at: string | null;
          location_id: string | null;
          product_id: string | null;
          qty_pieces: number | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "stock_movements_batch_id_fkey";
            columns: ["batch_id"];
            isOneToOne: false;
            referencedRelation: "batches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_batch_id_fkey";
            columns: ["batch_id"];
            isOneToOne: false;
            referencedRelation: "v_factory_batches";
            referencedColumns: ["batch_id"];
          },
          {
            foreignKeyName: "stock_movements_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "v_tasks_today";
            referencedColumns: ["location_id"];
          },
          {
            foreignKeyName: "stock_movements_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products_before_kind";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_products_before_shelf_life";
            referencedColumns: ["id"];
          },
        ];
      };
      v_tasks_today: {
        Row: {
          description: string | null;
          done_at: string | null;
          done_by: string | null;
          due_at: string | null;
          due_date: string | null;
          due_time: string | null;
          location_id: string | null;
          location_name: string | null;
          note: string | null;
          photo_path: string | null;
          requires_photo: boolean | null;
          role: Database["public"]["Enums"]["app_role"] | null;
          run_id: string | null;
          sort_order: number | null;
          status: string | null;
          template_id: string | null;
          title: string | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "task_runs_done_by_fkey";
            columns: ["done_by"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "task_runs_done_by_fkey";
            columns: ["done_by"];
            isOneToOne: false;
            referencedRelation: "v_staff_names";
            referencedColumns: ["id"];
          },
        ];
      };
      v_unreceived_dispatches: {
        Row: {
          dispatched_at: string | null;
          dispatched_by: string | null;
          from_location_id: string | null;
          hours_in_transit: number | null;
          id: string | null;
          is_overdue: boolean | null;
          kind: Database["public"]["Enums"]["dispatch_kind"] | null;
          note: string | null;
          request_id: string | null;
          status: Database["public"]["Enums"]["dispatch_status"] | null;
          to_location_id: string | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "dispatches_dispatched_by_fkey";
            columns: ["dispatched_by"];
            isOneToOne: false;
            referencedRelation: "staff";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "dispatches_dispatched_by_fkey";
            columns: ["dispatched_by"];
            isOneToOne: false;
            referencedRelation: "v_staff_names";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "dispatches_from_location_id_fkey";
            columns: ["from_location_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "dispatches_from_location_id_fkey";
            columns: ["from_location_id"];
            isOneToOne: false;
            referencedRelation: "v_tasks_today";
            referencedColumns: ["location_id"];
          },
          {
            foreignKeyName: "dispatches_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "stock_requests";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "dispatches_to_location_id_fkey";
            columns: ["to_location_id"];
            isOneToOne: false;
            referencedRelation: "locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "dispatches_to_location_id_fkey";
            columns: ["to_location_id"];
            isOneToOne: false;
            referencedRelation: "v_tasks_today";
            referencedColumns: ["location_id"];
          },
        ];
      };
    };
    Functions: {
      admin_add_count_line: {
        Args: {
          p_count_id: string;
          p_frozen: boolean;
          p_loose_pieces: number;
          p_product_id: string;
          p_production_date: string;
          p_reason: string;
          p_whole_cakes: number;
        };
        Returns: string;
      };
      admin_approve_count: { Args: { p_count_id: string; p_note?: string }; Returns: undefined };
      admin_change_unit_size: {
        Args: { p_factor: number; p_reason: string; p_scale_min?: boolean; p_unit_id: string };
        Returns: number;
      };
      admin_correct_count_line: {
        Args: { p_line_id: string; p_loose_pieces: number; p_reason: string; p_whole_cakes: number };
        Returns: undefined;
      };
      admin_correct_raw_count_line: {
        Args: { p_line_id: string; p_qty: number; p_reason: string; p_unit_id: string };
        Returns: undefined;
      };
      admin_correct_receipt_line: {
        Args: { p_line_id: string; p_loose_pieces: number; p_reason: string; p_whole_cakes: number };
        Returns: undefined;
      };
      admin_decide_receipt_difference: {
        Args: {
          p_branch_id?: string;
          p_decision: Database["public"]["Enums"]["discrepancy_resolution"];
          p_line_id: string;
          p_note?: string;
        };
        Returns: number;
      };
      admin_decide_request: { Args: { p_approve: boolean; p_request_id: string }; Returns: undefined };
      admin_delete_option: { Args: { p_option_id: string }; Returns: undefined };
      admin_import_raw_count: { Args: { p_rows: Json; p_started_at?: string }; Returns: string };
      admin_record_pin_reset: { Args: { p_staff_id: string }; Returns: undefined };
      admin_reopen_receipt_difference: { Args: { p_line_id: string }; Returns: undefined };
      admin_resolve_receipt_line: {
        Args: {
          p_line_id: string;
          p_note?: string;
          p_resolution: Database["public"]["Enums"]["discrepancy_resolution"];
        };
        Returns: undefined;
      };
      admin_save_staff: {
        Args: {
          p_full_name: string;
          p_location_id?: string;
          p_phone: string;
          p_roles: Database["public"]["Enums"]["app_role"][];
          p_staff_id: string;
        };
        Returns: undefined;
      };
      admin_set_staff_active: { Args: { p_active: boolean; p_staff_id: string }; Returns: undefined };
      admin_set_staff_username: { Args: { p_staff_id: string; p_username: string }; Returns: undefined };
      amman_today: { Args: Record<PropertyKey, never>; Returns: string };
      auth_record_login_success: { Args: { p_attempt_id: number; p_staff_id: string }; Returns: undefined };
      auth_reserve_login_attempt: {
        Args: { p_ip?: unknown; p_phone: string };
        Returns: {
          attempt_id: number;
          staff_id: string;
          status: string;
        }[];
      };
      branch_min_tomorrow: {
        Args: { p_branch_id: string };
        Returns: {
          min_pieces: number;
          product_id: string;
        }[];
      };
      branch_suggestions: {
        Args: { p_branch_id: string };
        Returns: {
          avg_pieces: number;
          days_used: number;
          par_pieces: number;
          product_id: string;
          stock_pieces: number;
        }[];
      };
      branch_suggestions_before_consumption: {
        Args: { p_branch_id: string };
        Returns: {
          par_pieces: number;
          product_id: string;
          stock_pieces: number;
        }[];
      };
      cancel_dispatch: { Args: { p_dispatch_id: string; p_reason: string }; Returns: undefined };
      cancel_purchase_order: { Args: { p_id: string; p_reason?: string }; Returns: undefined };
      cancel_purchase_request: { Args: { p_request_id: string }; Returns: undefined };
      cancel_raw_request: { Args: { p_request_id: string }; Returns: undefined };
      cancel_request: { Args: { p_request_id: string }; Returns: undefined };
      claim_submission: { Args: { p_action: string; p_key: string }; Returns: Json };
      close_purchase_order: { Args: { p_id: string; p_reason: string }; Returns: undefined };
      close_request: {
        Args: { p_request_id: string };
        Returns: Database["public"]["Enums"]["request_status"];
      };
      complete_task: {
        Args: { p_note?: string; p_photo_path?: string; p_template_id: string };
        Returns: string;
      };
      count_breakdown: {
        Args: { p_count_id: string };
        Returns: {
          adjustment_qty: number;
          batch_id: string;
          counted_qty: number;
          expected_qty: number;
          in_qty: number;
          line_id: string;
          loose_pieces: number;
          ocr_loose_pieces: number;
          ocr_pieces_confidence: number;
          ocr_whole_cakes: number;
          ocr_whole_confidence: number;
          other_qty: number;
          out_qty: number;
          pieces_per_cake: number;
          prev_qty: number;
          product_id: string;
          waste_qty: number;
          whole_cakes: number;
        }[];
      };
      count_day_today: { Args: Record<PropertyKey, never>; Returns: string };
      create_dispatch: {
        Args: {
          p_confirm_fefo_override?: boolean;
          p_driver_name?: string;
          p_lines: Json;
          p_note?: string;
          p_request_id?: string;
          p_to_location_id: string;
        };
        Returns: string;
      };
      create_dispatch_before_driver: {
        Args: {
          p_confirm_fefo_override?: boolean;
          p_lines: Json;
          p_note?: string;
          p_request_id?: string;
          p_to_location_id: string;
        };
        Returns: string;
      };
      create_purchase_request: { Args: { p_lines: Json; p_note?: string }; Returns: string };
      create_raw_request: { Args: { p_lines: Json; p_note?: string }; Returns: string };
      create_request: {
        Args: { p_letters?: string; p_lines: Json; p_missing?: Json; p_note?: string };
        Returns: string;
      };
      create_request_before_letters: {
        Args: { p_lines: Json; p_missing?: Json; p_note?: string };
        Returns: string;
      };
      create_request_before_missing: { Args: { p_lines: Json; p_note?: string }; Returns: string };
      day_number: { Args: { d: string }; Returns: number };
      decide_return: {
        Args: {
          p_receipt_line_id: string;
          p_to_stock_pieces: number;
          p_to_stock_production_date?: string;
          p_to_waste_pieces: number;
        };
        Returns: string;
      };
      decline_purchase_request: { Args: { p_note: string; p_request_id: string }; Returns: undefined };
      dispatch_raw_request: { Args: { p_lines: Json; p_request_id: string }; Returns: undefined };
      dispatch_round: { Args: { p_round: Json }; Returns: string[] };
      edit_request: {
        Args: { p_letters?: string; p_lines: Json; p_missing?: Json; p_note?: string; p_request_id: string };
        Returns: string;
      };
      edit_request_before_letters: {
        Args: { p_lines: Json; p_missing?: Json; p_note?: string; p_request_id: string };
        Returns: string;
      };
      factory_remaining: {
        Args: { p_date: string };
        Returns: {
          dispatch_id: string;
          product_id: string;
          qty_pieces: number;
        }[];
      };
      finish_submission: { Args: { p_key: string; p_result: Json }; Returns: undefined };
      home_summary: { Args: { p_location: string; p_roles: string[] }; Returns: Json };
      it_health: { Args: Record<PropertyKey, never>; Returns: Json };
      it_reset_location_counts: {
        Args: { p_confirm: string; p_location_id: string; p_scope: string };
        Returns: Json;
      };
      it_reset_operations: { Args: { p_confirm: string }; Returns: undefined };
      it_set_display_order: { Args: { p_ids: string[]; p_list: string }; Returns: number };
      log_waste: {
        Args: {
          p_frozen?: boolean;
          p_location_id: string;
          p_note?: string;
          p_photo_path?: string;
          p_product_id: string;
          p_production_date?: string;
          p_qty: number;
          p_reason_id: string;
          p_unit: Database["public"]["Enums"]["entry_unit"];
        };
        Returns: string;
      };
      log_waste_before_freeze: {
        Args: {
          p_location_id: string;
          p_note?: string;
          p_photo_path?: string;
          p_product_id: string;
          p_production_date?: string;
          p_qty: number;
          p_reason_id: string;
          p_unit: Database["public"]["Enums"]["entry_unit"];
        };
        Returns: string;
      };
      mark_notifications_read: { Args: { p_ids?: number[] }; Returns: number };
      mark_purchase_request_seen: { Args: { p_request_id: string }; Returns: undefined };
      mark_request_out: { Args: { p_request_id: string }; Returns: undefined };
      monthly_count_done: {
        Args: { p_day: string; p_location_id: string; p_scope: string; p_slot_at: string };
        Returns: boolean;
      };
      purchasing_summary: { Args: Record<PropertyKey, never>; Returns: Json };
      raw_opening_balances: {
        Args: { p_before: string };
        Returns: {
          material_id: string;
          qty_base: number;
        }[];
      };
      receive_dispatch: { Args: { p_dispatch_id: string; p_lines: Json }; Returns: string };
      receive_raw_request: { Args: { p_lines: Json; p_request_id: string }; Returns: undefined };
      receive_remainder: {
        Args: { p_line_id: string; p_loose_pieces: number; p_whole_cakes: number };
        Returns: number;
      };
      record_production: { Args: { p_lines: Json; p_note?: string }; Returns: string };
      record_purchase: { Args: { p_bought_on: string; p_lines: Json; p_note?: string }; Returns: string };
      record_raw_movement: {
        Args: {
          p_invoice_photo_path?: string;
          p_kind: Database["public"]["Enums"]["raw_movement_type"];
          p_material_id: string;
          p_qty: number;
          p_supplier_name?: string;
          p_unit_id?: string;
        };
        Returns: number;
      };
      record_raw_receipt: {
        Args: {
          p_confirm_over?: boolean;
          p_invoice_photo_path?: string;
          p_lines: Json;
          p_purchase_order_id?: string;
          p_supplier_name?: string;
        };
        Returns: number;
      };
      record_raw_receipt_before_po: {
        Args: { p_invoice_photo_path?: string; p_lines: Json; p_supplier_name?: string };
        Returns: number;
      };
      record_waste: {
        Args: {
          p_location_id: string;
          p_note?: string;
          p_photo_path?: string;
          p_product_id: string;
          p_production_date?: string;
          p_qty: number;
          p_reason: Database["public"]["Enums"]["waste_reason"];
          p_unit: Database["public"]["Enums"]["entry_unit"];
        };
        Returns: string;
      };
      release_submission: { Args: { p_key: string }; Returns: undefined };
      report_daily: {
        Args: { p_from: string; p_to: string };
        Returns: {
          consumed_cakes: number;
          consumed_loose: number;
          day: string;
          location_id: string;
          waste_cakes: number;
        }[];
      };
      report_locations: {
        Args: { p_from: string; p_to: string };
        Returns: {
          consumed_cakes: number;
          consumed_loose: number;
          counts_done: number;
          counts_expected: number;
          counts_on_time: number;
          dispatched_cakes: number;
          dispatched_loose: number;
          impossible_lines: number;
          location_id: string;
          produced_cakes: number;
          produced_loose: number;
          receipt_diffs: number;
          receipt_lines: number;
          received_cakes: number;
          received_loose: number;
          waste_cakes: number;
          waste_loose: number;
        }[];
      };
      report_products: {
        Args: { p_from: string; p_to: string };
        Returns: {
          consumed_pieces: number;
          produced_pieces: number;
          product_id: string;
          received_pieces: number;
          waste_pieces: number;
        }[];
      };
      report_tasks: {
        Args: { p_from: string; p_to: string };
        Returns: {
          done: number;
          expected: number;
          location_id: string;
          on_time: number;
        }[];
      };
      request_day_today: { Args: Record<PropertyKey, never>; Returns: string };
      save_purchase_order: {
        Args: {
          p_expected_on: string;
          p_id: string;
          p_lines: Json;
          p_note?: string;
          p_supplier_name: string;
        };
        Returns: string;
      };
      send_purchase_order: { Args: { p_id: string }; Returns: undefined };
      service_end_staff_sessions: { Args: { p_staff_id: string }; Returns: number };
      set_factory_dispatch_without_stock: { Args: { p_on: boolean }; Returns: undefined };
      set_raw_material_price: {
        Args: { p_material: string; p_price: number; p_unit: string };
        Returns: number;
      };
      staff_edit_count: { Args: { p_count_id: string; p_lines: Json }; Returns: undefined };
      submit_count: {
        Args: {
          p_form_version_id?: string;
          p_lines: Json;
          p_location_id: string;
          p_method?: Database["public"]["Enums"]["count_method"];
          p_photo_path?: string;
          p_schedule_id?: string;
          p_started_at?: string;
        };
        Returns: string;
      };
      submit_raw_count: { Args: { p_lines: Json; p_started_at?: string }; Returns: string };
      submit_sauce_count: { Args: { p_lines: Json; p_started_at?: string }; Returns: string };
      void_count: { Args: { p_count_id: string; p_reason: string }; Returns: undefined };
      void_production: { Args: { p_entry_id: string; p_reason?: string }; Returns: undefined };
      void_waste: { Args: { p_reason: string; p_waste_id: string }; Returns: undefined };
    };
    Enums: {
      ai_feature: "count_ocr" | "assistant";
      app_role:
        | "admin"
        | "branch_staff"
        | "dispatcher"
        | "storekeeper"
        | "packaging_keeper"
        | "general_manager"
        | "branch_manager"
        | "it_admin"
        | "factory_manager"
        | "purchasing";
      count_method: "manual" | "photo";
      count_status: "draft" | "confirmed";
      discrepancy_resolution: "waste" | "review" | "resolved" | "other_branch" | "not_sent";
      dispatch_kind: "replenishment" | "transfer" | "return";
      dispatch_status: "in_transit" | "received" | "cancelled";
      entry_unit: "cake" | "piece";
      location_kind: "factory" | "branch" | "returns_bin" | "packaging";
      movement_type:
        | "opening_balance"
        | "count_adjustment"
        | "waste"
        | "production"
        | "dispatch_out"
        | "receipt_in"
        | "return_to_stock"
        | "admin_correction";
      notification_kind:
        | "count_reminder"
        | "count_late"
        | "dispatch_unreceived"
        | "below_min"
        | "order_missing_item"
        | "monthly_count_reminder"
        | "monthly_count_late"
        | "monthly_raw_reminder"
        | "monthly_raw_late"
        | "purchase_late"
        | "purchase_shortages"
        | "raw_unreceived"
        | "raw_receipt_diff";
      product_kind: "cake" | "packaging" | "sauce";
      raw_movement_type: "opening_balance" | "receipt" | "issue" | "count_adjustment" | "admin_correction";
      request_status: "pending_approval" | "sent" | "dispatched" | "received" | "cancelled" | "partial";
      sell_mode: "whole_and_pieces" | "pieces_only";
      waste_reason: "expired" | "broken" | "other";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    keyof (DefaultSchema["Tables"] & DefaultSchema["Views"]) | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      ai_feature: ["count_ocr", "assistant"],
      app_role: [
        "admin",
        "branch_staff",
        "dispatcher",
        "storekeeper",
        "packaging_keeper",
        "general_manager",
        "branch_manager",
        "it_admin",
        "factory_manager",
        "purchasing",
      ],
      count_method: ["manual", "photo"],
      count_status: ["draft", "confirmed"],
      discrepancy_resolution: ["waste", "review", "resolved", "other_branch", "not_sent"],
      dispatch_kind: ["replenishment", "transfer", "return"],
      dispatch_status: ["in_transit", "received", "cancelled"],
      entry_unit: ["cake", "piece"],
      location_kind: ["factory", "branch", "returns_bin", "packaging"],
      movement_type: [
        "opening_balance",
        "count_adjustment",
        "waste",
        "production",
        "dispatch_out",
        "receipt_in",
        "return_to_stock",
        "admin_correction",
      ],
      notification_kind: [
        "count_reminder",
        "count_late",
        "dispatch_unreceived",
        "below_min",
        "order_missing_item",
        "monthly_count_reminder",
        "monthly_count_late",
        "monthly_raw_reminder",
        "monthly_raw_late",
        "purchase_late",
        "purchase_shortages",
        "raw_unreceived",
        "raw_receipt_diff",
      ],
      product_kind: ["cake", "packaging", "sauce"],
      raw_movement_type: ["opening_balance", "receipt", "issue", "count_adjustment", "admin_correction"],
      request_status: ["pending_approval", "sent", "dispatched", "received", "cancelled", "partial"],
      sell_mode: ["whole_and_pieces", "pieces_only"],
      waste_reason: ["expired", "broken", "other"],
    },
  },
} as const;
