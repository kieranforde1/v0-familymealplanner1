// Generated from the Supabase schema (public). Regenerate after a migration.

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "13.0.5"
  }
  public: {
    Tables: {
      app_settings: {
        Row: { key: string; updated_at: string | null; value: NonNullable<Json> }
        Insert: { key: string; updated_at?: string | null; value: NonNullable<Json> }
        Update: { key?: string; updated_at?: string | null; value?: NonNullable<Json> }
        Relationships: []
      }
      basket_runs: {
        Row: {
          created_at: string | null
          id: string
          items: NonNullable<Json>
          shopping_list_id: string | null
          status: string
          total_pence: number
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          items?: NonNullable<Json>
          shopping_list_id?: string | null
          status?: string
          total_pence?: number
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          items?: NonNullable<Json>
          shopping_list_id?: string | null
          status?: string
          total_pence?: number
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "basket_runs_shopping_list_id_fkey"
            columns: ["shopping_list_id"]
            isOneToOne: false
            referencedRelation: "shopping_lists"
            referencedColumns: ["id"]
          },
        ]
      }
      ingredient_product_links: {
        Row: { created_at: string | null; id: string; ingredient_key: string; product_id: string; status: string }
        Insert: { created_at?: string | null; id?: string; ingredient_key: string; product_id: string; status?: string }
        Update: { created_at?: string | null; id?: string; ingredient_key?: string; product_id?: string; status?: string }
        Relationships: [
          {
            foreignKeyName: "ingredient_product_links_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "ocado_products"
            referencedColumns: ["id"]
          },
        ]
      }
      ingredients: {
        Row: { amount: string; category: string; created_at: string | null; id: string; item: string; recipe_id: string | null }
        Insert: { amount: string; category: string; created_at?: string | null; id?: string; item: string; recipe_id?: string | null }
        Update: { amount?: string; category?: string; created_at?: string | null; id?: string; item?: string; recipe_id?: string | null }
        Relationships: [
          {
            foreignKeyName: "ingredients_recipe_id_fkey"
            columns: ["recipe_id"]
            isOneToOne: false
            referencedRelation: "recipes"
            referencedColumns: ["id"]
          },
        ]
      }
      instructions: {
        Row: { created_at: string | null; id: string; instruction: string; recipe_id: string | null; step_number: number }
        Insert: { created_at?: string | null; id?: string; instruction: string; recipe_id?: string | null; step_number: number }
        Update: { created_at?: string | null; id?: string; instruction?: string; recipe_id?: string | null; step_number?: number }
        Relationships: [
          {
            foreignKeyName: "instructions_recipe_id_fkey"
            columns: ["recipe_id"]
            isOneToOne: false
            referencedRelation: "recipes"
            referencedColumns: ["id"]
          },
        ]
      }
      ocado_products: {
        Row: {
          available: boolean
          created_at: string | null
          id: string
          multibuy_count: number | null
          multibuy_price_pence: number | null
          name: string
          pack_qty: number
          pack_unit: string
          price_pence: number
          sku: string | null
          updated_at: string | null
          url: string | null
        }
        Insert: {
          available?: boolean
          created_at?: string | null
          id?: string
          multibuy_count?: number | null
          multibuy_price_pence?: number | null
          name: string
          pack_qty: number
          pack_unit: string
          price_pence: number
          sku?: string | null
          updated_at?: string | null
          url?: string | null
        }
        Update: {
          available?: boolean
          created_at?: string | null
          id?: string
          multibuy_count?: number | null
          multibuy_price_pence?: number | null
          name?: string
          pack_qty?: number
          pack_unit?: string
          price_pence?: number
          sku?: string | null
          updated_at?: string | null
          url?: string | null
        }
        Relationships: []
      }
      ocado_emails: {
        Row: {
          message_id: string
          kind: string
          sent_at: string
          delivery_date: string | null
          status: string
          error: string | null
          created_at: string | null
        }
        Insert: {
          message_id: string
          kind: string
          sent_at: string
          delivery_date?: string | null
          status: string
          error?: string | null
          created_at?: string | null
        }
        Update: {
          message_id?: string
          kind?: string
          sent_at?: string
          delivery_date?: string | null
          status?: string
          error?: string | null
          created_at?: string | null
        }
        Relationships: []
      }
      ocado_order_lines: {
        Row: {
          id: string
          order_id: string
          product_name: string
          quantity: number
          price_pence: number
          substitute: boolean
          use_by: string | null
          storage: string | null
          created_at: string | null
        }
        Insert: {
          id?: string
          order_id: string
          product_name: string
          quantity: number
          price_pence?: number
          substitute?: boolean
          use_by?: string | null
          storage?: string | null
          created_at?: string | null
        }
        Update: {
          id?: string
          order_id?: string
          product_name?: string
          quantity?: number
          price_pence?: number
          substitute?: boolean
          use_by?: string | null
          storage?: string | null
          created_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ocado_order_lines_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "ocado_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      ocado_order_returns: {
        Row: {
          id: string
          order_id: string
          product_name: string
          quantity: number
          unit_price_pence: number
        }
        Insert: {
          id?: string
          order_id: string
          product_name: string
          quantity: number
          unit_price_pence?: number
        }
        Update: {
          id?: string
          order_id?: string
          product_name?: string
          quantity?: number
          unit_price_pence?: number
        }
        Relationships: [
          {
            foreignKeyName: "ocado_order_returns_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "ocado_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      ocado_orders: {
        Row: {
          id: string
          delivery_date: string
          order_no: string | null
          confirmation_ref: string | null
          slot: string | null
          source: string
          store: string
          status: string
          subtotal_pence: number | null
          savings_pence: number | null
          total_pence: number | null
          final_total_pence: number | null
          lines_email_at: string | null
          created_at: string | null
          updated_at: string | null
        }
        Insert: {
          id?: string
          delivery_date: string
          order_no?: string | null
          confirmation_ref?: string | null
          slot?: string | null
          source?: string
          store?: string
          status?: string
          subtotal_pence?: number | null
          savings_pence?: number | null
          total_pence?: number | null
          final_total_pence?: number | null
          lines_email_at?: string | null
          created_at?: string | null
          updated_at?: string | null
        }
        Update: {
          id?: string
          delivery_date?: string
          order_no?: string | null
          confirmation_ref?: string | null
          slot?: string | null
          source?: string
          store?: string
          status?: string
          subtotal_pence?: number | null
          savings_pence?: number | null
          total_pence?: number | null
          final_total_pence?: number | null
          lines_email_at?: string | null
          created_at?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      product_profiles: {
        Row: {
          product_name: string
          ingredient_key: string | null
          category: string
          storage: string
          life_days: number | null
          pack_qty: number | null
          pack_unit: string | null
          brand: string | null
          own_label: boolean
          source: string
          updated_at: string | null
        }
        Insert: {
          product_name: string
          ingredient_key?: string | null
          category: string
          storage: string
          life_days?: number | null
          pack_qty?: number | null
          pack_unit?: string | null
          brand?: string | null
          own_label?: boolean
          source?: string
          updated_at?: string | null
        }
        Update: {
          product_name?: string
          ingredient_key?: string | null
          category?: string
          storage?: string
          life_days?: number | null
          pack_qty?: number | null
          pack_unit?: string | null
          brand?: string | null
          own_label?: boolean
          source?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      stock_items: {
        Row: {
          id: string
          order_id: string | null
          product_name: string
          ingredient_key: string | null
          quantity: number
          arrived_on: string
          use_by: string | null
          storage: string
          frozen: boolean
          frozen_on: string | null
          recipe_id: string | null
          status: string
          edited: boolean
          finished_at: string | null
          created_at: string | null
        }
        Insert: {
          id?: string
          order_id?: string | null
          product_name: string
          ingredient_key?: string | null
          quantity?: number
          arrived_on: string
          use_by?: string | null
          storage?: string
          frozen?: boolean
          frozen_on?: string | null
          recipe_id?: string | null
          status?: string
          edited?: boolean
          finished_at?: string | null
          created_at?: string | null
        }
        Update: {
          id?: string
          order_id?: string | null
          product_name?: string
          ingredient_key?: string | null
          quantity?: number
          arrived_on?: string
          use_by?: string | null
          storage?: string
          frozen?: boolean
          frozen_on?: string | null
          recipe_id?: string | null
          status?: string
          edited?: boolean
          finished_at?: string | null
          created_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stock_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "ocado_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      pantry_items: {
        Row: { created_at: string | null; id: string; item: string; qty: number | null; unit: string | null; user_id: string | null }
        Insert: { created_at?: string | null; id?: string; item: string; qty?: number | null; unit?: string | null; user_id?: string | null }
        Update: { created_at?: string | null; id?: string; item?: string; qty?: number | null; unit?: string | null; user_id?: string | null }
        Relationships: []
      }
      recipe_versions: {
        Row: { created_at: string | null; id: string; recipe_id: string; snapshot: NonNullable<Json> }
        Insert: { created_at?: string | null; id?: string; recipe_id: string; snapshot: NonNullable<Json> }
        Update: { created_at?: string | null; id?: string; recipe_id?: string; snapshot?: NonNullable<Json> }
        Relationships: [
          {
            foreignKeyName: "recipe_versions_recipe_id_fkey"
            columns: ["recipe_id"]
            isOneToOne: false
            referencedRelation: "recipes"
            referencedColumns: ["id"]
          },
        ]
      }
      recipes: {
        Row: {
          calories_per_portion: number | null
          cooking_time: number
          created_at: string | null
          id: string
          image: string | null
          meal_types: string[]
          name: string
          rating: number | null
          servings: number
          times_planned: number | null
          updated_at: string | null
          user_id: string | null
        }
        Insert: {
          calories_per_portion?: number | null
          cooking_time: number
          created_at?: string | null
          id?: string
          image?: string | null
          meal_types?: string[]
          name: string
          rating?: number | null
          servings?: number
          times_planned?: number | null
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          calories_per_portion?: number | null
          cooking_time?: number
          created_at?: string | null
          id?: string
          image?: string | null
          meal_types?: string[]
          name?: string
          rating?: number | null
          servings?: number
          times_planned?: number | null
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      shopping_list_recipes: {
        Row: {
          cooked_at: string | null
          created_at: string | null
          from_freezer: boolean
          id: string
          meal_slot: string
          times: number
          portions: number | null
          recipe_id: string | null
          shopping_list_id: string | null
          use_by_date: string | null
        }
        Insert: {
          cooked_at?: string | null
          created_at?: string | null
          from_freezer?: boolean
          id?: string
          meal_slot?: string
          times?: number
          portions?: number | null
          recipe_id?: string | null
          shopping_list_id?: string | null
          use_by_date?: string | null
        }
        Update: {
          cooked_at?: string | null
          created_at?: string | null
          from_freezer?: boolean
          id?: string
          meal_slot?: string
          times?: number
          portions?: number | null
          recipe_id?: string | null
          shopping_list_id?: string | null
          use_by_date?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "shopping_list_recipes_recipe_id_fkey"
            columns: ["recipe_id"]
            isOneToOne: false
            referencedRelation: "recipes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shopping_list_recipes_shopping_list_id_fkey"
            columns: ["shopping_list_id"]
            isOneToOne: false
            referencedRelation: "shopping_lists"
            referencedColumns: ["id"]
          },
        ]
      }
      shopping_lists: {
        Row: {
          created_at: string | null
          id: string
          in_cart: string[]
          name: string
          shopped: boolean | null
          updated_at: string | null
          user_id: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          in_cart?: string[]
          name: string
          shopped?: boolean | null
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          in_cart?: string[]
          name?: string
          shopped?: boolean | null
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      weekly_picks: {
        Row: { created_at: string | null; id: string; recipe_id: string | null; user_id: string | null; week_start: string }
        Insert: { created_at?: string | null; id?: string; recipe_id?: string | null; user_id?: string | null; week_start: string }
        Update: { created_at?: string | null; id?: string; recipe_id?: string | null; user_id?: string | null; week_start?: string }
        Relationships: [
          {
            foreignKeyName: "weekly_picks_recipe_id_fkey"
            columns: ["recipe_id"]
            isOneToOne: false
            referencedRelation: "recipes"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: { [_ in never]: never }
    Functions: { [_ in never]: never }
    Enums: { [_ in never]: never }
    CompositeTypes: { [_ in never]: never }
  }
}

export type TableName = keyof Database["public"]["Tables"]
export type Row<T extends TableName> = Database["public"]["Tables"][T]["Row"]
export type TablesInsert<T extends TableName> = Database["public"]["Tables"][T]["Insert"]
