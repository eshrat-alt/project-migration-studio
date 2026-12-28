import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface ShopProduct {
  id: string;
  name: string;
  description: string;
  category: string;
  price: number;
  image_url: string | null;
  stock: number | null;
}

export const activeProductsQuery = queryOptions({
  queryKey: ["products", "active"],
  queryFn: async (): Promise<ShopProduct[]> => {
    const { data, error } = await supabase
      .from("products")
      .select("id, name, description, category, price, image_url, stock")
      .eq("is_active", true)
      .order("created_at", { ascending: true })
      .order("id")
      .limit(500);
    if (error) throw new Error("Could not load the collection");
    return data;
  },
});
