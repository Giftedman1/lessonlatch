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
