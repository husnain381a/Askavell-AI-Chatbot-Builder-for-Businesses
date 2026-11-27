// Generated from the checked-in PostgreSQL migrations. Run npm run types:db to refresh.
export type Json = null | boolean | number | string | Json[] | { [key: string]: Json | undefined };
export type Database = { public: {
  Tables: {
    audit: {
      Row: {
        id: number;
        business_id: string | null;
        actor: string | null;
        action: string;
        detail: Json;
        created_at: string;
      };
      Insert: {
        id?: number;
        business_id?: string | null;
        actor?: string | null;
        action: string;
        detail?: Json;
        created_at?: string;
      };
      Update: {
        id?: number;
        business_id?: string | null;
        actor?: string | null;
        action?: string;
        detail?: Json;
        created_at?: string;
      };
      Relationships: [
        {"foreignKeyName":"audit_business_id_fkey","columns":["business_id"],"isOneToOne":false,"referencedRelation":"businesses","referencedColumns":["id"]},
      ];
    };
    bot_sources: {
      Row: {
        business_id: string;
        bot_id: string;
        source_id: string;
      };
      Insert: {
        business_id: string;
        bot_id: string;
        source_id: string;
      };
      Update: {
        business_id?: string;
        bot_id?: string;
        source_id?: string;
      };
      Relationships: [
        {"foreignKeyName":"bot_sources_business_id_bot_id_fkey","columns":["business_id","bot_id"],"isOneToOne":false,"referencedRelation":"bots","referencedColumns":["business_id","id"]},
        {"foreignKeyName":"bot_sources_business_id_source_id_fkey","columns":["business_id","source_id"],"isOneToOne":false,"referencedRelation":"sources","referencedColumns":["business_id","id"]},
      ];
    };
    bots: {
      Row: {
        id: string;
        business_id: string;
        name: string;
        draft: Json;
        active_release: string | null;
        origins: string[];
        widget_id: string;
        integration_epoch: number;
        live_enabled: boolean;
        scheduled_publish: boolean;
        created_at: string;
      };
      Insert: {
        id?: string;
        business_id: string;
        name: string;
        draft: Json;
        active_release?: string | null;
        origins?: string[];
        widget_id?: string;
        integration_epoch?: number;
        live_enabled?: boolean;
        scheduled_publish?: boolean;
        created_at?: string;
      };
      Update: {
        id?: string;
        business_id?: string;
        name?: string;
        draft?: Json;
        active_release?: string | null;
        origins?: string[];
        widget_id?: string;
        integration_epoch?: number;
        live_enabled?: boolean;
        scheduled_publish?: boolean;
        created_at?: string;
      };
      Relationships: [
        {"foreignKeyName":"bots_business_id_fkey","columns":["business_id"],"isOneToOne":false,"referencedRelation":"businesses","referencedColumns":["id"]},
        {"foreignKeyName":"bots_business_id_id_active_release_fkey","columns":["business_id","id","active_release"],"isOneToOne":false,"referencedRelation":"releases","referencedColumns":["business_id","bot_id","id"]},
      ];
    };
    businesses: {
      Row: {
        id: string;
        name: string;
        website: string | null;
        contact: string;
        industry: string;
        description: string;
        status: Database["public"]["Enums"]["business_status"];
        applicant_note: string | null;
        epoch: number;
        session_hours: number;
        retain_history: boolean;
        created_at: string;
        platform_owner_id: string | null;
      };
      Insert: {
        id?: string;
        name: string;
        website?: string | null;
        contact: string;
        industry: string;
        description: string;
        status?: Database["public"]["Enums"]["business_status"];
        applicant_note?: string | null;
        epoch?: number;
        session_hours?: number;
        retain_history?: boolean;
        created_at?: string;
        platform_owner_id?: string | null;
      };
      Update: {
        id?: string;
        name?: string;
        website?: string | null;
        contact?: string;
        industry?: string;
        description?: string;
        status?: Database["public"]["Enums"]["business_status"];
        applicant_note?: string | null;
        epoch?: number;
        session_hours?: number;
        retain_history?: boolean;
        created_at?: string;
        platform_owner_id?: string | null;
      };
      Relationships: [
      ];
    };
    connections: {
      Row: {
        id: string;
        business_id: string;
        profile: string;
        label: string;
        masked: string;
        generation: number;
        state: string;
        tested_at: string;
      };
      Insert: {
        id?: string;
        business_id: string;
        profile: string;
        label: string;
        masked: string;
        generation?: number;
        state?: string;
        tested_at?: string;
      };
      Update: {
        id?: string;
        business_id?: string;
        profile?: string;
        label?: string;
        masked?: string;
        generation?: number;
        state?: string;
        tested_at?: string;
      };
      Relationships: [
        {"foreignKeyName":"connections_business_id_fkey","columns":["business_id"],"isOneToOne":false,"referencedRelation":"businesses","referencedColumns":["id"]},
      ];
    };
    jobs: {
      Row: {
        id: string;
        business_id: string;
        source_id: string;
        revision: number;
        epoch: number;
        connection_id: string;
        connection_generation: number;
        state: string;
        progress: number;
        attempts: number;
        lease: string | null;
        lease_until: string | null;
        error_code: string | null;
        created_at: string;
        updated_at: string;
      };
      Insert: {
        id?: string;
        business_id: string;
        source_id: string;
        revision: number;
        epoch: number;
        connection_id: string;
        connection_generation: number;
        state?: string;
        progress?: number;
        attempts?: number;
        lease?: string | null;
        lease_until?: string | null;
        error_code?: string | null;
        created_at?: string;
        updated_at?: string;
      };
      Update: {
        id?: string;
        business_id?: string;
        source_id?: string;
        revision?: number;
        epoch?: number;
        connection_id?: string;
        connection_generation?: number;
        state?: string;
        progress?: number;
        attempts?: number;
        lease?: string | null;
        lease_until?: string | null;
        error_code?: string | null;
        created_at?: string;
        updated_at?: string;
      };
      Relationships: [
        {"foreignKeyName":"jobs_business_id_connection_id_fkey","columns":["business_id","connection_id"],"isOneToOne":false,"referencedRelation":"connections","referencedColumns":["business_id","id"]},
        {"foreignKeyName":"jobs_business_id_source_id_fkey","columns":["business_id","source_id"],"isOneToOne":false,"referencedRelation":"sources","referencedColumns":["business_id","id"]},
      ];
    };
    memberships: {
      Row: {
        business_id: string;
        user_id: string;
        role: Database["public"]["Enums"]["team_role"];
        email: string;
        created_at: string;
      };
      Insert: {
        business_id: string;
        user_id: string;
        role: Database["public"]["Enums"]["team_role"];
        email: string;
        created_at?: string;
      };
      Update: {
        business_id?: string;
        user_id?: string;
        role?: Database["public"]["Enums"]["team_role"];
        email?: string;
        created_at?: string;
      };
      Relationships: [
        {"foreignKeyName":"memberships_business_id_fkey","columns":["business_id"],"isOneToOne":false,"referencedRelation":"businesses","referencedColumns":["id"]},
      ];
    };
    profiles: {
      Row: {
        id: string;
        created_at: string;
      };
      Insert: {
        id: string;
        created_at?: string;
      };
      Update: {
        id?: string;
        created_at?: string;
      };
      Relationships: [
      ];
    };
    releases: {
      Row: {
        id: string;
        business_id: string;
        bot_id: string;
        version: number;
        config: Json;
        generation_id: string;
        embedding_id: string;
        profile: string;
        created_at: string;
      };
      Insert: {
        id?: string;
        business_id: string;
        bot_id: string;
        version: number;
        config: Json;
        generation_id: string;
        embedding_id: string;
        profile: string;
        created_at?: string;
      };
      Update: {
        id?: string;
        business_id?: string;
        bot_id?: string;
        version?: number;
        config?: Json;
        generation_id?: string;
        embedding_id?: string;
        profile?: string;
        created_at?: string;
      };
      Relationships: [
        {"foreignKeyName":"releases_business_id_bot_id_fkey","columns":["business_id","bot_id"],"isOneToOne":false,"referencedRelation":"bots","referencedColumns":["business_id","id"]},
        {"foreignKeyName":"releases_business_id_embedding_id_fkey","columns":["business_id","embedding_id"],"isOneToOne":false,"referencedRelation":"connections","referencedColumns":["business_id","id"]},
        {"foreignKeyName":"releases_business_id_generation_id_fkey","columns":["business_id","generation_id"],"isOneToOne":false,"referencedRelation":"connections","referencedColumns":["business_id","id"]},
      ];
    };
    source_versions: {
      Row: {
        id: string;
        business_id: string;
        source_id: string;
        revision: number;
        profile: string;
        dimension: number;
        fingerprint: string;
        canonical_url: string | null;
        extracted_title: string | null;
        pages: number;
        chunk_count: number;
        created_at: string;
      };
      Insert: {
        id?: string;
        business_id: string;
        source_id: string;
        revision: number;
        profile: string;
        dimension: number;
        fingerprint: string;
        canonical_url?: string | null;
        extracted_title?: string | null;
        pages: number;
        chunk_count: number;
        created_at?: string;
      };
      Update: {
        id?: string;
        business_id?: string;
        source_id?: string;
        revision?: number;
        profile?: string;
        dimension?: number;
        fingerprint?: string;
        canonical_url?: string | null;
        extracted_title?: string | null;
        pages?: number;
        chunk_count?: number;
        created_at?: string;
      };
      Relationships: [
        {"foreignKeyName":"source_versions_business_id_source_id_fkey","columns":["business_id","source_id"],"isOneToOne":false,"referencedRelation":"sources","referencedColumns":["business_id","id"]},
      ];
    };
    sources: {
      Row: {
        id: string;
        business_id: string;
        kind: string;
        title: string;
        url: string | null;
        body: string | null;
        object_path: string | null;
        exposure: string;
        state: string;
        connection_id: string;
        revision: number;
        ready_id: string | null;
        refresh_hours: number | null;
        due_at: string | null;
        created_at: string;
      };
      Insert: {
        id?: string;
        business_id: string;
        kind: string;
        title: string;
        url?: string | null;
        body?: string | null;
        object_path?: string | null;
        exposure?: string;
        state?: string;
        connection_id: string;
        revision?: number;
        ready_id?: string | null;
        refresh_hours?: number | null;
        due_at?: string | null;
        created_at?: string;
      };
      Update: {
        id?: string;
        business_id?: string;
        kind?: string;
        title?: string;
        url?: string | null;
        body?: string | null;
        object_path?: string | null;
        exposure?: string;
        state?: string;
        connection_id?: string;
        revision?: number;
        ready_id?: string | null;
        refresh_hours?: number | null;
        due_at?: string | null;
        created_at?: string;
      };
      Relationships: [
        {"foreignKeyName":"sources_business_id_connection_id_fkey","columns":["business_id","connection_id"],"isOneToOne":false,"referencedRelation":"connections","referencedColumns":["business_id","id"]},
        {"foreignKeyName":"sources_business_id_fkey","columns":["business_id"],"isOneToOne":false,"referencedRelation":"businesses","referencedColumns":["id"]},
        {"foreignKeyName":"sources_business_id_id_ready_id_fkey","columns":["business_id","id","ready_id"],"isOneToOne":false,"referencedRelation":"source_versions","referencedColumns":["business_id","source_id","id"]},
      ];
    };
    usage: {
      Row: {
        id: string;
        business_id: string;
        bot_id: string;
        channel: string;
        outcome: string;
        latency_ms: number;
        input_tokens: number | null;
        output_tokens: number | null;
        error_code: string | null;
        feedback: number | null;
        created_at: string;
      };
      Insert: {
        id: string;
        business_id: string;
        bot_id: string;
        channel: string;
        outcome: string;
        latency_ms: number;
        input_tokens?: number | null;
        output_tokens?: number | null;
        error_code?: string | null;
        feedback?: number | null;
        created_at?: string;
      };
      Update: {
        id?: string;
        business_id?: string;
        bot_id?: string;
        channel?: string;
        outcome?: string;
        latency_ms?: number;
        input_tokens?: number | null;
        output_tokens?: number | null;
        error_code?: string | null;
        feedback?: number | null;
        created_at?: string;
      };
      Relationships: [
        {"foreignKeyName":"usage_business_id_bot_id_fkey","columns":["business_id","bot_id"],"isOneToOne":false,"referencedRelation":"bots","referencedColumns":["business_id","id"]},
      ];
    };
  };
  Views: Record<never, never>;
  Functions: {
    rag_admin: { Args: { p_actor: string; p_action: string; p_business?: string; p_data?: Json }; Returns: Json };
    rag_bootstrap_admin: { Args: { p_email: string }; Returns: string };
    rag_business_recovery: { Args: { p_email: string }; Returns: boolean };
    rag_create_admin_workspace: { Args: { p_actor: string; p_draft: Json }; Returns: Json };
    rag_draft_fingerprint: { Args: { p_business: string; p_bot: string; p_actor: string }; Returns: string };
    rag_is_admin: { Args: { p_actor: string }; Returns: boolean };
    rag_job: { Args: { p_action: string; p_job?: string; p_lease?: string; p_data?: Json }; Returns: Json };
    rag_login_access: { Args: { p_actor: string }; Returns: boolean };
    rag_maintenance: { Args: { p_worker: string; p_purged?: string[] }; Returns: Json };
    rag_review_contact: { Args: { p_actor: string; p_business: string }; Returns: Json };
    rag_runtime: { Args: { p_action: string; p_data: Json }; Returns: Json };
    rag_secret: { Args: { p_business: string; p_connection: string; p_generation?: number }; Returns: Json };
    rag_summary: { Args: { p_actor: string; p_business: string }; Returns: Json };
    rag_worker_status: { Args: Record<never, never>; Returns: Json };
    rag_workspace: { Args: { p_actor: string; p_business: string; p_action: string; p_data?: Json }; Returns: Json };
  };
  Enums: {
    business_status: "pending" | "approved" | "rejected" | "suspended";
    team_role: "owner" | "admin" | "editor" | "viewer";
  };
  CompositeTypes: Record<never, never>;
} };
