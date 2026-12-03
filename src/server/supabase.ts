import { createClient } from '@supabase/supabase-js';

interface Database {
  public: {
    Tables: {
      stations: {
        Row: {
          id: string;
          name: string;
          exit_label: string;
          line: string;
          neighborhood: string | null;
          lat: number | null;
          lng: number | null;
          created_at: string;
        };
        Insert: {
          id: string;
          name: string;
          exit_label: string;
          line: string;
          neighborhood?: string | null;
          lat?: number | null;
          lng?: number | null;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['stations']['Insert']>;
        Relationships: [];
      };
      audits: {
        Row: {
          id: string;
          station_id: string | null;
          station_name: string;
          exit_label: string;
          line: string;
          video_path: string;
          lat: number | null;
          lng: number | null;
          walkability_score: number;
          summary: string;
          focus_areas: string[];
          notes: string;
          recorded_at: string;
          created_at: string;
          status: string;
        };
        Insert: {
          id?: string;
          station_id?: string | null;
          station_name: string;
          exit_label: string;
          line: string;
          video_path: string;
          lat?: number | null;
          lng?: number | null;
          walkability_score: number;
          summary: string;
          focus_areas?: string[];
          notes?: string;
          recorded_at?: string;
          created_at?: string;
          status?: string;
        };
        Update: Partial<Database['public']['Tables']['audits']['Insert']>;
        Relationships: [
          {
            foreignKeyName: 'audits_station_id_fkey';
            columns: ['station_id'];
            isOneToOne: false;
            referencedRelation: 'stations';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'hazards_audit_id_fkey';
            columns: ['id'];
            isOneToOne: false;
            referencedRelation: 'hazards';
            referencedColumns: ['audit_id'];
          },
        ];
      };
      hazards: {
        Row: {
          id: string;
          audit_id: string;
          type: string;
          severity: number;
          timestamp_sec: number;
          description: string;
          affects: string[];
          lat: number | null;
          lng: number | null;
          confirmations: number;
          status: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          audit_id: string;
          type: string;
          severity: number;
          timestamp_sec: number;
          description: string;
          affects?: string[];
          lat?: number | null;
          lng?: number | null;
          confirmations?: number;
          status?: string;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['hazards']['Insert']>;
        Relationships: [
          {
            foreignKeyName: 'hazards_audit_id_fkey';
            columns: ['audit_id'];
            isOneToOne: false;
            referencedRelation: 'audits';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}

let client: ReturnType<typeof createClient<Database>> | null | undefined;

export function getSupabaseClient(): ReturnType<typeof createClient<Database>> | null {
  if (client !== undefined) return client;

  const url = process.env.SUPABASE_URL?.trim();
  const secretKey = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!url || !secretKey) {
    client = null;
    return client;
  }

  client = createClient<Database>(url, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });
  return client;
}
