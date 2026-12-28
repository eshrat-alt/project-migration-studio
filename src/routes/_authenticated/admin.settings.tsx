import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { ErrorNote, Field, LoadingSkeleton, PageHeader, SaveButton } from "@/components/admin/common";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { adminGetSettings, adminSaveSettings } from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/admin/settings")({
  component: AdminSettings,
});

interface SettingsForm {
  shop_name: string;
  whatsapp_number: string;
  phone_display: string;
  contact_email: string;
  address: string;
  currency_symbol: string;
  notify_new_orders: boolean;
  notify_new_messages: boolean;
  instagram_url: string;
  facebook_url: string;
  tiktok_url: string;
}

const empty: SettingsForm = {
  shop_name: "",
  whatsapp_number: "",
  phone_display: "",
  contact_email: "",
  address: "",
  currency_symbol: "Rs.",
  notify_new_orders: true,
  notify_new_messages: true,
  instagram_url: "",
  facebook_url: "",
  tiktok_url: "",
};

function AdminSettings() {
  const queryClient = useQueryClient();
  const { data, isPending, isError } = useQuery({
    queryKey: ["admin", "settings"],
    queryFn: () => adminGetSettings(),
  });
  const [form, setForm] = useState<SettingsForm>(empty);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!data) return;
    setForm({
      shop_name: data.shop_name ?? "",
      whatsapp_number: data.whatsapp_number ?? "",
      phone_display: data.phone_display ?? "",
      contact_email: data.contact_email ?? "",
      address: data.address ?? "",
      currency_symbol: data.currency_symbol ?? "Rs.",
      notify_new_orders: data.notify_new_orders,
      notify_new_messages: data.notify_new_messages,
      instagram_url: data.instagram_url ?? "",
      facebook_url: data.facebook_url ?? "",
      tiktok_url: data.tiktok_url ?? "",
    });
  }, [data]);

  const save = useMutation({
    mutationFn: (f: SettingsForm) =>
      adminSaveSettings({
        data: {
          shop_name: f.shop_name.trim(),
          whatsapp_number: f.whatsapp_number.trim(),
          phone_display: f.phone_display.trim(),
          contact_email: f.contact_email.trim() || null,
          address: f.address.trim() || null,
          currency_symbol: f.currency_symbol.trim() || "Rs.",
          notify_new_orders: f.notify_new_orders,
          notify_new_messages: f.notify_new_messages,
          instagram_url: f.instagram_url.trim() || null,
          facebook_url: f.facebook_url.trim() || null,
          tiktok_url: f.tiktok_url.trim() || null,
        },
      }),
    onSuccess: () => {
      toast.success("Settings saved");
      void queryClient.invalidateQueries({ queryKey: ["admin", "settings"] });
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Settings couldn't be saved."),
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (form.shop_name.trim().length < 2) return setError("Enter a shop name.");
    if (form.whatsapp_number.trim().length < 7) return setError("Enter a valid WhatsApp number.");
    save.mutate(form);
  };

  if (isPending) return <LoadingSkeleton />;
  if (isError) return <ErrorNote message="Settings didn't load. Please refresh." />;

  return (
    <div>
      <PageHeader title="Settings" description="Shop identity, contact details and social links." />
      <form onSubmit={onSubmit} className="grid gap-6 lg:grid-cols-2" noValidate>
        <Card>
          <CardHeader>
            <CardTitle className="font-display text-2xl font-medium">Shop</CardTitle>
            <CardDescription>Shown across the storefront.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Field label="Shop name"><Input value={form.shop_name} maxLength={100} onChange={(e) => setForm({ ...form, shop_name: e.target.value })} /></Field>
            <Field label="Currency symbol"><Input value={form.currency_symbol} maxLength={6} onChange={(e) => setForm({ ...form, currency_symbol: e.target.value })} /></Field>
            <Field label="Address"><Textarea value={form.address} maxLength={300} onChange={(e) => setForm({ ...form, address: e.target.value })} /></Field>
            <div className="flex flex-col gap-3 pt-2">
              <label className="flex items-center gap-3 text-sm"><Switch checked={form.notify_new_orders} onCheckedChange={(c) => setForm({ ...form, notify_new_orders: c })} /> Email me on new orders</label>
              <label className="flex items-center gap-3 text-sm"><Switch checked={form.notify_new_messages} onCheckedChange={(c) => setForm({ ...form, notify_new_messages: c })} /> Email me on new messages</label>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="font-display text-2xl font-medium">Contact & Social</CardTitle>
            <CardDescription>How shoppers reach you.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Field label="WhatsApp number" hint="Digits with country code, e.g. 923472383327"><Input value={form.whatsapp_number} maxLength={20} onChange={(e) => setForm({ ...form, whatsapp_number: e.target.value })} /></Field>
            <Field label="Phone (display)"><Input value={form.phone_display} maxLength={30} onChange={(e) => setForm({ ...form, phone_display: e.target.value })} /></Field>
            <Field label="Contact email"><Input type="email" value={form.contact_email} maxLength={150} onChange={(e) => setForm({ ...form, contact_email: e.target.value })} /></Field>
            <Field label="Instagram URL"><Input type="url" placeholder="https://instagram.com/…" value={form.instagram_url} maxLength={300} onChange={(e) => setForm({ ...form, instagram_url: e.target.value })} /></Field>
            <Field label="Facebook URL"><Input type="url" placeholder="https://facebook.com/…" value={form.facebook_url} maxLength={300} onChange={(e) => setForm({ ...form, facebook_url: e.target.value })} /></Field>
            <Field label="TikTok URL"><Input type="url" placeholder="https://tiktok.com/@…" value={form.tiktok_url} maxLength={300} onChange={(e) => setForm({ ...form, tiktok_url: e.target.value })} /></Field>
          </CardContent>
        </Card>

        <div className="lg:col-span-2">
          {error ? <p role="alert" className="mb-3 text-sm text-destructive">{error}</p> : null}
          <SaveButton pending={save.isPending}>Save settings</SaveButton>
        </div>
      </form>
    </div>
  );
}