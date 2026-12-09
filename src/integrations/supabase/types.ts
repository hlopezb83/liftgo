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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      activity_feed: {
        Row: {
          actor_id: string | null
          actor_name: string | null
          actor_role: Database["public"]["Enums"]["app_role"] | null
          created_at: string
          description: string | null
          entity_id: string
          entity_type: string
          event_type: string
          id: string
          is_e2e: boolean
          organization_id: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          actor_name?: string | null
          actor_role?: Database["public"]["Enums"]["app_role"] | null
          created_at?: string
          description?: string | null
          entity_id: string
          entity_type: string
          event_type: string
          id?: string
          is_e2e?: boolean
          organization_id?: string | null
          title: string
        }
        Update: {
          actor_id?: string | null
          actor_name?: string | null
          actor_role?: Database["public"]["Enums"]["app_role"] | null
          created_at?: string
          description?: string | null
          entity_id?: string
          entity_type?: string
          event_type?: string
          id?: string
          is_e2e?: boolean
          organization_id?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_feed_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          changed_fields: string[] | null
          created_at: string
          id: string
          is_e2e: boolean
          new_data: Json | null
          old_data: Json | null
          organization_id: string | null
          record_id: string
          source: string
          table_name: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          changed_fields?: string[] | null
          created_at?: string
          id?: string
          is_e2e?: boolean
          new_data?: Json | null
          old_data?: Json | null
          organization_id?: string | null
          record_id: string
          source?: string
          table_name: string
          user_id?: string | null
        }
        Update: {
          action?: string
          changed_fields?: string[] | null
          created_at?: string
          id?: string
          is_e2e?: boolean
          new_data?: Json | null
          old_data?: Json | null
          organization_id?: string | null
          record_id?: string
          source?: string
          table_name?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      bank_accounts: {
        Row: {
          account_holder: string | null
          account_number: string | null
          bank: string
          clabe: string | null
          created_at: string
          currency: string
          id: string
          initial_balance: number
          is_active: boolean
          is_default_collection: boolean
          last4: string | null
          name: string
          notes: string | null
          organization_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_holder?: string | null
          account_number?: string | null
          bank: string
          clabe?: string | null
          created_at?: string
          currency?: string
          id?: string
          initial_balance?: number
          is_active?: boolean
          is_default_collection?: boolean
          last4?: string | null
          name: string
          notes?: string | null
          organization_id?: string | null
          updated_at?: string
        }
        Update: {
          account_holder?: string | null
          account_number?: string | null
          bank?: string
          clabe?: string | null
          created_at?: string
          currency?: string
          id?: string
          initial_balance?: number
          is_active?: boolean
          is_default_collection?: boolean
          last4?: string | null
          name?: string
          notes?: string | null
          organization_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bank_accounts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      bank_statement_imports: {
        Row: {
          bank_account_id: string
          created_at: string
          file_name: string
          id: string
          imported_by: string | null
          lines_count: number
          organization_id: string | null
          period_end: string | null
          period_start: string | null
        }
        ComputedFields: never
        Insert: {
          bank_account_id: string
          created_at?: string
          file_name: string
          id?: string
          imported_by?: string | null
          lines_count?: number
          organization_id?: string | null
          period_end?: string | null
          period_start?: string | null
        }
        Update: {
          bank_account_id?: string
          created_at?: string
          file_name?: string
          id?: string
          imported_by?: string | null
          lines_count?: number
          organization_id?: string | null
          period_end?: string | null
          period_start?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bank_statement_imports_bank_account_id_fkey"
            columns: ["bank_account_id"]
            isOneToOne: false
            referencedRelation: "bank_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bank_statement_imports_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      bank_statement_lines: {
        Row: {
          bank_account_id: string
          created_at: string
          description: string
          hash: string
          id: string
          ignored_reason: string | null
          import_id: string
          line_seq: number | null
          match_score: number | null
          matched_at: string | null
          matched_by: string | null
          matched_payment_id: string | null
          matched_supplier_payment_id: string | null
          occurrence: number
          organization_id: string | null
          posted_date: string
          reference: string | null
          signed_amount: number
          status: Database["public"]["Enums"]["bank_line_status"]
          suggested_payment_id: string | null
          suggested_supplier_payment_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bank_account_id: string
          created_at?: string
          description?: string
          hash: string
          id?: string
          ignored_reason?: string | null
          import_id: string
          line_seq?: number | null
          match_score?: number | null
          matched_at?: string | null
          matched_by?: string | null
          matched_payment_id?: string | null
          matched_supplier_payment_id?: string | null
          occurrence?: number
          organization_id?: string | null
          posted_date: string
          reference?: string | null
          signed_amount: number
          status?: Database["public"]["Enums"]["bank_line_status"]
          suggested_payment_id?: string | null
          suggested_supplier_payment_id?: string | null
          updated_at?: string
        }
        Update: {
          bank_account_id?: string
          created_at?: string
          description?: string
          hash?: string
          id?: string
          ignored_reason?: string | null
          import_id?: string
          line_seq?: number | null
          match_score?: number | null
          matched_at?: string | null
          matched_by?: string | null
          matched_payment_id?: string | null
          matched_supplier_payment_id?: string | null
          occurrence?: number
          organization_id?: string | null
          posted_date?: string
          reference?: string | null
          signed_amount?: number
          status?: Database["public"]["Enums"]["bank_line_status"]
          suggested_payment_id?: string | null
          suggested_supplier_payment_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bank_statement_lines_bank_account_id_fkey"
            columns: ["bank_account_id"]
            isOneToOne: false
            referencedRelation: "bank_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bank_statement_lines_import_id_fkey"
            columns: ["import_id"]
            isOneToOne: false
            referencedRelation: "bank_statement_imports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bank_statement_lines_matched_payment_id_fkey"
            columns: ["matched_payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bank_statement_lines_matched_supplier_payment_id_fkey"
            columns: ["matched_supplier_payment_id"]
            isOneToOne: false
            referencedRelation: "supplier_payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bank_statement_lines_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bank_statement_lines_suggested_payment_id_fkey"
            columns: ["suggested_payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bank_statement_lines_suggested_supplier_payment_id_fkey"
            columns: ["suggested_supplier_payment_id"]
            isOneToOne: false
            referencedRelation: "supplier_payments"
            referencedColumns: ["id"]
          },
        ]
      }
      bank_statement_upload_chunks: {
        Row: {
          chunk_hash: string
          chunk_index: number
          created_at: string
          line_count: number
          lines: NonNullable<Json>
          organization_id: string | null
          upload_id: string
        }
        ComputedFields: never
        Insert: {
          chunk_hash: string
          chunk_index: number
          created_at?: string
          line_count: number
          lines: NonNullable<Json>
          organization_id?: string | null
          upload_id: string
        }
        Update: {
          chunk_hash?: string
          chunk_index?: number
          created_at?: string
          line_count?: number
          lines?: NonNullable<Json>
          organization_id?: string | null
          upload_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bank_statement_upload_chunks_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bank_statement_upload_chunks_upload_id_fkey"
            columns: ["upload_id"]
            isOneToOne: false
            referencedRelation: "bank_statement_uploads"
            referencedColumns: ["id"]
          },
        ]
      }
      bank_statement_uploads: {
        Row: {
          bank_account_id: string
          created_at: string
          created_by: string
          expected_count: number
          file_name: string
          finalized_at: string | null
          id: string
          organization_id: string | null
          period_end: string | null
          period_start: string | null
          result: Json | null
          staged_count: number
          state: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bank_account_id: string
          created_at?: string
          created_by: string
          expected_count: number
          file_name: string
          finalized_at?: string | null
          id: string
          organization_id?: string | null
          period_end?: string | null
          period_start?: string | null
          result?: Json | null
          staged_count?: number
          state?: string
          updated_at?: string
        }
        Update: {
          bank_account_id?: string
          created_at?: string
          created_by?: string
          expected_count?: number
          file_name?: string
          finalized_at?: string | null
          id?: string
          organization_id?: string | null
          period_end?: string | null
          period_start?: string | null
          result?: Json | null
          staged_count?: number
          state?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bank_statement_uploads_bank_account_id_fkey"
            columns: ["bank_account_id"]
            isOneToOne: false
            referencedRelation: "bank_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bank_statement_uploads_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      billing_secrets: {
        Row: {
          created_at: string
          facturapi_live_key: string | null
          facturapi_test_key: string | null
          id: string
          organization_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          facturapi_live_key?: string | null
          facturapi_test_key?: string | null
          id?: string
          organization_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          facturapi_live_key?: string | null
          facturapi_test_key?: string | null
          id?: string
          organization_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "billing_secrets_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_extensions: {
        Row: {
          billed_at: string | null
          booking_id: string
          created_at: string | null
          id: string
          invoice_id: string | null
          new_end_date: string
          organization_id: string | null
          original_end_date: string
          pending_invoice_id: string | null
          reason: string | null
        }
        ComputedFields: never
        Insert: {
          billed_at?: string | null
          booking_id: string
          created_at?: string | null
          id?: string
          invoice_id?: string | null
          new_end_date: string
          organization_id?: string | null
          original_end_date: string
          pending_invoice_id?: string | null
          reason?: string | null
        }
        Update: {
          billed_at?: string | null
          booking_id?: string
          created_at?: string | null
          id?: string
          invoice_id?: string | null
          new_end_date?: string
          organization_id?: string | null
          original_end_date?: string
          pending_invoice_id?: string | null
          reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "booking_extensions_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_extensions_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "v_booking_occupancy"
            referencedColumns: ["booking_id"]
          },
          {
            foreignKeyName: "booking_extensions_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_extensions_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "v_invoices_with_balance"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_extensions_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "v_overdue_invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_extensions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_extensions_pending_invoice_id_fkey"
            columns: ["pending_invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_extensions_pending_invoice_id_fkey"
            columns: ["pending_invoice_id"]
            isOneToOne: false
            referencedRelation: "v_invoices_with_balance"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_extensions_pending_invoice_id_fkey"
            columns: ["pending_invoice_id"]
            isOneToOne: false
            referencedRelation: "v_overdue_invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      bookings: {
        Row: {
          booking_number: string
          created_at: string
          currency: string
          customer_contact: string | null
          customer_id: string | null
          customer_name: string | null
          daily_rate: number | null
          e2e_scope: string | null
          end_date: string
          forklift_id: string
          id: string
          is_e2e: boolean
          last_billed_date: string | null
          monthly_rate: number | null
          organization_id: string
          quote_id: string | null
          quote_rental_line_index: number | null
          recurring_billing: boolean
          return_status: string | null
          site_contact_name: string | null
          site_contact_phone: string | null
          start_date: string
          status: string
          tipo_cambio: number
          updated_at: string
          version: number
          weekly_rate: number | null
        }
        ComputedFields: never
        Insert: {
          booking_number: string
          created_at?: string
          currency?: string
          customer_contact?: string | null
          customer_id?: string | null
          customer_name?: string | null
          daily_rate?: number | null
          e2e_scope?: string | null
          end_date: string
          forklift_id: string
          id?: string
          is_e2e?: boolean
          last_billed_date?: string | null
          monthly_rate?: number | null
          organization_id: string
          quote_id?: string | null
          quote_rental_line_index?: number | null
          recurring_billing?: boolean
          return_status?: string | null
          site_contact_name?: string | null
          site_contact_phone?: string | null
          start_date: string
          status?: string
          tipo_cambio?: number
          updated_at?: string
          version?: number
          weekly_rate?: number | null
        }
        Update: {
          booking_number?: string
          created_at?: string
          currency?: string
          customer_contact?: string | null
          customer_id?: string | null
          customer_name?: string | null
          daily_rate?: number | null
          e2e_scope?: string | null
          end_date?: string
          forklift_id?: string
          id?: string
          is_e2e?: boolean
          last_billed_date?: string | null
          monthly_rate?: number | null
          organization_id?: string
          quote_id?: string | null
          quote_rental_line_index?: number | null
          recurring_billing?: boolean
          return_status?: string | null
          site_contact_name?: string | null
          site_contact_phone?: string | null
          start_date?: string
          status?: string
          tipo_cambio?: number
          updated_at?: string
          version?: number
          weekly_rate?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "bookings_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_forklift_id_fkey"
            columns: ["forklift_id"]
            isOneToOne: false
            referencedRelation: "forklift_current_location"
            referencedColumns: ["forklift_id"]
          },
          {
            foreignKeyName: "bookings_forklift_id_fkey"
            columns: ["forklift_id"]
            isOneToOne: false
            referencedRelation: "forklifts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_bookings_organization_customer"
            columns: ["organization_id", "customer_id"]
            isOneToOne: false
            referencedRelation: "organization_customers"
            referencedColumns: ["organization_id", "customer_id"]
          },
        ]
      }
      brand_assets: {
        Row: {
          alt_text: string | null
          asset_key: string
          asset_type: string
          checksum_sha256: string | null
          created_at: string
          created_by: string | null
          file_url: string
          id: string
          is_active: boolean
          metadata: NonNullable<Json>
          updated_at: string
          updated_by: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          alt_text?: string | null
          asset_key: string
          asset_type: string
          checksum_sha256?: string | null
          created_at?: string
          created_by?: string | null
          file_url: string
          id?: string
          is_active?: boolean
          metadata?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Update: {
          alt_text?: string | null
          asset_key?: string
          asset_type?: string
          checksum_sha256?: string | null
          created_at?: string
          created_by?: string | null
          file_url?: string
          id?: string
          is_active?: boolean
          metadata?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Relationships: []
      }
      cfdi_retry_queue: {
        Row: {
          attempts: number
          created_at: string
          deferrals: number
          id: string
          invoice_id: string
          last_error: string | null
          max_attempts: number
          next_retry_at: string
          operation: string
          organization_id: string | null
          payload: NonNullable<Json>
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          deferrals?: number
          id?: string
          invoice_id: string
          last_error?: string | null
          max_attempts?: number
          next_retry_at?: string
          operation: string
          organization_id?: string | null
          payload?: NonNullable<Json>
          status?: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          created_at?: string
          deferrals?: number
          id?: string
          invoice_id?: string
          last_error?: string | null
          max_attempts?: number
          next_retry_at?: string
          operation?: string
          organization_id?: string | null
          payload?: NonNullable<Json>
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cfdi_retry_queue_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      collection_notes: {
        Row: {
          created_at: string | null
          created_by: string | null
          id: string
          invoice_id: string
          next_followup_date: string | null
          note: string
          organization_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          created_by?: string | null
          id?: string
          invoice_id: string
          next_followup_date?: string | null
          note: string
          organization_id?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          id?: string
          invoice_id?: string
          next_followup_date?: string | null
          note?: string
          organization_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "collection_notes_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collection_notes_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "v_invoices_with_balance"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collection_notes_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "v_overdue_invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collection_notes_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      collection_reminders_log: {
        Row: {
          email_status: string | null
          error_message: string | null
          id: string
          invoice_id: string
          organization_id: string | null
          recipient_email: string
          reminder_type: string
          sent_at: string
        }
        ComputedFields: never
        Insert: {
          email_status?: string | null
          error_message?: string | null
          id?: string
          invoice_id: string
          organization_id?: string | null
          recipient_email: string
          reminder_type: string
          sent_at?: string
        }
        Update: {
          email_status?: string | null
          error_message?: string | null
          id?: string
          invoice_id?: string
          organization_id?: string | null
          recipient_email?: string
          reminder_type?: string
          sent_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "collection_reminders_log_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collection_reminders_log_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "v_invoices_with_balance"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collection_reminders_log_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "v_overdue_invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collection_reminders_log_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      company_settings: {
        Row: {
          allow_e2e_seed: boolean
          cash_initial_balance: number
          cash_safety_buffer: number
          created_at: string
          cxp_approval_threshold_mxn: number
          facturapi_mode: string | null
          id: string
          logo_url: string | null
          lugar_expedicion: string
          maintenance_buffer_days: number
          organization_id: string
          razon_social: string
          regimen_fiscal: string
          rfc: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allow_e2e_seed?: boolean
          cash_initial_balance?: number
          cash_safety_buffer?: number
          created_at?: string
          cxp_approval_threshold_mxn?: number
          facturapi_mode?: string | null
          id?: string
          logo_url?: string | null
          lugar_expedicion: string
          maintenance_buffer_days?: number
          organization_id: string
          razon_social: string
          regimen_fiscal: string
          rfc: string
          updated_at?: string
        }
        Update: {
          allow_e2e_seed?: boolean
          cash_initial_balance?: number
          cash_safety_buffer?: number
          created_at?: string
          cxp_approval_threshold_mxn?: number
          facturapi_mode?: string | null
          id?: string
          logo_url?: string | null
          lugar_expedicion?: string
          maintenance_buffer_days?: number
          organization_id?: string
          razon_social?: string
          regimen_fiscal?: string
          rfc?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_settings_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_templates: {
        Row: {
          body_text: string
          checklist_sections: Json | null
          clauses: Json | null
          created_at: string
          declarations_landlord: Json | null
          declarations_tenant: Json | null
          global_template_version_id: string | null
          id: string
          intro_text: string | null
          is_default: boolean
          name: string
          organization_id: string | null
          pagare_text: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          body_text: string
          checklist_sections?: Json | null
          clauses?: Json | null
          created_at?: string
          declarations_landlord?: Json | null
          declarations_tenant?: Json | null
          global_template_version_id?: string | null
          id?: string
          intro_text?: string | null
          is_default?: boolean
          name: string
          organization_id?: string | null
          pagare_text?: string | null
          updated_at?: string | null
        }
        Update: {
          body_text?: string
          checklist_sections?: Json | null
          clauses?: Json | null
          created_at?: string
          declarations_landlord?: Json | null
          declarations_tenant?: Json | null
          global_template_version_id?: string | null
          id?: string
          intro_text?: string | null
          is_default?: boolean
          name?: string
          organization_id?: string | null
          pagare_text?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "contract_templates_global_template_version_id_fkey"
            columns: ["global_template_version_id"]
            isOneToOne: false
            referencedRelation: "legal_template_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_templates_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      contracts: {
        Row: {
          booking_id: string | null
          contract_city: string | null
          contract_number: string
          created_at: string
          customer_id: string | null
          daily_rate: number | null
          deposit_amount: number | null
          deposit_notes: string | null
          deposit_settled_amount: number | null
          deposit_settled_at: string | null
          deposit_status: string
          end_date: string | null
          extra_hour_rate: number | null
          forklift_id: string | null
          id: string
          late_interest_rate: number | null
          legal_template_version_id: string | null
          max_hours_per_month: number | null
          monthly_rate: number | null
          notes: string | null
          organization_id: string
          payment_frequency: string | null
          signed_at: string | null
          signed_by: string | null
          signed_snapshot: Json | null
          start_date: string | null
          status: string
          terms_text: string | null
          updated_at: string
          usage_location: string | null
          weekly_rate: number | null
          witness_1: string | null
          witness_2: string | null
        }
        ComputedFields: never
        Insert: {
          booking_id?: string | null
          contract_city?: string | null
          contract_number: string
          created_at?: string
          customer_id?: string | null
          daily_rate?: number | null
          deposit_amount?: number | null
          deposit_notes?: string | null
          deposit_settled_amount?: number | null
          deposit_settled_at?: string | null
          deposit_status?: string
          end_date?: string | null
          extra_hour_rate?: number | null
          forklift_id?: string | null
          id?: string
          late_interest_rate?: number | null
          legal_template_version_id?: string | null
          max_hours_per_month?: number | null
          monthly_rate?: number | null
          notes?: string | null
          organization_id: string
          payment_frequency?: string | null
          signed_at?: string | null
          signed_by?: string | null
          signed_snapshot?: Json | null
          start_date?: string | null
          status?: string
          terms_text?: string | null
          updated_at?: string
          usage_location?: string | null
          weekly_rate?: number | null
          witness_1?: string | null
          witness_2?: string | null
        }
        Update: {
          booking_id?: string | null
          contract_city?: string | null
          contract_number?: string
          created_at?: string
          customer_id?: string | null
          daily_rate?: number | null
          deposit_amount?: number | null
          deposit_notes?: string | null
          deposit_settled_amount?: number | null
          deposit_settled_at?: string | null
          deposit_status?: string
          end_date?: string | null
          extra_hour_rate?: number | null
          forklift_id?: string | null
          id?: string
          late_interest_rate?: number | null
          legal_template_version_id?: string | null
          max_hours_per_month?: number | null
          monthly_rate?: number | null
          notes?: string | null
          organization_id?: string
          payment_frequency?: string | null
          signed_at?: string | null
          signed_by?: string | null
          signed_snapshot?: Json | null
          start_date?: string | null
          status?: string
          terms_text?: string | null
          updated_at?: string
          usage_location?: string | null
          weekly_rate?: number | null
          witness_1?: string | null
          witness_2?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "contracts_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "v_booking_occupancy"
            referencedColumns: ["booking_id"]
          },
          {
            foreignKeyName: "contracts_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_forklift_id_fkey"
            columns: ["forklift_id"]
            isOneToOne: false
            referencedRelation: "forklift_current_location"
            referencedColumns: ["forklift_id"]
          },
          {
            foreignKeyName: "contracts_forklift_id_fkey"
            columns: ["forklift_id"]
            isOneToOne: false
            referencedRelation: "forklifts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_legal_template_version_id_fkey"
            columns: ["legal_template_version_id"]
            isOneToOne: false
            referencedRelation: "legal_template_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_contracts_organization_customer"
            columns: ["organization_id", "customer_id"]
            isOneToOne: false
            referencedRelation: "organization_customers"
            referencedColumns: ["organization_id", "customer_id"]
          },
        ]
      }
      credit_notes: {
        Row: {
          cancellation_motive: string | null
          cancellation_reason: string | null
          cancellation_requested_at: string | null
          cancellation_status: string
          cancelled_at: string | null
          cfdi_error_message: string | null
          cfdi_pdf_url: string | null
          cfdi_status: string
          cfdi_uuid: string | null
          cfdi_xml_pending: boolean
          cfdi_xml_url: string | null
          created_at: string
          created_by: string | null
          credit_note_number: string
          currency: string
          customer_id: string | null
          facturapi_env: string | null
          facturapi_invoice_id: string | null
          id: string
          invoice_id: string
          issued_at: string
          line_items: NonNullable<Json>
          lookup_attempts: number
          motive: string
          organization_id: string
          reason_text: string
          stamp_variance: number | null
          stamp_variance_checked_at: string | null
          stamping_attempts: number
          status: string
          substitution_uuid: string | null
          subtotal: number
          tax_amount: number
          tax_rate: number
          total: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cancellation_motive?: string | null
          cancellation_reason?: string | null
          cancellation_requested_at?: string | null
          cancellation_status?: string
          cancelled_at?: string | null
          cfdi_error_message?: string | null
          cfdi_pdf_url?: string | null
          cfdi_status?: string
          cfdi_uuid?: string | null
          cfdi_xml_pending?: boolean
          cfdi_xml_url?: string | null
          created_at?: string
          created_by?: string | null
          credit_note_number: string
          currency?: string
          customer_id?: string | null
          facturapi_env?: string | null
          facturapi_invoice_id?: string | null
          id?: string
          invoice_id: string
          issued_at?: string
          line_items?: NonNullable<Json>
          lookup_attempts?: number
          motive: string
          organization_id: string
          reason_text: string
          stamp_variance?: number | null
          stamp_variance_checked_at?: string | null
          stamping_attempts?: number
          status?: string
          substitution_uuid?: string | null
          subtotal?: number
          tax_amount?: number
          tax_rate?: number
          total?: number
          updated_at?: string
        }
        Update: {
          cancellation_motive?: string | null
          cancellation_reason?: string | null
          cancellation_requested_at?: string | null
          cancellation_status?: string
          cancelled_at?: string | null
          cfdi_error_message?: string | null
          cfdi_pdf_url?: string | null
          cfdi_status?: string
          cfdi_uuid?: string | null
          cfdi_xml_pending?: boolean
          cfdi_xml_url?: string | null
          created_at?: string
          created_by?: string | null
          credit_note_number?: string
          currency?: string
          customer_id?: string | null
          facturapi_env?: string | null
          facturapi_invoice_id?: string | null
          id?: string
          invoice_id?: string
          issued_at?: string
          line_items?: NonNullable<Json>
          lookup_attempts?: number
          motive?: string
          organization_id?: string
          reason_text?: string
          stamp_variance?: number | null
          stamp_variance_checked_at?: string | null
          stamping_attempts?: number
          status?: string
          substitution_uuid?: string | null
          subtotal?: number
          tax_amount?: number
          tax_rate?: number
          total?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "credit_notes_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_notes_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_notes_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "v_invoices_with_balance"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_notes_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "v_overdue_invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_notes_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_credit_notes_organization_customer"
            columns: ["organization_id", "customer_id"]
            isOneToOne: false
            referencedRelation: "organization_customers"
            referencedColumns: ["organization_id", "customer_id"]
          },
        ]
      }
      customer_payment_intents: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          customer_id: string
          id: string
          invoice_id: string
          organization_id: string | null
          payment_id: string | null
          proof_url: string | null
          review_notes: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          sender_bank: string | null
          sender_last4: string | null
          status: Database["public"]["Enums"]["payment_intent_status"]
          tracking_key: string | null
          transfer_date: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          created_by?: string | null
          customer_id: string
          id?: string
          invoice_id: string
          organization_id?: string | null
          payment_id?: string | null
          proof_url?: string | null
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          sender_bank?: string | null
          sender_last4?: string | null
          status?: Database["public"]["Enums"]["payment_intent_status"]
          tracking_key?: string | null
          transfer_date: string
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          customer_id?: string
          id?: string
          invoice_id?: string
          organization_id?: string | null
          payment_id?: string | null
          proof_url?: string | null
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          sender_bank?: string | null
          sender_last4?: string | null
          status?: Database["public"]["Enums"]["payment_intent_status"]
          tracking_key?: string | null
          transfer_date?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_payment_intents_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_payment_intents_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_payment_intents_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "v_invoices_with_balance"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_payment_intents_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "v_overdue_invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_payment_intents_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_payment_intents_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_customer_payment_intents_organization_customer"
            columns: ["organization_id", "customer_id"]
            isOneToOne: false
            referencedRelation: "organization_customers"
            referencedColumns: ["organization_id", "customer_id"]
          },
        ]
      }
      customer_portal_accounts: {
        Row: {
          auth_user_id: string
          created_at: string
          customer_id: string
          email: string
          id: string
          invited_at: string | null
          organization_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_user_id: string
          created_at?: string
          customer_id: string
          email: string
          id?: string
          invited_at?: string | null
          organization_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          auth_user_id?: string
          created_at?: string
          customer_id?: string
          email?: string
          id?: string
          invited_at?: string | null
          organization_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_portal_accounts_org_customer_fk"
            columns: ["organization_id", "customer_id"]
            isOneToOne: false
            referencedRelation: "organization_customers"
            referencedColumns: ["organization_id", "customer_id"]
          },
        ]
      }
      customers: {
        Row: {
          address: string | null
          billing_address: string | null
          company: string | null
          contact_person: string | null
          created_at: string
          created_by_organization_id: string | null
          deleted_at: string | null
          deleted_by: string | null
          domicilio_fiscal_cp: string | null
          e2e_scope: string | null
          email: string | null
          id: string
          is_e2e: boolean
          name: string
          notes: string | null
          phone: string | null
          razon_social: string | null
          regimen_fiscal: string | null
          representante_legal: string | null
          rfc: string | null
          sat_validated_at: string | null
          sat_validation_errors: NonNullable<Json>
          sat_validation_status: string
          tax_id: string | null
          tax_rate: number
          updated_at: string
          user_id: string | null
          uso_cfdi: string | null
          version: number
          website: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          billing_address?: string | null
          company?: string | null
          contact_person?: string | null
          created_at?: string
          created_by_organization_id?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          domicilio_fiscal_cp?: string | null
          e2e_scope?: string | null
          email?: string | null
          id?: string
          is_e2e?: boolean
          name: string
          notes?: string | null
          phone?: string | null
          razon_social?: string | null
          regimen_fiscal?: string | null
          representante_legal?: string | null
          rfc?: string | null
          sat_validated_at?: string | null
          sat_validation_errors?: NonNullable<Json>
          sat_validation_status?: string
          tax_id?: string | null
          tax_rate?: number
          updated_at?: string
          user_id?: string | null
          uso_cfdi?: string | null
          version?: number
          website?: string | null
        }
        Update: {
          address?: string | null
          billing_address?: string | null
          company?: string | null
          contact_person?: string | null
          created_at?: string
          created_by_organization_id?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          domicilio_fiscal_cp?: string | null
          e2e_scope?: string | null
          email?: string | null
          id?: string
          is_e2e?: boolean
          name?: string
          notes?: string | null
          phone?: string | null
          razon_social?: string | null
          regimen_fiscal?: string | null
          representante_legal?: string | null
          rfc?: string | null
          sat_validated_at?: string | null
          sat_validation_errors?: NonNullable<Json>
          sat_validation_status?: string
          tax_id?: string | null
          tax_rate?: number
          updated_at?: string
          user_id?: string | null
          uso_cfdi?: string | null
          version?: number
          website?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customers_created_by_organization_id_fkey"
            columns: ["created_by_organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      damage_records: {
        Row: {
          actual_cost: number | null
          actual_cost_recorded_at: string | null
          actual_cost_source: string | null
          booking_id: string | null
          created_at: string
          customer_id: string | null
          deleted_at: string | null
          deleted_by: string | null
          description: string
          estimated_cost: number | null
          forklift_id: string
          id: string
          inspection_id: string | null
          invoice_id: string | null
          maintenance_log_id: string | null
          organization_id: string | null
          previous_forklift_status: string | null
          repaired_at: string | null
          reported_by: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actual_cost?: number | null
          actual_cost_recorded_at?: string | null
          actual_cost_source?: string | null
          booking_id?: string | null
          created_at?: string
          customer_id?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          description: string
          estimated_cost?: number | null
          forklift_id: string
          id?: string
          inspection_id?: string | null
          invoice_id?: string | null
          maintenance_log_id?: string | null
          organization_id?: string | null
          previous_forklift_status?: string | null
          repaired_at?: string | null
          reported_by?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          actual_cost?: number | null
          actual_cost_recorded_at?: string | null
          actual_cost_source?: string | null
          booking_id?: string | null
          created_at?: string
          customer_id?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          description?: string
          estimated_cost?: number | null
          forklift_id?: string
          id?: string
          inspection_id?: string | null
          invoice_id?: string | null
          maintenance_log_id?: string | null
          organization_id?: string | null
          previous_forklift_status?: string | null
          repaired_at?: string | null
          reported_by?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "damage_records_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "damage_records_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "v_booking_occupancy"
            referencedColumns: ["booking_id"]
          },
          {
            foreignKeyName: "damage_records_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "damage_records_forklift_id_fkey"
            columns: ["forklift_id"]
            isOneToOne: false
            referencedRelation: "forklift_current_location"
            referencedColumns: ["forklift_id"]
          },
          {
            foreignKeyName: "damage_records_forklift_id_fkey"
            columns: ["forklift_id"]
            isOneToOne: false
            referencedRelation: "forklifts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "damage_records_inspection_id_fkey"
            columns: ["inspection_id"]
            isOneToOne: false
            referencedRelation: "return_inspections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "damage_records_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "damage_records_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "v_invoices_with_balance"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "damage_records_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "v_overdue_invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "damage_records_maintenance_log_id_fkey"
            columns: ["maintenance_log_id"]
            isOneToOne: false
            referencedRelation: "maintenance_logs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "damage_records_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_damage_records_organization_customer"
            columns: ["organization_id", "customer_id"]
            isOneToOne: false
            referencedRelation: "organization_customers"
            referencedColumns: ["organization_id", "customer_id"]
          },
        ]
      }
      deliveries: {
        Row: {
          address: string | null
          booking_id: string | null
          charged_to_customer: boolean | null
          completed_at: string | null
          completed_no_evidence_reason: string | null
          created_at: string
          delivery_number: string
          driver_name: string | null
          driver_phone: string | null
          forklift_id: string
          hours_reading: number | null
          id: string
          notes: string | null
          organization_id: string
          scheduled_date: string
          scheduled_time: string | null
          signature_base64: string | null
          status: string
          transport_cost: number | null
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          booking_id?: string | null
          charged_to_customer?: boolean | null
          completed_at?: string | null
          completed_no_evidence_reason?: string | null
          created_at?: string
          delivery_number: string
          driver_name?: string | null
          driver_phone?: string | null
          forklift_id: string
          hours_reading?: number | null
          id?: string
          notes?: string | null
          organization_id: string
          scheduled_date: string
          scheduled_time?: string | null
          signature_base64?: string | null
          status?: string
          transport_cost?: number | null
          type?: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          booking_id?: string | null
          charged_to_customer?: boolean | null
          completed_at?: string | null
          completed_no_evidence_reason?: string | null
          created_at?: string
          delivery_number?: string
          driver_name?: string | null
          driver_phone?: string | null
          forklift_id?: string
          hours_reading?: number | null
          id?: string
          notes?: string | null
          organization_id?: string
          scheduled_date?: string
          scheduled_time?: string | null
          signature_base64?: string | null
          status?: string
          transport_cost?: number | null
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "deliveries_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deliveries_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "v_booking_occupancy"
            referencedColumns: ["booking_id"]
          },
          {
            foreignKeyName: "deliveries_forklift_id_fkey"
            columns: ["forklift_id"]
            isOneToOne: false
            referencedRelation: "forklift_current_location"
            referencedColumns: ["forklift_id"]
          },
          {
            foreignKeyName: "deliveries_forklift_id_fkey"
            columns: ["forklift_id"]
            isOneToOne: false
            referencedRelation: "forklifts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deliveries_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      delivery_historical_reconciliations: {
        Row: {
          authorization_source: string
          classification: string
          date_basis: string
          delivery_id: string
          evidence: NonNullable<Json>
          organization_id: string
          reason: string
          reconciled_at: string
          reference_date: string
          revocation_reason: string | null
          revoked_at: string | null
        }
        ComputedFields: never
        Insert: {
          authorization_source: string
          classification: string
          date_basis: string
          delivery_id: string
          evidence: NonNullable<Json>
          organization_id: string
          reason: string
          reconciled_at?: string
          reference_date: string
          revocation_reason?: string | null
          revoked_at?: string | null
        }
        Update: {
          authorization_source?: string
          classification?: string
          date_basis?: string
          delivery_id?: string
          evidence?: NonNullable<Json>
          organization_id?: string
          reason?: string
          reconciled_at?: string
          reference_date?: string
          revocation_reason?: string | null
          revoked_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "delivery_historical_reconciliations_delivery_id_fkey"
            columns: ["delivery_id"]
            isOneToOne: true
            referencedRelation: "deliveries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_historical_reconciliations_delivery_id_fkey"
            columns: ["delivery_id"]
            isOneToOne: true
            referencedRelation: "v_overdue_deliveries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_historical_reconciliations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      documents: {
        Row: {
          created_at: string
          entity_id: string
          entity_type: string
          file_name: string
          file_size: number | null
          file_url: string
          id: string
          mime_type: string | null
          organization_id: string | null
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          entity_id: string
          entity_type: string
          file_name: string
          file_size?: number | null
          file_url: string
          id?: string
          mime_type?: string | null
          organization_id?: string | null
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          entity_id?: string
          entity_type?: string
          file_name?: string
          file_size?: number | null
          file_url?: string
          id?: string
          mime_type?: string | null
          organization_id?: string | null
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "documents_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      drivers: {
        Row: {
          created_at: string
          email: string | null
          id: string
          is_active: boolean
          license_number: string | null
          name: string
          notes: string | null
          organization_id: string | null
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          id?: string
          is_active?: boolean
          license_number?: string | null
          name: string
          notes?: string | null
          organization_id?: string | null
          phone?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          is_active?: boolean
          license_number?: string | null
          name?: string
          notes?: string | null
          organization_id?: string | null
          phone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "drivers_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      equipment_model_catalog: {
        Row: {
          capacity_kg: number | null
          created_at: string
          created_by: string | null
          fuel_type: string | null
          id: string
          image_url: string | null
          is_active: boolean
          manufacturer: string
          mast_height_m: number | null
          model: string
          source_organization_id: string | null
          source_record_id: string | null
          spec_sheet_url: string | null
          specifications: NonNullable<Json>
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          capacity_kg?: number | null
          created_at?: string
          created_by?: string | null
          fuel_type?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          manufacturer: string
          mast_height_m?: number | null
          model: string
          source_organization_id?: string | null
          source_record_id?: string | null
          spec_sheet_url?: string | null
          specifications?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          capacity_kg?: number | null
          created_at?: string
          created_by?: string | null
          fuel_type?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          manufacturer?: string
          mast_height_m?: number | null
          model?: string
          source_organization_id?: string | null
          source_record_id?: string | null
          spec_sheet_url?: string | null
          specifications?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "equipment_model_catalog_source_organization_id_fkey"
            columns: ["source_organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      equipment_models: {
        Row: {
          catalog_model_id: string | null
          created_at: string
          default_capacity_kg: number | null
          default_daily_rate: number | null
          default_fuel_type: string
          default_mast_height_m: number | null
          default_monthly_rate: number | null
          default_weekly_rate: number | null
          e2e_scope: string | null
          id: string
          is_active: boolean
          is_e2e: boolean
          local_alias: string | null
          manufacturer: string
          model: string
          organization_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          catalog_model_id?: string | null
          created_at?: string
          default_capacity_kg?: number | null
          default_daily_rate?: number | null
          default_fuel_type?: string
          default_mast_height_m?: number | null
          default_monthly_rate?: number | null
          default_weekly_rate?: number | null
          e2e_scope?: string | null
          id?: string
          is_active?: boolean
          is_e2e?: boolean
          local_alias?: string | null
          manufacturer: string
          model: string
          organization_id?: string | null
          updated_at?: string
        }
        Update: {
          catalog_model_id?: string | null
          created_at?: string
          default_capacity_kg?: number | null
          default_daily_rate?: number | null
          default_fuel_type?: string
          default_mast_height_m?: number | null
          default_monthly_rate?: number | null
          default_weekly_rate?: number | null
          e2e_scope?: string | null
          id?: string
          is_active?: boolean
          is_e2e?: boolean
          local_alias?: string | null
          manufacturer?: string
          model?: string
          organization_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "equipment_models_catalog_model_id_fkey"
            columns: ["catalog_model_id"]
            isOneToOne: false
            referencedRelation: "equipment_model_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "equipment_models_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      exchange_rates: {
        Row: {
          currency: string
          fetched_at: string
          id: string
          rate: number
          rate_date: string
          series_id: string
          source: string
        }
        ComputedFields: never
        Insert: {
          currency: string
          fetched_at?: string
          id?: string
          rate: number
          rate_date: string
          series_id: string
          source?: string
        }
        Update: {
          currency?: string
          fetched_at?: string
          id?: string
          rate?: number
          rate_date?: string
          series_id?: string
          source?: string
        }
        Relationships: []
      }
      extension_rebill_authorizations: {
        Row: {
          authorized_by: string
          created_at: string
          extension_id: string
          id: string
          invoice_id: string
          organization_id: string
          reason: string
          resolution_note: string | null
          resolved_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          authorized_by: string
          created_at?: string
          extension_id: string
          id?: string
          invoice_id: string
          organization_id: string
          reason: string
          resolution_note?: string | null
          resolved_at?: string | null
          status?: string
        }
        Update: {
          authorized_by?: string
          created_at?: string
          extension_id?: string
          id?: string
          invoice_id?: string
          organization_id?: string
          reason?: string
          resolution_note?: string | null
          resolved_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "extension_rebill_authorizations_extension_id_fkey"
            columns: ["extension_id"]
            isOneToOne: false
            referencedRelation: "booking_extensions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "extension_rebill_authorizations_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "extension_rebill_authorizations_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "v_invoices_with_balance"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "extension_rebill_authorizations_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "v_overdue_invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "extension_rebill_authorizations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      facturapi_webhook_settings: {
        Row: {
          facturapi_organization_id: string
          mode: string
          organization_id: string
          signing_secret: string
          webhook_id: string
        }
        ComputedFields: never
        Insert: {
          facturapi_organization_id: string
          mode: string
          organization_id: string
          signing_secret: string
          webhook_id: string
        }
        Update: {
          facturapi_organization_id?: string
          mode?: string
          organization_id?: string
          signing_secret?: string
          webhook_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "facturapi_webhook_settings_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback_reports: {
        Row: {
          admin_notes: string | null
          context_json: NonNullable<Json>
          created_at: string
          description: string
          folio: string
          id: string
          module: string
          organization_id: string
          points_awarded: number
          reporter_id: string
          reporter_name: string | null
          reporter_type: string
          resolved_at: string | null
          screenshot_url: string | null
          severity: string | null
          status: string
          title: string
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          context_json?: NonNullable<Json>
          created_at?: string
          description: string
          folio: string
          id?: string
          module?: string
          organization_id: string
          points_awarded?: number
          reporter_id: string
          reporter_name?: string | null
          reporter_type: string
          resolved_at?: string | null
          screenshot_url?: string | null
          severity?: string | null
          status?: string
          title: string
          type: string
          updated_at?: string
        }
        Update: {
          admin_notes?: string | null
          context_json?: NonNullable<Json>
          created_at?: string
          description?: string
          folio?: string
          id?: string
          module?: string
          organization_id?: string
          points_awarded?: number
          reporter_id?: string
          reporter_name?: string | null
          reporter_type?: string
          resolved_at?: string | null
          screenshot_url?: string | null
          severity?: string | null
          status?: string
          title?: string
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "feedback_reports_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback_status_history: {
        Row: {
          changed_at: string
          changed_by: string | null
          comment: string | null
          from_status: string | null
          id: string
          organization_id: string | null
          report_id: string
          to_status: string
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          changed_by?: string | null
          comment?: string | null
          from_status?: string | null
          id?: string
          organization_id?: string | null
          report_id: string
          to_status: string
        }
        Update: {
          changed_at?: string
          changed_by?: string | null
          comment?: string | null
          from_status?: string | null
          id?: string
          organization_id?: string | null
          report_id?: string
          to_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "feedback_status_history_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feedback_status_history_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "feedback_reports"
            referencedColumns: ["id"]
          },
        ]
      }
      fiscal_periods: {
        Row: {
          closed_at: string | null
          closed_by: string | null
          created_at: string
          organization_id: string
          period: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          closed_at?: string | null
          closed_by?: string | null
          created_at?: string
          organization_id: string
          period: string
          updated_at?: string
        }
        Update: {
          closed_at?: string | null
          closed_by?: string | null
          created_at?: string
          organization_id?: string
          period?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fiscal_periods_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      forklifts: {
        Row: {
          acquisition_cost: number | null
          acquisition_date: string | null
          capacity_kg: number | null
          created_at: string
          daily_rate: number | null
          deleted_at: string | null
          deleted_by: string | null
          e2e_scope: string | null
          equipment_model_id: string | null
          fuel_type: string | null
          id: string
          image_url: string | null
          insurance_cost: number | null
          insurance_expiry: string | null
          insurance_policy_number: string | null
          insurance_provider: string | null
          is_e2e: boolean
          manufacturer: string | null
          mast_height_m: number | null
          model: string
          monthly_rate: number | null
          name: string
          notes: string | null
          organization_id: string | null
          serial_number: string | null
          sold_at: string | null
          status: string
          updated_at: string
          weekly_rate: number | null
          year: number | null
        }
        ComputedFields: never
        Insert: {
          acquisition_cost?: number | null
          acquisition_date?: string | null
          capacity_kg?: number | null
          created_at?: string
          daily_rate?: number | null
          deleted_at?: string | null
          deleted_by?: string | null
          e2e_scope?: string | null
          equipment_model_id?: string | null
          fuel_type?: string | null
          id?: string
          image_url?: string | null
          insurance_cost?: number | null
          insurance_expiry?: string | null
          insurance_policy_number?: string | null
          insurance_provider?: string | null
          is_e2e?: boolean
          manufacturer?: string | null
          mast_height_m?: number | null
          model: string
          monthly_rate?: number | null
          name: string
          notes?: string | null
          organization_id?: string | null
          serial_number?: string | null
          sold_at?: string | null
          status?: string
          updated_at?: string
          weekly_rate?: number | null
          year?: number | null
        }
        Update: {
          acquisition_cost?: number | null
          acquisition_date?: string | null
          capacity_kg?: number | null
          created_at?: string
          daily_rate?: number | null
          deleted_at?: string | null
          deleted_by?: string | null
          e2e_scope?: string | null
          equipment_model_id?: string | null
          fuel_type?: string | null
          id?: string
          image_url?: string | null
          insurance_cost?: number | null
          insurance_expiry?: string | null
          insurance_policy_number?: string | null
          insurance_provider?: string | null
          is_e2e?: boolean
          manufacturer?: string | null
          mast_height_m?: number | null
          model?: string
          monthly_rate?: number | null
          name?: string
          notes?: string | null
          organization_id?: string | null
          serial_number?: string | null
          sold_at?: string | null
          status?: string
          updated_at?: string
          weekly_rate?: number | null
          year?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "forklifts_equipment_model_id_fkey"
            columns: ["equipment_model_id"]
            isOneToOne: false
            referencedRelation: "equipment_models"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "forklifts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_bookings: {
        Row: {
          booking_id: string
          created_at: string
          invoice_id: string
          line_index: number | null
          organization_id: string | null
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          created_at?: string
          invoice_id: string
          line_index?: number | null
          organization_id?: string | null
        }
        Update: {
          booking_id?: string
          created_at?: string
          invoice_id?: string
          line_index?: number | null
          organization_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invoice_bookings_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_bookings_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "v_booking_occupancy"
            referencedColumns: ["booking_id"]
          },
          {
            foreignKeyName: "invoice_bookings_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_bookings_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "v_invoices_with_balance"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_bookings_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "v_overdue_invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_bookings_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_number_settings: {
        Row: {
          id: string
          min_next_number: number
          organization_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          min_next_number?: number
          organization_id: string
          updated_at?: string
        }
        Update: {
          id?: string
          min_next_number?: number
          organization_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoice_number_settings_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          acuse_pdf_url: string | null
          acuse_xml_url: string | null
          billing_period_end: string | null
          billing_period_start: string | null
          booking_id: string | null
          cancellation_motive: string | null
          cancellation_reason: string | null
          cancellation_requested_at: string | null
          cancellation_status: string
          cancelled_at: string | null
          cfdi_error_message: string | null
          cfdi_pdf_url: string | null
          cfdi_status: string | null
          cfdi_uuid: string | null
          cfdi_xml: string | null
          cfdi_xml_pending: boolean
          cfdi_xml_url: string | null
          created_at: string
          customer_id: string | null
          customer_name: string | null
          due_date: string | null
          e2e_scope: string | null
          facturapi_env: string | null
          facturapi_invoice_id: string | null
          folio: string | null
          forma_pago: string | null
          global_months: string | null
          global_periodicity: string | null
          global_year: number | null
          id: string
          invoice_number: string
          invoice_type: string
          is_e2e: boolean
          issued_at: string
          line_items: NonNullable<Json>
          metodo_pago: string | null
          moneda: string | null
          notes: string | null
          organization_id: string
          paid_at: string | null
          quote_charge_ever_issued: boolean
          quote_charge_tracking_version: number | null
          quote_id: string | null
          receptor_domicilio_fiscal_cp: string | null
          receptor_razon_social: string | null
          receptor_regimen_fiscal: string | null
          receptor_rfc: string | null
          serie: string | null
          stamp_variance: number | null
          stamp_variance_checked_at: string | null
          stamping_attempts: number
          status: string
          substitution_uuid: string | null
          subtotal: number
          tax_amount: number
          tax_rate: number
          tipo_cambio: number | null
          total: number
          updated_at: string
          uso_cfdi: string | null
          version: number
          extension_invoice_is_definitively_cancelled: boolean | null
          extension_invoice_is_issued: boolean | null
          invoice_occupies_booking_period: boolean | null
          quote_charge_invoice_active: boolean | null
        }
        ComputedFields:
          | "extension_invoice_is_definitively_cancelled"
          | "extension_invoice_is_issued"
          | "invoice_occupies_booking_period"
          | "quote_charge_invoice_active"
        Insert: {
          acuse_pdf_url?: string | null
          acuse_xml_url?: string | null
          billing_period_end?: string | null
          billing_period_start?: string | null
          booking_id?: string | null
          cancellation_motive?: string | null
          cancellation_reason?: string | null
          cancellation_requested_at?: string | null
          cancellation_status?: string
          cancelled_at?: string | null
          cfdi_error_message?: string | null
          cfdi_pdf_url?: string | null
          cfdi_status?: string | null
          cfdi_uuid?: string | null
          cfdi_xml?: string | null
          cfdi_xml_pending?: boolean
          cfdi_xml_url?: string | null
          created_at?: string
          customer_id?: string | null
          customer_name?: string | null
          due_date?: string | null
          e2e_scope?: string | null
          facturapi_env?: string | null
          facturapi_invoice_id?: string | null
          folio?: string | null
          forma_pago?: string | null
          global_months?: string | null
          global_periodicity?: string | null
          global_year?: number | null
          id?: string
          invoice_number: string
          invoice_type?: string
          is_e2e?: boolean
          issued_at?: string
          line_items?: NonNullable<Json>
          metodo_pago?: string | null
          moneda?: string | null
          notes?: string | null
          organization_id: string
          paid_at?: string | null
          quote_charge_ever_issued?: boolean
          quote_charge_tracking_version?: number | null
          quote_id?: string | null
          receptor_domicilio_fiscal_cp?: string | null
          receptor_razon_social?: string | null
          receptor_regimen_fiscal?: string | null
          receptor_rfc?: string | null
          serie?: string | null
          stamp_variance?: number | null
          stamp_variance_checked_at?: string | null
          stamping_attempts?: number
          status?: string
          substitution_uuid?: string | null
          subtotal?: number
          tax_amount?: number
          tax_rate?: number
          tipo_cambio?: number | null
          total?: number
          updated_at?: string
          uso_cfdi?: string | null
          version?: number
        }
        Update: {
          acuse_pdf_url?: string | null
          acuse_xml_url?: string | null
          billing_period_end?: string | null
          billing_period_start?: string | null
          booking_id?: string | null
          cancellation_motive?: string | null
          cancellation_reason?: string | null
          cancellation_requested_at?: string | null
          cancellation_status?: string
          cancelled_at?: string | null
          cfdi_error_message?: string | null
          cfdi_pdf_url?: string | null
          cfdi_status?: string | null
          cfdi_uuid?: string | null
          cfdi_xml?: string | null
          cfdi_xml_pending?: boolean
          cfdi_xml_url?: string | null
          created_at?: string
          customer_id?: string | null
          customer_name?: string | null
          due_date?: string | null
          e2e_scope?: string | null
          facturapi_env?: string | null
          facturapi_invoice_id?: string | null
          folio?: string | null
          forma_pago?: string | null
          global_months?: string | null
          global_periodicity?: string | null
          global_year?: number | null
          id?: string
          invoice_number?: string
          invoice_type?: string
          is_e2e?: boolean
          issued_at?: string
          line_items?: NonNullable<Json>
          metodo_pago?: string | null
          moneda?: string | null
          notes?: string | null
          organization_id?: string
          paid_at?: string | null
          quote_charge_ever_issued?: boolean
          quote_charge_tracking_version?: number | null
          quote_id?: string | null
          receptor_domicilio_fiscal_cp?: string | null
          receptor_razon_social?: string | null
          receptor_regimen_fiscal?: string | null
          receptor_rfc?: string | null
          serie?: string | null
          stamp_variance?: number | null
          stamp_variance_checked_at?: string | null
          stamping_attempts?: number
          status?: string
          substitution_uuid?: string | null
          subtotal?: number
          tax_amount?: number
          tax_rate?: number
          tipo_cambio?: number | null
          total?: number
          updated_at?: string
          uso_cfdi?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "fk_invoices_organization_customer"
            columns: ["organization_id", "customer_id"]
            isOneToOne: false
            referencedRelation: "organization_customers"
            referencedColumns: ["organization_id", "customer_id"]
          },
          {
            foreignKeyName: "invoices_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "v_booking_occupancy"
            referencedColumns: ["booking_id"]
          },
          {
            foreignKeyName: "invoices_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      legal_template_definitions: {
        Row: {
          created_at: string
          created_by: string | null
          current_version_id: string | null
          description: string | null
          document_type: string
          id: string
          is_active: boolean
          name: string
          source_organization_id: string | null
          source_record_id: string | null
          template_key: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          current_version_id?: string | null
          description?: string | null
          document_type: string
          id?: string
          is_active?: boolean
          name: string
          source_organization_id?: string | null
          source_record_id?: string | null
          template_key: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          current_version_id?: string | null
          description?: string | null
          document_type?: string
          id?: string
          is_active?: boolean
          name?: string
          source_organization_id?: string | null
          source_record_id?: string | null
          template_key?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "legal_template_definitions_current_version_fkey"
            columns: ["id", "current_version_id"]
            isOneToOne: false
            referencedRelation: "legal_template_versions"
            referencedColumns: ["definition_id", "id"]
          },
          {
            foreignKeyName: "legal_template_definitions_source_organization_id_fkey"
            columns: ["source_organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      legal_template_versions: {
        Row: {
          change_summary: string | null
          checksum_sha256: string
          content: NonNullable<Json>
          created_at: string
          created_by: string | null
          definition_id: string
          id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          change_summary?: string | null
          checksum_sha256: string
          content: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          definition_id: string
          id?: string
          version: number
        }
        Update: {
          change_summary?: string | null
          checksum_sha256?: string
          content?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          definition_id?: string
          id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "legal_template_versions_definition_id_fkey"
            columns: ["definition_id"]
            isOneToOne: false
            referencedRelation: "legal_template_definitions"
            referencedColumns: ["id"]
          },
        ]
      }
      maintenance_labor: {
        Row: {
          created_at: string
          hourly_rate: number
          hours: number
          id: string
          maintenance_log_id: string
          mechanic_id: string
          notes: string | null
          organization_id: string | null
          total_cost: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          hourly_rate?: number
          hours: number
          id?: string
          maintenance_log_id: string
          mechanic_id: string
          notes?: string | null
          organization_id?: string | null
          total_cost?: never
          updated_at?: string
        }
        Update: {
          created_at?: string
          hourly_rate?: number
          hours?: number
          id?: string
          maintenance_log_id?: string
          mechanic_id?: string
          notes?: string | null
          organization_id?: string | null
          total_cost?: never
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "maintenance_labor_maintenance_log_id_fkey"
            columns: ["maintenance_log_id"]
            isOneToOne: false
            referencedRelation: "maintenance_logs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_labor_mechanic_id_fkey"
            columns: ["mechanic_id"]
            isOneToOne: false
            referencedRelation: "mechanics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_labor_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      maintenance_logs: {
        Row: {
          cost: number | null
          created_at: string
          deleted_at: string | null
          deleted_by: string | null
          description: string | null
          e2e_scope: string | null
          forklift_id: string
          id: string
          is_e2e: boolean
          manual_cost: number
          next_service_date: string | null
          organization_id: string | null
          performed_at: string
          performed_by: string | null
          policy_id: string | null
          policy_month: string | null
          service_type: string
          supplier_id: string | null
          updated_at: string
          work_status: string
        }
        ComputedFields: never
        Insert: {
          cost?: number | null
          created_at?: string
          deleted_at?: string | null
          deleted_by?: string | null
          description?: string | null
          e2e_scope?: string | null
          forklift_id: string
          id?: string
          is_e2e?: boolean
          manual_cost?: number
          next_service_date?: string | null
          organization_id?: string | null
          performed_at?: string
          performed_by?: string | null
          policy_id?: string | null
          policy_month?: string | null
          service_type: string
          supplier_id?: string | null
          updated_at?: string
          work_status?: string
        }
        Update: {
          cost?: number | null
          created_at?: string
          deleted_at?: string | null
          deleted_by?: string | null
          description?: string | null
          e2e_scope?: string | null
          forklift_id?: string
          id?: string
          is_e2e?: boolean
          manual_cost?: number
          next_service_date?: string | null
          organization_id?: string | null
          performed_at?: string
          performed_by?: string | null
          policy_id?: string | null
          policy_month?: string | null
          service_type?: string
          supplier_id?: string | null
          updated_at?: string
          work_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "maintenance_logs_forklift_id_fkey"
            columns: ["forklift_id"]
            isOneToOne: false
            referencedRelation: "forklift_current_location"
            referencedColumns: ["forklift_id"]
          },
          {
            foreignKeyName: "maintenance_logs_forklift_id_fkey"
            columns: ["forklift_id"]
            isOneToOne: false
            referencedRelation: "forklifts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_logs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_logs_policy_id_fkey"
            columns: ["policy_id"]
            isOneToOne: false
            referencedRelation: "maintenance_policies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_logs_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      maintenance_parts: {
        Row: {
          cost_at_time: number
          created_at: string
          id: string
          maintenance_log_id: string
          organization_id: string | null
          part_id: string
          quantity_used: number
        }
        ComputedFields: never
        Insert: {
          cost_at_time?: number
          created_at?: string
          id?: string
          maintenance_log_id: string
          organization_id?: string | null
          part_id: string
          quantity_used?: number
        }
        Update: {
          cost_at_time?: number
          created_at?: string
          id?: string
          maintenance_log_id?: string
          organization_id?: string | null
          part_id?: string
          quantity_used?: number
        }
        Relationships: [
          {
            foreignKeyName: "maintenance_parts_maintenance_log_id_fkey"
            columns: ["maintenance_log_id"]
            isOneToOne: false
            referencedRelation: "maintenance_logs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_parts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_parts_part_id_fkey"
            columns: ["part_id"]
            isOneToOne: false
            referencedRelation: "parts_inventory"
            referencedColumns: ["id"]
          },
        ]
      }
      maintenance_policies: {
        Row: {
          created_at: string
          description: string | null
          forklift_id: string
          id: string
          is_active: boolean
          last_generated_month: string | null
          monthly_cost: number
          organization_id: string | null
          provider_name: string
          service_type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          forklift_id: string
          id?: string
          is_active?: boolean
          last_generated_month?: string | null
          monthly_cost?: number
          organization_id?: string | null
          provider_name: string
          service_type?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          forklift_id?: string
          id?: string
          is_active?: boolean
          last_generated_month?: string | null
          monthly_cost?: number
          organization_id?: string | null
          provider_name?: string
          service_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "maintenance_policies_forklift_id_fkey"
            columns: ["forklift_id"]
            isOneToOne: true
            referencedRelation: "forklift_current_location"
            referencedColumns: ["forklift_id"]
          },
          {
            foreignKeyName: "maintenance_policies_forklift_id_fkey"
            columns: ["forklift_id"]
            isOneToOne: true
            referencedRelation: "forklifts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_policies_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      mechanics: {
        Row: {
          created_at: string
          email: string | null
          id: string
          is_active: boolean
          name: string
          notes: string | null
          organization_id: string | null
          phone: string | null
          specialization: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          id?: string
          is_active?: boolean
          name: string
          notes?: string | null
          organization_id?: string | null
          phone?: string | null
          specialization?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          is_active?: boolean
          name?: string
          notes?: string | null
          organization_id?: string | null
          phone?: string | null
          specialization?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "mechanics_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          created_at: string
          entity_id: string | null
          entity_type: string | null
          id: string
          link: string | null
          message: string | null
          organization_id: string | null
          read_at: string | null
          title: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          link?: string | null
          message?: string | null
          organization_id?: string | null
          read_at?: string | null
          title: string
          type: string
          user_id: string
        }
        Update: {
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          link?: string | null
          message?: string | null
          organization_id?: string | null
          read_at?: string | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      operating_expenses: {
        Row: {
          amount: number
          category: Database["public"]["Enums"]["expense_category"]
          cfdi_uuid: string | null
          created_at: string
          description: string | null
          expense_date: string
          id: string
          organization_id: string | null
          supplier_bill_id: string | null
          supplier_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          category: Database["public"]["Enums"]["expense_category"]
          cfdi_uuid?: string | null
          created_at?: string
          description?: string | null
          expense_date?: string
          id?: string
          organization_id?: string | null
          supplier_bill_id?: string | null
          supplier_id?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          category?: Database["public"]["Enums"]["expense_category"]
          cfdi_uuid?: string | null
          created_at?: string
          description?: string | null
          expense_date?: string
          id?: string
          organization_id?: string | null
          supplier_bill_id?: string | null
          supplier_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "operating_expenses_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "operating_expenses_supplier_bill_id_fkey"
            columns: ["supplier_bill_id"]
            isOneToOne: false
            referencedRelation: "supplier_bills"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "operating_expenses_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_customers: {
        Row: {
          alias: string | null
          billing_address: string | null
          contact_person: string | null
          created_at: string
          credit_limit: number | null
          customer_id: string
          domicilio_fiscal_cp: string | null
          email: string | null
          notes: string | null
          organization_customer_id: string
          organization_id: string
          phone: string | null
          razon_social: string | null
          regimen_fiscal: string | null
          representante_legal: string | null
          rfc: string | null
          sat_validated_at: string | null
          sat_validation_errors: NonNullable<Json>
          sat_validation_status: string
          status: string
          tax_rate: number
          updated_at: string
          uso_cfdi: string | null
          website: string | null
        }
        ComputedFields: never
        Insert: {
          alias?: string | null
          billing_address?: string | null
          contact_person?: string | null
          created_at?: string
          credit_limit?: number | null
          customer_id: string
          domicilio_fiscal_cp?: string | null
          email?: string | null
          notes?: string | null
          organization_customer_id?: string
          organization_id: string
          phone?: string | null
          razon_social?: string | null
          regimen_fiscal?: string | null
          representante_legal?: string | null
          rfc?: string | null
          sat_validated_at?: string | null
          sat_validation_errors?: NonNullable<Json>
          sat_validation_status?: string
          status?: string
          tax_rate?: number
          updated_at?: string
          uso_cfdi?: string | null
          website?: string | null
        }
        Update: {
          alias?: string | null
          billing_address?: string | null
          contact_person?: string | null
          created_at?: string
          credit_limit?: number | null
          customer_id?: string
          domicilio_fiscal_cp?: string | null
          email?: string | null
          notes?: string | null
          organization_customer_id?: string
          organization_id?: string
          phone?: string | null
          razon_social?: string | null
          regimen_fiscal?: string | null
          representante_legal?: string | null
          rfc?: string | null
          sat_validated_at?: string | null
          sat_validation_errors?: NonNullable<Json>
          sat_validation_status?: string
          status?: string
          tax_rate?: number
          updated_at?: string
          uso_cfdi?: string | null
          website?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "organization_customers_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_customers_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_document_counters: {
        Row: {
          document_type: string
          next_value: number
          organization_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          document_type: string
          next_value: number
          organization_id: string
          updated_at?: string
        }
        Update: {
          document_type?: string
          next_value?: number
          organization_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_document_counters_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_legal_template_assignments: {
        Row: {
          assigned_by: string | null
          created_at: string
          definition_id: string
          is_active: boolean
          local_overrides: NonNullable<Json>
          organization_id: string
          updated_at: string
          version_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_by?: string | null
          created_at?: string
          definition_id: string
          is_active?: boolean
          local_overrides?: NonNullable<Json>
          organization_id: string
          updated_at?: string
          version_id: string
        }
        Update: {
          assigned_by?: string | null
          created_at?: string
          definition_id?: string
          is_active?: boolean
          local_overrides?: NonNullable<Json>
          organization_id?: string
          updated_at?: string
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_legal_template_assignments_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_legal_template_version_fkey"
            columns: ["definition_id", "version_id"]
            isOneToOne: false
            referencedRelation: "legal_template_versions"
            referencedColumns: ["definition_id", "id"]
          },
        ]
      }
      organization_memberships: {
        Row: {
          auth_user_id: string
          created_at: string
          id: string
          member_type: string
          organization_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_user_id: string
          created_at?: string
          id?: string
          member_type?: string
          organization_id: string
          updated_at?: string
        }
        Update: {
          auth_user_id?: string
          created_at?: string
          id?: string
          member_type?: string
          organization_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_memberships_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          slug: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      part_stock_adjustments: {
        Row: {
          adjusted_by: string | null
          created_at: string
          id: string
          new_quantity: number
          organization_id: string
          part_id: string
          previous_quantity: number
          reason: string
        }
        ComputedFields: never
        Insert: {
          adjusted_by?: string | null
          created_at?: string
          id?: string
          new_quantity: number
          organization_id: string
          part_id: string
          previous_quantity: number
          reason: string
        }
        Update: {
          adjusted_by?: string | null
          created_at?: string
          id?: string
          new_quantity?: number
          organization_id?: string
          part_id?: string
          previous_quantity?: number
          reason?: string
        }
        Relationships: [
          {
            foreignKeyName: "part_stock_adjustments_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "part_stock_adjustments_part_id_fkey"
            columns: ["part_id"]
            isOneToOne: false
            referencedRelation: "parts_inventory"
            referencedColumns: ["id"]
          },
        ]
      }
      parts_catalog: {
        Row: {
          category: string | null
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          image_url: string | null
          is_active: boolean
          manufacturer: string | null
          metadata: NonNullable<Json>
          name: string
          oem_numbers: string[]
          sku: string
          source_organization_id: string | null
          source_record_id: string | null
          unit_of_measure: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          manufacturer?: string | null
          metadata?: NonNullable<Json>
          name: string
          oem_numbers?: string[]
          sku: string
          source_organization_id?: string | null
          source_record_id?: string | null
          unit_of_measure?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          category?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          manufacturer?: string | null
          metadata?: NonNullable<Json>
          name?: string
          oem_numbers?: string[]
          sku?: string
          source_organization_id?: string | null
          source_record_id?: string | null
          unit_of_measure?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "parts_catalog_source_organization_id_fkey"
            columns: ["source_organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      parts_catalog_equipment_models: {
        Row: {
          compatibility_notes: string | null
          created_at: string
          created_by: string | null
          equipment_model_catalog_id: string
          part_catalog_id: string
        }
        ComputedFields: never
        Insert: {
          compatibility_notes?: string | null
          created_at?: string
          created_by?: string | null
          equipment_model_catalog_id: string
          part_catalog_id: string
        }
        Update: {
          compatibility_notes?: string | null
          created_at?: string
          created_by?: string | null
          equipment_model_catalog_id?: string
          part_catalog_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "parts_catalog_equipment_models_equipment_model_catalog_id_fkey"
            columns: ["equipment_model_catalog_id"]
            isOneToOne: false
            referencedRelation: "equipment_model_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "parts_catalog_equipment_models_part_catalog_id_fkey"
            columns: ["part_catalog_id"]
            isOneToOne: false
            referencedRelation: "parts_catalog"
            referencedColumns: ["id"]
          },
        ]
      }
      parts_inventory: {
        Row: {
          catalog_part_id: string | null
          category: string
          created_at: string
          id: string
          is_active: boolean
          location: string | null
          min_stock_level: number
          name: string
          organization_id: string | null
          sku: string | null
          stock_quantity: number
          unit_cost: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          catalog_part_id?: string | null
          category?: string
          created_at?: string
          id?: string
          is_active?: boolean
          location?: string | null
          min_stock_level?: number
          name: string
          organization_id?: string | null
          sku?: string | null
          stock_quantity?: number
          unit_cost?: number
          updated_at?: string
        }
        Update: {
          catalog_part_id?: string | null
          category?: string
          created_at?: string
          id?: string
          is_active?: boolean
          location?: string | null
          min_stock_level?: number
          name?: string
          organization_id?: string | null
          sku?: string | null
          stock_quantity?: number
          unit_cost?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "parts_inventory_catalog_part_id_fkey"
            columns: ["catalog_part_id"]
            isOneToOne: false
            referencedRelation: "parts_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "parts_inventory_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount: number
          amount_mxn: number | null
          created_at: string
          created_by: string | null
          currency: string
          e2e_scope: string | null
          exchange_rate: number
          id: string
          installment_number: number | null
          invoice_id: string
          is_e2e: boolean
          notes: string | null
          organization_id: string | null
          payment_date: string
          payment_form_sat: string | null
          payment_method: string | null
          prior_balance: number | null
          reference_number: string | null
          rep_cancellation_motive: string | null
          rep_cancellation_reason: string | null
          rep_cancellation_requested_at: string | null
          rep_cancellation_status: string
          rep_cancelled_at: string | null
          rep_cfdi_status: string
          rep_cfdi_uuid: string | null
          rep_error_message: string | null
          rep_facturapi_env: string | null
          rep_facturapi_id: string | null
          rep_folio: string | null
          rep_lookup_attempts: number
          rep_number: string | null
          rep_pdf_url: string | null
          rep_stamping_attempts: number
          rep_stamping_started_at: string | null
          rep_substitution_uuid: string | null
          rep_xml_pending: boolean
          rep_xml_url: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          amount_mxn?: number | null
          created_at?: string
          created_by?: string | null
          currency?: string
          e2e_scope?: string | null
          exchange_rate?: number
          id?: string
          installment_number?: number | null
          invoice_id: string
          is_e2e?: boolean
          notes?: string | null
          organization_id?: string | null
          payment_date?: string
          payment_form_sat?: string | null
          payment_method?: string | null
          prior_balance?: number | null
          reference_number?: string | null
          rep_cancellation_motive?: string | null
          rep_cancellation_reason?: string | null
          rep_cancellation_requested_at?: string | null
          rep_cancellation_status?: string
          rep_cancelled_at?: string | null
          rep_cfdi_status?: string
          rep_cfdi_uuid?: string | null
          rep_error_message?: string | null
          rep_facturapi_env?: string | null
          rep_facturapi_id?: string | null
          rep_folio?: string | null
          rep_lookup_attempts?: number
          rep_number?: string | null
          rep_pdf_url?: string | null
          rep_stamping_attempts?: number
          rep_stamping_started_at?: string | null
          rep_substitution_uuid?: string | null
          rep_xml_pending?: boolean
          rep_xml_url?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          amount_mxn?: number | null
          created_at?: string
          created_by?: string | null
          currency?: string
          e2e_scope?: string | null
          exchange_rate?: number
          id?: string
          installment_number?: number | null
          invoice_id?: string
          is_e2e?: boolean
          notes?: string | null
          organization_id?: string | null
          payment_date?: string
          payment_form_sat?: string | null
          payment_method?: string | null
          prior_balance?: number | null
          reference_number?: string | null
          rep_cancellation_motive?: string | null
          rep_cancellation_reason?: string | null
          rep_cancellation_requested_at?: string | null
          rep_cancellation_status?: string
          rep_cancelled_at?: string | null
          rep_cfdi_status?: string
          rep_cfdi_uuid?: string | null
          rep_error_message?: string | null
          rep_facturapi_env?: string | null
          rep_facturapi_id?: string | null
          rep_folio?: string | null
          rep_lookup_attempts?: number
          rep_number?: string | null
          rep_pdf_url?: string | null
          rep_stamping_attempts?: number
          rep_stamping_started_at?: string | null
          rep_substitution_uuid?: string | null
          rep_xml_pending?: boolean
          rep_xml_url?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "v_invoices_with_balance"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "v_overdue_invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_audit_events: {
        Row: {
          action: string
          actor_id: string | null
          actor_name: string | null
          changed_fields: string[]
          id: number
          legacy_audit_id: string | null
          new_state: Json | null
          occurred_at: string
          old_state: Json | null
          organization_id: string | null
          reason: string | null
          recorded_at: string
          request_id: string
          target_id: string
          target_type: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          actor_name?: string | null
          changed_fields?: string[]
          id?: never
          legacy_audit_id?: string | null
          new_state?: Json | null
          occurred_at?: string
          old_state?: Json | null
          organization_id?: string | null
          reason?: string | null
          recorded_at?: string
          request_id?: string
          target_id: string
          target_type: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_name?: string | null
          changed_fields?: string[]
          id?: never
          legacy_audit_id?: string | null
          new_state?: Json | null
          occurred_at?: string
          old_state?: Json | null
          organization_id?: string | null
          reason?: string | null
          recorded_at?: string
          request_id?: string
          target_id?: string
          target_type?: string
        }
        Relationships: []
      }
      platform_catalog_import_source: {
        Row: {
          singleton: boolean
          source_organization_id: string
        }
        ComputedFields: never
        Insert: {
          singleton?: boolean
          source_organization_id: string
        }
        Update: {
          singleton?: boolean
          source_organization_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "platform_catalog_import_source_source_organization_id_fkey"
            columns: ["source_organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_catalog_imports: {
        Row: {
          created_at: string
          created_by: string
          id: string
          kind: string
          name: string
          reason: string
          resolution: string
          review_fingerprint: string
          source_checksum: string
          source_organization_id: string
          source_record_id: string
          target_catalog_id: string
          target_version_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          id: string
          kind: string
          name: string
          reason: string
          resolution: string
          review_fingerprint: string
          source_checksum: string
          source_organization_id: string
          source_record_id: string
          target_catalog_id: string
          target_version_id?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          kind?: string
          name?: string
          reason?: string
          resolution?: string
          review_fingerprint?: string
          source_checksum?: string
          source_organization_id?: string
          source_record_id?: string
          target_catalog_id?: string
          target_version_id?: string | null
        }
        Relationships: []
      }
      platform_fiscal_actions: {
        Row: {
          actor_id: string
          completed_at: string | null
          document_snapshot: NonNullable<Json>
          expected_revision: number
          expires_at: string
          id: string
          intent: string
          job_id: string
          key_fingerprint: string
          mode: string
          organization_id: string
          previous_state: NonNullable<Json>
          queue_token: string
          reason: string
          reserved_revision: number
          session_id: string
          started_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          completed_at?: string | null
          document_snapshot: NonNullable<Json>
          expected_revision: number
          expires_at?: string
          id: string
          intent: string
          job_id: string
          key_fingerprint: string
          mode: string
          organization_id: string
          previous_state: NonNullable<Json>
          queue_token: string
          reason: string
          reserved_revision: number
          session_id: string
          started_at?: string
          status?: string
        }
        Update: {
          actor_id?: string
          completed_at?: string | null
          document_snapshot?: NonNullable<Json>
          expected_revision?: number
          expires_at?: string
          id?: string
          intent?: string
          job_id?: string
          key_fingerprint?: string
          mode?: string
          organization_id?: string
          previous_state?: NonNullable<Json>
          queue_token?: string
          reason?: string
          reserved_revision?: number
          session_id?: string
          started_at?: string
          status?: string
        }
        Relationships: []
      }
      platform_fiscal_job_events: {
        Row: {
          changed_fields: string[]
          id: number
          job_id: string
          kind: string
          observed_at: string
          organization_id: string
          revision: number
          state: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          changed_fields?: string[]
          id?: never
          job_id: string
          kind: string
          observed_at?: string
          organization_id: string
          revision: number
          state: NonNullable<Json>
        }
        Update: {
          changed_fields?: string[]
          id?: never
          job_id?: string
          kind?: string
          observed_at?: string
          organization_id?: string
          revision?: number
          state?: NonNullable<Json>
        }
        Relationships: []
      }
      platform_fiscal_jobs: {
        Row: {
          config_source: string
          created_at: string
          document_id: string
          id: string
          key_fingerprint: string | null
          mode_at_enqueue: string | null
          observed_at: string
          operation: string
          organization_id: string
          organization_name: string
          removed: boolean
          revision: number
          state: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          config_source?: string
          created_at: string
          document_id: string
          id: string
          key_fingerprint?: string | null
          mode_at_enqueue?: string | null
          observed_at?: string
          operation: string
          organization_id: string
          organization_name: string
          removed?: boolean
          revision?: number
          state: NonNullable<Json>
        }
        Update: {
          config_source?: string
          created_at?: string
          document_id?: string
          id?: string
          key_fingerprint?: string | null
          mode_at_enqueue?: string | null
          observed_at?: string
          operation?: string
          organization_id?: string
          organization_name?: string
          removed?: boolean
          revision?: number
          state?: NonNullable<Json>
        }
        Relationships: []
      }
      platform_integration_checks: {
        Row: {
          actor_id: string | null
          app_version: string | null
          completed_at: string | null
          http_status: number | null
          id: string
          key_fingerprint: string | null
          latency_ms: number | null
          mode: string | null
          organization_id: string
          started_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          app_version?: string | null
          completed_at?: string | null
          http_status?: number | null
          id: string
          key_fingerprint?: string | null
          latency_ms?: number | null
          mode?: string | null
          organization_id: string
          started_at?: string
          status?: string
        }
        Update: {
          actor_id?: string | null
          app_version?: string | null
          completed_at?: string | null
          http_status?: number | null
          id?: string
          key_fingerprint?: string | null
          latency_ms?: number | null
          mode?: string | null
          organization_id?: string
          started_at?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "platform_integration_checks_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_onboarding_requests: {
        Row: {
          admin_email: string
          admin_full_name: string
          admin_user_id: string
          completed_at: string | null
          created_at: string
          created_by: string
          name: string
          organization_id: string
          request_id: string
          slug: string
        }
        ComputedFields: never
        Insert: {
          admin_email: string
          admin_full_name: string
          admin_user_id?: string
          completed_at?: string | null
          created_at?: string
          created_by: string
          name: string
          organization_id: string
          request_id: string
          slug: string
        }
        Update: {
          admin_email?: string
          admin_full_name?: string
          admin_user_id?: string
          completed_at?: string | null
          created_at?: string
          created_by?: string
          name?: string
          organization_id?: string
          request_id?: string
          slug?: string
        }
        Relationships: [
          {
            foreignKeyName: "platform_onboarding_requests_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_operator_guard: {
        Row: {
          id: number
          revision: number
        }
        ComputedFields: never
        Insert: {
          id: number
          revision?: number
        }
        Update: {
          id?: number
          revision?: number
        }
        Relationships: []
      }
      platform_operators: {
        Row: {
          access_profile: string
          auth_user_id: string
          granted_at: string
          granted_by: string | null
          notes: string | null
          permission_revision: number
        }
        ComputedFields: never
        Insert: {
          access_profile?: string
          auth_user_id: string
          granted_at?: string
          granted_by?: string | null
          notes?: string | null
          permission_revision?: number
        }
        Update: {
          access_profile?: string
          auth_user_id?: string
          granted_at?: string
          granted_by?: string | null
          notes?: string | null
          permission_revision?: number
        }
        Relationships: []
      }
      platform_organization_governance: {
        Row: {
          city: string | null
          classification: string
          contact_email: string | null
          contact_name: string | null
          contact_phone: string | null
          organization_id: string
          revision: number
          territory: string | null
          updated_at: string
          updated_by: string
        }
        ComputedFields: never
        Insert: {
          city?: string | null
          classification: string
          contact_email?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          organization_id: string
          revision?: number
          territory?: string | null
          updated_at?: string
          updated_by: string
        }
        Update: {
          city?: string | null
          classification?: string
          contact_email?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          organization_id?: string
          revision?: number
          territory?: string | null
          updated_at?: string
          updated_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "platform_organization_governance_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_support_cases: {
        Row: {
          app_version: string | null
          assignee_id: string | null
          created_at: string
          description: string | null
          folio: string
          id: string
          module: string | null
          organization_id: string
          report_id: string | null
          reporter_id: string | null
          request_id: string | null
          revision: number
          screenshot_path: string | null
          severity: string
          shared_until: string
          status: string
          title: string | null
          updated_at: string
          withdrawn_at: string | null
        }
        ComputedFields: never
        Insert: {
          app_version?: string | null
          assignee_id?: string | null
          created_at?: string
          description?: string | null
          folio: string
          id?: string
          module?: string | null
          organization_id: string
          report_id?: string | null
          reporter_id?: string | null
          request_id?: string | null
          revision?: number
          screenshot_path?: string | null
          severity: string
          shared_until?: string
          status?: string
          title?: string | null
          updated_at?: string
          withdrawn_at?: string | null
        }
        Update: {
          app_version?: string | null
          assignee_id?: string | null
          created_at?: string
          description?: string | null
          folio?: string
          id?: string
          module?: string | null
          organization_id?: string
          report_id?: string | null
          reporter_id?: string | null
          request_id?: string | null
          revision?: number
          screenshot_path?: string | null
          severity?: string
          shared_until?: string
          status?: string
          title?: string | null
          updated_at?: string
          withdrawn_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "platform_support_cases_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "platform_support_cases_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: true
            referencedRelation: "feedback_reports"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_support_events: {
        Row: {
          action: string
          actor_id: string | null
          actor_name: string | null
          assignee_id: string | null
          assignee_name: string | null
          case_id: string
          comment: string | null
          created_at: string
          id: number
          severity: string
          status: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          actor_name?: string | null
          assignee_id?: string | null
          assignee_name?: string | null
          case_id: string
          comment?: string | null
          created_at?: string
          id?: never
          severity: string
          status: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_name?: string | null
          assignee_id?: string | null
          assignee_name?: string | null
          case_id?: string
          comment?: string | null
          created_at?: string
          id?: never
          severity?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "platform_support_events_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "platform_support_cases"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          is_active: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          is_active?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          is_active?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      prospects: {
        Row: {
          closed_at: string | null
          company_name: string
          contact_person: string | null
          created_at: string | null
          created_by: string | null
          customer_id: string | null
          deal_value: number | null
          email: string | null
          final_amount: number | null
          id: string
          lost_reason: string | null
          notes: string | null
          organization_id: string | null
          phone: string | null
          quote_id: string | null
          stage: string
          stage_order: number | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          closed_at?: string | null
          company_name: string
          contact_person?: string | null
          created_at?: string | null
          created_by?: string | null
          customer_id?: string | null
          deal_value?: number | null
          email?: string | null
          final_amount?: number | null
          id?: string
          lost_reason?: string | null
          notes?: string | null
          organization_id?: string | null
          phone?: string | null
          quote_id?: string | null
          stage?: string
          stage_order?: number | null
          updated_at?: string | null
        }
        Update: {
          closed_at?: string | null
          company_name?: string
          contact_person?: string | null
          created_at?: string | null
          created_by?: string | null
          customer_id?: string | null
          deal_value?: number | null
          email?: string | null
          final_amount?: number | null
          id?: string
          lost_reason?: string | null
          notes?: string | null
          organization_id?: string | null
          phone?: string | null
          quote_id?: string | null
          stage?: string
          stage_order?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_prospects_organization_customer"
            columns: ["organization_id", "customer_id"]
            isOneToOne: false
            referencedRelation: "organization_customers"
            referencedColumns: ["organization_id", "customer_id"]
          },
          {
            foreignKeyName: "prospects_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prospects_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prospects_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      quote_assigned_forklifts: {
        Row: {
          created_at: string
          forklift_id: string
          id: string
          line_index: number
          organization_id: string | null
          quote_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          forklift_id: string
          id?: string
          line_index?: number
          organization_id?: string | null
          quote_id: string
        }
        Update: {
          created_at?: string
          forklift_id?: string
          id?: string
          line_index?: number
          organization_id?: string | null
          quote_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "quote_assigned_forklifts_forklift_id_fkey"
            columns: ["forklift_id"]
            isOneToOne: true
            referencedRelation: "forklift_current_location"
            referencedColumns: ["forklift_id"]
          },
          {
            foreignKeyName: "quote_assigned_forklifts_forklift_id_fkey"
            columns: ["forklift_id"]
            isOneToOne: true
            referencedRelation: "forklifts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quote_assigned_forklifts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quote_assigned_forklifts_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      quote_charge_legacy_reversals: {
        Row: {
          actor_id: string
          created_at: string
          evidence: string
          id: string
          organization_id: string
          reason: string
          request_key: string
          review_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          created_at?: string
          evidence: string
          id?: string
          organization_id: string
          reason: string
          request_key: string
          review_id: string
        }
        Update: {
          actor_id?: string
          created_at?: string
          evidence?: string
          id?: string
          organization_id?: string
          reason?: string
          request_key?: string
          review_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "quote_charge_legacy_reversals_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quote_charge_legacy_reversals_review_id_fkey"
            columns: ["review_id"]
            isOneToOne: true
            referencedRelation: "quote_charge_legacy_reviews"
            referencedColumns: ["id"]
          },
        ]
      }
      quote_charge_legacy_reviews: {
        Row: {
          actor_id: string
          classification: string
          created_at: string
          evidence: string
          id: string
          invoice_booking_ids: string[]
          invoice_id: string
          invoice_line_hash: string
          invoice_line_index: number
          invoice_line_snapshot: NonNullable<Json>
          organization_id: string
          quantity: number | null
          quote_id: string
          quote_line_id: string | null
          reason: string
          request_key: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          classification: string
          created_at?: string
          evidence: string
          id?: string
          invoice_booking_ids: string[]
          invoice_id: string
          invoice_line_hash: string
          invoice_line_index: number
          invoice_line_snapshot: NonNullable<Json>
          organization_id: string
          quantity?: number | null
          quote_id: string
          quote_line_id?: string | null
          reason: string
          request_key: string
        }
        Update: {
          actor_id?: string
          classification?: string
          created_at?: string
          evidence?: string
          id?: string
          invoice_booking_ids?: string[]
          invoice_id?: string
          invoice_line_hash?: string
          invoice_line_index?: number
          invoice_line_snapshot?: NonNullable<Json>
          organization_id?: string
          quantity?: number | null
          quote_id?: string
          quote_line_id?: string | null
          reason?: string
          request_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "quote_charge_legacy_reviews_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quote_charge_legacy_reviews_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "v_invoices_with_balance"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quote_charge_legacy_reviews_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "v_overdue_invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quote_charge_legacy_reviews_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quote_charge_legacy_reviews_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      quotes: {
        Row: {
          accepted_at: string | null
          accepted_by_user_id: string | null
          accepted_ip: string | null
          created_at: string
          currency: string
          customer_id: string | null
          customer_name: string | null
          e2e_scope: string | null
          end_date: string | null
          equipment_model_id: string | null
          forklift_id: string | null
          id: string
          is_e2e: boolean
          line_items: NonNullable<Json>
          notes: string | null
          organization_id: string
          quote_number: string
          quote_type: string
          rejected_at: string | null
          rejection_reason: string | null
          rental_meta: Json | null
          search_customer_name: string | null
          search_quote_number: string | null
          start_date: string | null
          status: string
          subtotal: number
          tax_amount: number
          tax_rate: number
          tipo_cambio: number
          total: number
          updated_at: string
          valid_until: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          accepted_by_user_id?: string | null
          accepted_ip?: string | null
          created_at?: string
          currency?: string
          customer_id?: string | null
          customer_name?: string | null
          e2e_scope?: string | null
          end_date?: string | null
          equipment_model_id?: string | null
          forklift_id?: string | null
          id?: string
          is_e2e?: boolean
          line_items?: NonNullable<Json>
          notes?: string | null
          organization_id: string
          quote_number: string
          quote_type?: string
          rejected_at?: string | null
          rejection_reason?: string | null
          rental_meta?: Json | null
          search_customer_name?: never
          search_quote_number?: never
          start_date?: string | null
          status?: string
          subtotal?: number
          tax_amount?: number
          tax_rate?: number
          tipo_cambio?: number
          total?: number
          updated_at?: string
          valid_until?: string | null
          version?: number
        }
        Update: {
          accepted_at?: string | null
          accepted_by_user_id?: string | null
          accepted_ip?: string | null
          created_at?: string
          currency?: string
          customer_id?: string | null
          customer_name?: string | null
          e2e_scope?: string | null
          end_date?: string | null
          equipment_model_id?: string | null
          forklift_id?: string | null
          id?: string
          is_e2e?: boolean
          line_items?: NonNullable<Json>
          notes?: string | null
          organization_id?: string
          quote_number?: string
          quote_type?: string
          rejected_at?: string | null
          rejection_reason?: string | null
          rental_meta?: Json | null
          search_customer_name?: never
          search_quote_number?: never
          start_date?: string | null
          status?: string
          subtotal?: number
          tax_amount?: number
          tax_rate?: number
          tipo_cambio?: number
          total?: number
          updated_at?: string
          valid_until?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "fk_quotes_organization_customer"
            columns: ["organization_id", "customer_id"]
            isOneToOne: false
            referencedRelation: "organization_customers"
            referencedColumns: ["organization_id", "customer_id"]
          },
          {
            foreignKeyName: "quotes_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_equipment_model_id_fkey"
            columns: ["equipment_model_id"]
            isOneToOne: false
            referencedRelation: "equipment_models"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_forklift_id_fkey"
            columns: ["forklift_id"]
            isOneToOne: false
            referencedRelation: "forklift_current_location"
            referencedColumns: ["forklift_id"]
          },
          {
            foreignKeyName: "quotes_forklift_id_fkey"
            columns: ["forklift_id"]
            isOneToOne: false
            referencedRelation: "forklifts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      rate_limits: {
        Row: {
          bucket: string
          created_at: string
          id: number
          identifier: string
          organization_id: string | null
        }
        ComputedFields: never
        Insert: {
          bucket: string
          created_at?: string
          id?: number
          identifier: string
          organization_id?: string | null
        }
        Update: {
          bucket?: string
          created_at?: string
          id?: number
          identifier?: string
          organization_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rate_limits_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      return_inspection_usage_bases: {
        Row: {
          basis: NonNullable<Json>
          captured_at: string
          inspection_id: string
          organization_id: string
        }
        ComputedFields: never
        Insert: {
          basis: NonNullable<Json>
          captured_at?: string
          inspection_id: string
          organization_id: string
        }
        Update: {
          basis?: NonNullable<Json>
          captured_at?: string
          inspection_id?: string
          organization_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "return_inspection_usage_bases_inspection_id_fkey"
            columns: ["inspection_id"]
            isOneToOne: true
            referencedRelation: "return_inspections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "return_inspection_usage_bases_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      return_inspections: {
        Row: {
          booking_id: string
          condition: string
          created_at: string
          damage_cost: number | null
          damage_notes: string | null
          extra_hours: number | null
          forklift_id: string
          fuel_level: string | null
          hours_used: number | null
          id: string
          inspected_at: string
          inspected_by: string | null
          inspection_number: string
          late_days: number | null
          organization_id: string
          suggested_extra_hour_charge: number | null
          suggested_late_charge: number | null
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          condition?: string
          created_at?: string
          damage_cost?: number | null
          damage_notes?: string | null
          extra_hours?: number | null
          forklift_id: string
          fuel_level?: string | null
          hours_used?: number | null
          id?: string
          inspected_at?: string
          inspected_by?: string | null
          inspection_number: string
          late_days?: number | null
          organization_id: string
          suggested_extra_hour_charge?: number | null
          suggested_late_charge?: number | null
        }
        Update: {
          booking_id?: string
          condition?: string
          created_at?: string
          damage_cost?: number | null
          damage_notes?: string | null
          extra_hours?: number | null
          forklift_id?: string
          fuel_level?: string | null
          hours_used?: number | null
          id?: string
          inspected_at?: string
          inspected_by?: string | null
          inspection_number?: string
          late_days?: number | null
          organization_id?: string
          suggested_extra_hour_charge?: number | null
          suggested_late_charge?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "return_inspections_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "return_inspections_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "v_booking_occupancy"
            referencedColumns: ["booking_id"]
          },
          {
            foreignKeyName: "return_inspections_forklift_id_fkey"
            columns: ["forklift_id"]
            isOneToOne: false
            referencedRelation: "forklift_current_location"
            referencedColumns: ["forklift_id"]
          },
          {
            foreignKeyName: "return_inspections_forklift_id_fkey"
            columns: ["forklift_id"]
            isOneToOne: false
            referencedRelation: "forklifts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "return_inspections_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      role_permission_audit_events: {
        Row: {
          action: string
          actor_kind: string
          actor_user_id: string | null
          changed_fields: string[]
          database_session_user: string
          id: string
          new_data: Json | null
          old_data: Json | null
          record_id: string
          recorded_at: string
          transaction_id: number
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_kind: string
          actor_user_id?: string | null
          changed_fields: string[]
          database_session_user: string
          id?: string
          new_data?: Json | null
          old_data?: Json | null
          record_id: string
          recorded_at?: string
          transaction_id?: number
        }
        Update: {
          action?: string
          actor_kind?: string
          actor_user_id?: string | null
          changed_fields?: string[]
          database_session_user?: string
          id?: string
          new_data?: Json | null
          old_data?: Json | null
          record_id?: string
          recorded_at?: string
          transaction_id?: number
        }
        Relationships: []
      }
      role_permissions: {
        Row: {
          access_level: string
          created_at: string
          id: string
          module: string
          role: Database["public"]["Enums"]["app_role"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_level?: string
          created_at?: string
          id?: string
          module: string
          role: Database["public"]["Enums"]["app_role"]
          updated_at?: string
        }
        Update: {
          access_level?: string
          created_at?: string
          id?: string
          module?: string
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
        }
        Relationships: []
      }
      status_logs: {
        Row: {
          changed_at: string
          changed_by: string | null
          forklift_id: string
          from_status: string | null
          id: string
          note: string | null
          organization_id: string | null
          to_status: string
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          changed_by?: string | null
          forklift_id: string
          from_status?: string | null
          id?: string
          note?: string | null
          organization_id?: string | null
          to_status: string
        }
        Update: {
          changed_at?: string
          changed_by?: string | null
          forklift_id?: string
          from_status?: string | null
          id?: string
          note?: string | null
          organization_id?: string | null
          to_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "status_logs_forklift_id_fkey"
            columns: ["forklift_id"]
            isOneToOne: false
            referencedRelation: "forklift_current_location"
            referencedColumns: ["forklift_id"]
          },
          {
            foreignKeyName: "status_logs_forklift_id_fkey"
            columns: ["forklift_id"]
            isOneToOne: false
            referencedRelation: "forklifts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "status_logs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      storage_migration_manual_resolutions: {
        Row: {
          bucket_id: string
          created_at: string
          evidence: string | null
          id: string
          justification: string
          organization_id: string
          resolved_by: string
          revalidated_at: string
          source_path: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bucket_id: string
          created_at?: string
          evidence?: string | null
          id?: string
          justification: string
          organization_id: string
          resolved_by: string
          revalidated_at?: string
          source_path: string
          status?: string
          updated_at?: string
        }
        Update: {
          bucket_id?: string
          created_at?: string
          evidence?: string | null
          id?: string
          justification?: string
          organization_id?: string
          resolved_by?: string
          revalidated_at?: string
          source_path?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "storage_migration_manual_resolutions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      storage_object_migrations: {
        Row: {
          attempt_count: number
          bucket_id: string
          copied_at: string | null
          created_at: string
          destination_path: string
          discovery_kind: string
          id: string
          last_error_code: string | null
          organization_id: string
          references_updated_at: string | null
          source_deleted_at: string | null
          source_path: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempt_count?: number
          bucket_id: string
          copied_at?: string | null
          created_at?: string
          destination_path: string
          discovery_kind?: string
          id?: string
          last_error_code?: string | null
          organization_id: string
          references_updated_at?: string | null
          source_deleted_at?: string | null
          source_path: string
          status?: string
          updated_at?: string
        }
        Update: {
          attempt_count?: number
          bucket_id?: string
          copied_at?: string | null
          created_at?: string
          destination_path?: string
          discovery_kind?: string
          id?: string
          last_error_code?: string | null
          organization_id?: string
          references_updated_at?: string | null
          source_deleted_at?: string | null
          source_path?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "storage_object_migrations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      storage_reference_migrations: {
        Row: {
          id: string
          last_error_code: string | null
          migration_id: string
          public_url_origin: string | null
          reference_column: string
          reference_id: string
          reference_table: string
          source_value_sha256: string
          status: string
          updated_at: string
          value_format: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          last_error_code?: string | null
          migration_id: string
          public_url_origin?: string | null
          reference_column: string
          reference_id: string
          reference_table: string
          source_value_sha256: string
          status?: string
          updated_at?: string
          value_format: string
        }
        Update: {
          id?: string
          last_error_code?: string | null
          migration_id?: string
          public_url_origin?: string | null
          reference_column?: string
          reference_id?: string
          reference_table?: string
          source_value_sha256?: string
          status?: string
          updated_at?: string
          value_format?: string
        }
        Relationships: [
          {
            foreignKeyName: "storage_reference_migrations_migration_id_fkey"
            columns: ["migration_id"]
            isOneToOne: false
            referencedRelation: "storage_object_migrations"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_bank_accounts: {
        Row: {
          account_holder: string
          account_number: string | null
          bank_name: string
          clabe: string | null
          created_at: string
          currency: string
          id: string
          is_primary: boolean
          notes: string | null
          organization_id: string | null
          supplier_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_holder: string
          account_number?: string | null
          bank_name: string
          clabe?: string | null
          created_at?: string
          currency?: string
          id?: string
          is_primary?: boolean
          notes?: string | null
          organization_id?: string | null
          supplier_id: string
          updated_at?: string
        }
        Update: {
          account_holder?: string
          account_number?: string | null
          bank_name?: string
          clabe?: string | null
          created_at?: string
          currency?: string
          id?: string
          is_primary?: boolean
          notes?: string | null
          organization_id?: string | null
          supplier_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplier_bank_accounts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_bank_accounts_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_bill_approvals: {
        Row: {
          action: string
          actor_id: string | null
          bill_id: string
          created_at: string
          id: string
          notes: string | null
          organization_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          bill_id: string
          created_at?: string
          id?: string
          notes?: string | null
          organization_id?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          bill_id?: string
          created_at?: string
          id?: string
          notes?: string | null
          organization_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "supplier_bill_approvals_bill_id_fkey"
            columns: ["bill_id"]
            isOneToOne: false
            referencedRelation: "supplier_bills"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_bill_approvals_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_bills: {
        Row: {
          approval_notes: string | null
          approval_status: Database["public"]["Enums"]["supplier_bill_approval_status"]
          approved_at: string | null
          approved_by: string | null
          balance: number
          bill_number: string
          category: Database["public"]["Enums"]["expense_category"] | null
          cfdi_use: string | null
          cfdi_uuid: string | null
          cfdi_xml_url: string | null
          coverage_end: string | null
          coverage_start: string | null
          created_at: string
          created_by: string | null
          currency: string
          description: string | null
          discount: number
          due_date: string | null
          exchange_rate: number
          folio: string | null
          id: string
          issue_date: string
          legacy_expense_id: string | null
          notes: string | null
          organization_id: string
          payment_form_sat: string | null
          payment_in_progress_at: string | null
          payment_method_sat: string | null
          pdf_url: string | null
          receptor_rfc: string | null
          rejected_at: string | null
          rejected_by: string | null
          retention_isr: number
          retention_iva: number
          serie: string | null
          status: Database["public"]["Enums"]["supplier_bill_status"]
          subtotal: number
          supplier_id: string | null
          tax_amount: number
          tipo_comprobante: string | null
          total: number
          updated_at: string
          xml_url: string | null
        }
        ComputedFields: never
        Insert: {
          approval_notes?: string | null
          approval_status?: Database["public"]["Enums"]["supplier_bill_approval_status"]
          approved_at?: string | null
          approved_by?: string | null
          balance?: number
          bill_number: string
          category?: Database["public"]["Enums"]["expense_category"] | null
          cfdi_use?: string | null
          cfdi_uuid?: string | null
          cfdi_xml_url?: string | null
          coverage_end?: string | null
          coverage_start?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          description?: string | null
          discount?: number
          due_date?: string | null
          exchange_rate?: number
          folio?: string | null
          id?: string
          issue_date?: string
          legacy_expense_id?: string | null
          notes?: string | null
          organization_id: string
          payment_form_sat?: string | null
          payment_in_progress_at?: string | null
          payment_method_sat?: string | null
          pdf_url?: string | null
          receptor_rfc?: string | null
          rejected_at?: string | null
          rejected_by?: string | null
          retention_isr?: number
          retention_iva?: number
          serie?: string | null
          status?: Database["public"]["Enums"]["supplier_bill_status"]
          subtotal?: number
          supplier_id?: string | null
          tax_amount?: number
          tipo_comprobante?: string | null
          total: number
          updated_at?: string
          xml_url?: string | null
        }
        Update: {
          approval_notes?: string | null
          approval_status?: Database["public"]["Enums"]["supplier_bill_approval_status"]
          approved_at?: string | null
          approved_by?: string | null
          balance?: number
          bill_number?: string
          category?: Database["public"]["Enums"]["expense_category"] | null
          cfdi_use?: string | null
          cfdi_uuid?: string | null
          cfdi_xml_url?: string | null
          coverage_end?: string | null
          coverage_start?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          description?: string | null
          discount?: number
          due_date?: string | null
          exchange_rate?: number
          folio?: string | null
          id?: string
          issue_date?: string
          legacy_expense_id?: string | null
          notes?: string | null
          organization_id?: string
          payment_form_sat?: string | null
          payment_in_progress_at?: string | null
          payment_method_sat?: string | null
          pdf_url?: string | null
          receptor_rfc?: string | null
          rejected_at?: string | null
          rejected_by?: string | null
          retention_isr?: number
          retention_iva?: number
          serie?: string | null
          status?: Database["public"]["Enums"]["supplier_bill_status"]
          subtotal?: number
          supplier_id?: string | null
          tax_amount?: number
          tipo_comprobante?: string | null
          total?: number
          updated_at?: string
          xml_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "supplier_bills_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_bills_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_contacts: {
        Row: {
          created_at: string
          email: string | null
          id: string
          is_primary: boolean
          name: string
          notes: string | null
          organization_id: string | null
          phone: string | null
          role: string | null
          supplier_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          id?: string
          is_primary?: boolean
          name: string
          notes?: string | null
          organization_id?: string | null
          phone?: string | null
          role?: string | null
          supplier_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          is_primary?: boolean
          name?: string
          notes?: string | null
          organization_id?: string | null
          phone?: string | null
          role?: string | null
          supplier_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplier_contacts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_contacts_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_payment_batch_items: {
        Row: {
          account_holder: string | null
          account_number: string | null
          amount: number
          bank_name: string | null
          batch_id: string
          bill_id: string | null
          bill_number: string
          clabe: string | null
          concept: string | null
          created_at: string
          currency: string
          due_date: string | null
          id: string
          organization_id: string | null
          reference: string
          supplier_id: string | null
          supplier_name: string
          supplier_rfc: string | null
        }
        ComputedFields: never
        Insert: {
          account_holder?: string | null
          account_number?: string | null
          amount: number
          bank_name?: string | null
          batch_id: string
          bill_id?: string | null
          bill_number: string
          clabe?: string | null
          concept?: string | null
          created_at?: string
          currency?: string
          due_date?: string | null
          id?: string
          organization_id?: string | null
          reference: string
          supplier_id?: string | null
          supplier_name: string
          supplier_rfc?: string | null
        }
        Update: {
          account_holder?: string | null
          account_number?: string | null
          amount?: number
          bank_name?: string | null
          batch_id?: string
          bill_id?: string | null
          bill_number?: string
          clabe?: string | null
          concept?: string | null
          created_at?: string
          currency?: string
          due_date?: string | null
          id?: string
          organization_id?: string | null
          reference?: string
          supplier_id?: string | null
          supplier_name?: string
          supplier_rfc?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "supplier_payment_batch_items_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "supplier_payment_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_payment_batch_items_bill_id_fkey"
            columns: ["bill_id"]
            isOneToOne: false
            referencedRelation: "supplier_bills"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_payment_batch_items_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_payment_batch_items_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_payment_batches: {
        Row: {
          bill_count: number
          cancelled_at: string | null
          cancelled_by: string | null
          created_at: string
          currency: string
          exported_at: string
          exported_by: string | null
          id: string
          notes: string | null
          organization_id: string | null
          total_amount: number
        }
        ComputedFields: never
        Insert: {
          bill_count?: number
          cancelled_at?: string | null
          cancelled_by?: string | null
          created_at?: string
          currency?: string
          exported_at?: string
          exported_by?: string | null
          id?: string
          notes?: string | null
          organization_id?: string | null
          total_amount?: number
        }
        Update: {
          bill_count?: number
          cancelled_at?: string | null
          cancelled_by?: string | null
          created_at?: string
          currency?: string
          exported_at?: string
          exported_by?: string | null
          id?: string
          notes?: string | null
          organization_id?: string | null
          total_amount?: number
        }
        Relationships: [
          {
            foreignKeyName: "supplier_payment_batches_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_payments: {
        Row: {
          amount: number
          bank_account: string | null
          batch_id: string | null
          bill_id: string
          created_at: string
          created_by: string | null
          id: string
          notes: string | null
          organization_id: string | null
          payment_date: string
          payment_method: string | null
          receipt_url: string | null
          reference: string | null
          rep_cfdi_uuid: string | null
          rep_notes: string | null
          rep_pdf_url: string | null
          rep_received_at: string | null
          rep_required: boolean
          rep_status: string
          rep_uploaded_by: string | null
          rep_xml_url: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          bank_account?: string | null
          batch_id?: string | null
          bill_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          organization_id?: string | null
          payment_date?: string
          payment_method?: string | null
          receipt_url?: string | null
          reference?: string | null
          rep_cfdi_uuid?: string | null
          rep_notes?: string | null
          rep_pdf_url?: string | null
          rep_received_at?: string | null
          rep_required?: boolean
          rep_status?: string
          rep_uploaded_by?: string | null
          rep_xml_url?: string | null
        }
        Update: {
          amount?: number
          bank_account?: string | null
          batch_id?: string | null
          bill_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          organization_id?: string | null
          payment_date?: string
          payment_method?: string | null
          receipt_url?: string | null
          reference?: string | null
          rep_cfdi_uuid?: string | null
          rep_notes?: string | null
          rep_pdf_url?: string | null
          rep_received_at?: string | null
          rep_required?: boolean
          rep_status?: string
          rep_uploaded_by?: string | null
          rep_xml_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "supplier_payments_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "supplier_payment_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_payments_bill_id_fkey"
            columns: ["bill_id"]
            isOneToOne: false
            referencedRelation: "supplier_bills"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_payments_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      suppliers: {
        Row: {
          address: string | null
          category: string | null
          contact_person: string | null
          created_at: string
          default_payment_terms_days: number | null
          deleted_at: string | null
          deleted_by: string | null
          email: string | null
          id: string
          name: string
          notes: string | null
          organization_id: string | null
          phone: string | null
          regimen_fiscal: string | null
          rfc: string | null
          updated_at: string
          website: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          category?: string | null
          contact_person?: string | null
          created_at?: string
          default_payment_terms_days?: number | null
          deleted_at?: string | null
          deleted_by?: string | null
          email?: string | null
          id?: string
          name: string
          notes?: string | null
          organization_id?: string | null
          phone?: string | null
          regimen_fiscal?: string | null
          rfc?: string | null
          updated_at?: string
          website?: string | null
        }
        Update: {
          address?: string | null
          category?: string | null
          contact_person?: string | null
          created_at?: string
          default_payment_terms_days?: number | null
          deleted_at?: string | null
          deleted_by?: string | null
          email?: string | null
          id?: string
          name?: string
          notes?: string | null
          organization_id?: string | null
          phone?: string | null
          regimen_fiscal?: string | null
          rfc?: string | null
          updated_at?: string
          website?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "suppliers_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      user_manual: {
        Row: {
          content: NonNullable<Json>
          generated_at: string | null
          id: string
          organization_id: string | null
          updated_at: string | null
          version: string
        }
        ComputedFields: never
        Insert: {
          content?: NonNullable<Json>
          generated_at?: string | null
          id?: string
          organization_id?: string | null
          updated_at?: string | null
          version?: string
        }
        Update: {
          content?: NonNullable<Json>
          generated_at?: string | null
          id?: string
          organization_id?: string | null
          updated_at?: string | null
          version?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_manual_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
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
      webhook_events: {
        Row: {
          error_message: string | null
          event_id: string
          event_type: string
          id: string
          organization_id: string | null
          payload: NonNullable<Json>
          processed_at: string | null
          provider: string
          received_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          error_message?: string | null
          event_id: string
          event_type: string
          id?: string
          organization_id?: string | null
          payload?: NonNullable<Json>
          processed_at?: string | null
          provider: string
          received_at?: string
          status?: string
        }
        Update: {
          error_message?: string | null
          event_id?: string
          event_type?: string
          id?: string
          organization_id?: string | null
          payload?: NonNullable<Json>
          processed_at?: string | null
          provider?: string
          received_at?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "webhook_events_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      forklift_current_location: {
        Row: {
          forklift_id: string | null
          has_active_policy: boolean | null
          location: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      public_branding: {
        Row: {
          logo_url: string | null
          razon_social: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_booking_occupancy: {
        Row: {
          booking_id: string | null
          forklift_id: string | null
          is_e2e: boolean | null
          occ_end: string | null
          occ_start: string | null
          status: string | null
        }
        ComputedFields: never
        Insert: {
          booking_id?: string | null
          forklift_id?: string | null
          is_e2e?: boolean | null
          occ_end?: never
          occ_start?: never
          status?: string | null
        }
        Update: {
          booking_id?: string | null
          forklift_id?: string | null
          is_e2e?: boolean | null
          occ_end?: never
          occ_start?: never
          status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bookings_forklift_id_fkey"
            columns: ["forklift_id"]
            isOneToOne: false
            referencedRelation: "forklift_current_location"
            referencedColumns: ["forklift_id"]
          },
          {
            foreignKeyName: "bookings_forklift_id_fkey"
            columns: ["forklift_id"]
            isOneToOne: false
            referencedRelation: "forklifts"
            referencedColumns: ["id"]
          },
        ]
      }
      v_invoice_forklift_revenue: {
        Row: {
          forklift_id: string | null
          invoice_id: string | null
          is_e2e: boolean | null
          net_mxn_share: number | null
          paid_at: string | null
          status: string | null
          total_mxn_share: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_invoices_with_balance: {
        Row: {
          acuse_pdf_url: string | null
          acuse_xml_url: string | null
          balance: number | null
          balance_mxn: number | null
          billing_period_end: string | null
          billing_period_start: string | null
          booking_id: string | null
          cancellation_motive: string | null
          cancellation_reason: string | null
          cancellation_status: string | null
          cancelled_at: string | null
          cfdi_error_message: string | null
          cfdi_pdf_url: string | null
          cfdi_status: string | null
          cfdi_uuid: string | null
          cfdi_xml: string | null
          cfdi_xml_url: string | null
          created_at: string | null
          credited_amount: number | null
          customer_id: string | null
          customer_name: string | null
          due_date: string | null
          e2e_scope: string | null
          facturapi_env: string | null
          facturapi_invoice_id: string | null
          folio: string | null
          forma_pago: string | null
          fx_missing: boolean | null
          global_months: string | null
          global_periodicity: string | null
          global_year: number | null
          id: string | null
          invoice_number: string | null
          is_e2e: boolean | null
          issued_at: string | null
          line_items: Json | null
          metodo_pago: string | null
          moneda: string | null
          notes: string | null
          paid_amount: number | null
          paid_at: string | null
          payments_fx_missing: number | null
          quote_id: string | null
          receptor_domicilio_fiscal_cp: string | null
          receptor_razon_social: string | null
          receptor_regimen_fiscal: string | null
          receptor_rfc: string | null
          serie: string | null
          status: string | null
          substitution_uuid: string | null
          subtotal: number | null
          tax_amount: number | null
          tax_rate: number | null
          tipo_cambio: number | null
          total: number | null
          total_mxn: number | null
          updated_at: string | null
          uso_cfdi: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "invoices_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "v_booking_occupancy"
            referencedColumns: ["booking_id"]
          },
          {
            foreignKeyName: "invoices_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      v_overdue_deliveries: {
        Row: {
          address: string | null
          booking_id: string | null
          delivery_number: string | null
          driver_name: string | null
          forklift_id: string | null
          id: string | null
          organization_id: string | null
          scheduled_date: string | null
          scheduled_time: string | null
          status: string | null
          type: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          booking_id?: string | null
          delivery_number?: string | null
          driver_name?: string | null
          forklift_id?: string | null
          id?: string | null
          organization_id?: string | null
          scheduled_date?: string | null
          scheduled_time?: string | null
          status?: string | null
          type?: string | null
        }
        Update: {
          address?: string | null
          booking_id?: string | null
          delivery_number?: string | null
          driver_name?: string | null
          forklift_id?: string | null
          id?: string | null
          organization_id?: string | null
          scheduled_date?: string | null
          scheduled_time?: string | null
          status?: string | null
          type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "deliveries_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deliveries_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "v_booking_occupancy"
            referencedColumns: ["booking_id"]
          },
          {
            foreignKeyName: "deliveries_forklift_id_fkey"
            columns: ["forklift_id"]
            isOneToOne: false
            referencedRelation: "forklift_current_location"
            referencedColumns: ["forklift_id"]
          },
          {
            foreignKeyName: "deliveries_forklift_id_fkey"
            columns: ["forklift_id"]
            isOneToOne: false
            referencedRelation: "forklifts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deliveries_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      v_overdue_invoices: {
        Row: {
          balance: number | null
          balance_mxn: number | null
          bucket: string | null
          customer_id: string | null
          customer_name: string | null
          days_overdue: number | null
          due_date: string | null
          fx_missing: boolean | null
          id: string | null
          invoice_number: string | null
          total: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "invoices_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      accept_quote_from_portal: {
        Args: { p_ip?: string; p_quote_id: string }
        Returns: {
          accepted_at: string | null
          accepted_by_user_id: string | null
          accepted_ip: string | null
          created_at: string
          currency: string
          customer_id: string | null
          customer_name: string | null
          e2e_scope: string | null
          end_date: string | null
          equipment_model_id: string | null
          forklift_id: string | null
          id: string
          is_e2e: boolean
          line_items: NonNullable<Json>
          notes: string | null
          organization_id: string
          quote_number: string
          quote_type: string
          rejected_at: string | null
          rejection_reason: string | null
          rental_meta: Json | null
          search_customer_name: string | null
          search_quote_number: string | null
          start_date: string | null
          status: string
          subtotal: number
          tax_amount: number
          tax_rate: number
          tipo_cambio: number
          total: number
          updated_at: string
          valid_until: string | null
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "quotes"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      activate_equipment_model_catalog: {
        Args: {
          p_catalog_model_id: string
          p_daily_rate?: number
          p_local_alias?: string
          p_monthly_rate?: number
          p_weekly_rate?: number
        }
        Returns: string
      }
      activate_parts_catalog: {
        Args: {
          p_catalog_part_id: string
          p_location?: string
          p_min_stock_level?: number
          p_stock_quantity?: number
          p_unit_cost?: number
        }
        Returns: string
      }
      add_maintenance_part_quantity: {
        Args: {
          p_maintenance_log_id: string
          p_part_id: string
          p_quantity: number
        }
        Returns: Json
      }
      adjust_part_stock: {
        Args: {
          p_expected_stock_quantity: number
          p_new_stock_quantity: number
          p_part_id: string
          p_reason: string
        }
        Returns: {
          catalog_part_id: string | null
          category: string
          created_at: string
          id: string
          is_active: boolean
          location: string | null
          min_stock_level: number
          name: string
          organization_id: string | null
          sku: string | null
          stock_quantity: number
          unit_cost: number
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "parts_inventory"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_correction_guard: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      apply_extension_billing_release: {
        Args: {
          p_actor: string
          p_expected_invoice_id: string
          p_extension_id: string
          p_reason: string
          p_source: string
        }
        Returns: Json
      }
      approve_payment_intent: {
        Args: {
          p_intent_id: string
          p_payment_form_sat?: string
          p_review_notes?: string
        }
        Returns: string
      }
      approve_supplier_bill: {
        Args: { p_bill_id: string; p_notes?: string }
        Returns: undefined
      }
      assert_and_toggle_user_status: {
        Args: {
          _expected_updated_at?: string
          _is_active: boolean
          _organization_id: string
          _target_user_id: string
        }
        Returns: Json
      }
      assert_invoice_cancellable: {
        Args: { p_invoice_id: string }
        Returns: string
      }
      assert_not_last_active_admin: {
        Args: { _organization_id?: string; _target_user_id: string }
        Returns: undefined
      }
      assert_not_last_admin: {
        Args: { _target_user_id: string }
        Returns: undefined
      }
      assert_own_support_report: {
        Args: { p_report: string }
        Returns: {
          admin_notes: string | null
          context_json: NonNullable<Json>
          created_at: string
          description: string
          folio: string
          id: string
          module: string
          organization_id: string
          points_awarded: number
          reporter_id: string
          reporter_name: string | null
          reporter_type: string
          resolved_at: string | null
          screenshot_url: string | null
          severity: string | null
          status: string
          title: string
          type: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "feedback_reports"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      assert_platform_capability: {
        Args: { p_actor: string; p_capability: string }
        Returns: undefined
      }
      assert_platform_operator: {
        Args: { p_actor: string }
        Returns: undefined
      }
      assign_forklift_to_sale_quote: {
        Args: {
          p_forklift_ids: string[]
          p_line_indices: number[]
          p_quote_id: string
        }
        Returns: undefined
      }
      assign_stamped_credit_note_number: {
        Args: { p_credit_note_id: string; p_folio: string }
        Returns: string
      }
      assign_stamped_invoice_number: {
        Args: { p_folio: string; p_invoice_id: string; p_serie: string }
        Returns: string
      }
      assign_stamped_rep_number:
        | { Args: { p_folio: string; p_payment_id: string }; Returns: string }
        | {
            Args: {
              p_folio: string
              p_organization_id: string
              p_payment_id: string
            }
            Returns: string
          }
      audit_fleet_status_consistency: {
        Args: Record<PropertyKey, never>
        Returns: {
          forklift_id: string
          forklift_name: string
          motivo: string
          status_actual: string
          status_esperado: string
        }[]
      }
      bank_amount_in_account_currency: {
        Args: {
          p_account_currency: string
          p_amount: number
          p_pay_currency: string
          p_rate: number
        }
        Returns: number
      }
      begin_bank_statement_upload: {
        Args: {
          p_bank_account_id: string
          p_expected_count: number
          p_file_name: string
          p_period_end: string
          p_period_start: string
          p_upload_id: string
        }
        Returns: {
          result: Json
          staged_count: number
          upload_id: string
          upload_state: string
        }[]
      }
      booking_is_returned: { Args: { p_booking_id: string }; Returns: boolean }
      cancel_booking: {
        Args: { p_booking_id: string; p_reason?: string }
        Returns: undefined
      }
      cancel_supplier_payment_batch: {
        Args: { p_batch_id: string }
        Returns: undefined
      }
      change_feedback_status: {
        Args: { _comment?: string; _new_status: string; _report_id: string }
        Returns: {
          admin_notes: string | null
          context_json: NonNullable<Json>
          created_at: string
          description: string
          folio: string
          id: string
          module: string
          organization_id: string
          points_awarded: number
          reporter_id: string
          reporter_name: string | null
          reporter_type: string
          resolved_at: string | null
          screenshot_url: string | null
          severity: string | null
          status: string
          title: string
          type: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "feedback_reports"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      change_forklift_status: {
        Args: { p_forklift_id: string; p_new_status: string; p_reason?: string }
        Returns: undefined
      }
      check_and_record_rate_limit: {
        Args: {
          _bucket: string
          _identifier: string
          _max_requests: number
          _window_seconds: number
        }
        Returns: boolean
      }
      claim_credit_note_for_stamping: {
        Args: { p_credit_note_id: string }
        Returns: Json
      }
      claim_maintenance_policy_month: {
        Args: { p_month: string; p_policy_id: string }
        Returns: boolean
      }
      claim_payment_rep_stamping: {
        Args: { p_payment_id: string; p_stale_minutes?: number }
        Returns: string
      }
      cleanup_bank_statement_uploads: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      complete_delivery: {
        Args: {
          p_completed_no_evidence_reason?: string
          p_delivery_id: string
          p_hours_reading?: number
          p_signature_base64?: string
        }
        Returns: {
          address: string | null
          booking_id: string | null
          charged_to_customer: boolean | null
          completed_at: string | null
          completed_no_evidence_reason: string | null
          created_at: string
          delivery_number: string
          driver_name: string | null
          driver_phone: string | null
          forklift_id: string
          hours_reading: number | null
          id: string
          notes: string | null
          organization_id: string
          scheduled_date: string
          scheduled_time: string | null
          signature_base64: string | null
          status: string
          transport_cost: number | null
          type: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "deliveries"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      complete_return_inspection: {
        Args: {
          p_booking_id: string
          p_condition?: string
          p_damage_cost?: number
          p_damage_notes?: string
          p_forklift_id: string
          p_fuel_level?: string
          p_hours_used?: number
          p_inspected_at?: string
          p_inspected_by?: string
        }
        Returns: string
      }
      confirm_bank_match: {
        Args: {
          p_line_id: string
          p_payment_id?: string
          p_supplier_payment_id?: string
        }
        Returns: undefined
      }
      confirm_bank_matches: {
        Args: { p_line_ids: string[] }
        Returns: {
          confirmed: number
          failed: number
          failed_ids: string[]
        }[]
      }
      convert_quote_to_bookings: {
        Args: { p_assignments: Json; p_quote_id: string; p_recurring?: boolean }
        Returns: {
          booking_id: string
          forklift_id: string
        }[]
      }
      convert_quote_to_bookings_scoped: {
        Args: { p_assignments: Json; p_quote_id: string; p_recurring?: boolean }
        Returns: {
          booking_id: string
          forklift_id: string
        }[]
      }
      convert_quote_with_customer_scoped: {
        Args: {
          p_assignments: Json
          p_quote_id: string
          p_recurring: boolean
          p_replacement_customer_id?: string
        }
        Returns: {
          booking_id: string
          customer_id: string
          end_date: string
          forklift_id: string
          start_date: string
        }[]
      }
      correct_delivery_completed_at: {
        Args: {
          p_completed_at: string
          p_delivery_id: string
          p_reason: string
        }
        Returns: string
      }
      correct_return_inspection: {
        Args: {
          p_condition?: string
          p_damage_cost?: number
          p_damage_notes?: string
          p_fuel_level?: string
          p_hours_used?: number
          p_inspection_id: string
          p_reason: string
        }
        Returns: string
      }
      count_releasable_payment_locks: {
        Args: { p_older_than_hours?: number }
        Returns: number
      }
      create_booking: {
        Args: {
          p_customer_contact?: string
          p_customer_id?: string
          p_customer_name?: string
          p_end_date?: string
          p_forklift_id: string
          p_quote_id?: string
          p_recurring_billing?: boolean
          p_start_date?: string
        }
        Returns: string
      }
      create_customer_with_prospect_link: {
        Args: { p_customer: Json; p_prospect_id?: string }
        Returns: {
          address: string | null
          billing_address: string | null
          company: string | null
          contact_person: string | null
          created_at: string
          created_by_organization_id: string | null
          deleted_at: string | null
          deleted_by: string | null
          domicilio_fiscal_cp: string | null
          e2e_scope: string | null
          email: string | null
          id: string
          is_e2e: boolean
          name: string
          notes: string | null
          phone: string | null
          razon_social: string | null
          regimen_fiscal: string | null
          representante_legal: string | null
          rfc: string | null
          sat_validated_at: string | null
          sat_validation_errors: NonNullable<Json>
          sat_validation_status: string
          tax_id: string | null
          tax_rate: number
          updated_at: string
          user_id: string | null
          uso_cfdi: string | null
          version: number
          website: string | null
        }
        SetofOptions: {
          from: "*"
          to: "customers"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_notification: {
        Args: {
          p_entity_id?: string
          p_entity_type?: string
          p_link?: string
          p_message?: string
          p_title: string
          p_type: string
          p_user_id: string
        }
        Returns: string
      }
      create_recurring_invoice: {
        Args: {
          p_billing_period_end: string
          p_billing_period_start: string
          p_booking_ids: string[]
          p_customer_id: string
          p_customer_name: string
          p_line_items: Json
          p_moneda?: string
          p_receptor_domicilio_fiscal_cp: string
          p_receptor_razon_social: string
          p_receptor_regimen_fiscal: string
          p_receptor_rfc: string
          p_subtotal: number
          p_tax_amount: number
          p_tax_rate: number
          p_tipo_cambio?: number
          p_total: number
          p_uso_cfdi: string
        }
        Returns: {
          already_existed: boolean
          invoice_id: string
          invoice_number: string
        }[]
      }
      create_supplier_payment_batch:
        | {
            Args: {
              p_bill_ids: string[]
              p_notes?: string
              p_payment_method: string
              p_scheduled_for: string
            }
            Returns: string
          }
        | { Args: { p_items: Json; p_notes?: string }; Returns: string }
      current_active_organization_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      current_internal_organization_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      current_organization_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      current_portal_customer_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      customer_can_read_document_object: {
        Args: { p_name: string }
        Returns: boolean
      }
      customer_has_active_bookings: {
        Args: { p_customer_id: string }
        Returns: boolean
      }
      customer_has_outstanding_balance: {
        Args: { p_customer_id: string }
        Returns: boolean
      }
      customer_outstanding_balance: {
        Args: { p_customer_id: string }
        Returns: number
      }
      customer_owns_invoice: {
        Args: { p_invoice_id: string }
        Returns: boolean
      }
      customer_scope_matches: {
        Args: { p_created_by_organization_id: string; p_customer_id: string }
        Returns: boolean
      }
      damage_restore_forklift_status: {
        Args: { p_forklift_id: string; p_previous: string }
        Returns: string
      }
      delete_booking: { Args: { p_booking_id: string }; Returns: undefined }
      delete_forklift: { Args: { p_forklift_id: string }; Returns: undefined }
      delete_quote_with_unassign: {
        Args: { p_quote_id: string }
        Returns: undefined
      }
      discard_internal_user: {
        Args: {
          p_caller_id: string
          p_organization_id: string
          p_user_id: string
        }
        Returns: undefined
      }
      discard_invited_internal_user: {
        Args: { p_organization_id: string; p_user_id: string }
        Returns: undefined
      }
      e2e_require_admin_organization: {
        Args: { p_function: string }
        Returns: string
      }
      e2e_seed_portal_scenario: {
        Args: { p_portal_email: string; p_scope: string }
        Returns: Json
      }
      e2e_seed_scenario: { Args: { p_scope: string }; Returns: Json }
      e2e_teardown: { Args: { p_scope: string }; Returns: Json }
      ensure_forklift_maintenance_for_open_damage: {
        Args: { p_forklift_id: string; p_note: string }
        Returns: undefined
      }
      expire_stale_quotes: { Args: Record<PropertyKey, never>; Returns: number }
      extend_booking: {
        Args: {
          p_booking_id: string
          p_new_end_date: string
          p_reason?: string
        }
        Returns: string
      }
      extension_invoice_is_definitively_cancelled: {
        Args: {
          p_invoice: Omit<
            Database["public"]["Tables"]["invoices"]["Row"],
            Database["public"]["Tables"]["invoices"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      extension_invoice_is_issued: {
        Args: {
          p_invoice: Omit<
            Database["public"]["Tables"]["invoices"]["Row"],
            Database["public"]["Tables"]["invoices"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      finalize_bank_statement_upload: {
        Args: { p_upload_id: string }
        Returns: {
          import_id: string
          inserted_count: number
          matched_count: number
          suggested_count: number
          unmatched_count: number
        }[]
      }
      forklift_has_maintenance_block: {
        Args: {
          p_end: string
          p_forklift: string
          p_org: string
          p_start: string
        }
        Returns: boolean
      }
      forklift_maintenance_is_automatic: {
        Args: { p_forklift: string; p_org: string }
        Returns: boolean
      }
      fx_convert_amount: {
        Args: {
          p_amount: number
          p_from: string
          p_from_rate: number
          p_to: string
          p_to_rate: number
        }
        Returns: number
      }
      fx_is_missing: {
        Args: { p_currency: string; p_rate: number }
        Returns: boolean
      }
      fx_to_mxn: {
        Args: { p_amount: number; p_currency: string; p_rate: number }
        Returns: number
      }
      generate_feedback_number: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_accounts_payable_summary: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_activity_metrics: {
        Args: { p_from: string; p_to: string }
        Returns: Json
      }
      get_available_forklifts: {
        Args: { p_end_date: string; p_start_date: string }
        Returns: {
          acquisition_cost: number | null
          acquisition_date: string | null
          capacity_kg: number | null
          created_at: string
          daily_rate: number | null
          deleted_at: string | null
          deleted_by: string | null
          e2e_scope: string | null
          equipment_model_id: string | null
          fuel_type: string | null
          id: string
          image_url: string | null
          insurance_cost: number | null
          insurance_expiry: string | null
          insurance_policy_number: string | null
          insurance_provider: string | null
          is_e2e: boolean
          manufacturer: string | null
          mast_height_m: number | null
          model: string
          monthly_rate: number | null
          name: string
          notes: string | null
          organization_id: string | null
          serial_number: string | null
          sold_at: string | null
          status: string
          updated_at: string
          weekly_rate: number | null
          year: number | null
        }[]
        SetofOptions: {
          from: "*"
          to: "forklifts"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_bank_match_candidates: {
        Args: {
          p_amount_tolerance?: number
          p_date_window?: number
          p_line_id: string
          p_search?: string
        }
        Returns: {
          amount: number
          candidate_date: string
          day_diff: number
          exact_amount: boolean
          id: string
          kind: string
          label: string
          reference: string
          reference_hit: boolean
          score: number
        }[]
      }
      get_bank_reconciliation_kpis: {
        Args: { p_bank_account_id: string }
        Returns: {
          charges: number
          credits: number
          ignored_count: number
          matched_count: number
          pending_count: number
          total_count: number
        }[]
      }
      get_bank_statement_lines_page: {
        Args: {
          p_bank_account_id: string
          p_offset?: number
          p_page_size?: number
          p_search?: string
          p_status?: string
        }
        Returns: Json
      }
      get_billing_secrets_status: {
        Args: Record<PropertyKey, never>
        Returns: {
          has_live_key: boolean
          has_test_key: boolean
          id: string
        }[]
      }
      get_calendar_maintenance_windows: {
        Args: { _end: string; _include_e2e?: boolean; _start: string }
        Returns: {
          date: string
          forklift_id: string
          id: string
          is_open: boolean
          label: string
        }[]
      }
      get_cash_flow_recurring_bookings: {
        Args: Record<PropertyKey, never>
        Returns: Json[]
      }
      get_customer_forklifts_brief: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          manufacturer: string
          model: string
          name: string
        }[]
      }
      get_customer_id_for_user: { Args: { p_user_id: string }; Returns: string }
      get_customer_profitability: {
        Args: { p_customer_id: string }
        Returns: Json
      }
      get_customer_summary: { Args: { p_customer_id: string }; Returns: Json }
      get_dashboard_fleet_counts: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_dashboard_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      get_deliveries_page: {
        Args: {
          p_expected_organization_id: string
          p_history?: string
          p_page?: number
          p_page_size?: number
          p_search?: string
          p_sort?: Json
          p_status?: string
          p_type?: string
        }
        Returns: Json
      }
      get_effective_exchange_rate: {
        Args: { p_currency: string; p_date?: string; p_series_id?: string }
        Returns: {
          currency: string
          fetched_at: string
          rate: number
          rate_date: string
          series_id: string
          source: string
        }[]
      }
      get_effective_legal_template: {
        Args: { p_document_type?: string }
        Returns: {
          checksum_sha256: string
          content: Json
          definition_id: string
          document_type: string
          local_overrides: Json
          template_key: string
          template_name: string
          version: number
          version_id: string
        }[]
      }
      get_feedback_leaderboard: {
        Args: { _period?: string }
        Returns: {
          accepted_reports: number
          reporter_id: string
          reporter_name: string
          resolved_reports: number
          total_points: number
          total_reports: number
        }[]
      }
      get_feedback_reports_by_status: {
        Args: {
          p_before_created_at?: string
          p_before_id?: string
          p_limit?: number
          p_status: string
        }
        Returns: Json
      }
      get_financial_kpis: { Args: Record<PropertyKey, never>; Returns: Json }
      get_forklift_financials: {
        Args: { p_forklift_id: string }
        Returns: Json
      }
      get_global_search: {
        Args: {
          p_expected_organization_id: string
          p_query: string
          p_sections: string[]
        }
        Returns: Json
      }
      get_income_statement: {
        Args: { p_basis?: string; p_end_date: string; p_start_date: string }
        Returns: Json
      }
      get_income_statement_documents: {
        Args: {
          p_basis: string
          p_end_date: string
          p_kind: string
          p_label: string
          p_limit?: number
          p_month_keys: string[]
          p_offset?: number
          p_start_date: string
        }
        Returns: Json
      }
      get_insurance_alerts: { Args: Record<PropertyKey, never>; Returns: Json }
      get_inventory_page:
        | {
            Args: {
              p_category?: string
              p_expected_organization_id: string
              p_page?: number
              p_page_size?: number
              p_search?: string
              p_sort?: Json
            }
            Returns: Json
          }
        | {
            Args: {
              p_category?: string
              p_expected_organization_id: string
              p_low_stock: boolean
              p_page?: number
              p_page_size?: number
              p_search?: string
              p_sort?: Json
            }
            Returns: Json
          }
        | {
            Args: {
              p_category: string
              p_expected_organization_id: string
              p_low_stock: boolean
              p_maintenance_stock: boolean
              p_page: number
              p_page_size: number
              p_search: string
              p_sort: Json
            }
            Returns: Json
          }
      get_invoice_booking_billing_evidence: {
        Args: {
          p_booking_ids: string[]
          p_expected_organization_id: string
          p_include_e2e?: boolean
        }
        Returns: Json
      }
      get_invoice_booking_billing_evidence_v2: {
        Args: {
          p_booking_ids: string[]
          p_expected_organization_id: string
          p_include_e2e?: boolean
        }
        Returns: Json
      }
      get_invoice_booking_candidate_page: {
        Args: {
          p_customer_id?: string
          p_expected_organization_id: string
          p_include_e2e?: boolean
          p_linked_ids?: string[]
          p_page?: number
          p_page_size?: number
          p_search?: string
        }
        Returns: Json
      }
      get_mrr_detail: { Args: Record<PropertyKey, never>; Returns: Json }
      get_my_feedback_points_total: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      get_my_support_case: { Args: { p_report: string }; Returns: Json }
      get_occupied_forklift_ids_today: {
        Args: Record<PropertyKey, never>
        Returns: {
          forklift_id: string
        }[]
      }
      get_organization_display_name: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_overdue_deliveries_page: {
        Args: {
          p_expected_organization_id: string
          p_page?: number
          p_page_size?: number
          p_search?: string
          p_sort?: Json
          p_status?: string
          p_type?: string
        }
        Returns: Json
      }
      get_platform_access: { Args: Record<PropertyKey, never>; Returns: Json }
      get_platform_session: { Args: Record<PropertyKey, never>; Returns: Json }
      get_portal_collection_account: {
        Args: Record<PropertyKey, never>
        Returns: {
          account_holder: string
          account_number: string
          bank: string
          clabe: string
          currency: string
        }[]
      }
      get_portal_contracts: {
        Args: Record<PropertyKey, never>
        Returns: {
          contract_number: string
          created_at: string
          customer_id: string
          end_date: string
          forklift_id: string
          id: string
          signed_at: string
          start_date: string
          status: string
          usage_location: string
        }[]
      }
      get_portal_contracts_page: {
        Args: { p_offset?: number; p_page_size?: number }
        Returns: Json
      }
      get_portal_invoice: {
        Args: { p_invoice_id: string }
        Returns: {
          balance: number
          billing_period_end: string
          billing_period_start: string
          cfdi_pdf_url: string
          cfdi_uuid: string
          credited_amount: number
          customer_id: string
          due_date: string
          id: string
          invoice_number: string
          issued_at: string
          line_items: Json
          moneda: string
          paid_amount: number
          paid_at: string
          status: string
          subtotal: number
          tax_amount: number
          tax_rate: number
          tipo_cambio: number
          total: number
        }[]
      }
      get_portal_invoices: {
        Args: Record<PropertyKey, never>
        Returns: {
          balance: number
          billing_period_end: string
          billing_period_start: string
          cfdi_pdf_url: string
          cfdi_uuid: string
          credited_amount: number
          customer_id: string
          due_date: string
          id: string
          invoice_number: string
          issued_at: string
          line_items: Json
          moneda: string
          paid_amount: number
          paid_at: string
          status: string
          subtotal: number
          tax_amount: number
          tax_rate: number
          tipo_cambio: number
          total: number
        }[]
      }
      get_portal_invoices_page: {
        Args: {
          p_offset?: number
          p_only_balance?: boolean
          p_page_size?: number
        }
        Returns: Json
      }
      get_public_branding: {
        Args: Record<PropertyKey, never>
        Returns: {
          logo_url: string
          razon_social: string
        }[]
      }
      get_quote_charge_availability: {
        Args: { p_exclude_invoice_id?: string; p_quote_ids: string[] }
        Returns: Json
      }
      get_quote_charge_legacy_review: {
        Args: { p_quote_id: string }
        Returns: Json
      }
      get_quotes_page: {
        Args: {
          p_expected_organization_id: string
          p_page?: number
          p_page_size?: number
          p_search?: string
          p_sort?: Json
          p_status?: string
        }
        Returns: Json
      }
      get_sale_available_forklifts: {
        Args: { p_limit?: number; p_offset?: number }
        Returns: {
          acquisition_cost: number | null
          acquisition_date: string | null
          capacity_kg: number | null
          created_at: string
          daily_rate: number | null
          deleted_at: string | null
          deleted_by: string | null
          e2e_scope: string | null
          equipment_model_id: string | null
          fuel_type: string | null
          id: string
          image_url: string | null
          insurance_cost: number | null
          insurance_expiry: string | null
          insurance_policy_number: string | null
          insurance_provider: string | null
          is_e2e: boolean
          manufacturer: string | null
          mast_height_m: number | null
          model: string
          monthly_rate: number | null
          name: string
          notes: string | null
          organization_id: string | null
          serial_number: string | null
          sold_at: string | null
          status: string
          updated_at: string
          weekly_rate: number | null
          year: number | null
        }[]
        SetofOptions: {
          from: "*"
          to: "forklifts"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_sidebar_badge_counts: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_supplier_bills_page: {
        Args: {
          p_approval: string
          p_category: string
          p_month: string
          p_page: number
          p_page_size: number
          p_rep: string
          p_search: string
          p_sort_by: string
          p_sort_desc: boolean
          p_status: string
          p_supplier_id: string
        }
        Returns: Json
      }
      get_supplier_payment_batch_snapshot: {
        Args: { p_batch_id: string }
        Returns: Json
      }
      get_supplier_payment_batches_page: {
        Args: { p_offset?: number; p_page_size?: number }
        Returns: Json
      }
      guard_fiscal_period_open: {
        Args: { _date: string; _table_name: string; p_organization_id: string }
        Returns: undefined
      }
      has_active_rental: { Args: { p_forklift_id: string }; Returns: boolean }
      has_open_rental: { Args: { p_forklift_id: string }; Returns: boolean }
      has_permission: {
        Args: { p_level?: string; p_module: string }
        Returns: boolean
      }
      has_platform_capability: {
        Args: { p_capability: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      ignore_bank_lines: {
        Args: { p_line_ids: string[]; p_reason: string }
        Returns: number
      }
      internal_get_cron_secret: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      invoice_booking_period_is_occupied: {
        Args: {
          p_cancellation_status: string
          p_cfdi_status: string
          p_cfdi_uuid: string
          p_status: string
        }
        Returns: boolean
      }
      invoice_eligible_for_payment_intent: {
        Args: { p_invoice_id: string }
        Returns: boolean
      }
      invoice_in_current_organization: {
        Args: { p_invoice_id: string }
        Returns: boolean
      }
      invoice_occupies_booking_period: {
        Args: { "": Database["public"]["Tables"]["invoices"]["Row"] }
        Returns: {
          error: true
        } & "the function public.invoice_occupies_booking_period with parameter or with a single unnamed json/jsonb parameter, but no matches were found in the schema cache"
      }
      is_active_user: { Args: { _user_id: string }; Returns: boolean }
      is_admin_administrativo_auditor: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      is_admin_or_administrativo: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      is_backoffice: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_e2e_actor_email: { Args: { p_email: string }; Returns: boolean }
      is_internal_member: { Args: { _user_id?: string }; Returns: boolean }
      is_inventory_reader: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      is_maintenance_reader: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      is_obsolete_vat_rate: { Args: { p_rate: string }; Returns: boolean }
      is_ops_staff: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_parts_writer: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_platform_operator: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      is_staff: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_valid_clabe: { Args: { p_clabe: string }; Returns: boolean }
      link_customer_to_organization_by_rfc: {
        Args: {
          p_alias?: string
          p_contact_person?: string
          p_email?: string
          p_phone?: string
          p_rfc: string
        }
        Returns: string
      }
      list_invoices_with_balance: {
        Args: {
          p_due_from?: string
          p_due_to?: string
          p_limit?: number
          p_offset?: number
          p_statuses?: string[]
          p_with_balance_only?: boolean
        }
        Returns: {
          acuse_pdf_url: string | null
          acuse_xml_url: string | null
          balance: number | null
          balance_mxn: number | null
          billing_period_end: string | null
          billing_period_start: string | null
          booking_id: string | null
          cancellation_motive: string | null
          cancellation_reason: string | null
          cancellation_status: string | null
          cancelled_at: string | null
          cfdi_error_message: string | null
          cfdi_pdf_url: string | null
          cfdi_status: string | null
          cfdi_uuid: string | null
          cfdi_xml: string | null
          cfdi_xml_url: string | null
          created_at: string | null
          credited_amount: number | null
          customer_id: string | null
          customer_name: string | null
          due_date: string | null
          e2e_scope: string | null
          facturapi_env: string | null
          facturapi_invoice_id: string | null
          folio: string | null
          forma_pago: string | null
          fx_missing: boolean | null
          global_months: string | null
          global_periodicity: string | null
          global_year: number | null
          id: string | null
          invoice_number: string | null
          is_e2e: boolean | null
          issued_at: string | null
          line_items: Json | null
          metodo_pago: string | null
          moneda: string | null
          notes: string | null
          paid_amount: number | null
          paid_at: string | null
          payments_fx_missing: number | null
          quote_id: string | null
          receptor_domicilio_fiscal_cp: string | null
          receptor_razon_social: string | null
          receptor_regimen_fiscal: string | null
          receptor_rfc: string | null
          serie: string | null
          status: string | null
          substitution_uuid: string | null
          subtotal: number | null
          tax_amount: number | null
          tax_rate: number | null
          tipo_cambio: number | null
          total: number | null
          total_mxn: number | null
          updated_at: string | null
          uso_cfdi: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "v_invoices_with_balance"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      lock_bookings_for_billing: {
        Args: { p_booking_ids: string[] }
        Returns: undefined
      }
      maintenance_buffer_days: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      mark_overdue_supplier_bills: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      mark_started_bookings_rented: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      mark_supplier_rep_rejected: {
        Args: { p_notes: string; p_payment_id: string }
        Returns: undefined
      }
      match_bank_statement_lines: {
        Args: { p_import_id: string }
        Returns: {
          matched_count: number
          suggested_count: number
          unmatched_count: number
        }[]
      }
      mechanic_damage_evidence_allowed: {
        Args: { p_damage_id: string; p_write?: boolean }
        Returns: boolean
      }
      mechanic_damage_storage_allowed: {
        Args: { p_path: string; p_write?: boolean }
        Returns: boolean
      }
      next_booking_number: { Args: Record<PropertyKey, never>; Returns: string }
      next_booking_number_e2e: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      next_contract_number: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      next_credit_note_number: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      next_delivery_number: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      next_draft_credit_note_number: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      next_draft_invoice_number: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      next_inspection_number: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      next_invoice_number: { Args: Record<PropertyKey, never>; Returns: string }
      next_invoice_number_e2e: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      next_organization_document_counter: {
        Args: { p_document_type: string; p_minimum?: number }
        Returns: number
      }
      next_quote_number: { Args: Record<PropertyKey, never>; Returns: string }
      next_quote_number_e2e: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      next_stage_order: { Args: { p_stage: string }; Returns: number }
      next_supplier_bill_number: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      normalize_quote_search: { Args: { p_value: string }; Returns: string }
      normalize_regimen_fiscal: { Args: { p_value: string }; Returns: string }
      notify_admins: {
        Args: {
          p_entity_id?: string
          p_entity_type?: string
          p_link?: string
          p_message?: string
          p_title: string
          p_type: string
        }
        Returns: number
      }
      notify_organization_admins: {
        Args: {
          p_entity_id?: string
          p_entity_type?: string
          p_link?: string
          p_message?: string
          p_organization_id: string
          p_title: string
          p_type: string
        }
        Returns: number
      }
      operations_actor_allowed: {
        Args: { p_level?: string; p_module: string }
        Returns: boolean
      }
      organization_scope_matches: {
        Args: { p_organization_id: string }
        Returns: boolean
      }
      payment_proof_path_allowed: {
        Args: { p_name: string; p_require_prefix?: boolean }
        Returns: boolean
      }
      peek_next_draft_credit_note_number: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      peek_next_draft_invoice_number: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      peek_next_invoice_number: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      peek_organization_document_counter: {
        Args: { p_document_type: string; p_minimum?: number }
        Returns: number
      }
      platform_account_eligible: {
        Args: { p_user_id: string }
        Returns: boolean
      }
      platform_assign_legal_template_version: {
        Args: {
          p_actor: string
          p_definition_id: string
          p_organization_id: string
          p_version_id: string
        }
        Returns: boolean
      }
      platform_attach_first_admin: {
        Args: { p_actor: string; p_organization_id: string; p_user_id: string }
        Returns: undefined
      }
      platform_audit_safe_state: { Args: { p_row: Json }; Returns: Json }
      platform_begin_fiscal_action: {
        Args: {
          p_actor: string
          p_intent: string
          p_job: string
          p_reason: string
          p_request: string
          p_revision: string
          p_session: string
        }
        Returns: Json
      }
      platform_begin_integration_check: {
        Args: {
          p_actor: string
          p_org: string
          p_request: string
          p_session: string
        }
        Returns: Json
      }
      platform_begin_onboarding: {
        Args: {
          p_actor: string
          p_admin_email: string
          p_admin_full_name: string
          p_name: string
          p_request_id: string
          p_slug: string
        }
        Returns: Json
      }
      platform_catalog_import_candidate: {
        Args: { p_kind: string; p_source_id: string }
        Returns: Json
      }
      platform_catalog_legal_content: {
        Args: { p_content: Json }
        Returns: Json
      }
      platform_complete_fiscal_action: {
        Args: {
          p_actor: string
          p_cancellation?: string
          p_folio?: string
          p_outcome: string
          p_provider_id?: string
          p_request: string
          p_series?: string
          p_session: string
          p_uuid?: string
        }
        Returns: string
      }
      platform_complete_integration_check: {
        Args: {
          p_actor: string
          p_http_status: number
          p_latency: number
          p_request: string
          p_session: string
          p_status: string
          p_version: string
        }
        Returns: string
      }
      platform_create_equipment_model_catalog: {
        Args: {
          p_actor: string
          p_capacity_kg?: number
          p_fuel_type?: string
          p_image_url?: string
          p_manufacturer: string
          p_mast_height_m?: number
          p_model: string
          p_spec_sheet_url?: string
          p_specifications?: Json
        }
        Returns: string
      }
      platform_create_organization: {
        Args: { p_actor: string; p_name: string; p_slug: string }
        Returns: string
      }
      platform_create_parts_catalog: {
        Args: {
          p_actor: string
          p_category?: string
          p_description?: string
          p_equipment_model_ids?: string[]
          p_image_url?: string
          p_manufacturer?: string
          p_name: string
          p_oem_numbers?: string[]
          p_sku: string
          p_unit_of_measure?: string
        }
        Returns: string
      }
      platform_discard_organization: {
        Args: { p_actor: string; p_organization_id: string }
        Returns: boolean
      }
      platform_facturapi_fingerprint: {
        Args: { p_key: string; p_mode: string }
        Returns: string
      }
      platform_finish_onboarding: {
        Args: { p_actor: string; p_request_id: string }
        Returns: Json
      }
      platform_fiscal_document_snapshot: {
        Args: {
          p_job: Omit<
            Database["public"]["Tables"]["platform_fiscal_jobs"]["Row"],
            Database["public"]["Tables"]["platform_fiscal_jobs"]["ComputedFields"]
          >
          p_lock?: boolean
        }
        Returns: Json
      }
      platform_fiscal_job_projection: { Args: { p_id: string }; Returns: Json }
      platform_fiscal_queue_state: { Args: { p_row: Json }; Returns: Json }
      platform_get_catalog_import_preview: {
        Args: { p_actor: string; p_kind: string; p_source_id: string }
        Returns: Json
      }
      platform_get_fiscal_job: {
        Args: {
          p_actor: string
          p_before?: string
          p_job: string
          p_session: string
        }
        Returns: Json
      }
      platform_get_integrations: {
        Args: {
          p_actor: string
          p_offset?: number
          p_search?: string
          p_session: string
        }
        Returns: Json
      }
      platform_get_monitoring: {
        Args: { p_actor: string; p_session: string }
        Returns: Json
      }
      platform_get_onboarding: {
        Args: { p_actor: string; p_request_id: string }
        Returns: Json
      }
      platform_get_organization_detail: {
        Args: { p_actor: string; p_organization_id: string }
        Returns: Json
      }
      platform_get_organization_governance: {
        Args: { p_actor: string; p_organization_id: string; p_session: string }
        Returns: Json
      }
      platform_get_support: {
        Args: {
          p_actor: string
          p_before?: number
          p_case: string
          p_session: string
        }
        Returns: Json
      }
      platform_governance_assert: {
        Args: { p_actor: string; p_capability: string; p_session: string }
        Returns: undefined
      }
      platform_governance_projection: {
        Args: { p_contact: boolean; p_organization_id: string }
        Returns: Json
      }
      platform_grant_operator: {
        Args: { p_actor: string; p_notes?: string; p_user_id: string }
        Returns: undefined
      }
      platform_import_catalog_candidate: {
        Args: {
          p_actor: string
          p_fingerprint: string
          p_kind: string
          p_reason: string
          p_request_id: string
          p_resolution: string
          p_source_id: string
        }
        Returns: Json
      }
      platform_list_audit_events: {
        Args: {
          p_actor: string
          p_before_id?: number
          p_limit?: number
          p_organization_id?: string
          p_target_type?: string
        }
        Returns: Json
      }
      platform_list_catalog_import_candidates: {
        Args: { p_actor: string; p_kind: string; p_offset?: number }
        Returns: Json
      }
      platform_list_equipment_model_catalog: {
        Args: { p_actor: string }
        Returns: {
          capacity_kg: number
          created_at: string
          fuel_type: string
          id: string
          image_url: string
          is_active: boolean
          manufacturer: string
          mast_height_m: number
          model: string
          organization_count: number
          spec_sheet_url: string
          specifications: Json
          updated_at: string
        }[]
      }
      platform_list_fiscal_actions: {
        Args: { p_actor: string; p_job: string; p_session: string }
        Returns: Json
      }
      platform_list_fiscal_jobs: {
        Args: {
          p_actor: string
          p_offset?: number
          p_operation?: string
          p_org?: string
          p_search?: string
          p_session: string
          p_status?: string
        }
        Returns: Json
      }
      platform_list_legal_template_assignments: {
        Args: { p_actor: string; p_definition_id: string }
        Returns: {
          assignment_is_active: boolean
          checksum_sha256: string
          local_overrides: Json
          organization_id: string
          organization_is_active: boolean
          organization_name: string
          organization_slug: string
          updated_at: string
          version: number
          version_id: string
        }[]
      }
      platform_list_legal_template_history: {
        Args: { p_actor: string; p_definition_id: string }
        Returns: {
          change_summary: string
          checksum_sha256: string
          content: Json
          created_at: string
          created_by: string
          created_by_name: string
          definition_id: string
          id: string
          version: number
        }[]
      }
      platform_list_legal_template_versions: {
        Args: { p_actor: string; p_definition_id: string }
        Returns: {
          change_summary: string
          checksum_sha256: string
          content: Json
          created_at: string
          created_by: string
          definition_id: string
          id: string
          version: number
        }[]
      }
      platform_list_legal_templates: {
        Args: { p_actor: string }
        Returns: {
          active_organization_count: number
          assignment_count: number
          change_summary: string
          checksum_sha256: string
          content: Json
          current_version: number
          current_version_id: string
          description: string
          document_type: string
          id: string
          is_active: boolean
          name: string
          template_key: string
          updated_at: string
          version_count: number
        }[]
      }
      platform_list_operator_accounts: {
        Args: {
          p_actor: string
          p_offset?: number
          p_scope?: string
          p_search?: string
          p_session: string
        }
        Returns: Json
      }
      platform_list_organization_governance: {
        Args: { p_actor: string; p_session: string }
        Returns: Json
      }
      platform_list_organizations: {
        Args: { p_actor: string }
        Returns: {
          created_at: string
          customers: number
          id: string
          internal_members: number
          is_active: boolean
          name: string
          portal_accounts: number
          slug: string
        }[]
      }
      platform_list_parts_catalog: {
        Args: { p_actor: string }
        Returns: {
          category: string
          created_at: string
          description: string
          equipment_model_ids: string[]
          id: string
          image_url: string
          is_active: boolean
          manufacturer: string
          name: string
          oem_numbers: string[]
          organization_count: number
          sku: string
          unit_of_measure: string
          updated_at: string
        }[]
      }
      platform_list_pending_onboarding: {
        Args: { p_actor: string; p_offset?: number }
        Returns: Json
      }
      platform_list_support: {
        Args: {
          p_actor: string
          p_offset?: number
          p_org?: string
          p_search?: string
          p_session: string
          p_severity?: string
          p_status?: string
        }
        Returns: Json
      }
      platform_onboarding_view: {
        Args: { p_request_id: string }
        Returns: Json
      }
      platform_profile_capabilities: {
        Args: { p_profile: string }
        Returns: string[]
      }
      platform_publish_legal_template_version:
        | {
            Args: {
              p_actor: string
              p_assign_all_active?: boolean
              p_change_summary: string
              p_content: Json
              p_definition_id: string
            }
            Returns: {
              checksum_sha256: string
              version: number
              version_id: string
            }[]
          }
        | {
            Args: {
              p_actor: string
              p_assign_all_active?: boolean
              p_change_summary: string
              p_content: Json
              p_definition_id: string
              p_expected_version_id: string
            }
            Returns: {
              checksum_sha256: string
              version: number
              version_id: string
            }[]
          }
      platform_revoke_operator: {
        Args: { p_actor: string; p_user_id: string }
        Returns: undefined
      }
      platform_session_exists: {
        Args: { p_actor: string; p_session: string }
        Returns: boolean
      }
      platform_set_equipment_model_catalog_active: {
        Args: { p_active: boolean; p_actor: string; p_id: string }
        Returns: undefined
      }
      platform_set_operator_profile: {
        Args: {
          p_actor: string
          p_expected_revision: string
          p_profile: string
          p_reason: string
          p_session: string
          p_user_id: string
        }
        Returns: boolean
      }
      platform_set_organization_active: {
        Args: { p_active: boolean; p_actor: string; p_organization_id: string }
        Returns: undefined
      }
      platform_set_organization_active_with_reason: {
        Args: {
          p_active: boolean
          p_actor: string
          p_organization_id: string
          p_reason: string
        }
        Returns: undefined
      }
      platform_set_organization_governance: {
        Args: {
          p_actor: string
          p_city: string
          p_classification: string
          p_contact_email: string
          p_contact_name: string
          p_contact_phone: string
          p_organization_id: string
          p_reason: string
          p_revision: string
          p_session: string
          p_territory: string
        }
        Returns: Json
      }
      platform_set_parts_catalog_active: {
        Args: { p_active: boolean; p_actor: string; p_id: string }
        Returns: undefined
      }
      platform_support_assert: {
        Args: { p_actor: string; p_session: string; p_write?: boolean }
        Returns: undefined
      }
      platform_support_screenshot: {
        Args: { p_actor: string; p_case: string; p_session: string }
        Returns: string
      }
      platform_update_equipment_model_catalog:
        | {
            Args: {
              p_actor: string
              p_capacity_kg?: number
              p_expected_updated_at: string
              p_fuel_type?: string
              p_id: string
              p_image_url?: string
              p_manufacturer: string
              p_mast_height_m?: number
              p_model: string
              p_spec_sheet_url?: string
              p_specifications?: Json
            }
            Returns: undefined
          }
        | {
            Args: {
              p_actor: string
              p_capacity_kg?: number
              p_fuel_type?: string
              p_id: string
              p_image_url?: string
              p_manufacturer: string
              p_mast_height_m?: number
              p_model: string
              p_spec_sheet_url?: string
              p_specifications?: Json
            }
            Returns: undefined
          }
      platform_update_parts_catalog:
        | {
            Args: {
              p_actor: string
              p_category?: string
              p_description?: string
              p_equipment_model_ids?: string[]
              p_expected_updated_at: string
              p_id: string
              p_image_url?: string
              p_manufacturer?: string
              p_name: string
              p_oem_numbers?: string[]
              p_sku: string
              p_unit_of_measure?: string
            }
            Returns: undefined
          }
        | {
            Args: {
              p_actor: string
              p_category?: string
              p_description?: string
              p_equipment_model_ids?: string[]
              p_id: string
              p_image_url?: string
              p_manufacturer?: string
              p_name: string
              p_oem_numbers?: string[]
              p_sku: string
              p_unit_of_measure?: string
            }
            Returns: undefined
          }
      platform_update_support: {
        Args: {
          p_actor: string
          p_assignee: string
          p_case: string
          p_comment?: string
          p_revision: string
          p_session: string
          p_severity: string
          p_status: string
        }
        Returns: Json
      }
      prepare_payment_complement: {
        Args: { p_payment_id: string }
        Returns: Json
      }
      profile_update_preserves_protected: {
        Args: { _email: string; _is_active: boolean; _user_id: string }
        Returns: boolean
      }
      provision_invited_internal_user: {
        Args: {
          p_caller_id: string
          p_email: string
          p_full_name: string
          p_organization_id: string
          p_role: Database["public"]["Enums"]["app_role"]
          p_user_id: string
        }
        Returns: undefined
      }
      purge_e2e_audit_logs: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      purge_e2e_data: { Args: Record<PropertyKey, never>; Returns: Json }
      purge_expired_support_diagnostics: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      purge_old_notifications: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      qa_fx6_elogistix_test_key_is_exclusive: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      quote_charge_consumed: {
        Args: {
          p_exclude_invoice_id?: string
          p_line_id: string
          p_quote_id: string
        }
        Returns: number
      }
      quote_charge_invoice_active: {
        Args: {
          p_invoice: Omit<
            Database["public"]["Tables"]["invoices"]["Row"],
            Database["public"]["Tables"]["invoices"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      quote_charge_invoice_quantity: {
        Args: {
          p_invoice: Omit<
            Database["public"]["Tables"]["invoices"]["Row"],
            Database["public"]["Tables"]["invoices"]["ComputedFields"]
          >
          p_line_id: string
          p_quote_id: string
        }
        Returns: number
      }
      quote_charge_invoice_quote_ids: {
        Args: { p_invoice_id: string; p_org: string }
        Returns: string[]
      }
      quote_charge_is_generated_equipment_line: {
        Args: { p_line: Json }
        Returns: boolean
      }
      quote_charge_legacy_invoice_pending: {
        Args: {
          p_invoice: Omit<
            Database["public"]["Tables"]["invoices"]["Row"],
            Database["public"]["Tables"]["invoices"]["ComputedFields"]
          >
          p_quote_id: string
        }
        Returns: boolean
      }
      quote_charge_line_hash: { Args: { p_line: Json }; Returns: string }
      quote_charge_native_line_valid: {
        Args: {
          p_invoice: Omit<
            Database["public"]["Tables"]["invoices"]["Row"],
            Database["public"]["Tables"]["invoices"]["ComputedFields"]
          >
          p_line: Json
        }
        Returns: boolean
      }
      quote_has_legacy_charge_history: {
        Args: { p_exclude_invoice_id?: string; p_quote_id: string }
        Returns: boolean
      }
      quote_sale_units_unassigned: {
        Args: { p_quote_id: string }
        Returns: number
      }
      reassign_quote_customer: {
        Args: {
          p_customer_id: string
          p_customer_name: string
          p_quote_id: string
        }
        Returns: undefined
      }
      recalc_supplier_bill: { Args: { p_bill_id: string }; Returns: undefined }
      reconcile_expired_bookings: {
        Args: Record<PropertyKey, never>
        Returns: {
          closed_bookings: number
          freed_forklifts: number
        }[]
      }
      reconcile_forklift_operations: {
        Args: { p_forklift: string; p_note: string; p_org: string }
        Returns: undefined
      }
      reconcile_quote_charge_history: {
        Args: {
          p_classification: string
          p_evidence: string
          p_expected_hash: string
          p_invoice_id: string
          p_line_index: number
          p_quantity: number
          p_quote_id: string
          p_quote_line_id: string
          p_reason: string
          p_request_key: string
        }
        Returns: Json
      }
      reconcile_stamping_invoice: {
        Args: {
          p_cfdi_uuid: string
          p_cfdi_xml?: string
          p_facturapi_env?: string
          p_facturapi_invoice_id: string
          p_folio?: string
          p_invoice_id: string
          p_pdf_storage_path?: string
          p_serie?: string
          p_xml_storage_path?: string
        }
        Returns: Json
      }
      register_supplier_payment:
        | {
            Args: {
              p_amount: number
              p_bank_account?: string
              p_bill_id: string
              p_notes?: string
              p_payment_date?: string
              p_payment_method?: string
              p_receipt_url?: string
              p_reference?: string
            }
            Returns: string
          }
        | {
            Args: {
              p_amount: number
              p_bank_account?: string
              p_batch_id?: string
              p_bill_id: string
              p_notes?: string
              p_payment_date?: string
              p_payment_method?: string
              p_receipt_url?: string
              p_reference?: string
            }
            Returns: string
          }
      reject_payment_intent: {
        Args: { p_intent_id: string; p_review_notes?: string }
        Returns: string
      }
      reject_quote_from_portal: {
        Args: { p_quote_id: string; p_reason: string }
        Returns: {
          accepted_at: string | null
          accepted_by_user_id: string | null
          accepted_ip: string | null
          created_at: string
          currency: string
          customer_id: string | null
          customer_name: string | null
          e2e_scope: string | null
          end_date: string | null
          equipment_model_id: string | null
          forklift_id: string | null
          id: string
          is_e2e: boolean
          line_items: NonNullable<Json>
          notes: string | null
          organization_id: string
          quote_number: string
          quote_type: string
          rejected_at: string | null
          rejection_reason: string | null
          rental_meta: Json | null
          search_customer_name: string | null
          search_quote_number: string | null
          start_date: string | null
          status: string
          subtotal: number
          tax_amount: number
          tax_rate: number
          tipo_cambio: number
          total: number
          updated_at: string
          valid_until: string | null
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "quotes"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      reject_supplier_bill: {
        Args: { p_bill_id: string; p_notes: string }
        Returns: undefined
      }
      releasable_payment_locks: {
        Args: { p_older_than_hours?: number }
        Returns: {
          id: string
        }[]
      }
      release_cancelled_extension_invoice: {
        Args: { p_extension_id: string; p_reason: string }
        Returns: Json
      }
      release_stale_payment_locks: {
        Args: { p_older_than_hours?: number }
        Returns: number
      }
      reopen_work_order: {
        Args: { p_log_id: string; p_reason: string }
        Returns: undefined
      }
      reorder_prospect_stage: {
        Args: {
          p_new_index: number
          p_new_stage: string
          p_prospect_id: string
        }
        Returns: undefined
      }
      report_maintenance_cost_by_unit: {
        Args: { _end: string; _start: string }
        Returns: {
          name: string
          total_cost: number
          work_count: number
        }[]
      }
      report_profit_by_model: {
        Args: { _end: string; _start: string }
        Returns: {
          damages: number
          maintenance: number
          margin: number
          model: string
          profit: number
          revenue: number
          units: number
        }[]
      }
      report_revenue_by_month: {
        Args: { _end: string; _start: string }
        Returns: {
          fx_missing_count: number
          invoice_count: number
          invoiced: number
          month_key: string
          paid: number
        }[]
      }
      report_revenue_month_invoices: {
        Args: { _month_key: string }
        Returns: {
          customer_name: string
          id: string
          invoice_number: string
          issued_at: string
          moneda: string
          status: string
          tipo_cambio: number
          total: number
        }[]
      }
      report_revenue_month_invoices_with_credits: {
        Args: { _month_key: string }
        Returns: {
          credited_mxn: number
          customer_name: string
          id: string
          invoice_number: string
          issued_at: string
          moneda: string
          status: string
          tipo_cambio: number
          total: number
        }[]
      }
      report_utilization_by_model: {
        Args: { _end: string; _start: string }
        Returns: {
          available: number
          booked_days: number
          model: string
          rented: number
          total_days: number
          units: number
          utilization: number
        }[]
      }
      report_utilization_by_unit: {
        Args: { _end: string; _start: string }
        Returns: {
          booked_days: number
          forklift_id: string
          name: string
          total_days: number
          utilization: number
        }[]
      }
      request_bill_reapproval: {
        Args: { p_bill_id: string; p_notes?: string }
        Returns: undefined
      }
      reset_supplier_rep_pending: {
        Args: { p_payment_id: string }
        Returns: undefined
      }
      resolve_organization_context: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      restore_customer: { Args: { p_customer_id: string }; Returns: undefined }
      restore_damage_record: {
        Args: { p_damage_id: string }
        Returns: undefined
      }
      restore_forklift: { Args: { p_forklift_id: string }; Returns: undefined }
      restore_maintenance_log: {
        Args: { p_log_id: string }
        Returns: undefined
      }
      restore_supplier: { Args: { p_supplier_id: string }; Returns: undefined }
      return_usage_charge_basis: {
        Args: {
          p_booking_id: string
          p_inspected_at: string
          p_org: string
          p_recorded_at?: string
        }
        Returns: Json
      }
      reverse_quote_charge_history: {
        Args: {
          p_evidence: string
          p_reason: string
          p_request_key: string
          p_review_id: string
        }
        Returns: Json
      }
      revert_audit_log: { Args: { p_audit_log_id: string }; Returns: string }
      revoke_user_sessions: { Args: { _user_id: string }; Returns: undefined }
      save_invoice_with_bookings:
        | {
            Args: {
              p_booking_ids?: string[]
              p_expected_version?: number
              p_invoice: Json
              p_invoice_id?: string
            }
            Returns: {
              acuse_pdf_url: string | null
              acuse_xml_url: string | null
              billing_period_end: string | null
              billing_period_start: string | null
              booking_id: string | null
              cancellation_motive: string | null
              cancellation_reason: string | null
              cancellation_requested_at: string | null
              cancellation_status: string
              cancelled_at: string | null
              cfdi_error_message: string | null
              cfdi_pdf_url: string | null
              cfdi_status: string | null
              cfdi_uuid: string | null
              cfdi_xml: string | null
              cfdi_xml_pending: boolean
              cfdi_xml_url: string | null
              created_at: string
              customer_id: string | null
              customer_name: string | null
              due_date: string | null
              e2e_scope: string | null
              facturapi_env: string | null
              facturapi_invoice_id: string | null
              folio: string | null
              forma_pago: string | null
              global_months: string | null
              global_periodicity: string | null
              global_year: number | null
              id: string
              invoice_number: string
              invoice_type: string
              is_e2e: boolean
              issued_at: string
              line_items: NonNullable<Json>
              metodo_pago: string | null
              moneda: string | null
              notes: string | null
              organization_id: string
              paid_at: string | null
              quote_charge_ever_issued: boolean
              quote_charge_tracking_version: number | null
              quote_id: string | null
              receptor_domicilio_fiscal_cp: string | null
              receptor_razon_social: string | null
              receptor_regimen_fiscal: string | null
              receptor_rfc: string | null
              serie: string | null
              stamp_variance: number | null
              stamp_variance_checked_at: string | null
              stamping_attempts: number
              status: string
              substitution_uuid: string | null
              subtotal: number
              tax_amount: number
              tax_rate: number
              tipo_cambio: number | null
              total: number
              updated_at: string
              uso_cfdi: string | null
              version: number
            }[]
            SetofOptions: {
              from: "*"
              to: "invoices"
              isOneToOne: false
              isSetofReturn: true
            }
          }
        | {
            Args: {
              p_booking_ids: string[]
              p_damage_id: string
              p_expected_version: number
              p_invoice: Json
              p_invoice_id: string
            }
            Returns: {
              acuse_pdf_url: string | null
              acuse_xml_url: string | null
              billing_period_end: string | null
              billing_period_start: string | null
              booking_id: string | null
              cancellation_motive: string | null
              cancellation_reason: string | null
              cancellation_requested_at: string | null
              cancellation_status: string
              cancelled_at: string | null
              cfdi_error_message: string | null
              cfdi_pdf_url: string | null
              cfdi_status: string | null
              cfdi_uuid: string | null
              cfdi_xml: string | null
              cfdi_xml_pending: boolean
              cfdi_xml_url: string | null
              created_at: string
              customer_id: string | null
              customer_name: string | null
              due_date: string | null
              e2e_scope: string | null
              facturapi_env: string | null
              facturapi_invoice_id: string | null
              folio: string | null
              forma_pago: string | null
              global_months: string | null
              global_periodicity: string | null
              global_year: number | null
              id: string
              invoice_number: string
              invoice_type: string
              is_e2e: boolean
              issued_at: string
              line_items: NonNullable<Json>
              metodo_pago: string | null
              moneda: string | null
              notes: string | null
              organization_id: string
              paid_at: string | null
              quote_charge_ever_issued: boolean
              quote_charge_tracking_version: number | null
              quote_id: string | null
              receptor_domicilio_fiscal_cp: string | null
              receptor_razon_social: string | null
              receptor_regimen_fiscal: string | null
              receptor_rfc: string | null
              serie: string | null
              stamp_variance: number | null
              stamp_variance_checked_at: string | null
              stamping_attempts: number
              status: string
              substitution_uuid: string | null
              subtotal: number
              tax_amount: number
              tax_rate: number
              tipo_cambio: number | null
              total: number
              updated_at: string
              uso_cfdi: string | null
              version: number
            }[]
            SetofOptions: {
              from: "*"
              to: "invoices"
              isOneToOne: false
              isSetofReturn: true
            }
          }
      save_invoice_with_sources: {
        Args: {
          p_accept_quote_id?: string
          p_booking_ids?: string[]
          p_damage_id?: string
          p_expected_version?: number
          p_extension_id?: string
          p_invoice: Json
          p_invoice_id?: string
          p_quote_expected_version?: number
        }
        Returns: {
          acuse_pdf_url: string | null
          acuse_xml_url: string | null
          billing_period_end: string | null
          billing_period_start: string | null
          booking_id: string | null
          cancellation_motive: string | null
          cancellation_reason: string | null
          cancellation_requested_at: string | null
          cancellation_status: string
          cancelled_at: string | null
          cfdi_error_message: string | null
          cfdi_pdf_url: string | null
          cfdi_status: string | null
          cfdi_uuid: string | null
          cfdi_xml: string | null
          cfdi_xml_pending: boolean
          cfdi_xml_url: string | null
          created_at: string
          customer_id: string | null
          customer_name: string | null
          due_date: string | null
          e2e_scope: string | null
          facturapi_env: string | null
          facturapi_invoice_id: string | null
          folio: string | null
          forma_pago: string | null
          global_months: string | null
          global_periodicity: string | null
          global_year: number | null
          id: string
          invoice_number: string
          invoice_type: string
          is_e2e: boolean
          issued_at: string
          line_items: NonNullable<Json>
          metodo_pago: string | null
          moneda: string | null
          notes: string | null
          organization_id: string
          paid_at: string | null
          quote_charge_ever_issued: boolean
          quote_charge_tracking_version: number | null
          quote_id: string | null
          receptor_domicilio_fiscal_cp: string | null
          receptor_razon_social: string | null
          receptor_regimen_fiscal: string | null
          receptor_rfc: string | null
          serie: string | null
          stamp_variance: number | null
          stamp_variance_checked_at: string | null
          stamping_attempts: number
          status: string
          substitution_uuid: string | null
          subtotal: number
          tax_amount: number
          tax_rate: number
          tipo_cambio: number | null
          total: number
          updated_at: string
          uso_cfdi: string | null
          version: number
        }[]
        SetofOptions: {
          from: "*"
          to: "invoices"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      save_manual_damage_report: {
        Args: {
          p_customer_id?: string
          p_damage_id?: string
          p_description: string
          p_estimated_cost: number
          p_expected_updated_at?: string
          p_forklift_id: string
        }
        Returns: {
          actual_cost: number | null
          actual_cost_recorded_at: string | null
          actual_cost_source: string | null
          booking_id: string | null
          created_at: string
          customer_id: string | null
          deleted_at: string | null
          deleted_by: string | null
          description: string
          estimated_cost: number | null
          forklift_id: string
          id: string
          inspection_id: string | null
          invoice_id: string | null
          maintenance_log_id: string | null
          organization_id: string | null
          previous_forklift_status: string | null
          repaired_at: string | null
          reported_by: string | null
          status: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "damage_records"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      save_supplier_bank_account: {
        Args: {
          p_account_holder: string
          p_account_id: string
          p_account_number: string
          p_bank_name: string
          p_clabe: string
          p_currency: string
          p_is_primary: boolean
          p_notes: string
          p_supplier_id: string
        }
        Returns: string
      }
      save_supplier_contact: {
        Args: {
          p_contact_id: string
          p_email: string
          p_is_primary: boolean
          p_name: string
          p_notes: string
          p_phone: string
          p_role: string
          p_supplier_id: string
        }
        Returns: string
      }
      set_contract_deposit_status: {
        Args: {
          p_amount?: number
          p_contract_id: string
          p_notes?: string
          p_status: string
        }
        Returns: undefined
      }
      set_contract_deposit_status_checked: {
        Args: {
          p_amount?: number
          p_contract_id: string
          p_expected_updated_at: string
          p_notes?: string
          p_status: string
        }
        Returns: Json
      }
      set_extension_rebill_authorization: {
        Args: { p_authorize: boolean; p_invoice_id: string; p_reason?: string }
        Returns: Json
      }
      share_my_support_report: {
        Args: {
          p_description: string
          p_report: string
          p_request?: string
          p_revision: string
          p_screenshot?: boolean
          p_severity: string
          p_title: string
        }
        Returns: Json
      }
      soft_delete_customer: {
        Args: { p_customer_id: string }
        Returns: undefined
      }
      soft_delete_damage_record: {
        Args: { p_damage_id: string }
        Returns: undefined
      }
      soft_delete_maintenance_log: {
        Args: { p_log_id: string }
        Returns: undefined
      }
      soft_delete_supplier: {
        Args: { p_supplier_id: string }
        Returns: undefined
      }
      stage_bank_statement_chunk: {
        Args: { p_chunk_index: number; p_lines: Json; p_upload_id: string }
        Returns: number
      }
      start_repair_work_order: {
        Args: {
          p_damage_id: string
          p_description?: string
          p_estimated_cost?: number
          p_service_type?: string
        }
        Returns: string
      }
      storage_document_owned_by_other_organization: {
        Args: { p_name: string }
        Returns: boolean
      }
      storage_path_in_current_organization: {
        Args: { p: string; p_require_prefix?: boolean }
        Returns: boolean
      }
      storage_prefix_organization: { Args: { p: string }; Returns: string }
      storage_relative_segments: { Args: { p: string }; Returns: string[] }
      storage_staff_path_in_current_organization: {
        Args: { p: string; p_require_prefix?: boolean }
        Returns: boolean
      }
      support_case_projection: { Args: { p_id: string }; Returns: Json }
      sync_forklift_rental_status: {
        Args: Record<PropertyKey, never>
        Returns: {
          forklift_id: string
          new_status: string
          previous_status: string
        }[]
      }
      sync_invoice_bookings: {
        Args: { p_booking_ids: string[]; p_invoice_id: string }
        Returns: number
      }
      sync_invoice_status: {
        Args: { p_invoice_id: string }
        Returns: undefined
      }
      today_mty: { Args: Record<PropertyKey, never>; Returns: string }
      unassign_forklift_from_sale_quote: {
        Args: { p_assignment_id: string; p_forklift_id: string }
        Returns: undefined
      }
      unmatch_bank_line: { Args: { p_line_id: string }; Returns: undefined }
      update_current_organization_legal_template_overrides: {
        Args: { p_definition_id: string; p_local_overrides: Json }
        Returns: Json
      }
      update_part_inventory_metadata: {
        Args: {
          p_location: string
          p_min_stock_level: number
          p_part_id: string
          p_unit_cost: number
        }
        Returns: {
          catalog_part_id: string | null
          category: string
          created_at: string
          id: string
          is_active: boolean
          location: string | null
          min_stock_level: number
          name: string
          organization_id: string | null
          sku: string | null
          stock_quantity: number
          unit_cost: number
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "parts_inventory"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      update_supplier_bill_details: {
        Args: { p_bill_id: string; p_patch: Json }
        Returns: string
      }
      update_user_role_safe: {
        Args: {
          _new_role: Database["public"]["Enums"]["app_role"]
          _target_user_id: string
        }
        Returns: undefined
      }
      upsert_billing_secret: {
        Args: { p_id?: string; p_live_key?: string; p_test_key?: string }
        Returns: string
      }
      user_in_current_organization: {
        Args: { _user_id: string }
        Returns: boolean
      }
      validate_legal_template_content: {
        Args: { p_content: Json }
        Returns: undefined
      }
      void_completed_delivery: {
        Args: { p_delivery_id: string; p_reason: string }
        Returns: string
      }
      void_return_inspection: {
        Args: { p_inspection_id: string; p_reason: string }
        Returns: string
      }
      withdraw_my_support_report: {
        Args: { p_report: string; p_revision: string }
        Returns: Json
      }
    }
    Enums: {
      app_role:
        | "admin"
        | "dispatcher"
        | "mechanic"
        | "customer"
        | "administrativo"
        | "auditor"
        | "ventas"
      bank_line_status: "unmatched" | "suggested" | "matched" | "ignored"
      expense_category:
        | "renta"
        | "nomina"
        | "software"
        | "depreciacion"
        | "otro"
        | "costo_venta"
        | "caja_chica"
        | "publicidad"
        | "mantenimiento"
        | "refacciones"
        | "combustible"
        | "transporte_logistica"
        | "seguros_equipo"
        | "servicios_publicos"
        | "honorarios"
        | "papeleria"
        | "capacitacion"
        | "comisiones_ventas"
        | "viajes_representacion"
        | "intereses"
        | "comisiones_bancarias"
      payment_intent_status: "pending_review" | "approved" | "rejected"
      supplier_bill_approval_status:
        | "not_required"
        | "pending"
        | "approved"
        | "rejected"
      supplier_bill_status:
        | "draft"
        | "pending"
        | "partial"
        | "paid"
        | "overdue"
        | "cancelled"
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
      app_role: [
        "admin",
        "dispatcher",
        "mechanic",
        "customer",
        "administrativo",
        "auditor",
        "ventas",
      ],
      bank_line_status: ["unmatched", "suggested", "matched", "ignored"],
      expense_category: [
        "renta",
        "nomina",
        "software",
        "depreciacion",
        "otro",
        "costo_venta",
        "caja_chica",
        "publicidad",
        "mantenimiento",
        "refacciones",
        "combustible",
        "transporte_logistica",
        "seguros_equipo",
        "servicios_publicos",
        "honorarios",
        "papeleria",
        "capacitacion",
        "comisiones_ventas",
        "viajes_representacion",
        "intereses",
        "comisiones_bancarias",
      ],
      payment_intent_status: ["pending_review", "approved", "rejected"],
      supplier_bill_approval_status: [
        "not_required",
        "pending",
        "approved",
        "rejected",
      ],
      supplier_bill_status: [
        "draft",
        "pending",
        "partial",
        "paid",
        "overdue",
        "cancelled",
      ],
    },
  },
} as const
