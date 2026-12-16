// Supabase's public RPC surface. Financial mutations are deliberately private.
export type Json =
  | string
  | number
  | boolean
  | null
  | Json[]
  | { [key: string]: Json | undefined };
export interface Database {
  public: {
    Tables: Record<never, never>;
    Views: Record<never, never>;
    Functions: {
      market_educator_earnings: { Args: Record<never, never>; Returns: Json };
      market_workspace: {
        Args: { kind: string; target?: string };
        Returns: Json;
      };
      market_author: {
        Args: {
          operation: string;
          draft?: string;
          expected?: number;
          input?: Json;
        };
        Returns: Json;
      };
      market_prepare_upload: {
        Args: Database["public"]["Functions"]["market_attach"]["Args"];
        Returns: string;
      };
      market_attach: {
        Args: {
          draft: string;
          expected: number;
          file: string;
          slot: string;
          filename: string;
          mime: string;
          size: number;
          checksum: string;
        };
        Returns: undefined;
      };
      market_moderate: {
        Args: {
          operation: string;
          target?: string;
          expected?: number;
          reason: string;
        };
        Returns: Json;
      };
      market_content: { Args: { slug: string; part?: string }; Returns: Json };
      market_file: {
        Args: { file: string; draft_preview?: boolean };
        Returns: Json;
      };
      market_owned_routes: { Args: Record<never, never>; Returns: Json };
      record_market_lesson: {
        Args: { part: string; lesson_key: string; finished?: boolean };
        Returns: boolean;
      };
      market_lesson_progress: { Args: { part?: string }; Returns: Json };
      market_authorize_budget: {
        Args: { limit_shannons: string; consent: boolean };
        Returns: Json;
      };
      market_learning_budget: { Args: Record<never, never>; Returns: Json };
      market_quote: {
        Args: { course: string; checkpoint?: string };
        Returns: Json;
      };
      market_confirm: {
        Args: { quote: string; request_key: string; accepted: boolean };
        Returns: Json;
      };
      market_purchase_status: { Args: { purchase: string }; Returns: Json };
      market_purchase_activity: { Args: Record<never, never>; Returns: Json };
      market_receipt: { Args: { receipt: string }; Returns: Json };
      market_checkout_available: { Args: { course: string }; Returns: boolean };
      demo_catalog: { Args: Record<never, never>; Returns: Json };
      my_checkout_mode: { Args: Record<never, never>; Returns: Json };
      my_pudge_educator_earnings: { Args: Record<never, never>; Returns: Json };
      my_budget: { Args: Record<never, never>; Returns: Json };
      authorize_budget: { Args: { limit_shannons: string }; Returns: Json };
      create_my_educator_profile: {
        Args: { display_name: string };
        Returns: string;
      };
      my_educator_earnings: { Args: Record<never, never>; Returns: Json };
      my_purchase_activity: { Args: Record<never, never>; Returns: Json };
      my_learning_library: { Args: Record<never, never>; Returns: Json };
      my_purchase_receipt: { Args: { receipt: string }; Returns: Json };
      my_learning_progress: { Args: Record<never, never>; Returns: Json };
      set_checkpoint_progress: {
        Args: { checkpoint: string; completed: boolean };
        Returns: Json;
      };
      content_location: { Args: { asset: string }; Returns: Json };
    };
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
}
