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
      app_settings: {
        Row: {
          admin_email: string | null
          cert_warning_days: number
          id: number
          owner_user_id: string | null
          updated_at: string
          whatsapp_phone: string | null
        }
        ComputedFields: never
        Insert: {
          admin_email?: string | null
          cert_warning_days?: number
          id?: number
          owner_user_id?: string | null
          updated_at?: string
          whatsapp_phone?: string | null
        }
        Update: {
          admin_email?: string | null
          cert_warning_days?: number
          id?: number
          owner_user_id?: string | null
          updated_at?: string
          whatsapp_phone?: string | null
        }
        Relationships: []
      }
      certificate_types: {
        Row: {
          created_at: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      certificates: {
        Row: {
          certificate_number: string | null
          certificate_type_id: string
          created_at: string
          employee_id: string
          expiry_date: string
          extracted_text: string | null
          file_name: string | null
          file_path: string | null
          id: string
          issue_date: string | null
          issuer: string | null
        }
        ComputedFields: never
        Insert: {
          certificate_number?: string | null
          certificate_type_id: string
          created_at?: string
          employee_id: string
          expiry_date: string
          extracted_text?: string | null
          file_name?: string | null
          file_path?: string | null
          id?: string
          issue_date?: string | null
          issuer?: string | null
        }
        Update: {
          certificate_number?: string | null
          certificate_type_id?: string
          created_at?: string
          employee_id?: string
          expiry_date?: string
          extracted_text?: string | null
          file_name?: string | null
          file_path?: string | null
          id?: string
          issue_date?: string | null
          issuer?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "certificates_certificate_type_id_fkey"
            columns: ["certificate_type_id"]
            isOneToOne: false
            referencedRelation: "certificate_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "certificates_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      employees: {
        Row: {
          created_at: string
          department: string | null
          email: string | null
          full_name: string
          id: string
          job_title: string | null
          phone: string | null
          photo_path: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          department?: string | null
          email?: string | null
          full_name: string
          id?: string
          job_title?: string | null
          phone?: string | null
          photo_path?: string | null
        }
        Update: {
          created_at?: string
          department?: string | null
          email?: string | null
          full_name?: string
          id?: string
          job_title?: string | null
          phone?: string | null
          photo_path?: string | null
        }
        Relationships: []
      }
      notes: {
        Row: {
          content: string | null
          created_at: string
          id: string
          is_done: boolean
          reminder_date: string | null
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content?: string | null
          created_at?: string
          id?: string
          is_done?: boolean
          reminder_date?: string | null
          title: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          content?: string | null
          created_at?: string
          id?: string
          is_done?: boolean
          reminder_date?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      parts: {
        Row: {
          auto_reorder: boolean
          barcode: string | null
          category: string | null
          created_at: string
          currency: string | null
          description: string | null
          expected_monthly_consumption: number
          foreign_price: number | null
          id: string
          image_path: string | null
          lead_time_days: number | null
          name: string
          origin_country: string | null
          part_number: string
          quantity: number
          reorder_level: number
          shelf: string | null
          source_type: string
          supplier_name: string | null
          supplier_phone: string | null
          unit: string
          updated_at: string
          warehouse: string | null
        }
        ComputedFields: never
        Insert: {
          auto_reorder?: boolean
          barcode?: string | null
          category?: string | null
          created_at?: string
          currency?: string | null
          description?: string | null
          expected_monthly_consumption?: number
          foreign_price?: number | null
          id?: string
          image_path?: string | null
          lead_time_days?: number | null
          name: string
          origin_country?: string | null
          part_number: string
          quantity?: number
          reorder_level?: number
          shelf?: string | null
          source_type?: string
          supplier_name?: string | null
          supplier_phone?: string | null
          unit?: string
          updated_at?: string
          warehouse?: string | null
        }
        Update: {
          auto_reorder?: boolean
          barcode?: string | null
          category?: string | null
          created_at?: string
          currency?: string | null
          description?: string | null
          expected_monthly_consumption?: number
          foreign_price?: number | null
          id?: string
          image_path?: string | null
          lead_time_days?: number | null
          name?: string
          origin_country?: string | null
          part_number?: string
          quantity?: number
          reorder_level?: number
          shelf?: string | null
          source_type?: string
          supplier_name?: string | null
          supplier_phone?: string | null
          unit?: string
          updated_at?: string
          warehouse?: string | null
        }
        Relationships: []
      }
      passkey_challenges: {
        Row: {
          challenge: string
          created_at: string
          expires_at: string
          flow: string
          id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          challenge: string
          created_at?: string
          expires_at?: string
          flow: string
          id?: string
          user_id?: string | null
        }
        Update: {
          challenge?: string
          created_at?: string
          expires_at?: string
          flow?: string
          id?: string
          user_id?: string | null
        }
        Relationships: []
      }
      passkey_credentials: {
        Row: {
          algorithm: number
          counter: number
          created_at: string
          credential_id: string
          device_name: string
          id: string
          last_used_at: string | null
          public_key: string
          transports: string[] | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          algorithm?: number
          counter?: number
          created_at?: string
          credential_id: string
          device_name?: string
          id?: string
          last_used_at?: string | null
          public_key: string
          transports?: string[] | null
          user_id: string
        }
        Update: {
          algorithm?: number
          counter?: number
          created_at?: string
          credential_id?: string
          device_name?: string
          id?: string
          last_used_at?: string | null
          public_key?: string
          transports?: string[] | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "passkey_credentials_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          phone: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
          phone?: string | null
        }
        Update: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          phone?: string | null
        }
        Relationships: []
      }
      purchase_orders: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          notes: string | null
          order_number: number
          ordered_at: string | null
          part_id: string
          quantity: number
          received_at: string | null
          status: string
          supplier: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          order_number?: never
          ordered_at?: string | null
          part_id: string
          quantity: number
          received_at?: string | null
          status?: string
          supplier?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          order_number?: never
          ordered_at?: string | null
          part_id?: string
          quantity?: number
          received_at?: string | null
          status?: string
          supplier?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_orders_part_id_fkey"
            columns: ["part_id"]
            isOneToOne: false
            referencedRelation: "parts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_part_id_fkey"
            columns: ["part_id"]
            isOneToOne: false
            referencedRelation: "parts_view"
            referencedColumns: ["id"]
          },
        ]
      }
      sale_invoice_lines: {
        Row: {
          discount_amount: number
          discount_percent: number
          id: string
          invoice_id: string
          line_total: number
          part_id: string | null
          part_name: string
          part_number: string | null
          quantity: number
          unit: string | null
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          discount_amount?: number
          discount_percent?: number
          id?: string
          invoice_id: string
          line_total?: number
          part_id?: string | null
          part_name: string
          part_number?: string | null
          quantity: number
          unit?: string | null
          unit_price?: number
        }
        Update: {
          discount_amount?: number
          discount_percent?: number
          id?: string
          invoice_id?: string
          line_total?: number
          part_id?: string | null
          part_name?: string
          part_number?: string | null
          quantity?: number
          unit?: string | null
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "sale_invoice_lines_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "sales_invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_invoice_lines_part_id_fkey"
            columns: ["part_id"]
            isOneToOne: false
            referencedRelation: "parts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_invoice_lines_part_id_fkey"
            columns: ["part_id"]
            isOneToOne: false
            referencedRelation: "parts_view"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_invoices: {
        Row: {
          created_at: string
          created_by: string | null
          currency: string
          customer_name: string | null
          customer_phone: string | null
          discount_amount: number
          discount_percent: number
          id: string
          invoice_number: number
          note: string | null
          sale_date: string
          subtotal: number
          total: number
          vat_amount: number
          vat_percent: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          currency?: string
          customer_name?: string | null
          customer_phone?: string | null
          discount_amount?: number
          discount_percent?: number
          id?: string
          invoice_number?: number
          note?: string | null
          sale_date?: string
          subtotal?: number
          total?: number
          vat_amount?: number
          vat_percent?: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          currency?: string
          customer_name?: string | null
          customer_phone?: string | null
          discount_amount?: number
          discount_percent?: number
          id?: string
          invoice_number?: number
          note?: string | null
          sale_date?: string
          subtotal?: number
          total?: number
          vat_amount?: number
          vat_percent?: number
        }
        Relationships: []
      }
      stock_movements: {
        Row: {
          balance_after: number
          created_at: string
          entered_quantity: number
          id: string
          movement_date: string
          movement_type: string
          note: string | null
          part_id: string
          quantity_change: number
          reference: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          balance_after?: number
          created_at?: string
          entered_quantity: number
          id?: string
          movement_date?: string
          movement_type: string
          note?: string | null
          part_id: string
          quantity_change?: number
          reference?: string | null
          user_id?: string | null
        }
        Update: {
          balance_after?: number
          created_at?: string
          entered_quantity?: number
          id?: string
          movement_date?: string
          movement_type?: string
          note?: string | null
          part_id?: string
          quantity_change?: number
          reference?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_part_id_fkey"
            columns: ["part_id"]
            isOneToOne: false
            referencedRelation: "parts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_part_id_fkey"
            columns: ["part_id"]
            isOneToOne: false
            referencedRelation: "parts_view"
            referencedColumns: ["id"]
          },
        ]
      }
      team_messages: {
        Row: {
          body: string
          created_at: string
          id: string
          recipient_id: string | null
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          recipient_id?: string | null
          sender_id?: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          recipient_id?: string | null
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_messages_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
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
      whatsapp_messages: {
        Row: {
          body: string
          created_at: string
          created_by: string | null
          direction: string
          employee_id: string | null
          error_detail: string | null
          id: string
          order_status: string
          phone_digits: string
          profile_id: string | null
          provider_timestamp: string | null
          sender_name: string | null
          status: string
          updated_at: string
          wa_message_id: string | null
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          created_by?: string | null
          direction: string
          employee_id?: string | null
          error_detail?: string | null
          id?: string
          order_status?: string
          phone_digits: string
          profile_id?: string | null
          provider_timestamp?: string | null
          sender_name?: string | null
          status?: string
          updated_at?: string
          wa_message_id?: string | null
        }
        Update: {
          body?: string
          created_at?: string
          created_by?: string | null
          direction?: string
          employee_id?: string | null
          error_detail?: string | null
          id?: string
          order_status?: string
          phone_digits?: string
          profile_id?: string | null
          provider_timestamp?: string | null
          sender_name?: string | null
          status?: string
          updated_at?: string
          wa_message_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_messages_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_messages_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_webhook_events: {
        Row: {
          delivery_id: string
          event: string
          id: string
          payload: NonNullable<Json>
          processed_at: string | null
          processing_error: string | null
          received_at: string
        }
        ComputedFields: never
        Insert: {
          delivery_id: string
          event: string
          id?: string
          payload: NonNullable<Json>
          processed_at?: string | null
          processing_error?: string | null
          received_at?: string
        }
        Update: {
          delivery_id?: string
          event?: string
          id?: string
          payload?: NonNullable<Json>
          processed_at?: string | null
          processing_error?: string | null
          received_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      certificates_view: {
        Row: {
          certificate_number: string | null
          certificate_type_id: string | null
          created_at: string | null
          days_left: number | null
          employee_id: string | null
          employee_job_title: string | null
          employee_name: string | null
          expiry_date: string | null
          extracted_text: string | null
          file_name: string | null
          file_path: string | null
          id: string | null
          issue_date: string | null
          issuer: string | null
          status: string | null
          type_name: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "certificates_certificate_type_id_fkey"
            columns: ["certificate_type_id"]
            isOneToOne: false
            referencedRelation: "certificate_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "certificates_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      parts_view: {
        Row: {
          auto_reorder: boolean | null
          barcode: string | null
          category: string | null
          created_at: string | null
          currency: string | null
          description: string | null
          effective_reorder_level: number | null
          expected_monthly_consumption: number | null
          foreign_price: number | null
          id: string | null
          image_path: string | null
          lead_time_days: number | null
          name: string | null
          origin_country: string | null
          part_number: string | null
          quantity: number | null
          reorder_level: number | null
          shelf: string | null
          source_type: string | null
          stock_status: string | null
          supplier_name: string | null
          supplier_phone: string | null
          unit: string | null
          updated_at: string | null
          warehouse: string | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      can_manage_stock: { Args: { _user_id: string }; Returns: boolean }
      create_part_with_opening_balance: {
        Args: {
          p_auto_reorder?: boolean
          p_barcode?: string
          p_category?: string
          p_currency?: string
          p_description?: string
          p_expected_monthly_consumption?: number
          p_foreign_price?: number
          p_image_path?: string
          p_lead_time_days?: number
          p_name: string
          p_opening_quantity?: number
          p_origin_country?: string
          p_part_number: string
          p_reorder_level?: number
          p_shelf?: string
          p_source_type?: string
          p_supplier_name?: string
          p_supplier_phone?: string
          p_unit?: string
          p_warehouse?: string
        }
        Returns: string
      }
      create_sale_invoice: {
        Args: {
          p_customer_name: string
          p_customer_phone: string
          p_discount_percent: number
          p_lines: Json
          p_note: string
          p_vat_percent: number
        }
        Returns: Json
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_team_member: { Args: { _user_id: string }; Returns: boolean }
      list_team_directory: {
        Args: Record<PropertyKey, never>
        Returns: {
          full_name: string
          id: string
          phone: string
          role: Database["public"]["Enums"]["app_role"]
        }[]
      }
    }
    Enums: {
      app_role: "admin" | "storekeeper" | "viewer"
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
      app_role: ["admin", "storekeeper", "viewer"],
    },
  },
} as const
