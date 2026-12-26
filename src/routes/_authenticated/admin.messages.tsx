import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

const PAGE = 20;

export const Route = createFileRoute("/_authenticated/admin/messages")({
  component: AdminMessages,
});

async function loadMessages(limit: number) {
  const { data, error, count } = await supabase
    .from("contact_messages")
    .select("id, name, email, phone, message, created_at", { count: "exact" })
    .order("created_at", { ascending: false })
    .order("id")
    .range(0, limit - 1);
  if (error) throw new Error("Could not load messages");
  return { messages: data, count: count ?? data.length };
}

function AdminMessages() {
  const queryClient = useQueryClient();
  const [limit, setLimit] = useState(PAGE);
  const { data, isPending, isError, isFetching } = useQuery({
    queryKey: ["admin", "messages", limit],
    queryFn: () => loadMessages(limit),
    placeholderData: (prev) => prev,
  });

  const deleteMessage = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("contact_messages").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Message deleted");
      void queryClient.invalidateQueries({ queryKey: ["admin", "messages"] });
    },
    onError: () => toast.error("The message couldn't be deleted"),
  });

  return (
    <div>
      <h1 className="text-3xl font-medium">Messages</h1>
      {isPending ? (
        <p className="mt-6 text-muted-foreground">Loading...</p>
      ) : isError ? (
        <p className="mt-6 text-destructive">Messages didn't load. Please refresh.</p>
      ) : data.messages.length === 0 ? (
        <p className="mt-6 border bg-card p-6 text-muted-foreground">
          No messages yet. Messages from the Contact page will appear here.
        </p>
      ) : (
        <>
          <p className="mt-4 text-sm text-muted-foreground">
            Showing {data.messages.length} of {data.count}
          </p>
          <ul className="mt-3 space-y-4">
            {data.messages.map((m) => (
              <li key={m.id} className="border bg-card p-5">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                  <div className="min-w-0">
                    <h2 className="text-2xl font-medium break-words">{m.name}</h2>
                    <p className="text-sm text-muted-foreground">{new Date(m.created_at).toLocaleString()}</p>
                  </div>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button variant="ghost" size="icon" aria-label={`Delete message from ${m.name}`}>
                        <Trash2 />
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Delete this message?</AlertDialogTitle>
                        <AlertDialogDescription>
                          This removes the message from {m.name} permanently. It can't be undone.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Keep message</AlertDialogCancel>
                        <AlertDialogAction onClick={() => deleteMessage.mutate(m.id)}>Delete</AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
                <p className="mt-3 break-words whitespace-pre-line">{m.message}</p>
                <p className="mt-4 flex flex-wrap gap-x-5 gap-y-1 border-t pt-3 text-sm">
                  <a href={`mailto:${m.email}`} className="break-all underline underline-offset-2">
                    {m.email}
                  </a>
                  {m.phone ? (
                    <a href={`tel:${m.phone}`} className="underline underline-offset-2">
                      {m.phone}
                    </a>
                  ) : null}
                </p>
              </li>
            ))}
          </ul>
          {data.messages.length < data.count ? (
            <div className="mt-6 text-center">
              <Button variant="outline" disabled={isFetching} onClick={() => setLimit((l) => l + PAGE)}>
                {isFetching ? "Loading..." : "Load more"}
              </Button>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
