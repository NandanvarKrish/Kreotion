export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          email: string;
          full_name: string;
          username: string | null;
          avatar_url: string | null;
          bio: string;
          preferences: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          email: string;
          full_name?: string;
          username?: string | null;
          avatar_url?: string | null;
          bio?: string;
          preferences?: Json;
        };
        Update: {
          full_name?: string;
          username?: string | null;
          avatar_url?: string | null;
          bio?: string;
          preferences?: Json;
        };
        Relationships: [];
      };
      workspaces: {
        Row: {
          id: string;
          name: string;
          description: string;
          slug: string;
          icon: string | null;
          plan: 'free' | 'pro' | 'team' | 'enterprise';
          settings: Json;
          ai_monthly_token_limit: number;
          is_workspace_open: boolean;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          description?: string;
          slug: string;
          icon?: string | null;
          plan?: 'free' | 'pro' | 'team' | 'enterprise';
          settings?: Json;
          is_workspace_open?: boolean;
          created_by?: string | null;
        };
        Update: {
          name?: string;
          description?: string;
          icon?: string | null;
          settings?: Json;
        };
        Relationships: [];
      };
      workspace_members: {
        Row: {
          id: string;
          workspace_id: string;
          user_id: string;
          role: 'owner' | 'admin' | 'member' | 'guest';
          joined_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          user_id: string;
          role: 'owner' | 'admin' | 'member' | 'guest';
        };
        Update: {
          role?: 'owner' | 'admin' | 'member' | 'guest';
        };
        Relationships: [
          {
            foreignKeyName: 'workspace_members_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'workspace_members_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      workspace_invitations: {
        Row: {
          id: string;
          workspace_id: string;
          email: string;
          role: 'admin' | 'member' | 'guest';
          token_hash: string;
          invited_by: string;
          status: 'pending' | 'accepted' | 'revoked' | 'expired';
          expires_at: string;
          accepted_at: string | null;
          accepted_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          email: string;
          role: 'admin' | 'member' | 'guest';
          token_hash: string;
          invited_by: string;
          status?: 'pending' | 'accepted' | 'revoked' | 'expired';
          expires_at: string;
        };
        Update: {
          status?: 'pending' | 'accepted' | 'revoked' | 'expired';
        };
        Relationships: [
          {
            foreignKeyName: 'workspace_invitations_invited_by_fkey';
            columns: ['invited_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      pages: {
        Row: {
          id: string;
          workspace_id: string;
          parent_id: string | null;
          ancestor_ids: string[];
          kind: 'document' | 'database' | 'database_row';
          visibility: 'private' | 'workspace' | 'shared';
          title: string;
          icon: string | null;
          cover_url: string | null;
          cover_position: number;
          order_key: string;
          is_locked: boolean;
          is_full_width: boolean;
          font_style: 'sans' | 'serif' | 'mono';
          is_template: boolean;
          is_favorite: boolean;
          is_deleted: boolean;
          deleted_at: string | null;
          deleted_by: string | null;
          public_share_token: string | null;
          doc_version: number;
          created_by: string | null;
          last_edited_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          parent_id?: string | null;
          kind?: 'document' | 'database' | 'database_row';
          visibility?: 'private' | 'workspace' | 'shared';
          title?: string;
          icon?: string | null;
          order_key?: string;
          is_favorite?: boolean;
          created_by?: string | null;
          last_edited_by?: string | null;
        };
        Update: {
          parent_id?: string | null;
          visibility?: 'private' | 'workspace' | 'shared';
          title?: string;
          icon?: string | null;
          order_key?: string;
          is_favorite?: boolean;
          is_deleted?: boolean;
          deleted_at?: string | null;
          deleted_by?: string | null;
          last_edited_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'pages_last_edited_by_fkey';
            columns: ['last_edited_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      page_favorites: {
        Row: {
          user_id: string;
          page_id: string;
          workspace_id: string;
          order_key: string;
          created_at: string;
        };
        Insert: {
          user_id: string;
          page_id: string;
          workspace_id: string;
          order_key?: string;
        };
        Update: {
          order_key?: string;
        };
        Relationships: [];
      };
      notifications: {
        Row: {
          id: string;
          workspace_id: string;
          recipient_id: string;
          actor_id: string | null;
          type: 'mention' | 'comment_reply' | 'task_assigned' | 'page_shared' | 'reminder';
          resource_type: 'page' | 'comment' | 'database_row';
          resource_id: string;
          payload: Json;
          is_read: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          recipient_id: string;
          actor_id?: string | null;
          type: 'mention' | 'comment_reply' | 'task_assigned' | 'page_shared' | 'reminder';
          resource_type: 'page' | 'comment' | 'database_row';
          resource_id: string;
          payload?: Json;
        };
        Update: {
          is_read?: boolean;
        };
        Relationships: [];
      };
      blocks: {
        Row: {
          id: string;
          workspace_id: string;
          page_id: string;
          parent_block_id: string | null;
          type: string;
          order_key: string;
          content: Json;
          props: Json;
          plain_text: string;
          version: number;
          is_deleted: boolean;
          created_by: string | null;
          updated_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          workspace_id: string;
          page_id: string;
          parent_block_id?: string | null;
          type: string;
          order_key: string;
          content?: Json;
          props?: Json;
          plain_text?: string;
          created_by?: string | null;
          updated_by?: string | null;
        };
        Update: {
          parent_block_id?: string | null;
          type?: string;
          order_key?: string;
          content?: Json;
          props?: Json;
          plain_text?: string;
          is_deleted?: boolean;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      page_media: {
        Row: {
          id: string;
          workspace_id: string;
          page_id: string;
          block_id: string;
          storage_path: string;
          file_name: string;
          mime_type: string;
          size_bytes: number;
          media_kind: 'image' | 'video' | 'audio' | 'file';
          uploaded_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          page_id: string;
          block_id: string;
          storage_path: string;
          file_name: string;
          mime_type: string;
          size_bytes: number;
          media_kind: 'image' | 'video' | 'audio' | 'file';
          uploaded_by?: string | null;
        };
        Update: never;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      create_open_workspace: {
        Args: { p_name: string; p_description?: string; p_icon?: string | null };
        Returns: Database['public']['Tables']['workspaces']['Row'];
      };
      create_workspace_with_owner: {
        Args: { p_name: string; p_description?: string; p_icon?: string | null };
        Returns: Database['public']['Tables']['workspaces']['Row'];
      };
      transfer_workspace_ownership: {
        Args: { p_workspace_id: string; p_new_owner_id: string };
        Returns: undefined;
      };
      create_workspace_invitation: {
        Args: {
          p_workspace_id: string;
          p_email: string;
          p_role: 'admin' | 'member' | 'guest';
          p_token_hash: string;
          p_expires_at: string;
        };
        Returns: Database['public']['Tables']['workspace_invitations']['Row'];
      };
      accept_workspace_invitation: {
        Args: { p_token_hash: string };
        Returns: string;
      };
      save_page_blocks: {
        Args: {
          p_page_id: string;
          p_expected_doc_version: number;
          p_upserts?: Json;
          p_delete_ids?: string[];
          p_force_overwrite?: boolean;
        };
        Returns: Array<{ new_doc_version: number; saved_at: string }>;
      };
      ensure_current_user_profile: {
        Args: Record<string, never>;
        Returns: Database['public']['Tables']['profiles']['Row'];
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
