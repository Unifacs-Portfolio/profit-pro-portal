import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter,
} from "@/components/ui/dialog";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { brl, pct } from "@/lib/format";
import { Plus, Trash2, Pencil } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/produtos")({
  ssr: false,
  head: () => ({ meta: [{ title: "Produtos — SixSeven Logistica" }] }),
  component: ProductsPage,
});

type Product = {
  id: string; name: string; sku: string | null;
  cost_price: number; sale_price: number; stock: number;
};

function ProductsPage() {
  const qc = useQueryClient();
  const { data: products = [] } = useQuery({
    queryKey: ["products"],
    queryFn: async () => {
      const { data, error } = await supabase.from("products").select("*").order("name");
      if (error) throw error;
      return data as Product[];
    },
  });

  const [editing, setEditing] = useState<Product | null>(null);
  const [open, setOpen] = useState(false);

  const delMut = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("products").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["products"] });
      toast.success("Produto removido");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Produtos</h1>
            <p className="text-sm text-muted-foreground">Gerencie itens, preços e estoque.</p>
          </div>
          <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setEditing(null); }}>
            <DialogTrigger asChild>
              <Button onClick={() => setEditing(null)}>
                <Plus className="mr-2 size-4" /> Novo produto
              </Button>
            </DialogTrigger>
            <ProductForm
              key={editing?.id ?? "new"}
              initial={editing}
              onDone={() => { setOpen(false); setEditing(null); }}
            />
          </Dialog>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>{products.length} produto(s)</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nome</TableHead>
                    <TableHead>SKU</TableHead>
                    <TableHead className="text-right">Custo</TableHead>
                    <TableHead className="text-right">Venda</TableHead>
                    <TableHead className="text-right">Margem</TableHead>
                    <TableHead className="text-right">Estoque</TableHead>
                    <TableHead className="text-right">Investido</TableHead>
                    <TableHead className="w-24"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {products.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={8} className="py-8 text-center text-sm text-muted-foreground">
                        Nenhum produto. Cadastre o primeiro.
                      </TableCell>
                    </TableRow>
                  )}
                  {products.map((p) => {
                    const margem = p.sale_price > 0
                      ? ((Number(p.sale_price) - Number(p.cost_price)) / Number(p.sale_price)) * 100
                      : 0;
                    return (
                      <TableRow key={p.id}>
                        <TableCell className="font-medium">{p.name}</TableCell>
                        <TableCell className="text-muted-foreground">{p.sku ?? "—"}</TableCell>
                        <TableCell className="text-right">{brl(Number(p.cost_price))}</TableCell>
                        <TableCell className="text-right">{brl(Number(p.sale_price))}</TableCell>
                        <TableCell className="text-right">{pct(margem)}</TableCell>
                        <TableCell className={`text-right ${p.stock <= 5 ? "text-warning font-medium" : ""}`}>
                          {p.stock}
                        </TableCell>
                        <TableCell className="text-right">{brl(Number(p.cost_price) * p.stock)}</TableCell>
                        <TableCell>
                          <div className="flex justify-end gap-1">
                            <Button size="icon" variant="ghost"
                              onClick={() => { setEditing(p); setOpen(true); }}>
                              <Pencil className="size-4" />
                            </Button>
                            <Button size="icon" variant="ghost"
                              onClick={() => { if (confirm(`Remover ${p.name}?`)) delMut.mutate(p.id); }}>
                              <Trash2 className="size-4 text-destructive" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}

function ProductForm({ initial, onDone }: { initial: Product | null; onDone: () => void }) {
  const qc = useQueryClient();
  const [name, setName] = useState(initial?.name ?? "");
  const [sku, setSku] = useState(initial?.sku ?? "");
  const [cost, setCost] = useState(String(initial?.cost_price ?? ""));
  const [price, setPrice] = useState(String(initial?.sale_price ?? ""));
  const [stock, setStock] = useState(String(initial?.stock ?? ""));

  const mut = useMutation({
    mutationFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Sessão expirada");
      const payload = {
        name, sku: sku || null,
        cost_price: Number(cost) || 0,
        sale_price: Number(price) || 0,
        stock: Number(stock) || 0,
        user_id: user.id,
      };
      if (initial) {
        const { error } = await supabase.from("products").update(payload).eq("id", initial.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("products").insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["products"] });
      toast.success(initial ? "Produto atualizado" : "Produto criado");
      onDone();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{initial ? "Editar produto" : "Novo produto"}</DialogTitle>
      </DialogHeader>
      <form onSubmit={(e) => { e.preventDefault(); mut.mutate(); }} className="space-y-3">
        <div className="space-y-2">
          <Label>Nome</Label>
          <Input required value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label>SKU (opcional)</Label>
          <Input value={sku} onChange={(e) => setSku(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <Label>Custo (R$)</Label>
            <Input type="number" step="0.01" min="0" required value={cost}
              onChange={(e) => setCost(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Venda (R$)</Label>
            <Input type="number" step="0.01" min="0" required value={price}
              onChange={(e) => setPrice(e.target.value)} />
          </div>
        </div>
        <div className="space-y-2">
          <Label>Estoque inicial</Label>
          <Input type="number" min="0" required value={stock}
            onChange={(e) => setStock(e.target.value)} />
        </div>
        <DialogFooter>
          <Button type="submit" disabled={mut.isPending}>
            {initial ? "Salvar alterações" : "Criar produto"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
