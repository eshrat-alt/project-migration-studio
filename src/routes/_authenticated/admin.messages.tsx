import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { format } from "date-fns";
import { Mail, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { useState } from "react";

import { ConfirmDelete, Empty, ErrorNote, LoadingSkeleton, PageHeader } from "@/components/admin/common";
import { TablePagination } from "@/components/admin/table-pagination";
import { Button } from "@/components/ui/button";
import { adminDeleteMessage, adminListMessagesPage } from "@/lib/admin.functions";
import { pageBounds } from "@/lib/pagination";

export const Route = createFileRoute("/_authenticated/admin/messages")({
  component: AdminMessages,
});

function AdminMessages() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const { data, isPending, isError } = useQuery({
    queryKey: ["admin", "messages", "page", page, pageSize],
    queryFn: () => adminListMessagesPage({ data: pageBounds(page, pageSize) }),
  });

  const remove = useMutation({
    mutationFn: (id: string) => adminDeleteMessage({ data: { id } }),
    onSuccess: () => {
      toast.success("Message deleted");
      void queryClient.invalidateQueries({ queryKey: ["admin"] });
    },
    onError: () => toast.error("The message couldn't be deleted"),
  });

  return (
    <div>
      <PageHeader title="Messages" description="Contact-form messages from shoppers." />
      {isPending ? (
        <LoadingSkeleton />
      ) : isError ? (
        <ErrorNote message="Messages didn't load. Please refresh." />
      ) : data.items.length === 0 ? (
        <Empty message="No messages yet. New contact messages will appear here." />
      ) : (
        <ul className="space-y-4">
          {data.items.map((m) => (
            <li key={m.id} className="rounded-xl border bg-card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 font-medium">
                    <Mail className="size-4 text-gold-deep" /> {m.name}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    <a href={`mailto:${m.email}`} className="underline underline-offset-2">{m.email}</a>
                    {m.phone ? ` · ${m.phone}` : ""} · {format(new Date(m.created_at), "d MMM yyyy, h:mm a")}
                  </p>
                </div>
                <ConfirmDelete
                  trigger={<Button variant="ghost" size="icon" aria-label="Delete message"><Trash2 /></Button>}
                  title="Delete this message?"
                  description="It will be removed permanently."
                  onConfirm={() => remove.mutate(m.id)}
                  pending={remove.isPending}
                />
              </div>
              <p className="mt-3 whitespace-pre-line text-sm">{m.message}</p>
            </li>
          ))}
        </ul>
      )}
      {data && data.count > 0 ? (
        <TablePagination
          page={page}
          pageSize={pageSize}
          total={data.count}
          onPageChange={setPage}
          onPageSizeChange={(size) => { setPageSize(size); setPage(1); }}
        />
      ) : null}
    </div>
  );
}