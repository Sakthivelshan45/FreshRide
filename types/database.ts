export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export interface Database {
  public: {
    Tables: {
      products: {
        Row: {
          id: string
          name: string
          slug: string
          description: string | null
          short_description: string | null
          is_active: boolean
          created_at: string
          updated_at: string
          category: string | null
          feature_tags: string[]
          product_content: Json | null
          hsn_code: string | null
          gst_rate_bps: number | null
        }
        Insert: {
          id?: string
          name: string
          slug: string
          description?: string | null
          short_description?: string | null
          is_active?: boolean
          created_at?: string
          updated_at?: string
          category?: string | null
          feature_tags?: string[]
          product_content?: Json | null
          hsn_code?: string | null
          gst_rate_bps?: number | null
        }
        Update: Partial<Database['public']['Tables']['products']['Insert']>
        Relationships: []
      }
      product_variants: {
        Row: {
          id: string
          product_id: string
          name: string
          sku: string | null
          price: number
          compare_price: number | null
          pack_quantity: number
          stock: number
          is_active: boolean
          sort_order: number
          image_url: string | null
          hover_image_url: string | null
          low_stock_threshold: number | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          product_id: string
          name: string
          sku?: string | null
          price: number
          compare_price?: number | null
          pack_quantity?: number
          stock?: number
          is_active?: boolean
          sort_order?: number
          image_url?: string | null
          hover_image_url?: string | null
          low_stock_threshold?: number | null
          created_at?: string
          updated_at?: string
        }
        Update: Partial<Database['public']['Tables']['product_variants']['Insert']>
        Relationships: [
          {
            foreignKeyName: 'product_variants_product_id_fkey'
            columns: ['product_id']
            isOneToOne: false
            referencedRelation: 'products'
            referencedColumns: ['id']
          },
        ]
      }
      product_variant_costs: {
        Row: {
          variant_id: string
          cost_price: number
          updated_at: string
        }
        Insert: {
          variant_id: string
          cost_price: number
          updated_at?: string
        }
        Update: {
          variant_id?: string
          cost_price?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'product_variant_costs_variant_id_fkey'
            columns: ['variant_id']
            isOneToOne: true
            referencedRelation: 'product_variants'
            referencedColumns: ['id']
          },
        ]
      }
      product_images: {
        Row: {
          id: string
          product_id: string
          url: string
          alt: string | null
          sort_order: number
          is_primary: boolean
          created_at: string
        }
        Insert: Omit<Database['public']['Tables']['product_images']['Row'], 'id' | 'created_at'>
        Update: Partial<Database['public']['Tables']['product_images']['Insert']>
        Relationships: [
          {
            foreignKeyName: 'product_images_product_id_fkey'
            columns: ['product_id']
            isOneToOne: false
            referencedRelation: 'products'
            referencedColumns: ['id']
          },
        ]
      }
      service_pincodes: {
        Row: {
          pincode: string
          min_days: number
          max_days: number
          active: boolean
        }
        Insert: {
          pincode: string
          min_days: number
          max_days: number
          active?: boolean
        }
        Update: Partial<Database['public']['Tables']['service_pincodes']['Insert']>
        Relationships: []
      }
      pincode_geo: {
        Row: {
          pincode: string
          city: string | null
          district: string | null
          state: string
          lat: number
          lng: number
        }
        Insert: {
          pincode: string
          city?: string | null
          district?: string | null
          state: string
          lat: number
          lng: number
        }
        Update: Partial<Database['public']['Tables']['pincode_geo']['Insert']>
        Relationships: []
      }
      profiles: {
        Row: {
          id: string
          full_name: string | null
          phone: string | null
          avatar_path: string | null
          is_admin: boolean
          is_active: boolean
          admin_role: 'owner' | 'staff' | null
          gstin: string | null
          customer_tags: string[] | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id: string
          full_name?: string | null
          phone?: string | null
          avatar_path?: string | null
          is_admin?: boolean
          is_active?: boolean
          admin_role?: 'owner' | 'staff' | null
          gstin?: string | null
          customer_tags?: string[] | null
          created_at?: string
          updated_at?: string
        }
        Update: Partial<Database['public']['Tables']['profiles']['Insert']>
        Relationships: []
      }
      addresses: {
        Row: {
          id: string
          user_id: string | null
          name: string
          line1: string
          line2: string | null
          city: string
          state: string
          pincode: string
          phone: string | null
          is_default: boolean
          created_at: string
        }
        Insert: Omit<Database['public']['Tables']['addresses']['Row'], 'id' | 'created_at'>
        Update: Partial<Database['public']['Tables']['addresses']['Insert']>
        Relationships: []
      }
      carts: {
        Row: {
          id: string
          user_id: string | null
          session_id: string | null
          created_at: string
          updated_at: string
        }
        Insert: Omit<Database['public']['Tables']['carts']['Row'], 'id' | 'created_at' | 'updated_at'>
        Update: Partial<Database['public']['Tables']['carts']['Insert']>
        Relationships: []
      }
      cart_items: {
        Row: {
          id: string
          cart_id: string
          variant_id: string
          quantity: number
          created_at: string
        }
        Insert: Omit<Database['public']['Tables']['cart_items']['Row'], 'id' | 'created_at'>
        Update: Partial<Database['public']['Tables']['cart_items']['Insert']>
        Relationships: []
      }
      orders: {
        Row: {
          id: string
          order_number: string
          user_id: string | null
          customer_name: string
          customer_email: string
          customer_phone: string
          shipping_address: Json
          status: 'created' | 'paid' | 'failed'
          fulfillment_status: 'pending' | 'confirmed' | 'processing' | 'shipped' | 'delivered' | 'cancelled' | 'refunded'
          payment_method: 'razorpay' | 'cod'
          subtotal: number
          discount: number
          shipping: number
          total: number
          notes: string | null
          tracking_number: string | null
          buyer_gstin: string | null
          buyer_business_name: string | null
          courier_name: string | null
          tracking_url: string | null
          shipped_at: string | null
          estimated_delivery_at: string | null
          delivered_at: string | null
          razorpay_order_id: string | null
          razorpay_payment_id: string | null
          amount: number
          currency: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          order_number: string
          user_id?: string | null
          customer_name: string
          customer_email: string
          customer_phone: string
          shipping_address: Json
          status?: Database['public']['Tables']['orders']['Row']['status']
          fulfillment_status?: Database['public']['Tables']['orders']['Row']['fulfillment_status']
          payment_method?: Database['public']['Tables']['orders']['Row']['payment_method']
          subtotal: number
          discount?: number
          shipping?: number
          total: number
          notes?: string | null
          tracking_number?: string | null
          buyer_gstin?: string | null
          buyer_business_name?: string | null
          courier_name?: string | null
          tracking_url?: string | null
          shipped_at?: string | null
          estimated_delivery_at?: string | null
          delivered_at?: string | null
          razorpay_order_id?: string | null
          razorpay_payment_id?: string | null
          amount: number
          currency?: string
        }
        Update: Partial<Database['public']['Tables']['orders']['Insert']> & {
          updated_at?: string
        }
        Relationships: []
      }
      order_items: {
        Row: {
          id: string
          order_id: string
          variant_id: string | null
          product_name: string | null
          variant_name: string
          quantity: number
          unit_price: number
          total_price: number
        }
        Insert: Omit<Database['public']['Tables']['order_items']['Row'], 'id' | 'product_name'> & {
          product_name?: string | null
        }
        Update: Partial<Database['public']['Tables']['order_items']['Insert']>
        Relationships: [
          {
            foreignKeyName: 'order_items_order_id_fkey'
            columns: ['order_id']
            isOneToOne: false
            referencedRelation: 'orders'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'order_items_variant_id_fkey'
            columns: ['variant_id']
            isOneToOne: false
            referencedRelation: 'product_variants'
            referencedColumns: ['id']
          },
        ]
      }
      payments: {
        Row: {
          id: string
          order_id: string
          razorpay_order_id: string | null
          razorpay_payment_id: string | null
          razorpay_signature: string | null
          amount: number
          status: 'pending' | 'paid' | 'failed' | 'refunded'
          created_at: string
        }
        Insert: {
          id?: string
          order_id: string
          razorpay_order_id?: string | null
          razorpay_payment_id?: string | null
          razorpay_signature?: string | null
          amount: number
          status?: Database['public']['Tables']['payments']['Row']['status']
        }
        Update: Partial<Omit<Database['public']['Tables']['payments']['Row'], 'id' | 'created_at'>>
        Relationships: [
          {
            foreignKeyName: 'payments_order_id_fkey'
            columns: ['order_id']
            isOneToOne: false
            referencedRelation: 'orders'
            referencedColumns: ['id']
          },
        ]
      }
      business_enquiries: {
        Row: {
          id: string
          company_name: string
          contact_person: string
          email: string
          phone: string
          business_type: string
          quantity: string
          location: string
          requirements: string | null
          status: 'new' | 'contacted' | 'quoted' | 'won' | 'lost' | 'converted' | 'closed'
          buyer_gstin: string | null
          follow_up_at: string | null
          admin_notes: string | null
          quote_number: string | null
          created_at: string
        }
        Insert: Omit<Database['public']['Tables']['business_enquiries']['Row'], 'id' | 'created_at' | 'buyer_gstin' | 'follow_up_at' | 'admin_notes' | 'quote_number'> & {
          buyer_gstin?: string | null
          follow_up_at?: string | null
          admin_notes?: string | null
          quote_number?: string | null
        }
        Update: Partial<Database['public']['Tables']['business_enquiries']['Insert']>
        Relationships: []
      }
      gst_settings: {
        Row: {
          id: boolean
          legal_business_name: string | null
          trade_name: string | null
          gstin: string | null
          pan: string | null
          registered_address: string | null
          state_code: string | null
          state_name: string | null
          phone: string | null
          email: string | null
          logo_path: string | null
          bank_details: Json | null
          invoice_prefix: string
          credit_note_prefix: string
          terms: string | null
          notes: string | null
          authorised_signatory_name: string | null
          product_prices_include_gst: boolean
          shipping_gst_rate_bps: number | null
          shipping_prices_include_gst: boolean
          shipping_hsn_code: string | null
          updated_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: boolean
          legal_business_name?: string | null
          trade_name?: string | null
          gstin?: string | null
          pan?: string | null
          registered_address?: string | null
          state_code?: string | null
          state_name?: string | null
          phone?: string | null
          email?: string | null
          logo_path?: string | null
          bank_details?: Json | null
          invoice_prefix?: string
          credit_note_prefix?: string
          terms?: string | null
          notes?: string | null
          authorised_signatory_name?: string | null
          product_prices_include_gst?: boolean
          shipping_gst_rate_bps?: number | null
          shipping_prices_include_gst?: boolean
          shipping_hsn_code?: string | null
          updated_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: Partial<Database['public']['Tables']['gst_settings']['Insert']>
        Relationships: []
      }
      business_settings: {
        Row: {
          id: boolean
          store_name: string | null
          shipping_rates: Json | null
          notification_email: string | null
          whatsapp_number: string | null
          updated_by: string | null
          updated_at: string
        }
        Insert: {
          id?: boolean
          store_name?: string | null
          shipping_rates?: Json | null
          notification_email?: string | null
          whatsapp_number?: string | null
          updated_by?: string | null
          updated_at?: string
        }
        Update: Partial<Database['public']['Tables']['business_settings']['Insert']>
        Relationships: []
      }
      invoice_sequences: {
        Row: { financial_year: string; document_type: 'invoice' | 'credit_note'; last_number: number }
        Insert: { financial_year: string; document_type: 'invoice' | 'credit_note'; last_number: number }
        Update: Partial<Database['public']['Tables']['invoice_sequences']['Insert']>
        Relationships: []
      }
      invoices: {
        Row: {
          id: string
          order_id: string
          invoice_number: string
          financial_year: string
          issued_at: string
          place_of_supply_state_code: string
          seller_snapshot: Json
          buyer_snapshot: Json
          subtotal_paise: number
          discount_paise: number
          shipping_paise: number
          taxable_value_paise: number
          cgst_paise: number
          sgst_paise: number
          igst_paise: number
          total_tax_paise: number
          total_paise: number
          total_in_words: string
          created_by: string | null
          created_at: string
        }
        Insert: Omit<Database['public']['Tables']['invoices']['Row'], 'id' | 'issued_at' | 'created_at'>
        Update: Partial<Database['public']['Tables']['invoices']['Insert']>
        Relationships: []
      }
      invoice_lines: {
        Row: {
          id: string
          invoice_id: string
          line_number: number
          line_type: 'product' | 'shipping'
          description: string
          hsn_code: string | null
          quantity: number
          unit_price_paise: number
          taxable_value_paise: number
          gst_rate_bps: number
          cgst_paise: number
          sgst_paise: number
          igst_paise: number
          total_paise: number
        }
        Insert: Omit<Database['public']['Tables']['invoice_lines']['Row'], 'id'>
        Update: Partial<Database['public']['Tables']['invoice_lines']['Insert']>
        Relationships: []
      }
      refunds: {
        Row: {
          id: string
          order_id: string
          amount_paise: number
          reason: string
          status: 'requested' | 'approved' | 'refunded' | 'rejected'
          refund_type: 'refund' | 'cancellation'
          requested_by: string | null
          approved_by: string | null
          rejected_by: string | null
          processed_at: string | null
          credit_note_id: string | null
          payment_reference: string | null
          created_at: string
          updated_at: string
        }
        Insert: Omit<Database['public']['Tables']['refunds']['Row'], 'id' | 'created_at' | 'updated_at' | 'payment_reference'> & {
          payment_reference?: string | null
        }
        Update: Partial<Database['public']['Tables']['refunds']['Insert']> & { updated_at?: string }
        Relationships: []
      }
      credit_notes: {
        Row: {
          id: string
          invoice_id: string
          refund_id: string
          credit_note_number: string
          financial_year: string
          issued_at: string
          reason: string
          seller_snapshot: Json
          buyer_snapshot: Json
          taxable_value_paise: number
          cgst_paise: number
          sgst_paise: number
          igst_paise: number
          total_tax_paise: number
          total_paise: number
          total_in_words: string
          created_by: string | null
          created_at: string
        }
        Insert: Omit<Database['public']['Tables']['credit_notes']['Row'], 'id' | 'issued_at' | 'created_at'>
        Update: Partial<Database['public']['Tables']['credit_notes']['Insert']>
        Relationships: []
      }
      credit_note_lines: {
        Row: {
          id: string
          credit_note_id: string
          line_number: number
          description: string
          hsn_code: string | null
          quantity: number
          taxable_value_paise: number
          gst_rate_bps: number
          cgst_paise: number
          sgst_paise: number
          igst_paise: number
          total_paise: number
        }
        Insert: Omit<Database['public']['Tables']['credit_note_lines']['Row'], 'id'>
        Update: Partial<Database['public']['Tables']['credit_note_lines']['Insert']>
        Relationships: []
      }
      quotes: {
        Row: {
          id: string
          enquiry_id: string
          quote_number: string
          quote_data: Json
          subtotal_paise: number
          total_tax_paise: number
          total_paise: number
          valid_until: string | null
          created_by: string | null
          created_at: string
          status: 'draft' | 'sent' | 'accepted' | 'rejected' | 'expired'
          updated_at: string
        }
        Insert: Omit<Database['public']['Tables']['quotes']['Row'], 'id' | 'created_at' | 'updated_at' | 'status'> & {
          status?: Database['public']['Tables']['quotes']['Row']['status']
        }
        Update: Partial<Database['public']['Tables']['quotes']['Row']>
        Relationships: []
      }
      admin_activity_log: {
        Row: {
          id: number
          actor_id: string | null
          action: string
          entity_type: string
          entity_id: string | null
          details: Json
          created_at: string
        }
        Insert: {
          id?: number
          actor_id?: string | null
          action: string
          entity_type: string
          entity_id?: string | null
          details?: Json
          created_at?: string
        }
        Update: Partial<Database['public']['Tables']['admin_activity_log']['Insert']>
        Relationships: []
      }
      stock_movements: {
        Row: {
          id: string
          variant_id: string
          delta: number
          qty_before: number
          qty_after: number
          reason: 'opening_balance' | 'restock' | 'damaged' | 'returned' | 'correction' | 'sample' | 'order_confirmed' | 'order_cancelled' | 'return_restocked'
          note: string | null
          order_id: string | null
          created_by: string | null
          created_at: string
        }
        Insert: {
          id?: string
          variant_id: string
          delta: number
          qty_before: number
          qty_after: number
          reason: Database['public']['Tables']['stock_movements']['Row']['reason']
          note?: string | null
          order_id?: string | null
          created_by?: string | null
          created_at?: string
        }
        Update: Partial<Omit<Database['public']['Tables']['stock_movements']['Insert'], 'id' | 'variant_id'>>
        Relationships: [
          {
            foreignKeyName: 'stock_movements_variant_id_fkey'
            columns: ['variant_id']
            isOneToOne: false
            referencedRelation: 'product_variants'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'stock_movements_order_id_fkey'
            columns: ['order_id']
            isOneToOne: false
            referencedRelation: 'orders'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'stock_movements_created_by_fkey'
            columns: ['created_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      admin_notifications: {
        Row: {
          id: number
          recipient_id: string
          kind: 'new_order' | 'new_enquiry' | 'low_stock' | 'failed_payment' | 'refund_request'
          title: string
          message: string
          href: string | null
          is_read: boolean
          created_at: string
        }
        Insert: {
          id?: number
          recipient_id: string
          kind: Database['public']['Tables']['admin_notifications']['Row']['kind']
          title: string
          message: string
          href?: string | null
          is_read?: boolean
          created_at?: string
        }
        Update: Partial<Database['public']['Tables']['admin_notifications']['Insert']>
        Relationships: []
      }
      direct_messages: {
        Row: {
          id: string
          sender_id: string
          recipient_id: string
          sender_name: string
          body: string
          created_at: string
          read_at: string | null
        }
        Insert: {
          id?: string
          sender_id?: string
          recipient_id: string
          sender_name?: string
          body: string
          created_at?: string
          read_at?: string | null
        }
        Update: {
          read_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'direct_messages_sender_id_fkey'
            columns: ['sender_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'direct_messages_recipient_id_fkey'
            columns: ['recipient_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      testimonials: {
        Row: {
          id: string
          name: string
          role: string | null
          content: string
          rating: number
          is_active: boolean
          is_demo: boolean
          created_at: string
        }
        Insert: Omit<Database['public']['Tables']['testimonials']['Row'], 'id' | 'created_at'>
        Update: Partial<Database['public']['Tables']['testimonials']['Insert']>
        Relationships: []
      }
      faqs: {
        Row: {
          id: string
          question: string
          answer: string
          sort_order: number
          is_active: boolean
          created_at: string
        }
        Insert: Omit<Database['public']['Tables']['faqs']['Row'], 'id' | 'created_at'>
        Update: Partial<Database['public']['Tables']['faqs']['Insert']>
        Relationships: []
      }
      site_settings: {
        Row: {
          key: string
          value: string
          updated_at: string
        }
        Insert: { key: string; value: string; updated_at?: string }
        Update: { value?: string; updated_at?: string }
        Relationships: []
      }
      coupons: {
        Row: {
          id: string
          code: string
          type: 'percent' | 'fixed'
          value: number
          min_order: number | null
          max_uses: number | null
          used_count: number
          is_active: boolean
          expires_at: string | null
          created_at: string
        }
        Insert: Omit<Database['public']['Tables']['coupons']['Row'], 'id' | 'created_at' | 'used_count'>
        Update: Partial<Omit<Database['public']['Tables']['coupons']['Row'], 'id' | 'created_at'>>
        Relationships: []
      }
    }
    Views: {
      admin_inventory_variant_stock: {
        Row: {
          variant_id: string
          product_id: string
          product_name: string
          variant_name: string
          sku: string | null
          image_url: string | null
          price: number
          stock_updated_at: string
          available: number
          committed: number
          on_hand: number
          pending_demand: number
          reorder_at: number
          status: 'out' | 'low' | 'in_stock'
          pending_demand_warning: boolean
        }
        Relationships: []
      }
      admin_inventory_daily_movements: {
        Row: {
          movement_date: string
          movement_count: number
          units_moved: number
          net_change: number
        }
        Relationships: []
      }
      admin_inventory_top_movers_30d: {
        Row: {
          variant_id: string
          product_id: string
          product_name: string
          variant_name: string
          sku: string | null
          units_moved: number
        }
        Relationships: []
      }
      admin_inventory_unrestored_cancellations: {
        Row: {
          order_id: string
          order_number: string
          customer_name: string
          cancelled_at: string
          variant_id: string | null
          product_name: string
          variant_name: string
          sku: string | null
          quantity: number
        }
        Relationships: []
      }
      admin_sales_map_orders: {
        Row: {
          id: string
          created_at: string
          city: string | null
          district: string | null
          state: string | null
          lat: number | null
          lng: number | null
          total_amount: number
          units: number
          order_type: 'B2B' | 'B2C'
          products: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      is_team_member: {
        Args: { p_uid: string }
        Returns: boolean
      }
      current_admin_role: {
        Args: Record<string, never>
        Returns: string | null
      }
      confirm_order_and_decrement_stock: {
        Args: { p_order_id: string; p_actor_id: string }
        Returns: string
      }
      admin_mark_cod_order_paid: {
        Args: { p_order_id: string; p_actor_id: string }
        Returns: string
      }
      adjust_stock: {
        Args: {
          p_variant_id: string
          p_delta: number
          p_reason: 'restock' | 'damaged' | 'returned' | 'correction' | 'sample'
          p_note?: string | null
          p_order_id?: string | null
        }
        Returns: number
      }
      consume_service_pincode_lookup: {
        Args: { p_identifier: string }
        Returns: boolean
      }
      approve_cancellation_and_restore_stock: {
        Args: { p_refund_id: string; p_admin_id: string }
        Returns: string
      }
      change_admin_account: {
        Args: {
          p_actor_id: string
          p_target_id: string
          p_expected_role: string
          p_expected_is_active: boolean
          p_new_role: string
          p_new_is_active: boolean
        }
        Returns: {
          outcome: string
          updated_admin_role: string | null
          updated_is_active: boolean | null
          previous_admin_role: string | null
          previous_is_active: boolean | null
          affected_admin_name: string | null
          affected_admin_email: string | null
        }[]
      }
      grant_admin_access: {
        Args: { p_actor_id: string; p_target_id: string; p_new_role: string }
        Returns: {
          outcome: string
          updated_admin_role: string | null
          updated_is_active: boolean | null
          affected_admin_name: string | null
          affected_admin_email: string | null
        }[]
      }
      issue_gst_invoice: {
        Args: { p_order_id: string; p_issue_date: string; p_prefix: string; p_data: Json; p_created_by: string }
        Returns: { invoice_id: string; invoice_number: string }[]
      }
      create_b2b_quote: {
        Args: {
          p_enquiry_id: string
          p_created_by: string
          p_quote_data: Json
          p_subtotal_paise: number
          p_total_tax_paise: number
          p_total_paise: number
          p_valid_until: string
        }
        Returns: { quote_id: string; quote_number: string }[]
      }
      issue_gst_credit_note: {
        Args: { p_refund_id: string; p_issue_date: string; p_prefix: string; p_data: Json; p_created_by: string }
        Returns: { issued_credit_note_id: string; credit_note_number: string }[]
      }
      issue_gst_credit_note_after_manual_refund: {
        Args: {
          p_refund_id: string
          p_issue_date: string
          p_prefix: string
          p_data: Json
          p_created_by: string
          p_payment_reference: string
        }
        Returns: { issued_credit_note_id: string; credit_note_number: string }[]
      }
      request_order_refund: {
        Args: { p_order_id: string; p_amount_paise: number; p_reason: string; p_requested_by: string }
        Returns: string
      }
      request_customer_order_refund: {
        Args: { p_order_id: string; p_customer_id: string; p_reason: string }
        Returns: string
      }
      cancel_order_and_request_refund: {
        Args: { p_order_id: string; p_customer_id: string; p_reason?: string | null }
        Returns: { refund_id: string | null }[]
      }
      complete_refund_without_credit_note: {
        Args: { p_refund_id: string; p_payment_reference: string; p_created_by: string }
        Returns: string
      }
    }
    Enums: Record<string, never>
  }
}

// Convenience types
export type Product = Database['public']['Tables']['products']['Row']
export type ProductVariant = Database['public']['Tables']['product_variants']['Row']
export type ProductImage = Database['public']['Tables']['product_images']['Row']
export type Profile = Database['public']['Tables']['profiles']['Row']
export type Address = Database['public']['Tables']['addresses']['Row']
export type Cart = Database['public']['Tables']['carts']['Row']
export type CartItem = Database['public']['Tables']['cart_items']['Row']
export type Order = Database['public']['Tables']['orders']['Row']
export type OrderItem = Database['public']['Tables']['order_items']['Row']
export type StockMovement = Database['public']['Tables']['stock_movements']['Row']
export type Payment = Database['public']['Tables']['payments']['Row']
export type BusinessEnquiry = Database['public']['Tables']['business_enquiries']['Row']
export type Testimonial = Database['public']['Tables']['testimonials']['Row']
export type FAQ = Database['public']['Tables']['faqs']['Row']
export type SiteSetting = Database['public']['Tables']['site_settings']['Row']
export type Coupon = Database['public']['Tables']['coupons']['Row']

// Extended types with joins
export type ProductVariantWithProduct = ProductVariant & {
  product: Product
  images: ProductImage[]
}

export type CartItemWithVariant = CartItem & {
  variant: ProductVariant & {
    product: Product
    images: ProductImage[]
  }
}

export type OrderWithItems = Order & {
  order_items: (OrderItem & { variant: ProductVariant & { product: Product } })[]
  payments: Payment[]
}
